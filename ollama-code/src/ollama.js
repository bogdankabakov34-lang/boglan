import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import { StringDecoder } from 'node:string_decoder';
import { execFile, spawn } from 'node:child_process';

const CODING_MODEL_PATTERNS = [
  /qwen2\.5-coder/i,
  /qwen3-coder/i,
  /deepseek-coder/i,
  /codellama/i,
  /starcoder/i,
  /yi-coder/i,
  /granite-code/i,
  /codegemma/i,
  /codestral/i,
  /devstral/i,
  /opencoder/i,
  /codeqwen/i,
  /magicoder/i,
];

const STRONG_GENERAL_PATTERNS = [
  /^qwen3/i,
  /^qwen2\.5/i,
  /^llama3\.[123]/i,
  /^gemma[23]/i,
  /^mistral/i,
  /^phi[34]/i,
  /^deepseek-r1/i,
  /^smollm/i,
];

const EMBEDDING_PATTERNS = [
  /embed/i,
  /^bge-/i,
  /minilm/i,
  /^snowflake-arctic-embed/i,
  /^mxbai/i,
  /^nomic-embed/i,
  /^paraphrase/i,
];

const THINKING_MODEL_PATTERNS = [
  /^qwen3/i,
  /^deepseek-r1/i,
  /^qwq/i,
  /^magistral/i,
  /^cogito/i,
  /thinking/i,
];

const VISION_MODEL_PATTERNS = [
  /llava/i,
  /vision/i,
  /-vl\b/i,
  /2\.5vl/i,
  /3-vl/i,
  /^gemma3/i,
  /minicpm-v/i,
  /moondream/i,
  /bakllava/i,
  /pixtral/i,
  /mistral-small3/i,
  /granite3\.2-vision/i,
];

export const RECOMMENDED_MODELS = [
  {
    name: 'qwen2.5-coder:7b',
    params: '7B',
    vram: '~5 ГБ',
    vision: false,
    desc: 'Лучший выбор для кода и файлов (7B, быстрая, точные правки)',
  },
  {
    name: 'qwen2.5-coder:3b',
    params: '3B',
    vram: '~2.5 ГБ',
    vision: false,
    desc: 'Сверхбыстрая модель даже на слабом ПК / CPU',
  },
  {
    name: 'gemma3:4b',
    params: '4B',
    vram: '~3.3 ГБ',
    vision: true,
    desc: 'Понимает изображения и фото + быстрый чат (4B, Vision)',
  },
  {
    name: 'qwen2.5vl:3b',
    params: '3B',
    vram: '~3.2 ГБ',
    vision: true,
    desc: 'Компактная Vision-модель для фото, скриншотов и документов',
  },
  {
    name: 'qwen3:8b',
    params: '8B',
    vram: '~5.5 ГБ',
    vision: false,
    desc: 'Универсальная 8B модель с поддержкой tools и размышлений',
  },
  {
    name: 'llama3.2:3b',
    params: '3B',
    vram: '~2.2 ГБ',
    vision: false,
    desc: 'Компактная и быстрая модель Meta для базовых задач',
  },
];

/**
 * Normalize an OLLAMA_HOST value into a clean http(s) base URL.
 */
export function normalizeOllamaHost(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let host = raw.trim();
  if (!host) return null;
  if (!/^https?:\/\//i.test(host)) {
    host = `http://${host}`;
  }
  try {
    const u = new URL(host);
    // 0.0.0.0 is a bind address; connect via loopback IPv4 instead
    if (u.hostname === '0.0.0.0' || u.hostname === '::' || u.hostname === '[::]') {
      u.hostname = '127.0.0.1';
    }
    if (!u.port && u.protocol === 'http:' && !raw.includes(':80')) {
      u.port = '11434';
    }
    return u.origin;
  } catch {
    return null;
  }
}

/**
 * Detect WSL host IP if running inside WSL.
 */
