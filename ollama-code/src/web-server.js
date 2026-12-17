import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

import {
  RECOMMENDED_MODELS,
  calculateOptimalNumCtx,
  discoverOllama,
  startOllamaDaemon,
} from './ollama.js';
import {
  PERMISSION_MODES,
  PermissionManager,
} from './permissions.js';
import { ToolExecutor, UndoManager } from './tools.js';
import { ContextManager } from './context.js';
import { AgentEngine } from './agent.js';
import {
  formatFileSize,
  processAttachmentBuffer,
  processDiskFile,
} from './attachments.js';
import {
  IMAGE_GEN_MODELS,
  MODEL_CATEGORIES,
  MODEL_LIBRARY,
  shouldShowContextMemoryWarning,
} from './models-catalog.js';
import { ImageGenManager } from './image-gen.js';
import { GitHubManager } from './github.js';
import { VoiceManager } from './voice.js';
import { AppStorage, exportSessionContent } from './storage.js';
import { SystemTelemetry } from './telemetry.js';
import { McpManager, discoverExternalMcpConfigs } from './mcp.js';
import { CloudMeshManager, ResilientClientRouter, parseAiApiSnippet } from './cloud-mesh.js';
import { LocalTurboEngine } from './local-turbo.js';
import { ExternalApiManager, parseCurlCommand } from './external-apis.js';
import { ResourceAllocator } from './resource-allocator.js';
import { buildWebUiHtml } from './web-ui.js';

const MAX_JSON_BODY = 75 * 1024 * 1024; // 75 MB (~50 MB file in base64)

function readJsonBody(req, maxBytes = MAX_JSON_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Размер запроса превышает лимит (50 МБ).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Некорректный JSON в теле запроса.'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendSse(res, event, data) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function isPrivateLanHost(clean) {
  const hostOnly = clean.replace(/:\d+$/, '');
  return (
    /^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostOnly) ||
    /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostOnly) ||
    /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(hostOnly) ||
    /^[a-z0-9-]+\.local$/.test(hostOnly)
  );
}

export function isAllowedHostHeader(hostHeader, allowLan = false) {
  if (!hostHeader) return true;
  const clean = String(hostHeader).toLowerCase().trim();
  if (/^127\.0\.0\.1(:\d+)?$/.test(clean) || /^localhost(:\d+)?$/.test(clean) || /^\[::1\](:\d+)?$/.test(clean)) {
    return true;
  }
  if (allowLan && isPrivateLanHost(clean)) return true;
  return false;
}

export function getLocalLanAddresses() {
  const out = [];
  try {
    const nets = os.networkInterfaces();
    for (const [name, addrs] of Object.entries(nets || {})) {
      for (const a of addrs || []) {
        if (!a || a.internal) continue;
        if (a.family === 'IPv4' || a.family === 4) {
          out.push({ iface: name, address: a.address });
        }
      }
    }
  } catch {
    // ignore
  }
  return out;
}

function findLinuxAppBrowser() {
  const candidates = [
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'brave-browser',
    'microsoft-edge',
    'microsoft-edge-stable',
    'vivaldi-stable',
  ];
  const pathDirs = (process.env.PATH || '/usr/bin:/usr/local/bin:/snap/bin').split(path.delimiter).filter(Boolean);
  for (const bin of candidates) {
    for (const dir of pathDirs) {
      const full = path.join(dir, bin);
      try {
        if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
      } catch {
        // ignore
      }
    }
  }
  return null;
}

