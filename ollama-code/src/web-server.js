import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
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

function isAllowedHostHeader(hostHeader) {
  if (!hostHeader) return true;
  const clean = String(hostHeader).toLowerCase().trim();
  return /^127\.0\.0\.1(:\d+)?$/.test(clean) || /^localhost(:\d+)?$/.test(clean) || /^\[::1\](:\d+)?$/.test(clean);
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
 * Open the UI as a clean native-looking standalone Desktop App window (--app mode via Edge/Chrome),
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
      child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    }
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}

/**
 * Start the local loopback Web UI server powering OllamaCode's native-style desktop interface.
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
  version = '1.0.0',
} = {}) {
  const sessionToken = crypto.randomBytes(24).toString('hex');
  const htmlPage = Buffer.from(buildWebUiHtml({ sessionToken, version }), 'utf8');

  const permissions = new PermissionManager({
    workspaceDir,
    mode: permMode || PERMISSION_MODES.FULL_COMPUTER,
  });
  let permissionConfirmed = Boolean(permMode);

  const undo = new UndoManager();
  const tools = new ToolExecutor({ permissions, undoManager: undo });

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
  const initialNumCtx = calculateOptimalNumCtx(activeModel, explicitCtx);

  // Multi-session tabs registry! Each tab owns its own ContextManager & UI transcript.
  const sessions = new Map();
  let sessionSeq = 1;

  const createSession = (title = null) => {
    const id = `s_${crypto.randomBytes(5).toString('hex')}`;
    const num = sessionSeq++;
    const session = {
      id,
      title: title || (num === 1 ? 'Сессия' : `Сессия ${num}`),
      createdAt: new Date().toISOString(),
      context: new ContextManager({ numCtx: initialNumCtx }),
      messages: [], // lightweight UI messages for seamless tab switching
    };
    sessions.set(id, session);
    return session;
  };

  let activeSession = createSession('Сессия');

  const agent = new AgentEngine({
    client,
    permissions,
    tools,
    context: activeSession.context,
    model: activeModel,
    mode,
    requestedProtocol: protocol,
    think,
    numCtx: initialNumCtx,
  });

  const switchToSession = (sessionId) => {
    const target = sessions.get(sessionId);
    if (!target) return null;
    activeSession = target;
    agent.context = activeSession.context;
    agent.refreshWorkspacePrompt();
    return activeSession;
  };

  const serializeSessions = () =>
    Array.from(sessions.values()).map((s) => ({
      id: s.id,
      title: s.title,
      createdAt: s.createdAt,
      messageCount: s.messages.length,
    }));

  // Warm up active model in VRAM immediately in background!
  if (discovery.connected && activeModel && client) {
    client.warmupModel(activeModel.name, initialNumCtx, '30m').catch(() => {});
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
    agent.client = client;
    const prevName = activeModel?.name || explicitModel;
    activeModel = selectBestModel(prevName);
    if (activeModel) {
      const nextCtx = calculateOptimalNumCtx(activeModel, explicitCtx);
      agent.setModel(activeModel, nextCtx);
      if (client) client.warmupModel(activeModel.name, nextCtx, '30m').catch(() => {});
    } else {
      agent.setModel(null);
    }
  };

  const server = http.createServer(async (req, res) => {
    if (req.socket && typeof req.socket.setNoDelay === 'function') {
      req.socket.setNoDelay(true);
    }

    if (!isAllowedHostHeader(req.headers.host)) {
      sendJson(res, 403, { error: 'Forbidden host header' });
      return;
    }

    const parsed = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = parsed.pathname;

    // Serve single-page Desktop Web UI
    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': htmlPage.length,
        'Cache-Control': 'no-store',
        'X-Frame-Options': 'DENY',
      });
      res.end(htmlPage);
      return;
    }

    // All /api/* endpoints require per-session token header
    if (pathname.startsWith('/api/')) {
      const token = req.headers['x-ollamacode-token'];
      if (token !== sessionToken) {
        sendJson(res, 401, { error: 'Недействительный токен сессии.' });
        return;
      }
    }

    try {
      // GET /api/state
      if (req.method === 'GET' && pathname === '/api/state') {
        sendJson(res, 200, {
          version,
          connected: Boolean(discovery.connected),
          ollamaUrl: discovery.url || null,
          models,
          recommendedModels: RECOMMENDED_MODELS,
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
          think: agent.think,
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
        });
        return;
      }

      // POST /api/sessions — create new session tab
      if (req.method === 'POST' && pathname === '/api/sessions') {
        const body = await readJsonBody(req);
        const created = createSession(body.title || null);
        switchToSession(created.id);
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
        }
        sendJson(res, 200, { ok: true, sessions: serializeSessions() });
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
        sendJson(res, 200, {
          ok: true,
          sessions: serializeSessions(),
          activeSessionId: activeSession.id,
          activeMessages: activeSession.messages,
          contextUsage: activeSession.context.getUsageStats(),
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
          const nextCtx = body.numCtx ? Number(body.numCtx) : calculateOptimalNumCtx(activeModel, explicitCtx);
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
        if (body.mode && ['agent', 'fast', 'chat'].includes(body.mode)) {
          agent.setMode(body.mode);
        }
        if (client && agent.model) {
          client.warmupModel(agent.model.name, agent.numCtx, '30m').catch(() => {});
        }
        sendJson(res, 200, {
          ok: true,
          activeModel: agent.model,
          numCtx: agent.numCtx,
          activeProtocol: agent.activeProtocol,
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

      // POST /api/chat (SSE Streaming with Real-Time Token/Sec Speed!)
      if (req.method === 'POST' && pathname === '/api/chat') {
        const body = await readJsonBody(req);
        if (body.sessionId && sessions.has(body.sessionId)) {
          switchToSession(body.sessionId);
        }
        if (!discovery.connected || !client) {
          sendJson(res, 503, { error: 'Ollama не подключена. Запустите Ollama и нажмите обновить.' });
          return;
        }
        if (!agent.model) {
          sendJson(res, 400, { error: 'Модель Ollama не выбрана. Выберите или скачайте модель.' });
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
          const result = await agent.runTurn(messageText, {
            attachments,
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
              assistantRecord.tools.push({ call, preview, result: toolRes });
              sendSse(res, 'tool_result', { call, preview, result: toolRes });
            },
            onNotice: (msg) => {
              assistantRecord.notices.push(msg);
              sendSse(res, 'notice', { message: msg });
            },
            onCompacted: ({ before, after }) => {
              const msg = `Автосжатие контекста для сохранения скорости: ~${before} → ~${after} токенов`;
              assistantRecord.notices.push(msg);
              sendSse(res, 'notice', { message: msg });
            },
          });

          assistantRecord.metrics = result.metrics;
          sendSse(res, 'done', {
            metrics: result.metrics,
            contextUsage: result.contextUsage,
            toolExecutions: result.toolExecutions,
            undoCount: undo.getHistory().length,
            sessions: serializeSessions(),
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
            });
          } else {
            assistantRecord.notices.push(err.message);
            sendSse(res, 'error', { message: err.message });
          }
        } finally {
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
        sendJson(res, 200, { ok: true, sessions: serializeSessions() });
        return;
      }

      // POST /api/bench
      if (req.method === 'POST' && pathname === '/api/bench') {
        if (!client || !agent.model) {
          sendJson(res, 400, { error: 'Нет подключённой модели для теста скорости.' });
          return;
        }
        const bench = await client.runSpeedBenchmark({
          model: agent.model.name,
          numCtx: agent.numCtx,
          systemPrompt: activeSession.context.systemPrompt,
        });
        sendJson(res, 200, { ok: true, model: agent.model.name, bench });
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
      server.listen(p, '127.0.0.1');
    });

  let actualPort;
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

  return {
    server,
    port: actualPort,
    url,
    sessionToken,
    close() {
      return new Promise((resolve) => {
        if (activeAbortController) activeAbortController.abort();
        if (client) client.destroy();
        server.close(() => resolve());
      });
    },
  };
}