function detectWslHostUrl() {
  if (process.platform !== 'linux') return null;
  try {
    const version = fs.readFileSync('/proc/version', 'utf8');
    if (!/microsoft/i.test(version)) return null;
    const resolv = fs.readFileSync('/etc/resolv.conf', 'utf8');
    const match = resolv.match(/nameserver\s+(\d+\.\d+\.\d+\.\d+)/);
    if (match && match[1] && match[1] !== '127.0.0.1') {
      return `http://${match[1]}:11434`;
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Parse parameter size strings like "7.6B", "3.2B", "670M", or infer from byte size.
 */
export function parseParameterCountB(parameterSizeStr, sizeBytes = 0) {
  if (typeof parameterSizeStr === 'string' && parameterSizeStr.trim()) {
    const m = parameterSizeStr.trim().match(/^([\d.]+)\s*([BMK])/i);
    if (m) {
      const val = parseFloat(m[1]);
      const unit = m[2].toUpperCase();
      if (unit === 'B') return val;
      if (unit === 'M') return val / 1000;
      if (unit === 'K') return val / 1e6;
    }
  }
  if (sizeBytes > 0) {
    // Rough estimate assuming Q4 quantization (~0.62 GB per billion params)
    const gb = sizeBytes / (1024 ** 3);
    return Math.round((gb / 0.62) * 10) / 10;
  }
  return 0;
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '—';
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return `${gb.toFixed(1)} ГБ`;
  const mb = bytes / (1024 ** 2);
  return `${Math.round(mb)} МБ`;
}

/**
 * Score a model for fast local 3B-10B coding workloads.
 */
export function scoreModelForCoding(model) {
  if (model.isEmbedding) return -1000;
  let score = 0;

  if (model.isLoaded) score += 40;

  const p = model.paramsB || 0;
  if (p >= 2.5 && p <= 10.5) {
    score += 35; // Target 3B-10B sweet spot
    // Slight preference for 6B-9B over 3B for better code edit accuracy when both exist
    if (p >= 6 && p <= 9.5) score += 6;
  } else if (p > 0 && p < 2.5) {
    score += 12;
  } else if (p > 10.5 && p <= 16) {
    score += 18;
  } else if (p > 16) {
    score += 5;
  }

  if (CODING_MODEL_PATTERNS.some((re) => re.test(model.name))) {
    score += 28;
  } else if (STRONG_GENERAL_PATTERNS.some((re) => re.test(model.name))) {
    score += 16;
  }

  if (model.supportsTools) score += 8;

  return score;
}

/**
 * Choose a safe, fast num_ctx tailored to 3B-10B models so layers never spill
 * from VRAM to CPU RAM (the #1 cause of 10x slowdowns in Ollama).
 */
export function calculateOptimalNumCtx(model, explicitCtx = null) {
  if (explicitCtx && Number.isFinite(explicitCtx) && explicitCtx >= 1024) {
    return Math.round(explicitCtx);
  }
  const totalRamGB = os.totalmem() / (1024 ** 3);
  const p = model?.paramsB || 7;
  let ctx = 8192;

  if (p > 0 && p <= 4.5) {
    // 3B-4B models stay razor-fast at 4096-8192; 4096 keeps prefill near-instant
    ctx = totalRamGB >= 12 ? 6144 : 4096;
  } else if (p <= 10.5) {
    ctx = totalRamGB >= 12 ? 8192 : 4096;
  } else {
    ctx = totalRamGB >= 24 ? 8192 : 4096;
  }

  if (model?.maxContext && model.maxContext > 0) {
    ctx = Math.min(ctx, model.maxContext);
  }
  return Math.max(2048, ctx);
}

/**
 * Check if `ollama` CLI binary is installed in PATH.
 */
export function checkOllamaCli() {
  return new Promise((resolve) => {
    const cmd = process.platform === 'win32' ? 'ollama.exe' : 'ollama';
    execFile(cmd, ['--version'], { timeout: 2500 }, (err, stdout, stderr) => {
      if (err) {
        resolve({ installed: false, version: null });
        return;
      }
      const out = `${stdout || ''} ${stderr || ''}`.trim();
      resolve({ installed: true, version: out || 'ollama' });
    });
  });
}

/**
 * Attempt to start `ollama serve` in the background.
 */
export async function startOllamaDaemon(targetUrl = 'http://127.0.0.1:11434') {
  const cmd = process.platform === 'win32' ? 'ollama.exe' : 'ollama';
  try {
    const child = spawn(cmd, ['serve'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();
  } catch (err) {
    return { started: false, error: err.message };
  }

  // Wait up to 6 seconds for Ollama to begin listening
  const client = new OllamaClient(targetUrl);
  const deadline = Date.now() + 6000;
  while (Date.now() < deadline) {
    const ok = await client.ping(800);
    if (ok) {
      client.destroy();
      return { started: true, baseUrl: targetUrl };
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  client.destroy();
  return { started: false, error: 'Сервер Ollama не успел запуститься за 6 сек.' };
}

export class OllamaClient {
  constructor(baseUrl = 'http://127.0.0.1:11434') {
    this.baseUrl = normalizeOllamaHost(baseUrl) || 'http://127.0.0.1:11434';
    this.parsedUrl = new URL(this.baseUrl);
    this.isHttps = this.parsedUrl.protocol === 'https:';
    this.agent = this.isHttps
      ? new https.Agent({ keepAlive: true, keepAliveMsecs: 60000, maxSockets: 6 })
      : new http.Agent({ keepAlive: true, keepAliveMsecs: 60000, maxSockets: 6 });
    this.supportsThinkParam = true;
    this.warmedModels = new Map(); // modelName -> numCtx
  }

  setBaseUrl(url) {
    const normalized = normalizeOllamaHost(url);
    if (!normalized || normalized === this.baseUrl) return;
    this.destroy();
    this.baseUrl = normalized;
    this.parsedUrl = new URL(this.baseUrl);
    this.isHttps = this.parsedUrl.protocol === 'https:';
    this.agent = this.isHttps
      ? new https.Agent({ keepAlive: true, keepAliveMsecs: 60000, maxSockets: 6 })
      : new http.Agent({ keepAlive: true, keepAliveMsecs: 60000, maxSockets: 6 });
    this.warmedModels.clear();
  }

  destroy() {
    try {
      this.agent?.destroy();
    } catch {
      // ignore
    }
  }

  /**
   * Low-level JSON request with persistent HTTP keep-alive & TCP_NODELAY.
   */
  requestJson(method, apiPath, body = null, { timeoutMs = 15000, signal = null } = {}) {
    return new Promise((resolve, reject) => {
      const payload = body !== null ? Buffer.from(JSON.stringify(body), 'utf8') : null;
      const transport = this.isHttps ? https : http;
      const reqOptions = {
        protocol: this.parsedUrl.protocol,
        hostname: this.parsedUrl.hostname,
        port: this.parsedUrl.port || (this.isHttps ? 443 : 80),
        path: apiPath,
        method,
        agent: this.agent,
        headers: {
          Accept: 'application/json',
          ...(payload
            ? {
                'Content-Type': 'application/json',
                'Content-Length': payload.length,
              }
            : {}),
        },
      };

      const req = transport.request(reqOptions, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode >= 200 && res.statusCode < 300) {
            if (!raw.trim()) {
              resolve({});
              return;
            }
            try {
              resolve(JSON.parse(raw));
            } catch (e) {
              reject(new Error(`Invalid JSON from Ollama (${apiPath}): ${e.message}`));
            }
          } else {
            let errMsg = raw;
            try {
              const parsed = JSON.parse(raw);
              if (parsed.error) errMsg = parsed.error;
            } catch {
              // keep raw
            }
            const err = new Error(errMsg || `HTTP ${res.statusCode}`);
            err.statusCode = res.statusCode;
            reject(err);
          }
        });
      });

      req.on('socket', (sock) => {
        if (sock && typeof sock.setNoDelay === 'function') {
          sock.setNoDelay(true);
        }
      });

      if (timeoutMs > 0) {
        req.setTimeout(timeoutMs, () => {
          req.destroy(new Error(`Ollama request timeout (${timeoutMs}ms)`));
        });
      }

      const onAbort = () => {
        const abortErr = new Error('Запрос отменён');
        abortErr.name = 'AbortError';
        req.destroy(abortErr);
      };

      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }

      req.on('error', (err) => {
        if (signal) signal.removeEventListener('abort', onAbort);
        reject(err);
      });

      req.on('close', () => {
        if (signal) signal.removeEventListener('abort', onAbort);
      });

      if (payload) req.write(payload);
      req.end();
    });
  }

  async ping(timeoutMs = 1500) {
    try {
      await this.requestJson('GET', '/api/tags', null, { timeoutMs });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Fetch all installed models + currently loaded VRAM models + capabilities.
   */
  async listModels() {
    const [tagsRes, psRes] = await Promise.all([
      this.requestJson('GET', '/api/tags', null, { timeoutMs: 5000 }),
      this.requestJson('GET', '/api/ps', null, { timeoutMs: 3000 }).catch(() => ({ models: [] })),
    ]);

    const loadedMap = new Map();
    for (const m of psRes?.models || []) {
      const key = m.name || m.model;
      if (key) {
        loadedMap.set(key, {
          sizeVram: m.size_vram || 0,
          size: m.size || 0,
          expiresAt: m.expires_at || null,
        });
      }
    }

    const rawModels = tagsRes?.models || [];
    // Inspect capabilities in parallel (best effort, fast timeout)
    const enriched = await Promise.all(
      rawModels.map(async (m) => {
        const name = m.name || m.model;
        const details = m.details || {};
        const paramsB = parseParameterCountB(details.parameter_size, m.size || 0);
        const loadedInfo = loadedMap.get(name) || null;

        let capabilities = [];
        let maxContext = 0;
        let templateHasTools = false;

        try {
          const show = await this.requestJson(
            'POST',
            '/api/show',
            { model: name },
            { timeoutMs: 2500 }
          );
          if (Array.isArray(show?.capabilities)) {
            capabilities = show.capabilities;
          }
          if (typeof show?.template === 'string' && /\.Tools\b/.test(show.template)) {
            templateHasTools = true;
          }
          const modelInfo = show?.model_info || {};
          for (const [k, v] of Object.entries(modelInfo)) {
            if (k.endsWith('.context_length') && typeof v === 'number' && v > 0) {
              maxContext = v;
              break;
            }
          }
        } catch {
          // Graceful fallback if /api/show fails or is slow
        }

        const isEmbedding =
          (capabilities.length > 0 &&
            capabilities.includes('embedding') &&
            !capabilities.includes('completion')) ||
          EMBEDDING_PATTERNS.some((re) => re.test(name));

        const supportsTools =
          capabilities.includes('tools') ||
          templateHasTools;

        const supportsThinking =
          capabilities.includes('thinking') ||
          THINKING_MODEL_PATTERNS.some((re) => re.test(name));

        const supportsVision =
          capabilities.includes('vision') ||
          VISION_MODEL_PATTERNS.some((re) => re.test(name));

        const isOptimalSize = !isEmbedding && paramsB >= 2.5 && paramsB <= 10.5;
        const isCodingModel = !isEmbedding && CODING_MODEL_PATTERNS.some((re) => re.test(name));

        const item = {
          name,
          size: m.size || 0,
          sizeHuman: formatBytes(m.size || 0),
          parameterSize: details.parameter_size || (paramsB ? `${paramsB}B` : '?'),
          paramsB,
          quantization: details.quantization_level || '',
          family: details.family || '',
          modifiedAt: m.modified_at || null,
          isLoaded: Boolean(loadedInfo),
          vramBytes: loadedInfo?.sizeVram || 0,
          capabilities,
          supportsTools,
          supportsThinking,
          supportsVision,
          maxContext,
          isEmbedding,
          isOptimalSize,
          isCodingModel,
          score: 0,
        };
        item.score = scoreModelForCoding(item);
        return item;
      })
    );

    enriched.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return enriched;
  }

  /**
   * Pre-warm model into VRAM/RAM with the exact fixed runner options we will use in chat.
   * Keeping num_ctx / num_thread / num_batch / low_vram identical prevents Ollama from
   * killing the runner and reloading the entire model from SSD on turn 1!
   */
  async warmupModel(modelName, numCtxOrOptions = 8192, keepAlive = '30m') {
    if (!modelName) return { ok: false };
    const options =
      numCtxOrOptions && typeof numCtxOrOptions === 'object'
        ? { ...numCtxOrOptions }
        : { num_ctx: Number(numCtxOrOptions) || 8192 };
    const sig = JSON.stringify(options);
    if (this.warmedModels.get(modelName) === sig) {
      return { ok: true, cached: true };
    }
    const t0 = performance.now();
    try {
      await this.requestJson(
        'POST',
        '/api/chat',
        {
          model: modelName,
          messages: [],
          keep_alive: keepAlive,
          options,
        },
        { timeoutMs: 90000 }
      );
      this.warmedModels.set(modelName, sig);
      return { ok: true, cached: false, ms: Math.round(performance.now() - t0) };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Return currently loaded models in Ollama VRAM / RAM via GET /api/ps.
   */
  async listRunningModels() {
    try {
      const data = await this.requestJson('GET', '/api/ps', null, { timeoutMs: 3000 });
      return Array.isArray(data?.models) ? data.models : [];
    } catch {
      return [];
    }
  }

  /**
   * Immediately unload a model from VRAM / RAM (keep_alive = 0).
   */
  async unloadModel(modelName) {
    if (!modelName) return { ok: false, error: 'Не указано имя модели.' };
    try {
      await this.requestJson(
        'POST',
        '/api/chat',
        {
          model: modelName,
          messages: [],
          keep_alive: 0,
        },
        { timeoutMs: 12000 }
      );
      this.warmedModels.delete(modelName);
      return { ok: true, model: modelName };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  /**
   * Zero-buffering NDJSON streaming call to /api/chat.
   * Streams tokens immediately to onToken/onThinking with TCP_NODELAY & UTF-8 safety.
   */
  async chatStream({
    model,
    messages,
    tools = undefined,
    options = {},
    think = undefined,
    keepAlive = '30m',
    signal = null,
    onToken = null,
    onThinking = null,
    onProgress = null,
  }) {
    const body = {
      model,
      messages,
      stream: true,
      keep_alive: keepAlive,
      options,
    };

    if (Array.isArray(tools) && tools.length > 0) {
      body.tools = tools;
    }
    if (typeof think === 'boolean' && this.supportsThinkParam) {
      body.think = think;
    }

    try {
      return await this._executeChatStream(body, { signal, onToken, onThinking, onProgress });
    } catch (err) {
      // Auto-fallback for older Ollama versions that don't accept the `think` field
      if (
        typeof body.think === 'boolean' &&
        err.statusCode === 400 &&
        /think|unknown field/i.test(err.message || '')
      ) {
        this.supportsThinkParam = false;
        delete body.think;
        return await this._executeChatStream(body, { signal, onToken, onThinking, onProgress });
      }
      throw err;
    }
  }

  _executeChatStream(body, { signal, onToken, onThinking, onProgress }) {
    return new Promise((resolve, reject) => {
      const tStart = performance.now();
      let tFirstToken = null;
      let ttftMs = null;
      let streamedTokens = 0;
      let lastProgressAt = 0;
      let content = '';
      let thinking = '';
      const toolCalls = [];
      let finalChunk = null;

      const emitProgress = (phase, force = false) => {
        if (!onProgress) return;
        const now = performance.now();
        if (!force && now - lastProgressAt < 55) return;
        lastProgressAt = now;
        const genMs = tFirstToken !== null ? Math.max(0, now - tFirstToken) : 0;
        const tokPerSec =
          streamedTokens >= 2 && genMs >= 30
            ? Number(((streamedTokens - 1) / (genMs / 1000)).toFixed(1))
            : streamedTokens > 0 && now - tStart > 0
              ? Number((streamedTokens / ((now - tStart) / 1000)).toFixed(1))
              : 0;
        onProgress({
          tokens: streamedTokens,
          tokPerSec,
          ttftMs: ttftMs ?? Math.round(now - tStart),
          elapsedMs: Math.round(now - tStart),
          genMs: Math.round(genMs),
          phase,
        });
      };

      const payload = Buffer.from(JSON.stringify(body), 'utf8');
      const transport = this.isHttps ? https : http;
      const reqOptions = {
        protocol: this.parsedUrl.protocol,
        hostname: this.parsedUrl.hostname,
        port: this.parsedUrl.port || (this.isHttps ? 443 : 80),
        path: '/api/chat',
        method: 'POST',
        agent: this.agent,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': payload.length,
          Accept: 'application/x-ndjson',
        },
      };

      let settled = false;
      const finish = (err, result) => {
        if (settled) return;
        settled = true;
        if (signal) signal.removeEventListener('abort', onAbort);
        if (err) reject(err);
        else resolve(result);
      };

      const req = transport.request(reqOptions, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          const errChunks = [];
          res.on('data', (c) => errChunks.push(c));
          res.on('end', () => {
            const raw = Buffer.concat(errChunks).toString('utf8');
            let errMsg = raw;
            try {
              const parsed = JSON.parse(raw);
              if (parsed.error) errMsg = parsed.error;
            } catch {
              // keep raw
            }
            const err = new Error(errMsg || `Ollama HTTP ${res.statusCode}`);
            err.statusCode = res.statusCode;
            finish(err);
          });
          return;
        }

        const decoder = new StringDecoder('utf8');
        let lineBuffer = '';

        const processLine = (line) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          let obj;
          try {
            obj = JSON.parse(trimmed);
          } catch {
            return;
          }

          if (obj.error) {
            const err = new Error(obj.error);
            req.destroy(err);
            finish(err);
            return;
          }

          const msg = obj.message;
          if (msg) {
            if (typeof msg.thinking === 'string' && msg.thinking.length > 0) {
              if (tFirstToken === null) {
                tFirstToken = performance.now();
                ttftMs = Math.round(tFirstToken - tStart);
              }
              streamedTokens++;
              thinking += msg.thinking;
              if (onThinking) onThinking(msg.thinking);
              emitProgress('thinking', streamedTokens === 1);
            }
            if (typeof msg.content === 'string' && msg.content.length > 0) {
              if (tFirstToken === null) {
                tFirstToken = performance.now();
                ttftMs = Math.round(tFirstToken - tStart);
              }
              streamedTokens++;
              content += msg.content;
              if (onToken) onToken(msg.content);
              emitProgress('generating', streamedTokens === 1);
            }
            if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
              if (tFirstToken === null) {
                tFirstToken = performance.now();
                ttftMs = Math.round(tFirstToken - tStart);
              }
              streamedTokens++;
              for (const tc of msg.tool_calls) {
                toolCalls.push(tc);
              }
              emitProgress('tool', true);
            }
          }

          if (obj.done) {
            finalChunk = obj;
          }
        };

        res.on('data', (chunk) => {
          lineBuffer += decoder.write(chunk);
          let nlIndex;
          while ((nlIndex = lineBuffer.indexOf('\n')) !== -1) {
            const line = lineBuffer.slice(0, nlIndex);
            lineBuffer = lineBuffer.slice(nlIndex + 1);
            processLine(line);
          }
        });

        res.on('end', () => {
          lineBuffer += decoder.end();
          if (lineBuffer.trim()) {
            processLine(lineBuffer);
          }

          const totalMs = Math.round(performance.now() - tStart);
          const loadMs = finalChunk?.load_duration ? Math.round(finalChunk.load_duration / 1e6) : 0;
          const promptEvalCount = finalChunk?.prompt_eval_count ?? 0;
          const promptEvalMs = finalChunk?.prompt_eval_duration
            ? Math.round(finalChunk.prompt_eval_duration / 1e6)
            : 0;
          const evalCount = finalChunk?.eval_count ?? 0;
          const evalMs = finalChunk?.eval_duration ? Math.round(finalChunk.eval_duration / 1e6) : 0;
          const tokPerSec =
            evalCount > 0 && finalChunk?.eval_duration > 0
              ? Number((evalCount / (finalChunk.eval_duration / 1e9)).toFixed(1))
              : evalCount > 0 && totalMs > 0
                ? Number((evalCount / (totalMs / 1000)).toFixed(1))
                : 0;

          if (body.options?.num_ctx) {
            this.warmedModels.set(body.model, body.options.num_ctx);
          }

          if (onProgress && (evalCount > 0 || streamedTokens > 0)) {
            onProgress({
              tokens: evalCount || streamedTokens,
              tokPerSec,
              ttftMs: ttftMs ?? totalMs,
              elapsedMs: totalMs,
              genMs: evalMs,
              phase: 'done',
            });
          }

          finish(null, {
            content,
            thinking,
            toolCalls,
            metrics: {
              ttftMs: ttftMs ?? totalMs,
              totalMs,
              loadMs,
              promptEvalCount,
              promptEvalMs,
              evalCount,
              evalMs,
              tokPerSec,
              doneReason: finalChunk?.done_reason || 'stop',
            },
          });
        });

        res.on('error', (err) => finish(err));
      });

      req.on('socket', (sock) => {
        if (sock && typeof sock.setNoDelay === 'function') {
          sock.setNoDelay(true);
        }
      });

      const onAbort = () => {
        const abortErr = new Error('Генерация прервана пользователем');
        abortErr.name = 'AbortError';
        req.destroy(abortErr);
        finish(abortErr);
      };

      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }

      req.on('error', (err) => finish(err));

      req.write(payload);
      req.end();
    });
  }

  /**
   * Pull a model from Ollama registry with live streaming progress.
   */
  pullModel(modelName, { onProgress = null, signal = null } = {}) {
    return new Promise((resolve, reject) => {
      const payload = Buffer.from(JSON.stringify({ model: modelName, stream: true }), 'utf8');
      const transport = this.isHttps ? https : http;
      const reqOptions = {
        protocol: this.parsedUrl.protocol,
        hostname: this.parsedUrl.hostname,
        port: this.parsedUrl.port || (this.isHttps ? 443 : 80),
        path: '/api/pull',
        method: 'POST',
        agent: this.agent,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': payload.length,
        },
      };

      let settled = false;
      const finish = (err, val) => {
        if (settled) return;
        settled = true;
        if (signal) signal.removeEventListener('abort', onAbort);
        if (err) reject(err);
        else resolve(val);
      };

      const req = transport.request(reqOptions, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => finish(new Error(Buffer.concat(chunks).toString('utf8'))));
          return;
        }
        const decoder = new StringDecoder('utf8');
        let buf = '';
        res.on('data', (chunk) => {
          buf += decoder.write(chunk);
          let idx;
          while ((idx = buf.indexOf('\n')) !== -1) {
            const line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);
            if (!line) continue;
            try {
              const ev = JSON.parse(line);
              if (ev.error) {
                finish(new Error(ev.error));
                req.destroy();
                return;
              }
              if (onProgress) onProgress(ev);
            } catch {
              // ignore malformed progress line
            }
          }
        });
        res.on('end', () => finish(null, { ok: true, model: modelName }));
        res.on('error', (e) => finish(e));
      });

      const onAbort = () => {
        const err = new Error('Загрузка отменена');
        err.name = 'AbortError';
        req.destroy(err);
        finish(err);
      };
      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }
      req.on('error', (e) => finish(e));
      req.write(payload);
      req.end();
    });
  }

  /**
   * Built-in benchmark: compares raw console speed (like `ollama run`)
   * vs OllamaCode's optimized compact agent prompt with warm KV cache.
   */
  async runSpeedBenchmark({ model, numCtx, systemPrompt, tools, think, signal }) {
    const promptText = 'Напиши короткую функцию суммирования массива на JavaScript (3 строки кода).';

    // Ensure model is warm first so neither test suffers a cold-load penalty
    await this.warmupModel(model, numCtx);

    // 1. Raw console-equivalent request (no system prompt, no tools)
    const rawRes = await this.chatStream({
      model,
      messages: [{ role: 'user', content: promptText }],
      options: { num_ctx: numCtx, num_predict: 64, temperature: 0.2 },
      think,
      signal,
    });

    // 2. Agent request turn 1 (cold KV prefix with compact prompt)
    const agentFirst = await this.chatStream({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: promptText },
      ],
      tools,
      options: { num_ctx: numCtx, num_predict: 64, temperature: 0.2 },
      think,
      signal,
    });

    // 3. Agent request turn 2 (warm KV prefix — typical coding session turn!)
    const agentWarm = await this.chatStream({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: promptText },
        { role: 'assistant', content: agentFirst.content || 'OK' },
        { role: 'user', content: 'Теперь добавь проверку на пустой массив (3 строки).' },
      ],
      tools,
      options: { num_ctx: numCtx, num_predict: 64, temperature: 0.2 },
      think,
      signal,
    });

    return {
      console: rawRes.metrics,
      agentCold: agentFirst.metrics,
      agentWarm: agentWarm.metrics,
    };
  }
}

