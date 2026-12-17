import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { extractZipBufferToDir } from './image-gen.js';

const USER_AGENT = 'OllamaCode/1.0 (Jarvis Voice Engine)';

export const DEFAULT_VOICE_CONFIG = Object.freeze({
  mode: 'jarvis', // 'jarvis' (continuous hands-free) | 'wake' (wake-word activated) | 'ptt' (push-to-talk)
  wakeWords: ['джарвис', 'джарвиз', 'jarvis', 'ей джарвис', 'эй джарвис', 'привет джарвис'],
  assistantName: 'Джарвис',
  lang: 'ru-RU',
  jarvisPersona: true,
  addressUser: 'сэр', // 'сэр' | ''
  ttsEngine: 'browser', // 'browser' | 'system'
  sttEngine: 'browser', // 'browser' | 'whisper'
  voiceName: '',
  rate: 1.06,
  pitch: 0.94,
  volume: 1.0,
  soundFx: true,
  autoListenAfterSpeak: true,
  bargeIn: true,
  whisperModel: 'ggml-tiny.bin',
});

export const WHISPER_MODELS = Object.freeze([
  {
    id: 'ggml-tiny.bin',
    name: 'Whisper Tiny (Мультиязычный)',
    sizeLabel: '~75 МБ',
    langNote: 'Очень быстрый, подходит для любого ПК и быстрых команд (RU + EN)',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin',
  },
  {
    id: 'ggml-base.bin',
    name: 'Whisper Base (Оптимальный)',
    sizeLabel: '~142 МБ',
    langNote: 'Лучший баланс скорости и точности распознавания русской речи',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin',
  },
  {
    id: 'ggml-small-q5_1.bin',
    name: 'Whisper Small Q5 (Высокая точность)',
    sizeLabel: '~190 МБ',
    langNote: 'Высочайшее качество распознавания сложных технических терминов',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin',
  },
]);

function execFileAsync(cmd, args, { timeoutMs = 30000, cwd = undefined, env = undefined } = {}) {
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      {
        cwd,
        env: env || process.env,
        timeout: timeoutMs,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true,
      },
      (err, stdout, stderr) => {
        if (err) {
          resolve({
            ok: false,
            code: typeof err.code === 'number' ? err.code : 1,
            stdout: String(stdout || ''),
            stderr: String(stderr || ''),
            error: err.message,
          });
        } else {
          resolve({
            ok: true,
            code: 0,
            stdout: String(stdout || ''),
            stderr: String(stderr || ''),
            error: null,
          });
        }
      }
    );
  });
}

/**
 * Clean LLM markdown/code/tool text into natural spoken text for Jarvis TTS.
 */