function findWindowsAppBrowser() {
  const candidates = [
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
  ];
  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

/**
 * Open the UI as a clean native-looking standalone Desktop App window (--app mode via Edge/Chrome/Chromium),
 * falling back seamlessly to the default system browser if no Chromium browser is found.
 */
export function openInBrowser(url) {
  try {
    let child;
    if (process.platform === 'win32') {
      const appBrowser = findWindowsAppBrowser();
      if (appBrowser) {
        child = spawn(
          appBrowser,
          [`--app=${url}`, '--window-size=1280,820', '--new-window'],
          { detached: true, stdio: 'ignore', windowsHide: true }
        );
      } else {
        child = spawn('cmd.exe', ['/c', 'start', '""', url], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
      }
    } else if (process.platform === 'darwin') {
      const macApps = [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      ];
      const found = macApps.find((p) => fs.existsSync(p));
      if (found) {
        child = spawn(found, [`--app=${url}`, '--window-size=1280,820'], { detached: true, stdio: 'ignore' });
      } else {
        child = spawn('open', [url], { detached: true, stdio: 'ignore' });
      }
    } else {
      const linuxBrowser = findLinuxAppBrowser();
      if (linuxBrowser) {
        child = spawn(linuxBrowser, [`--app=${url}`, '--window-size=1280,820', '--new-window'], {
          detached: true,
          stdio: 'ignore',
        });
      } else {
        child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
      }
    }
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}

/**
 * Start the local loopback (or LAN Wi-Fi for Android APK) Web UI server powering OllamaCode's native-style desktop interface.
 */
export async function startWebServer({
  workspaceDir = process.cwd(),
  explicitHost = null,
  explicitModel = null,
  explicitCtx = null,
  mode = 'agent',
  protocol = 'auto',
  permMode = null,
  think = false,
  port = 3456,
  lan = false,
  bindHost = null,
  version = '1.10.0',
  turbo = false,
  cloudMesh = null,
  localTurbo = null,
  resourceAllocator = null,
  enableHealthMonitor = null,
  browser = null,
  imageGen = null,
  github = null,
  voice = null,
  storage = null,
  storageDir = null,
  mcp = null,
  persistSessionsEnabled = true,
} = {}) {
  const sessionToken = crypto.randomBytes(24).toString('hex');
  const htmlPage = Buffer.from(buildWebUiHtml({ sessionToken, version }), 'utf8');

  const permissions = new PermissionManager({
    workspaceDir,
    mode: permMode || PERMISSION_MODES.FULL_COMPUTER,
  });
  let permissionConfirmed = Boolean(permMode);

  const undo = new UndoManager();
  const store = storage || new AppStorage(storageDir ? { baseDir: storageDir } : {});
  const telemetry = new SystemTelemetry();
  const mcpMgr =
    mcp ||
    new McpManager({
      configPath: storageDir ? path.join(storageDir, 'mcp.json') : null,
      workspaceDir,
    });
  const cloudMgr =
    cloudMesh ||
    new CloudMeshManager({
      configPath: storageDir ? path.join(storageDir, 'cloud-mesh.json') : null,
    });
  const turboMgr =
    localTurbo ||
    new LocalTurboEngine({
      configPath: storageDir ? path.join(storageDir, 'local-turbo.json') : null,
    });
  const resourceAlloc =
    resourceAllocator ||
    new ResourceAllocator({
      storageDir: storageDir || null,
      telemetry,
    });
  turboMgr.setResourceAllocator(resourceAlloc);
  if (turbo) {
    cloudMgr.quickEnableTurbo();
  }
  const bgMonitorActive = enableHealthMonitor !== null ? Boolean(enableHealthMonitor) : !storageDir;
  if (bgMonitorActive) {
    cloudMgr.startHealthMonitor({ immediate: cloudMgr.isCloudActive() });
  }
  const ghMgr = github || new GitHubManager();
  const extApiMgr = new ExternalApiManager({
    storageDir: storageDir || null,
  });
  const tools = new ToolExecutor({
    permissions,
    undoManager: undo,
    browser,
    github: ghMgr,
    storage: store,
    mcp: mcpMgr,
    externalApis: extApiMgr,
  });
  const imgGen = imageGen || new ImageGenManager({ ...(storageDir ? { baseDir: storageDir } : {}), telemetry });
  const voiceMgr = voice || new VoiceManager();

  // Auto-connect any saved MCP servers in background
  mcpMgr.autoConnectSaved().catch(() => {});

  let discovery = await discoverOllama({ explicitHost });
  let client = discovery.client;
  let models = discovery.models || [];
  let activeModel = null;

  const selectBestModel = (preferredName = null) => {
    const chatModels = models.filter((m) => !m.isEmbedding);
    if (chatModels.length === 0) return null;
    if (preferredName) {
      const exact = chatModels.find((m) => m.name === preferredName);
      if (exact) return exact;
      const partial = chatModels.find((m) => m.name.toLowerCase().includes(preferredName.toLowerCase()));
      if (partial) return partial;
    }
    return chatModels[0];
  };

  activeModel = selectBestModel(explicitModel);
  const effectiveInitialModel = activeModel || cloudMgr.getVirtualModelInfo(null);
  const computeOptimalCtx = (modelObj) => {
    if (!modelObj || modelObj.isCloudVirtual) return 32768;
    if (resourceAlloc.config.enabled) {
      const cap = modelObj.maxContext > 0 ? Math.min(131072, modelObj.maxContext) : 131072;
      return Math.max(1024, Math.min(cap, Number(resourceAlloc.config.targetNumCtx) || 4096));
    }
    const baseCtx = calculateOptimalNumCtx(modelObj, explicitCtx);
    if (turboMgr.isEnabled()) {
      const opt = turboMgr.getOptimalOllamaOptions(
        { num_ctx: baseCtx },
        { modelName: modelObj.name, modelSizeBytes: modelObj.size || 0 }
      );
      if (opt.num_ctx) return opt.num_ctx;
    }
    return baseCtx;
  };
  const isLowRamMode = () =>
    turboMgr.hw.ramTier === 'ultra_low_ram' ||
    (turboMgr.isEnabled() && Number(turboMgr.config.maxLocalCtx || 0) <= 2048);
  const buildWarmupOptions = (modelObj, numCtx) => {
    if (!modelObj || modelObj.isCloudVirtual) return { num_ctx: numCtx };
    if (resourceAlloc.config.enabled) {
      return resourceAlloc.applyToOllamaOptions(
        { num_ctx: numCtx },
        { modelName: modelObj.name, modelSizeBytes: modelObj.size || 0, modelMaxContext: modelObj.maxContext || 0 }
      );
    }
    if (turboMgr.isEnabled()) {
      return turboMgr.getOptimalOllamaOptions(
        { num_ctx: numCtx },
        { modelName: modelObj.name, modelSizeBytes: modelObj.size || 0 }
      );
    }
    return { num_ctx: numCtx };
  };
  const warmupModelConsistent = (modelObj, numCtx) => {
    if (!client || !modelObj || modelObj.isCloudVirtual) return null;
    const opts = buildWarmupOptions(modelObj, numCtx);
    const keepAlive = resourceAlloc.config.enabled
      ? resourceAlloc.config.keepAlive
      : turboMgr.isEnabled()
        ? turboMgr.config.keepAlive
        : '30m';
    return client.warmupModel(modelObj.name, opts, keepAlive).catch(() => {});
  };
  const initialNumCtx = computeOptimalCtx(effectiveInitialModel);

  // Multi-session tabs registry with automatic disk persistence!
  const sessions = new Map();
  let sessionSeq = 1;

  const createSession = (title = null, { id = null, createdAt = null, messages = [], history = [], personaId = null } = {}) => {
    const sid = id || `s_${crypto.randomBytes(5).toString('hex')}`;
    const num = sessionSeq++;
    const ctx = new ContextManager({ numCtx: initialNumCtx, ssdTier: resourceAlloc.ssdTier, sessionId: sid });
    if (Array.isArray(history) && history.length > 0) {
      ctx.importHistory(history);
    }
    const session = {
      id: sid,
      title: title || (num === 1 ? 'Сессия' : `Сессия ${num}`),
      createdAt: createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      personaId: personaId || store.getActivePersona().id,
      context: ctx,
      messages: Array.isArray(messages) ? messages : [],
    };
    sessions.set(sid, session);
    return session;
  };

  let activeSession = null;
  if (persistSessionsEnabled) {
    const saved = store.loadSessions();
    if (saved.sessions.length > 0) {
      for (const s of saved.sessions.slice(0, 30)) {
        createSession(s.title, {
          id: s.id,
          createdAt: s.createdAt,
          messages: Array.isArray(s.messages) ? s.messages : [],
          history: Array.isArray(s.history) ? s.history : [],
          personaId: s.personaId || null,
        });
      }
      activeSession = (saved.activeSessionId && sessions.get(saved.activeSessionId)) || Array.from(sessions.values())[0];
    }
  }
  if (!activeSession) {
    activeSession = createSession('Сессия');
  }

  const buildPersistPayload = () => ({
    activeSessionId: activeSession?.id || null,
    savedAt: new Date().toISOString(),
    sessions: Array.from(sessions.values())
      .slice(-30)
      .map((s) => ({
        id: s.id,
        title: s.title,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt || s.createdAt,
        personaId: s.personaId || 'default',
        messages: (s.messages || []).slice(-120),
        history: s.context.exportHistory(),
      })),
  });

  const persistSessions = (immediate = false) => {
    if (!persistSessionsEnabled) return;
    if (immediate) store.flushSessions(buildPersistPayload);
    else store.scheduleSaveSessions(buildPersistPayload, 180);
  };

  const routerClient = new ResilientClientRouter({
    cloudMesh: cloudMgr,
    localTurbo: turboMgr,
    getLocalClient: () => client,
    getLocalConnected: () => Boolean(discovery.connected),
    getLocalModelName: () => activeModel?.name || null,
    getLocalModelSize: () => activeModel?.size || 0,
  });

  const agent = new AgentEngine({
    client: routerClient,
    permissions,
    tools,
    context: activeSession.context,
    model: effectiveInitialModel,
    mode,
    requestedProtocol: protocol,
    think,
    numCtx: initialNumCtx,
    storage: store,
    persona: store.getActivePersona(),
    lowRam: isLowRamMode(),
  });

  const syncEffectiveModel = () => {
    const effective = activeModel || cloudMgr.getVirtualModelInfo(null);
    if (effective) {
      const nextCtx = computeOptimalCtx(effective);
      agent.setLowRam(isLowRamMode());
      agent.setModel(effective, nextCtx);
    } else {
      agent.setModel(null);
    }
    return effective;
  };

  const switchToSession = (sessionId) => {
    const target = sessions.get(sessionId);
    if (!target) return null;
    activeSession = target;
    agent.context = activeSession.context;
    agent.refreshWorkspacePrompt();
    persistSessions();
    return activeSession;
  };

  const serializeSessions = () =>
    Array.from(sessions.values()).map((s) => ({
      id: s.id,
      title: s.title,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt || s.createdAt,
      messageCount: s.messages.length,
      preview:
        (s.messages.find((m) => m.role === 'user')?.text || '')
          .replace(/\s+/g, ' ')
          .slice(0, 70),
    }));

  // Warm up active model in VRAM/RAM immediately in background with the EXACT same
  // Turbo options used in chatStream so Ollama never kills & reloads the runner on turn 1!
  let pendingWarmup = null;
  if (discovery.connected && activeModel && client) {
    pendingWarmup = warmupModelConsistent(activeModel, initialNumCtx);
  }

  const uploadedAttachments = new Map();
  const pendingApprovals = new Map();
  let activeAbortController = null;

  const storeAttachment = (processed) => {
    uploadedAttachments.set(processed.id, processed);
    while (uploadedAttachments.size > 60) {
      const oldestKey = uploadedAttachments.keys().next().value;
      uploadedAttachments.delete(oldestKey);
    }
    const { base64: _b, extractedText: _t, ...clientView } = processed;
    return clientView;
  };

  const refreshDiscovery = async ({ autoStart = false } = {}) => {
    if (client) client.destroy();
    discovery = await discoverOllama({ explicitHost });
    if (!discovery.connected && autoStart && discovery.cli?.installed) {
      const started = await startOllamaDaemon(explicitHost || 'http://127.0.0.1:11434');
      if (started.started) {
        discovery = await discoverOllama({ explicitHost });
      }
    }
    client = discovery.client;
    models = discovery.models || [];
    agent.client = routerClient;
    const prevName = activeModel?.name || explicitModel;
    activeModel = selectBestModel(prevName);
    syncEffectiveModel();
    if (activeModel && client) {
      warmupModelConsistent(activeModel, agent.numCtx);
    }
  };

  const effectiveBind = bindHost || (lan ? '0.0.0.0' : '127.0.0.1');
  const isLanEnabled = Boolean(lan) || effectiveBind === '0.0.0.0';
  let actualPort = port;

  const server = http.createServer(async (req, res) => {
    if (req.socket && typeof req.socket.setNoDelay === 'function') {
      req.socket.setNoDelay(true);
    }

    if (!isAllowedHostHeader(req.headers.host, isLanEnabled)) {
      sendJson(res, 403, { error: 'Forbidden host header' });
      return;
    }

    const parsed = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = parsed.pathname;

    // Public lightweight discovery ping (used by Android APK LAN auto-scanner; exposes no secrets)
    if (req.method === 'GET' && pathname === '/api/ping') {
      const payload = Buffer.from(
        JSON.stringify({
          ok: true,
          app: 'ollamacode',
          version,
          hostname: os.hostname(),
          platform: process.platform,
          arch: process.arch,
          lan: isLanEnabled,
        }),
        'utf8'
      );
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': payload.length,
        'Cache-Control': 'no-store',
        ...(isLanEnabled ? { 'Access-Control-Allow-Origin': '*' } : {}),
      });
      res.end(payload);
      return;
    }

    // Serve single-page Desktop / Mobile Web UI
    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': htmlPage.length,
        'Cache-Control': 'no-store',
        'X-Frame-Options': 'SAMEORIGIN',
      });
      res.end(htmlPage);
      return;
    }

    // All /api/* endpoints require per-session token header (or query token for <img> / direct downloads)
    if (pathname.startsWith('/api/')) {
      const allowQueryToken =
        pathname.startsWith('/api/browser/shot/') ||
        pathname.startsWith('/api/imagegen/file/') ||
        pathname === '/api/sessions/export';
      const token = req.headers['x-ollamacode-token'] || (allowQueryToken ? parsed.searchParams.get('token') : null);
      if (token !== sessionToken) {
        sendJson(res, 401, { error: 'Недействительный токен сессии.' });
        return;
      }
    }

    try {
      // GET /api/lan/info — network URLs & platform info for connecting Android APK over Wi-Fi
      if (req.method === 'GET' && pathname === '/api/lan/info') {
        const lanAddrs = getLocalLanAddresses();
        sendJson(res, 200, {
          ok: true,
          lanEnabled: isLanEnabled,
          bindHost: effectiveBind,
          port: actualPort,
          localUrl: `http://127.0.0.1:${actualPort}`,
          lanUrls: lanAddrs.map((a) => ({ iface: a.iface, ip: a.address, url: `http://${a.address}:${actualPort}` })),
          hostname: os.hostname(),
          platform: process.platform,
          arch: process.arch,
          is32Bit: process.arch === 'ia32',
          isWow64: Boolean(process.env.PROCESSOR_ARCHITEW6432),
          version,
        });
        return;
      }

      // ===================== UNINTERRUPTED FREE HIGH-SPEED CLOUD MESH API =====================
      if (req.method === 'GET' && pathname === '/api/cloud/status') {
        sendJson(res, 200, {
          ok: true,
          cloud: cloudMgr.getStatus(),
          activeModel: agent.model,
          canServe: cloudMgr.canServe(discovery.connected, activeModel),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/config') {
        const body = await readJsonBody(req);
        const wasActive = cloudMgr.isCloudActive();
        const cloud = cloudMgr.updateConfig(body || {});
        syncEffectiveModel();
        if (bgMonitorActive && !wasActive && cloudMgr.isCloudActive()) {
          cloudMgr.probeAllNodes({ silent: true, timeoutMs: 4500 }).catch(() => {});
        }
        sendJson(res, 200, {
          ok: true,
          cloud,
          activeModel: agent.model,
          canServe: cloudMgr.canServe(discovery.connected, activeModel),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/quick-enable') {
        const cloud = cloudMgr.quickEnableTurbo();
        syncEffectiveModel();
        if (bgMonitorActive) {
          cloudMgr.probeAllNodes({ silent: true, timeoutMs: 4500 }).catch(() => {});
        }
        sendJson(res, 200, {
          ok: true,
          cloud,
          activeModel: agent.model,
          canServe: cloudMgr.canServe(discovery.connected, activeModel),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/find-working') {
        const body = await readJsonBody(req);
        const out = await cloudMgr.findBestVerifiedNode({ timeoutMs: Number(body.timeoutMs) || 5000 });
        syncEffectiveModel();
        sendJson(res, 200, {
          ok: out.ok,
          best: out.best,
          verifiedCount: out.verifiedCount,
          results: out.results,
          cloud: out.status,
          activeModel: agent.model,
          canServe: cloudMgr.canServe(discovery.connected, activeModel),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/node/save') {
        const body = await readJsonBody(req);
        try {
          const out = cloudMgr.saveNode(body || {});
          syncEffectiveModel();
          sendJson(res, 200, {
            ok: true,
            node: out.node,
            cloud: out.status,
            activeModel: agent.model,
            canServe: cloudMgr.canServe(discovery.connected, activeModel),
          });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/node/delete') {
        const body = await readJsonBody(req);
        try {
          const cloud = cloudMgr.deleteNode(body.id);
          syncEffectiveModel();
          sendJson(res, 200, {
            ok: true,
            cloud,
            activeModel: agent.model,
            canServe: cloudMgr.canServe(discovery.connected, activeModel),
          });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/node/reorder') {
        const body = await readJsonBody(req);
        try {
          const cloud = cloudMgr.reorderNode(body.id, body.direction === 'down' ? 'down' : 'up');
          sendJson(res, 200, { ok: true, cloud });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/node/reset') {
        const body = await readJsonBody(req);
        const cloud = cloudMgr.resetHealth(body.id || null);
        sendJson(res, 200, { ok: true, cloud });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/probe') {
        const body = await readJsonBody(req);
        if (body.id) {
          const single = await cloudMgr.probeNode(body.id);
          sendJson(res, 200, { ok: true, results: [single], cloud: cloudMgr.getStatus() });
        } else {
          const out = await cloudMgr.probeAllNodes();
          sendJson(res, 200, { ok: true, results: out.results, cloud: out.status });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/models') {
        const body = await readJsonBody(req);
        const out = await cloudMgr.fetchModelsForNode(body || {});
        sendJson(res, 200, out);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/parse-snippet') {
        const body = await readJsonBody(req);
        try {
          const parsed = parseAiApiSnippet(body.input || body.snippet || '');
          sendJson(res, 200, { ok: true, parsed });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/export') {
        const body = await readJsonBody(req);
        const exported = cloudMgr.exportNodesJson({ includeKeys: body.includeKeys === true });
        sendJson(res, 200, { ok: true, exported });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/cloud/import') {
        const body = await readJsonBody(req);
        try {
          const out = cloudMgr.importNodesJson(body.json ?? body.nodes ?? body);
          syncEffectiveModel();
          sendJson(res, 200, { ok: true, imported: out.imported, cloud: out.status });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // ===================== THIRD-PARTY EXTERNAL REST / HTTP APIs =====================
      if (req.method === 'GET' && pathname === '/api/external-apis/status') {
        sendJson(res, 200, { ok: true, externalApis: extApiMgr.getStatus() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/external-apis/save') {
        const body = await readJsonBody(req);
        try {
          const saved = extApiMgr.saveApi(body || {});
          agent.refreshWorkspacePrompt();
          sendJson(res, 200, { ok: true, api: saved, externalApis: extApiMgr.getStatus() });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/external-apis/delete') {
        const body = await readJsonBody(req);
        extApiMgr.deleteApi(String(body.id || ''));
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, { ok: true, externalApis: extApiMgr.getStatus() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/external-apis/parse-curl') {
        const body = await readJsonBody(req);
        const parsed = parseCurlCommand(body.curl || body.input || '');
        if (!parsed) {
          sendJson(res, 400, { error: 'Не удалось разобрать команду cURL. Убедитесь, что в ней есть http(s) URL.' });
          return;
        }
        sendJson(res, 200, { ok: true, parsed });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/external-apis/test') {
        const body = await readJsonBody(req);
        try {
          const result = await extApiMgr.callApi({
            api: body.id || body.api || '',
            draft: body.draft || null,
            url: body.url || '',
            method: body.method || 'GET',
            reqPath: body.path || '',
            query: body.query || null,
            headers: body.headers || null,
            body: body.body !== undefined ? body.body : null,
            timeoutMs: body.timeoutMs || 15000,
          });
          sendJson(res, 200, {
            ok: true,
            result: {
              ok: result.ok,
              statusCode: result.statusCode,
              statusMessage: result.statusMessage,
              latencyMs: result.latencyMs,
              displayUrl: result.displayUrl,
              requestMethod: result.requestMethod,
              text: String(result.text || '').slice(0, 12000),
              json: result.json,
              truncated: result.truncated,
            },
            externalApis: extApiMgr.getStatus(),
          });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // ===================== LOCAL AI TURBO ACCELERATOR (8GB RAM / 10B BOOSTER) =====================
      if (req.method === 'GET' && pathname === '/api/turbo/status') {
        sendJson(res, 200, {
          ok: true,
          turbo: turboMgr.getStatus({
            currentModelName: activeModel?.name || '',
            currentModelSizeBytes: activeModel?.size || 0,
          }),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/turbo/config') {
        const body = await readJsonBody(req);
        turboMgr.updateConfig(body || {});
        agent.setLowRam(isLowRamMode());
        if (turboMgr.isEnabled() && activeModel && !agent.model?.isCloudVirtual) {
          const opt = turboMgr.getOptimalOllamaOptions({ num_ctx: agent.numCtx }, {
            modelName: activeModel.name,
            modelSizeBytes: activeModel.size || 0,
          });
          if (opt.num_ctx && opt.num_ctx < agent.numCtx) {
            agent.setNumCtx(opt.num_ctx);
          }
        }
        sendJson(res, 200, {
          ok: true,
          turbo: turboMgr.getStatus({
            currentModelName: activeModel?.name || '',
            currentModelSizeBytes: activeModel?.size || 0,
          }),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/turbo/apply-preset') {
        const body = await readJsonBody(req);
        turboMgr.applyPreset(String(body.preset || '8gb_10b_extreme'));
        agent.setLowRam(isLowRamMode());
        if (turboMgr.isEnabled() && activeModel && !agent.model?.isCloudVirtual) {
          const opt = turboMgr.getOptimalOllamaOptions({ num_ctx: agent.numCtx }, {
            modelName: activeModel.name,
            modelSizeBytes: activeModel.size || 0,
          });
          if (opt.num_ctx) agent.setNumCtx(opt.num_ctx);
        }
        sendJson(res, 200, {
          ok: true,
          turbo: turboMgr.getStatus({
            currentModelName: activeModel?.name || '',
            currentModelSizeBytes: activeModel?.size || 0,
          }),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/turbo/apply-env') {
        const body = await readJsonBody(req);
        try {
          const applied = turboMgr.applyOllamaEnvVars({
            persistToOs: body.persistToOs !== false,
            scriptDir: storageDir || null,
          });
          let restart = null;
          if (body.restartOllama === true) {
            restart = await turboMgr.restartOllamaWithTurboEnv(client);
            if (restart.online) {
              await refreshDiscovery({ autoStart: false }).catch(() => {});
            }
          }
          sendJson(res, 200, {
            ok: true,
            applied,
            restart,
            turbo: turboMgr.getStatus({
              currentModelName: activeModel?.name || '',
              currentModelSizeBytes: activeModel?.size || 0,
            }),
          });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/turbo/unload-models') {
        const out = await turboMgr.unloadAllLocalModels(client);
        sendJson(res, 200, {
          ok: true,
          ...out,
          turbo: turboMgr.getStatus({
            currentModelName: activeModel?.name || '',
            currentModelSizeBytes: activeModel?.size || 0,
          }),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/turbo/benchmark') {
        if (!client || !discovery.connected || !activeModel) {
          sendJson(res, 400, { error: 'Локальная Ollama не подключена или модель не выбрана.' });
          return;
        }
        try {
          const result = await turboMgr.benchmarkLocalModel(client, activeModel.name, activeModel.size || 0);
          sendJson(res, 200, {
            ok: true,
            benchmark: result,
            turbo: turboMgr.getStatus({
              currentModelName: activeModel?.name || '',
              currentModelSizeBytes: activeModel?.size || 0,
            }),
          });
        } catch (err) {
          sendJson(res, 500, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/turbo/create-modelfile') {
        if (!client || !discovery.connected || !activeModel) {
          sendJson(res, 400, { error: 'Локальная Ollama не подключена или модель не выбрана.' });
          return;
        }
        const body = await readJsonBody(req);
        try {
          const created = await turboMgr.createTurboModelfile(
            client,
            body.baseModel || activeModel.name,
            body.targetTag || null
          );
          // Refresh model list so new :turbo-8gb model appears immediately
          try {
            models = await client.listModels();
          } catch {}
          sendJson(res, 200, {
            ok: true,
            created,
            models,
            turbo: turboMgr.getStatus({
              currentModelName: activeModel?.name || '',
              currentModelSizeBytes: activeModel?.size || 0,
            }),
          });
        } catch (err) {
          sendJson(res, 500, { error: err.message });
        }
        return;
      }

      if (req.method === 'GET' && pathname === '/api/turbo/diagnose') {
        const diagnosis = await turboMgr.diagnoseLiveOllama(client, activeModel);
        sendJson(res, 200, {
          ok: true,
          diagnosis,
          turbo: turboMgr.getStatus({
            currentModelName: activeModel?.name || '',
            currentModelSizeBytes: activeModel?.size || 0,
          }),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/turbo/full-boost') {
        const body = await readJsonBody(req);
        try {
          const preset = body.offlineOnly === true ? 'privacy_local' : (body.preset || '8gb_10b_extreme');
          turboMgr.applyPreset(preset);
          if (typeof body.enableVulkan === 'boolean') {
            turboMgr.updateConfig({ enableVulkan: body.enableVulkan });
          } else if (turboMgr.hw.gpuVendor === 'amd_igpu' && body.autoVulkan !== false) {
            turboMgr.updateConfig({ enableVulkan: true });
          }
          agent.setLowRam(isLowRamMode());
          if (activeModel && !agent.model?.isCloudVirtual) {
            agent.setNumCtx(computeOptimalCtx(activeModel));
          }
          let unloaded = null;
          if (client && discovery.connected) {
            unloaded = await turboMgr.unloadAllLocalModels(client).catch(() => null);
          }
          const applied = turboMgr.applyOllamaEnvVars({
            persistToOs: body.persistToOs !== false,
            scriptDir: storageDir || null,
          });
          let restart = null;
          if (body.restartOllama !== false) {
            restart = await turboMgr.restartOllamaWithTurboEnv(client);
            if (restart.online) {
              await refreshDiscovery({ autoStart: false }).catch(() => {});
            }
          }
          const diagnosis = await turboMgr.diagnoseLiveOllama(client, activeModel);
          sendJson(res, 200, {
            ok: true,
            preset,
            unloaded,
            applied,
            restart,
            diagnosis,
            activeProtocol: agent.activeProtocol,
            numCtx: agent.numCtx,
            turbo: turboMgr.getStatus({
              currentModelName: activeModel?.name || '',
              currentModelSizeBytes: activeModel?.size || 0,
            }),
          });
        } catch (err) {
          sendJson(res, 500, { error: err.message });
        }
        return;
      }

      // ===================== 3-TIER RESOURCE ALLOCATOR (VRAM / RAM / SSD + CONTEXT EXPANDER) =====================
      if (req.method === 'GET' && pathname === '/api/resources/status') {
        const status = await resourceAlloc.getStatus({
          modelName: activeModel?.name || '',
          modelSizeBytes: activeModel?.size || 0,
          modelMaxContext: activeModel?.maxContext || 0,
          sessionId: activeSession?.id || 'default',
        });
        sendJson(res, 200, { ok: true, resources: status, numCtx: agent.numCtx });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/resources/plan') {
        const body = await readJsonBody(req);
        const plan = await resourceAlloc.computePlan({
          configPatch: body.config || body || {},
          modelName: body.modelName || activeModel?.name || '',
          modelSizeBytes: Number(body.modelSizeBytes) || activeModel?.size || 0,
          modelMaxContext: Number(body.modelMaxContext) || activeModel?.maxContext || 0,
        });
        sendJson(res, 200, { ok: true, plan });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/resources/config') {
        const body = await readJsonBody(req);
        resourceAlloc.updateConfig(body || {});
        // Sync KV/batch/Vulkan back to LocalTurbo so both drawers stay unified
        turboMgr.updateConfig({
          kvCacheType: resourceAlloc.config.kvCacheType,
          maxLocalCtx: resourceAlloc.config.targetNumCtx,
          numBatch: resourceAlloc.config.numBatch,
          numThread: resourceAlloc.config.numThread,
          numParallel: resourceAlloc.config.numParallel,
          maxLoadedModels: resourceAlloc.config.maxLoadedModels,
          keepAlive: resourceAlloc.config.keepAlive,
          enableVulkan: resourceAlloc.config.enableVulkan,
        });
        if (activeModel && !agent.model?.isCloudVirtual) {
          const nextCtx = computeOptimalCtx(activeModel);
          agent.setNumCtx(nextCtx);
          for (const s of sessions.values()) s.context.setNumCtx(nextCtx);
        }
        const status = await resourceAlloc.getStatus({
          modelName: activeModel?.name || '',
          modelSizeBytes: activeModel?.size || 0,
          modelMaxContext: activeModel?.maxContext || 0,
          sessionId: activeSession?.id || 'default',
        });
        sendJson(res, 200, {
          ok: true,
          resources: status,
          numCtx: agent.numCtx,
          contextUsage: activeSession.context.getUsageStats(),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/resources/preset') {
        const body = await readJsonBody(req);
        const status = await resourceAlloc.applyPreset(body.presetId || 'balanced', {
          modelName: activeModel?.name || '',
          modelSizeBytes: activeModel?.size || 0,
          modelMaxContext: activeModel?.maxContext || 0,
        });
        turboMgr.updateConfig({
          kvCacheType: resourceAlloc.config.kvCacheType,
          maxLocalCtx: resourceAlloc.config.targetNumCtx,
          numBatch: resourceAlloc.config.numBatch,
          numThread: resourceAlloc.config.numThread,
          numParallel: resourceAlloc.config.numParallel,
          maxLoadedModels: resourceAlloc.config.maxLoadedModels,
          keepAlive: resourceAlloc.config.keepAlive,
          enableVulkan: resourceAlloc.config.enableVulkan,
        });
        if (activeModel && !agent.model?.isCloudVirtual) {
          const nextCtx = computeOptimalCtx(activeModel);
          agent.setNumCtx(nextCtx);
          for (const s of sessions.values()) s.context.setNumCtx(nextCtx);
        }
        sendJson(res, 200, {
          ok: true,
          resources: status,
          numCtx: agent.numCtx,
          contextUsage: activeSession.context.getUsageStats(),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/resources/apply') {
        const body = await readJsonBody(req);
        try {
          if (body.config && typeof body.config === 'object') {
            resourceAlloc.updateConfig({ ...body.config, enabled: true });
          } else if (!resourceAlloc.config.enabled) {
            resourceAlloc.updateConfig({ enabled: true });
          }
          if (activeModel && !agent.model?.isCloudVirtual) {
            const nextCtx = computeOptimalCtx(activeModel);
            agent.setNumCtx(nextCtx);
            for (const s of sessions.values()) s.context.setNumCtx(nextCtx);
          }
          let unloaded = null;
          if (client && discovery.connected) {
            unloaded = await turboMgr.unloadAllLocalModels(client).catch(() => null);
          }
          const applied = turboMgr.applyOllamaEnvVars({
            persistToOs: body.persistToOs !== false,
            scriptDir: storageDir || null,
          });
          let restart = null;
          if (body.restartOllama === true) {
            restart = await turboMgr.restartOllamaWithTurboEnv(client);
            if (restart.online) {
              await refreshDiscovery({ autoStart: false }).catch(() => {});
            }
          }
          const status = await resourceAlloc.getStatus({
            modelName: activeModel?.name || '',
            modelSizeBytes: activeModel?.size || 0,
            modelMaxContext: activeModel?.maxContext || 0,
            sessionId: activeSession?.id || 'default',
          });
          sendJson(res, 200, {
            ok: true,
            applied,
            unloaded,
            restart,
            resources: status,
            numCtx: agent.numCtx,
            contextUsage: activeSession.context.getUsageStats(),
          });
        } catch (err) {
          sendJson(res, 500, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/resources/ssd-benchmark') {
        const body = await readJsonBody(req);
        try {
          const bench = resourceAlloc.runSsdBenchmark({ sizeMb: Number(body.sizeMb) || 16 });
          const status = await resourceAlloc.getStatus({
            modelName: activeModel?.name || '',
            modelSizeBytes: activeModel?.size || 0,
            modelMaxContext: activeModel?.maxContext || 0,
            sessionId: activeSession?.id || 'default',
          });
          sendJson(res, 200, { ok: true, benchmark: bench, resources: status });
        } catch (err) {
          sendJson(res, 500, { error: err.message });
        }
        return;
      }

      if (req.method === 'POST' && pathname === '/api/resources/ssd-clear') {
        const cleared = resourceAlloc.ssdTier.clearAll();
        const status = await resourceAlloc.getStatus({
          modelName: activeModel?.name || '',
          modelSizeBytes: activeModel?.size || 0,
          modelMaxContext: activeModel?.maxContext || 0,
          sessionId: activeSession?.id || 'default',
        });
        sendJson(res, 200, { ok: true, cleared, resources: status, contextUsage: activeSession.context.getUsageStats() });
        return;
      }

      // GET /api/imagegen/file/:id — serve generated PNG safely
      if (req.method === 'GET' && pathname.startsWith('/api/imagegen/file/')) {
        const imgId = decodeURIComponent(pathname.slice('/api/imagegen/file/'.length));
        const imgPath = imgGen.getGeneratedImagePath(imgId);
        if (!imgPath || !fs.existsSync(imgPath)) {
          sendJson(res, 404, { error: 'Изображение не найдено.' });
          return;
        }
        const buf = await fsp.readFile(imgPath);
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Content-Length': buf.length,
          'Cache-Control': 'private, max-age=300',
        });
        res.end(buf);
        return;
      }

      // GET /api/imagegen/status
      if (req.method === 'GET' && pathname === '/api/imagegen/status') {
        const st = await imgGen.getStatus();
        st.gallery = (st.gallery || []).map((g) => ({
          ...g,
          imageUrl: `/api/imagegen/file/${encodeURIComponent(g.id)}?token=${sessionToken}`,
        }));
        sendJson(res, 200, { ok: true, imageGen: st });
        return;
      }

      // GET /api/imagegen/hardware — detect CPU, RAM, all GPUs & recommended resource profile
      if (req.method === 'GET' && pathname === '/api/imagegen/hardware') {
        const hardware = await imgGen.detectHardwareProfile();
        sendJson(res, 200, { ok: true, hardware, settings: imgGen.getSettings() });
        return;
      }

      // POST /api/imagegen/settings — save engine choice & CPU/RAM/VRAM resource sliders
      if (req.method === 'POST' && pathname === '/api/imagegen/settings') {
        const body = await readJsonBody(req);
        const settings = imgGen.saveSettings(body || {});
        const st = await imgGen.getStatus();
        st.gallery = (st.gallery || []).map((g) => ({
          ...g,
          imageUrl: `/api/imagegen/file/${encodeURIComponent(g.id)}?token=${sessionToken}`,
        }));
        sendJson(res, 200, { ok: true, settings, imageGen: st });
        return;
      }

      // POST /api/imagegen/auto-config — 1-click auto-tune sliders & backend for user's PC hardware
      if (req.method === 'POST' && pathname === '/api/imagegen/auto-config') {
        const out = await imgGen.applyHardwareAutoConfig();
        const st = await imgGen.getStatus();
        st.gallery = (st.gallery || []).map((g) => ({
          ...g,
          imageUrl: `/api/imagegen/file/${encodeURIComponent(g.id)}?token=${sessionToken}`,
        }));
        sendJson(res, 200, { ok: true, ...out, imageGen: st });
        return;
      }

      // POST /api/imagegen/install-engine — SSE download & extract stable-diffusion.cpp
      if (req.method === 'POST' && pathname === '/api/imagegen/install-engine') {
        const body = await readJsonBody(req);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        const ctrl = new AbortController();
        req.on('close', () => { if (!res.writableEnded) ctrl.abort(); });
        try {
          const out = await imgGen.installSdCppEngine({
            variant: body.variant || body.backend || 'vulkan',
            onProgress: (ev) => sendSse(res, 'progress', ev),
            signal: ctrl.signal,
          });
          sendSse(res, 'done', out);
        } catch (err) {
          sendSse(res, 'error', { message: err.message });
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      // POST /api/imagegen/download-model — SSE download .safetensors / .ckpt / .gguf
      if (req.method === 'POST' && pathname === '/api/imagegen/download-model') {
        const body = await readJsonBody(req);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        const ctrl = new AbortController();
        req.on('close', () => { if (!res.writableEnded) ctrl.abort(); });
        try {
          const out = await imgGen.downloadModel({
            id: body.id || null,
            url: body.url || null,
            filename: body.filename || null,
            onProgress: (ev) => sendSse(res, 'progress', ev),
            signal: ctrl.signal,
          });
          sendSse(res, 'done', out);
        } catch (err) {
          sendSse(res, 'error', { message: err.message });
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      // DELETE /api/imagegen/file/:id — delete a single generated image
      if (req.method === 'DELETE' && pathname.startsWith('/api/imagegen/file/')) {
        const imgId = decodeURIComponent(pathname.slice('/api/imagegen/file/'.length));
        try {
          const out = await imgGen.deleteGeneratedImage(imgId);
          const st = await imgGen.getStatus();
          st.gallery = (st.gallery || []).map((g) => ({
            ...g,
            imageUrl: `/api/imagegen/file/${encodeURIComponent(g.id)}?token=${sessionToken}`,
          }));
          sendJson(res, 200, { ...out, imageGen: st });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // POST /api/imagegen/delete-model
      if (req.method === 'POST' && pathname === '/api/imagegen/delete-model') {
        const body = await readJsonBody(req);
        const out = await imgGen.deleteModel(body.filename);
        sendJson(res, 200, out);
        return;
      }

      // POST /api/imagegen/delete-image — delete one generated image ({ id }) or clear entire gallery ({ all: true })
      if (req.method === 'POST' && pathname === '/api/imagegen/delete-image') {
        const body = await readJsonBody(req);
        try {
          const out = body.all
            ? await imgGen.clearGeneratedImages()
            : await imgGen.deleteGeneratedImage(body.id);
          const st = await imgGen.getStatus();
          st.gallery = (st.gallery || []).map((g) => ({
            ...g,
            imageUrl: `/api/imagegen/file/${encodeURIComponent(g.id)}?token=${sessionToken}`,
          }));
          sendJson(res, 200, { ...out, imageGen: st });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // POST /api/imagegen/generate — SSE local image generation
      if (req.method === 'POST' && pathname === '/api/imagegen/generate') {
        const body = await readJsonBody(req);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        const ctrl = new AbortController();
        req.on('close', () => { if (!res.writableEnded) ctrl.abort(); });
        try {
          const out = await imgGen.generateImage({
            prompt: body.prompt,
            negativePrompt: body.negativePrompt,
            modelFile: body.modelFile || body.model || null,
            width: body.width,
            height: body.height,
            steps: body.steps,
            cfg: body.cfg ?? body.cfgScale,
            seed: body.seed,
            settingsOverride: body.settings && typeof body.settings === 'object' ? body.settings : null,
            onBeforeGpuGen: async () => {
              if (!client || typeof client.listRunningModels !== 'function') return;
              const running = await client.listRunningModels().catch(() => []);
              for (const rm of running) {
                const name = rm.name || rm.model;
                if (name) await client.unloadModel(name).catch(() => {});
              }
            },
            onProgress: (ev) => sendSse(res, 'progress', ev),
            signal: ctrl.signal,
          });
          out.imageUrl = `/api/imagegen/file/${encodeURIComponent(out.id)}?token=${sessionToken}`;
          sendSse(res, 'done', out);
        } catch (err) {
          sendSse(res, 'error', { message: err.message, diagnosis: err.diagnosis || null });
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      // POST /api/imagegen/attach — attach a generated image directly to chat composer
      if (req.method === 'POST' && pathname === '/api/imagegen/attach') {
        const body = await readJsonBody(req);
        const imgPath = imgGen.getGeneratedImagePath(body.id);
        if (!imgPath || !fs.existsSync(imgPath)) {
          sendJson(res, 404, { error: 'Сгенерированное изображение не найдено.' });
          return;
        }
        const processed = await processDiskFile(imgPath);
        const clientView = storeAttachment(processed);
        sendJson(res, 200, {
          ok: true,
          attachment: {
            ...clientView,
            previewDataUrl:
              processed.kind === 'image' && processed.base64
                ? `data:${processed.mimeType || 'image/png'};base64,${processed.base64}`
                : null,
          },
        });
        return;
      }

      // GET /api/browser/shot/:id — serve browser screenshot PNG safely
      if (req.method === 'GET' && pathname.startsWith('/api/browser/shot/')) {
        const shotId = decodeURIComponent(pathname.slice('/api/browser/shot/'.length));
        const shotPath = tools.browser?.getShotPath(shotId);
        if (!shotPath || !fs.existsSync(shotPath)) {
          sendJson(res, 404, { error: 'Скриншот не найден.' });
          return;
        }
        const buf = await fsp.readFile(shotPath);
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Content-Length': buf.length,
          'Cache-Control': 'private, max-age=300',
        });
        res.end(buf);
        return;
      }

      // GET /api/browser/status
      if (req.method === 'GET' && pathname === '/api/browser/status') {
        const st = await tools.getBrowser().getStatus();
        if (st.lastScreenshot?.id) {
          st.lastScreenshot.imageUrl = `/api/browser/shot/${encodeURIComponent(st.lastScreenshot.id)}?token=${sessionToken}`;
        }
        sendJson(res, 200, { ok: true, browser: st });
        return;
      }

      // POST /api/browser/action — direct controls from Browser Drawer
      if (req.method === 'POST' && pathname === '/api/browser/action') {
        const body = await readJsonBody(req);
        const br = tools.getBrowser();
        if (body.action === 'set_headless') {
          await br.setHeadless(Boolean(body.headless));
          const st = await br.getStatus();
          if (st.lastScreenshot?.id) {
            st.lastScreenshot.imageUrl = `/api/browser/shot/${encodeURIComponent(st.lastScreenshot.id)}?token=${sessionToken}`;
          }
          sendJson(res, 200, { ok: true, browser: st });
          return;
        }
        const execRes = await br.execute(body.action || 'snapshot', body, {
          resolvePath: (p) => permissions.resolveTargetPath(p),
        });
        // Auto-refresh screenshot preview in CDP mode after user-triggered navigation from drawer
        if (execRes.ok && br.mode === 'cdp' && ['open', 'search', 'back', 'forward', 'reload', 'new_tab', 'switch_tab'].includes(execRes.action)) {
          await br.execute('screenshot', {}).catch(() => {});
        }
        const st = await br.getStatus();
        if (st.lastScreenshot?.id) {
          st.lastScreenshot.imageUrl = `/api/browser/shot/${encodeURIComponent(st.lastScreenshot.id)}?token=${sessionToken}`;
        }
        const { imageBase64: _img, ...cleanRes } = execRes;
        sendJson(res, 200, { ok: execRes.ok, result: cleanRes, browser: st });
        return;
      }

      // POST /api/browser/attach-shot — capture/attach current browser screenshot directly to chat composer
      if (req.method === 'POST' && pathname === '/api/browser/attach-shot') {
        const br = tools.getBrowser();
        let shotPath = br.lastScreenshot?.path || null;
        if (!shotPath || !fs.existsSync(shotPath)) {
          const cap = await br.execute('screenshot', {});
          if (!cap.ok || !cap.path) {
            sendJson(res, 400, { error: cap.error || 'Не удалось сделать скриншот браузера.' });
            return;
          }
          shotPath = cap.path;
        }
        const processed = await processDiskFile(shotPath);
        const clientView = storeAttachment(processed);
        sendJson(res, 200, {
          ok: true,
          attachment: {
            ...clientView,
            previewDataUrl:
              processed.kind === 'image' && processed.base64
                ? `data:${processed.mimeType || 'image/png'};base64,${processed.base64}`
                : null,
          },
        });
        return;
      }

      // ==================== GITHUB PROJECTS & GIT CONTROL API ====================

      // GET /api/github/status
      if (req.method === 'GET' && pathname === '/api/github/status') {
        const st = await ghMgr.getStatus(permissions.workspaceDir);
        sendJson(res, 200, { ok: true, github: st });
        return;
      }

      // POST /api/github/auth — connect via PAT token or auto-detect `gh auth token`
      if (req.method === 'POST' && pathname === '/api/github/auth') {
        const body = await readJsonBody(req);
        try {
          const out = body.fromGhCli
            ? await ghMgr.connectFromGhCli()
            : await ghMgr.connectWithToken(body.token);
          const st = await ghMgr.getStatus(permissions.workspaceDir);
          sendJson(res, 200, { ok: true, user: out.user, github: st });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // POST /api/github/logout
      if (req.method === 'POST' && pathname === '/api/github/logout') {
        await ghMgr.disconnectAccount();
        const st = await ghMgr.getStatus(permissions.workspaceDir);
        sendJson(res, 200, { ok: true, github: st });
        return;
      }

      // GET /api/github/repos
      if (req.method === 'GET' && pathname === '/api/github/repos') {
        try {
          const q = parsed.searchParams.get('q') || '';
          const repos = await ghMgr.listRepos({ query: q });
          sendJson(res, 200, { ok: true, repos });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // POST /api/github/connect — clone/attach repo and switch active workspaceDir to it
      if (req.method === 'POST' && pathname === '/api/github/connect') {
        const body = await readJsonBody(req);
        try {
          const resConn = await ghMgr.connectRepo({
            repo: body.repo,
            cloneUrl: body.cloneUrl || null,
            targetDir: body.targetDir || null,
            branch: body.branch || null,
          });
          if (body.switchWorkspace !== false && resConn.project?.localPath) {
            permissions.setWorkspaceDir(resConn.project.localPath);
            agent.refreshWorkspacePrompt();
          }
          const st = await ghMgr.getStatus(permissions.workspaceDir);
          sendJson(res, 200, {
            ok: true,
            project: resConn.project,
            alreadyExisted: resConn.alreadyExisted,
            workspaceDir: permissions.workspaceDir,
            github: st,
          });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // POST /api/github/switch — switch workspace to an already connected local project
      if (req.method === 'POST' && pathname === '/api/github/switch') {
        const body = await readJsonBody(req);
        const target = String(body.localPath || '').trim();
        if (!target || !fs.existsSync(target)) {
          sendJson(res, 404, { error: 'Локальная папка проекта не найдена.' });
          return;
        }
        permissions.setWorkspaceDir(path.resolve(target));
        agent.refreshWorkspacePrompt();
        const st = await ghMgr.getStatus(permissions.workspaceDir);
        sendJson(res, 200, { ok: true, workspaceDir: permissions.workspaceDir, github: st });
        return;
      }

      // POST /api/github/disconnect — remove project from saved list (files on disk stay intact)
      if (req.method === 'POST' && pathname === '/api/github/disconnect') {
        const body = await readJsonBody(req);
        await ghMgr.disconnectProject(body.target || body.fullName || body.localPath);
        const st = await ghMgr.getStatus(permissions.workspaceDir);
        sendJson(res, 200, { ok: true, github: st });
        return;
      }

      // POST /api/github/create-repo — create new GitHub repository and clone/open it
      if (req.method === 'POST' && pathname === '/api/github/create-repo') {
        const body = await readJsonBody(req);
        try {
          const out = await ghMgr.createRepo({
            name: body.name,
            description: body.description || '',
            isPrivate: body.isPrivate !== false,
            autoInit: body.autoInit !== false,
            connect: body.connect !== false,
          });
          if (out.connected?.localPath) {
            permissions.setWorkspaceDir(out.connected.localPath);
            agent.refreshWorkspacePrompt();
          }
          const st = await ghMgr.getStatus(permissions.workspaceDir);
          sendJson(res, 200, { ok: true, ...out, workspaceDir: permissions.workspaceDir, github: st });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // POST /api/github/git — local Git actions (diff, checkout, create_branch, commit, push, pull)
      if (req.method === 'POST' && pathname === '/api/github/git') {
        const body = await readJsonBody(req);
        const act = String(body.action || '').toLowerCase();
        const dir = permissions.workspaceDir;
        try {
          let result = null;
          if (act === 'diff') {
            result = { ok: true, diff: await ghMgr.getDiff(dir, { staged: Boolean(body.staged) }) };
          } else if (act === 'checkout' || act === 'create_branch') {
            result = await ghMgr.checkoutBranch(dir, body.branch, { create: act === 'create_branch' });
          } else if (act === 'commit') {
            result = await ghMgr.commitChanges(dir, {
              message: body.message,
              files: Array.isArray(body.files) ? body.files : null,
              push: Boolean(body.push),
            });
          } else if (act === 'push') {
            result = await ghMgr.pushRepo(dir, { branch: body.branch || null });
          } else if (act === 'pull') {
            result = await ghMgr.pullRepo(dir, { branch: body.branch || null });
          } else {
            sendJson(res, 400, { error: `Неизвестное Git-действие: ${act}` });
            return;
          }
          const st = await ghMgr.getStatus(dir);
          sendJson(res, 200, { ok: true, result, github: st });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // GET /api/github/details — Issues, Pull Requests & GitHub Actions CI for current repo
      if (req.method === 'GET' && pathname === '/api/github/details') {
        const repoParam = parsed.searchParams.get('repo') || null;
        const dir = permissions.workspaceDir;
        const [issuesRes, prsRes, runsRes] = await Promise.allSettled([
          ghMgr.listIssues(dir, { repo: repoParam }),
          ghMgr.listPullRequests(dir, { repo: repoParam }),
          ghMgr.listWorkflowRuns(dir, { repo: repoParam }),
        ]);
        sendJson(res, 200, {
          ok: true,
          issues: issuesRes.status === 'fulfilled' ? issuesRes.value : [],
          issuesError: issuesRes.status === 'rejected' ? issuesRes.reason?.message : null,
          prs: prsRes.status === 'fulfilled' ? prsRes.value : [],
          prsError: prsRes.status === 'rejected' ? prsRes.reason?.message : null,
          runs: runsRes.status === 'fulfilled' ? runsRes.value : [],
          runsError: runsRes.status === 'rejected' ? runsRes.reason?.message : null,
        });
        return;
      }

      // POST /api/github/issue — create or close GitHub Issue
      if (req.method === 'POST' && pathname === '/api/github/issue') {
        const body = await readJsonBody(req);
        try {
          const out =
            body.action === 'close'
              ? await ghMgr.closeIssue(permissions.workspaceDir, { repo: body.repo || null, number: body.number })
              : await ghMgr.createIssue(permissions.workspaceDir, {
                  repo: body.repo || null,
                  title: body.title,
                  body: body.body || '',
                  labels: Array.isArray(body.labels) ? body.labels : [],
                });
          sendJson(res, 200, { ok: true, issue: out });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // POST /api/github/pr — create or merge Pull Request
      if (req.method === 'POST' && pathname === '/api/github/pr') {
        const body = await readJsonBody(req);
        try {
          const out =
            body.action === 'merge'
              ? await ghMgr.mergePullRequest(permissions.workspaceDir, {
                  repo: body.repo || null,
                  number: body.number,
                  method: body.method || 'merge',
                })
              : await ghMgr.createPullRequest(permissions.workspaceDir, {
                  repo: body.repo || null,
                  title: body.title,
                  body: body.body || '',
                  head: body.head || null,
                  base: body.base || 'main',
                });
          sendJson(res, 200, { ok: true, pr: out });
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // GET /api/voice/status — Jarvis voice config, system TTS voices & offline whisper.cpp status
      if (req.method === 'GET' && pathname === '/api/voice/status') {
        const st = await voiceMgr.getStatus();
        sendJson(res, 200, { ok: true, voice: st });
        return;
      }

      // POST /api/voice/config — save Jarvis voice preferences
      if (req.method === 'POST' && pathname === '/api/voice/config') {
        const body = await readJsonBody(req);
        const saved = await voiceMgr.saveConfig(body || {});
        sendJson(res, 200, { ok: true, config: saved });
        return;
      }

      // POST /api/voice/speak — offline OS-native TTS (Windows SAPI / macOS say / espeak-ng) returning WAV audio
      if (req.method === 'POST' && pathname === '/api/voice/speak') {
        const body = await readJsonBody(req);
        try {
          const out = await voiceMgr.synthesizeWav(body.text || '', {
            voiceName: body.voiceName || null,
            rate: body.rate || null,
            lang: body.lang || null,
          });
          res.writeHead(200, {
            'Content-Type': 'audio/wav',
            'Content-Length': out.wav.length,
            'Cache-Control': 'no-store',
          });
          res.end(out.wav);
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // POST /api/voice/transcribe — offline local STT via whisper.cpp (accepts base64 PCM WAV)
      if (req.method === 'POST' && pathname === '/api/voice/transcribe') {
        const body = await readJsonBody(req, 32 * 1024 * 1024);
        try {
          const wavBuf = Buffer.from(String(body.wavBase64 || ''), 'base64');
          const out = await voiceMgr.transcribeWavBuffer(wavBuf, {
            lang: body.lang || null,
            modelId: body.modelId || null,
          });
          sendJson(res, 200, out);
        } catch (err) {
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      // POST /api/voice/whisper/install — one-click download of whisper.cpp offline STT binary (SSE)
      if (req.method === 'POST' && pathname === '/api/voice/whisper/install') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        try {
          const out = await voiceMgr.installWhisperEngine((p) => sendSse(res, 'progress', p));
          const st = await voiceMgr.getStatus();
          sendSse(res, 'done', { ok: true, result: out, voice: st });
        } catch (err) {
          sendSse(res, 'error', { message: err.message });
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      // POST /api/voice/whisper/download — download ggml-*.bin Whisper model (SSE)
      if (req.method === 'POST' && pathname === '/api/voice/whisper/download') {
        const body = await readJsonBody(req);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        try {
          const out = await voiceMgr.downloadWhisperModel(body.modelId || 'ggml-tiny.bin', (p) =>
            sendSse(res, 'progress', p)
          );
          const st = await voiceMgr.getStatus();
          sendSse(res, 'done', { ok: true, result: out, voice: st });
        } catch (err) {
          sendSse(res, 'error', { message: err.message });
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      // GET /api/state
      if (req.method === 'GET' && pathname === '/api/state') {
        const br = tools.browser;
        const browserSummary = {
          running: Boolean(br && br.isRunning()),
          mode: br ? br.mode : 'idle',
          headless: br ? br.headless : false,
          url: br ? br.currentUrl : '',
          title: br ? br.currentTitle : '',
        };
        const ghRepoInfo = await ghMgr.inspectLocalRepo(permissions.workspaceDir).catch(() => ({ isGitRepo: false }));
        const githubSummary = {
          authenticated: ghMgr.hasToken(),
          user: ghMgr.state.user,
          connectedCount: ghMgr.state.connectedRepos.length,
          isGitRepo: Boolean(ghRepoInfo.isGitRepo),
          repo: ghRepoInfo.githubRepo || null,
          branch: ghRepoInfo.branch || '',
          changesCount: ghRepoInfo.files?.length || 0,
        };
        sendJson(res, 200, {
          version,
          connected: Boolean(discovery.connected),
          ollamaUrl: discovery.url || null,
          models,
          recommendedModels: RECOMMENDED_MODELS,
          modelCatalog: MODEL_LIBRARY,
          modelCategories: MODEL_CATEGORIES,
          imageGenCatalog: IMAGE_GEN_MODELS,
          activeModel: agent.model,
          permissionMode: permissions.mode,
          permissionMeta: permissions.getModeMeta(),
          permissionConfirmed,
          workspaceDir: permissions.workspaceDir,
          systemPaths: permissions.getSystemPaths(),
          protocol: agent.requestedProtocol,
          activeProtocol: agent.activeProtocol,
          mode: agent.mode,
          numCtx: agent.numCtx,
          contextMemoryWarning: shouldShowContextMemoryWarning(agent.model, agent.numCtx),
          think: agent.think,
          autoResetOnLoop: agent.autoResetOnLoop,
          generationOptions: agent.generationOptions,
          activePersonaId: agent.persona?.id || 'default',
          personas: store.listPersonas(),
          memoryEnabled: store.isMemoryEnabled(),
          memoryCount: store.listMemories().length,
          prompts: store.listPrompts(),
          arenaStats: store.getArenaStats(),
          undoCount: undo.getHistory().length,
          undoHistory: undo.getHistory().slice(-15).reverse().map((u) => ({
            id: u.id,
            ts: u.ts,
            action: u.action,
            filePath: u.filePath,
          })),
          contextUsage: activeSession.context.getUsageStats(),
          sessions: serializeSessions(),
          activeSessionId: activeSession.id,
          activeMessages: activeSession.messages,
          browser: browserSummary,
          github: githubSummary,
          voice: voiceMgr.config,
          mcp: mcpMgr.getStatus(),
          cloud: cloudMgr.getStatus(),
          externalApis: extApiMgr.getStatus(),
          resources: await resourceAlloc.getStatus({
            modelName: activeModel?.name || '',
            modelSizeBytes: activeModel?.size || 0,
            modelMaxContext: activeModel?.maxContext || 0,
            sessionId: activeSession?.id || 'default',
          }),
          localTurbo: turboMgr.getStatus({
            currentModelName: activeModel?.name || '',
            currentModelSizeBytes: activeModel?.size || 0,
          }),
          canServe: cloudMgr.canServe(discovery.connected, activeModel),
        });
        return;
      }

      // POST /api/sessions — create new session tab
      if (req.method === 'POST' && pathname === '/api/sessions') {
        const body = await readJsonBody(req);
        const created = createSession(body.title || null);
        switchToSession(created.id);
        persistSessions();
        sendJson(res, 200, {
          ok: true,
          session: { id: created.id, title: created.title },
          sessions: serializeSessions(),
          activeSessionId: activeSession.id,
          activeMessages: activeSession.messages,
          contextUsage: activeSession.context.getUsageStats(),
        });
        return;
      }

      // POST /api/sessions/select — switch active session tab
      if (req.method === 'POST' && pathname === '/api/sessions/select') {
        const body = await readJsonBody(req);
        const target = switchToSession(body.sessionId);
        if (!target) {
          sendJson(res, 404, { error: 'Сессия не найдена.' });
          return;
        }
        sendJson(res, 200, {
          ok: true,
          activeSessionId: activeSession.id,
          activeMessages: activeSession.messages,
          contextUsage: activeSession.context.getUsageStats(),
          sessions: serializeSessions(),
        });
        return;
      }

      // POST /api/sessions/rename
      if (req.method === 'POST' && pathname === '/api/sessions/rename') {
        const body = await readJsonBody(req);
        const s = sessions.get(body.sessionId);
        if (s && typeof body.title === 'string' && body.title.trim()) {
          s.title = body.title.trim().slice(0, 48);
          s.updatedAt = new Date().toISOString();
          persistSessions();
        }
        sendJson(res, 200, { ok: true, sessions: serializeSessions() });
        return;
      }

      // POST /api/sessions/duplicate — fork/clone a session with full history
      if (req.method === 'POST' && pathname === '/api/sessions/duplicate') {
        const body = await readJsonBody(req);
        const src = sessions.get(body.sessionId) || activeSession;
        const cloned = createSession(`${src.title} (копия)`.slice(0, 48), {
          messages: JSON.parse(JSON.stringify(src.messages || [])),
          history: src.context.exportHistory(),
          personaId: src.personaId,
        });
        switchToSession(cloned.id);
        persistSessions();
        sendJson(res, 200, {
          ok: true,
          session: { id: cloned.id, title: cloned.title },
          sessions: serializeSessions(),
          activeSessionId: activeSession.id,
          activeMessages: activeSession.messages,
          contextUsage: activeSession.context.getUsageStats(),
        });
        return;
      }

      // POST /api/sessions/truncate — trim conversation from messageIndex (for edit / regenerate)
      if (req.method === 'POST' && pathname === '/api/sessions/truncate') {
        const body = await readJsonBody(req);
        const target = (body.sessionId && sessions.get(body.sessionId)) || activeSession;
        const idx = Math.max(0, Math.min(target.messages.length, Number(body.messageIndex) || 0));

        // Count how many user messages appear BEFORE `idx` so ContextManager trims synchronously
        let userTurnsBefore = 0;
        for (let i = 0; i < idx; i++) {
          if (target.messages[i]?.role === 'user') userTurnsBefore++;
        }
        target.messages = target.messages.slice(0, idx);
        target.context.truncateBeforeUserTurn(userTurnsBefore);
        target.updatedAt = new Date().toISOString();
        persistSessions();

        sendJson(res, 200, {
          ok: true,
          activeSessionId: target.id,
          activeMessages: target.messages,
          contextUsage: target.context.getUsageStats(),
          sessions: serializeSessions(),
        });
        return;
      }

      // GET /api/sessions/export?sessionId=...&format=md|json|html
      if (req.method === 'GET' && pathname === '/api/sessions/export') {
        const sid = parsed.searchParams.get('sessionId') || activeSession.id;
        const fmt = parsed.searchParams.get('format') || 'md';
        const target = sessions.get(sid) || activeSession;
        const exported = exportSessionContent(target, fmt);
        const utf8Name = (target.title || 'session')
          .replace(/[^\p{L}\p{N}_-]+/gu, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 40) || 'ollamacode_chat';
        const asciiName = utf8Name.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'ollamacode_chat';
        const buf = Buffer.from(exported.content, 'utf8');
        res.writeHead(200, {
          'Content-Type': exported.mime,
          'Content-Length': buf.length,
          'Content-Disposition': `attachment; filename="${asciiName}.${exported.ext}"; filename*=UTF-8''${encodeURIComponent(`${utf8Name}.${exported.ext}`)}`,
          'Cache-Control': 'no-store',
        });
        res.end(buf);
        return;
      }

      // POST /api/sessions/delete — close a tab
      if (req.method === 'POST' && pathname === '/api/sessions/delete') {
        const body = await readJsonBody(req);
        if (sessions.has(body.sessionId)) {
          sessions.delete(body.sessionId);
        }
        if (sessions.size === 0) {
          const fresh = createSession('Сессия');
          switchToSession(fresh.id);
        } else if (activeSession.id === body.sessionId) {
          const next = Array.from(sessions.values())[sessions.size - 1];
          switchToSession(next.id);
        }
        persistSessions();
        sendJson(res, 200, {
          ok: true,
          sessions: serializeSessions(),
          activeSessionId: activeSession.id,
          activeMessages: activeSession.messages,
          contextUsage: activeSession.context.getUsageStats(),
        });
        return;
      }

      // POST /api/compact — manually compact active session context now
      if (req.method === 'POST' && pathname === '/api/compact') {
        const body = await readJsonBody(req);
        const keep = Math.max(2, Math.min(20, Number(body.keepRecent) || 6));
        const resCompact = activeSession.context.compact(keep);
        persistSessions();
        sendJson(res, 200, {
          ok: true,
          ...resCompact,
          contextUsage: activeSession.context.getUsageStats(),
        });
        return;
      }

      // ===================== LONG-TERM AI MEMORY API =====================
      if (req.method === 'GET' && pathname === '/api/memory') {
        const q = parsed.searchParams.get('q') || '';
        sendJson(res, 200, {
          ok: true,
          enabled: store.isMemoryEnabled(),
          items: q ? store.searchMemories(q) : store.listMemories(),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/memory') {
        const body = await readJsonBody(req);
        const added = store.addMemory({
          text: body.text,
          category: body.category || 'general',
          source: 'user',
        });
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, {
          ok: true,
          item: added.item,
          duplicate: added.duplicate,
          items: store.listMemories(),
          memoryCount: store.listMemories().length,
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/memory/toggle') {
        const body = await readJsonBody(req);
        const enabled = store.setMemoryEnabled(Boolean(body.enabled));
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, { ok: true, enabled });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/memory/clear') {
        const count = store.clearMemories();
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, { ok: true, count, items: [], memoryCount: 0 });
        return;
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/memory/')) {
        const id = decodeURIComponent(pathname.slice('/api/memory/'.length));
        const deleted = store.deleteMemory(id);
        if (deleted) agent.refreshWorkspacePrompt();
        sendJson(res, deleted ? 200 : 404, {
          ok: deleted,
          items: store.listMemories(),
          memoryCount: store.listMemories().length,
          ...(deleted ? {} : { error: 'Запись памяти не найдена.' }),
        });
        return;
      }

      // ===================== PERSONAS STUDIO API =====================
      if (req.method === 'GET' && pathname === '/api/personas') {
        sendJson(res, 200, {
          ok: true,
          activePersonaId: agent.persona?.id || 'default',
          personas: store.listPersonas(),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/personas') {
        const body = await readJsonBody(req);
        const saved = store.saveCustomPersona(body || {});
        if (body.activate) {
          store.selectPersona(saved.id);
          agent.setPersona(saved);
          activeSession.personaId = saved.id;
          persistSessions();
        }
        sendJson(res, 200, {
          ok: true,
          persona: saved,
          activePersonaId: agent.persona?.id || 'default',
          personas: store.listPersonas(),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/personas/select') {
        const body = await readJsonBody(req);
        const picked = store.selectPersona(body.id || 'default');
        agent.setPersona(picked);
        activeSession.personaId = picked.id;
        persistSessions();
        sendJson(res, 200, {
          ok: true,
          persona: picked,
          activePersonaId: picked.id,
          personas: store.listPersonas(),
        });
        return;
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/personas/')) {
        const id = decodeURIComponent(pathname.slice('/api/personas/'.length));
        const deleted = store.deleteCustomPersona(id);
        if (agent.persona?.id === id) {
          agent.setPersona(store.getActivePersona());
        }
        sendJson(res, deleted ? 200 : 404, {
          ok: deleted,
          activePersonaId: agent.persona?.id || 'default',
          personas: store.listPersonas(),
          ...(deleted ? {} : { error: 'Персона не найдена.' }),
        });
        return;
      }

      // ===================== QUICK PROMPTS / MACROS API =====================
      if (req.method === 'GET' && pathname === '/api/prompts') {
        sendJson(res, 200, { ok: true, prompts: store.listPrompts() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/prompts') {
        const body = await readJsonBody(req);
        const item = store.addPrompt(body || {});
        sendJson(res, 200, { ok: true, prompt: item, prompts: store.listPrompts() });
        return;
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/prompts/')) {
        const id = decodeURIComponent(pathname.slice('/api/prompts/'.length));
        const deleted = store.deletePrompt(id);
        sendJson(res, deleted ? 200 : 404, {
          ok: deleted,
          prompts: store.listPrompts(),
          ...(deleted ? {} : { error: 'Шаблон не найден.' }),
        });
        return;
      }

      // ===================== MODEL ARENA (2-MODEL SIDE-BY-SIDE BATTLE) =====================
      if (req.method === 'GET' && pathname === '/api/arena/stats') {
        sendJson(res, 200, { ok: true, stats: store.getArenaStats() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/arena/vote') {
        const body = await readJsonBody(req);
        const stats = store.recordArenaVote(body || {});
        sendJson(res, 200, { ok: true, stats });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/arena/stream') {
        const body = await readJsonBody(req);
        if (!discovery.connected || !client) {
          sendJson(res, 503, { error: 'Ollama не подключена.' });
          return;
        }
        const modelA = String(body.modelA || '').trim();
        const modelB = String(body.modelB || '').trim();
        const prompt = String(body.prompt || '').trim();
        const systemPrompt =
          String(body.systemPrompt || '').trim() ||
          'Отвечай точно, наглядно и по делу на языке пользователя.';

        if (!modelA || !modelB) {
          sendJson(res, 400, { error: 'Выберите две модели для сравнения на Арене.' });
          return;
        }
        if (!prompt) {
          sendJson(res, 400, { error: 'Введите промпт для сравнения моделей.' });
          return;
        }

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });

        const arenaAbort = new AbortController();
        res.on('close', () => {
          if (!res.writableEnded) arenaAbort.abort();
        });

        const messages = [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ];
        const temp = Number.isFinite(Number(body.temperature)) ? Number(body.temperature) : 0.4;
        const ctxSize = Number.isFinite(Number(body.numCtx)) ? Math.max(2048, Number(body.numCtx)) : 4096;

        const runSide = async (slot, modelName) => {
          const t0 = performance.now();
          let ttftMs = null;
          try {
            const r = await client.chatStream({
              model: modelName,
              messages,
              options: { num_ctx: ctxSize, temperature: temp, repeat_penalty: 1.08 },
              keepAlive: '15m',
              signal: arenaAbort.signal,
              onThinking: (chunk) => {
                if (ttftMs === null) ttftMs = Math.round(performance.now() - t0);
                sendSse(res, `thinking_${slot}`, { chunk });
              },
              onToken: (chunk) => {
                if (ttftMs === null) ttftMs = Math.round(performance.now() - t0);
                sendSse(res, `token_${slot}`, { chunk });
              },
              onProgress: (p) => {
                sendSse(res, `progress_${slot}`, {
                  tokPerSec: p.tokPerSec,
                  tokens: p.tokens,
                  elapsedSec: p.elapsedSec,
                });
              },
            });
            const elapsedMs = Math.round(performance.now() - t0);
            const tokPerSec = Number(r.metrics?.tokPerSec || 0);
            const tokens = Number(r.metrics?.evalCount || 0);
            sendSse(res, `done_${slot}`, {
              model: modelName,
              text: r.content || '',
              thinking: r.thinking || '',
              tokPerSec,
              tokens,
              ttftMs: ttftMs ?? elapsedMs,
              elapsedMs,
            });
            return { ok: true, tokPerSec, tokens, elapsedMs };
          } catch (err) {
            sendSse(res, `error_${slot}`, {
              model: modelName,
              message: err.name === 'AbortError' ? 'Остановлено' : err.message,
            });
            return { ok: false, error: err.message };
          }
        };

        try {
          const [resA, resB] = await Promise.all([runSide('a', modelA), runSide('b', modelB)]);
          sendSse(res, 'all_done', { ok: true, a: resA, b: resB });
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      // ===================== SYSTEM HARDWARE & VRAM TELEMETRY =====================
      if (req.method === 'GET' && pathname === '/api/system/telemetry') {
        const data = await telemetry.collect({ ollamaClient: client });
        sendJson(res, 200, { ok: true, telemetry: data });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/ollama/unload') {
        const body = await readJsonBody(req);
        if (!client) {
          sendJson(res, 503, { error: 'Ollama не подключена.' });
          return;
        }
        const modelName = String(body.model || agent.model?.name || '').trim();
        if (!modelName) {
          sendJson(res, 400, { error: 'Укажите модель для выгрузки.' });
          return;
        }
        if (pendingWarmup) {
          await pendingWarmup.catch(() => {});
          pendingWarmup = null;
        }
        const result = await client.unloadModel(modelName);
        sendJson(res, result.ok ? 200 : 500, result);
        return;
      }

      // ===================== MCP HUB API (Quick Connect PC & Apps) =====================
      if (req.method === 'GET' && pathname === '/api/mcp/status') {
        mcpMgr.setWorkspaceDir(permissions.workspaceDir);
        sendJson(res, 200, { ok: true, mcp: mcpMgr.getStatus() });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/mcp/discover') {
        const discovered = discoverExternalMcpConfigs();
        sendJson(res, 200, { ok: true, discovered });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/mcp/preset') {
        const body = await readJsonBody(req);
        mcpMgr.setWorkspaceDir(permissions.workspaceDir);
        const env = body.env && typeof body.env === 'object' ? { ...body.env } : {};
        // Auto-inject saved GitHub PAT when connecting official GitHub MCP
        if (body.presetId === 'github-mcp' && !env.GITHUB_PERSONAL_ACCESS_TOKEN && ghMgr.hasToken()) {
          env.GITHUB_PERSONAL_ACCESS_TOKEN = ghMgr.state.token;
        }
        const serverView = await mcpMgr.connectPreset(body.presetId, env);
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, { ok: true, server: serverView, mcp: mcpMgr.getStatus() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/mcp/add') {
        const body = await readJsonBody(req);
        mcpMgr.setWorkspaceDir(permissions.workspaceDir);
        const rec = mcpMgr.upsertServer(body || {});
        let connectError = null;
        if (body.connectNow !== false) {
          try {
            await mcpMgr.connect(rec.id);
          } catch (err) {
            connectError = err.message;
          }
        }
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, {
          ok: !connectError,
          error: connectError,
          server: mcpMgr.getServerView(rec.id),
          mcp: mcpMgr.getStatus(),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/mcp/import') {
        const body = await readJsonBody(req);
        mcpMgr.setWorkspaceDir(permissions.workspaceDir);
        let added = [];
        if (body.rawJson) {
          added = mcpMgr.importFromJson(body.rawJson);
        } else if (body.server && typeof body.server === 'object') {
          added = [mcpMgr.upsertServer({ ...body.server, autoConnect: true })];
        } else {
          sendJson(res, 400, { error: 'Передайте rawJson или объект server для импорта.' });
          return;
        }
        const results = [];
        for (const s of added) {
          if (body.connectNow !== false) {
            try {
              await mcpMgr.connect(s.id);
              results.push({ id: s.id, ok: true });
            } catch (err) {
              results.push({ id: s.id, ok: false, error: err.message });
            }
          } else {
            results.push({ id: s.id, ok: true });
          }
        }
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, { ok: true, imported: results, mcp: mcpMgr.getStatus() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/mcp/connect') {
        const body = await readJsonBody(req);
        mcpMgr.setWorkspaceDir(permissions.workspaceDir);
        const serverView = await mcpMgr.connect(body.id);
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, { ok: true, server: serverView, mcp: mcpMgr.getStatus() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/mcp/disconnect') {
        const body = await readJsonBody(req);
        mcpMgr.disconnect(body.id, true);
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, { ok: true, mcp: mcpMgr.getStatus() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/mcp/remove') {
        const body = await readJsonBody(req);
        mcpMgr.removeServer(body.id);
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, { ok: true, mcp: mcpMgr.getStatus() });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/mcp/call') {
        const body = await readJsonBody(req);
        mcpMgr.setWorkspaceDir(permissions.workspaceDir);
        const result = await mcpMgr.callTool(body.server || '', body.tool || '', body.args || {});
        sendJson(res, result.ok ? 200 : 400, { ok: result.ok, output: result.text });
        return;
      }

      // ===================== SAVE LIVE CODE / ARTIFACT TO DISK =====================
      if (req.method === 'POST' && pathname === '/api/artifacts/save') {
        const body = await readJsonBody(req);
        const rawFilename = String(body.filename || '').trim() || `artifact_${Date.now()}.html`;
        const content = typeof body.content === 'string' ? body.content : '';
        if (!content) {
          sendJson(res, 400, { error: 'Пустое содержимое артефакта.' });
          return;
        }
        if (permissions.mode === PERMISSION_MODES.READ_ONLY) {
          sendJson(res, 403, { error: 'Режим «Только чтение»: сохранение файлов отключено.' });
          return;
        }
        // Safe filename inside workspace (strip directory escapes)
        const cleanBase = path.basename(rawFilename).replace(/[<>:"|?*\x00-\x1f]/g, '_') || 'artifact.txt';
        const targetPath = path.join(permissions.workspaceDir, cleanBase);
        await fsp.mkdir(path.dirname(targetPath), { recursive: true });
        await fsp.writeFile(targetPath, content, 'utf8');
        sendJson(res, 200, {
          ok: true,
          path: targetPath,
          displayPath: permissions.formatDisplayPath(targetPath),
          size: Buffer.byteLength(content, 'utf8'),
        });
        return;
      }

      // GET /api/files?path=...&q=... — visual File Explorer & @context autocomplete
      if (req.method === 'GET' && pathname === '/api/files') {
        const rawPath = parsed.searchParams.get('path') || permissions.workspaceDir;
        const query = (parsed.searchParams.get('q') || '').trim().toLowerCase();
        const absDir = permissions.resolveTargetPath(rawPath);

        let entries = [];
        try {
          const dirents = await fsp.readdir(absDir, { withFileTypes: true });
          const filtered = dirents.filter((d) => {
            if (d.name === 'node_modules' || d.name === '.git') return false;
            if (query && !d.name.toLowerCase().includes(query)) return false;
            return true;
          });
          filtered.sort((a, b) => {
            if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
            return a.name.localeCompare(b.name);
          });

          for (const d of filtered.slice(0, 120)) {
            const full = path.join(absDir, d.name);
            let sizeHuman = '';
            if (!d.isDirectory()) {
              try {
                const st = await fsp.stat(full);
                sizeHuman = formatFileSize(st.size);
              } catch {
                sizeHuman = '';
              }
            }
            entries.push({
              name: d.name,
              path: full,
              relPath: permissions.formatDisplayPath(full),
              isDir: d.isDirectory(),
              ext: d.isDirectory() ? '' : path.extname(d.name).toLowerCase(),
              sizeHuman,
            });
          }
        } catch (err) {
          sendJson(res, 400, { error: `Не удалось открыть папку ${absDir}: ${err.message}` });
          return;
        }

        const parentDir = path.dirname(absDir);
        sendJson(res, 200, {
          ok: true,
          dir: absDir,
          parent: parentDir !== absDir ? parentDir : null,
          entries,
        });
        return;
      }

      // POST /api/attach-path — attach any file straight from disk (for @context & Visual File Explorer)
      if (req.method === 'POST' && pathname === '/api/attach-path') {
        const body = await readJsonBody(req);
        if (!body.path || typeof body.path !== 'string') {
          sendJson(res, 400, { error: 'Укажите путь к файлу.' });
          return;
        }
        const abs = permissions.resolveTargetPath(body.path);
        const processed = await processDiskFile(abs);
        const clientView = storeAttachment(processed);
        if (processed.kind === 'image' && processed.base64) {
          clientView.previewDataUrl = `data:${processed.mimeType || 'image/png'};base64,${processed.base64}`;
        }
        sendJson(res, 200, { ok: true, attachment: clientView });
        return;
      }

      // POST /api/permissions
      if (req.method === 'POST' && pathname === '/api/permissions') {
        const body = await readJsonBody(req);
        if (body.mode && Object.values(PERMISSION_MODES).includes(body.mode)) {
          permissions.setMode(body.mode);
        }
        if (typeof body.workspaceDir === 'string' && body.workspaceDir.trim()) {
          const resolved = permissions.resolveTargetPath(body.workspaceDir.trim());
          if (!fs.existsSync(resolved)) {
            fs.mkdirSync(resolved, { recursive: true });
          }
          permissions.setWorkspaceDir(resolved);
        }
        permissionConfirmed = true;
        agent.refreshWorkspacePrompt();
        sendJson(res, 200, {
          ok: true,
          permissionMode: permissions.mode,
          workspaceDir: permissions.workspaceDir,
          permissionConfirmed,
        });
        return;
      }

      // POST /api/model
      if (req.method === 'POST' && pathname === '/api/model') {
        const body = await readJsonBody(req);
        if (body.model) {
          const found = models.find((m) => !m.isEmbedding && m.name === body.model);
          if (!found) {
            sendJson(res, 404, { error: `Модель не найдена: ${body.model}` });
            return;
          }
          activeModel = found;
          const nextCtx = body.numCtx ? Number(body.numCtx) : computeOptimalCtx(activeModel);
          agent.setModel(activeModel, nextCtx);
        } else if (body.numCtx) {
          agent.setNumCtx(Number(body.numCtx));
        }
        if (body.protocol && ['auto', 'tag', 'native'].includes(body.protocol)) {
          agent.setProtocol(body.protocol);
        }
        if (typeof body.think === 'boolean') {
          agent.setThink(body.think);
        }
        if (typeof body.autoResetOnLoop === 'boolean') {
          agent.setAutoResetOnLoop(body.autoResetOnLoop);
        }
        if (body.generationOptions && typeof body.generationOptions === 'object') {
          agent.setGenerationOptions(body.generationOptions);
        }
        if ('temperature' in body || 'topP' in body || 'repeatPenalty' in body || 'seed' in body) {
          agent.setGenerationOptions(body);
        }
        if (body.mode && ['agent', 'fast', 'chat'].includes(body.mode)) {
          agent.setMode(body.mode);
        }
        if (client && agent.model) {
          warmupModelConsistent(agent.model, agent.numCtx);
        }
        sendJson(res, 200, {
          ok: true,
          activeModel: agent.model,
          numCtx: agent.numCtx,
          contextMemoryWarning: shouldShowContextMemoryWarning(agent.model, agent.numCtx),
          activeProtocol: agent.activeProtocol,
          autoResetOnLoop: agent.autoResetOnLoop,
          generationOptions: agent.generationOptions,
        });
        return;
      }

      // POST /api/refresh-models
      if (req.method === 'POST' && pathname === '/api/refresh-models') {
        const body = await readJsonBody(req);
        await refreshDiscovery({ autoStart: Boolean(body.autoStart) });
        sendJson(res, 200, {
          ok: true,
          connected: Boolean(discovery.connected),
          models,
          activeModel: agent.model,
        });
        return;
      }

      // POST /api/upload
      if (req.method === 'POST' && pathname === '/api/upload') {
        const body = await readJsonBody(req);
        if (!body.dataBase64 || typeof body.dataBase64 !== 'string') {
          sendJson(res, 400, { error: 'Отсутствуют данные файла (dataBase64).' });
          return;
        }
        const buffer = Buffer.from(body.dataBase64, 'base64');
        const processed = await processAttachmentBuffer({
          name: body.name || 'file',
          buffer,
          mimeType: body.mimeType || '',
          persistUpload: true,
        });
        const clientView = storeAttachment(processed);
        sendJson(res, 200, { ok: true, attachment: clientView });
        return;
      }

      // POST /api/chat (SSE Streaming with Real-Time Token/Sec Speed & Uninterrupted Cloud Failover!)
      if (req.method === 'POST' && pathname === '/api/chat') {
        const body = await readJsonBody(req);
        if (body.sessionId && sessions.has(body.sessionId)) {
          switchToSession(body.sessionId);
        }
        syncEffectiveModel();
        if (!cloudMgr.canServe(discovery.connected, activeModel)) {
          sendJson(res, 503, { error: 'Нет доступных серверов. Запустите Ollama или включите «⚡ Турбо-кластер» для бесплатных высокоскоростных серверов.' });
          return;
        }
        if (!agent.model) {
          sendJson(res, 400, { error: 'Модель не выбрана. Выберите модель Ollama или включите «⚡ Турбо-кластер».' });
          return;
        }

        const messageText = String(body.message || '');
        const attachmentIds = Array.isArray(body.attachmentIds) ? body.attachmentIds : [];
        const attachments = attachmentIds
          .map((id) => uploadedAttachments.get(id))
          .filter(Boolean);

        // Auto-title first message of a default-named session!
        if (activeSession.messages.length === 0 && /^Сессия(\s+\d+)?$/.test(activeSession.title) && messageText.trim()) {
          const shortTitle = messageText.trim().replace(/\s+/g, ' ').slice(0, 28);
          activeSession.title = shortTitle.length < messageText.trim().length ? `${shortTitle}…` : shortTitle;
        }

        const uiUserAtts = attachments.map((a) => ({
          id: a.id,
          kind: a.kind,
          name: a.name,
          ext: a.ext,
          summary: a.summary,
          sizeHuman: a.sizeHuman,
          previewDataUrl:
            a.kind === 'image' && a.base64 && a.base64.length < 4 * 1024 * 1024
              ? `data:${a.mimeType || 'image/png'};base64,${a.base64}`
              : null,
        }));

        activeSession.messages.push({
          role: 'user',
          text: messageText,
          attachments: uiUserAtts,
        });

        const assistantRecord = {
          role: 'assistant',
          model: agent.model.name,
          text: '',
          thinking: '',
          tools: [],
          notices: [],
          metrics: null,
        };
        activeSession.messages.push(assistantRecord);

        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        if (typeof res.flushHeaders === 'function') res.flushHeaders();

        activeAbortController = new AbortController();
        const signal = activeAbortController.signal;

        req.on('close', () => {
          if (!res.writableEnded && activeAbortController) {
            activeAbortController.abort();
          }
        });

        sendSse(res, 'start', {
          model: agent.model.name,
          protocol: agent.activeProtocol,
          sessionId: activeSession.id,
          sessionTitle: activeSession.title,
        });

        try {
          routerClient.setTurnFailoverHandler((ev) => {
            if (ev?.message) {
              assistantRecord.notices.push(ev.message);
              sendSse(res, 'failover', ev);
              sendSse(res, 'notice', { message: ev.message });
            }
          });
          const result = await agent.runTurn(messageText, {
            attachments,
            voiceMode: Boolean(body.voiceMode),
            voiceConfig: voiceMgr.config,
            signal,
            onProgress: (prog) => {
              sendSse(res, 'progress', prog);
            },
            onThinking: (chunk) => {
              assistantRecord.thinking += chunk;
              sendSse(res, 'thinking', { chunk });
            },
            onText: (chunk) => {
              assistantRecord.text += chunk;
              sendSse(res, 'text', { chunk });
            },
            onToolStart: (info) => {
              sendSse(res, 'tool_start', info);
            },
            onPermissionRequest: async ({ call, preview, permEval }) => {
              const requestId = crypto.randomBytes(8).toString('hex');
              sendSse(res, 'permission_request', {
                requestId,
                toolName: call.name,
                summary: preview.summary,
                reason: permEval.reason,
                dangerous: Boolean(permEval.dangerous),
                displayPath: preview.displayPath,
                command: preview.command || '',
                diff: preview.diff || null,
              });
              return await new Promise((resolve) => {
                pendingApprovals.set(requestId, resolve);
                const onAbort = () => {
                  if (pendingApprovals.has(requestId)) {
                    pendingApprovals.delete(requestId);
                    resolve('deny');
                  }
                };
                signal.addEventListener('abort', onAbort, { once: true });
              });
            },
            onToolResult: ({ call, preview, result: toolRes }) => {
              const { imageBase64: _rawB64, ...safeRes } = toolRes || {};
              if (safeRes.screenshotId) {
                safeRes.screenshotUrl = `/api/browser/shot/${encodeURIComponent(safeRes.screenshotId)}?token=${sessionToken}`;
              }
              if (safeRes.workspaceChanged) {
                agent.refreshWorkspacePrompt();
              }
              assistantRecord.tools.push({ call, preview, result: safeRes });
              sendSse(res, 'tool_result', { call, preview, result: safeRes });
            },
            onNotice: (msg) => {
              assistantRecord.notices.push(msg);
              sendSse(res, 'notice', { message: msg });
            },
            onLoopReset: (info) => {
              assistantRecord.text = '';
              assistantRecord.thinking = '';
              sendSse(res, 'loop_reset', info);
            },
            onCompacted: ({ before, after }) => {
              const msg = `Автосжатие контекста для сохранения скорости: ~${before} → ~${after} токенов`;
              assistantRecord.notices.push(msg);
              sendSse(res, 'notice', { message: msg });
            },
          });

          assistantRecord.metrics = result.metrics;
          activeSession.updatedAt = new Date().toISOString();
          persistSessions();
          const brAfter = tools.browser;
          const ghRepoAfter = await ghMgr.inspectLocalRepo(permissions.workspaceDir).catch(() => ({ isGitRepo: false }));
          sendSse(res, 'done', {
            metrics: result.metrics,
            contextUsage: result.contextUsage,
            toolExecutions: result.toolExecutions,
            loopResets: result.loopResets || 0,
            memoryCount: store.listMemories().length,
            undoCount: undo.getHistory().length,
            workspaceDir: permissions.workspaceDir,
            sessions: serializeSessions(),
            browser: {
              running: Boolean(brAfter && brAfter.isRunning()),
              mode: brAfter ? brAfter.mode : 'idle',
              url: brAfter ? brAfter.currentUrl : '',
              title: brAfter ? brAfter.currentTitle : '',
            },
            github: {
              authenticated: ghMgr.hasToken(),
              user: ghMgr.state.user,
              connectedCount: ghMgr.state.connectedRepos.length,
              isGitRepo: Boolean(ghRepoAfter.isGitRepo),
              repo: ghRepoAfter.githubRepo || null,
              branch: ghRepoAfter.branch || '',
              changesCount: ghRepoAfter.files?.length || 0,
            },
            cloud: cloudMgr.getStatus(),
          });
        } catch (err) {
          if (err.name === 'AbortError') {
            assistantRecord.notices.push('Генерация остановлена пользователем.');
            sendSse(res, 'notice', { message: 'Генерация остановлена пользователем.' });
            sendSse(res, 'done', {
              metrics: { tokPerSec: 0, evalCount: 0, ttftMs: 0 },
              contextUsage: activeSession.context.getUsageStats(),
              toolExecutions: 0,
              undoCount: undo.getHistory().length,
              sessions: serializeSessions(),
              cloud: cloudMgr.getStatus(),
            });
          } else {
            assistantRecord.notices.push(err.message);
            sendSse(res, 'error', { message: err.message, cloud: cloudMgr.getStatus() });
          }
        } finally {
          routerClient.setTurnFailoverHandler(null);
          activeAbortController = null;
          if (!res.writableEnded) res.end();
        }
        return;
      }

      // POST /api/abort
      if (req.method === 'POST' && pathname === '/api/abort') {
        if (activeAbortController) activeAbortController.abort();
        sendJson(res, 200, { ok: true });
        return;
      }

      // POST /api/permission-reply
      if (req.method === 'POST' && pathname === '/api/permission-reply') {
        const body = await readJsonBody(req);
        const resolver = pendingApprovals.get(body.requestId);
        if (resolver) {
          pendingApprovals.delete(body.requestId);
          resolver(['allow', 'always', 'deny'].includes(body.decision) ? body.decision : 'deny');
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      // POST /api/pull
      if (req.method === 'POST' && pathname === '/api/pull') {
        const body = await readJsonBody(req);
        if (!client) {
          sendJson(res, 503, { error: 'Ollama не подключена.' });
          return;
        }
        const modelName = String(body.model || '').trim();
        if (!modelName) {
          sendJson(res, 400, { error: 'Укажите название модели.' });
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        try {
          await client.pullModel(modelName, {
            onProgress: (ev) => sendSse(res, 'progress', ev),
          });
          await refreshDiscovery({ autoStart: false });
          const pulled = models.find((m) => !m.isEmbedding && (m.name === modelName || m.name.startsWith(modelName)));
          if (pulled) {
            activeModel = pulled;
            const nextCtx = calculateOptimalNumCtx(activeModel, explicitCtx);
            agent.setModel(activeModel, nextCtx);
          }
          sendSse(res, 'done', { ok: true, model: activeModel?.name || modelName });
        } catch (err) {
          sendSse(res, 'error', { message: err.message });
        } finally {
          if (!res.writableEnded) res.end();
        }
        return;
      }

      // POST /api/undo
      if (req.method === 'POST' && pathname === '/api/undo') {
        const resUndo = await undo.undoLast();
        sendJson(res, 200, {
          ok: resUndo.ok,
          message: resUndo.message,
          undoCount: undo.getHistory().length,
        });
        return;
      }

      // POST /api/clear
      if (req.method === 'POST' && pathname === '/api/clear') {
        activeSession.context.clear();
        activeSession.messages = [];
        activeSession.updatedAt = new Date().toISOString();
        persistSessions();
        sendJson(res, 200, { ok: true, sessions: serializeSessions() });
        return;
      }

      // POST /api/bench
      if (req.method === 'POST' && pathname === '/api/bench') {
        syncEffectiveModel();
        if (!cloudMgr.canServe(discovery.connected, activeModel) || !agent.model) {
          sendJson(res, 400, { error: 'Нет подключённой модели или облачного кластера для теста скорости.' });
          return;
        }
        const bench = await routerClient.runSpeedBenchmark({
          model: agent.model.name,
          numCtx: agent.numCtx,
          systemPrompt: activeSession.context.systemPrompt,
        });
        sendJson(res, 200, { ok: true, model: agent.model.name, bench, cloud: cloudMgr.getStatus() });
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'Внутренняя ошибка сервера' });
    }
  });

  const listenOnPort = (p) =>
    new Promise((resolve, reject) => {
      const onError = (err) => {
        server.removeListener('listening', onListening);
        reject(err);
      };
      const onListening = () => {
        server.removeListener('error', onError);
        const addr = server.address();
        resolve(addr.port);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(p, effectiveBind);
    });

  try {
    actualPort = await listenOnPort(port);
  } catch (err) {
    if (err.code === 'EADDRINUSE' && port !== 0) {
      actualPort = await listenOnPort(0);
    } else {
      throw err;
    }
  }

  const url = `http://127.0.0.1:${actualPort}`;
  const lanUrls = isLanEnabled ? getLocalLanAddresses().map((a) => `http://${a.address}:${actualPort}`) : [];

  return {
    server,
    port: actualPort,
    url,
    lanEnabled: isLanEnabled,
    lanUrls,
    sessionToken,
    close() {
      return new Promise((resolve) => {
        persistSessions(true);
        cloudMgr.stopHealthMonitor();
        mcpMgr.closeAll();
        if (activeAbortController) activeAbortController.abort();
        if (client) client.destroy();
        tools.closeBrowser().finally(() => {
          if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
          server.close(() => resolve());
        });
      });
    },
  };
}
