import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { IMAGE_GEN_MODELS } from './models-catalog.js';

const USER_AGENT = 'OllamaCode/1.0 (+https://github.com/leejet/stable-diffusion.cpp)';

function humanSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} КБ`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} МБ`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
}

/**
 * Pure-Node zero-dependency ZIP archive extractor (supports STORE method 0 and DEFLATE method 8).
 * Safely prevents zip-slip directory traversal.
 */
export async function extractZipBufferToDir(zipBuf, destDir) {
  await fsp.mkdir(destDir, { recursive: true });
  const resolvedDest = path.resolve(destDir);

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBuf.length - 65558);
  for (let i = zipBuf.length - 22; i >= minOffset; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Повреждённый ZIP-архив (не найден заголовок EOCD).');
  }

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);

  const extracted = [];
  let cursor = cdOffset;

  for (let i = 0; i < totalEntries && cursor + 46 <= zipBuf.length; i++) {
    if (zipBuf.readUInt32LE(cursor) !== 0x02014b50) break;
    const method = zipBuf.readUInt16LE(cursor + 10);
    const compSize = zipBuf.readUInt32LE(cursor + 20);
    const nameLen = zipBuf.readUInt16LE(cursor + 28);
    const extraLen = zipBuf.readUInt16LE(cursor + 30);
    const commentLen = zipBuf.readUInt16LE(cursor + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(cursor + 42);
    const entryName = zipBuf.subarray(cursor + 46, cursor + 46 + nameLen).toString('utf8');
    cursor += 46 + nameLen + extraLen + commentLen;

    if (!entryName || entryName.endsWith('/')) continue;

    // Flatten nested release folder if safe, or preserve relative path cleanly
    const cleanRel = entryName.replace(/\\/g, '/').replace(/^\/+/, '');
    const targetPath = path.resolve(resolvedDest, cleanRel);
    const relCheck = path.relative(resolvedDest, targetPath);
    if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) continue;

    if (localHeaderOffset + 30 > zipBuf.length) continue;
    if (zipBuf.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;
    const lNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
    const lExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const rawData = zipBuf.subarray(dataStart, dataStart + compSize);

    let outBuf;
    if (method === 0) {
      outBuf = rawData;
    } else if (method === 8) {
      outBuf = zlib.inflateRawSync(rawData);
    } else {
      continue;
    }

    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
    await fsp.writeFile(targetPath, outBuf);
    extracted.push(targetPath);
  }

  return extracted;
}

/**
 * Pick the best matching stable-diffusion.cpp release asset for the current platform & GPU variant.
 */
export function selectSdReleaseAsset(assets = [], { platform = process.platform, arch = process.arch, variant = 'vulkan' } = {}) {
  const list = Array.isArray(assets) ? assets.filter((a) => a && a.name && a.browser_download_url) : [];
  const lower = (s) => String(s || '').toLowerCase();

  if (platform === 'win32') {
    const winZips = list.filter((a) => lower(a.name).includes('win') && lower(a.name).endsWith('.zip') && !lower(a.name).startsWith('cudart-'));
    if (variant === 'cuda' || variant === 'cuda12') {
      return winZips.find((a) => lower(a.name).includes('cuda12')) || winZips.find((a) => lower(a.name).includes('vulkan')) || winZips[0] || null;
    }
    if (variant === 'cpu') {
      return winZips.find((a) => lower(a.name).includes('-cpu-')) || winZips[0] || null;
    }
    if (variant === 'rocm') {
      return winZips.find((a) => lower(a.name).includes('rocm')) || winZips.find((a) => lower(a.name).includes('vulkan')) || winZips[0] || null;
    }
    // Default: Vulkan (31 MB, works on NVIDIA + AMD + Intel GPUs on Windows!)
    return winZips.find((a) => lower(a.name).includes('vulkan')) || winZips.find((a) => lower(a.name).includes('-cpu-')) || winZips[0] || null;
  }

  if (platform === 'darwin') {
    const macZips = list.filter((a) => (lower(a.name).includes('darwin') || lower(a.name).includes('macos')) && lower(a.name).endsWith('.zip'));
    if (arch === 'arm64') {
      return macZips.find((a) => lower(a.name).includes('arm64')) || macZips[0] || null;
    }
    return macZips[0] || null;
  }

  // Linux
  const linuxZips = list.filter((a) => lower(a.name).includes('linux') && lower(a.name).endsWith('.zip'));
  if (variant === 'cpu') {
    return linuxZips.find((a) => !lower(a.name).includes('vulkan') && !lower(a.name).includes('rocm')) || linuxZips[0] || null;
  }
  return linuxZips.find((a) => lower(a.name).includes('vulkan')) || linuxZips.find((a) => !lower(a.name).includes('rocm')) || linuxZips[0] || null;
}

