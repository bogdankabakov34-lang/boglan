import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { detectHardwareProfile, parseModelParamsB } from './local-turbo.js';

export const ALLOCATION_PRESETS = [
  {
    id: 'balanced',
    name: 'Сбалансированный (Авто)',
    icon: '⚖️',
    badge: 'Оптимально',
    description: 'Автоматически распределяет слои между VRAM и RAM, включает q4_0 KV-кэш и SSD-архив контекста.',
  },
  {
    id: 'max_speed',
    name: 'Макс. скорость (VRAM → RAM)',
    icon: '⚡',
    badge: 'Максимум ток/с',
    description: 'Отдаёт максимум доступной VRAM (90%) под слои модели, держит быстрый контекст без перелива на диск.',
  },
  {
    id: 'max_context',
    name: 'Макс. контекст (RAM + SSD)',
    icon: '📚',
    badge: 'До 64K–256K ток.',
    description: 'Включает Flash Attention + q4_0 KV (в 4× меньше RAM на токен), расширяет окно num_ctx и активирует SSD-память контекста.',
  },
  {
    id: 'eco_background',
    name: 'Тихий / Экономный',
    icon: '🪶',
    badge: 'Бережёт ПК',
    description: 'Ограничивает VRAM (60%) и RAM (55%), оставляя запас памяти для браузера, IDE и игр, выгружая архив на SSD.',
  },
  {
    id: 'giant_model_overflow',
    name: 'Гигантская модель (VRAM+RAM+SSD)',
    icon: '🐘',
    badge: '14B–70B через SSD',
    description: 'Задействует mmap с SSD + low_vram + q4_0 KV + num_batch=128 для запуска моделей больше объёма VRAM и RAM.',
  },
];

function safeWriteJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

/**
 * Estimate typical transformer layer count from model parameter size (in billions).
 */
export function estimateModelLayers(modelName = '', paramsB = 8) {
  const lower = String(modelName || '').toLowerCase();
  if (/\b0\.5b|0\.6b|1b\b/.test(lower)) return 24;
  if (/\b1\.5b|2b\b/.test(lower)) return 28;
  if (/\b3b|4b\b/.test(lower)) return 32;
  if (/\b7b|8b|9b\b/.test(lower)) return 32;
  if (/\b10b|11b|12b|14b\b/.test(lower)) return 40;
  if (/\b20b|22b|24b|27b\b/.test(lower)) return 48;
  if (/\b30b|32b|34b\b/.test(lower)) return 64;
  if (/\b70b|72b\b/.test(lower)) return 80;
  const p = Number(paramsB) || 8;
  if (p <= 2) return 24;
  if (p <= 9) return 32;
  if (p <= 16) return 40;
  if (p <= 28) return 48;
  if (p <= 40) return 64;
  return 80;
}

/**
 * Estimate model weight footprint in GB if exact byte size is unknown.
 */
export function estimateModelWeightsGb(modelName = '', modelSizeBytes = 0) {
  if (Number(modelSizeBytes) > 0) {
    return Number((Number(modelSizeBytes) / (1024 ** 3)).toFixed(2));
  }
  const paramsB = parseModelParamsB(modelName, 0);
  const lower = String(modelName || '').toLowerCase();
  const bytesPerParam =
    /iq2|q2_k/.test(lower) ? 0.36 :
    /iq3|q3_k/.test(lower) ? 0.46 :
    /q4_0|q4_k|qat/.test(lower) ? 0.60 :
    /q5_k/.test(lower) ? 0.72 :
    /q6_k/.test(lower) ? 0.84 :
    /q8_0/.test(lower) ? 1.05 : 0.60;
  return Number((paramsB * bytesPerParam).toFixed(2));
}

/**
 * Detect storage drives, free/total space, and best-effort NVMe/SSD/HDD classification.
 * Supports `override` for deterministic unit tests.
 */