/**
 * Automatically discover running Ollama server across local candidates.
 * Probes in parallel and selects the highest-priority reachable endpoint.
 */
export async function discoverOllama({ explicitHost = null } = {}) {
  const candidates = [];
  const add = (raw) => {
    const norm = normalizeOllamaHost(raw);
    if (norm && !candidates.includes(norm)) candidates.push(norm);
  };

  if (explicitHost) add(explicitHost);
  if (process.env.OLLAMA_HOST) add(process.env.OLLAMA_HOST);
  // 127.0.0.1 BEFORE localhost to bypass Windows IPv6 ::1 200-2000ms stall
  add('http://127.0.0.1:11434');
  add('http://localhost:11434');
  const wsl = detectWslHostUrl();
  if (wsl) add(wsl);

  const probeResults = await Promise.all(
    candidates.map(async (url) => {
      const client = new OllamaClient(url);
      const ok = await client.ping(1500);
      if (!ok) {
        client.destroy();
        return null;
      }
      return { url, client };
    })
  );

  const winner = probeResults.find(Boolean);
  // Destroy any other probed clients that also responded
  for (const r of probeResults) {
    if (r && r !== winner) r.client.destroy();
  }

  if (!winner) {
    const cli = await checkOllamaCli();
    return {
      connected: false,
      baseUrl: candidates[0] || 'http://127.0.0.1:11434',
      client: new OllamaClient(candidates[0] || 'http://127.0.0.1:11434'),
      models: [],
      recommendedModel: null,
      ollamaCli: cli,
      triedHosts: candidates,
    };
  }

  const models = await winner.client.listModels();
  const chatModels = models.filter((m) => !m.isEmbedding);
  const recommendedModel = chatModels[0] || null;

  return {
    connected: true,
    baseUrl: winner.url,
    client: winner.client,
    models,
    chatModels,
    recommendedModel,
    ollamaCli: { installed: true, version: null },
    triedHosts: candidates,
  };
}