function walkFilesShallow(dir, maxDepth = 3, depth = 0, out = []) {
  if (depth > maxDepth || !fs.existsSync(dir)) return out;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      walkFilesShallow(full, maxDepth, depth + 1, out);
    } else if (e.isFile()) {
      out.push(full);
    }
  }
  return out;
}

export class ImageGenManager {
  constructor(options = {}) {
    const base = options.baseDir || path.join(os.homedir(), '.ollamacode');
    this.modelsDir = options.modelsDir || path.join(base, 'image-models');
    this.binDir = options.binDir || path.join(base, 'sd-bin');
    this.outDir = options.outDir || path.join(base, 'generated-images');
    this.a1111Url = options.a1111Url || process.env.OLLAMACODE_A1111_URL || 'http://127.0.0.1:7860';
    this.explicitSdBinary = options.sdBinary || process.env.OLLAMACODE_SD_PATH || null;
    this.activeDownloads = new Map();
    this.generatedRegistry = new Map(); // id -> absPath
  }

  findSdBinary() {
    if (this.explicitSdBinary && fs.existsSync(this.explicitSdBinary)) {
      return this.explicitSdBinary;
    }

    const binNames =
      process.platform === 'win32'
        ? ['sd-cli.exe', 'sd.exe']
        : ['sd-cli', 'sd'];

    // 1. Search ~/.ollamacode/sd-bin recursively (release ZIPs may contain subfolders)
    if (fs.existsSync(this.binDir)) {
      const files = walkFilesShallow(this.binDir, 3);
      for (const want of binNames) {
        const hit = files.find((f) => path.basename(f).toLowerCase() === want);
        if (hit) return hit;
      }
    }

    // 2. Search PATH
    const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
    for (const want of binNames) {
      for (const dir of pathDirs) {
        const candidate = path.join(dir, want);
        try {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
        } catch {
          // ignore
        }
      }
    }
    return null;
  }

