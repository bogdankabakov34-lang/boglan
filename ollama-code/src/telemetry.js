import os from 'node:os';
import { execFile } from 'node:child_process';

function formatBytesHuman(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '0 Б';
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} ГБ`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(0)} МБ`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} КБ`;
  return `${Math.round(n)} Б`;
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
            gpus.push({
              name: parts[0] || 'NVIDIA GPU',
              utilPct: Math.min(100, Math.max(0, Math.round(parseFloat(parts[1]) || 0))),
              vramUsedMb: Math.round(memUsedMb),
              vramTotalMb: Math.round(memTotalMb),
              vramPct: memTotalMb > 0 ? Math.min(100, Math.round((memUsedMb / memTotalMb) * 100)) : 0,
              tempC: Number.isFinite(parseFloat(parts[4])) ? Math.round(parseFloat(parts[4])) : null,
              powerW: Number.isFinite(parseFloat(parts[5])) ? Number(parseFloat(parts[5]).toFixed(1)) : null,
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
 * Zero-dependency real-time PC hardware & Ollama VRAM telemetry collector.
 */
export class SystemTelemetry {
  constructor() {
    this._prevCpu = readCpuTimes();
    this._lastCpuPct = 0;
    this._gpuCache = { ts: 0, gpus: [], available: null };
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
    const ttl = this._gpuCache.available === false ? 30000 : 2200;
    if (now - this._gpuCache.ts < ttl) {
      return this._gpuCache.gpus;
    }
    const gpus = await queryNvidiaSmi();
    this._gpuCache = { ts: now, gpus, available: gpus.length > 0 };
    return gpus;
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
