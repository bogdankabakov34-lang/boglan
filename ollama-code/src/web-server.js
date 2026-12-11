import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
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
import { processAttachmentBuffer } from './attachments.js';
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

/**
 * Open a URL in the user's default system browser without blocking.
 */
export function openInBrowser(url) {
  try {
    let child;
    if (process.platform === 'win32') {
      child = spawn('cmd.exe', ['/c', 'start', '""', url], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
    } else if (process.platform === 'darwin') {
      child = spawn('open', [url], { detached: true, stdio: 'ignore' });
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
 * Start the local loopback Web UI server powering OllamaCode's visual desktop interface.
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
  const context = new ContextManager({ numCtx: explicitCtx || 8192 });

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
  context.setNumCtx(initialNumCtx);

  const agent = new AgentEngine({
    client,
    permissions,
    tools,
    context,
    model: activeModel,
    mode,
    requestedProtocol: protocol,
    think,
    numCtx: initialNumCtx,
  });

  // Warm up active model in VRAM immediately in background!
  if (discovery.connected && activeModel && client) {
    client.warmupModel(activeModel.name, initialNumCtx, '30m').catch(() => {});
  }

  const uploadedAttachments = new Map();
  const pendingApprovals = new Map(); // requestId -> resolve(decision)
  let activeAbortController = null;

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

    // Serve single-page Web UI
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

    // All /api/* endpoints require per-session token header (blocks CSRF & cross-site access)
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
          contextUsage: context.getUsageStats(),
        });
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

      // POST /api/upload (Images, PDF, DOCX, XLSX, PPTX, ZIP, Code, Text, ANY Binary File!)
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

        uploadedAttachments.set(processed.id, processed);
        // Keep map bounded to 50 most recent attachments
        while (uploadedAttachments.size > 50) {
          const oldestKey = uploadedAttachments.keys().next().value;
          uploadedAttachments.delete(oldestKey);
        }

        // Return lightweight client descriptor (omit huge base64/extractedText echo)
        const { base64: _b, extractedText: _t, ...clientView } = processed;
        sendJson(res, 200, { ok: true, attachment: clientView });
        return;
      }

      // POST /api/chat (SSE Streaming with Real-Time Token/Sec Speed!)
      if (req.method === 'POST' && pathname === '/api/chat') {
        const body = await readJsonBody(req);
        if (!discovery.connected || !client) {
          sendJson(res, 503, { error: 'Ollama не подключена. Запустите Ollama и нажмите ↻.' });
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

        sendSse(res, 'start', { model: agent.model.name, protocol: agent.activeProtocol });

        try {
          const result = await agent.runTurn(messageText, {
            attachments,
            signal,
            onProgress: (prog) => {
              sendSse(res, 'progress', prog);
            },
            onThinking: (chunk) => {
              sendSse(res, 'thinking', { chunk });
            },
            onText: (chunk) => {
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
              sendSse(res, 'tool_result', { call, preview, result: toolRes });
            },
            onNotice: (msg) => {
              sendSse(res, 'notice', { message: msg });
            },
            onCompacted: ({ before, after }) => {
              sendSse(res, 'notice', {
                message: `Автосжатие контекста для сохранения скорости: ~${before} → ~${after} токенов`,
              });
            },
          });

          sendSse(res, 'done', {
            metrics: result.metrics,
            contextUsage: result.contextUsage,
            toolExecutions: result.toolExecutions,
            undoCount: undo.getHistory().length,
          });
        } catch (err) {
          if (err.name === 'AbortError') {
            sendSse(res, 'notice', { message: 'Генерация остановлена пользователем.' });
            sendSse(res, 'done', {
              metrics: { tokPerSec: 0, evalCount: 0, ttftMs: 0 },
              contextUsage: context.getUsageStats(),
              toolExecutions: 0,
              undoCount: undo.getHistory().length,
            });
          } else {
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
        if (activeAbortController) {
          activeAbortController.abort();
        }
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

      // POST /api/pull (SSE model download with live progress!)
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
        context.clear();
        sendJson(res, 200, { ok: true });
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
          systemPrompt: context.systemPrompt,
        });
        sendJson(res, 200, { ok: true, model: agent.model.name, bench });
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 500, { error: err.message || 'Внутренняя ошибка сервера' });
    }
  });

  // Bind strictly to 127.0.0.1; fall back to ephemeral port if preferred port is busy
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