  async detectA1111(timeoutMs = 700) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      const res = await fetch(`${this.a1111Url}/sdapi/v1/sd-models`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const list = await res.json();
      if (!Array.isArray(list)) return null;
      return {
        url: this.a1111Url,
        models: list.map((m) => m.title || m.model_name).filter(Boolean),
      };
    } catch {
      return null;
    }
  }

  async listInstalledModels() {
    if (!fs.existsSync(this.modelsDir)) return [];
    const entries = await fsp.readdir(this.modelsDir, { withFileTypes: true }).catch(() => []);
    const catalogByFile = new Map(IMAGE_GEN_MODELS.map((m) => [m.filename.toLowerCase(), m]));

    const installed = [];
    for (const e of entries) {
      if (!e.isFile()) continue;
      if (!/\.(safetensors|ckpt|gguf)$/i.test(e.name)) continue;
      const abs = path.join(this.modelsDir, e.name);
      const st = await fsp.stat(abs).catch(() => null);
      if (!st) continue;
      const cat = catalogByFile.get(e.name.toLowerCase());
      const inferredArch = cat?.arch || (/xl|pony|juggernaut.*xl|realvis.*xl/i.test(e.name) ? 'sdxl' : 'sd15');
      installed.push({
        filename: e.name,
        path: abs,
        name: cat?.name || e.name.replace(/\.(safetensors|ckpt|gguf)$/i, ''),
        arch: inferredArch,
        sizeBytes: st.size,
        sizeHuman: humanSize(st.size),
        uncensored: cat ? Boolean(cat.uncensored) : true,
        steps: cat?.steps || (inferredArch === 'sdxl' ? 20 : 22),
        cfg: cat?.cfg || (inferredArch === 'sdxl' ? 5.0 : 7.0),
        width: cat?.width || (inferredArch === 'sdxl' ? 1024 : 512),
        height: cat?.height || (inferredArch === 'sdxl' ? 1024 : 768),
      });
    }
    installed.sort((a, b) => a.name.localeCompare(b.name));
    return installed;
  }

  async listGeneratedImages(limit = 24) {
    if (!fs.existsSync(this.outDir)) return [];
    const entries = await fsp.readdir(this.outDir, { withFileTypes: true }).catch(() => []);
    const items = [];
    for (const e of entries) {
      if (!e.isFile() || !e.name.endsWith('.png')) continue;
      const abs = path.join(this.outDir, e.name);
      const st = await fsp.stat(abs).catch(() => null);
      if (!st) continue;
      const id = e.name.replace(/\.png$/i, '');
      this.generatedRegistry.set(id, abs);
      let meta = {};
      try {
        const metaRaw = await fsp.readFile(abs.replace(/\.png$/i, '.json'), 'utf8');
        meta = JSON.parse(metaRaw);
      } catch {
        // ignore missing sidecar
      }
      items.push({
        id,
        filename: e.name,
        path: abs,
        sizeHuman: humanSize(st.size),
        ts: meta.ts || st.mtimeMs,
        prompt: meta.prompt || '',
        negativePrompt: meta.negativePrompt || '',
        model: meta.model || '',
        width: meta.width || 0,
        height: meta.height || 0,
        steps: meta.steps || 0,
        seed: meta.seed || 0,
        elapsedMs: meta.elapsedMs || 0,
      });
    }
    items.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    return items.slice(0, limit);
  }

  getGeneratedImagePath(id) {
    const clean = String(id || '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (!clean) return null;
    if (this.generatedRegistry.has(clean)) {
      return this.generatedRegistry.get(clean);
    }
    const direct = path.join(this.outDir, clean.endsWith('.png') ? clean : `${clean}.png`);
    if (fs.existsSync(direct)) {
      this.generatedRegistry.set(clean, direct);
      return direct;
    }
    return null;
  }

  /**
   * Delete a single generated PNG image (and its .json metadata sidecar) safely inside outDir.
   */
  async deleteGeneratedImage(id) {
    const raw = String(id || '').trim();
    if (!raw || raw.includes('..') || raw.includes('/') || raw.includes('\\')) {
      throw new Error('Некорректный идентификатор изображения.');
    }
    const cleanId = raw.replace(/\.png$/i, '').replace(/[^a-zA-Z0-9._-]/g, '');
    if (!cleanId) throw new Error('Некорректный идентификатор изображения.');

    const pngPath = path.resolve(this.outDir, `${cleanId}.png`);
    const rootOut = path.resolve(this.outDir);
    if (!pngPath.startsWith(rootOut + path.sep)) {
      throw new Error('Отказ: путь выходит за пределы папки галереи.');
    }

    const existed = fs.existsSync(pngPath);
    if (existed) {
      await fsp.unlink(pngPath);
    }
    const jsonPath = path.resolve(this.outDir, `${cleanId}.json`);
    if (fs.existsSync(jsonPath)) {
      await fsp.unlink(jsonPath).catch(() => {});
    }
    this.generatedRegistry.delete(cleanId);
    this.generatedRegistry.delete(`${cleanId}.png`);

    if (!existed) {
      throw new Error(`Изображение не найдено: ${cleanId}`);
    }
    return { ok: true, id: cleanId, deleted: true };
  }

  /**
   * Delete all generated images and sidecar metadata files in outDir.
   */
  async clearGeneratedImages() {
    if (!fs.existsSync(this.outDir)) {
      this.generatedRegistry.clear();
      return { ok: true, deletedCount: 0 };
    }
    const entries = await fsp.readdir(this.outDir, { withFileTypes: true }).catch(() => []);
    let deletedCount = 0;
    for (const e of entries) {
      if (!e.isFile()) continue;
      if (!/\.(png|json)$/i.test(e.name)) continue;
      const abs = path.join(this.outDir, e.name);
      await fsp.unlink(abs).catch(() => {});
      if (/\.png$/i.test(e.name)) deletedCount++;
    }
    this.generatedRegistry.clear();
    return { ok: true, deletedCount };
  }

  async getStatus() {
    const sdBinary = this.findSdBinary();
    const a1111 = await this.detectA1111();
    const installedModels = await this.listInstalledModels();
    const installedSet = new Set(installedModels.map((m) => m.filename.toLowerCase()));
    const catalog = IMAGE_GEN_MODELS.map((m) => ({
      ...m,
      installed: installedSet.has(m.filename.toLowerCase()),
    }));
    const gallery = await this.listGeneratedImages(20);

    return {
      engine: sdBinary ? 'sd-cpp' : a1111 ? 'a1111' : 'none',
      sdBinary,
      a1111Url: a1111?.url || null,
      a1111Models: a1111?.models || [],
      modelsDir: this.modelsDir,
      binDir: this.binDir,
      outDir: this.outDir,
      installedModels,
      catalog,
      gallery,
    };
  }

  /**
   * Download & extract standalone stable-diffusion.cpp binary (zero Python!) from GitHub Releases.
   */
  async installSdCppEngine({
    variant = 'vulkan',
    releaseApiUrl = 'https://api.github.com/repos/leejet/stable-diffusion.cpp/releases/latest',
    onProgress = () => {},
    signal = null,
  } = {}) {
    onProgress({ status: 'Поиск последней версии stable-diffusion.cpp...', completed: 0, total: 0, pct: 2 });

    const relRes = await fetch(releaseApiUrl, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/vnd.github+json' },
      signal,
    });
    if (!relRes.ok) {
      throw new Error(`Не удалось получить список релизов GitHub (HTTP ${relRes.status})`);
    }
    const relJson = await relRes.json();
    const asset = selectSdReleaseAsset(relJson.assets || [], { variant });
    if (!asset) {
      throw new Error(`Не найден готовый бинарник stable-diffusion.cpp для ${process.platform}/${process.arch}`);
    }

    onProgress({
      status: `Скачивание ${asset.name} (${humanSize(asset.size)})...`,
      completed: 0,
      total: asset.size || 0,
      pct: 5,
    });

    const dlRes = await fetch(asset.browser_download_url, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'follow',
      signal,
    });
    if (!dlRes.ok || !dlRes.body) {
      throw new Error(`Ошибка загрузки движка HTTP ${dlRes.status}`);
    }

    const total = Number(dlRes.headers.get('content-length')) || Number(asset.size) || 0;
    const chunks = [];
    let completed = 0;
    const t0 = Date.now();
    let lastEmit = 0;

    for await (const chunk of dlRes.body) {
      const buf = Buffer.from(chunk);
      chunks.push(buf);
      completed += buf.length;
      const now = Date.now();
      if (now - lastEmit > 160 || (total > 0 && completed >= total)) {
        lastEmit = now;
        const pct = total > 0 ? Math.min(92, Math.round((completed / total) * 88) + 4) : 45;
        const sec = Math.max(0.05, (now - t0) / 1000);
        const mbPerSec = Number((completed / (1024 * 1024) / sec).toFixed(1));
        onProgress({
          status: `Загрузка ${asset.name}: ${humanSize(completed)}${total ? ` / ${humanSize(total)}` : ''} (${mbPerSec} МБ/с)`,
          completed,
          total,
          pct,
          mbPerSec,
        });
      }
    }

    onProgress({ status: 'Распаковка движка stable-diffusion.cpp...', completed, total, pct: 95 });
    const zipBuf = Buffer.concat(chunks);
    await fsp.mkdir(this.binDir, { recursive: true });
    const extracted = await extractZipBufferToDir(zipBuf, this.binDir);

    if (process.platform !== 'win32') {
      for (const f of extracted) {
        const bn = path.basename(f).toLowerCase();
        if (bn === 'sd-cli' || bn === 'sd' || bn === 'sd-server') {
          await fsp.chmod(f, 0o755).catch(() => {});
        }
      }
    }

    const binPath = this.findSdBinary();
    if (!binPath) {
      throw new Error('Архив распакован, но исполняемый файл sd-cli/sd не найден.');
    }

    onProgress({ status: `Движок установлен: ${path.basename(binPath)}`, completed: total, total, pct: 100 });
    return { ok: true, binaryPath: binPath, release: relJson.tag_name || '', asset: asset.name };
  }

  /**
   * Download any catalog or custom-URL image generation model (.safetensors / .ckpt / .gguf) into modelsDir.
   */
  async downloadModel({ id = null, url = null, filename = null, onProgress = () => {}, signal = null } = {}) {
    let targetUrl = url;
    let targetFile = filename;
    let displayName = filename || 'model.safetensors';

    if (id) {
      const cat = IMAGE_GEN_MODELS.find((m) => m.id === id);
      if (!cat) throw new Error(`Неизвестный ID модели в каталоге: ${id}`);
      targetUrl = cat.url;
      targetFile = cat.filename;
      displayName = cat.name;
    }

    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      throw new Error('Укажите корректную прямую ссылку (http/https) на файл .safetensors, .ckpt или .gguf');
    }

    if (!targetFile) {
      const u = new URL(targetUrl);
      targetFile = decodeURIComponent(path.basename(u.pathname)) || `model-${Date.now()}.safetensors`;
    }
    targetFile = targetFile.replace(/[<>:"/\\|?*]/g, '_');
    if (!/\.(safetensors|ckpt|gguf)$/i.test(targetFile)) {
      targetFile += '.safetensors';
    }

    await fsp.mkdir(this.modelsDir, { recursive: true });
    const finalPath = path.join(this.modelsDir, targetFile);
    const partPath = `${finalPath}.part`;

    onProgress({ status: `Подключение к серверу для ${displayName}...`, completed: 0, total: 0, pct: 1 });

    const res = await fetch(targetUrl, {
      headers: { 'User-Agent': USER_AGENT },
      redirect: 'follow',
      signal,
    });
    if (!res.ok || !res.body) {
      throw new Error(`Ошибка загрузки модели HTTP ${res.status} (${targetUrl})`);
    }

    const total = Number(res.headers.get('content-length')) || 0;
    const ws = fs.createWriteStream(partPath);
    let completed = 0;
    const t0 = Date.now();
    let lastEmit = 0;

    try {
      for await (const chunk of res.body) {
        const buf = Buffer.from(chunk);
        if (!ws.write(buf)) {
          await new Promise((r) => ws.once('drain', r));
        }
        completed += buf.length;
        const now = Date.now();
        if (now - lastEmit > 180 || (total > 0 && completed >= total)) {
          lastEmit = now;
          const pct = total > 0 ? Math.min(99, Math.round((completed / total) * 100)) : 30;
          const sec = Math.max(0.05, (now - t0) / 1000);
          const mbPerSec = Number((completed / (1024 * 1024) / sec).toFixed(1));
          onProgress({
            status: `Скачивание ${targetFile}: ${humanSize(completed)}${total ? ` / ${humanSize(total)}` : ''} (${mbPerSec} МБ/с)`,
            completed,
            total,
            pct,
            mbPerSec,
          });
        }
      }
      await new Promise((resolve, reject) => {
        ws.on('finish', resolve);
        ws.on('error', reject);
        ws.end();
      });
      await fsp.rename(partPath, finalPath);
    } catch (err) {
      ws.destroy();
      await fsp.unlink(partPath).catch(() => {});
      throw err;
    }

    onProgress({ status: `✓ Модель ${targetFile} успешно скачана!`, completed, total: total || completed, pct: 100 });
    return { ok: true, filename: targetFile, path: finalPath, sizeBytes: completed, sizeHuman: humanSize(completed) };
  }

  async deleteModel(filename) {
    const clean = path.basename(String(filename || ''));
    if (!clean) throw new Error('Не указано имя файла модели.');
    const target = path.resolve(this.modelsDir, clean);
    const rel = path.relative(path.resolve(this.modelsDir), target);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error('Недопустимый путь к модели.');
    }
    if (!fs.existsSync(target)) {
      throw new Error(`Файл модели не найден: ${clean}`);
    }
    await fsp.unlink(target);
    return { ok: true, filename: clean };
  }

  /**
   * Generate an image locally via stable-diffusion.cpp (sd-cli) or Automatic1111/Forge API.
   */
  async generateImage({
    prompt = '',
    negativePrompt = 'lowres, bad anatomy, bad hands, blurry, worst quality, low quality, jpeg artifacts',
    modelFile = null,
    width = 512,
    height = 768,
    steps = 20,
    cfg = 7.0,
    seed = -1,
    onProgress = () => {},
    signal = null,
  } = {}) {
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) throw new Error('Введите описание (prompt) для генерации изображения.');

    await fsp.mkdir(this.outDir, { recursive: true });
    const id = `img-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const outPath = path.join(this.outDir, `${id}.png`);
    const actualSeed = Number.isInteger(Number(seed)) && Number(seed) >= 0 ? Number(seed) : Math.floor(Math.random() * 2147483647);
    const w = Math.max(256, Math.min(2048, Math.round((Number(width) || 512) / 64) * 64));
    const h = Math.max(256, Math.min(2048, Math.round((Number(height) || 512) / 64) * 64));
    const stCount = Math.max(1, Math.min(80, Number(steps) || 20));
    const cfgVal = Math.max(1.0, Math.min(20.0, Number(cfg) || 7.0));
    const t0 = Date.now();

    const sdBin = this.findSdBinary();
    const installed = await this.listInstalledModels();

    if (sdBin) {
      let chosen = null;
      if (modelFile) {
        chosen = installed.find((m) => m.filename === modelFile || m.name === modelFile) || null;
      }
      if (!chosen) chosen = installed[0] || null;
      if (!chosen) {
        throw new Error('Сначала скачайте хотя бы одну модель генерации изображений во вкладке «🎨 Генерация фото».');
      }

      const cliArgs = [
        '-m', chosen.path,
        '-p', cleanPrompt,
        '-n', String(negativePrompt || ''),
        '-W', String(w),
        '-H', String(h),
        '--steps', String(stCount),
        '--cfg-scale', String(cfgVal),
        '-s', String(actualSeed),
        '-o', outPath,
      ];
      if (chosen.arch === 'sdxl' || w >= 1024 || h >= 1024) {
        cliArgs.push('--vae-tiling');
      }

      onProgress({ status: `Запуск ${chosen.name} (${w}×${h}, ${stCount} шагов)...`, step: 0, totalSteps: stCount, pct: 5 });

      await new Promise((resolve, reject) => {
        const child = spawn(sdBin, cliArgs, {
          cwd: path.dirname(sdBin),
          windowsHide: true,
        });

        let stderrBuf = '';
        const parseProgressLine = (chunkStr) => {
          stderrBuf += chunkStr;
          if (stderrBuf.length > 8000) stderrBuf = stderrBuf.slice(-8000);
          // Match stable-diffusion.cpp progress like "| 4/20 - 1.2s/it" or "step 4/20"
          const m = chunkStr.match(/(\d+)\s*\/\s*(\d+)/);
          if (m) {
            const cur = Number(m[1]);
            const tot = Number(m[2]);
            if (tot > 0 && cur <= tot) {
              const pct = Math.min(98, Math.round((cur / tot) * 90) + 5);
              onProgress({ status: `Генерация шаг ${cur}/${tot}...`, step: cur, totalSteps: tot, pct });
            }
          }
        };

        child.stdout.on('data', (d) => parseProgressLine(d.toString('utf8')));
        child.stderr.on('data', (d) => parseProgressLine(d.toString('utf8')));

        const onAbort = () => {
          try { child.kill('SIGTERM'); } catch {}
          reject(new Error('Генерация изображения отменена.'));
        };
        if (signal) signal.addEventListener('abort', onAbort, { once: true });

        child.on('error', (err) => {
          if (signal) signal.removeEventListener('abort', onAbort);
          reject(new Error(`Не удалось запустить sd-cli: ${err.message}`));
        });

        child.on('close', (code) => {
          if (signal) signal.removeEventListener('abort', onAbort);
          if (code === 0 && fs.existsSync(outPath)) {
            resolve();
          } else {
            reject(new Error(`Ошибка генерации (код ${code}): ${stderrBuf.trim().slice(-320)}`));
          }
        });
      });

      const elapsedMs = Date.now() - t0;
      const meta = {
        id,
        filename: `${id}.png`,
        path: outPath,
        prompt: cleanPrompt,
        negativePrompt: String(negativePrompt || ''),
        model: chosen.name,
        width: w,
        height: h,
        steps: stCount,
        cfg: cfgVal,
        seed: actualSeed,
        elapsedMs,
        ts: Date.now(),
      };
      await fsp.writeFile(outPath.replace(/\.png$/i, '.json'), JSON.stringify(meta, null, 2), 'utf8');
      this.generatedRegistry.set(id, outPath);
      onProgress({ status: `✓ Готово за ${(elapsedMs / 1000).toFixed(1)}с!`, step: stCount, totalSteps: stCount, pct: 100 });
      return { ok: true, ...meta };
    }

    // Fallback: local Automatic1111 / SD WebUI Forge API (127.0.0.1:7860)
    const a1111 = await this.detectA1111(1200);
    if (a1111) {
      onProgress({ status: 'Генерация через локальный WebUI Forge / A1111...', step: 0, totalSteps: stCount, pct: 20 });
      const res = await fetch(`${a1111.url}/sdapi/v1/txt2img`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          negative_prompt: String(negativePrompt || ''),
          width: w,
          height: h,
          steps: stCount,
          cfg_scale: cfgVal,
          seed: actualSeed,
        }),
        signal,
      });
      if (!res.ok) throw new Error(`Ошибка Forge/A1111 HTTP ${res.status}`);
      const json = await res.json();
      const b64 = json.images?.[0];
      if (!b64) throw new Error('Forge/A1111 не вернул изображение.');
      await fsp.writeFile(outPath, Buffer.from(b64, 'base64'));
      const elapsedMs = Date.now() - t0;
      const meta = {
        id,
        filename: `${id}.png`,
        path: outPath,
        prompt: cleanPrompt,
        negativePrompt: String(negativePrompt || ''),
        model: modelFile || a1111.models[0] || 'Forge/A1111',
        width: w,
        height: h,
        steps: stCount,
        cfg: cfgVal,
        seed: actualSeed,
        elapsedMs,
        ts: Date.now(),
      };
      await fsp.writeFile(outPath.replace(/\.png$/i, '.json'), JSON.stringify(meta, null, 2), 'utf8');
      this.generatedRegistry.set(id, outPath);
      onProgress({ status: `✓ Готово за ${(elapsedMs / 1000).toFixed(1)}с!`, step: stCount, totalSteps: stCount, pct: 100 });
      return { ok: true, ...meta };
    }

    throw new Error(
      'Движок генерации изображений не установлен. Откройте «🎨 Генерация фото» и нажмите «Установить движок stable-diffusion.cpp (31 МБ)» — Python не нужен!'
    );
  }
}
