import os from 'os';
import fs from 'fs';
import path from 'path';
import { execSync, spawn } from 'child_process';

export const TURBO_ACCELERATOR_MODES = {
  HYBRID_OFFLOAD: 'hybrid_offload',     // Local 10B main replies + Cloud context compression + Cloud helper offload
  CLOUD_COMPRESS: 'cloud_compress',     // Local 10B main replies + Aggressive cloud prompt/history compression
  DRAFT_REFINE: 'draft_refine',         // Fast cloud speculative draft (<1s) -> Local 10B verify & finalize
  AUTO_BURST: 'auto_burst',             // Local 10B normally, auto-burst monster prompts (>threshold) to cloud
  LOCAL_ONLY_TUNED: 'local_only_tuned', // 100% offline hardware/Ollama tuning (zero cloud calls)
};

export const RECOMMENDED_8GB_10B_MODELS = [
  {
    id: 'mistral-nemo:12b-instruct-2407-q2_K',
    name: 'Mistral Nemo 12B (Q2_K · 4.6 GB)',
    paramsB: 12,
    sizeGb: 4.6,
    expectedTokSec7430u: '7–12 ток/с',
    ramTier: '8gb',
    badge: '12B без SWAP на 8 GB',
    note: 'Полноценная 12B модель с сильным русским языком, влезает в 8 GB RAM с KV q4_0.',
  },
  {
    id: 'hf.co/bartowski/Mistral-Nemo-Instruct-2407-GGUF:IQ3_XXS',
    name: 'Mistral Nemo 12B (IQ3_XXS · 4.5 GB)',
    paramsB: 12,
    sizeGb: 4.5,
    expectedTokSec7430u: '7–11 ток/с',
    ramTier: '8gb',
    badge: 'IQ3 умнее Q2_K · 12B',
    note: 'Importance-Matrix 3-bit квант 12B модели: качество почти как у Q4 при размере 4.5 GB.',
  },
  {
    id: 'gemma2:9b-instruct-q3_K_S',
    name: 'Google Gemma 2 9B (Q3_K_S · 4.3 GB)',
    paramsB: 9,
    sizeGb: 4.3,
    expectedTokSec7430u: '8–14 ток/с',
    ramTier: '8gb',
    badge: '9B–10B · Быстрая',
    note: 'Отличное качество текста и рассуждений на 8 GB RAM без ухода в файл подкачки.',
  },
  {
    id: 'qwen3:8b',
    name: 'Qwen 3 8B (Q4_K_M · 5.0 GB)',
    paramsB: 8,
    sizeGb: 5.0,
    expectedTokSec7430u: '8–14 ток/с',
    ramTier: '8gb',
    badge: 'Код + Инструменты + Think',
    note: 'Сильнейший агентский 8B–9B класс. С OLLAMA_NUM_PARALLEL=1 и q4_0 KV летает на 8 GB.',
  },
  {
    id: 'qwen3:14b-q2_K',
    name: 'Qwen 3 14B (Q2_K · 5.1 GB)',
    paramsB: 14,
    sizeGb: 5.1,
    expectedTokSec7430u: '5–9 ток/с',
    ramTier: '8gb_tight',
    badge: '14B Экстрим-сжатие',
    note: 'Закройте лишние вкладки браузера + включите q4_0 KV — 14B модель реально работает на 8 GB!',
  },
  {
    id: 'qwen2.5-coder:7b-instruct-q3_K_M',
    name: 'Qwen 2.5 Coder 7B (Q3_K_M · 3.8 GB)',
    paramsB: 7,
    sizeGb: 3.8,
    expectedTokSec7430u: '12–19 ток/с',
    ramTier: '8gb',
    badge: 'Кодинг-ракета · 3.8 GB',
    note: 'Сверхбыстрый локальный кодер: почти не нагружает память, большой запас под IDE.',
  },
  {
    id: 'qwen3:4b',
    name: 'Qwen 3 4B (Q4_K_M · 2.6 GB)',
    paramsB: 4,
    sizeGb: 2.6,
    expectedTokSec7430u: '20–34 ток/с',
    ramTier: '8gb',
    badge: '25+ ток/с на R5 7430U',
    note: 'Мгновенная реакция на CPU Ryzen 5 7430U, идеальна в паре с облачным ускорителем.',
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
 * Estimate physical CPU cores vs logical SMT/HyperThreading threads.
 * On Zen 3 Ryzen 5 7430U (6C/12T), running 6 threads instead of 12 gives +25-40% tok/s
 * because LLM inference is memory-bandwidth bound and SMT thrashes L3 cache.
 */
export function detectPhysicalCores(cpusList = null, platform = process.platform) {
  const cpus = Array.isArray(cpusList) && cpusList.length > 0 ? cpusList : os.cpus();
  const logical = Math.max(1, cpus.length || 1);
  const cpuModel = String(cpus[0]?.model || '');

  // If caller passed a synthetic override list (e.g. unit tests), deduce cleanly without reading host /sys
  const isSynthetic = Array.isArray(cpusList);

  // On Linux hosts, read exact unique physical core count from sysfs when available
  if (!isSynthetic && platform === 'linux') {
    try {
      const cpuDir = '/sys/devices/system/cpu';
      const entries = fs.readdirSync(cpuDir).filter((d) => /^cpu\d+$/.test(d));
      const pairs = new Set();
      for (const d of entries) {
        const corePath = path.join(cpuDir, d, 'topology', 'core_id');
        const pkgPath = path.join(cpuDir, d, 'topology', 'physical_package_id');
        if (fs.existsSync(corePath)) {
          const cid = fs.readFileSync(corePath, 'utf8').trim();
          const pid = fs.existsSync(pkgPath) ? fs.readFileSync(pkgPath, 'utf8').trim() : '0';
          pairs.add(`${pid}:${cid}`);
        }
      }
      if (pairs.size > 0 && pairs.size <= logical) {
        return pairs.size;
      }
    } catch {
      // fall through to heuristic
    }
  }

  // Apple Silicon M1/M2/M3/M4 has no SMT (1 thread per core)
  if (/apple\s+m\d/i.test(cpuModel)) {
    return logical;
  }

  // AMD Ryzen / EPYC / Intel Core / Xeon x86 with even logical count >= 4 almost always uses 2-way SMT
  if (logical >= 4 && logical % 2 === 0 && /(ryzen|epyc|athlon|intel|core|xeon|amd)/i.test(cpuModel)) {
    return Math.max(2, Math.floor(logical / 2));
  }

  return logical >= 8 ? Math.floor(logical / 2) : logical;
}

/**
 * Inspect host hardware (CPU, physical cores, total/free RAM, AMD/NVIDIA GPU hints).
 * Supports `override` for deterministic testing (e.g. Ryzen 5 7430U + 8 GB RAM).
 */
export function detectHardwareProfile(override = null) {
  const platform = override?.platform || process.platform;
  const arch = override?.arch || process.arch;
  const cpus = override?.cpus || os.cpus();
  const cpuModel = String(override?.cpuModel || cpus?.[0]?.model || 'Unknown CPU').trim();
  const logicalCores = Math.max(1, Number(override?.logicalCores || cpus?.length || 1));
  const physicalCores = Math.max(
    1,
    Number(override?.physicalCores) ||
      detectPhysicalCores(
        override?.cpuModel ? Array.from({ length: logicalCores }, () => ({ model: cpuModel })) : override?.cpus || null,
        platform
      )
  );
  const totalRamBytes = Number(override?.totalRamBytes ?? os.totalmem());
  const freeRamBytes = Number(override?.freeRamBytes ?? os.freemem());
  const totalRamGb = Number((totalRamBytes / (1024 ** 3)).toFixed(2));
  const freeRamGb = Number((freeRamBytes / (1024 ** 3)).toFixed(2));

  const isAmdCpu = /\bamd\b|ryzen|epyc|radeon/i.test(cpuModel);
  const isAmdApu = /ryzen\s+\d\s+\d{4}[uUhHsSgG]/i.test(cpuModel) || /7430u|5500u|5600u|5625u|5700u|5825u|7530u|7730u|6800u|7840u|8840u/i.test(cpuModel);
  const isAppleSilicon = platform === 'darwin' && arch === 'arm64';

  let gpuName = override?.gpuName || '';
  let gpuVendor = override?.gpuVendor || '';
  let vramGb = Number(override?.vramGb || 0);

  if (!override) {
    // Fast non-blocking best-effort GPU detection
    try {
      const nv = execSync('nvidia-smi --query-gpu=name,memory.total --format=csv,noheader,nounits', {
        timeout: 900,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString('utf8')
        .trim();
      if (nv) {
        const [name, memMb] = nv.split(/\r?\n/)[0].split(',').map((s) => s.trim());
        gpuName = name || 'NVIDIA GPU';
        gpuVendor = 'nvidia';
        vramGb = Number(((Number(memMb) || 0) / 1024).toFixed(1));
      }
    } catch {
      // no nvidia-smi
    }

    if (!gpuName && isAmdApu) {
      gpuName = 'AMD Radeon Integrated (Vega / RDNA iGPU — общая RAM)';
      gpuVendor = 'amd_igpu';
      vramGb = 0; // unified memory
    } else if (!gpuName && isAppleSilicon) {
      gpuName = 'Apple Silicon Unified GPU';
      gpuVendor = 'apple';
      vramGb = Number((totalRamGb * 0.7).toFixed(1));
    }
  } else if (!gpuName && isAmdApu) {
    gpuName = 'AMD Radeon Integrated (Vega / RDNA iGPU — общая RAM)';
    gpuVendor = 'amd_igpu';
  }

  let ramTier = 'mid_ram';
  let ramTierLabel = 'Средняя RAM (12–16 GB)';
  if (vramGb >= 8 || totalRamGb >= 30) {
    ramTier = 'workstation';
    ramTierLabel = vramGb >= 8 ? `Дискретная GPU (${vramGb} GB VRAM)` : 'Высокая RAM (32+ GB)';
  } else if (totalRamGb <= 9.0) {
    ramTier = 'ultra_low_ram';
    ramTierLabel = 'Малый объём RAM (≤8 GB — нужен режим Anti-SWAP!)';
  } else if (totalRamGb <= 17.0) {
    ramTier = 'mid_ram';
    ramTierLabel = 'Средняя RAM (12–16 GB)';
  } else {
    ramTier = 'high_ram';
    ramTierLabel = 'Большая RAM (20–32 GB)';
  }

  // Optimal physical thread count for memory-bound local LLM inference:
  // On 6C/12T Ryzen 5 7430U: exactly 6 physical cores (never 12 SMT threads!).
  // On 4C/8T: 4. On 8C/16T: 8. Cap at 16 for server CPUs.
  const recommendedThreads = Math.max(2, Math.min(16, physicalCores));
  const recommendedKvCache = ramTier === 'ultra_low_ram' ? 'q4_0' : 'q8_0';
  const recommendedNumCtx = ramTier === 'ultra_low_ram' ? 2048 : ramTier === 'mid_ram' ? 4096 : 8192;
  const recommendedNumBatch = ramTier === 'ultra_low_ram' ? 256 : 512;
  const recommendedKeepAlive = ramTier === 'ultra_low_ram' ? '3m' : '15m';

  return {
    platform,
    arch,
    cpuModel,
    logicalCores,
    physicalCores,
    isAmdCpu,
    isAmdApu,
    isAppleSilicon,
    gpuName: gpuName || (isAmdCpu ? 'AMD iGPU / CPU' : 'CPU / встроенная графика'),
    gpuVendor: gpuVendor || (isAmdApu ? 'amd_igpu' : 'cpu'),
    vramGb,
    totalRamBytes,
    freeRamBytes,
    totalRamGb,
    freeRamGb,
    ramTier,
    ramTierLabel,
    recommendedThreads,
    recommendedKvCache,
    recommendedNumCtx,
    recommendedNumBatch,
    recommendedKeepAlive,
    supportsVulkanIgupHint: Boolean(isAmdApu || gpuVendor === 'amd_igpu'),
  };
}

/**
 * Parse parameter size in billions from a model name (e.g. "mistral-nemo:12b" -> 12).
 */
export function parseModelParamsB(modelName = '', modelSizeBytes = 0) {
  const m = String(modelName || '').match(/(?:^|[:\-_/])(\d+(?:\.\d+)?)\s*b(?:$|[:\-_/])/i);
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val > 0.3 && val < 1000) return val;
  }
  if (modelSizeBytes > 0) {
    // Rough inverse for Q4_K_M (~0.62 GB per 1B params)
    return Number((modelSizeBytes / (1024 ** 3) / 0.62).toFixed(1));
  }
  return 8;
}

/**
 * Estimate real RAM footprint and SSD swap risk for a local model.
 */
export function estimateRamFit({
  hw,
  modelName = '',
  modelSizeBytes = 0,
  numCtx = 2048,
  kvCacheType = 'q4_0',
  numParallel = 1,
  numBatch = 256,
}) {
  const profile = hw || detectHardwareProfile();
  const paramsB = parseModelParamsB(modelName, modelSizeBytes);

  // Estimate weights size if exact bytes not provided
  let weightsGb = modelSizeBytes > 0 ? modelSizeBytes / (1024 ** 3) : 0;
  if (weightsGb <= 0) {
    const lower = String(modelName || '').toLowerCase();
    const bytesPerParam =
      /iq2|q2_k/.test(lower) ? 0.36 :
      /iq3|q3_k/.test(lower) ? 0.46 :
      /q4_0|q4_k|qat/.test(lower) ? 0.60 :
      /q5_k/.test(lower) ? 0.72 :
      /q6_k/.test(lower) ? 0.84 :
      /q8_0/.test(lower) ? 1.05 : 0.60;
    weightsGb = paramsB * bytesPerParam;
  }

  // KV-cache RAM formula for modern GQA 7B-14B transformer:
  // ~0.13 GB per 1024 ctx at f16 for a ~10B GQA model, scaled linearly with params & kv precision & numParallel
  const kvScale = kvCacheType === 'q4_0' ? 0.28 : kvCacheType === 'q8_0' ? 0.54 : 1.0;
  const kvBasePer1kGb = Math.max(0.05, (paramsB / 10) * 0.13);
  const kvCacheGb = kvBasePer1kGb * (Math.max(512, numCtx) / 1024) * kvScale * Math.max(1, numParallel);

  // Default unoptimized Ollama KV cost (f16 + 4 parallel slots + 8192 ctx) for savings comparison!
  const unoptimizedKvGb = kvBasePer1kGb * (Math.max(4096, numCtx) / 1024) * 1.0 * 4;
  const savedRamGb = Math.max(0, Number((unoptimizedKvGb - kvCacheGb).toFixed(2)));

  const computeBufferGb = numBatch <= 256 ? 0.28 : 0.45;
  const osReserveGb = profile.platform === 'win32' ? 2.1 : profile.platform === 'darwin' ? 1.9 : 1.1;
  const modelFootprintGb = weightsGb + kvCacheGb + computeBufferGb;
  const totalNeededGb = modelFootprintGb + osReserveGb;
  const headroomGb = profile.totalRamGb - totalNeededGb;

  let status = 'flies';
  let statusLabel = 'Отлично влезает в RAM — без SWAP';
  let advice = 'Модель полностью помещается в оперативную память и будет работать на максимальной скорости шины RAM.';

  if (profile.vramGb >= modelFootprintGb + 0.5) {
    status = 'flies';
    statusLabel = `Полностью в VRAM GPU (${profile.vramGb} GB)`;
    advice = 'Модель целиком размещается в видеопамяти — максимальная скорость генерации.';
  } else if (headroomGb < -0.35) {
    status = 'swap_risk';
    statusLabel = '⚠️ Уйдёт в SWAP (файл подкачки SSD — будет 0.5–1.5 ток/с!)';
    advice =
      `Вес ${weightsGb.toFixed(1)} GB + KV/буферы (${(kvCacheGb + computeBufferGb).toFixed(2)} GB) + ОС (${osReserveGb} GB) = ${totalNeededGb.toFixed(1)} GB при ${profile.totalRamGb} GB RAM. ` +
      `Решение: используйте квант Q2_K / IQ3_XXS (~4.3–4.6 GB), включите OLLAMA_KV_CACHE_TYPE=q4_0 + OLLAMA_NUM_PARALLEL=1 + num_ctx=2048 и облачное сжатие контекста!`;
  } else if (headroomGb < 0.7) {
    status = 'tight';
    statusLabel = '🟡 Впритык по RAM (закройте лишние вкладки браузера)';
    advice = `Запас памяти ~${Math.max(0, headroomGb).toFixed(2)} GB. С q4_0 KV + num_parallel=1 + облачным сжатием контекста модель избежит SWAP.`;
  }

  // Realistic memory-bandwidth throughput estimate on dual-channel DDR4/LPDDR4X (~40 GB/s effective)
  const effectiveBwGbSec = profile.vramGb >= modelFootprintGb ? 240 : profile.isAppleSilicon ? 120 : 38;
  const estimatedTokSec =
    status === 'swap_risk'
      ? Number(Math.max(0.5, Math.min(2.8, effectiveBwGbSec / Math.max(1, weightsGb) * 0.18)).toFixed(1))
      : Number(Math.max(2.0, Math.min(180, (effectiveBwGbSec / Math.max(0.8, weightsGb)) * 0.85)).toFixed(1));

  return {
    modelName,
    paramsB,
    weightsGb: Number(weightsGb.toFixed(2)),
    kvCacheGb: Number(kvCacheGb.toFixed(2)),
    computeBufferGb: Number(computeBufferGb.toFixed(2)),
    osReserveGb: Number(osReserveGb.toFixed(2)),
    modelFootprintGb: Number(modelFootprintGb.toFixed(2)),
    totalNeededGb: Number(totalNeededGb.toFixed(2)),
    totalRamGb: profile.totalRamGb,
    freeRamGb: profile.freeRamGb,
    headroomGb: Number(headroomGb.toFixed(2)),
    savedRamGb,
    status,
    statusLabel,
    advice,
    estimatedTokSec,
  };
}

/**
 * Redact common API keys, tokens, passwords, and PEM blocks before sending context to cloud compressor.
 */
export function maskSensitiveText(text) {
  if (!text || typeof text !== 'string') return String(text || '');
  return text
    .replace(/-----BEGIN [A-Z0-9 ]+PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]+PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
    .replace(/\b(sk-[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{20,}|nvapi-[A-Za-z0-9_-]{16,}|xox[baprs]-[A-Za-z0-9-]{14,})\b/g, '[REDACTED_KEY]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{16,}/gi, '$1[REDACTED_TOKEN]')
    .replace(/((?:password|passwd|secret|api_key|apikey|access_token)\s*[:=]\s*["']?)([^\s"',;}{]{6,})/gi, '$1[REDACTED]');
}

/**
 * Fast approximate token estimator (works for both Cyrillic & Latin/code).
 */
export function estimateMessagesTokens(messages) {
  if (!Array.isArray(messages)) return 0;
  let chars = 0;
  for (const m of messages) {
    if (!m) continue;
    if (typeof m.content === 'string') chars += m.content.length;
    else if (m.content) chars += JSON.stringify(m.content).length;
    if (Array.isArray(m.tool_calls)) chars += JSON.stringify(m.tool_calls).length;
    chars += 24; // role/framing overhead
  }
  return Math.ceil(chars / 3.2);
}

/**
 * Generate OS-specific Ollama Turbo environment variables and launcher script text.
 */
export function buildOllamaTurboEnv({ hw, kvCacheType = null, enableVulkan = false, keepAlive = null, numParallel = 1, maxLoadedModels = 1 }) {
  const profile = hw || detectHardwareProfile();
  const kv = kvCacheType || profile.recommendedKvCache || 'q4_0';
  const ka = keepAlive || profile.recommendedKeepAlive || '3m';
  const env = {
    OLLAMA_FLASH_ATTENTION: '1',
    OLLAMA_KV_CACHE_TYPE: kv,
    OLLAMA_NUM_PARALLEL: String(Math.max(1, Number(numParallel) || 1)),
    OLLAMA_MAX_LOADED_MODELS: String(Math.max(1, Number(maxLoadedModels) || 1)),
    OLLAMA_KEEP_ALIVE: ka,
    OLLAMA_LOAD_TIMEOUT: '5m',
    OLLAMA_SCHED_SPREAD: '0',
  };
  if (enableVulkan) {
    env.OLLAMA_VULKAN = '1';
  }
  return env;
}

export function buildLauncherScripts(envMap) {
  const winLines = [
    '@echo off',
    'echo === OllamaCode Local AI Turbo Launcher (8GB RAM / 10B Optimizer) ===',
    ...Object.entries(envMap).map(([k, v]) => `set ${k}=${v}`),
    'taskkill /F /IM "ollama app.exe" /T >nul 2>&1',
    'taskkill /F /IM ollama_llama_server.exe /T >nul 2>&1',
    'taskkill /F /IM ollama.exe /T >nul 2>&1',
    'timeout /t 1 /nobreak >nul',
    'echo Starting Ollama with Flash Attention + Quantized KV-Cache + Anti-SWAP + AboveNormal CPU Priority...',
    'start /ABOVENORMAL /B "" ollama serve',
    'echo Done! Ollama is running in Turbo mode.',
  ];
  const shLines = [
    '#!/usr/bin/env bash',
    'set -e',
    'echo "=== OllamaCode Local AI Turbo Launcher ==="',
    ...Object.entries(envMap).map(([k, v]) => `export ${k}="${v}"`),
    'pkill -f "ollama serve" 2>/dev/null || true',
    'sleep 1',
    'nohup ollama serve >/tmp/ollama-turbo.log 2>&1 &',
    'echo "Ollama started in Turbo mode (log: /tmp/ollama-turbo.log)"',
  ];
  return {
    windowsBat: winLines.join('\r\n') + '\r\n',
    unixSh: shLines.join('\n') + '\n',
  };
}

/**
 * Curated guides for external/distributed GPU acceleration of user's own local model.
 */
export function getDistributedAccelerationGuides() {
  return [
    {
      id: 'kaggle_colab_t4',
      title: '🚀 Бесплатный облачный GPU (Kaggle 2×T4 / Colab) для ВАШЕЙ 10B модели (60–110 ток/с!)',
      speedup: '×10–×30 быстрее ноутбука',
      summary: 'Запустите exactamente вашу локальную модель (включая abliterated GGUF) на бесплатном T4 GPU и подключите к OllamaCode через «Свой URL» — 0 очередей, 0 лимитов токенов.',
      steps: [
        '1. Откройте Kaggle Notebook (30 ч/нед бесплатно, выберите Accelerator: GPU T4 x2) или Google Colab (T4).',
        '2. В ячейке выполните: !curl -fsSL https://ollama.com/install.sh | sh',
        '3. Запустите Ollama + туннель Cloudflare: !OLLAMA_HOST=0.0.0.0:11434 OLLAMA_FLASH_ATTENTION=1 ollama serve & sleep 3 && ollama pull mistral-nemo:12b &',
        '4. Установите cloudflared и откройте URL: !wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -O cf && chmod +x cf && ./cf tunnel --url http://127.0.0.1:11434',
        '5. Скопируйте выданный адрес https://xxxx.trycloudflare.com/v1 и добавьте в OllamaCode → Серверы → «Свой OpenAI-сервер»!',
      ],
    },
    {
      id: 'llama_rpc_lan',
      title: '🌐 Объединение 2 ПК по локальной сети (llama.cpp RPC)',
      speedup: '×1.8–×3.5 (суммирует RAM/GPU двух машин)',
      summary: 'Если дома/на работе есть второй ПК или ноутбук, ggml-rpc-server разделит слои вашей 10B–30B модели между обеими машинами по Wi-Fi/LAN.',
      steps: [
        '1. На втором ПК запустите: ggml-rpc-server -H 0.0.0.0 -p 50052 -c',
        '2. На главном ПК (Ryzen 5 7430U) запустите: llama-server -m your-10b.gguf --rpc 192.168.1.50:50052 -t 6 -fa on -ctk q4_0 -ctv q4_0 --port 8080',
        '3. В OllamaCode добавьте http://127.0.0.1:8080/v1 как «Свой OpenAI-сервер»!',
      ],
    },
    {
      id: 'llama_mtp_spec',
      title: '⚡ Speculative Decoding / MTP в llama.cpp (×1.5–×2.2 локально)',
      speedup: '×1.5–×2.2 без потери качества',
      summary: 'Маленькая модель-черновик (или встроенная MTP-голова Qwen3.5/3.6) угадывает 3–5 токенов за шаг, а 10B модель проверяет их за один проход.',
      steps: [
        '1. Для моделей с MTP: llama-server -m Qwen3.6-27B-IQ2_XS.gguf --spec-type draft-mtp --spec-draft-n-max 3 -t 6 -fa on -ctk q4_0 -ctv q4_0',
        '2. Или с парой моделей (главная + черновик 0.6B/1.5B): llama-server -m qwen3-8b-q3_k_s.gguf -md qwen3-0.6b-q4_k_m.gguf --spec-draft-n-max 4 -t 6 -fa on',
      ],
    },
  ];
}

export class LocalTurboEngine {
  constructor({ configPath = null, hwOverride = null, resourceAllocator = null } = {}) {
    this.configPath = configPath || path.join(os.homedir(), '.ollamacode', 'local-turbo.json');
    this._hwOverride = hwOverride || null;
    this.resourceAllocator = resourceAllocator || null;
    this.hw = detectHardwareProfile(this._hwOverride);
    this.config = this._loadConfig();
    this.stats = {
      acceleratedTurns: 0,
      compressionsCount: 0,
      tokensSavedTotal: 0,
      lastCompressionMs: 0,
      draftsAssistedCount: 0,
      autoBurstsCount: 0,
      helpersOffloadedCount: 0,
      unloadsPerformed: 0,
      lastBenchmark: null,
      lastEnvAppliedAt: null,
    };
    this._lastLoadedModelName = null;
  }

  setResourceAllocator(alloc) {
    this.resourceAllocator = alloc || null;
  }

  refreshHardware() {
    this.hw = detectHardwareProfile(this._hwOverride);
    return this.hw;
  }

  _defaultConfig() {
    const isLowRam = this.hw.ramTier === 'ultra_low_ram';
    return {
      // Auto-enabled on <=8GB laptops in safe hybrid mode so users immediately benefit!
      enabled: isLowRam,
      acceleratorMode: TURBO_ACCELERATOR_MODES.HYBRID_OFFLOAD,
      usePhysicalCoresOnly: true,
      numThread: this.hw.recommendedThreads, // 6 on Ryzen 5 7430U (6C/12T)!
      maxLocalCtx: isLowRam ? 2048 : this.hw.recommendedNumCtx,
      numBatch: this.hw.recommendedNumBatch, // 256 on 8 GB RAM!
      kvCacheType: this.hw.recommendedKvCache, // q4_0 on 8 GB RAM!
      numParallel: 1,
      maxLoadedModels: 1,
      keepAlive: this.hw.recommendedKeepAlive, // 3m on 8 GB RAM!
      enableVulkan: false, // user toggle for AMD Radeon Vega 7 iGPU Vulkan offload
      unloadBeforeLoad: isLowRam, // prevents 2 models colliding in 8 GB RAM
      trimSystemPromptOnLowRam: isLowRam,
      compressThresholdTokens: isLowRam ? 1400 : 3200,
      burstThresholdTokens: isLowRam ? 4500 : 12000,
      offloadHelpers: true, // offload chat titles & history compaction to fast cloud server
      privacyMasking: true, // redact API keys / passwords before any cloud offload
      cloudAssistTimeoutMs: 9000,
    };
  }

  _sanitizeConfig(raw) {
    const def = this._defaultConfig();
    const validModes = Object.values(TURBO_ACCELERATOR_MODES);
    const validKv = ['q4_0', 'q8_0', 'f16'];
    return {
      enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : def.enabled,
      acceleratorMode: validModes.includes(raw?.acceleratorMode) ? raw.acceleratorMode : def.acceleratorMode,
      usePhysicalCoresOnly: raw?.usePhysicalCoresOnly !== false,
      numThread: Math.max(1, Math.min(64, Number(raw?.numThread) || def.numThread)),
      maxLocalCtx: Math.max(1024, Math.min(65536, Number(raw?.maxLocalCtx) || def.maxLocalCtx)),
      numBatch: Math.max(64, Math.min(2048, Number(raw?.numBatch) || def.numBatch)),
      kvCacheType: validKv.includes(raw?.kvCacheType) ? raw.kvCacheType : def.kvCacheType,
      numParallel: Math.max(1, Math.min(4, Number(raw?.numParallel) || 1)),
      maxLoadedModels: Math.max(1, Math.min(4, Number(raw?.maxLoadedModels) || 1)),
      keepAlive: String(raw?.keepAlive || def.keepAlive).trim().slice(0, 16) || '3m',
      enableVulkan: Boolean(raw?.enableVulkan),
      unloadBeforeLoad: raw?.unloadBeforeLoad !== false,
      trimSystemPromptOnLowRam: raw?.trimSystemPromptOnLowRam !== false,
      compressThresholdTokens: Math.max(400, Math.min(32000, Number(raw?.compressThresholdTokens) || def.compressThresholdTokens)),
      burstThresholdTokens: Math.max(1200, Math.min(64000, Number(raw?.burstThresholdTokens) || def.burstThresholdTokens)),
      offloadHelpers: raw?.offloadHelpers !== false,
      privacyMasking: raw?.privacyMasking !== false,
      cloudAssistTimeoutMs: Math.max(2000, Math.min(30000, Number(raw?.cloudAssistTimeoutMs) || 9000)),
    };
  }

  _loadConfig() {
    const def = this._defaultConfig();
    try {
      if (!fs.existsSync(this.configPath)) return def;
      const raw = fs.readFileSync(this.configPath, 'utf8');
      if (!raw.trim()) return def;
      return this._sanitizeConfig({ ...def, ...(JSON.parse(raw) || {}) });
    } catch {
      return def;
    }
  }

  _saveConfig() {
    try {
      safeWriteJsonAtomic(this.configPath, this.config);
    } catch {
      // ignore read-only fs errors
    }
  }

  isEnabled() {
    return Boolean(this.config.enabled);
  }

  updateConfig(patch = {}) {
    this.config = this._sanitizeConfig({ ...this.config, ...(patch || {}) });
    this._saveConfig();
    return this.getStatus();
  }

  /**
   * 1-click tuned presets including the dedicated 8 GB RAM + 10B Extreme Booster.
   */
  applyPreset(presetId) {
    const hw = this.refreshHardware();
    if (presetId === '8gb_10b_extreme') {
      this.config = this._sanitizeConfig({
        ...this.config,
        enabled: true,
        acceleratorMode: TURBO_ACCELERATOR_MODES.HYBRID_OFFLOAD,
        usePhysicalCoresOnly: true,
        numThread: hw.recommendedThreads, // 6 on Ryzen 5 7430U
        maxLocalCtx: 2048,
        numBatch: 256,
        kvCacheType: 'q4_0',
        numParallel: 1,
        maxLoadedModels: 1,
        keepAlive: '3m',
        unloadBeforeLoad: true,
        trimSystemPromptOnLowRam: true,
        compressThresholdTokens: 1200,
        burstThresholdTokens: 4200,
        offloadHelpers: true,
        privacyMasking: true,
      });
    } else if (presetId === 'draft_refine_10b') {
      this.config = this._sanitizeConfig({
        ...this.config,
        enabled: true,
        acceleratorMode: TURBO_ACCELERATOR_MODES.DRAFT_REFINE,
        usePhysicalCoresOnly: true,
        numThread: hw.recommendedThreads,
        maxLocalCtx: 2048,
        numBatch: 256,
        kvCacheType: 'q4_0',
        numParallel: 1,
        maxLoadedModels: 1,
        keepAlive: '3m',
        unloadBeforeLoad: true,
        compressThresholdTokens: 1400,
        offloadHelpers: true,
        privacyMasking: true,
      });
    } else if (presetId === 'auto_burst_10b') {
      this.config = this._sanitizeConfig({
        ...this.config,
        enabled: true,
        acceleratorMode: TURBO_ACCELERATOR_MODES.AUTO_BURST,
        usePhysicalCoresOnly: true,
        numThread: hw.recommendedThreads,
        maxLocalCtx: 2048,
        numBatch: 256,
        kvCacheType: 'q4_0',
        numParallel: 1,
        maxLoadedModels: 1,
        keepAlive: '3m',
        unloadBeforeLoad: true,
        compressThresholdTokens: 1400,
        burstThresholdTokens: 3200,
        offloadHelpers: true,
        privacyMasking: true,
      });
    } else if (presetId === 'privacy_local') {
      this.config = this._sanitizeConfig({
        ...this.config,
        enabled: true,
        acceleratorMode: TURBO_ACCELERATOR_MODES.LOCAL_ONLY_TUNED,
        usePhysicalCoresOnly: true,
        numThread: hw.recommendedThreads,
        maxLocalCtx: hw.ramTier === 'ultra_low_ram' ? 2048 : 4096,
        numBatch: hw.ramTier === 'ultra_low_ram' ? 256 : 512,
        kvCacheType: hw.ramTier === 'ultra_low_ram' ? 'q4_0' : 'q8_0',
        numParallel: 1,
        maxLoadedModels: 1,
        keepAlive: '3m',
        unloadBeforeLoad: true,
        offloadHelpers: false,
      });
    } else if (presetId === 'off') {
      this.config = this._sanitizeConfig({ ...this.config, enabled: false });
    }
    this._saveConfig();
    return this.getStatus();
  }

  /**
   * Compute optimal Ollama runtime options merged into every local /api/chat request.
   */
  getOptimalOllamaOptions(baseOptions = {}, { modelName = '', modelSizeBytes = 0, modelMaxContext = 0 } = {}) {
    // If user explicitly enabled the 3-tier VRAM/RAM/SSD Resource Allocator, honour its exact GPU layers,
    // expanded context window, mmap/mlock, and batch/thread split!
    if (this.resourceAllocator && this.resourceAllocator.config?.enabled) {
      return this.resourceAllocator.applyToOllamaOptions(baseOptions, {
        modelName,
        modelSizeBytes,
        modelMaxContext,
      });
    }
    if (!this.config.enabled) return { ...(baseOptions || {}) };
    const out = { ...(baseOptions || {}) };
    const requestedCtx = Number(out.num_ctx) || 8192;
    const paramsB = parseModelParamsB(modelName, modelSizeBytes);

    // Cap context aggressively when running >=8B models on <=8GB RAM so KV cache never triggers SSD swap
    let capCtx = this.config.maxLocalCtx;
    if (this.hw.ramTier === 'ultra_low_ram' && paramsB >= 9) {
      capCtx = Math.min(capCtx, 2560);
    }
    out.num_ctx = Math.max(1024, Math.min(requestedCtx, capCtx));
    out.num_thread = this.config.usePhysicalCoresOnly
      ? this.hw.recommendedThreads
      : this.config.numThread;
    // Adaptive num_batch: 256 fits Ryzen L3 cache for 7B-10B on <=8GB RAM, 512 boosts prompt-eval on tiny <=4B models
    out.num_batch =
      paramsB > 0 && paramsB <= 4 && this.hw.freeRamGb >= 3.2
        ? Math.max(this.config.numBatch, 512)
        : this.config.numBatch;
    out.use_mmap = true;
    out.use_mlock = false; // CRITICAL on 8 GB RAM: mlock=true can freeze Windows/Linux!
    if (this.hw.ramTier === 'ultra_low_ram') {
      out.low_vram = true;
    }
    return out;
  }

  getRecommendedEnv() {
    if (this.resourceAllocator && this.resourceAllocator.config?.enabled) {
      return this.resourceAllocator.getRecommendedEnv();
    }
    return buildOllamaTurboEnv({
      hw: this.hw,
      kvCacheType: this.config.kvCacheType,
      enableVulkan: this.config.enableVulkan,
      keepAlive: this.config.keepAlive,
      numParallel: this.config.numParallel,
      maxLoadedModels: this.config.maxLoadedModels,
    });
  }

  /**
   * Apply Ollama turbo env vars to current process, persist launcher scripts in ~/.ollamacode/,
   * and optionally persist Windows user env via setx (when persistToOs=true on win32).
   */
  applyOllamaEnvVars({ persistToOs = false, scriptDir = null } = {}) {
    const envMap = this.getRecommendedEnv();
    for (const [k, v] of Object.entries(envMap)) {
      process.env[k] = String(v);
    }

    const outDir = scriptDir || path.dirname(this.configPath);
    fs.mkdirSync(outDir, { recursive: true });
    const scripts = buildLauncherScripts(envMap);
    const batPath = path.join(outDir, 'start-ollama-turbo.bat');
    const shPath = path.join(outDir, 'start-ollama-turbo.sh');
    fs.writeFileSync(batPath, scripts.windowsBat, 'utf8');
    fs.writeFileSync(shPath, scripts.unixSh, 'utf8');
    try {
      fs.chmodSync(shPath, 0o755);
    } catch {
      // ignore chmod on Windows
    }

    const persisted = [];
    const warnings = [];
    if (persistToOs && process.platform === 'win32') {
      for (const [k, v] of Object.entries(envMap)) {
        try {
          execSync(`setx ${k} "${v}"`, { timeout: 3000, stdio: 'ignore' });
          persisted.push(`${k}=${v}`);
        } catch (err) {
          warnings.push(`setx ${k}: ${err.message}`);
        }
      }
    } else if (persistToOs && process.platform !== 'win32') {
      const envFile = path.join(outDir, 'ollama-turbo.env');
      const lines = Object.entries(envMap).map(([k, v]) => `export ${k}="${v}"`);
      fs.writeFileSync(envFile, lines.join('\n') + '\n', 'utf8');
      persisted.push(envFile);
    }

    this.stats.lastEnvAppliedAt = new Date().toISOString();
    return {
      ok: true,
      env: envMap,
      batPath,
      shPath,
      persisted,
      warnings,
      restartHint:
        process.platform === 'win32'
          ? `Перезапустите Ollama (или запустите ${batPath}), чтобы вступили в силу Flash Attention, KV-кэш ${envMap.OLLAMA_KV_CACHE_TYPE} и NUM_PARALLEL=1.`
          : `Перезапустите Ollama через ${shPath}, чтобы активировать Flash Attention и KV-кэш ${envMap.OLLAMA_KV_CACHE_TYPE}.`,
    };
  }

  /**
   * Immediately restart the local `ollama serve` daemon with Turbo env vars
   * (Flash Attention + q4_0 KV cache + NUM_PARALLEL=1 + optional Vulkan iGPU).
   */
  async restartOllamaWithTurboEnv(localClient = null) {
    const envMap = this.getRecommendedEnv();
    const spawnEnv = { ...process.env, ...envMap };
    try {
      if (process.platform === 'win32') {
        try { execSync('taskkill /F /IM ollama.exe /T', { timeout: 3000, stdio: 'ignore' }); } catch {}
        try { execSync('taskkill /F /IM "ollama app.exe" /T', { timeout: 3000, stdio: 'ignore' }); } catch {}
        try { execSync('taskkill /F /IM ollama_llama_server.exe /T', { timeout: 3000, stdio: 'ignore' }); } catch {}
      } else {
        try { execSync('pkill -f "ollama serve"', { timeout: 3000, stdio: 'ignore' }); } catch {}
      }
      await new Promise((r) => setTimeout(r, 700));

      const child = spawn('ollama', ['serve'], {
        detached: true,
        stdio: 'ignore',
        env: spawnEnv,
        windowsHide: true,
      });
      child.on('error', () => {});
      if (typeof child.unref === 'function') child.unref();

      // On Windows laptops (e.g. Ryzen 5 7430U), boost Ollama priority to AboveNormal so Windows
      // doesn't throttle Zen 3 boost clocks when Ollama runs behind the browser window.
      if (process.platform === 'win32') {
        try {
          const psBoost = spawn(
            'powershell',
            [
              '-NoProfile',
              '-Command',
              'Start-Sleep -Milliseconds 1200; Get-Process ollama,ollama_llama_server -ErrorAction SilentlyContinue | ForEach-Object { try { $_.PriorityClass = "AboveNormal" } catch {} }',
            ],
            { detached: true, stdio: 'ignore', windowsHide: true }
          );
          psBoost.on('error', () => {});
          if (typeof psBoost.unref === 'function') psBoost.unref();
        } catch {}
      }

      let online = false;
      if (localClient && typeof localClient.ping === 'function') {
        for (let i = 0; i < 12; i++) {
          await new Promise((r) => setTimeout(r, 450));
          if (await localClient.ping(900)) {
            online = true;
            break;
          }
        }
      }
      return { ok: true, restarted: true, online, env: envMap };
    } catch (err) {
      return { ok: false, restarted: false, online: false, error: err.message, env: envMap };
    }
  }

  /**
   * Unload any other currently loaded Ollama model before loading a heavy 10B model on <=12GB RAM.
   */
  async ensureRamHeadroom(localClient, targetModelName) {
    if (!localClient || !this.config.unloadBeforeLoad) return 0;
    if (this._lastLoadedModelName === targetModelName) return 0;
    let unloaded = 0;
    try {
      if (typeof localClient.listRunningModels === 'function' && typeof localClient.unloadModel === 'function') {
        const running = await localClient.listRunningModels();
        for (const r of running || []) {
          const rName = r.name || r.model;
          if (rName && rName !== targetModelName) {
            await localClient.unloadModel(rName).catch(() => {});
            unloaded++;
            this.stats.unloadsPerformed++;
          }
        }
      }
    } catch {
      // best effort
    }
    this._lastLoadedModelName = targetModelName;
    return unloaded;
  }

  /**
   * Explicitly unload ALL currently loaded local Ollama models to free RAM immediately.
   */
  async unloadAllLocalModels(localClient) {
    if (!localClient || typeof localClient.listRunningModels !== 'function') {
      return { unloaded: [], count: 0 };
    }
    const unloaded = [];
    try {
      const running = await localClient.listRunningModels();
      for (const r of running || []) {
        const rName = r.name || r.model;
        if (rName) {
          await localClient.unloadModel(rName).catch(() => {});
          unloaded.push(rName);
          this.stats.unloadsPerformed++;
        }
      }
    } catch {
      // ignore
    }
    this._lastLoadedModelName = null;
    this.refreshHardware();
    return { unloaded, count: unloaded.length, freeRamGb: this.hw.freeRamGb };
  }

  /**
   * Check whether we have at least one ready cloud server for hybrid local acceleration.
   */
  _hasCloudHelper(cloudMesh) {
    if (!cloudMesh) return false;
    if (this.config.acceleratorMode === TURBO_ACCELERATOR_MODES.LOCAL_ONLY_TUNED) return false;
    try {
      const st = cloudMesh.getStatus();
      return Boolean(st && st.readyCount > 0);
    } catch {
      return false;
    }
  }

  /**
   * Run a lightweight helper completion on the fastest verified cloud server
   * (used for context compression, speculative draft, chat titles, and digests).
   */
  async runCloudHelper({ cloudMesh, messages, maxTokens = 420, temperature = 0.2, signal = null, timeoutMs = null }) {
    if (!this._hasCloudHelper(cloudMesh)) return null;
    const ms = Number(timeoutMs) || this.config.cloudAssistTimeoutMs || 9000;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), ms);
    if (typeof timer.unref === 'function') timer.unref();
    const onExtAbort = () => ac.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        return null;
      }
      signal.addEventListener('abort', onExtAbort, { once: true });
    }

    try {
      const safeMessages = this.config.privacyMasking
        ? messages.map((m) => ({
            ...m,
            content: typeof m.content === 'string' ? maskSensitiveText(m.content) : m.content,
          }))
        : messages;

      const res = await cloudMesh.chatStream({
        model: 'auto',
        messages: safeMessages,
        tools: undefined,
        options: { temperature, max_tokens: maxTokens, num_predict: maxTokens },
        signal: ac.signal,
        forceMode: 'cloud_only',
        localClient: null,
        localConnected: false,
      });
      this.stats.helpersOffloadedCount++;
      return {
        content: String(res?.content || '').trim(),
        nodeName: res?.metrics?.nodeName || 'Облачный ускоритель',
        nodeModel: res?.metrics?.nodeModel || '',
        elapsedMs: res?.metrics?.totalMs || 0,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onExtAbort);
    }
  }

  /**
   * Compress long conversation history / bulky tool outputs via fastest verified cloud server (<1s)
   * so the local 10B model receives a razor-compact prompt (×5–×15 faster prompt eval on Ryzen 5 7430U!).
   */
  async compressContextViaCloud(messages, { cloudMesh, signal = null } = {}) {
    if (!Array.isArray(messages) || messages.length < 4) return null;
    if (!this._hasCloudHelper(cloudMesh)) return null;

    const beforeTokens = estimateMessagesTokens(messages);
    if (beforeTokens < this.config.compressThresholdTokens) return null;

    // Preserve system prompt + last 2 turns verbatim; compress middle history + bulky tool blocks
    const sysMsg = messages[0]?.role === 'system' ? messages[0] : null;
    const body = sysMsg ? messages.slice(1) : messages.slice();
    if (body.length <= 2) return null;

    const older = body.slice(0, -2);
    const recent = body.slice(-2);

    const serializedOlder = older
      .map((m) => {
        const role = m.role || 'user';
        const txt = typeof m.content === 'string' ? m.content : JSON.stringify(m.content || '');
        const clipped = txt.length > 3200 ? `${txt.slice(0, 2200)}\n...[обрезано ${txt.length - 2600} симв.]...\n${txt.slice(-400)}` : txt;
        return `[${role.toUpperCase()}]: ${clipped}`;
      })
      .join('\n\n')
      .slice(0, 22000);

    const t0 = Date.now();
    const helperRes = await this.runCloudHelper({
      cloudMesh,
      signal,
      maxTokens: 480,
      temperature: 0.1,
      messages: [
        {
          role: 'system',
          content:
            'Ты сверхточный компрессор контекста для локальной LLM. Сожми историю диалога и выводы инструментов в максимально плотную техническую сводку на русском (до 350 слов): сохрани все пути к файлам, имена функций, решения, ошибки, факты и требования пользователя. Без воды и вступлений.',
        },
        {
          role: 'user',
          content: `Сожми этот предыдущий контекст:\n\n${serializedOlder}`,
        },
      ],
    });

    if (!helperRes || !helperRes.content || helperRes.content.length < 20) return null;

    const compactMessages = [];
    if (sysMsg) {
      // On 8 GB RAM, trim overly verbose system prompts if needed while keeping core rules
      const sysText =
        this.config.trimSystemPromptOnLowRam && this.hw.ramTier === 'ultra_low_ram' && typeof sysMsg.content === 'string' && sysMsg.content.length > 3600
          ? sysMsg.content.slice(0, 3400) + '\n[Краткий режим для 8GB RAM]'
          : sysMsg.content;
      compactMessages.push({ ...sysMsg, content: sysText });
    }
    compactMessages.push({
      role: 'system',
      content: `[Сжатый контекст предыдущего диалога — ускорение локальной модели]\n${helperRes.content}`,
    });
    for (const r of recent) compactMessages.push(r);

    const afterTokens = estimateMessagesTokens(compactMessages);
    if (afterTokens >= beforeTokens * 0.85) return null; // skip if compression didn't meaningfully shrink

    const elapsedMs = Date.now() - t0;
    const saved = Math.max(0, beforeTokens - afterTokens);
    this.stats.compressionsCount++;
    this.stats.tokensSavedTotal += saved;
    this.stats.lastCompressionMs = elapsedMs;

    return {
      messages: compactMessages,
      beforeTokens,
      afterTokens,
      savedTokens: saved,
      elapsedMs,
      nodeName: helperRes.nodeName,
    };
  }

  /**
   * Generate a compact fast cloud draft (<1.2s) for the local 10B model to refine/verify.
   */
  async generateCloudDraft(messages, { cloudMesh, signal = null } = {}) {
    if (!this._hasCloudHelper(cloudMesh)) return null;
    const recentSlice = Array.isArray(messages) ? messages.slice(-6) : [];
    const lastUser = [...recentSlice].reverse().find((m) => m.role === 'user');
    if (!lastUser || !lastUser.content) return null;
    const userTxt = String(lastUser.content).trim();
    // Never waste cloud roundtrip time on trivial greetings like "привет."
    if (
      userTxt.length < 16 &&
      /^(привет|приветик|здравствуй|хай|ку|hi|hello|hey|ок|да|нет|тест|спасибо|пока)[!?.…\s]*$/i.test(userTxt)
    ) {
      return null;
    }

    const t0 = Date.now();
    const helperRes = await this.runCloudHelper({
      cloudMesh,
      signal,
      timeoutMs: Math.min(3500, this.config.cloudAssistTimeoutMs || 3500),
      maxTokens: 420,
      temperature: 0.25,
      messages: [
        {
          role: 'system',
          content:
            'Быстро сформируй точный, структурированный черновик/план ответа (факты, шаги или каркас кода), который затем проверит и оформит локальная модель. Кратко и по делу.',
        },
        ...recentSlice.filter((m) => m.role !== 'system'),
      ],
    });
    if (!helperRes || !helperRes.content || helperRes.content.length < 25) return null;

    this.stats.draftsAssistedCount++;
    return {
      draft: helperRes.content,
      nodeName: helperRes.nodeName,
      elapsedMs: Date.now() - t0,
    };
  }

  /**
   * Offline local tool-output & old-turn trimmer for ultra_low_ram (<=8 GB RAM):
   * Shrinks oversized middle tool outputs without deleting anything on disk so
   * multi-step coding stays inside num_ctx=2048 even 100% offline.
   */
  compactMessagesForLowRam(messages, maxMiddleChars = 1600) {
    if (!Array.isArray(messages) || messages.length <= 3) return { messages, savedTokens: 0 };
    let savedChars = 0;
    const lastIdx = messages.length - 1;
    const compacted = messages.map((m, idx) => {
      if (idx === 0 || idx >= lastIdx - 1) return m;
      if (typeof m?.content !== 'string' || m.content.length <= maxMiddleChars) return m;
      const isToolish =
        m.role === 'tool' ||
        (m.role === 'user' && (m.content.includes('[Результат ') || m.content.includes('```')));
      if (!isToolish && m.content.length <= maxMiddleChars * 1.5) return m;
      const head = Math.floor(maxMiddleChars * 0.65);
      const tail = Math.floor(maxMiddleChars * 0.25);
      const trimmed =
        m.content.slice(0, head) +
        `\n...[сжато ${m.content.length - head - tail} симв. для ускорения 8GB RAM]...\n` +
        m.content.slice(-tail);
      savedChars += Math.max(0, m.content.length - trimmed.length);
      return { ...m, content: trimmed };
    });
    const savedTokens = Math.round(savedChars / 3.2);
    if (savedTokens > 0) {
      this.stats.tokensSavedTotal += savedTokens;
    }
    return { messages: compacted, savedTokens };
  }

  /**
   * Live Ollama runtime diagnostics: inspects /api/ps + OS free RAM + Vulkan/Turbo env
   * to catch SSD swap, multi-model RAM bloat, or unoptimized tray Ollama immediately.
   */
  async diagnoseLiveOllama(localClient = null, activeModel = null) {
    const hw = this.refreshHardware();
    const findings = [];
    let runningModels = [];
    let ollamaOnline = false;

    if (localClient && typeof localClient.listRunningModels === 'function') {
      try {
        runningModels = await localClient.listRunningModels();
        ollamaOnline = true;
      } catch {
        ollamaOnline = false;
      }
    }

    if (runningModels.length > 1) {
      findings.push({
        severity: 'critical',
        code: 'multi_models_loaded',
        title: `В RAM загружено сразу ${runningModels.length} моделей!`,
        detail: 'Несколько моделей в памяти вытесняют веса в файл подкачки SSD. Выгрузите лишние модели и примените NUM_PARALLEL=1 / MAX_LOADED_MODELS=1.',
      });
    }

    const totalLoadedGb = runningModels.reduce((s, m) => s + Number(m.size || 0), 0) / 1024 ** 3;
    const totalVramGb = runningModels.reduce((s, m) => s + Number(m.size_vram || 0), 0) / 1024 ** 3;

    if (hw.ramTier === 'ultra_low_ram' && totalLoadedGb > 0 && hw.freeRamGb < 1.2) {
      findings.push({
        severity: 'critical',
        code: 'active_ssd_swap',
        title: `Критически мало свободной RAM (${hw.freeRamGb} GB) — модель в SSD-свопе!`,
        detail: 'Закройте лишние вкладки браузера, включите q4_0 KV-кэш + перезапустите Ollama, либо используйте 3B/IQ3_XS квантование или облачный кластер.',
      });
    }

    if (hw.gpuVendor === 'amd_igpu' && !this.config.enableVulkan) {
      findings.push({
        severity: 'tip',
        code: 'amd_vulkan_available',
        title: 'Встроенная графика AMD Radeon (Vega / RDNA) не задействована',
        detail: 'Включите галочку «AMD/Intel Vulkan iGPU (OLLAMA_VULKAN=1)» и нажмите «Оптимизировать и перезапустить Ollama» — ускоряет оценку промпта в 1.5–3×!',
      });
    } else if (runningModels.length > 0 && totalVramGb === 0 && this.config.enableVulkan) {
      findings.push({
        severity: 'warn',
        code: 'vulkan_not_active_yet',
        title: 'OLLAMA_VULKAN=1 включён, но модель всё ещё на 100% CPU (size_vram=0)',
        detail: 'Нажмите «Оптимизировать и перезапустить Ollama», чтобы работающий процесс ollama.exe подхватил Vulkan iGPU и q4_0 KV-кэш.',
      });
    }

    if (!this.stats.lastEnvAppliedAt && hw.ramTier === 'ultra_low_ram') {
      findings.push({
        severity: 'warn',
        code: 'tray_ollama_unoptimized',
        title: 'Ollama может работать со стандартными настройками (NUM_PARALLEL=4 + f16 KV)',
        detail: 'Стандартная Ollama в трее тратит лишние 1.5–2.2 GB RAM. Нажмите «⚡ Включить ВСЕ ускорения (1 клик)» или «Оптимизировать и перезапустить Ollama».',
      });
    }

    const oversizedCtx = runningModels.find((m) => Number(m.context_length || 0) > this.config.maxLocalCtx + 512);
    if (oversizedCtx && hw.ramTier === 'ultra_low_ram') {
      findings.push({
        severity: 'warn',
        code: 'oversized_ctx',
        title: `Загруженная модель держит большой KV-кэш (ctx=${oversizedCtx.context_length})`,
        detail: `На 8 GB RAM рекомендуемый ctx=${this.config.maxLocalCtx}. Перезапуск с Turbo-профилем освободит 600–1500 MB RAM.`,
      });
    }

    const ramFit = activeModel
      ? estimateRamFit({
          hw,
          modelName: activeModel.name || '',
          modelSizeBytes: activeModel.size || 0,
          numCtx: this.config.maxLocalCtx,
          kvCacheType: this.config.kvCacheType,
          numParallel: this.config.numParallel,
          numBatch: this.config.numBatch,
        })
      : null;

    return {
      ok: true,
      ollamaOnline,
      hardware: hw,
      runningModels: runningModels.map((m) => ({
        name: m.name,
        sizeGb: Number(((m.size || 0) / 1024 ** 3).toFixed(2)),
        vramGb: Number(((m.size_vram || 0) / 1024 ** 3).toFixed(2)),
        contextLength: m.context_length || 0,
      })),
      totalLoadedGb: Number(totalLoadedGb.toFixed(2)),
      totalVramGb: Number(totalVramGb.toFixed(2)),
      ramFit,
      findings,
      health: findings.some((f) => f.severity === 'critical')
        ? 'critical'
        : findings.some((f) => f.severity === 'warn')
          ? 'warn'
          : 'optimal',
    };
  }

  /**
   * Unified accelerated local chatStream pipeline called by ResilientClientRouter.
   */
  async acceleratedLocalChatStream({ params, localClient, modelSizeBytes = 0, cloudMesh = null, onFailover = null }) {
    const emit = (msg, extra = {}) => {
      if (typeof onFailover === 'function') {
        onFailover({ type: 'local_turbo', message: msg, ...extra });
      }
    };

    const mode = this.config.acceleratorMode;
    let workingMessages = Array.isArray(params.messages) ? [...params.messages] : [];
    const estimatedTokens = estimateMessagesTokens(workingMessages);
    const hasTools = Array.isArray(params.tools) && params.tools.length > 0;
    const hasImages = workingMessages.some((m) => Array.isArray(m?.images) && m.images.length > 0);
    const cloudReady = this._hasCloudHelper(cloudMesh);

    this.stats.acceleratedTurns++;

    // 1. AUTO-BURST mode: huge prompt that would stall 8GB RAM 10B for 60–180s -> burst seamlessly to cloud
    if (
      mode === TURBO_ACCELERATOR_MODES.AUTO_BURST &&
      cloudReady &&
      !hasImages &&
      estimatedTokens >= this.config.burstThresholdTokens
    ) {
      try {
        emit(
          `🌊 Локальный Разгон (Авто-бурст): тяжёлый промпт (~${estimatedTokens} ток.) ускорен через облачный кластер, чтобы не тормозить 8GB RAM...`,
          { action: 'auto_burst', estimatedTokens }
        );
        const burstRes = await cloudMesh.chatStream({
          ...params,
          forceMode: 'turbo_failover',
          localClient,
          localConnected: true,
          localModelName: params.model,
          onFailover,
        });
        this.stats.autoBurstsCount++;
        if (burstRes?.metrics) {
          burstRes.metrics.localTurboAction = 'auto_burst';
        }
        return burstRes;
      } catch {
        // fall back cleanly to local tuned execution
      }
    }

    // 2. CLOUD CONTEXT COMPRESSION (for hybrid_offload, cloud_compress, draft_refine)
    let compressionInfo = null;
    if (
      cloudReady &&
      !hasImages &&
      (mode === TURBO_ACCELERATOR_MODES.HYBRID_OFFLOAD ||
        mode === TURBO_ACCELERATOR_MODES.CLOUD_COMPRESS ||
        mode === TURBO_ACCELERATOR_MODES.DRAFT_REFINE) &&
      estimatedTokens >= this.config.compressThresholdTokens
    ) {
      compressionInfo = await this.compressContextViaCloud(workingMessages, {
        cloudMesh,
        signal: params.signal,
      });
      if (compressionInfo) {
        workingMessages = compressionInfo.messages;
        emit(
          `⚡ Ускоритель 10B: «${compressionInfo.nodeName}» сжал контекст (${compressionInfo.beforeTokens} → ${compressionInfo.afterTokens} ток. за ${(compressionInfo.elapsedMs / 1000).toFixed(1)}с) — локальная модель стартует в разы быстрее!`,
          { action: 'cloud_compress', ...compressionInfo }
        );
      }
    }

    // 2b. Offline local tool-output compaction on <=8GB RAM when cloud compression didn't run
    let localCompactSaved = 0;
    if (!compressionInfo && this.hw.ramTier === 'ultra_low_ram' && workingMessages.length > 3) {
      const lc = this.compactMessagesForLowRam(workingMessages, 1600);
      if (lc.savedTokens >= 120) {
        workingMessages = lc.messages;
        localCompactSaved = lc.savedTokens;
        emit(
          `⚡ Локальное сжатие 8GB RAM: сокращён объём прошлых выводов инструментов на ~${lc.savedTokens} ток.`,
          { action: 'local_compact', savedTokens: lc.savedTokens }
        );
      }
    }

    // 3. SPECULATIVE CLOUD DRAFT -> LOCAL 10B VERIFY/POLISH (draft_refine mode, non-tool turns)
    let draftInfo = null;
    if (
      mode === TURBO_ACCELERATOR_MODES.DRAFT_REFINE &&
      cloudReady &&
      !hasTools &&
      !hasImages
    ) {
      draftInfo = await this.generateCloudDraft(workingMessages, {
        cloudMesh,
        signal: params.signal,
      });
      if (draftInfo) {
        emit(
          `🚀 Черновик от «${draftInfo.nodeName}» готов за ${(draftInfo.elapsedMs / 1000).toFixed(1)}с → локальная модель проверяет и финализирует...`,
          { action: 'draft_refine', nodeName: draftInfo.nodeName, elapsedMs: draftInfo.elapsedMs }
        );
        workingMessages = [
          ...workingMessages,
          {
            role: 'system',
            content:
              `[Быстрый предварительный черновик для ускорения — проверь факты, исправь ошибки и дай финальный чистый ответ пользователю без упоминания черновика]\n${draftInfo.draft}`,
          },
        ];
      }
    }

    // 4. Anti-SWAP: unload any previously loaded other model before loading this model on low RAM
    const unloadedCnt = await this.ensureRamHeadroom(localClient, params.model);
    if (unloadedCnt > 0) {
      emit(`🧹 Освобождена RAM: выгружено ${unloadedCnt} предыдущих моделей перед запуском ${params.model}.`, {
        action: 'ram_unload',
        unloadedCnt,
      });
    }

    // 5. Merge mathematically optimal Ollama runtime options (physical cores, compact ctx, batch=256, mmap, no mlock)
    const tunedOptions = this.getOptimalOllamaOptions(params.options || {}, {
      modelName: params.model,
      modelSizeBytes,
    });

    const res = await localClient.chatStream({
      ...params,
      messages: workingMessages,
      options: tunedOptions,
      keepAlive: this.config.keepAlive || params.keepAlive || '3m',
    });

    if (res?.metrics) {
      res.metrics.provider = 'ollama';
      res.metrics.nodeName = compressionInfo
        ? `Локальная Ollama ⚡ (сжато ${compressionInfo.nodeName})`
        : draftInfo
          ? `Локальная Ollama 🚀 (черновик ${draftInfo.nodeName})`
          : `Локальная Ollama ⚡ (${tunedOptions.num_thread} физ. ядер)`;
      res.metrics.nodeModel = params.model;
      res.metrics.localTurbo = {
        mode,
        numThread: tunedOptions.num_thread,
        numCtx: tunedOptions.num_ctx,
        numBatch: tunedOptions.num_batch,
        compressedTokensSaved: compressionInfo?.savedTokens || 0,
        draftAssisted: Boolean(draftInfo),
      };
    }
    return res;
  }

  /**
   * Run a fast real-time speed benchmark on the currently selected local model.
   */
  async benchmarkLocalModel(localClient, modelName, modelSizeBytes = 0) {
    if (!localClient || !modelName) {
      throw new Error('Локальная модель Ollama не выбрана или не подключена.');
    }
    this.refreshHardware();
    const freeBeforeGb = this.hw.freeRamGb;
    const tunedOptions = this.getOptimalOllamaOptions(
      { num_ctx: this.config.maxLocalCtx, num_predict: 48, temperature: 0.1 },
      { modelName, modelSizeBytes }
    );

    const t0 = Date.now();
    let ttftMs = null;
    const res = await localClient.chatStream({
      model: modelName,
      messages: [
        { role: 'system', content: 'Отвечай кратко и точно.' },
        { role: 'user', content: 'Напиши 3 коротких совета по ускорению кода на JavaScript.' },
      ],
      options: tunedOptions,
      keepAlive: this.config.keepAlive || '3m',
      onToken: () => {
        if (ttftMs === null) ttftMs = Date.now() - t0;
      },
    });

    this.refreshHardware();
    const freeAfterGb = this.hw.freeRamGb;
    const m = res?.metrics || {};
    const totalMs = Date.now() - t0;
    const result = {
      model: modelName,
      timestamp: new Date().toISOString(),
      ttftMs: ttftMs ?? m.ttftMs ?? totalMs,
      totalMs,
      genTokPerSec: Number((m.tokPerSec || m.evalTokPerSec || 0).toFixed(1)),
      promptEvalTokPerSec: Number((m.promptTokPerSec || 0).toFixed(1)),
      evalTokens: m.evalCount || m.outputTokens || 0,
      freeBeforeGb,
      freeAfterGb,
      appliedOptions: tunedOptions,
      ramFit: estimateRamFit({
        hw: this.hw,
        modelName,
        modelSizeBytes,
        numCtx: tunedOptions.num_ctx,
        kvCacheType: this.config.kvCacheType,
        numParallel: this.config.numParallel,
        numBatch: tunedOptions.num_batch,
      }),
    };
    this.stats.lastBenchmark = result;
    return result;
  }

  /**
   * Build a tuned `:turbo-8gb` Ollama Modelfile derivative for an installed local model
   * using Ollama's native POST /api/create endpoint!
   */
  async createTurboModelfile(localClient, baseModelName, targetTag = null) {
    if (!localClient || !baseModelName) {
      throw new Error('Не указана базовая модель Ollama.');
    }
    const cleanBase = String(baseModelName).trim();
    const safeStem = cleanBase.replace(/[:/\\]/g, '-').replace(/-+/g, '-');
    const newName = String(targetTag || `${safeStem}:turbo-8gb`).trim();
    const numThread = this.config.usePhysicalCoresOnly ? this.hw.recommendedThreads : this.config.numThread;
    const numCtx = Math.min(2560, this.config.maxLocalCtx || 2048);
    const numBatch = this.config.numBatch || 256;

    const payload = {
      model: newName,
      from: cleanBase,
      parameters: {
        num_thread: numThread,
        num_ctx: numCtx,
        num_batch: numBatch,
        num_keep: 64,
        repeat_last_n: 64,
        use_mmap: true,
        use_mlock: false,
        ...(this.hw.ramTier === 'ultra_low_ram' ? { low_vram: true } : {}),
      },
      stream: false,
    };

    const res = await localClient.requestJson('POST', '/api/create', payload, { timeoutMs: 60000 });
    return {
      ok: true,
      model: newName,
      from: cleanBase,
      parameters: payload.parameters,
      ollamaResponse: res,
    };
  }

  getStatus({ currentModelName = '', currentModelSizeBytes = 0 } = {}) {
    const hw = this.refreshHardware();
    const env = this.getRecommendedEnv();
    const ramFit = currentModelName
      ? estimateRamFit({
          hw,
          modelName: currentModelName,
          modelSizeBytes: currentModelSizeBytes,
          numCtx: this.config.maxLocalCtx,
          kvCacheType: this.config.kvCacheType,
          numParallel: this.config.numParallel,
          numBatch: this.config.numBatch,
        })
      : estimateRamFit({
          hw,
          modelName: '10b-model:q4_K_M',
          modelSizeBytes: 0,
          numCtx: this.config.maxLocalCtx,
          kvCacheType: this.config.kvCacheType,
          numParallel: this.config.numParallel,
          numBatch: this.config.numBatch,
        });

    return {
      hardware: hw,
      config: { ...this.config },
      recommendedEnv: env,
      ramFit,
      stats: { ...this.stats },
      recommendedModels: RECOMMENDED_8GB_10B_MODELS,
      distributedGuides: getDistributedAccelerationGuides(),
      modes: TURBO_ACCELERATOR_MODES,
    };
  }
}