export function prepareSpeechText(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw;

  // Strip tool call XML blocks if any leaked
  text = text.replace(/<(write_file|edit_file|read_file|list_files|search_files|create_folder|move_file|copy_file|delete_file|run_command|browser|github)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  text = text.replace(/<(write_file|edit_file|read_file|list_files|search_files|create_folder|move_file|copy_file|delete_file|run_command|browser|github)\b[^>]*\/?>/gi, ' ');

  // Replace fenced code blocks with brief spoken acknowledgement
  text = text.replace(/```[\s\S]*?```/g, ' Код выведен на экран. ');

  // Markdown links: [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1');

  // Bare URLs -> "ссылка"
  text = text.replace(/https?:\/\/\S+/gi, 'ссылка');

  // Inline code backticks: keep short tokens, drop backticks
  text = text.replace(/`([^`\n]{1,60})`/g, '$1');
  text = text.replace(/`([^`\n]+)`/g, 'фрагмент кода');

  // Headings, blockquotes, horizontal rules, list markers, emphasis
  text = text.replace(/^#{1,6}\s+/gm, '');
  text = text.replace(/^>\s?/gm, '');
  text = text.replace(/^[-*_]{3,}\s*$/gm, ' ');
  text = text.replace(/^\s*[-*+•]\s+/gm, '');
  text = text.replace(/^\s*\d+\.\s+/gm, '');
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/\*([^*\n]+)\*/g, '$1');
  text = text.replace(/~~([^~]+)~~/g, '$1');

  // Strip pipe-heavy markdown tables
  text = text.replace(/^\|.*\|$/gm, ' ');

  // Remove emojis & decorative symbols while preserving Cyrillic/Latin/digits/punctuation
  text = text.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ');

  // Normalize whitespace & punctuation
  text = text.replace(/\s*\n+\s*/g, '. ');
  text = text.replace(/\s{2,}/g, ' ');
  text = text.replace(/\.{2,}/g, '.');
  text = text.replace(/([!?])\./g, '$1');
  text = text.replace(/^\s*[.,;:]+\s*/, '');
  return text.trim();
}

/**
 * Incrementally extract complete sentences from a streaming LLM text buffer
 * so Jarvis begins speaking the first sentence in <1s while the model continues streaming.
 */
export function extractSpokenSentences(buffer, { flush = false, minChars = 16 } = {}) {
  const src = String(buffer || '');
  if (!src.trim()) return { sentences: [], remainder: flush ? '' : src };

  // Never split inside an unclosed fenced code block
  const fenceCount = (src.match(/```/g) || []).length;
  if (fenceCount % 2 === 1 && !flush) {
    return { sentences: [], remainder: src };
  }

  const sentences = [];
  let cursor = 0;

  // Match sentence boundaries (. ! ? or double newline) not followed by a digit (avoid 3.14 / v1.0)
  const re = /([.!?]+(?:\s+|$)|\n{2,})/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    const endIdx = m.index + m[0].length;
    const prevChar = m.index > 0 ? src[m.index - 1] : '';
    const nextChar = endIdx < src.length ? src[endIdx] : '';
    // Avoid splitting numbers like "3.14" or file versions like "v1.2"
    if (m[0].startsWith('.') && /\d/.test(prevChar) && /\d/.test(nextChar)) {
      continue;
    }
    const rawChunk = src.slice(cursor, endIdx);
    const cleaned = prepareSpeechText(rawChunk);
    if (cleaned.length >= minChars || (cleaned.length > 0 && /[!?\n]/.test(m[0]))) {
      sentences.push(cleaned);
      cursor = endIdx;
    }
  }

  let remainder = src.slice(cursor);
  if (flush && remainder.trim()) {
    const tail = prepareSpeechText(remainder);
    if (tail) sentences.push(tail);
    remainder = '';
  }

  return { sentences, remainder };
}

/**
 * Detect whether a spoken transcript starts with or contains a Jarvis wake word,
 * and extract the trailing command (e.g. "Джарвис, открой браузер" -> "открой браузер").
 */
export function matchWakeWord(transcript, wakeWords = DEFAULT_VOICE_CONFIG.wakeWords) {
  const raw = String(transcript || '').trim();
  if (!raw) return { matched: false, wakeWord: '', command: '' };

  const norm = raw.toLowerCase().replace(/ё/g, 'е');
  const candidates = (Array.isArray(wakeWords) && wakeWords.length ? wakeWords : DEFAULT_VOICE_CONFIG.wakeWords)
    .map((w) => String(w || '').trim().toLowerCase().replace(/ё/g, 'е'))
    .filter(Boolean)
    .sort((a, b) => b.length - a.length); // longest match first (e.g. "эй джарвис" before "джарвис")

  for (const w of candidates) {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[\\s,.;:!?])(${escaped})(?=$|[\\s,.;:!?])`, 'i');
    const m = re.exec(norm);
    if (m) {
      const idx = m.index + m[0].length;
      const command = raw.slice(idx).replace(/^[\s,.:;!?-]+/, '').trim();
      return { matched: true, wakeWord: w, command };
    }
  }

  return { matched: false, wakeWord: '', command: '' };
}

/**
 * Select a prebuilt whisper.cpp release archive for the current platform/arch.
 */
export function selectWhisperReleaseAsset(assets = [], { platform = process.platform, arch = process.arch, isWow64 = Boolean(process.env.PROCESSOR_ARCHITEW6432) } = {}) {
  const list = Array.isArray(assets) ? assets : [];
  const lower = list.map((a) => ({ raw: a, name: String(a?.name || '').toLowerCase() }));

  if (platform === 'win32') {
    if (arch === 'ia32' && !isWow64) {
      // Pure 32-bit Windows 10 x32: must prefer Win32/x86 binary
      const pick32 =
        lower.find((a) => a.name.includes('whisper-bin') && (a.name.includes('win32') || a.name.includes('x86')) && !a.name.includes('x64') && a.name.endsWith('.zip')) ||
        lower.find((a) => (a.name.includes('win32') || a.name.includes('x86')) && !a.name.includes('x64') && a.name.endsWith('.zip'));
      if (pick32) return pick32.raw;
    }
    const isArm = arch === 'arm64';
    const wantArch = isArm ? 'arm64' : 'x64';
    const pick =
      lower.find((a) => a.name.includes('whisper-bin') && a.name.includes(wantArch) && a.name.endsWith('.zip')) ||
      lower.find((a) => a.name.includes('win') && a.name.includes(wantArch) && a.name.endsWith('.zip')) ||
      lower.find((a) => a.name.includes('win32') && a.name.endsWith('.zip')) ||
      lower.find((a) => a.name.includes('win') && a.name.endsWith('.zip'));
    return pick?.raw || null;
  }
  if (platform === 'darwin') {
    const pick =
      lower.find((a) => (a.name.includes('mac') || a.name.includes('darwin')) && a.name.endsWith('.zip')) ||
      null;
    return pick?.raw || null;
  }
  // Linux x64 / arm64
  if (arch === 'arm64') {
    const armPick = lower.find((a) => a.name.includes('linux') && (a.name.includes('arm64') || a.name.includes('aarch64')) && a.name.endsWith('.zip'));
    if (armPick) return armPick.raw;
  }
  const pick =
    lower.find((a) => a.name.includes('linux') && !a.name.includes('arm64') && !a.name.includes('aarch64') && a.name.endsWith('.zip')) ||
    lower.find((a) => a.name.includes('linux') && a.name.endsWith('.zip')) ||
    null;
  return pick?.raw || null;
}

/**
 * Build the short voice-style appendix added to user turns when Jarvis Voice Persona is active.
 * Appending to user turn (rather than mutating system prompt) preserves Ollama KV-cache stability.
 */
export function buildJarvisVoicePromptHint(config = DEFAULT_VOICE_CONFIG) {
  const name = config?.assistantName || 'Джарвис';
  const addr = config?.addressUser ? ` Можешь иногда кратко обращаться «${config.addressUser}».` : '';
  return (
    `\n\n[Голосовой режим ${name}: пользователь говорит с тобой голосом. ` +
    `Отвечай естественно, живо и лаконично (1–4 коротких предложения для озвучивания вслух), без длинных таблиц и markdown-простыней.${addr} ` +
    `Если нужно действие на ПК, с файлами, браузером или GitHub — сначала реально выполни нужный инструмент, затем кратко доложи о результате.]`
  );
}

export class VoiceManager {
  constructor(options = {}) {
    const baseDir = options.baseDir || path.join(os.homedir(), '.ollamacode');
    this.baseDir = baseDir;
    this.configPath = options.configPath || path.join(baseDir, 'voice.json');
    this.voiceDir = options.voiceDir || path.join(baseDir, 'voice');
    this.binDir = path.join(this.voiceDir, 'bin');
    this.modelsDir = path.join(this.voiceDir, 'models');
    this.platform = options.platform || process.platform;
    this.config = { ...DEFAULT_VOICE_CONFIG };
    this._loadSync();
  }

  _loadSync() {
    try {
      if (fs.existsSync(this.configPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          this.config = this._normalizeConfig({ ...DEFAULT_VOICE_CONFIG, ...parsed });
        }
      }
    } catch {
      // keep defaults
    }
  }

  _normalizeConfig(raw) {
    const mode = ['jarvis', 'wake', 'ptt'].includes(raw.mode) ? raw.mode : 'jarvis';
    const ttsEngine = ['browser', 'system'].includes(raw.ttsEngine) ? raw.ttsEngine : 'browser';
    const sttEngine = ['browser', 'whisper'].includes(raw.sttEngine) ? raw.sttEngine : 'browser';
    const wakeWords = Array.isArray(raw.wakeWords)
      ? raw.wakeWords.map((w) => String(w || '').trim()).filter(Boolean).slice(0, 12)
      : typeof raw.wakeWords === 'string'
        ? raw.wakeWords.split(',').map((w) => w.trim()).filter(Boolean).slice(0, 12)
        : [...DEFAULT_VOICE_CONFIG.wakeWords];

    return {
      mode,
      wakeWords: wakeWords.length ? wakeWords : [...DEFAULT_VOICE_CONFIG.wakeWords],
      assistantName: String(raw.assistantName || 'Джарвис').trim().slice(0, 32) || 'Джарвис',
      lang: String(raw.lang || 'ru-RU').trim() || 'ru-RU',
      jarvisPersona: raw.jarvisPersona !== false,
      addressUser: typeof raw.addressUser === 'string' ? raw.addressUser.trim().slice(0, 24) : 'сэр',
      ttsEngine,
      sttEngine,
      voiceName: String(raw.voiceName || '').trim(),
      rate: Math.min(2.0, Math.max(0.6, Number(raw.rate) || 1.06)),
      pitch: Math.min(1.6, Math.max(0.5, Number(raw.pitch) || 0.94)),
      volume: Math.min(1.0, Math.max(0.1, Number(raw.volume) || 1.0)),
      soundFx: raw.soundFx !== false,
      autoListenAfterSpeak: raw.autoListenAfterSpeak !== false,
      bargeIn: raw.bargeIn !== false,
      whisperModel: String(raw.whisperModel || 'ggml-tiny.bin').trim(),
    };
  }

  async saveConfig(patch = {}) {
    this.config = this._normalizeConfig({ ...this.config, ...patch });
    await fsp.mkdir(path.dirname(this.configPath), { recursive: true });
    await fsp.writeFile(this.configPath, JSON.stringify(this.config, null, 2), 'utf8');
    return this.config;
  }

  findWhisperBinary() {
    const names = this.platform === 'win32'
      ? ['whisper-cli.exe', 'main.exe', 'whisper.exe']
      : ['whisper-cli', 'whisper', 'main'];

    if (fs.existsSync(this.binDir)) {
      const stack = [this.binDir];
      while (stack.length) {
        const dir = stack.pop();
        let entries = [];
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          continue;
        }
        for (const e of entries) {
          const full = path.join(dir, e.name);
          if (e.isDirectory()) stack.push(full);
          else if (names.includes(e.name.toLowerCase())) return full;
        }
      }
    }
    return null;
  }

  listInstalledWhisperModels() {
    if (!fs.existsSync(this.modelsDir)) return [];
    const out = [];
    try {
      for (const f of fs.readdirSync(this.modelsDir)) {
        if (!f.endsWith('.bin')) continue;
        const full = path.join(this.modelsDir, f);
        const st = fs.statSync(full);
        if (st.isFile() && st.size > 1024 * 1024) {
          out.push({ id: f, path: full, sizeBytes: st.size });
        }
      }
    } catch {
      // ignore
    }
    return out;
  }

  async detectSystemTts() {
    if (this.platform === 'win32') {
      return { available: true, engine: 'windows-sapi', label: 'Windows SAPI (PowerShell)' };
    }
    if (this.platform === 'darwin') {
      const r = await execFileAsync('which', ['say'], { timeoutMs: 4000 });
      if (r.ok) return { available: true, engine: 'macos-say', label: 'macOS say' };
    }
    for (const bin of ['espeak-ng', 'espeak', 'flite']) {
      const r = await execFileAsync('which', [bin], { timeoutMs: 4000 });
      if (r.ok && r.stdout.trim()) {
        return { available: true, engine: bin, label: `${bin} (Linux TTS)` };
      }
    }
    return { available: false, engine: 'none', label: 'Только голоса браузера (Web Speech API)' };
  }

  async listSystemVoices() {
    if (this.platform === 'win32') {
      const ps = [
        'Add-Type -AssemblyName System.Speech;',
        '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
        '$s.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name + "|" + $_.VoiceInfo.Culture.Name + "|" + $_.VoiceInfo.Gender }',
      ].join(' ');
      const res = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeoutMs: 8000 });
      if (!res.ok) return [];
      return res.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [name, lang, gender] = line.split('|');
          return { name: name || line, lang: lang || '', gender: gender || '' };
        });
    }
    if (this.platform === 'darwin') {
      const res = await execFileAsync('say', ['-v', '?'], { timeoutMs: 5000 });
      if (!res.ok) return [];
      return res.stdout
        .split(/\r?\n/)
        .filter(Boolean)
        .slice(0, 40)
        .map((line) => {
          const m = line.match(/^(\S+)\s+([a-zA-Z_-]+)/);
          return m ? { name: m[1], lang: m[2], gender: '' } : null;
        })
        .filter(Boolean);
    }
    return [];
  }

  async getStatus() {
    const sysTts = await this.detectSystemTts();
    const whisperBin = this.findWhisperBinary();
    const installedModels = this.listInstalledWhisperModels();
    const systemVoices = await this.listSystemVoices().catch(() => []);
    return {
      config: this.config,
      systemTts: sysTts,
      systemVoices,
      whisper: {
        installed: Boolean(whisperBin),
        binaryPath: whisperBin,
        installedModels,
        catalog: WHISPER_MODELS,
      },
    };
  }

  /**
   * Synthesize spoken audio to a WAV Buffer using OS-native offline TTS
   * (Windows System.Speech SAPI, macOS say, or Linux espeak-ng/espeak).
   */
  async synthesizeWav(rawText, { voiceName = null, rate = null, lang = null } = {}) {
    const text = prepareSpeechText(rawText);
    if (!text) throw new Error('Пустой текст для озвучивания.');

    const sysTts = await this.detectSystemTts();
    if (!sysTts.available) {
      throw new Error('Системный TTS-движок не найден. Используйте встроенные голоса браузера (Web Speech API).');
    }

    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-tts-'));
    const wavPath = path.join(tmpDir, 'speech.wav');
    const txtPath = path.join(tmpDir, 'speech.txt');
    const effVoice = voiceName || this.config.voiceName || '';
    const effRate = Number(rate || this.config.rate || 1.0);
    const effLang = lang || this.config.lang || 'ru-RU';

    try {
      await fsp.writeFile(txtPath, text, 'utf8');

      if (sysTts.engine === 'windows-sapi') {
        // SAPI Rate range is -10..10 (0 = 1.0x)
        const sapiRate = Math.max(-6, Math.min(6, Math.round((effRate - 1.0) * 6)));
        const safeVoice = effVoice.replace(/'/g, "''");
        const safeTxt = txtPath.replace(/'/g, "''");
        const safeWav = wavPath.replace(/'/g, "''");
        const ps = [
          'Add-Type -AssemblyName System.Speech;',
          '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
          `$s.Rate = ${sapiRate};`,
          safeVoice ? `try { $s.SelectVoice('${safeVoice}') } catch {}` : '',
          `$s.SetOutputToWaveFile('${safeWav}');`,
          `$t = Get-Content -Raw -Encoding UTF8 '${safeTxt}';`,
          '$s.Speak($t);',
          '$s.Dispose();',
        ].join(' ');
        const r = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeoutMs: 45000 });
        if (!r.ok || !fs.existsSync(wavPath)) {
          throw new Error(`Windows SAPI TTS ошибка: ${(r.stderr || r.error || '').trim()}`);
        }
      } else if (sysTts.engine === 'macos-say') {
        const args = ['-o', wavPath, '--data-format=LEI16@22050', '-f', txtPath];
        if (effVoice) args.unshift('-v', effVoice);
        const r = await execFileAsync('say', args, { timeoutMs: 45000 });
        if (!r.ok || !fs.existsSync(wavPath)) {
          throw new Error(`macOS say ошибка: ${(r.stderr || r.error || '').trim()}`);
        }
      } else {
        // espeak-ng / espeak / flite
        const voiceCode = effLang.toLowerCase().startsWith('ru') ? 'ru' : 'en';
        const wpm = Math.max(110, Math.min(280, Math.round(170 * effRate)));
        const args = sysTts.engine === 'flite'
          ? ['-f', txtPath, '-o', wavPath]
          : ['-v', effVoice || voiceCode, '-s', String(wpm), '-w', wavPath, '-f', txtPath];
        const r = await execFileAsync(sysTts.engine, args, { timeoutMs: 30000 });
        if (!r.ok || !fs.existsSync(wavPath)) {
          throw new Error(`${sysTts.engine} ошибка: ${(r.stderr || r.error || '').trim()}`);
        }
      }

      const wav = await fsp.readFile(wavPath);
      return { ok: true, wav, engine: sysTts.engine, text };
    } finally {
      await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  /**
   * Speak text aloud directly on the host machine (used by CLI /voice mode).
   */
  async speakDirect(rawText, { voiceName = null, rate = null, lang = null } = {}) {
    const text = prepareSpeechText(rawText);
    if (!text) return { ok: false, skipped: true };

    const sysTts = await this.detectSystemTts();
    if (!sysTts.available) {
      return { ok: false, error: 'Системный синтезатор речи не найден.' };
    }

    const effVoice = voiceName || this.config.voiceName || '';
    const effRate = Number(rate || this.config.rate || 1.0);
    const effLang = lang || this.config.lang || 'ru-RU';

    if (sysTts.engine === 'windows-sapi') {
      const tmpTxt = path.join(os.tmpdir(), `oc-say-${crypto.randomBytes(6).toString('hex')}.txt`);
      await fsp.writeFile(tmpTxt, text, 'utf8');
      try {
        const sapiRate = Math.max(-6, Math.min(6, Math.round((effRate - 1.0) * 6)));
        const safeVoice = effVoice.replace(/'/g, "''");
        const safeTxt = tmpTxt.replace(/'/g, "''");
        const ps = [
          'Add-Type -AssemblyName System.Speech;',
          '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
          `$s.Rate = ${sapiRate};`,
          safeVoice ? `try { $s.SelectVoice('${safeVoice}') } catch {}` : '',
          `$s.Speak((Get-Content -Raw -Encoding UTF8 '${safeTxt}'));`,
          '$s.Dispose();',
        ].join(' ');
        const r = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeoutMs: 60000 });
        return { ok: r.ok, engine: sysTts.engine, error: r.ok ? null : (r.stderr || r.error) };
      } finally {
        await fsp.rm(tmpTxt, { force: true }).catch(() => {});
      }
    }

    if (sysTts.engine === 'macos-say') {
      const args = effVoice ? ['-v', effVoice, text] : [text];
      const r = await execFileAsync('say', args, { timeoutMs: 60000 });
      return { ok: r.ok, engine: sysTts.engine, error: r.ok ? null : (r.stderr || r.error) };
    }

    const voiceCode = effLang.toLowerCase().startsWith('ru') ? 'ru' : 'en';
    const wpm = Math.max(110, Math.min(280, Math.round(170 * effRate)));
    const args = sysTts.engine === 'flite' ? ['-t', text] : ['-v', effVoice || voiceCode, '-s', String(wpm), text];
    const r = await execFileAsync(sysTts.engine, args, { timeoutMs: 45000 });
    return { ok: r.ok, engine: sysTts.engine, error: r.ok ? null : (r.stderr || r.error) };
  }

  /**
   * One-click download & install of whisper.cpp offline STT binary from GitHub Releases.
   */
  async installWhisperEngine(onProgress = () => {}) {
    onProgress({ stage: 'fetch', pct: 5, message: 'Поиск последнего релиза whisper.cpp на GitHub...' });
    const relRes = await fetch('https://api.github.com/repos/ggml-org/whisper.cpp/releases/latest', {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': USER_AGENT },
    });
    if (!relRes.ok) {
      throw new Error(`Не удалось получить релиз whisper.cpp (HTTP ${relRes.status})`);
    }
    const release = await relRes.json();
    const asset = selectWhisperReleaseAsset(release.assets || [], { platform: this.platform, arch: process.arch });
    if (!asset?.browser_download_url) {
      throw new Error(`Готовый бинарник whisper.cpp для ${this.platform}/${process.arch} не найден в релизе.`);
    }

    onProgress({ stage: 'download', pct: 15, message: `Скачивание ${asset.name}...` });
    const dl = await fetch(asset.browser_download_url, { headers: { 'User-Agent': USER_AGENT } });
    if (!dl.ok || !dl.body) {
      throw new Error(`Ошибка загрузки ${asset.name} (HTTP ${dl.status})`);
    }
    const total = Number(dl.headers.get('content-length') || asset.size || 0);
    const chunks = [];
    let received = 0;
    const reader = dl.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(Buffer.from(value));
      received += value.length;
      if (total > 0) {
        const pct = Math.min(85, 15 + Math.round((received / total) * 70));
        onProgress({ stage: 'download', pct, message: `Загрузка ${asset.name}: ${Math.round(received / 1048576)} / ${Math.round(total / 1048576)} МБ` });
      }
    }

    onProgress({ stage: 'extract', pct: 90, message: 'Распаковка whisper.cpp...' });
    await fsp.mkdir(this.binDir, { recursive: true });
    extractZipBufferToDir(Buffer.concat(chunks), this.binDir);

    const bin = this.findWhisperBinary();
    if (!bin) throw new Error('Архив распакован, но бинарник whisper-cli не найден.');
    if (this.platform !== 'win32') {
      await fsp.chmod(bin, 0o755).catch(() => {});
    }
    onProgress({ stage: 'done', pct: 100, message: 'Локальный движок whisper.cpp установлен!' });
    return { ok: true, binaryPath: bin, tag: release.tag_name };
  }

  /**
   * Download a ggml-*.bin Whisper model for 100% offline Russian/English speech recognition.
   */
  async downloadWhisperModel(modelId, onProgress = () => {}) {
    const item = WHISPER_MODELS.find((m) => m.id === modelId);
    if (!item) throw new Error(`Неизвестная модель Whisper: ${modelId}`);
    await fsp.mkdir(this.modelsDir, { recursive: true });
    const targetPath = path.join(this.modelsDir, item.id);
    const partPath = `${targetPath}.part`;

    onProgress({ stage: 'download', pct: 2, message: `Загрузка ${item.name} (${item.sizeLabel})...` });
    const res = await fetch(item.url, { headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok || !res.body) {
      throw new Error(`Не удалось скачать модель ${item.id} (HTTP ${res.status})`);
    }
    const total = Number(res.headers.get('content-length') || 0);
    const out = fs.createWriteStream(partPath);
    let received = 0;
    const reader = res.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        out.write(Buffer.from(value));
        received += value.length;
        if (total > 0) {
          const pct = Math.min(99, Math.round((received / total) * 100));
          onProgress({ stage: 'download', pct, message: `Загрузка ${item.id}: ${(received / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} МБ` });
        }
      }
      await new Promise((resolve, reject) => {
        out.end(() => resolve());
        out.on('error', reject);
      });
      await fsp.rename(partPath, targetPath);
    } catch (err) {
      out.destroy();
      await fsp.rm(partPath, { force: true }).catch(() => {});
      throw err;
    }

    await this.saveConfig({ whisperModel: item.id });
    onProgress({ stage: 'done', pct: 100, message: `Модель ${item.name} готова!` });
    return { ok: true, id: item.id, path: targetPath };
  }

  /**
   * Transcribe a 16kHz PCM WAV audio buffer locally via whisper.cpp (100% offline).
   */
  async transcribeWavBuffer(wavBuffer, { lang = null, modelId = null } = {}) {
    if (!Buffer.isBuffer(wavBuffer) || wavBuffer.length < 44) {
      throw new Error('Аудиозапись слишком короткая или повреждена.');
    }
    const bin = this.findWhisperBinary();
    if (!bin) {
      throw new Error('Локальный движок whisper.cpp не установлен. Установите его в панели настроек голоса или используйте браузерное распознавание.');
    }
    const installed = this.listInstalledWhisperModels();
    const wanted = modelId || this.config.whisperModel;
    const model = installed.find((m) => m.id === wanted) || installed[0];
    if (!model) {
      throw new Error('Не скачана ни одна модель Whisper (.bin). Скачайте ggml-tiny.bin в настройках голоса.');
    }

    const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-stt-'));
    const wavPath = path.join(tmpDir, 'input.wav');
    const langCode = String(lang || this.config.lang || 'ru-RU').split(/[-_]/)[0].toLowerCase() || 'auto';

    try {
      await fsp.writeFile(wavPath, wavBuffer);
      const args = ['-m', model.path, '-f', wavPath, '-l', langCode, '--no-timestamps', '-nt'];
      const r = await execFileAsync(bin, args, { timeoutMs: 60000, cwd: path.dirname(bin) });
      if (!r.ok) {
        throw new Error(`Ошибка whisper.cpp: ${(r.stderr || r.error || '').trim()}`);
      }
      const text = r.stdout
        .replace(/\[[^\]]+\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return { ok: true, text, engine: 'whisper.cpp', model: model.id };
    } finally {
      await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}