export function detectStorageDrives({ cacheDir = null, override = null } = {}) {
  if (Array.isArray(override)) {
    return override.map((d) => ({
      mount: String(d.mount || '/'),
      label: String(d.label || d.mount || '/'),
      kind: String(d.kind || 'SSD'),
      isNvme: /nvme/i.test(String(d.kind || '')),
      isSsd: /ssd|nvme/i.test(String(d.kind || 'SSD')),
      totalGb: Number(d.totalGb || 256),
      freeGb: Number(d.freeGb || 64),
      estReadMbSec: Number(d.estReadMbSec || (/nvme/i.test(String(d.kind || '')) ? 3200 : /hdd/i.test(String(d.kind || '')) ? 140 : 520)),
    }));
  }

  const targetDir = cacheDir || path.join(os.homedir(), '.ollamacode');
  const drives = [];
  const seen = new Set();

  const inspectMount = (mountPath, label = null, kindHint = null) => {
    const key = mountPath.toLowerCase();
    if (seen.has(key)) return;
    try {
      if (typeof fs.statfsSync === 'function') {
        const st = fs.statfsSync(mountPath);
        const blockSize = Number(st.bsize || 4096);
        const totalGb = Number(((Number(st.blocks || 0) * blockSize) / (1024 ** 3)).toFixed(1));
        const freeGb = Number(((Number(st.bavail || st.bfree || 0) * blockSize) / (1024 ** 3)).toFixed(1));
        if (totalGb <= 0) return;
        seen.add(key);
        const kind = kindHint || 'SSD';
        const isNvme = /nvme/i.test(kind);
        const isHdd = /hdd/i.test(kind);
        drives.push({
          mount: mountPath,
          label: label || mountPath,
          kind,
          isNvme,
          isSsd: !isHdd,
          totalGb,
          freeGb,
          estReadMbSec: isNvme ? 3200 : isHdd ? 140 : 520,
        });
      }
    } catch {
      // mount unavailable
    }
  };

  if (process.platform === 'win32') {
    // Detect Windows drives + MediaType (SSD / NVMe / HDD) via PowerShell best-effort
    const kindByLetter = new Map();
    try {
      const ps = [
        '$ErrorActionPreference="SilentlyContinue"',
        'Get-Partition | Where-Object { $_.DriveLetter } | ForEach-Object {',
        '  $d = Get-Disk -Number $_.DiskNumber;',
        '  $pd = Get-PhysicalDisk | Where-Object { $_.DeviceId -eq [string]$_.DiskNumber } | Select-Object -First 1;',
        '  $bus = [string]$d.BusType; $mt = [string]$pd.MediaType;',
        '  Write-Output ("{0}:{1}:{2}" -f $_.DriveLetter, $bus, $mt)',
        '}',
      ].join('; ');
      const out = execSync(`powershell.exe -NoProfile -NonInteractive -Command "${ps.replace(/"/g, '\\"')}"`, {
        timeout: 2200,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).toString('utf8');
      for (const line of out.split(/\r?\n/)) {
        const [letter, bus, mt] = line.trim().split(':');
        if (!letter) continue;
        const k = /nvme/i.test(bus) ? 'NVMe SSD' : /hdd/i.test(mt) ? 'HDD' : 'SSD';
        kindByLetter.set(letter.toUpperCase(), k);
      }
    } catch {
      // fallback to statfs scan
    }
    for (const letter of ['C', 'D', 'E', 'F', 'G', 'H']) {
      const root = `${letter}:\\`;
      if (fs.existsSync(root)) {
        inspectMount(root, `Диск ${letter}:`, kindByLetter.get(letter) || 'SSD');
      }
    }
  } else {
    // Linux / macOS: inspect /sys/block rotational flag for NVMe / SSD / HDD
    let rootKind = 'SSD';
    if (process.platform === 'linux') {
      try {
        const blocks = fs.readdirSync('/sys/block').filter((b) => /^(nvme|sd|vd|mmc)/.test(b));
        if (blocks.some((b) => b.startsWith('nvme'))) {
          rootKind = 'NVMe SSD';
        } else if (blocks.length > 0) {
          const rotPath = `/sys/block/${blocks[0]}/queue/rotational`;
          if (fs.existsSync(rotPath) && fs.readFileSync(rotPath, 'utf8').trim() === '1') {
            rootKind = 'HDD';
          }
        }
      } catch {
        // ignore
      }
    } else if (process.platform === 'darwin') {
      rootKind = 'NVMe SSD';
    }
    inspectMount('/', 'Системный диск (/)', rootKind);
    if (fs.existsSync(targetDir)) {
      const targetRoot = path.parse(path.resolve(targetDir)).root || '/';
      inspectMount(targetRoot, targetRoot, rootKind);
    }
  }

  if (drives.length === 0) {
    drives.push({
      mount: path.parse(path.resolve(targetDir)).root || '/',
      label: 'Основной накопитель',
      kind: 'SSD',
      isNvme: false,
      isSsd: true,
      totalGb: 256,
      freeGb: 32,
      estReadMbSec: 520,
    });
  }
  return drives;
}

/**
 * Fast, non-destructive SSD throughput mini-benchmark (writes & reads a temporary buffer, then deletes it).
 */
export function benchmarkSsdSpeed(targetDir, { sizeMb = 16 } = {}) {
  const dir = targetDir || path.join(os.homedir(), '.ollamacode', 'ssd-tier');
  fs.mkdirSync(dir, { recursive: true });
  const bytes = Math.max(2, Math.min(64, Number(sizeMb) || 16)) * 1024 * 1024;
  const tmpFile = path.join(dir, `.oc-ssd-bench-${process.pid}-${Date.now()}.bin`);
  const chunk = crypto.randomBytes(1024 * 1024); // 1 MB random incompressible buffer
  const chunks = Math.ceil(bytes / chunk.length);

  try {
    const tW0 = performance.now();
    const fdW = fs.openSync(tmpFile, 'w');
    try {
      for (let i = 0; i < chunks; i++) {
        fs.writeSync(fdW, chunk, 0, chunk.length);
      }
      fs.fsyncSync(fdW);
    } finally {
      fs.closeSync(fdW);
    }
    const writeMs = Math.max(1, performance.now() - tW0);

    const tR0 = performance.now();
    const readBuf = Buffer.allocUnsafe(chunk.length);
    const fdR = fs.openSync(tmpFile, 'r');
    try {
      for (let i = 0; i < chunks; i++) {
        fs.readSync(fdR, readBuf, 0, readBuf.length, i * chunk.length);
      }
    } finally {
      fs.closeSync(fdR);
    }
    const readMs = Math.max(1, performance.now() - tR0);

    const actualMb = (chunks * chunk.length) / (1024 * 1024);
    const writeMbSec = Number((actualMb / (writeMs / 1000)).toFixed(0));
    const readMbSec = Number((actualMb / (readMs / 1000)).toFixed(0));
    const tier =
      readMbSec >= 1800 ? 'NVMe Gen3/Gen4 (сверхбыстрый)' :
      readMbSec >= 420 ? 'SSD (быстрый)' :
      'Медленный SSD / HDD';

    return {
      ok: true,
      dir,
      testedMb: actualMb,
      writeMbSec,
      readMbSec,
      writeMs: Math.round(writeMs),
      readMs: Math.round(readMs),
      tier,
      timestamp: new Date().toISOString(),
    };
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
}

/**
 * Pure mathematical 3-tier VRAM / RAM / SSD allocation planner.
 * Computes exact GPU layer split (`num_gpu`), safe max `num_ctx`, effective context with SSD archive,
 * memory footprint per tier, Ollama runtime options, Ollama env vars, and throughput estimate.
 */
export function computeAllocationPlan({
  hw,
  gpus = [],
  drives = [],
  config = {},
  modelName = 'qwen2.5-coder:7b',
  modelSizeBytes = 0,
  modelMaxContext = 0,
  measuredSsdReadMbSec = 0,
}) {
  const profile = hw || detectHardwareProfile();
  const paramsB = parseModelParamsB(modelName, modelSizeBytes);
  const totalLayers = estimateModelLayers(modelName, paramsB);
  const weightsGb = estimateModelWeightsGb(modelName, modelSizeBytes);

  // Select target GPU (discrete NVIDIA/AMD/Apple first, or iGPU if Vulkan enabled)
  const mainGpuIdx = Math.max(0, Number(config.mainGpu) || 0);
  const pickedGpu = Array.isArray(gpus) && gpus.length > 0
    ? (gpus[mainGpuIdx] || gpus[0])
    : null;

  let detectedVramGb = 0;
  let gpuLabel = profile.gpuName || 'CPU / встроенная графика';
  let isUnifiedVram = false;

  if (pickedGpu && Number(pickedGpu.vramTotalMb) > 0 && !pickedGpu.integrated) {
    detectedVramGb = Number((Number(pickedGpu.vramTotalMb) / 1024).toFixed(2));
    gpuLabel = pickedGpu.name || gpuLabel;
  } else if (profile.vramGb > 0) {
    detectedVramGb = Number(profile.vramGb);
    isUnifiedVram = Boolean(profile.isAppleSilicon);
  } else if (config.enableVulkan && (profile.isAmdApu || profile.gpuVendor === 'amd_igpu' || pickedGpu?.integrated)) {
    // Integrated GPU (e.g. AMD Radeon Vega 7 / Intel Iris) shares system RAM via Vulkan
    isUnifiedVram = true;
    detectedVramGb = Number(Math.min(profile.totalRamGb * 0.45, Math.max(1.5, profile.totalRamGb - 3.0)).toFixed(2));
    gpuLabel = pickedGpu?.name || profile.gpuName || 'Integrated GPU (Vulkan · общая RAM)';
  }

  const vramBudgetPct = Math.max(0, Math.min(95, Number(config.vramBudgetPct ?? 85)));
  const ramBudgetPct = Math.max(25, Math.min(95, Number(config.ramBudgetPct ?? 75)));
  const vramReserveGb = Math.max(0.1, Math.min(4.0, (Number(config.vramReserveMb ?? 512)) / 1024));
  const osRamReserveGb = Math.max(0.8, Math.min(8.0, Number(config.osRamReserveGb ?? (profile.platform === 'win32' ? 2.0 : 1.2))));

  const rawVramBudgetGb = detectedVramGb > 0
    ? Math.max(0, Math.min(detectedVramGb - vramReserveGb, detectedVramGb * (vramBudgetPct / 100)))
    : 0;
  const vramBudgetGb = Number(rawVramBudgetGb.toFixed(2));

  // If iGPU shares system RAM, avoid double-counting VRAM and RAM budgets!
  const rawRamBudgetGb = Math.max(
    1.0,
    Math.min(profile.totalRamGb - osRamReserveGb, profile.totalRamGb * (ramBudgetPct / 100))
  );
  const ramBudgetGb = Number(
    (isUnifiedVram ? Math.max(1.0, rawRamBudgetGb - vramBudgetGb * 0.85) : rawRamBudgetGb).toFixed(2)
  );

  // Pick SSD drive matching cacheDir or largest SSD
  const targetDrive =
    (drives || []).find((d) => config.ssdCacheDir && String(config.ssdCacheDir).toLowerCase().startsWith(String(d.mount).toLowerCase())) ||
    (drives || [])[0] ||
    { mount: '/', label: 'SSD', kind: 'SSD', freeGb: 32, totalGb: 256, estReadMbSec: 520 };

  const ssdBudgetGb = Number(
    Math.max(0.5, Math.min(Math.max(0.5, targetDrive.freeGb - 2), Number(config.ssdBudgetGb ?? 8))).toFixed(2)
  );
  const ssdReadMbSec = Number(measuredSsdReadMbSec) > 0 ? Number(measuredSsdReadMbSec) : Number(targetDrive.estReadMbSec || 520);

  // KV-cache memory math per 1024 tokens:
  // Modern GQA 7B-14B model uses ~0.13 GB per 1K ctx at f16; q8_0 cuts ~46%; q4_0 cuts ~72%!
  const kvCacheType = ['q4_0', 'q8_0', 'f16'].includes(config.kvCacheType) ? config.kvCacheType : 'q4_0';
  const kvScale = kvCacheType === 'q4_0' ? 0.28 : kvCacheType === 'q8_0' ? 0.54 : 1.0;
  const numParallel = Math.max(1, Math.min(4, Number(config.numParallel) || 1));
  const kvBasePer1kGb = Math.max(0.04, (paramsB / 10) * 0.13);
  const kvGbPer1k = kvBasePer1kGb * kvScale * numParallel;
  const baselineKvGbPer1k = kvBasePer1kGb * 1.0 * 4; // Stock Ollama default (f16 + 4 parallel slots)

  const targetNumCtx = Math.max(1024, Math.min(131072, Number(config.targetNumCtx) || 4096));
  const kvCacheGb = Number((kvGbPer1k * (targetNumCtx / 1024)).toFixed(3));
  const numBatch = Math.max(64, Math.min(2048, Number(config.numBatch) || (profile.totalRamGb <= 9 ? 256 : 512)));
  const computeBufferGb = Number((numBatch <= 128 ? 0.20 : numBatch <= 256 ? 0.28 : numBatch <= 512 ? 0.42 : 0.65).toFixed(2));

  // Distribute layers across Tier 1 (VRAM) -> Tier 2 (RAM) -> Tier 3 (SSD mmap/swap)
  const gbPerLayer = weightsGb / Math.max(1, totalLayers);

  let vramLayers = 0;
  let weightsInVramGb = 0;
  let kvInVramGb = 0;

  if (vramBudgetGb > 0.3) {
    if (config.gpuLayersMode === 'manual' && Number.isFinite(Number(config.manualGpuLayers))) {
      vramLayers = Math.max(0, Math.min(totalLayers, Math.round(Number(config.manualGpuLayers))));
    } else {
      // Auto layer fit: reserve KV cache & compute buffer inside VRAM if entire model fits, else keep partial KV in VRAM
      const usableForWeights = Math.max(0, vramBudgetGb - Math.min(kvCacheGb + computeBufferGb * 0.7, vramBudgetGb * 0.38));
      vramLayers = Math.max(0, Math.min(totalLayers, Math.floor(usableForWeights / Math.max(0.01, gbPerLayer))));
      // If whole model + KV fits in VRAM budget, offload 100% layers
      if (weightsGb + kvCacheGb + computeBufferGb <= vramBudgetGb) {
        vramLayers = totalLayers;
      }
    }
    weightsInVramGb = Number(Math.min(weightsGb, vramLayers * gbPerLayer).toFixed(2));
    const vramLeftAfterWeights = Math.max(0, vramBudgetGb - weightsInVramGb);
    kvInVramGb = Number(Math.min(kvCacheGb, vramLeftAfterWeights * 0.85).toFixed(3));
  }

  const remainingLayersAfterVram = Math.max(0, totalLayers - vramLayers);
  const remainingWeightsGb = Math.max(0, weightsGb - weightsInVramGb);
  const kvInRamGb = Number(Math.max(0, kvCacheGb - kvInVramGb).toFixed(3));

  const ramUsableForWeights = Math.max(0, ramBudgetGb - kvInRamGb - computeBufferGb);
  const ramLayers =
    remainingLayersAfterVram === 0
      ? 0
      : Math.max(0, Math.min(remainingLayersAfterVram, Math.floor((ramUsableForWeights + 0.05) / Math.max(0.01, gbPerLayer))));
  const weightsInRamGb = Number(Math.min(remainingWeightsGb, ramLayers * gbPerLayer).toFixed(2));

  const ssdLayers = Math.max(0, remainingLayersAfterVram - ramLayers);
  const weightsInSsdGb = Number(Math.max(0, remainingWeightsGb - weightsInRamGb).toFixed(2));

  const vramUsedGb = Number((weightsInVramGb + kvInVramGb + (vramLayers > 0 ? computeBufferGb * 0.4 : 0)).toFixed(2));
  const ramUsedGb = Number((weightsInRamGb + kvInRamGb + computeBufferGb).toFixed(2));

  // Compute maximum safe active num_ctx that fits cleanly in VRAM + RAM without SSD weight thrashing
  const combinedFastBudgetGb = vramBudgetGb + ramBudgetGb;
  const freeFastMemoryForKvGb = Math.max(0.15, combinedFastBudgetGb - weightsGb - computeBufferGb);
  const rawMaxSafeCtx = Math.floor((freeFastMemoryForKvGb / Math.max(0.005, kvGbPer1k)) * 1024);
  // Snap cleanly to nice power-of-2 / 1024 multiples capped at model max or 65536
  const maxCap = modelMaxContext > 0 ? Math.min(131072, modelMaxContext) : 65536;
  const maxSafeNumCtx = Math.max(2048, Math.min(maxCap, Math.floor(rawMaxSafeCtx / 1024) * 1024));

  // Stock Ollama baseline context for the exact same memory budget (so user sees real expansion gain!)
  const stockCtx = Math.max(1024, Math.floor((freeFastMemoryForKvGb / Math.max(0.01, baselineKvGbPer1k)) * 1024));
  const activeContextMultiplier = Number((Math.max(targetNumCtx, maxSafeNumCtx) / Math.max(1024, stockCtx)).toFixed(1));

  // Effective context with SSD Context Offload Tier enabled:
  // Every 1 GB of SSD context budget stores ~200M chars ≈ ~60M tokens; we expose a realistic fast-index tier up to 256K tokens!
  const ssdContextEnabled = config.ssdContextOffload !== false;
  const ssdArchiveMaxTokens = ssdContextEnabled
    ? Math.min(262144, Math.max(32768, Math.round(ssdBudgetGb * 32768)))
    : 0;
  const effectiveContextTokens = targetNumCtx + ssdArchiveMaxTokens;

  // Bandwidth-weighted token/s throughput estimate across VRAM -> RAM -> SSD!
  const vramBw = isUnifiedVram ? (profile.isAppleSilicon ? 140 : 48) : 260; // GB/s
  const ramBw = profile.isAppleSilicon ? 120 : 38; // GB/s
  const ssdBw = Math.max(0.15, ssdReadMbSec / 1024); // GB/s
  const timePerTokenSec =
    weightsInVramGb / vramBw +
    weightsInRamGb / ramBw +
    weightsInSsdGb / Math.max(0.15, ssdBw * 0.65); // mmap random-page penalty
  const estimatedTokPerSec =
    timePerTokenSec > 0
      ? Number(Math.max(0.4, Math.min(220, (1 / timePerTokenSec) * 0.82)).toFixed(1))
      : 25;

  // Recommended Ollama runtime options
  const useMmap = config.useMmap !== false;
  // Never mlock if there is any SSD spill or total RAM headroom is tight
  const safeMlock =
    Boolean(config.useMlock) &&
    weightsInSsdGb === 0 &&
    profile.totalRamGb - ramUsedGb - osRamReserveGb >= 2.5;
  const lowVram =
    config.lowVram === true ||
    (vramBudgetGb > 0 && vramLayers < totalLayers) ||
    profile.ramTier === 'ultra_low_ram';

  const numGpu =
    vramBudgetGb <= 0
      ? 0
      : vramLayers >= totalLayers && config.gpuLayersMode !== 'manual'
        ? 999
        : vramLayers;

  const numThread = Math.max(
    1,
    Math.min(64, Number(config.numThread) || profile.recommendedThreads || 4)
  );

  const ollamaOptions = {
    num_gpu: numGpu,
    num_ctx: targetNumCtx,
    num_batch: numBatch,
    num_thread: numThread,
    use_mmap: useMmap,
    use_mlock: safeMlock,
    low_vram: lowVram,
    ...(pickedGpu && mainGpuIdx > 0 ? { main_gpu: mainGpuIdx } : {}),
  };

  // Recommended Ollama environment variables
  const ollamaEnv = {
    OLLAMA_FLASH_ATTENTION: '1',
    OLLAMA_KV_CACHE_TYPE: kvCacheType,
    OLLAMA_NUM_PARALLEL: String(numParallel),
    OLLAMA_MAX_LOADED_MODELS: String(Math.max(1, Number(config.maxLoadedModels) || 1)),
    OLLAMA_KEEP_ALIVE: String(config.keepAlive || (profile.ramTier === 'ultra_low_ram' ? '3m' : '15m')),
    OLLAMA_GPU_OVERHEAD: String(Math.round(vramReserveGb * 1024 * 1024 * 1024)),
    OLLAMA_SCHED_SPREAD: (Array.isArray(gpus) && gpus.length > 1 && config.multiGpuSpread) ? '1' : '0',
    OLLAMA_LOAD_TIMEOUT: '5m',
  };
  if (config.enableVulkan) {
    ollamaEnv.OLLAMA_VULKAN = '1';
  }
  if (config.ssdModelsDir && String(config.ssdModelsDir).trim()) {
    ollamaEnv.OLLAMA_MODELS = String(config.ssdModelsDir).trim();
  }

  // Status + actionable warnings & tips
  const warnings = [];
  const tips = [];
  let health = 'optimal';

  if (weightsInSsdGb > 0.1) {
    health = targetDrive.isSsd ? 'ssd_tiered' : 'warn';
    warnings.push(
      `Часть весов модели (${weightsInSsdGb} ГБ / ${ssdLayers} слоёв) вынесена на ${targetDrive.kind} через mmap (${ssdReadMbSec} МБ/с). ` +
      (targetDrive.isSsd
        ? 'Модель запустится без OOM, но скорость будет ниже, чем полностью в RAM/VRAM.'
        : 'Обнаружен HDD! Для скорости перенесите кэш/модели на NVMe/SSD или выберите более компактный квант (Q3_K_S / Q2_K).')
    );
  }
  if (targetNumCtx > maxSafeNumCtx && weightsInSsdGb === 0) {
    health = 'warn';
    warnings.push(
      `Целевой num_ctx=${targetNumCtx} превышает комфортный лимит (${maxSafeNumCtx}) для текущего бюджета VRAM+RAM. ` +
      `Включите KV q4_0 или уменьшите num_ctx до ${maxSafeNumCtx}, оставив длинную историю в SSD-архиве контекста.`
    );
  }
  if (kvCacheType === 'f16' && profile.totalRamGb <= 16) {
    tips.push('Переключите KV-кэш на q4_0 (с Flash Attention) — это освободит до 72% памяти под контекст и позволит увеличить num_ctx в 3–4×!');
  }
  if (ssdContextEnabled) {
    tips.push(`SSD-память контекста активна: активное окно ${targetNumCtx.toLocaleString('ru-RU')} ток. + мгновенный поиск по архиву до ${(ssdArchiveMaxTokens / 1024).toFixed(0)}K ток. на ${targetDrive.label}.`);
  }
  if (!config.enableVulkan && (profile.isAmdApu || profile.gpuVendor === 'amd_igpu')) {
    tips.push('Доступна встроенная графика AMD Radeon — включите Vulkan iGPU, чтобы перенести часть матричных операций с CPU на GPU.');
  }

  return {
    model: {
      name: modelName,
      paramsB,
      totalLayers,
      weightsGb,
      gbPerLayer: Number(gbPerLayer.toFixed(3)),
    },
    tiers: {
      vram: {
        label: gpuLabel,
        availableGb: detectedVramGb,
        budgetGb: vramBudgetGb,
        budgetPct: vramBudgetPct,
        usedGb: vramUsedGb,
        weightsGb: weightsInVramGb,
        kvGb: kvInVramGb,
        layers: vramLayers,
        layerPct: Math.round((vramLayers / Math.max(1, totalLayers)) * 100),
        isUnified: isUnifiedVram,
        reserveGb: Number(vramReserveGb.toFixed(2)),
      },
      ram: {
        totalGb: profile.totalRamGb,
        freeGb: profile.freeRamGb,
        osReserveGb: osRamReserveGb,
        budgetGb: ramBudgetGb,
        budgetPct: ramBudgetPct,
        usedGb: ramUsedGb,
        weightsGb: weightsInRamGb,
        kvGb: kvInRamGb,
        computeBufferGb,
        layers: ramLayers,
        layerPct: Math.round((ramLayers / Math.max(1, totalLayers)) * 100),
      },
      ssd: {
        mount: targetDrive.mount,
        label: targetDrive.label,
        kind: targetDrive.kind,
        freeGb: targetDrive.freeGb,
        budgetGb: ssdBudgetGb,
        weightsSpillGb: weightsInSsdGb,
        layers: ssdLayers,
        layerPct: Math.round((ssdLayers / Math.max(1, totalLayers)) * 100),
        readMbSec: ssdReadMbSec,
        mmapEnabled: useMmap,
        contextOffloadEnabled: ssdContextEnabled,
        contextArchiveMaxTokens: ssdArchiveMaxTokens,
      },
    },
    context: {
      targetNumCtx,
      maxSafeNumCtx,
      kvCacheType,
      kvCacheGb,
      kvGbPer1k: Number(kvGbPer1k.toFixed(4)),
      activeContextMultiplier,
      effectiveContextTokens,
      ssdArchiveMaxTokens,
    },
    performance: {
      estimatedTokPerSec,
      health,
      modeSummary:
        vramLayers === totalLayers
          ? `100% в VRAM (${vramLayers}/${totalLayers} слоёв)`
          : ssdLayers === 0 && vramLayers > 0
            ? `Гибрид VRAM (${vramLayers}) + RAM (${ramLayers} слоёв)`
            : ssdLayers === 0
              ? `100% в RAM (${ramLayers} слоёв · KV ${kvCacheType})`
              : `3-уровневый режим: VRAM (${vramLayers}) + RAM (${ramLayers}) + SSD mmap (${ssdLayers})`,
    },
    ollamaOptions,
    ollamaEnv,
    warnings,
    tips,
  };
}

/**
 * Tokenize Cyrillic + Latin + file paths/identifiers for ultra-fast (<2 ms) BM25-like recall from SSD.
 */
function tokenizeForIndex(text) {
  const s = String(text || '').toLowerCase();
  const raw = s.match(/[a-zа-яё0-9_./\\-]{3,}/gi) || [];
  const stop = new Set([
    'это', 'как', 'что', 'для', 'или', 'при', 'все', 'его', 'она', 'они', 'так', 'уже', 'был', 'быть',
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'are', 'was', 'not', 'you', 'your',
  ]);
  const counts = new Map();
  for (const w of raw) {
    if (stop.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return counts;
}

/**
 * SSD Context Offload Tier:
 * Archives evicted conversation turns & bulky tool outputs onto SSD with an instant local keyword/path index,
 * allowing effective context to scale to 64K–256K+ tokens while keeping active Ollama num_ctx razor-fast!
 */
export class SsdContextTier {
  constructor({ baseDir = null, maxBudgetGb = 4 } = {}) {
    this.baseDir = baseDir || path.join(os.homedir(), '.ollamacode', 'ssd-context-tier');
    this.maxBudgetBytes = Math.max(64 * 1024 * 1024, Math.round((Number(maxBudgetGb) || 4) * 1024 ** 3));
    this.enabled = true;
    this.totalRecalls = 0;
  }

  setConfig({ baseDir = null, maxBudgetGb = null, enabled = null } = {}) {
    if (baseDir && typeof baseDir === 'string') {
      this.baseDir = path.join(baseDir, 'context-tier');
    }
    if (Number.isFinite(Number(maxBudgetGb)) && Number(maxBudgetGb) > 0) {
      this.maxBudgetBytes = Math.max(64 * 1024 * 1024, Math.round(Number(maxBudgetGb) * 1024 ** 3));
    }
    if (typeof enabled === 'boolean') {
      this.enabled = enabled;
    }
  }

  _sessionFile(sessionId = 'default') {
    const safe = String(sessionId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'default';
    return path.join(this.baseDir, `${safe}.json`);
  }

  _loadSession(sessionId = 'default') {
    const fp = this._sessionFile(sessionId);
    try {
      if (!fs.existsSync(fp)) return { sessionId, chunks: [], updatedAt: 0 };
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
      return {
        sessionId,
        chunks: Array.isArray(parsed?.chunks) ? parsed.chunks : [],
        updatedAt: Number(parsed?.updatedAt) || 0,
      };
    } catch {
      return { sessionId, chunks: [], updatedAt: 0 };
    }
  }

  _saveSession(sessionId, doc) {
    fs.mkdirSync(this.baseDir, { recursive: true });
    doc.updatedAt = Date.now();
    safeWriteJsonAtomic(this._sessionFile(sessionId), doc);
    this._enforceDiskBudget();
  }

  _enforceDiskBudget() {
    try {
      if (!fs.existsSync(this.baseDir)) return;
      const files = fs.readdirSync(this.baseDir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => {
          const full = path.join(this.baseDir, f);
          const st = fs.statSync(full);
          return { full, size: st.size, mtimeMs: st.mtimeMs };
        })
        .sort((a, b) => a.mtimeMs - b.mtimeMs);
      let total = files.reduce((s, f) => s + f.size, 0);
      while (total > this.maxBudgetBytes && files.length > 1) {
        const oldest = files.shift();
        try {
          fs.unlinkSync(oldest.full);
          total -= oldest.size;
        } catch {
          break;
        }
      }
    } catch {
      // best effort
    }
  }

  /**
   * Archive evicted conversation messages onto SSD before ContextManager compacts them.
   */
  archiveMessages(sessionId = 'default', messages = []) {
    if (!this.enabled || !Array.isArray(messages) || messages.length === 0) {
      return { archived: 0, totalChunks: 0, totalTokens: 0 };
    }
    const doc = this._loadSession(sessionId);
    let added = 0;

    for (const m of messages) {
      if (!m || typeof m.content !== 'string') continue;
      const text = m.content.trim();
      if (text.length < 24 || text.startsWith('[Сводка предыдущей части')) continue;
      // Split very large messages into <=2000-char searchable chunks
      const step = 1800;
      for (let off = 0; off < text.length; off += step) {
        const slice = text.slice(off, off + step);
        const hash = crypto.createHash('sha1').update(`${m.role}:${slice}`).digest('hex').slice(0, 12);
        if (doc.chunks.some((c) => c.hash === hash)) continue;
        const tokMap = tokenizeForIndex(slice);
        const topTerms = [...tokMap.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 48)
          .map(([k, v]) => [k, v]);
        doc.chunks.push({
          id: `ssd_${doc.chunks.length + 1}_${hash.slice(0, 6)}`,
          hash,
          role: m.role || 'user',
          toolName: m.tool_name || null,
          ts: Date.now(),
          chars: slice.length,
          estTokens: Math.ceil(slice.length / 3.2),
          terms: topTerms,
          text: slice,
        });
        added++;
      }
    }

    // Keep up to 1500 chunks per session (~850K tokens of searchable history on SSD!)
    if (doc.chunks.length > 1500) {
      doc.chunks = doc.chunks.slice(-1500);
    }

    if (added > 0) {
      this._saveSession(sessionId, doc);
    }
    const totalTokens = doc.chunks.reduce((s, c) => s + (c.estTokens || 0), 0);
    return { archived: added, totalChunks: doc.chunks.length, totalTokens };
  }

  /**
   * Retrieve the most relevant evicted context chunks from SSD in <2 ms using term overlap scoring.
   */
  recall(sessionId = 'default', query = '', { topK = 3, maxChars = 1500 } = {}) {
    if (!this.enabled || !query || typeof query !== 'string') return [];
    const doc = this._loadSession(sessionId);
    if (!doc.chunks || doc.chunks.length === 0) return [];

    const qTerms = tokenizeForIndex(query);
    if (qTerms.size === 0) return [];

    const scored = [];
    const totalChunks = doc.chunks.length;
    for (let i = 0; i < totalChunks; i++) {
      const c = doc.chunks[i];
      let score = 0;
      const termList = Array.isArray(c.terms) ? c.terms : [];
      for (const [term, tf] of termList) {
        if (qTerms.has(term)) {
          // Boost file paths & longer technical identifiers
          const lenBoost = term.length >= 7 || /[./\\_-]/.test(term) ? 1.8 : 1.0;
          score += (1 + Math.log1p(tf)) * lenBoost;
        }
      }
      if (score > 0) {
        // Gentle recency bias
        const recencyBoost = 1 + (i / Math.max(1, totalChunks)) * 0.25;
        scored.push({ chunk: c, score: Number((score * recencyBoost).toFixed(2)) });
      }
    }

    if (scored.length === 0) return [];
    scored.sort((a, b) => b.score - a.score);

    const picked = [];
    let usedChars = 0;
    for (const item of scored) {
      if (picked.length >= topK) break;
      const remaining = maxChars - usedChars;
      if (remaining < 120) break;
      const snippet = item.chunk.text.length > remaining
        ? `${item.chunk.text.slice(0, remaining - 3)}...`
        : item.chunk.text;
      picked.push({
        id: item.chunk.id,
        role: item.chunk.role,
        toolName: item.chunk.toolName,
        score: item.score,
        text: snippet,
      });
      usedChars += snippet.length;
    }

    if (picked.length > 0) {
      this.totalRecalls++;
    }
    return picked;
  }

  getSessionStats(sessionId = 'default') {
    const doc = this._loadSession(sessionId);
    const totalTokens = doc.chunks.reduce((s, c) => s + (c.estTokens || 0), 0);
    const totalChars = doc.chunks.reduce((s, c) => s + (c.chars || 0), 0);
    return {
      enabled: this.enabled,
      chunks: doc.chunks.length,
      tokens: totalTokens,
      chars: totalChars,
      totalRecalls: this.totalRecalls,
    };
  }

  getDiskStats() {
    let files = 0;
    let totalBytes = 0;
    let totalChunks = 0;
    let totalTokens = 0;
    try {
      if (fs.existsSync(this.baseDir)) {
        for (const name of fs.readdirSync(this.baseDir)) {
          if (!name.endsWith('.json')) continue;
          const full = path.join(this.baseDir, name);
          const st = fs.statSync(full);
          files++;
          totalBytes += st.size;
          try {
            const d = JSON.parse(fs.readFileSync(full, 'utf8'));
            if (Array.isArray(d?.chunks)) {
              totalChunks += d.chunks.length;
              totalTokens += d.chunks.reduce((s, c) => s + (c.estTokens || 0), 0);
            }
          } catch {}
        }
      }
    } catch {}
    return {
      enabled: this.enabled,
      dir: this.baseDir,
      sessions: files,
      totalChunks,
      totalTokens,
      usedMb: Number((totalBytes / (1024 * 1024)).toFixed(2)),
      budgetGb: Number((this.maxBudgetBytes / (1024 ** 3)).toFixed(2)),
      totalRecalls: this.totalRecalls,
    };
  }

  clearSession(sessionId = 'default') {
    const fp = this._sessionFile(sessionId);
    try {
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
      return true;
    } catch {
      return false;
    }
  }

  clearAll() {
    let removed = 0;
    try {
      if (fs.existsSync(this.baseDir)) {
        for (const name of fs.readdirSync(this.baseDir)) {
          if (!name.endsWith('.json')) continue;
          try {
            fs.unlinkSync(path.join(this.baseDir, name));
            removed++;
          } catch {}
        }
      }
    } catch {}
    return { ok: true, removed };
  }
}

/**
 * Unified 3-Tier Memory Resource Allocator (VRAM <-> RAM <-> SSD) + Context Expander.
 */
export class ResourceAllocator {
  constructor({
    storageDir = null,
    telemetry = null,
    hwOverride = null,
    gpusOverride = null,
    drivesOverride = null,
  } = {}) {
    this.storageDir = storageDir || path.join(os.homedir(), '.ollamacode');
    this.configPath = path.join(this.storageDir, 'resource-allocator.json');
    this.telemetry = telemetry || null;
    this._hwOverride = hwOverride || null;
    this._gpusOverride = gpusOverride || null;
    this._drivesOverride = drivesOverride || null;

    this.hw = detectHardwareProfile(this._hwOverride);
    this.drives = detectStorageDrives({
      cacheDir: path.join(this.storageDir, 'ssd-tier'),
      override: this._drivesOverride,
    });
    this.lastSsdBenchmark = null;
    this.config = this._loadConfig();
    this.ssdTier = new SsdContextTier({
      baseDir: path.join(this.config.ssdCacheDir, 'context-tier'),
      maxBudgetGb: this.config.ssdBudgetGb,
    });
    this.ssdTier.setConfig({ enabled: this.config.ssdContextOffload });
  }

  _defaultConfig() {
    const isLowRam = this.hw.ramTier === 'ultra_low_ram';
    const hasDiscreteGpu = this.hw.vramGb >= 4;
    return {
      // Disabled until user activates a preset or saves custom VRAM/RAM/SSD allocation,
      // ensuring 100% zero regression for existing setups while SSD context tier works seamlessly.
      enabled: false,
      presetId: 'balanced',
      vramBudgetPct: hasDiscreteGpu ? 85 : 80,
      vramReserveMb: hasDiscreteGpu ? 512 : 256,
      mainGpu: 0,
      gpuLayersMode: 'auto', // 'auto' | 'manual'
      manualGpuLayers: 32,
      multiGpuSpread: false,
      enableVulkan: false,
      ramBudgetPct: isLowRam ? 78 : 75,
      osRamReserveGb: this.hw.platform === 'win32' ? 2.0 : 1.2,
      ssdBudgetGb: 8,
      ssdCacheDir: path.join(this.storageDir, 'ssd-tier'),
      ssdModelsDir: '', // optional custom OLLAMA_MODELS path on fast NVMe
      useMmap: true,
      useMlock: false,
      lowVram: isLowRam,
      ssdContextOffload: true,
      kvCacheType: isLowRam ? 'q4_0' : 'q4_0', // q4_0 gives 3.6x more context with Flash Attention!
      targetNumCtx: isLowRam ? 4096 : hasDiscreteGpu ? 16384 : 8192,
      numBatch: isLowRam ? 256 : 512,
      numThread: this.hw.recommendedThreads,
      numParallel: 1,
      maxLoadedModels: 1,
      keepAlive: isLowRam ? '3m' : '15m',
    };
  }

  _sanitizeConfig(raw = {}) {
    const def = this._defaultConfig();
    const validKv = ['q4_0', 'q8_0', 'f16'];
    const validPresets = ALLOCATION_PRESETS.map((p) => p.id).concat(['custom']);
    return {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : def.enabled,
      presetId: validPresets.includes(raw.presetId) ? raw.presetId : def.presetId,
      vramBudgetPct: Math.max(0, Math.min(95, Number(raw.vramBudgetPct ?? def.vramBudgetPct))),
      vramReserveMb: Math.max(128, Math.min(4096, Number(raw.vramReserveMb ?? def.vramReserveMb))),
      mainGpu: Math.max(0, Math.min(8, Number(raw.mainGpu ?? def.mainGpu) || 0)),
      gpuLayersMode: raw.gpuLayersMode === 'manual' ? 'manual' : 'auto',
      manualGpuLayers: Math.max(0, Math.min(128, Number(raw.manualGpuLayers ?? def.manualGpuLayers) || 0)),
      multiGpuSpread: Boolean(raw.multiGpuSpread),
      enableVulkan: Boolean(raw.enableVulkan),
      ramBudgetPct: Math.max(25, Math.min(95, Number(raw.ramBudgetPct ?? def.ramBudgetPct))),
      osRamReserveGb: Math.max(0.8, Math.min(8.0, Number(raw.osRamReserveGb ?? def.osRamReserveGb))),
      ssdBudgetGb: Math.max(0.5, Math.min(256, Number(raw.ssdBudgetGb ?? def.ssdBudgetGb))),
      ssdCacheDir: String(raw.ssdCacheDir || def.ssdCacheDir).trim() || def.ssdCacheDir,
      ssdModelsDir: String(raw.ssdModelsDir || '').trim(),
      useMmap: raw.useMmap !== false,
      useMlock: Boolean(raw.useMlock),
      lowVram: typeof raw.lowVram === 'boolean' ? raw.lowVram : def.lowVram,
      ssdContextOffload: raw.ssdContextOffload !== false,
      kvCacheType: validKv.includes(raw.kvCacheType) ? raw.kvCacheType : def.kvCacheType,
      targetNumCtx: Math.max(1024, Math.min(131072, Math.round(Number(raw.targetNumCtx ?? def.targetNumCtx) / 512) * 512)),
      numBatch: Math.max(64, Math.min(2048, Number(raw.numBatch ?? def.numBatch))),
      numThread: Math.max(1, Math.min(64, Number(raw.numThread ?? def.numThread))),
      numParallel: Math.max(1, Math.min(4, Number(raw.numParallel ?? def.numParallel))),
      maxLoadedModels: Math.max(1, Math.min(4, Number(raw.maxLoadedModels ?? def.maxLoadedModels))),
      keepAlive: String(raw.keepAlive || def.keepAlive).trim().slice(0, 16) || '5m',
    };
  }

  _loadConfig() {
    const def = this._defaultConfig();
    try {
      if (!fs.existsSync(this.configPath)) return def;
      const raw = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
      return this._sanitizeConfig({ ...def, ...(raw || {}) });
    } catch {
      return def;
    }
  }

  _saveConfig() {
    try {
      safeWriteJsonAtomic(this.configPath, this.config);
    } catch {
      // ignore read-only fs
    }
  }

  _syncSsdTier() {
    this.ssdTier.setConfig({
      baseDir: this.config.ssdCacheDir,
      maxBudgetGb: this.config.ssdBudgetGb,
      enabled: this.config.ssdContextOffload,
    });
  }

  async getDetectedGpus() {
    if (Array.isArray(this._gpusOverride)) return this._gpusOverride;
    if (this.telemetry && typeof this.telemetry.sampleGpus === 'function') {
      try {
        return await this.telemetry.sampleGpus();
      } catch {
        // fallback below
      }
    }
    return [];
  }

  refreshHardwareSync() {
    this.hw = detectHardwareProfile(this._hwOverride);
    this.drives = detectStorageDrives({
      cacheDir: this.config?.ssdCacheDir || path.join(this.storageDir, 'ssd-tier'),
      override: this._drivesOverride,
    });
    return { hw: this.hw, drives: this.drives };
  }

  /**
   * Synchronous plan preview (used by LocalTurboEngine & fast REST previews).
   */
  computePlanSync({
    configPatch = null,
    gpus = null,
    modelName = '',
    modelSizeBytes = 0,
    modelMaxContext = 0,
  } = {}) {
    this.refreshHardwareSync();
    const effectiveConfig = configPatch
      ? this._sanitizeConfig({ ...this.config, ...configPatch })
      : this.config;
    const gpuList = Array.isArray(gpus) ? gpus : (Array.isArray(this._gpusOverride) ? this._gpusOverride : []);
    return computeAllocationPlan({
      hw: this.hw,
      gpus: gpuList,
      drives: this.drives,
      config: effectiveConfig,
      modelName: modelName || 'qwen2.5-coder:7b',
      modelSizeBytes,
      modelMaxContext,
      measuredSsdReadMbSec: this.lastSsdBenchmark?.readMbSec || 0,
    });
  }

  async computePlan({
    configPatch = null,
    modelName = '',
    modelSizeBytes = 0,
    modelMaxContext = 0,
  } = {}) {
    const gpus = await this.getDetectedGpus();
    return this.computePlanSync({ configPatch, gpus, modelName, modelSizeBytes, modelMaxContext });
  }

  updateConfig(patch = {}) {
    const next = this._sanitizeConfig({
      ...this.config,
      ...patch,
      enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : true,
      presetId: patch.presetId || 'custom',
    });
    this.config = next;
    this._syncSsdTier();
    this._saveConfig();
    return this.config;
  }

  async applyPreset(presetId, { modelName = '', modelSizeBytes = 0, modelMaxContext = 0 } = {}) {
    this.refreshHardwareSync();
    const gpus = await this.getDetectedGpus();
    const isLowRam = this.hw.ramTier === 'ultra_low_ram';
    const hasAmdIgpu = Boolean(this.hw.isAmdApu || this.hw.gpuVendor === 'amd_igpu');

    let patch = { enabled: true, presetId };
    if (presetId === 'max_speed') {
      patch = {
        ...patch,
        vramBudgetPct: 90,
        vramReserveMb: 384,
        gpuLayersMode: 'auto',
        enableVulkan: hasAmdIgpu,
        ramBudgetPct: 80,
        kvCacheType: 'q4_0',
        targetNumCtx: isLowRam ? 4096 : 8192,
        numBatch: isLowRam ? 256 : 512,
        numParallel: 1,
        maxLoadedModels: 1,
        useMmap: true,
        useMlock: !isLowRam && this.hw.totalRamGb >= 16,
        lowVram: isLowRam,
        ssdContextOffload: true,
      };
    } else if (presetId === 'max_context') {
      // First compute max safe context under q4_0 + generous RAM/VRAM allocation!
      const probe = this.computePlanSync({
        gpus,
        modelName,
        modelSizeBytes,
        modelMaxContext,
        configPatch: {
          vramBudgetPct: 85,
          ramBudgetPct: 85,
          kvCacheType: 'q4_0',
          numParallel: 1,
          enableVulkan: hasAmdIgpu,
          ssdBudgetGb: Math.max(12, this.config.ssdBudgetGb || 12),
          ssdContextOffload: true,
        },
      });
      const boostedCtx = Math.max(isLowRam ? 6144 : 16384, Math.min(32768, probe.context.maxSafeNumCtx));
      patch = {
        ...patch,
        vramBudgetPct: 85,
        vramReserveMb: 512,
        gpuLayersMode: 'auto',
        enableVulkan: hasAmdIgpu,
        ramBudgetPct: 85,
        ssdBudgetGb: Math.max(12, this.config.ssdBudgetGb || 12),
        kvCacheType: 'q4_0',
        targetNumCtx: boostedCtx,
        numBatch: isLowRam ? 256 : 512,
        numParallel: 1,
        maxLoadedModels: 1,
        useMmap: true,
        useMlock: false,
        lowVram: isLowRam,
        ssdContextOffload: true,
      };
    } else if (presetId === 'eco_background') {
      patch = {
        ...patch,
        vramBudgetPct: 60,
        vramReserveMb: 768,
        gpuLayersMode: 'auto',
        ramBudgetPct: 55,
        osRamReserveGb: this.hw.platform === 'win32' ? 3.0 : 2.0,
        kvCacheType: 'q4_0',
        targetNumCtx: isLowRam ? 2048 : 4096,
        numBatch: 256,
        numThread: Math.max(2, Math.floor((this.hw.recommendedThreads || 4) * 0.75)),
        numParallel: 1,
        maxLoadedModels: 1,
        keepAlive: '2m',
        useMmap: true,
        useMlock: false,
        lowVram: true,
        ssdContextOffload: true,
      };
    } else if (presetId === 'giant_model_overflow') {
      patch = {
        ...patch,
        vramBudgetPct: 88,
        vramReserveMb: 512,
        gpuLayersMode: 'auto',
        enableVulkan: hasAmdIgpu,
        ramBudgetPct: 88,
        osRamReserveGb: 1.5,
        ssdBudgetGb: Math.max(16, this.config.ssdBudgetGb || 16),
        kvCacheType: 'q4_0',
        targetNumCtx: isLowRam ? 4096 : 8192,
        numBatch: 128,
        numParallel: 1,
        maxLoadedModels: 1,
        useMmap: true,
        useMlock: false,
        lowVram: true,
        ssdContextOffload: true,
      };
    } else {
      // 'balanced'
      patch = {
        ...patch,
        presetId: 'balanced',
        vramBudgetPct: 85,
        vramReserveMb: 512,
        gpuLayersMode: 'auto',
        enableVulkan: hasAmdIgpu,
        ramBudgetPct: 75,
        kvCacheType: 'q4_0',
        targetNumCtx: isLowRam ? 4096 : 8192,
        numBatch: isLowRam ? 256 : 512,
        numThread: this.hw.recommendedThreads,
        numParallel: 1,
        maxLoadedModels: 1,
        useMmap: true,
        useMlock: false,
        lowVram: isLowRam,
        ssdContextOffload: true,
      };
    }

    this.config = this._sanitizeConfig({ ...this.config, ...patch });
    this._syncSsdTier();
    this._saveConfig();
    return this.getStatus({ modelName, modelSizeBytes, modelMaxContext });
  }

  runSsdBenchmark({ sizeMb = 16 } = {}) {
    const res = benchmarkSsdSpeed(this.config.ssdCacheDir, { sizeMb });
    this.lastSsdBenchmark = res;
    return res;
  }

  /**
   * Merge allocator-computed options into Ollama /api/chat options when allocator is enabled.
   */
  applyToOllamaOptions(baseOptions = {}, { modelName = '', modelSizeBytes = 0, modelMaxContext = 0 } = {}) {
    if (!this.config.enabled) return { ...(baseOptions || {}) };
    const plan = this.computePlanSync({ modelName, modelSizeBytes, modelMaxContext });
    return {
      ...(baseOptions || {}),
      ...plan.ollamaOptions,
    };
  }

  getRecommendedEnv({ modelName = '', modelSizeBytes = 0 } = {}) {
    const plan = this.computePlanSync({ modelName, modelSizeBytes });
    return plan.ollamaEnv;
  }

  async getStatus({ modelName = '', modelSizeBytes = 0, modelMaxContext = 0, sessionId = 'default' } = {}) {
    const gpus = await this.getDetectedGpus();
    const plan = this.computePlanSync({ gpus, modelName, modelSizeBytes, modelMaxContext });
    return {
      enabled: this.config.enabled,
      config: { ...this.config },
      hardware: this.hw,
      gpus,
      drives: this.drives,
      plan,
      presets: ALLOCATION_PRESETS,
      ssdBenchmark: this.lastSsdBenchmark,
      ssdContext: {
        disk: this.ssdTier.getDiskStats(),
        session: this.ssdTier.getSessionStats(sessionId),
      },
    };
  }
}
