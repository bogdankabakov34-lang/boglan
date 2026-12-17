import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { IMAGE_GEN_MODELS } from './models-catalog.js';
import { SystemTelemetry } from './telemetry.js';

const USER_AGENT = 'OllamaCode/1.7 (+https://github.com/leejet/stable-diffusion.cpp)';

export const SD_VARIANTS = ['vulkan', 'cuda12', 'rocm', 'cpu'];
export const IMAGE_BACKENDS = [
  'auto',
  'cloud_auto',
  'cloudflare_img',
  'pollinations',
  'aihorde',
  'vulkan',
  'cuda12',
  'rocm',
  'cpu',
  'a1111',
  'comfyui',
  'openai_api',
];
export const QUANT_TYPES = ['auto', 'f16', 'q8_0', 'q5_0', 'q4_k'];
export const SAMPLERS = ['euler_a', 'euler', 'dpm++2m', 'dpm++2s_a', 'lcm', 'heun'];

function humanSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} КБ`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} МБ`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
}

/**
 * Strip ANSI escape sequences, CR carriage overwrites, and ASCII progress bars like |#####|
 */
export function stripAnsiAndControl(raw = '') {
  return String(raw || '')
    // eslint-disable-next-line no-control-regex
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/\x1b\][^\x07]*\x07/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ' ')
    .replace(/\|[#=\-\s]{4,}\|/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Turn raw stable-diffusion.cpp exit codes & stderr into a clean, actionable Russian diagnosis.
 */
export function diagnoseSdError(exitCode, rawStderr = '', { backend = 'vulkan', hasCpuFallback = false } = {}) {
  const clean = stripAnsiAndControl(rawStderr);
  const lower = clean.toLowerCase();
  const codeNum = Number(exitCode);

  const isVulkanOom =
    /failed to allocate vulkan\d*\s+buffer|ggml_backend_sched_alloc|failed to reserve graph buffers|out of memory|cuda error.*out of memory|hip error.*out of memory|not enough.*memory/i.test(
      clean
    );
  const isStackOverrun = codeNum === 3221226505 || codeNum === -1073740791 || /0xc0000409/i.test(lower);
  const isAccessViolation = codeNum === 3221225477 || codeNum === -1073741819 || /0xc0000005/i.test(lower);
  const isIllegalInstr = codeNum === 3221225501 || codeNum === -1073741795 || /0xc000001d/i.test(lower);
  const isFileOpenErr = /failed to open|cannot open|no such file|invalid model|corrupt/i.test(lower);

  // Extract requested buffer size in MB/GB when Vulkan reports bytes
  let bufSizeText = '';
  const bufMatch = clean.match(/buffer of size\s+(\d+)/i);
  if (bufMatch) {
    const bytes = Number(bufMatch[1]);
    if (Number.isFinite(bytes) && bytes > 1024 * 1024) {
      bufSizeText = ` (~${humanSize(bytes)})`;
    }
  }

  if (isVulkanOom) {
    return {
      category: 'vram_oom',
      retryableWithLowVram: true,
      retryableWithCpu: true,
      shortTitle: `Не хватило видеопамяти (VRAM${bufSizeText})`,
      message:
        `Не хватило видеопамяти GPU${bufSizeText} на движке ${backend.toUpperCase()}. ` +
        `Уменьшите ползунок «Лимит GPU / VRAM» в настройках, включите «Flash Attention» + «Offload в RAM» + «Выгружать Ollama», уменьшите размер картинки до 512×512 или переключитесь на CPU.`,
      details: clean.slice(-260),
    };
  }

  if (isStackOverrun || isAccessViolation) {
    const hex = isStackOverrun ? '0xC0000409' : '0xC0000005';
    return {
      category: 'driver_crash',
      retryableWithLowVram: true,
      retryableWithCpu: true,
      shortTitle: `Сбой драйвера ${backend.toUpperCase()} (${hex})`,
      message:
        `Движок ${backend.toUpperCase()} аварийно завершился в видеодрайвере (код ${codeNum} / ${hex}). ` +
        `Обычно это происходит из-за нехватки VRAM (или занятой VRAM моделью Ollama), бага драйвера Vulkan или выбора встроенной видеокарты Vulkan0. ` +
        (hasCpuFallback
          ? `Рекомендуется переключить движок на CPU или CUDA 12 (для NVIDIA) во вкладке «⚙️ Движок и Ресурсы».`
          : `Откройте «⚙️ Движок и Ресурсы»: для NVIDIA установите CUDA 12, либо установите стабильный CPU-движок (~19 МБ) или снизьте ползунок VRAM.`),
      details: clean.slice(-240),
    };
  }

  if (isIllegalInstr) {
    return {
      category: 'cpu_isa',
      retryableWithLowVram: false,
      retryableWithCpu: false,
      shortTitle: 'Процессор не поддерживает инструкции сборки (AVX2/AVX512)',
      message:
        `Сбой (код ${codeNum} / 0xC000001D): процессор не поддерживает инструкции этой сборки движка. Попробуйте другой вариант движка во вкладке «⚙️ Движок и Ресурсы».`,
      details: clean.slice(-220),
    };
  }

  if (isFileOpenErr) {
    return {
      category: 'file_error',
      retryableWithLowVram: false,
      retryableWithCpu: false,
      shortTitle: 'Ошибка чтения файла модели',
      message:
        `Движок не смог прочитать файл модели (возможно, файл недокачался или повреждён). Попробуйте перескачать модель.`,
      details: clean.slice(-220),
    };
  }

  return {
    category: 'unknown',
    retryableWithLowVram: backend !== 'cpu',
    retryableWithCpu: backend !== 'cpu',
    shortTitle: `Ошибка генерации (код ${codeNum})`,
    message: `Ошибка генерации (код ${codeNum}): ${clean.slice(-260) || 'процесс завершился с ошибкой'}`,
    details: clean.slice(-260),
  };
}

/**
 * Pure-Node zero-dependency ZIP archive extractor (supports STORE method 0 and DEFLATE method 8).
 * Safely prevents zip-slip directory traversal.
 */
export async function extractZipBufferToDir(zipBuf, destDir) {
  await fsp.mkdir(destDir, { recursive: true });
  const resolvedDest = path.resolve(destDir);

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
export function selectSdReleaseAsset(assets = [], { platform = process.platform, arch = process.arch, variant = 'vulkan', isWow64 = Boolean(process.env.PROCESSOR_ARCHITEW6432) } = {}) {
  const list = Array.isArray(assets) ? assets.filter((a) => a && a.name && a.browser_download_url) : [];
  const lower = (s) => String(s || '').toLowerCase();

  if (platform === 'win32') {
    const winZips = list.filter((a) => lower(a.name).includes('win') && lower(a.name).endsWith('.zip') && !lower(a.name).startsWith('cudart-'));
    // Pure 32-bit Windows 10 x32 cannot execute x64 binaries (WOW64 on Win11/Win10 x64 CAN!)
    const candidateZips =
      arch === 'ia32' && !isWow64
        ? winZips.filter((a) => (lower(a.name).includes('x86') || lower(a.name).includes('win32') || lower(a.name).includes('i386')) && !lower(a.name).includes('x64'))
        : winZips;
    if (candidateZips.length === 0) return null;

    if (variant === 'cuda' || variant === 'cuda12') {
      return (
        candidateZips.find((a) => lower(a.name).includes('cuda12')) ||
        candidateZips.find((a) => lower(a.name).includes('cuda')) ||
        candidateZips.find((a) => lower(a.name).includes('vulkan')) ||
        candidateZips[0] ||
        null
      );
    }
    if (variant === 'cpu') {
      return (
        candidateZips.find((a) => lower(a.name).includes('avx2') && !lower(a.name).includes('vulkan') && !lower(a.name).includes('cuda') && !lower(a.name).includes('rocm')) ||
        candidateZips.find((a) => lower(a.name).includes('-cpu-')) ||
        candidateZips.find((a) => lower(a.name).includes('noavx')) ||
        candidateZips[0] ||
        null
      );
    }
    if (variant === 'rocm') {
      return candidateZips.find((a) => lower(a.name).includes('rocm')) || candidateZips.find((a) => lower(a.name).includes('vulkan')) || candidateZips[0] || null;
    }
    return candidateZips.find((a) => lower(a.name).includes('vulkan')) || candidateZips.find((a) => lower(a.name).includes('-cpu-')) || candidateZips[0] || null;
  }

  if (platform === 'darwin') {
    const macZips = list.filter((a) => (lower(a.name).includes('darwin') || lower(a.name).includes('macos')) && lower(a.name).endsWith('.zip'));
    if (arch === 'arm64') {
      return macZips.find((a) => lower(a.name).includes('arm64')) || macZips[0] || null;
    }
    return macZips[0] || null;
  }

  // Linux (x64 & arm64)
  const allLinux = list.filter((a) => lower(a.name).includes('linux') && lower(a.name).endsWith('.zip'));
  const linuxZips =
    arch === 'arm64'
      ? allLinux.filter((a) => lower(a.name).includes('arm64') || lower(a.name).includes('aarch64'))
      : allLinux.filter((a) => !lower(a.name).includes('arm64') && !lower(a.name).includes('aarch64'));
  const pool = linuxZips.length > 0 ? linuxZips : arch === 'arm64' ? [] : allLinux;
  if (pool.length === 0) return null;

  if (variant === 'cpu') {
    return pool.find((a) => !lower(a.name).includes('vulkan') && !lower(a.name).includes('rocm') && !lower(a.name).includes('cuda')) || pool[0] || null;
  }
  if (variant === 'cuda' || variant === 'cuda12') {
    return pool.find((a) => lower(a.name).includes('cuda')) || pool.find((a) => lower(a.name).includes('vulkan')) || pool[0] || null;
  }
  if (variant === 'rocm') {
    return pool.find((a) => lower(a.name).includes('rocm')) || pool.find((a) => lower(a.name).includes('vulkan')) || pool[0] || null;
  }
  return pool.find((a) => lower(a.name).includes('vulkan')) || pool.find((a) => !lower(a.name).includes('rocm')) || pool[0] || null;
}

/**
 * On Windows, C++ CLI tools built without UTF-8 manifest can fail or crash with 0xC0000409
 * when passed Cyrillic paths like `C:\Users\Богдан\.ollamacode\...`.
 * Convert to a pure-ASCII Windows 8.3 short path or lightweight NTFS hardlink in ASCII temp dir.
 */
function hasNonAscii(p) {
  return /[^\x20-\x7E]/.test(String(p || ''));
}

function getWindowsShortPathSync(targetPath) {
  if (process.platform !== 'win32') return targetPath;
  try {
    const out = execFileSync('cmd.exe', ['/d', '/c', `for %I in ("${targetPath}") do @echo %~sI`], {
      timeout: 1500,
      windowsHide: true,
      encoding: 'utf8',
    }).trim();
    if (out && !hasNonAscii(out) && fs.existsSync(out)) return out;
  } catch {
    // 8.3 short names may be disabled on the volume
  }
  return null;
}

async function resolveWindowsAsciiModelPath(modelPath) {
  if (process.platform !== 'win32' || !hasNonAscii(modelPath)) return modelPath;
  const shortP = getWindowsShortPathSync(modelPath);
  if (shortP) return shortP;

  // Fallback: create a zero-copy NTFS hardlink in an ASCII folder on the same drive
  try {
    const driveRoot = path.parse(modelPath).root || 'C:\\';
    const asciiDir = path.join(driveRoot, 'Users', 'Public', '.ollamacode-ascii-models');
    if (!hasNonAscii(asciiDir)) {
      await fsp.mkdir(asciiDir, { recursive: true });
      const hash = crypto.createHash('sha1').update(modelPath).digest('hex').slice(0, 10);
      const ext = path.extname(modelPath) || '.safetensors';
      const safeName = `${hash}${ext}`;
      const linkPath = path.join(asciiDir, safeName);
      if (!fs.existsSync(linkPath)) {
        await fsp.link(modelPath, linkPath);
      }
      if (fs.existsSync(linkPath)) return linkPath;
    }
  } catch {
    // ignore if cross-volume or permissions prevent hardlink
  }
  return modelPath;
}

async function resolveWindowsAsciiOutPath(outPath) {
  if (process.platform !== 'win32' || !hasNonAscii(outPath)) return { cliOutPath: outPath, needsCopyBack: false };
  const dirShort = getWindowsShortPathSync(path.dirname(outPath));
  if (dirShort) {
    return { cliOutPath: path.join(dirShort, path.basename(outPath)), needsCopyBack: false };
  }
  const tmpDir = path.join(process.env.SystemRoot ? path.parse(process.env.SystemRoot).root : 'C:\\', 'Users', 'Public', '.ollamacode-ascii-out');
  try {
    await fsp.mkdir(tmpDir, { recursive: true });
    return { cliOutPath: path.join(tmpDir, path.basename(outPath)), needsCopyBack: true };
  } catch {
    return { cliOutPath: outPath, needsCopyBack: false };
  }
}

/**
 * Analyze detected PC hardware and produce optimal ImageGen backend + resource slider defaults.
 */
export function buildHardwareRecommendation(hw = {}) {
  const cpuCores = Math.max(1, Number(hw?.cpu?.cores) || os.cpus()?.length || 4);
  const ramTotalGb = Number(((Number(hw?.ram?.totalBytes) || os.totalmem()) / 1024 ** 3).toFixed(1));
  const ramFreeGb = Number(((Number(hw?.ram?.freeBytes) || os.freemem()) / 1024 ** 3).toFixed(1));
  const gpus = Array.isArray(hw?.gpus) ? hw.gpus : [];

  // Prefer discrete GPU with highest VRAM
  let primaryGpu = null;
  for (const g of gpus) {
    if (!primaryGpu) {
      primaryGpu = g;
      continue;
    }
    const gScore = (g.integrated ? 0 : 100000) + (Number(g.vramTotalMb) || 0);
    const pScore = (primaryGpu.integrated ? 0 : 100000) + (Number(primaryGpu.vramTotalMb) || 0);
    if (gScore > pScore) primaryGpu = g;
  }

  const vramGb = primaryGpu ? Number(((Number(primaryGpu.vramTotalMb) || 0) / 1024).toFixed(1)) : 0;
  const vendor = primaryGpu?.vendor || 'none';
  const hasDiscreteGpu = Boolean(primaryGpu && !primaryGpu.integrated && vramGb >= 2.0);
  const recommendedCpuThreads = Math.max(1, Math.min(cpuCores, Math.round(cpuCores * 0.75)));

  let recommendedBackend = 'cpu';
  let recommendedVariant = 'cpu';
  let vramLimitPct = 0;
  let quantType = 'q8_0';
  let offloadToCpu = true;
  let clipOnCpu = true;
  let vaeOnCpu = true;
  let vaeTiling = true;
  let diffusionFa = true;
  let profileName = 'CPU (Стабильный)';
  let summary = '';

  if (hasDiscreteGpu) {
    recommendedBackend = vendor === 'nvidia' ? 'cuda12' : 'vulkan';
    recommendedVariant = recommendedBackend;
    if (vramGb >= 10) {
      vramLimitPct = 85;
      quantType = 'f16';
      offloadToCpu = false;
      clipOnCpu = false;
      vaeOnCpu = false;
      vaeTiling = false;
      profileName = 'Высокая производительность GPU';
      summary = `${primaryGpu.name} (${vramGb} ГБ VRAM) — запас отличный! Можно генерировать SD 1.5 и SDXL на полной скорости.`;
    } else if (vramGb >= 6) {
      vramLimitPct = 70;
      quantType = 'f16';
      offloadToCpu = false;
      clipOnCpu = true;
      vaeOnCpu = false;
      vaeTiling = true;
      profileName = 'Сбалансированный GPU (6–8 ГБ)';
      summary = `${primaryGpu.name} (${vramGb} ГБ VRAM) — рекомендуются Flash Attention, VAE Tiling и CLIP на CPU, чтобы избежать нехватки буфера.`;
    } else {
      vramLimitPct = 50;
      quantType = 'q8_0';
      offloadToCpu = true;
      clipOnCpu = true;
      vaeOnCpu = true;
      vaeTiling = true;
      profileName = 'Экономный GPU (≤ 4–5 ГБ VRAM)';
      summary = `${primaryGpu.name} (${vramGb} ГБ VRAM) — включены Offload в RAM, Flash Attention, Q8_0 и VAE/CLIP на CPU для защиты от вылетов OOM.`;
    }
  } else if (primaryGpu && vramGb >= 2.0) {
    recommendedBackend = 'vulkan';
    recommendedVariant = 'vulkan';
    vramLimitPct = 40;
    quantType = 'q8_0';
    offloadToCpu = true;
    clipOnCpu = true;
    vaeOnCpu = true;
    vaeTiling = true;
    profileName = 'Встроенная GPU + RAM Offload';
    summary = `Обнаружена встроенная графика ${primaryGpu.name}. Включена максимальная экономия памяти; при сбоях драйвера используйте режим CPU.`;
  } else {
    recommendedBackend = 'cpu';
    recommendedVariant = 'cpu';
    vramLimitPct = 0;
    quantType = ramTotalGb >= 12 ? 'q8_0' : 'q4_k';
    profileName = 'Процессор (CPU)';
    summary = `Дискретная видеокарта не найдена — оптимален стабильный CPU-движок (${recommendedCpuThreads}/${cpuCores} потоков, ${quantType.toUpperCase()}).`;
  }

  return {
    cpuModel: hw?.cpu?.model || 'CPU',
    cpuCores,
    ramTotalGb,
    ramFreeGb,
    gpus,
    primaryGpu,
    primaryGpuIndex: primaryGpu ? primaryGpu.index : 0,
    vramGb,
    vendor,
    hasDiscreteGpu,
    recommendedBackend,
    recommendedVariant,
    profileName,
    summary,
    recommendedSettings: {
      backend: 'auto',
      vramLimitPct,
      ramLimitPct: ramTotalGb >= 16 ? 75 : 65,
      cpuThreads: recommendedCpuThreads,
      quantType,
      offloadToCpu,
      clipOnCpu,
      vaeOnCpu,
      vaeTiling,
      diffusionFa,
      unloadOllamaBeforeGen: true,
      autoFallbackOnError: true,
      gpuDeviceIndex: primaryGpu ? primaryGpu.index : 0,
    },
  };
}

/**
 * Estimate VRAM & RAM usage for current image dimensions, model architecture & resource sliders.
 */
export function estimateResourceUsage({ width = 512, height = 512, modelArch = 'sd15', settings = {}, hw = {} } = {}) {
  const isSdxl = String(modelArch || '').toLowerCase().includes('xl') || width >= 1024 || height >= 1024;
  const vramPct = Math.max(0, Math.min(100, Number(settings.vramLimitPct ?? 70)));
  const rec = hw?.vramGb !== undefined ? hw : buildHardwareRecommendation(hw);
  const totalVramGb = Number(rec.vramGb) || 0;
  const totalRamGb = Number(rec.ramTotalGb) || 8;

  const isCpuOnly = settings.backend === 'cpu' || vramPct === 0 || (!rec.primaryGpu && settings.backend === 'auto');

  // Resolve effective memory flags from slider + explicit overrides
  const targetVramBudgetGb = totalVramGb > 0 ? Number(((totalVramGb * vramPct) / 100).toFixed(1)) : 0;
  const autoLowVram = !isCpuOnly && (vramPct <= 45 || (targetVramBudgetGb > 0 && targetVramBudgetGb <= 3.8));
  const autoMedVram = !isCpuOnly && !autoLowVram && (vramPct <= 72 || (targetVramBudgetGb > 0 && targetVramBudgetGb <= 6.5));

  const offloadToCpu = settings.offloadToCpu !== null && settings.offloadToCpu !== undefined ? Boolean(settings.offloadToCpu) : autoLowVram || (isSdxl && autoMedVram);
  const clipOnCpu = settings.clipOnCpu !== null && settings.clipOnCpu !== undefined ? Boolean(settings.clipOnCpu) : autoLowVram || autoMedVram;
  const vaeOnCpu = settings.vaeOnCpu !== null && settings.vaeOnCpu !== undefined ? Boolean(settings.vaeOnCpu) : autoLowVram;
  const vaeTiling = settings.vaeTiling !== undefined ? Boolean(settings.vaeTiling) : true;
  const diffusionFa = settings.diffusionFa !== undefined ? Boolean(settings.diffusionFa) : true;

  let quantType = settings.quantType || 'auto';
  if (quantType === 'auto') {
    if (isCpuOnly) quantType = totalRamGb >= 14 ? 'q8_0' : 'q4_k';
    else if (autoLowVram) quantType = 'q8_0';
    else quantType = 'f16';
  }

  const quantMul = quantType === 'q4_k' ? 0.36 : quantType === 'q5_0' ? 0.44 : quantType === 'q8_0' ? 0.58 : 1.0;
  const baseWeightsGb = (isSdxl ? 6.2 : 2.0) * quantMul;
  const pixelsFactor = Math.max(0.5, (width * height) / (512 * 512));
  const graphGb = (isSdxl ? 1.4 : 0.95) * Math.min(2.2, Math.sqrt(pixelsFactor)) * (diffusionFa ? 0.35 : 1.0);
  const vaeGb = (vaeTiling ? 0.25 : 0.85) * Math.min(2.0, pixelsFactor * 0.5);
  const clipGb = isSdxl ? 1.3 : 0.45;

  let estVramGb = 0;
  let estRamGb = 0.8;

  if (isCpuOnly) {
    estVramGb = 0;
    estRamGb = Number((baseWeightsGb + graphGb + vaeGb + clipGb + 0.5).toFixed(1));
  } else {
    const weightsInVram = offloadToCpu ? baseWeightsGb * 0.28 : baseWeightsGb;
    const weightsInRam = offloadToCpu ? baseWeightsGb * 0.9 : baseWeightsGb * 0.25;
    estVramGb = Number((weightsInVram + graphGb + (vaeOnCpu ? 0 : vaeGb) + (clipOnCpu ? 0 : clipGb)).toFixed(1));
    estRamGb = Number((weightsInRam + (vaeOnCpu ? vaeGb : 0) + (clipOnCpu ? clipGb : 0) + 0.7).toFixed(1));
  }

  let warning = null;
  if (!isCpuOnly && totalVramGb > 0 && estVramGb > totalVramGb * 0.92) {
    warning = `Прогноз VRAM (~${estVramGb} ГБ) близок к пределу видеокарты (${totalVramGb} ГБ) — снизьте ползунок GPU или размер картинки.`;
  } else if (estRamGb > totalRamGb * 0.88) {
    warning = `Прогноз RAM (~${estRamGb} ГБ) близок к пределу ОЗУ (${totalRamGb} ГБ) — выберите квантование Q8_0 или Q4_K.`;
  }

  return {
    isCpuOnly,
    targetVramBudgetGb,
    estimatedVramGb: estVramGb,
    estimatedRamGb: estRamGb,
    effectiveFlags: {
      offloadToCpu,
      clipOnCpu,
      vaeOnCpu,
      vaeTiling,
      diffusionFa,
      quantType,
    },
    warning,
  };
}

/**
 * Build deterministic CLI arguments for stable-diffusion.cpp respecting hardware & resource sliders.
 */
export function buildSdCliArgs({
  modelPath,
  outPath,
  prompt,
  negativePrompt = '',
  width = 512,
  height = 512,
  steps = 20,
  cfg = 7.0,
  seed = 42,
  modelArch = 'sd15',
  settings = {},
  hw = {},
  backend = 'vulkan',
  forceSafeMode = false,
} = {}) {
  const effectiveSettings = forceSafeMode
    ? {
        ...settings,
        vramLimitPct: Math.min(35, Number(settings.vramLimitPct ?? 35)),
        offloadToCpu: true,
        clipOnCpu: true,
        vaeOnCpu: true,
        vaeTiling: true,
        diffusionFa: true,
        quantType: settings.quantType && settings.quantType !== 'auto' && settings.quantType !== 'f16' ? settings.quantType : 'q8_0',
      }
    : settings;

  const est = estimateResourceUsage({ width, height, modelArch, settings: effectiveSettings, hw });
  const f = est.effectiveFlags;
  const maxCores = Math.max(1, Number(hw?.cpuCores || hw?.cpu?.cores) || os.cpus()?.length || 4);
  const threads = Math.max(1, Math.min(maxCores, Number(effectiveSettings.cpuThreads) || Math.max(1, Math.round(maxCores * 0.75))));
  const sampler = SAMPLERS.includes(effectiveSettings.sampler) ? effectiveSettings.sampler : 'euler_a';

  const args = [
    '-m', modelPath,
    '-p', prompt,
    '-n', String(negativePrompt || ''),
    '-W', String(width),
    '-H', String(height),
    '--steps', String(steps),
    '--cfg-scale', String(cfg),
    '--sampling-method', sampler,
    '-s', String(seed),
    '-t', String(threads),
    '-o', outPath,
  ];

  // Quantization on-the-fly for non-GGUF safetensors/ckpt saves huge VRAM/RAM!
  const isGguf = /\.gguf$/i.test(String(modelPath || ''));
  if (!isGguf && f.quantType && f.quantType !== 'f16' && f.quantType !== 'auto') {
    args.push('--type', f.quantType);
  }

  if (f.diffusionFa) args.push('--diffusion-fa');
  if (f.vaeTiling || modelArch === 'sdxl' || width >= 1024 || height >= 1024) args.push('--vae-tiling');

  if (backend !== 'cpu') {
    if (f.offloadToCpu) args.push('--offload-to-cpu');
    if (f.clipOnCpu) args.push('--clip-on-cpu');
    if (f.vaeOnCpu) args.push('--vae-on-cpu');
  }

  return { args, estimate: est, threads, sampler };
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
    this.baseDir = base;
    this.modelsDir = options.modelsDir || path.join(base, 'image-models');
    this.binDir = options.binDir || path.join(base, 'sd-bin');
    this.outDir = options.outDir || path.join(base, 'generated-images');
    this.configPath = options.configPath || path.join(base, 'imagegen-config.json');
    this.telemetry = options.telemetry || new SystemTelemetry();
    this.a1111Url = options.a1111Url || process.env.OLLAMACODE_A1111_URL || 'http://127.0.0.1:7860';
    this.comfyUrl = options.comfyUrl || process.env.OLLAMACODE_COMFY_URL || 'http://127.0.0.1:8188';
    this.explicitSdBinary = options.sdBinary || process.env.OLLAMACODE_SD_PATH || null;
    this.cloudImageEndpoints = {
      pollinationsKeylessBase: options.cloudImageEndpoints?.pollinationsKeylessBase || 'https://image.pollinations.ai/prompt',
      pollinationsUnifiedBase: options.cloudImageEndpoints?.pollinationsUnifiedBase || 'https://gen.pollinations.ai/image',
      aihordeBase: options.cloudImageEndpoints?.aihordeBase || 'https://aihorde.net/api/v2',
      cloudflareBase: options.cloudImageEndpoints?.cloudflareBase || 'https://api.cloudflare.com/client/v4/accounts',
    };
    this.cloudImageHealth = new Map(); // serverId -> { verifiedAt, cooldownUntil, lastLatencyMs, lastError, successCount, failCount }
    this.activeDownloads = new Map();
    this.generatedRegistry = new Map(); // id -> absPath
    this.settings = this._loadSettings();
  }

  _defaultSettings() {
    const cores = Math.max(1, os.cpus()?.length || 4);
    return {
      backend: 'auto', // auto | cloud_auto | cloudflare_img | pollinations | aihorde | vulkan | cuda12 | rocm | cpu | a1111 | comfyui | openai_api
      a1111Url: this.a1111Url,
      comfyUrl: this.comfyUrl,
      openaiImageUrl: 'http://127.0.0.1:8080/v1/images/generations',
      openaiImageModel: '',
      openaiImageApiKey: '',
      pollinationsApiKey: process.env.POLLINATIONS_API_KEY || '',
      pollinationsModel: 'flux',
      aihordeApiKey: process.env.AIHORDE_API_KEY || '0000000000',
      cloudflareAccountId: process.env.CLOUDFLARE_ACCOUNT_ID || '',
      cloudflareApiToken: process.env.CLOUDFLARE_API_TOKEN || '',
      cloudflareImageModel: '@cf/black-forest-labs/flux-1-schnell',
      vramLimitPct: 70,
      ramLimitPct: 70,
      cpuThreads: Math.max(1, Math.round(cores * 0.75)),
      quantType: 'auto',
      sampler: 'euler_a',
      offloadToCpu: null, // null = follow VRAM slider automatically
      clipOnCpu: null,
      vaeOnCpu: null,
      vaeTiling: true,
      diffusionFa: true,
      unloadOllamaBeforeGen: true,
      autoFallbackOnError: true,
      gpuDeviceIndex: 0,
    };
  }

  _loadSettings() {
    const def = this._defaultSettings();
    try {
      if (fs.existsSync(this.configPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          return this._sanitizeSettings({ ...def, ...parsed });
        }
      }
    } catch {
      // ignore corrupted config
    }
    return def;
  }

  _sanitizeSettings(raw = {}) {
    const def = this._defaultSettings();
    const maxCores = Math.max(1, os.cpus()?.length || 4);
    const out = {
      backend: IMAGE_BACKENDS.includes(raw.backend) ? raw.backend : def.backend,
      a1111Url: String(raw.a1111Url || def.a1111Url).trim().replace(/\/+$/, ''),
      comfyUrl: String(raw.comfyUrl || def.comfyUrl).trim().replace(/\/+$/, ''),
      openaiImageUrl: String(raw.openaiImageUrl || def.openaiImageUrl).trim(),
      openaiImageModel: String(raw.openaiImageModel || '').trim(),
      openaiImageApiKey: String(raw.openaiImageApiKey ?? def.openaiImageApiKey).trim(),
      pollinationsApiKey: String(raw.pollinationsApiKey ?? def.pollinationsApiKey).trim(),
      pollinationsModel: String(raw.pollinationsModel || def.pollinationsModel).trim() || 'flux',
      aihordeApiKey: String(raw.aihordeApiKey || def.aihordeApiKey).trim() || '0000000000',
      cloudflareAccountId: String(raw.cloudflareAccountId ?? def.cloudflareAccountId).trim(),
      cloudflareApiToken: String(raw.cloudflareApiToken ?? def.cloudflareApiToken).trim(),
      cloudflareImageModel: String(raw.cloudflareImageModel || def.cloudflareImageModel).trim() || '@cf/black-forest-labs/flux-1-schnell',
      vramLimitPct: Math.max(0, Math.min(100, Math.round(Number(raw.vramLimitPct ?? def.vramLimitPct)))),
      ramLimitPct: Math.max(20, Math.min(95, Math.round(Number(raw.ramLimitPct ?? def.ramLimitPct)))),
      cpuThreads: Math.max(1, Math.min(maxCores, Math.round(Number(raw.cpuThreads ?? def.cpuThreads)))),
      quantType: QUANT_TYPES.includes(raw.quantType) ? raw.quantType : def.quantType,
      sampler: SAMPLERS.includes(raw.sampler) ? raw.sampler : def.sampler,
      offloadToCpu: raw.offloadToCpu === null || raw.offloadToCpu === undefined ? null : Boolean(raw.offloadToCpu),
      clipOnCpu: raw.clipOnCpu === null || raw.clipOnCpu === undefined ? null : Boolean(raw.clipOnCpu),
      vaeOnCpu: raw.vaeOnCpu === null || raw.vaeOnCpu === undefined ? null : Boolean(raw.vaeOnCpu),
      vaeTiling: raw.vaeTiling !== undefined ? Boolean(raw.vaeTiling) : def.vaeTiling,
      diffusionFa: raw.diffusionFa !== undefined ? Boolean(raw.diffusionFa) : def.diffusionFa,
      unloadOllamaBeforeGen: raw.unloadOllamaBeforeGen !== undefined ? Boolean(raw.unloadOllamaBeforeGen) : def.unloadOllamaBeforeGen,
      autoFallbackOnError: raw.autoFallbackOnError !== undefined ? Boolean(raw.autoFallbackOnError) : def.autoFallbackOnError,
      gpuDeviceIndex: Math.max(0, Math.min(8, Math.round(Number(raw.gpuDeviceIndex ?? 0)))),
    };
    this.a1111Url = out.a1111Url;
    this.comfyUrl = out.comfyUrl;
    return out;
  }

  saveSettings(patch = {}) {
    this.settings = this._sanitizeSettings({ ...this.settings, ...(patch || {}) });
    try {
      fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
      fs.writeFileSync(this.configPath, JSON.stringify(this.settings, null, 2), 'utf8');
    } catch {
      // ignore disk write issues
    }
    return { ...this.settings };
  }

  getSettings() {
    return { ...this.settings };
  }

  _findBinaryInDir(dir) {
    if (!fs.existsSync(dir)) return null;
    const binNames = process.platform === 'win32' ? ['sd-cli.exe', 'sd.exe'] : ['sd-cli', 'sd'];
    const files = walkFilesShallow(dir, 3);
    for (const want of binNames) {
      const hit = files.find((f) => path.basename(f).toLowerCase() === want);
      if (hit) return hit;
    }
    return null;
  }

  /**
   * Discover all installed stable-diffusion.cpp variants side by side (vulkan, cuda12, rocm, cpu)
   * plus legacy root binDir install & PATH binary.
   */
  findInstalledSdBinaries() {
    const found = {};
    for (const v of SD_VARIANTS) {
      const subDir = path.join(this.binDir, v);
      const hit = this._findBinaryInDir(subDir);
      if (hit) found[v] = hit;
    }

    // Legacy single-folder installation directly in binDir (outside variant subfolders)
    if (fs.existsSync(this.binDir)) {
      const binNames = process.platform === 'win32' ? ['sd-cli.exe', 'sd.exe'] : ['sd-cli', 'sd'];
      const entries = fs.readdirSync(this.binDir, { withFileTypes: true }).catch?.() || (() => {
        try { return fs.readdirSync(this.binDir, { withFileTypes: true }); } catch { return []; }
      })();
      for (const e of entries) {
        if (e.isDirectory() && SD_VARIANTS.includes(e.name.toLowerCase())) continue;
        const full = path.join(this.binDir, e.name);
        if (e.isFile() && binNames.includes(e.name.toLowerCase())) {
          // Detect whether legacy binary is Vulkan/CUDA/CPU by DLLs alongside it
          const siblingNames = entries.map((x) => x.name.toLowerCase());
          const inferred = siblingNames.some((n) => n.includes('cudart') || n.includes('cublas'))
            ? 'cuda12'
            : siblingNames.some((n) => n.includes('vulkan') || n.includes('ggml-vulkan'))
              ? 'vulkan'
              : 'vulkan';
          if (!found[inferred]) found[inferred] = full;
          found._legacy = full;
        } else if (e.isDirectory()) {
          const hit = this._findBinaryInDir(full);
          if (hit) {
            const low = full.toLowerCase();
            const inferred = low.includes('cuda') ? 'cuda12' : low.includes('cpu') ? 'cpu' : low.includes('rocm') ? 'rocm' : 'vulkan';
            if (!found[inferred]) found[inferred] = hit;
            if (!found._legacy) found._legacy = hit;
          }
        }
      }
    }

    if (this.explicitSdBinary && fs.existsSync(this.explicitSdBinary)) {
      found._explicit = this.explicitSdBinary;
    }

    return found;
  }

  findSdBinary(preferredVariant = null) {
    if (this.explicitSdBinary && fs.existsSync(this.explicitSdBinary)) {
      return this.explicitSdBinary;
    }
    const map = this.findInstalledSdBinaries();
    if (preferredVariant && map[preferredVariant]) return map[preferredVariant];
    for (const v of ['cuda12', 'vulkan', 'rocm', 'cpu', '_legacy']) {
      if (map[v]) return map[v];
    }

    // Search PATH
    const binNames = process.platform === 'win32' ? ['sd-cli.exe', 'sd.exe'] : ['sd-cli', 'sd'];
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

  async detectA1111(timeoutMs = 700, customUrl = null) {
    const url = (customUrl || this.settings.a1111Url || this.a1111Url).replace(/\/+$/, '');
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      const res = await fetch(`${url}/sdapi/v1/sd-models`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const list = await res.json();
      if (!Array.isArray(list)) return null;
      return {
        url,
        models: list.map((m) => m.title || m.model_name).filter(Boolean),
      };
    } catch {
      return null;
    }
  }

  async detectComfyUI(timeoutMs = 650, customUrl = null) {
    const url = (customUrl || this.settings.comfyUrl || this.comfyUrl).replace(/\/+$/, '');
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      const res = await fetch(`${url}/system_stats`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return null;
      const data = await res.json().catch(() => ({}));
      return { url, system: data.system || {} };
    } catch {
      return null;
    }
  }

  async detectHardwareProfile() {
    const collected = await this.telemetry.collect().catch(() => ({
      cpu: { model: os.cpus()?.[0]?.model || 'CPU', cores: os.cpus()?.length || 4, usagePct: 0 },
      ram: { totalBytes: os.totalmem(), freeBytes: os.freemem(), usedBytes: os.totalmem() - os.freemem(), totalHuman: humanSize(os.totalmem()), freeHuman: humanSize(os.freemem()) },
      gpus: [],
    }));
    return buildHardwareRecommendation(collected);
  }

  async applyHardwareAutoConfig() {
    const hw = await this.detectHardwareProfile();
    const saved = this.saveSettings(hw.recommendedSettings);
    return { ok: true, hardware: hw, settings: saved };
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
        backendUsed: meta.backendUsed || '',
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
    const sdMap = this.findInstalledSdBinaries();
    const sdBinary = this.findSdBinary();
    const [a1111, comfyui, installedModels, gallery, hardware] = await Promise.all([
      this.detectA1111(),
      this.detectComfyUI(),
      this.listInstalledModels(),
      this.listGeneratedImages(20),
      this.detectHardwareProfile(),
    ]);

    const installedSet = new Set(installedModels.map((m) => m.filename.toLowerCase()));
    const catalog = IMAGE_GEN_MODELS.map((m) => ({
      ...m,
      installed: installedSet.has(m.filename.toLowerCase()),
    }));

    const installedVariants = {};
    for (const v of SD_VARIANTS) {
      installedVariants[v] = Boolean(sdMap[v]);
    }

    const estimate = estimateResourceUsage({
      width: installedModels[0]?.width || 512,
      height: installedModels[0]?.height || 512,
      modelArch: installedModels[0]?.arch || 'sd15',
      settings: this.settings,
      hw: hardware,
    });

    const isCloudImgBackend = ['cloud_auto', 'cloudflare_img', 'pollinations', 'aihorde'].includes(this.settings.backend);
    return {
      engine: isCloudImgBackend ? 'cloud' : sdBinary ? 'sd-cpp' : a1111 ? 'a1111' : comfyui ? 'comfyui' : 'none',
      sdBinary,
      installedVariants,
      a1111Url: a1111?.url || null,
      a1111Models: a1111?.models || [],
      comfyUrl: comfyui?.url || null,
      comfyRunning: Boolean(comfyui),
      modelsDir: this.modelsDir,
      binDir: this.binDir,
      outDir: this.outDir,
      hardware,
      settings: this.getSettings(),
      cloudImageHealth: this.getCloudImageHealthSummary(),
      estimate,
      installedModels,
      catalog,
      gallery,
    };
  }

  /**
   * Download & extract standalone stable-diffusion.cpp binary into its own variant subfolder
   * (e.g., sd-bin/vulkan, sd-bin/cuda12, sd-bin/rocm, sd-bin/cpu) so multiple engines coexist!
   */
  async installSdCppEngine({
    variant = 'vulkan',
    releaseApiUrl = 'https://api.github.com/repos/leejet/stable-diffusion.cpp/releases/latest',
    onProgress = () => {},
    signal = null,
  } = {}) {
    const cleanVariant = SD_VARIANTS.includes(variant) ? variant : variant === 'cuda' ? 'cuda12' : 'vulkan';
    onProgress({ status: `Поиск последней версии stable-diffusion.cpp (${cleanVariant.toUpperCase()})...`, completed: 0, total: 0, pct: 2 });

    const relRes = await fetch(releaseApiUrl, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/vnd.github+json' },
      signal,
    });
    if (!relRes.ok) {
      throw new Error(`Не удалось получить список релизов GitHub (HTTP ${relRes.status})`);
    }
    const relJson = await relRes.json();
    const asset = selectSdReleaseAsset(relJson.assets || [], { variant: cleanVariant });
    if (!asset) {
      if (process.platform === 'win32' && process.arch === 'ia32' && !process.env.PROCESSOR_ARCHITEW6432) {
        throw new Error(
          'Локальный бинарник stable-diffusion.cpp выпускается только для 64-битных ОС. На 32-битной Windows x32 вы можете выбрать внешний движок (Forge/A1111, ComfyUI или OpenAI Image API) во вкладке «⚙️ Движок и Ресурсы».'
        );
      }
      throw new Error(`Не найден готовый бинарник stable-diffusion.cpp (${cleanVariant}) для ${process.platform}/${process.arch}`);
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

    onProgress({ status: `Распаковка движка ${cleanVariant.toUpperCase()}...`, completed, total, pct: 95 });
    const zipBuf = Buffer.concat(chunks);
    const variantDir = path.join(this.binDir, cleanVariant);
    await fsp.mkdir(variantDir, { recursive: true });
    const extracted = await extractZipBufferToDir(zipBuf, variantDir);

    if (process.platform !== 'win32') {
      for (const f of extracted) {
        const bn = path.basename(f).toLowerCase();
        if (bn === 'sd-cli' || bn === 'sd' || bn === 'sd-server') {
          await fsp.chmod(f, 0o755).catch(() => {});
        }
      }
    }

    const binPath = this._findBinaryInDir(variantDir) || this.findSdBinary(cleanVariant);
    if (!binPath) {
      throw new Error('Архив распакован, но исполняемый файл sd-cli/sd не найден.');
    }

    // If user currently has backend === 'auto', leave auto; otherwise switch to the newly installed variant if they installed it explicitly
    onProgress({ status: `✓ Движок ${cleanVariant.toUpperCase()} установлен: ${path.basename(binPath)}`, completed: total, total, pct: 100 });
    return { ok: true, variant: cleanVariant, binaryPath: binPath, release: relJson.tag_name || '', asset: asset.name };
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
   * Run a single sd-cli invocation with clean progress parsing & structured crash diagnostics.
   */
  async _runSdCliOnce({ sdBin, cliArgs, outPath, cliOutPath, needsCopyBack, steps, backend, gpuDeviceIndex, onProgress, signal }) {
    const childEnv = { ...process.env };
    if (backend === 'vulkan') {
      childEnv.GGML_VK_VISIBLE_DEVICES = String(gpuDeviceIndex ?? 0);
    } else if (backend === 'cuda12') {
      childEnv.CUDA_VISIBLE_DEVICES = String(gpuDeviceIndex ?? 0);
    } else if (backend === 'cpu') {
      childEnv.GGML_VK_VISIBLE_DEVICES = '';
      childEnv.CUDA_VISIBLE_DEVICES = '';
    }

    let rawStderr = '';
    let samplingStarted = false;

    const exitCode = await new Promise((resolve, reject) => {
      const child = spawn(sdBin, cliArgs, {
        cwd: path.dirname(sdBin),
        env: childEnv,
        windowsHide: true,
      });

      const parseProgressLine = (chunkStr) => {
        rawStderr += chunkStr;
        if (rawStderr.length > 16000) rawStderr = rawStderr.slice(-16000);
        const cleanChunk = stripAnsiAndControl(chunkStr);

        if (/sampling started|generating image/i.test(cleanChunk)) {
          samplingStarted = true;
          onProgress({ status: `Генерация (${backend.toUpperCase()}): старт сэмплирования...`, step: 0, totalSteps: steps, pct: 25 });
        }

        const m = cleanChunk.match(/(\d+)\s*\/\s*(\d+)/);
        if (m) {
          const cur = Number(m[1]);
          const tot = Number(m[2]);
          if (tot > 0 && cur <= tot) {
            // Distinguish tensor loading (large tot like 686/1131) from actual sampling steps (tot === steps)
            if (!samplingStarted && tot > steps * 2) {
              const loadPct = Math.min(24, Math.max(6, Math.round((cur / tot) * 18) + 6));
              onProgress({ status: `Загрузка весов модели (${Math.round((cur / tot) * 100)}%)...`, step: 0, totalSteps: steps, pct: loadPct });
            } else if (tot === steps || samplingStarted) {
              const pct = Math.min(98, Math.round((cur / Math.max(1, tot)) * 72) + 25);
              onProgress({ status: `Генерация (${backend.toUpperCase()}) шаг ${cur}/${tot}...`, step: cur, totalSteps: tot, pct });
            }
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
        resolve(code ?? 1);
      });
    });

    if (exitCode === 0 && fs.existsSync(cliOutPath)) {
      if (needsCopyBack && cliOutPath !== outPath) {
        await fsp.copyFile(cliOutPath, outPath);
        await fsp.unlink(cliOutPath).catch(() => {});
      }
      return { ok: true };
    }
    return { ok: false, exitCode, rawStderr };
  }

  _getCloudImgHealth(serverId) {
    if (!this.cloudImageHealth.has(serverId)) {
      this.cloudImageHealth.set(serverId, {
        verifiedAt: 0,
        cooldownUntil: 0,
        lastLatencyMs: null,
        lastError: '',
        successCount: 0,
        failCount: 0,
      });
    }
    const h = this.cloudImageHealth.get(serverId);
    if (h.cooldownUntil > 0 && Date.now() >= h.cooldownUntil) {
      h.cooldownUntil = 0;
    }
    return h;
  }

  _markCloudImgSuccess(serverId, latencyMs = 0) {
    const h = this._getCloudImgHealth(serverId);
    h.verifiedAt = Date.now();
    h.cooldownUntil = 0;
    h.lastError = '';
    h.lastLatencyMs = Math.max(1, Math.round(latencyMs));
    h.successCount++;
  }

  _markCloudImgFailure(serverId, err, cooldownMs = 60000) {
    const h = this._getCloudImgHealth(serverId);
    h.verifiedAt = 0;
    h.failCount++;
    h.lastError = String(err?.message || 'Ошибка').slice(0, 180);
    h.cooldownUntil = Date.now() + cooldownMs;
  }

  getCloudImageHealthSummary() {
    const now = Date.now();
    const out = {};
    for (const [id, h] of this.cloudImageHealth.entries()) {
      const cooling = h.cooldownUntil > now;
      out[id] = {
        verified: !cooling && h.verifiedAt > 0 && (now - h.verifiedAt) <= 300000,
        cooldownRemainingSec: cooling ? Math.max(1, Math.ceil((h.cooldownUntil - now) / 1000)) : 0,
        lastLatencyMs: h.lastLatencyMs,
        lastError: h.lastError,
        successCount: h.successCount,
        failCount: h.failCount,
      };
    }
    return out;
  }

  /**
   * Free high-speed edge image generation via Cloudflare Workers AI (10,000 free Neurons/day, FLUX.1-schnell).
   */
  async _generateViaCloudflare({ prompt, width, height, steps, seed, accountId, apiToken, model, outPath, onProgress, signal }) {
    const acc = String(accountId || '').trim();
    const token = String(apiToken || '').trim();
    if (!acc || !token) {
      throw new Error('Для Cloudflare Workers AI укажите Account ID и API Token.');
    }
    const cfModel = String(model || '@cf/black-forest-labs/flux-1-schnell').trim() || '@cf/black-forest-labs/flux-1-schnell';
    const base = this.cloudImageEndpoints.cloudflareBase.replace(/\/+$/, '');
    const url = `${base}/${encodeURIComponent(acc)}/ai/run/${cfModel}`;
    const isFlux = /flux/i.test(cfModel);
    const cfSteps = isFlux ? Math.max(1, Math.min(8, Math.round(steps / 4) || 4)) : Math.max(4, Math.min(20, steps));

    onProgress({ status: `⚡ Cloudflare Workers AI (${cfModel.split('/').pop()})...`, step: 0, totalSteps: cfSteps, pct: 32 });

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    const onExtAbort = () => ctrl.abort();
    if (signal) {
      if (signal.aborted) ctrl.abort();
      else signal.addEventListener('abort', onExtAbort, { once: true });
    }

    try {
      const payload = isFlux
        ? { prompt, steps: cfSteps, width, height, seed }
        : { prompt, num_steps: cfSteps, width, height };
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'User-Agent': USER_AGENT,
        },
        body: JSON.stringify(payload),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const errTxt = await res.text().catch(() => '');
        const err = new Error(`Cloudflare AI HTTP ${res.status}${errTxt ? `: ${errTxt.slice(0, 140)}` : ''}`);
        err.statusCode = res.status;
        throw err;
      }
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('application/json')) {
        const j = await res.json();
        const b64 = j?.result?.image || j?.image;
        if (!b64) throw new Error(j?.errors?.[0]?.message || 'Cloudflare AI не вернул изображение.');
        await fsp.writeFile(outPath, Buffer.from(b64, 'base64'));
      } else {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 256) throw new Error(`Cloudflare AI вернул пустой буфер (${buf.length} Б).`);
        await fsp.writeFile(outPath, buf);
      }
      return { ok: true, model: `cloudflare/${cfModel.split('/').pop()}` };
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onExtAbort);
    }
  }

  /**
   * Free fast cloud image generation via Pollinations.AI (keyless Classic OR unified gen.pollinations.ai with free key).
   */
  async _generateViaPollinations({ prompt, width, height, seed, model, apiKey, outPath, onProgress, signal }) {
    const cleanKey = String(apiKey || '').trim();
    const imgModel = String(model || 'flux').trim() || 'flux';
    const encodedPrompt = encodeURIComponent(prompt);
    const params = new URLSearchParams({
      width: String(width),
      height: String(height),
      seed: String(seed),
      model: imgModel,
      nologo: 'true',
    });

    const url = cleanKey
      ? `${this.cloudImageEndpoints.pollinationsUnifiedBase.replace(/\/+$/, '')}/${encodedPrompt}?${params.toString()}`
      : `${this.cloudImageEndpoints.pollinationsKeylessBase.replace(/\/+$/, '')}/${encodedPrompt}?${params.toString()}`;

    onProgress({ status: `⚡ Облачная генерация Pollinations.AI (${imgModel})...`, step: 0, totalSteps: 1, pct: 35 });

    const headers = { 'User-Agent': USER_AGENT, Accept: 'image/*, application/octet-stream' };
    if (cleanKey) headers.Authorization = `Bearer ${cleanKey}`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    const onExtAbort = () => ctrl.abort();
    if (signal) {
      if (signal.aborted) ctrl.abort();
      else signal.addEventListener('abort', onExtAbort, { once: true });
    }

    try {
      const res = await fetch(url, { method: 'GET', headers, redirect: 'follow', signal: ctrl.signal });
      if (!res.ok) {
        const errTxt = await res.text().catch(() => '');
        const err = new Error(`Pollinations HTTP ${res.status}${errTxt ? `: ${errTxt.slice(0, 140)}` : ''}`);
        err.statusCode = res.status;
        throw err;
      }
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 256 || (ct && !ct.includes('image') && !ct.includes('octet-stream'))) {
        throw new Error(`Pollinations вернул не изображение (${ct || 'empty'}, ${buf.length} Б).`);
      }
      await fsp.writeFile(outPath, buf);
      return { ok: true, model: `pollinations/${imgModel}` };
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onExtAbort);
    }
  }

  /**
   * Free community GPU image generation via AI Horde (anonymous key 0000000000 or free registered key).
   */
  async _generateViaAiHorde({ prompt, negativePrompt, width, height, steps, cfg, seed, apiKey, outPath, onProgress, signal }) {
    const base = this.cloudImageEndpoints.aihordeBase.replace(/\/+$/, '');
    const hordeKey = String(apiKey || '').trim() || '0000000000';
    // AI Horde anonymous tier caps width/height/steps gracefully
    const hw = Math.max(256, Math.min(1024, Math.round(width / 64) * 64));
    const hh = Math.max(256, Math.min(1024, Math.round(height / 64) * 64));
    const hSteps = Math.max(10, Math.min(35, steps));
    const fullPrompt = negativePrompt ? `${prompt} ### ${negativePrompt}` : prompt;

    onProgress({ status: '⚡ Отправка задачи в бесплатный GPU-пул AI Horde...', step: 0, totalSteps: hSteps, pct: 12 });

    const submitRes = await fetch(`${base}/generate/async`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: hordeKey,
        'Client-Agent': 'OllamaCode:1.6:https://github.com/bogdankabakov34-lang/boglan',
      },
      body: JSON.stringify({
        prompt: fullPrompt,
        params: {
          width: hw,
          height: hh,
          steps: hSteps,
          cfg_scale: cfg,
          seed: String(seed),
          n: 1,
          sampler_name: 'k_euler_a',
        },
        nsfw: false,
        censor_nsfw: false,
        r2: true,
      }),
      signal,
    });
    if (!submitRes.ok) {
      const txt = await submitRes.text().catch(() => '');
      const err = new Error(`AI Horde submit HTTP ${submitRes.status}: ${txt.slice(0, 140)}`);
      err.statusCode = submitRes.status;
      throw err;
    }
    const submitJson = await submitRes.json();
    const jobId = submitJson?.id;
    if (!jobId) throw new Error('AI Horde не вернул ID задачи.');

    // Poll check endpoint (fast interval for local tests, gentle 1.8s in real cloud)
    const pollDelayMs = /^http:\/\/(127\.0\.0\.1|localhost)/i.test(base) ? 40 : 1800;
    const maxPolls = 65;
    let finished = false;
    for (let i = 0; i < maxPolls; i++) {
      if (signal?.aborted) throw new Error('Генерация изображения отменена.');
      await new Promise((r) => setTimeout(r, pollDelayMs));
      const checkRes = await fetch(`${base}/generate/check/${encodeURIComponent(jobId)}`, {
        headers: { 'Client-Agent': 'OllamaCode:1.6' },
        signal,
      });
      if (!checkRes.ok) continue;
      const check = await checkRes.json();
      if (check.faulted) throw new Error('AI Horde сообщил об ошибке воркера (faulted).');
      const pct = check.done ? 92 : Math.min(88, 18 + Math.round((i / maxPolls) * 65));
      const waitTxt = Number.isFinite(check.wait_time) && check.wait_time > 0 ? ` (~${check.wait_time}с)` : '';
      const qTxt = Number.isFinite(check.queue_position) && check.queue_position > 0 ? `, очередь #${check.queue_position}` : '';
      onProgress({ status: `⚡ AI Horde GPU${qTxt}${waitTxt}...`, step: i, totalSteps: maxPolls, pct });
      if (check.done) {
        finished = true;
        break;
      }
    }
    if (!finished) throw new Error('AI Horde превысил время ожидания очереди.');

    const statusRes = await fetch(`${base}/generate/status/${encodeURIComponent(jobId)}`, {
      headers: { 'Client-Agent': 'OllamaCode:1.6' },
      signal,
    });
    if (!statusRes.ok) throw new Error(`AI Horde status HTTP ${statusRes.status}`);
    const statusJson = await statusRes.json();
    const gen = statusJson?.generations?.[0];
    if (!gen?.img) throw new Error('AI Horde не вернул готовое изображение.');

    if (/^https?:\/\//i.test(gen.img)) {
      const imgRes = await fetch(gen.img, { signal });
      if (!imgRes.ok) throw new Error(`Ошибка загрузки результата AI Horde HTTP ${imgRes.status}`);
      await fsp.writeFile(outPath, Buffer.from(await imgRes.arrayBuffer()));
    } else {
      await fsp.writeFile(outPath, Buffer.from(gen.img, 'base64'));
    }
    return { ok: true, model: `aihorde/${gen.model || 'community-gpu'}` };
  }

  /**
   * Generate an image locally or via uninterrupted free cloud GPU failover cluster,
   * with automatic VRAM protection & fallback on Vulkan OOM / 0xC0000409 crashes.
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
    settingsOverride = null,
    onBeforeGpuGen = null,
    onProgress = () => {},
    signal = null,
  } = {}) {
    const cleanPrompt = String(prompt || '').trim();
    if (!cleanPrompt) throw new Error('Введите описание (prompt) для генерации изображения.');

    const effectiveSettings = settingsOverride
      ? this._sanitizeSettings({ ...this.settings, ...settingsOverride })
      : this.getSettings();

    await fsp.mkdir(this.outDir, { recursive: true });
    const id = `img-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
    const outPath = path.join(this.outDir, `${id}.png`);
    const actualSeed = Number.isInteger(Number(seed)) && Number(seed) >= 0 ? Number(seed) : Math.floor(Math.random() * 2147483647);
    const w = Math.max(256, Math.min(2048, Math.round((Number(width) || 512) / 64) * 64));
    const h = Math.max(256, Math.min(2048, Math.round((Number(height) || 512) / 64) * 64));
    const stCount = Math.max(1, Math.min(80, Number(steps) || 20));
    const cfgVal = Math.max(1.0, Math.min(20.0, Number(cfg) || 7.0));
    const t0 = Date.now();

    const hw = await this.detectHardwareProfile();
    const sdMap = this.findInstalledSdBinaries();

    // Decide which backend to use based on user choice + installed binaries + hardware
    let chosenBackend = effectiveSettings.backend || 'auto';
    if (chosenBackend === 'auto') {
      if (effectiveSettings.vramLimitPct === 0 && sdMap.cpu) {
        chosenBackend = 'cpu';
      } else if (sdMap[hw.recommendedVariant]) {
        chosenBackend = hw.recommendedVariant;
      } else if (sdMap.cuda12 && hw.vendor === 'nvidia') {
        chosenBackend = 'cuda12';
      } else if (sdMap.vulkan) {
        chosenBackend = 'vulkan';
      } else if (sdMap.cuda12) {
        chosenBackend = 'cuda12';
      } else if (sdMap.rocm) {
        chosenBackend = 'rocm';
      } else if (sdMap.cpu) {
        chosenBackend = 'cpu';
      } else if (this.findSdBinary()) {
        chosenBackend = 'vulkan';
      } else {
        const a1111 = await this.detectA1111(900);
        if (a1111) chosenBackend = 'a1111';
        else {
          const comfy = await this.detectComfyUI(700);
          if (comfy) chosenBackend = 'comfyui';
        }
      }
    }

    const isCloudSelected = ['cloud_auto', 'cloudflare_img', 'pollinations', 'aihorde'].includes(chosenBackend);

    // ---------- 0. Free High-Speed Cloud Image Generation + Verified-Working Failover ----------
    if (chosenBackend === 'cloudflare_img') {
      const tStep = Date.now();
      const r = await this._generateViaCloudflare({
        prompt: cleanPrompt,
        width: w,
        height: h,
        steps: stCount,
        seed: actualSeed,
        accountId: effectiveSettings.cloudflareAccountId,
        apiToken: effectiveSettings.cloudflareApiToken,
        model: effectiveSettings.cloudflareImageModel,
        outPath,
        onProgress,
        signal,
      });
      this._markCloudImgSuccess('cloudflare_img', Date.now() - tStep);
      return await this._finalizeMeta({
        id, outPath, cleanPrompt, negativePrompt,
        model: r.model, backendUsed: 'cloudflare_img',
        w, h, stCount, cfgVal, actualSeed, t0, onProgress,
      });
    }

    if (chosenBackend === 'pollinations') {
      const tStep = Date.now();
      const r = await this._generateViaPollinations({
        prompt: cleanPrompt,
        width: w,
        height: h,
        seed: actualSeed,
        model: effectiveSettings.pollinationsModel,
        apiKey: effectiveSettings.pollinationsApiKey,
        outPath,
        onProgress,
        signal,
      });
      this._markCloudImgSuccess('pollinations', Date.now() - tStep);
      return await this._finalizeMeta({
        id, outPath, cleanPrompt, negativePrompt,
        model: r.model, backendUsed: 'pollinations',
        w, h, stCount, cfgVal, actualSeed, t0, onProgress,
      });
    }

    if (chosenBackend === 'aihorde') {
      const tStep = Date.now();
      const r = await this._generateViaAiHorde({
        prompt: cleanPrompt,
        negativePrompt,
        width: w,
        height: h,
        steps: stCount,
        cfg: cfgVal,
        seed: actualSeed,
        apiKey: effectiveSettings.aihordeApiKey,
        outPath,
        onProgress,
        signal,
      });
      this._markCloudImgSuccess('aihorde', Date.now() - tStep);
      return await this._finalizeMeta({
        id, outPath, cleanPrompt, negativePrompt,
        model: r.model, backendUsed: 'aihorde',
        w, h, stCount, cfgVal, actualSeed, t0, onProgress,
      });
    }

    if (chosenBackend === 'cloud_auto') {
      const cloudErrors = [];
      const candidates = [];

      // Candidate 1: Cloudflare Workers AI (FLUX.1-schnell, 10k free Neurons/day) when configured
      if (effectiveSettings.cloudflareAccountId && effectiveSettings.cloudflareApiToken) {
        candidates.push({
          id: 'cloudflare_img',
          label: 'Cloudflare Workers AI',
          backendTag: 'cloud:cloudflare',
          basePrio: 10,
          run: () => this._generateViaCloudflare({
            prompt: cleanPrompt,
            width: w,
            height: h,
            steps: stCount,
            seed: actualSeed,
            accountId: effectiveSettings.cloudflareAccountId,
            apiToken: effectiveSettings.cloudflareApiToken,
            model: effectiveSettings.cloudflareImageModel,
            outPath,
            onProgress,
            signal,
          }),
        });
      }

      // Candidate 2: Pollinations.AI Unified (with free Quest Pollen key)
      if (effectiveSettings.pollinationsApiKey) {
        candidates.push({
          id: 'pollinations_unified',
          label: 'Pollinations.AI Unified',
          backendTag: 'cloud:pollinations',
          basePrio: 20,
          run: () => this._generateViaPollinations({
            prompt: cleanPrompt,
            width: w,
            height: h,
            seed: actualSeed,
            model: effectiveSettings.pollinationsModel,
            apiKey: effectiveSettings.pollinationsApiKey,
            outPath,
            onProgress,
            signal,
          }),
        });
      }

      // Candidate 3: Custom OpenAI-compatible Image API if configured to a real remote URL or has API key
      const hasCustomImgApi =
        effectiveSettings.openaiImageUrl &&
        (Boolean(effectiveSettings.openaiImageApiKey) || !/^http:\/\/(127\.0\.0\.1|localhost):8080/i.test(effectiveSettings.openaiImageUrl));
      if (hasCustomImgApi) {
        candidates.push({
          id: 'openai_api',
          label: 'OpenAI Image API',
          backendTag: 'cloud:openai_api',
          basePrio: 25,
          run: async () => {
            const headers = { 'Content-Type': 'application/json' };
            if (effectiveSettings.openaiImageApiKey) {
              headers.Authorization = `Bearer ${effectiveSettings.openaiImageApiKey}`;
            }
            const res = await fetch(effectiveSettings.openaiImageUrl, {
              method: 'POST',
              headers,
              body: JSON.stringify({
                prompt: cleanPrompt,
                model: effectiveSettings.openaiImageModel || undefined,
                size: `${w}x${h}`,
                response_format: 'b64_json',
                n: 1,
              }),
              signal,
            });
            if (!res.ok) throw new Error(`OpenAI Image API HTTP ${res.status}`);
            const j = await res.json();
            const item = j?.data?.[0];
            if (item?.b64_json) {
              await fsp.writeFile(outPath, Buffer.from(item.b64_json, 'base64'));
            } else if (item?.url) {
              const rImg = await fetch(item.url, { signal });
              if (!rImg.ok) throw new Error(`Image URL HTTP ${rImg.status}`);
              await fsp.writeFile(outPath, Buffer.from(await rImg.arrayBuffer()));
            } else {
              throw new Error('OpenAI Image API не вернул изображение.');
            }
            return { ok: true, model: effectiveSettings.openaiImageModel || 'openai-image' };
          },
        });
      }

      // Candidate 4: Pollinations.AI Classic (keyless)
      candidates.push({
        id: 'pollinations',
        label: 'Pollinations.AI Classic',
        backendTag: 'cloud:pollinations',
        basePrio: 30,
        run: () => this._generateViaPollinations({
          prompt: cleanPrompt,
          width: w,
          height: h,
          seed: actualSeed,
          model: effectiveSettings.pollinationsModel,
          apiKey: '',
          outPath,
          onProgress,
          signal,
        }),
      });

      // Candidate 5: AI Horde Community GPU (keyless anonymous 0000000000)
      candidates.push({
        id: 'aihorde',
        label: 'AI Horde GPU',
        backendTag: 'cloud:aihorde',
        basePrio: 40,
        run: () => this._generateViaAiHorde({
          prompt: cleanPrompt,
          negativePrompt,
          width: w,
          height: h,
          steps: stCount,
          cfg: cfgVal,
          seed: actualSeed,
          apiKey: effectiveSettings.aihordeApiKey,
          outPath,
          onProgress,
          signal,
        }),
      });

      // Verified-First Ordering: known-working (non-cooling) servers FIRST, unverified NEXT, cooling LAST!
      const now = Date.now();
      candidates.sort((a, b) => {
        const ha = this._getCloudImgHealth(a.id);
        const hb = this._getCloudImgHealth(b.id);
        const aCool = ha.cooldownUntil > now ? 1 : 0;
        const bCool = hb.cooldownUntil > now ? 1 : 0;
        if (aCool !== bCool) return aCool - bCool;
        const aVer = !aCool && ha.verifiedAt > 0 && (now - ha.verifiedAt) <= 300000 ? 0 : 1;
        const bVer = !bCool && hb.verifiedAt > 0 && (now - hb.verifiedAt) <= 300000 ? 0 : 1;
        if (aVer !== bVer) return aVer - bVer;
        return a.basePrio - b.basePrio;
      });

      for (let i = 0; i < candidates.length; i++) {
        const cand = candidates[i];
        const tStep = Date.now();
        try {
          const r = await cand.run();
          this._markCloudImgSuccess(cand.id, Date.now() - tStep);
          return await this._finalizeMeta({
            id, outPath, cleanPrompt, negativePrompt,
            model: r.model, backendUsed: cand.backendTag,
            w, h, stCount, cfgVal, actualSeed, t0, onProgress,
          });
        } catch (err) {
          if (signal?.aborted) throw err;
          this._markCloudImgFailure(cand.id, err, 60000);
          cloudErrors.push(`${cand.label}: ${err.message}`);
          const next = candidates[i + 1];
          if (next) {
            onProgress({
              status: `⚡ ${cand.label} недоступен (${err.message.slice(0, 55)}) → автопереключение на ${next.label}...`,
              step: 0,
              totalSteps: stCount,
              pct: Math.min(30, 14 + i * 5),
            });
          }
        }
      }

      // Final Fallback: Local engine if installed!
      const localFallback =
        (sdMap[hw.recommendedVariant] && hw.recommendedVariant) ||
        (sdMap.cuda12 && 'cuda12') ||
        (sdMap.vulkan && 'vulkan') ||
        (sdMap.cpu && 'cpu') ||
        null;
      if (localFallback && (await this.listInstalledModels()).length > 0) {
        onProgress({ status: `⚡ Облачные фото-серверы перегружены → локальный резерв (${localFallback.toUpperCase()})...`, step: 0, totalSteps: stCount, pct: 12 });
        chosenBackend = localFallback;
      } else {
        throw new Error(
          `Бесплатные облачные фото-серверы временно недоступны:\n• ${cloudErrors.join('\n• ')}\nПовторите через 15–30 сек, добавьте бесплатный ключ Cloudflare/Pollinations или установите локальный движок.`
        );
      }
    }

    // Free Ollama LLM VRAM before local GPU generation when enabled!
    if (!isCloudSelected && effectiveSettings.unloadOllamaBeforeGen && typeof onBeforeGpuGen === 'function' && chosenBackend !== 'cpu') {
      onProgress({ status: 'Освобождение VRAM от LLM Ollama...', step: 0, totalSteps: stCount, pct: 3 });
      await onBeforeGpuGen().catch(() => {});
    }

    // ---------- 1. External Automatic1111 / Forge API ----------
    if (chosenBackend === 'a1111') {
      const a1111 = await this.detectA1111(1500, effectiveSettings.a1111Url);
      if (!a1111) {
        throw new Error(`WebUI Forge / Automatic1111 не отвечает по адресу ${effectiveSettings.a1111Url}. Запустите его с флагом --api или выберите другой движок во вкладке «⚙️ Движок и Ресурсы».`);
      }
      onProgress({ status: `Генерация через Forge / A1111 (${a1111.url})...`, step: 0, totalSteps: stCount, pct: 20 });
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
          sampler_name: effectiveSettings.sampler === 'dpm++2m' ? 'DPM++ 2M' : 'Euler a',
          seed: actualSeed,
        }),
        signal,
      });
      if (!res.ok) throw new Error(`Ошибка Forge/A1111 HTTP ${res.status}`);
      const json = await res.json();
      const b64 = json.images?.[0];
      if (!b64) throw new Error('Forge/A1111 не вернул изображение.');
      await fsp.writeFile(outPath, Buffer.from(b64, 'base64'));
      return await this._finalizeMeta({ id, outPath, cleanPrompt, negativePrompt, model: modelFile || a1111.models[0] || 'Forge/A1111', backendUsed: 'a1111', w, h, stCount, cfgVal, actualSeed, t0, onProgress });
    }

    // ---------- 2. External OpenAI-Compatible Image API ----------
    if (chosenBackend === 'openai_api') {
      const apiUrl = effectiveSettings.openaiImageUrl;
      if (!apiUrl || !/^https?:\/\//i.test(apiUrl)) {
        throw new Error('Укажите корректный URL OpenAI-совместимого Image API во вкладке «⚙️ Движок и Ресурсы».');
      }
      onProgress({ status: `Генерация через Image API (${apiUrl})...`, step: 0, totalSteps: stCount, pct: 25 });
      const headers = { 'Content-Type': 'application/json' };
      if (effectiveSettings.openaiImageApiKey) {
        headers.Authorization = `Bearer ${effectiveSettings.openaiImageApiKey}`;
      }
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: effectiveSettings.openaiImageModel || modelFile || 'sd',
          prompt: cleanPrompt,
          size: `${w}x${h}`,
          n: 1,
          response_format: 'b64_json',
        }),
        signal,
      });
      if (!res.ok) throw new Error(`Ошибка Image API HTTP ${res.status}`);
      const json = await res.json();
      const b64 = json.data?.[0]?.b64_json;
      const imgUrl = json.data?.[0]?.url;
      if (b64) {
        await fsp.writeFile(outPath, Buffer.from(b64, 'base64'));
      } else if (imgUrl) {
        const imgRes = await fetch(imgUrl, { signal });
        if (!imgRes.ok) throw new Error(`Не удалось скачать результат HTTP ${imgRes.status}`);
        await fsp.writeFile(outPath, Buffer.from(await imgRes.arrayBuffer()));
      } else {
        throw new Error('Image API не вернул изображение (ни b64_json, ни url).');
      }
      return await this._finalizeMeta({ id, outPath, cleanPrompt, negativePrompt, model: effectiveSettings.openaiImageModel || 'OpenAI Image API', backendUsed: 'openai_api', w, h, stCount, cfgVal, actualSeed, t0, onProgress });
    }

    // ---------- 3. External ComfyUI API ----------
    if (chosenBackend === 'comfyui') {
      const comfy = await this.detectComfyUI(1500, effectiveSettings.comfyUrl);
      if (!comfy) {
        throw new Error(`ComfyUI не отвечает по адресу ${effectiveSettings.comfyUrl}. Запустите ComfyUI или выберите встроенный движок.`);
      }
      const ckptName = modelFile || (await this.listInstalledModels())[0]?.filename || 'model.safetensors';
      onProgress({ status: `Отправка задачи в ComfyUI (${comfy.url})...`, step: 0, totalSteps: stCount, pct: 15 });
      const workflow = {
        3: { class_type: 'KSampler', inputs: { seed: actualSeed, steps: stCount, cfg: cfgVal, sampler_name: 'euler_ancestral', scheduler: 'normal', denoise: 1, model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
        4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: ckptName } },
        5: { class_type: 'EmptyLatentImage', inputs: { width: w, height: h, batch_size: 1 } },
        6: { class_type: 'CLIPTextEncode', inputs: { text: cleanPrompt, clip: ['4', 1] } },
        7: { class_type: 'CLIPTextEncode', inputs: { text: String(negativePrompt || ''), clip: ['4', 1] } },
        8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['4', 2] } },
        9: { class_type: 'SaveImage', inputs: { filename_prefix: id, images: ['8', 0] } },
      };
      const qRes = await fetch(`${comfy.url}/prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: workflow }),
        signal,
      });
      if (!qRes.ok) throw new Error(`Ошибка ComfyUI HTTP ${qRes.status}`);
      const qJson = await qRes.json();
      const promptId = qJson.prompt_id;
      if (!promptId) throw new Error('ComfyUI не вернул prompt_id.');

      // Poll history until finished
      let savedImg = null;
      for (let poll = 0; poll < 300; poll++) {
        if (signal?.aborted) throw new Error('Генерация отменена.');
        await new Promise((r) => setTimeout(r, 600));
        onProgress({ status: 'ComfyUI генерирует изображение...', step: 0, totalSteps: stCount, pct: Math.min(92, 20 + poll * 2) });
        const hRes = await fetch(`${comfy.url}/history/${encodeURIComponent(promptId)}`, { signal });
        if (!hRes.ok) continue;
        const hJson = await hRes.json();
        const item = hJson[promptId];
        if (item?.outputs) {
          for (const nodeOut of Object.values(item.outputs)) {
            if (Array.isArray(nodeOut?.images) && nodeOut.images.length > 0) {
              savedImg = nodeOut.images[0];
              break;
            }
          }
          if (savedImg) break;
        }
      }
      if (!savedImg) throw new Error('ComfyUI не завершил генерацию вовремя.');
      const viewUrl = `${comfy.url}/view?filename=${encodeURIComponent(savedImg.filename)}&subfolder=${encodeURIComponent(savedImg.subfolder || '')}&type=${encodeURIComponent(savedImg.type || 'output')}`;
      const imgRes = await fetch(viewUrl, { signal });
      if (!imgRes.ok) throw new Error(`Ошибка загрузки результата ComfyUI HTTP ${imgRes.status}`);
      await fsp.writeFile(outPath, Buffer.from(await imgRes.arrayBuffer()));
      return await this._finalizeMeta({ id, outPath, cleanPrompt, negativePrompt, model: ckptName, backendUsed: 'comfyui', w, h, stCount, cfgVal, actualSeed, t0, onProgress });
    }

    // ---------- 4. Native stable-diffusion.cpp (vulkan / cuda12 / rocm / cpu) ----------
    const sdBin = sdMap[chosenBackend] || this.findSdBinary(chosenBackend);
    if (!sdBin) {
      throw new Error(
        `Движок «${chosenBackend.toUpperCase()}» не установлен. Откройте вкладку «⚙️ Движок и Ресурсы» и установите нужный вариант в 1 клик (Vulkan, CUDA 12 или CPU)!`
      );
    }

    const installed = await this.listInstalledModels();
    let chosen = null;
    if (modelFile) {
      chosen = installed.find((m) => m.filename === modelFile || m.name === modelFile) || null;
    }
    if (!chosen) chosen = installed[0] || null;
    if (!chosen) {
      throw new Error('Сначала скачайте хотя бы одну модель генерации изображений (кнопка «+ Скачать модели»).');
    }

    // Protect Windows sd-cli from Cyrillic user profile paths like C:\Users\Богдан\...
    const safeModelPath = await resolveWindowsAsciiModelPath(chosen.path);
    const { cliOutPath, needsCopyBack } = await resolveWindowsAsciiOutPath(outPath);

    const activeBackend = SD_VARIANTS.includes(chosenBackend) ? chosenBackend : 'vulkan';
    const firstPlan = buildSdCliArgs({
      modelPath: safeModelPath,
      outPath: cliOutPath,
      prompt: cleanPrompt,
      negativePrompt,
      width: w,
      height: h,
      steps: stCount,
      cfg: cfgVal,
      seed: actualSeed,
      modelArch: chosen.arch,
      settings: effectiveSettings,
      hw,
      backend: activeBackend,
      forceSafeMode: false,
    });

    onProgress({
      status: `Запуск ${chosen.name} [${activeBackend.toUpperCase()} · ${firstPlan.threads} CPU · ~${firstPlan.estimate.estimatedVramGb} ГБ VRAM]...`,
      step: 0,
      totalSteps: stCount,
      pct: 5,
    });

    let runRes = await this._runSdCliOnce({
      sdBin,
      cliArgs: firstPlan.args,
      outPath,
      cliOutPath,
      needsCopyBack,
      steps: stCount,
      backend: activeBackend,
      gpuDeviceIndex: effectiveSettings.gpuDeviceIndex,
      onProgress,
      signal,
    });

    let backendUsed = activeBackend;

    // Smart Auto-Recovery on VRAM OOM or 0xC0000409 driver crash!
    if (!runRes.ok && effectiveSettings.autoFallbackOnError) {
      const diag = diagnoseSdError(runRes.exitCode, runRes.rawStderr, {
        backend: activeBackend,
        hasCpuFallback: Boolean(sdMap.cpu),
      });

      // Attempt 2: Ultra-Low-VRAM safe mode on same GPU engine
      if (activeBackend !== 'cpu' && diag.retryableWithLowVram) {
        const alreadyUltraSafe =
          firstPlan.estimate.effectiveFlags.offloadToCpu &&
          firstPlan.estimate.effectiveFlags.clipOnCpu &&
          firstPlan.estimate.effectiveFlags.vaeOnCpu &&
          firstPlan.estimate.effectiveFlags.diffusionFa &&
          firstPlan.estimate.effectiveFlags.vaeTiling &&
          firstPlan.estimate.effectiveFlags.quantType !== 'f16';

        if (!alreadyUltraSafe) {
          onProgress({
            status: `⚡ ${diag.shortTitle} — автоперезапуск в экономном режиме памяти (Offload + Q8_0 + FlashAttn)...`,
            step: 0,
            totalSteps: stCount,
            pct: 8,
          });
          const safePlan = buildSdCliArgs({
            modelPath: safeModelPath,
            outPath: cliOutPath,
            prompt: cleanPrompt,
            negativePrompt,
            width: w,
            height: h,
            steps: stCount,
            cfg: cfgVal,
            seed: actualSeed,
            modelArch: chosen.arch,
            settings: effectiveSettings,
            hw,
            backend: activeBackend,
            forceSafeMode: true,
          });
          runRes = await this._runSdCliOnce({
            sdBin,
            cliArgs: safePlan.args,
            outPath,
            cliOutPath,
            needsCopyBack,
            steps: stCount,
            backend: activeBackend,
            gpuDeviceIndex: effectiveSettings.gpuDeviceIndex,
            onProgress,
            signal,
          });
          if (runRes.ok) backendUsed = `${activeBackend} (эконом VRAM)`;
        }
      }

      // Attempt 3: Automatic fallback to installed CPU engine if GPU driver crashed (e.g. 3221226505)
      if (!runRes.ok && activeBackend !== 'cpu' && sdMap.cpu && diag.retryableWithCpu) {
        onProgress({
          status: `🛡️ Сбой ${activeBackend.toUpperCase()} — автопереключение на стабильный CPU-движок...`,
          step: 0,
          totalSteps: stCount,
          pct: 10,
        });
        const cpuPlan = buildSdCliArgs({
          modelPath: safeModelPath,
          outPath: cliOutPath,
          prompt: cleanPrompt,
          negativePrompt,
          width: w,
          height: h,
          steps: stCount,
          cfg: cfgVal,
          seed: actualSeed,
          modelArch: chosen.arch,
          settings: { ...effectiveSettings, backend: 'cpu', vramLimitPct: 0 },
          hw,
          backend: 'cpu',
          forceSafeMode: false,
        });
        runRes = await this._runSdCliOnce({
          sdBin: sdMap.cpu,
          cliArgs: cpuPlan.args,
          outPath,
          cliOutPath,
          needsCopyBack,
          steps: stCount,
          backend: 'cpu',
          gpuDeviceIndex: 0,
          onProgress,
          signal,
        });
        if (runRes.ok) backendUsed = 'cpu (авто-резерв)';
      }
    }

    if (!runRes.ok) {
      const finalDiag = diagnoseSdError(runRes.exitCode, runRes.rawStderr, {
        backend: activeBackend,
        hasCpuFallback: Boolean(sdMap.cpu),
      });
      const err = new Error(finalDiag.message);
      err.diagnosis = finalDiag;
      throw err;
    }

    return await this._finalizeMeta({
      id,
      outPath,
      cleanPrompt,
      negativePrompt,
      model: chosen.name,
      backendUsed,
      w,
      h,
      stCount,
      cfgVal,
      actualSeed,
      t0,
      onProgress,
    });
  }

  async _finalizeMeta({ id, outPath, cleanPrompt, negativePrompt, model, backendUsed, w, h, stCount, cfgVal, actualSeed, t0, onProgress }) {
    const elapsedMs = Date.now() - t0;
    const meta = {
      id,
      filename: `${id}.png`,
      path: outPath,
      prompt: cleanPrompt,
      negativePrompt: String(negativePrompt || ''),
      model,
      backendUsed,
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
    onProgress({ status: `✓ Готово за ${(elapsedMs / 1000).toFixed(1)}с (${backendUsed})!`, step: stCount, totalSteps: stCount, pct: 100 });
    return { ok: true, ...meta };
  }
}
