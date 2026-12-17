import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

function formatBytesHuman(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '0 Б';
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} ГБ`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(0)} МБ`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} КБ`;
  return `${Math.round(n)} Б`;
}

export function detectGpuVendor(name = '') {
  const s = String(name || '').toLowerCase();
  if (/nvidia|geforce|rtx|gtx|quadro|tesla/.test(s)) return 'nvidia';
  if (/amd|radeon|rx\s*\d|vega|firepro/.test(s)) return 'amd';
  if (/intel|arc|iris|uhd|hd graphics/.test(s)) return 'intel';
  if (/apple|m1|m2|m3|m4/.test(s)) return 'apple';
  return 'unknown';
}

export function isIntegratedGpuName(name = '') {
  const s = String(name || '').toLowerCase();
  if (/microsoft basic|virtual|vmware|virtualbox|parsec|rdp/.test(s)) return true;
  if (/intel.*(uhd|hd graphics|iris)/.test(s)) return true;
  if (/amd radeon\(tm\) graphics$|radeon.*vega\s*\d|raphael|cezanne|renoir|barcelo|phoenix/i.test(s)) return true;
  return false;
}

function readCpuTimes() {
  const cpus = os.cpus() || [];
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    const t = cpu.times || {};
    idle += t.idle || 0;
    total += (t.user || 0) + (t.nice || 0) + (t.sys || 0) + (t.idle || 0) + (t.irq || 0);
  }
  return { idle, total, count: cpus.length, model: cpus[0]?.model || 'CPU' };
}

function queryNvidiaSmi() {
  return new Promise((resolve) => {
    try {
      execFile(
        'nvidia-smi',
        [
          '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw',
          '--format=csv,noheader,nounits',
        ],
        { timeout: 1800, windowsHide: true },
        (err, stdout) => {
          if (err || !stdout) return resolve([]);
          const gpus = [];
          for (const rawLine of stdout.split(/\r?\n/)) {
            const line = rawLine.trim();
            if (!line) continue;
            const parts = line.split(',').map((s) => s.trim());
            if (parts.length < 4) continue;
            const memUsedMb = parseFloat(parts[2]) || 0;
            const memTotalMb = parseFloat(parts[3]) || 0;
            const name = parts[0] || 'NVIDIA GPU';
            gpus.push({
              index: gpus.length,
              name,
              vendor: 'nvidia',
              integrated: false,
              utilPct: Math.min(100, Math.max(0, Math.round(parseFloat(parts[1]) || 0))),
              vramUsedMb: Math.round(memUsedMb),
              vramTotalMb: Math.round(memTotalMb),
              vramPct: memTotalMb > 0 ? Math.min(100, Math.round((memUsedMb / memTotalMb) * 100)) : 0,
              tempC: Number.isFinite(parseFloat(parts[4])) ? Math.round(parseFloat(parts[4])) : null,
              powerW: Number.isFinite(parseFloat(parts[5])) ? Number(parseFloat(parts[5]).toFixed(1)) : null,
              source: 'nvidia-smi',
            });
          }
          resolve(gpus);
        }
      );
    } catch {
      resolve([]);
    }
  });
}

/**
 * Windows PowerShell GPU detector (detects ALL GPUs: NVIDIA, AMD Radeon, Intel Arc/UHD)
 * and reads 64-bit qwMemorySize from the Windows display registry so >4GB GPUs report true VRAM.
 */
function queryWindowsGpus() {
  if (process.platform !== 'win32') return Promise.resolve([]);
  return new Promise((resolve) => {
    const psScript = [
      '$ErrorActionPreference = "SilentlyContinue"',
      '$regMap = @{}',
      'Get-ItemProperty "HKLM:\\SYSTEM\\ControlSet001\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*" | ForEach-Object {',
      '  $desc = $_.DriverDesc; if (-not $desc) { $desc = $_."HardwareInformation.AdapterString" }',
      '  $qw = $_."HardwareInformation.qwMemorySize"',
      '  if ($desc -and $qw -and [double]$qw -gt 0) { $regMap[$desc.Trim().ToLower()] = [double]$qw }',
      '}',
      '$out = @()',
      'Get-CimInstance Win32_VideoController | ForEach-Object {',
      '  $n = [string]$_.Name',
      '  if (-not $n) { return }',
      '  $v = [double]$_.AdapterRAM',
      '  $k = $n.Trim().ToLower()',
      '  if ($regMap.ContainsKey($k) -and $regMap[$k] -gt $v) { $v = $regMap[$k] }',
      '  $out += [PSCustomObject]@{ name = $n.Trim(); vramBytes = $v }',
      '}',
      '$out | ConvertTo-Json -Compress',
    ].join('; ');
    try {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', psScript],
        { timeout: 3500, windowsHide: true },
        (err, stdout) => {
          if (err || !stdout) return resolve([]);
          try {
            const raw = JSON.parse(stdout.trim());
            const arr = Array.isArray(raw) ? raw : raw ? [raw] : [];
            const gpus = arr
              .filter((x) => x && x.name && !/microsoft basic render/i.test(x.name))
              .map((x, idx) => {
                const vramTotalMb = Math.round((Number(x.vramBytes) || 0) / (1024 * 1024));
                const vendor = detectGpuVendor(x.name);
                return {
                  index: idx,
                  name: x.name,
                  vendor,
                  integrated: isIntegratedGpuName(x.name) || (vramTotalMb > 0 && vramTotalMb <= 1024 && vendor !== 'nvidia'),
                  utilPct: 0,
                  vramUsedMb: 0,
                  vramTotalMb,
                  vramPct: 0,
                  tempC: null,
                  powerW: null,
                  source: 'win32',
                };
              });
            resolve(gpus);
          } catch {
            resolve([]);
          }
        }
      );
    } catch {
      resolve([]);
    }
  });
}

function queryLinuxDrmGpus() {
  if (process.platform !== 'linux') return [];
  const drmDir = '/sys/class/drm';
  if (!fs.existsSync(drmDir)) return [];
  const gpus = [];
  try {
    const entries = fs.readdirSync(drmDir).filter((e) => /^card\d+$/.test(e));
    for (const card of entries) {
      const devDir = path.join(drmDir, card, 'device');
      const vramTotalFile = path.join(devDir, 'mem_info_vram_total');
      const vramUsedFile = path.join(devDir, 'mem_info_vram_used');
      const vendorFile = path.join(devDir, 'vendor');
      if (!fs.existsSync(vendorFile)) continue;
      const vendorHex = fs.readFileSync(vendorFile, 'utf8').trim().toLowerCase();
      let vendor = 'unknown';
      let name = `GPU (${card})`;
      if (vendorHex === '0x10de') { vendor = 'nvidia'; name = `NVIDIA GPU (${card})`; }
      else if (vendorHex === '0x1002') { vendor = 'amd'; name = `AMD Radeon GPU (${card})`; }
      else if (vendorHex === '0x8086') { vendor = 'intel'; name = `Intel GPU (${card})`; }
      let vramTotalMb = 0;
      let vramUsedMb = 0;
      if (fs.existsSync(vramTotalFile)) {
        vramTotalMb = Math.round((Number(fs.readFileSync(vramTotalFile, 'utf8').trim()) || 0) / (1024 * 1024));
      }
      if (fs.existsSync(vramUsedFile)) {
        vramUsedMb = Math.round((Number(fs.readFileSync(vramUsedFile, 'utf8').trim()) || 0) / (1024 * 1024));
      }
      gpus.push({
        index: gpus.length,
        name,
        vendor,
        integrated: vendor === 'intel' && vramTotalMb <= 1024,
        utilPct: 0,
        vramUsedMb,
        vramTotalMb,
        vramPct: vramTotalMb > 0 ? Math.min(100, Math.round((vramUsedMb / vramTotalMb) * 100)) : 0,
        tempC: null,
        powerW: null,
        source: 'drm',
      });
    }
  } catch {
    // ignore
  }
  return gpus;
}

function queryMacAppleGpu() {
  if (process.platform !== 'darwin') return [];
  const totalMb = Math.round(os.totalmem() / (1024 * 1024));
  const cpuModel = (os.cpus()?.[0]?.model || '').trim();
  const isApple = process.arch === 'arm64' || /apple/i.test(cpuModel);
  if (!isApple) return [];
  // Apple Silicon shares unified memory (~75% usable by Metal)
  const metalMb = Math.round(totalMb * 0.7);
  return [
    {
      index: 0,
      name: `${cpuModel || 'Apple Silicon'} Metal GPU`,
      vendor: 'apple',
      integrated: false,
      utilPct: 0,
      vramUsedMb: 0,
      vramTotalMb: metalMb,
      vramPct: 0,
      tempC: null,
      powerW: null,
      source: 'metal',
    },
  ];
}

/**
 * Merge nvidia-smi (rich telemetry) with OS GPU discovery (AMD / Intel / multi-GPU laptops).
 */
export function mergeDetectedGpus(nvidiaGpus = [], osGpus = []) {
  const result = [];
  const seen = new Set();

  for (const g of nvidiaGpus) {
    const key = String(g.name || '').toLowerCase().trim();
    seen.add(key);
    result.push({ ...g, index: result.length });
  }
  for (const g of osGpus) {
    const key = String(g.name || '').toLowerCase().trim();
    const alreadyMatched = [...seen].some((s) => s === key || (g.vendor === 'nvidia' && (s.includes(key) || key.includes(s))));
    if (alreadyMatched) continue;
    seen.add(key);
    result.push({ ...g, index: result.length });
  }

  // Sort discrete high-VRAM GPUs first for recommendation while keeping original index readable
  return result.map((g, i) => ({ ...g, index: i }));
}

/**
 * Zero-dependency real-time PC hardware & Ollama VRAM telemetry collector.
 */
export class SystemTelemetry {
  constructor() {
    this._prevCpu = readCpuTimes();
    this._lastCpuPct = 0;
    this._gpuCache = { ts: 0, gpus: [], available: null };
    this._osGpuCache = { ts: 0, gpus: [] };
  }

  sampleCpuPct() {
    const cur = readCpuTimes();
    const diffIdle = cur.idle - this._prevCpu.idle;
    const diffTotal = cur.total - this._prevCpu.total;
    if (diffTotal > 0) {
      this._lastCpuPct = Math.min(100, Math.max(0, Math.round((1 - diffIdle / diffTotal) * 100)));
      this._prevCpu = cur;
    }
    return {
      model: cur.model.replace(/\s+/g, ' ').trim(),
      cores: cur.count,
      usagePct: this._lastCpuPct,
      loadAvg: os.loadavg ? os.loadavg().map((n) => Number(n.toFixed(2))) : [0, 0, 0],
    };
  }

  async sampleGpus() {
    const now = Date.now();
    // Avoid repeated failed execFile calls if nvidia-smi is absent
    const ttl = this._gpuCache.available === false ? 25000 : 2500;
    if (now - this._gpuCache.ts < ttl) {
      return this._gpuCache.gpus;
    }

    const nvidiaGpus = await queryNvidiaSmi();

    // Refresh OS-level GPU inventory every 60s (covers AMD, Intel, Apple Silicon, dual-GPU laptops)
    let osGpus = this._osGpuCache.gpus;
    if (now - this._osGpuCache.ts > 60000) {
      if (process.platform === 'win32') {
        osGpus = await queryWindowsGpus();
      } else if (process.platform === 'darwin') {
        osGpus = queryMacAppleGpu();
      } else {
        osGpus = queryLinuxDrmGpus();
      }
      this._osGpuCache = { ts: now, gpus: osGpus };
    }

    const merged = mergeDetectedGpus(nvidiaGpus, osGpus);
    this._gpuCache = { ts: now, gpus: merged, available: nvidiaGpus.length > 0 };
    return merged;
  }

  async collect({ ollamaClient = null } = {}) {
    const cpu = this.sampleCpuPct();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = Math.max(0, totalMem - freeMem);
    const ram = {
      totalBytes: totalMem,
      usedBytes: usedMem,
      freeBytes: freeMem,
      totalHuman: formatBytesHuman(totalMem),
      usedHuman: formatBytesHuman(usedMem),
      freeHuman: formatBytesHuman(freeMem),
      pct: totalMem > 0 ? Math.min(100, Math.round((usedMem / totalMem) * 100)) : 0,
    };

    const [gpus, runningModels] = await Promise.all([
      this.sampleGpus().catch(() => []),
      ollamaClient && typeof ollamaClient.listRunningModels === 'function'
        ? ollamaClient.listRunningModels().catch(() => [])
        : Promise.resolve([]),
    ]);

    return {
      ts: new Date().toISOString(),
      platform: `${os.platform()} ${os.arch()}`,
      hostname: os.hostname(),
      uptimeSec: Math.round(os.uptime()),
      nodeVersion: process.version,
      cpu,
      ram,
      gpus,
      runningModels: runningModels.map((m) => ({
        name: m.name || m.model || '',
        sizeBytes: m.size || 0,
        sizeHuman: formatBytesHuman(m.size || 0),
        sizeVramBytes: m.size_vram || 0,
        sizeVramHuman: formatBytesHuman(m.size_vram || 0),
        vramRatioPct: m.size > 0 ? Math.min(100, Math.round(((m.size_vram || 0) / m.size) * 100)) : 0,
        expiresAt: m.expires_at || null,
      })),
    };
  }
}
