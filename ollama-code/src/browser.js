import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const DEFAULT_VIEWPORT = { width: 1280, height: 860 };

/**
 * Tiny zero-dependency RFC 6455 text WebSocket client for loopback CDP URLs (ws://127.0.0.1:...).
 * Used as fallback on Node <21 where globalThis.WebSocket is absent; on Node 22+ native WebSocket is used first.
 */
class MinimalWsClient extends EventEmitter {
  constructor(wsUrl) {
    super();
    this.url = new URL(wsUrl);
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.readyState = 0; // 0=CONNECTING, 1=OPEN, 3=CLOSED
    this.upgraded = false;
    this._connect();
  }

  _connect() {
    const port = Number(this.url.port) || 80;
    const host = this.url.hostname || '127.0.0.1';
    const key = crypto.randomBytes(16).toString('base64');
    const reqPath = `${this.url.pathname || '/'}${this.url.search || ''}`;

    const socket = net.createConnection({ host, port }, () => {
      socket.setNoDelay(true);
      const handshake = [
        `GET ${reqPath} HTTP/1.1`,
        `Host: ${host}:${port}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${key}`,
        'Sec-WebSocket-Version: 13',
        '',
        '',
      ].join('\r\n');
      socket.write(handshake);
    });

    this.socket = socket;

    socket.on('data', (chunk) => {
      this.buffer = Buffer.concat([this.buffer, chunk]);
      if (!this.upgraded) {
        const idx = this.buffer.indexOf('\r\n\r\n');
        if (idx === -1) return;
        const head = this.buffer.subarray(0, idx).toString('utf8');
        this.buffer = this.buffer.subarray(idx + 4);
        if (!/^HTTP\/1\.1 101\b/i.test(head)) {
          this.readyState = 3;
          this.emit('error', new Error(`WebSocket upgrade failed: ${head.split('\r\n')[0]}`));
          socket.destroy();
          return;
        }
        this.upgraded = true;
        this.readyState = 1;
        this.emit('open');
      }
      this._drainFrames();
    });

    socket.on('error', (err) => {
      this.emit('error', err);
    });

    socket.on('close', () => {
      if (this.readyState !== 3) {
        this.readyState = 3;
        this.emit('close');
      }
    });
  }

  _drainFrames() {
    let fragmentedOpcode = null;
    let fragments = [];

    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;

      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) return;
        len = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + len) return;

      let payload = this.buffer.subarray(offset + maskLen, offset + maskLen + len);
      if (masked) {
        const mask = this.buffer.subarray(offset, offset + 4);
        payload = Buffer.from(payload);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      this.buffer = this.buffer.subarray(offset + maskLen + len);

      if (opcode === 0x8) {
        this.close();
        return;
      }
      if (opcode === 0x9) {
        // Ping -> Pong
        this._sendRawFrame(0x0a, payload);
        continue;
      }
      if (opcode === 0x0a) continue;

      if (opcode !== 0) {
        if (fin && !fragmentedOpcode) {
          this.emit('message', payload.toString('utf8'));
        } else {
          fragmentedOpcode = opcode;
          fragments = [payload];
        }
      } else if (fragmentedOpcode) {
        fragments.push(payload);
        if (fin) {
          const full = Buffer.concat(fragments);
          fragmentedOpcode = null;
          fragments = [];
          this.emit('message', full.toString('utf8'));
        }
      }
    }
  }

  _sendRawFrame(opcode, payloadBuf) {
    if (!this.socket || this.readyState !== 1) return;
    const len = payloadBuf.length;
    const mask = crypto.randomBytes(4);
    let header;
    if (len < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
      mask.copy(header, 2);
    } else if (len < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(header, 10);
    }
    const masked = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
    this.socket.write(Buffer.concat([header, masked]));
  }

  send(text) {
    this._sendRawFrame(0x01, Buffer.from(String(text), 'utf8'));
  }

  close() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    try {
      this.socket?.end();
      this.socket?.destroy();
    } catch {
      // ignore
    }
    this.emit('close');
  }
}

/**
 * Lightweight Chrome DevTools Protocol (CDP) JSON-RPC client.
 */
export class CdpClient extends EventEmitter {
  constructor(wsUrl) {
    super();
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.connected = false;
  }

  async connect(timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.close();
          reject(new Error(`CDP WebSocket connection timed out (${this.wsUrl})`));
        }
      }, timeoutMs);

      const finishOk = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.connected = true;
        resolve();
      };

      const finishErr = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err?.message || err || 'WebSocket error')));
      };

      const onMsg = (raw) => {
        let msg;
        try {
          msg = JSON.parse(typeof raw === 'string' ? raw : raw.toString('utf8'));
        } catch {
          return;
        }
        if (msg.id && this.pending.has(msg.id)) {
          const entry = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          clearTimeout(entry.timer);
          if (msg.error) {
            entry.reject(new Error(msg.error.message || `CDP error ${msg.error.code || ''}`));
          } else {
            entry.resolve(msg.result || {});
          }
        } else if (msg.method) {
          this.emit(msg.method, msg.params || {});
          this.emit('event', msg);
        }
      };

      const onClose = () => {
        this.connected = false;
        for (const [, entry] of this.pending) {
          clearTimeout(entry.timer);
          entry.reject(new Error('Соединение с браузером закрыто'));
        }
        this.pending.clear();
        this.emit('close');
      };

      // Use native Node 22 WebSocket when available; otherwise zero-dep MinimalWsClient
      if (typeof globalThis.WebSocket === 'function') {
        try {
          const ws = new globalThis.WebSocket(this.wsUrl);
          this.ws = ws;
          ws.addEventListener('open', finishOk, { once: true });
          ws.addEventListener('error', (ev) => finishErr(ev?.error || new Error('WebSocket error')), { once: true });
          ws.addEventListener('message', (ev) => onMsg(ev.data));
          ws.addEventListener('close', onClose);
          return;
        } catch {
          // Fall through to MinimalWsClient
        }
      }

      const ws = new MinimalWsClient(this.wsUrl);
      this.ws = ws;
      ws.once('open', finishOk);
      ws.once('error', finishErr);
      ws.on('message', onMsg);
      ws.on('close', onClose);
    });
  }

  send(method, params = {}, timeoutMs = 20000) {
    if (!this.connected || !this.ws) {
      return Promise.reject(new Error('CDP не подключён'));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Таймаут CDP-команды ${method} (${timeoutMs} мс)`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        this.pending.delete(id);
        clearTimeout(timer);
        reject(err);
      }
    });
  }

  waitForEvent(eventName, timeoutMs = 8000) {
    return new Promise((resolve) => {
      let done = false;
      const onEv = (params) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(params);
      };
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        this.removeListener(eventName, onEv);
        resolve(null);
      }, timeoutMs);
      this.once(eventName, onEv);
    });
  }

  close() {
    this.connected = false;
    try {
      this.ws?.close?.();
    } catch {
      // ignore
    }
    this.ws = null;
  }
}

/**
 * Find an installed Chromium-based browser executable on Windows, macOS, or Linux.
 */
export function findBrowserExecutable(explicitPath = null) {
  const candidates = [];
  if (explicitPath) candidates.push(explicitPath);
  if (process.env.OLLAMACODE_BROWSER_PATH) candidates.push(process.env.OLLAMACODE_BROWSER_PATH);
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);

  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(local, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(local, 'Yandex', 'YandexBrowser', 'Application', 'browser.exe'),
      path.join(local, 'Vivaldi', 'Application', 'vivaldi.exe'),
      path.join(local, 'Chromium', 'Application', 'chrome.exe')
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Vivaldi.app/Contents/MacOS/Vivaldi'
    );
  } else {
    const linuxBins = [
      'google-chrome',
      'google-chrome-stable',
      'chromium',
      'chromium-browser',
      'microsoft-edge',
      'microsoft-edge-stable',
      'brave-browser',
      'vivaldi',
    ];
    const pathDirs = (process.env.PATH || '/usr/bin:/usr/local/bin:/snap/bin').split(path.delimiter);
    for (const bin of linuxBins) {
      for (const dir of pathDirs) {
        if (!dir) continue;
        candidates.push(path.join(dir, bin));
      }
    }
  }

  for (const p of candidates) {
    try {
      if (p && fs.existsSync(p) && fs.statSync(p).isFile()) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 9222;
      srv.close(() => resolve(port));
    });
  });
}

function httpJsonRequest(urlStr, method = 'GET', timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: `${u.pathname}${u.search}`,
        method,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode >= 400) {
            return reject(new Error(`HTTP ${res.statusCode}: ${raw.slice(0, 140)}`));
          }
          try {
            resolve(raw ? JSON.parse(raw) : {});
          } catch {
            resolve({ raw });
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('HTTP timeout'));
    });
    req.end();
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export function normalizeUrl(rawUrl) {
  let u = String(rawUrl || '').trim();
  if (!u) return 'about:blank';
  if (/^(https?|file|about|data):/i.test(u)) return u;
  if (/^localhost(:\d+)?(\/|$)/i.test(u) || /^127\.0\.0\.1(:\d+)?(\/|$)/.test(u)) {
    return `http://${u}`;
  }
  if (/^[\w.-]+\.[a-z]{2,}(\/|\?|#|$)/i.test(u)) {
    return `https://${u}`;
  }
  // If user passed plain search terms into open, search DuckDuckGo
  return buildSearchUrl(u, 'duckduckgo');
}

export function buildSearchUrl(query, engine = 'duckduckgo') {
  const q = encodeURIComponent(String(query || '').trim());
  const eng = String(engine || 'duckduckgo').trim().toLowerCase();
  switch (eng) {
    case 'google':
      return `https://www.google.com/search?q=${q}`;
    case 'yandex':
    case 'ya':
      return `https://ya.ru/search/?text=${q}`;
    case 'bing':
      return `https://www.bing.com/search?q=${q}`;
    case 'youtube':
    case 'yt':
      return `https://www.youtube.com/results?search_query=${q}`;
    case 'wikipedia':
    case 'wiki':
      return `https://ru.wikipedia.org/w/index.php?search=${q}`;
    case 'github':
    case 'gh':
      return `https://github.com/search?q=${q}`;
    case 'ozon':
      return `https://www.ozon.ru/search/?text=${q}`;
    case 'wb':
    case 'wildberries':
      return `https://www.wildberries.ru/catalog/0/search.aspx?search=${q}`;
    default:
      return `https://duckduckgo.com/?q=${q}`;
  }
}

/**
 * Parse key name / shortcut string (e.g. "Enter", "Control+a", "ArrowDown") into CDP Input.dispatchKeyEvent params.
 */
function parseKeyDescriptor(rawKey) {
  const parts = String(rawKey || 'Enter')
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);

  let modifiers = 0;
  let mainKey = 'Enter';

  for (const part of parts) {
    const low = part.toLowerCase();
    if (low === 'ctrl' || low === 'control') modifiers |= 2;
    else if (low === 'alt' || low === 'option') modifiers |= 1;
    else if (low === 'shift') modifiers |= 8;
    else if (low === 'meta' || low === 'cmd' || low === 'command' || low === 'win') modifiers |= 4;
    else mainKey = part;
  }

  const specialMap = {
    enter: { key: 'Enter', code: 'Enter', vk: 13, text: '\r' },
    return: { key: 'Enter', code: 'Enter', vk: 13, text: '\r' },
    tab: { key: 'Tab', code: 'Tab', vk: 9 },
    escape: { key: 'Escape', code: 'Escape', vk: 27 },
    esc: { key: 'Escape', code: 'Escape', vk: 27 },
    backspace: { key: 'Backspace', code: 'Backspace', vk: 8 },
    delete: { key: 'Delete', code: 'Delete', vk: 46 },
    space: { key: ' ', code: 'Space', vk: 32, text: ' ' },
    arrowup: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
    up: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
    arrowdown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
    down: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
    arrowleft: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 },
    left: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 },
    arrowright: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
    right: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
    pagedown: { key: 'PageDown', code: 'PageDown', vk: 34 },
    pageup: { key: 'PageUp', code: 'PageUp', vk: 33 },
    home: { key: 'Home', code: 'Home', vk: 36 },
    end: { key: 'End', code: 'End', vk: 35 },
  };

  const lowerMain = mainKey.toLowerCase();
  if (specialMap[lowerMain]) {
    return { ...specialMap[lowerMain], modifiers };
  }
  if (mainKey.length === 1) {
    const upper = mainKey.toUpperCase();
    const vk = upper.charCodeAt(0);
    const code = /^[A-Z]$/.test(upper) ? `Key${upper}` : /^[0-9]$/.test(upper) ? `Digit${upper}` : '';
    return {
      key: mainKey,
      code,
      vk,
      text: modifiers & 6 ? '' : mainKey,
      modifiers,
    };
  }
  return { key: mainKey, code: mainKey, vk: 0, modifiers };
}

/**
 * Lightweight zero-dep HTML -> compact readable text & numbered links extractor
 * used ONLY in HTTP Fallback Mode (when no Chromium/Edge binary exists on the system).
 */
export function parseHtmlFallback(html, baseUrl) {
  const src = String(html || '');
  const titleMatch = src.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const decodeEntities = (s) =>
    String(s || '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/\s+/g, ' ')
      .trim();

  const title = titleMatch ? decodeEntities(titleMatch[1]) : baseUrl;

  const cleaned = src
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ');

  const elements = [];
  const seenHref = new Set();
  const linkRe = /<a\b[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = linkRe.exec(cleaned)) !== null && elements.length < 50) {
    const rawHref = (m[1] || m[2] || m[3] || '').trim();
    const label = decodeEntities(m[4].replace(/<[^>]+>/g, ' '));
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) continue;
    let absHref = rawHref;
    try {
      absHref = new URL(rawHref, baseUrl).toString();
    } catch {
      continue;
    }
    if (seenHref.has(absHref)) continue;
    seenHref.add(absHref);
    elements.push({
      ref: elements.length + 1,
      tag: 'a',
      label: (label || absHref).slice(0, 90),
      href: absHref,
    });
  }

  const text = decodeEntities(
    cleaned
      .replace(/<(br|p|div|li|h[1-6]|tr|section|article)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title, elements, text };
}

/**
 * In-page DOM indexer script executed via CDP Runtime.evaluate.
 * Assigns data-oc-id="1..N" to visible interactive elements so 3B-10B models can click/type reliably by [ref].
 */
function buildDomSnapshotScript({ maxElements = 65, maxTextChars = 2800, filter = '' } = {}) {
  return `(() => {
    const maxEl = ${Number(maxElements) || 65};
    const maxText = ${Number(maxTextChars) || 2800};
    const filterQ = ${JSON.stringify(String(filter || '').trim().toLowerCase())};
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 860;

    // Clear stale markers
    try {
      document.querySelectorAll('[data-oc-id]').forEach(el => el.removeAttribute('data-oc-id'));
    } catch {}

    const selector = [
      'a[href]', 'button', 'input', 'textarea', 'select',
      '[role="button"]', '[role="link"]', '[role="textbox"]', '[role="searchbox"]',
      '[role="tab"]', '[role="menuitem"]', '[role="option"]', '[role="checkbox"]',
      '[contenteditable="true"]', '[onclick]', 'summary'
    ].join(',');

    const allNodes = Array.from(document.querySelectorAll(selector));
    const scored = [];

    const clean = (s, lim = 72) => String(s || '').replace(/\\s+/g, ' ').trim().slice(0, lim);

    for (const el of allNodes) {
      if (el.disabled && el.tagName !== 'A') continue;
      if (el.tagName === 'INPUT' && (el.type || '').toLowerCase() === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 4) continue;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;

      const inViewport = rect.bottom >= -40 && rect.top <= vh + 120 && rect.right >= 0 && rect.left <= vw + 40;
      const tag = el.tagName.toLowerCase();
      const type = tag === 'input' ? (el.type || 'text').toLowerCase() : '';
      const role = el.getAttribute('role') || '';
      const text = clean(el.innerText || el.textContent || el.value || '', 72);
      const aria = clean(el.getAttribute('aria-label') || el.getAttribute('title') || '', 60);
      const placeholder = clean(el.getAttribute('placeholder') || '', 60);
      const label = text || aria || placeholder || clean(el.getAttribute('name') || '', 40);
      const href = tag === 'a' ? (el.getAttribute('href') || '').slice(0, 120) : '';

      if (!label && tag !== 'input' && tag !== 'textarea' && tag !== 'select') continue;

      if (filterQ) {
        const hay = (label + ' ' + aria + ' ' + placeholder + ' ' + href + ' ' + tag + ' ' + type).toLowerCase();
        if (!hay.includes(filterQ)) continue;
      }

      // Prioritize in-viewport elements, then inputs/buttons above fold
      const priority = (inViewport ? 0 : 10000) + Math.max(0, rect.top) + (tag === 'input' || tag === 'textarea' ? -50 : 0);
      scored.push({ el, tag, type, role, label, aria, placeholder, href, value: clean(el.value || '', 50), inViewport, priority });
    }

    scored.sort((a, b) => a.priority - b.priority);
    const chosen = scored.slice(0, maxEl);
    const elements = chosen.map((item, idx) => {
      const ref = idx + 1;
      try { item.el.setAttribute('data-oc-id', String(ref)); } catch {}
      return {
        ref,
        tag: item.tag,
        type: item.type,
        role: item.role,
        label: item.label,
        placeholder: item.placeholder,
        value: item.tag === 'input' || item.tag === 'textarea' || item.tag === 'select' ? item.value : '',
        href: item.href,
        inViewport: item.inViewport,
      };
    });

    const rawText = (document.body && document.body.innerText ? document.body.innerText : '')
      .replace(/[ \\t]+/g, ' ')
      .replace(/\\n{3,}/g, '\\n\\n')
      .trim()
      .slice(0, maxText);

    const docH = Math.max(document.documentElement?.scrollHeight || 0, document.body?.scrollHeight || 0, vh);
    const scrollY = Math.round(window.scrollY || 0);
    const scrollPct = docH > vh ? Math.min(100, Math.round((scrollY / (docH - vh)) * 100)) : 100;

    return {
      url: location.href,
      title: document.title || location.href,
      scrollY,
      scrollHeight: docH,
      viewportHeight: vh,
      scrollPct,
      elements,
      text: rawText,
    };
  })()`;
}

/**
 * Format a browser snapshot cleanly and compactly for 3B-10B LLMs.
 */
export function formatSnapshotForModel(snap, tabs = [], note = '') {
  const lines = [];
  if (note) lines.push(note);
  lines.push(`URL: ${snap.url || 'about:blank'}`);
  lines.push(`Заголовок: ${snap.title || '(без заголовка)'}`);
  if (tabs && tabs.length > 0) {
    const tabStr = tabs
      .slice(0, 8)
      .map((t, i) => `[${i}${t.active ? '*' : ''}] ${(t.title || t.url || 'tab').slice(0, 35)}`)
      .join(' | ');
    lines.push(`Вкладки (${tabs.length}): ${tabStr}`);
  }
  if (snap.scrollHeight) {
    lines.push(`Прокрутка: ${snap.scrollPct ?? 0}% (${snap.scrollY ?? 0}/${snap.scrollHeight}px)`);
  }

  if (snap.elements && snap.elements.length > 0) {
    lines.push('');
    lines.push('Интерактивные элементы (используй ref для click/type/hover/select):');
    for (const el of snap.elements) {
      const kind = el.type ? `${el.tag}[${el.type}]` : el.role && el.tag === 'div' ? el.role : el.tag;
      const parts = [`[${el.ref}] ${kind}`];
      if (el.label) parts.push(`"${el.label}"`);
      if (el.placeholder && el.placeholder !== el.label) parts.push(`placeholder="${el.placeholder}"`);
      if (el.value && el.value !== el.label) parts.push(`val="${el.value}"`);
      if (el.href && el.tag === 'a') parts.push(`-> ${el.href.slice(0, 80)}`);
      lines.push(parts.join(' '));
    }
  }

  if (snap.text) {
    lines.push('');
    lines.push('Текст страницы:');
    lines.push(snap.text);
  }

  return lines.join('\n');
}

/**
 * Full real-browser automation controller powered by zero-dependency Chrome DevTools Protocol (CDP),
 * with automatic graceful HTTP Fetch fallback if no Chromium/Edge binary is installed.
 */
export class BrowserController {
  constructor(options = {}) {
    this.browserPath = options.browserPath || null;
    this.cdpPort = options.cdpPort || null; // optional attach to existing CDP server (also used in tests)
    this.cdpHost = options.cdpHost || '127.0.0.1';
    this.headless =
      options.headless !== undefined
        ? Boolean(options.headless)
        : process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
    this.profileDir = options.profileDir || path.join(os.homedir(), '.ollamacode', 'browser-profile');
    this.shotsDir = options.shotsDir || path.join(os.homedir(), '.ollamacode', 'browser-shots');
    this.downloadsDir = options.downloadsDir || path.join(os.homedir(), 'Downloads');

    this.proc = null;
    this.activePort = null;
    this.cdp = null;
    this.activeTargetId = null;
    this.executableUsed = null;
    this.mode = 'idle'; // 'idle' | 'cdp' | 'http-fallback'

    this.currentUrl = '';
    this.currentTitle = '';
    this.lastSnapshot = null;
    this.lastScreenshot = null; // { id, path, width, height, url, title, ts }
    this.shotsRegistry = new Map(); // id -> absPath

    // HTTP Fallback state
    this._httpHistory = [];
    this._httpIndex = -1;
    this._httpElements = [];
    this._httpCookies = '';
  }

  isRunning() {
    return (this.mode === 'cdp' && this.cdp && this.cdp.connected) || this.mode === 'http-fallback';
  }

  async getStatus() {
    let tabs = [];
    if (this.mode === 'cdp' && this.activePort) {
      try {
        tabs = await this._listTargets();
      } catch {
        tabs = [];
      }
    } else if (this.mode === 'http-fallback' && this.currentUrl) {
      tabs = [{ index: 0, id: 'http-0', title: this.currentTitle || this.currentUrl, url: this.currentUrl, active: true }];
    }
    return {
      running: this.isRunning(),
      mode: this.mode,
      headless: this.headless,
      executable: this.executableUsed || findBrowserExecutable(this.browserPath) || null,
      url: this.currentUrl,
      title: this.currentTitle,
      tabs,
      lastScreenshot: this.lastScreenshot
        ? {
            id: this.lastScreenshot.id,
            path: this.lastScreenshot.path,
            url: this.lastScreenshot.url,
            title: this.lastScreenshot.title,
            ts: this.lastScreenshot.ts,
          }
        : null,
    };
  }

  getShotPath(id) {
    return this.shotsRegistry.get(String(id || '')) || null;
  }

  async setHeadless(flag) {
    const next = Boolean(flag);
    if (this.headless === next) return;
    this.headless = next;
    if (this.mode === 'cdp' && this.proc) {
      await this.close();
    }
  }

  async ensureReady() {
    if (this.mode === 'cdp' && this.cdp && this.cdp.connected) {
      return 'cdp';
    }

    // Option A: attach to explicit cdpPort (e.g. user ran Chrome with --remote-debugging-port or tests)
    if (this.cdpPort) {
      this.activePort = this.cdpPort;
      await this._attachFirstTab();
      this.mode = 'cdp';
      return 'cdp';
    }

    // Option B: launch real installed Edge/Chrome/Brave/Chromium
    const exe = findBrowserExecutable(this.browserPath);
    if (!exe) {
      this.mode = 'http-fallback';
      return 'http-fallback';
    }

    await fsp.mkdir(this.profileDir, { recursive: true });
    await fsp.mkdir(this.shotsDir, { recursive: true });

    const port = await getFreePort();
    const launchArgs = [
      `--remote-debugging-port=${port}`,
      '--remote-allow-origins=*',
      `--user-data-dir=${this.profileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-popup-blocking',
      '--disable-background-timer-throttling',
      `--window-size=${DEFAULT_VIEWPORT.width},${DEFAULT_VIEWPORT.height}`,
    ];
    if (this.headless) {
      launchArgs.push('--headless=new', '--disable-gpu');
    }
    if (process.platform === 'linux' && typeof process.getuid === 'function' && process.getuid() === 0) {
      launchArgs.push('--no-sandbox');
    }
    launchArgs.push('about:blank');

    const child = spawn(exe, launchArgs, {
      stdio: 'ignore',
      detached: false,
      windowsHide: this.headless,
    });

    this.proc = child;
    this.executableUsed = exe;
    this.activePort = port;

    child.once('exit', () => {
      if (this.proc === child) {
        this.proc = null;
        this.activePort = null;
        this.cdp?.close();
        this.cdp = null;
        this.mode = 'idle';
      }
    });

    // Wait for DevTools HTTP endpoint to come alive
    const deadline = Date.now() + 12000;
    let lastErr = null;
    while (Date.now() < deadline) {
      if (!this.proc) break;
      try {
        const list = await httpJsonRequest(`http://${this.cdpHost}:${port}/json/list`, 'GET', 1500);
        if (Array.isArray(list) && list.some((t) => t.type === 'page' && t.webSocketDebuggerUrl)) {
          await this._attachFirstTab();
          this.mode = 'cdp';
          return 'cdp';
        }
      } catch (err) {
        lastErr = err;
      }
      await sleep(220);
    }

    // If launching failed (e.g. broken sandbox/display), close proc & fall back cleanly to HTTP mode
    await this.close();
    this.mode = 'http-fallback';
    this._lastLaunchError = lastErr?.message || 'Не удалось запустить Chromium CDP';
    return 'http-fallback';
  }

  async _listTargets() {
    if (!this.activePort) return [];
    const list = await httpJsonRequest(`http://${this.cdpHost}:${this.activePort}/json/list`, 'GET', 3000);
    if (!Array.isArray(list)) return [];
    return list
      .filter((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      .map((t, idx) => ({
        index: idx,
        id: t.id,
        title: t.title || t.url || 'Вкладка',
        url: t.url || '',
        wsUrl: t.webSocketDebuggerUrl,
        active: t.id === this.activeTargetId,
      }));
  }

  async _attachTarget(target) {
    if (this.cdp) {
      this.cdp.close();
      this.cdp = null;
    }
    const client = new CdpClient(target.wsUrl);
    await client.connect(8000);
    this.cdp = client;
    this.activeTargetId = target.id;
    this.currentUrl = target.url || this.currentUrl;
    this.currentTitle = target.title || this.currentTitle;

    // Enable essential CDP domains
    await Promise.allSettled([
      client.send('Page.enable'),
      client.send('Runtime.enable'),
      client.send('DOM.enable'),
      client.send('Network.enable'),
    ]);

    client.on('Page.frameNavigated', (params) => {
      if (!params?.frame?.parentId && params?.frame?.url) {
        this.currentUrl = params.frame.url;
      }
    });

    client.on('close', () => {
      if (this.cdp === client) {
        this.cdp = null;
      }
    });

    return client;
  }

  async _attachFirstTab() {
    let tabs = await this._listTargets();
    if (tabs.length === 0) {
      // Create a fresh tab if none exist
      await this._openTargetEndpoint('about:blank');
      tabs = await this._listTargets();
    }
    if (tabs.length === 0) throw new Error('В браузере не найдено доступных вкладок');
    await this._attachTarget(tabs[0]);
  }

  async _openTargetEndpoint(url) {
    const encoded = encodeURIComponent(url || 'about:blank');
    const endpoint = `http://${this.cdpHost}:${this.activePort}/json/new?${encoded}`;
    try {
      return await httpJsonRequest(endpoint, 'PUT', 5000);
    } catch {
      return await httpJsonRequest(endpoint, 'GET', 5000);
    }
  }

  async _eval(expression, timeoutMs = 15000) {
    const res = await this.cdp.send(
      'Runtime.evaluate',
      {
        expression,
        awaitPromise: true,
        returnByValue: true,
      },
      timeoutMs
    );
    if (res.exceptionDetails) {
      const msg =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        'Ошибка выполнения JS на странице';
      throw new Error(msg);
    }
    return res.result ? res.result.value : undefined;
  }

  async _captureSnapshot({ full = false, filter = '' } = {}) {
    const snap = await this._eval(
      buildDomSnapshotScript({
        maxElements: full ? 95 : 65,
        maxTextChars: full ? 7000 : 2800,
        filter,
      }),
      12000
    );
    if (snap && typeof snap === 'object') {
      this.currentUrl = snap.url || this.currentUrl;
      this.currentTitle = snap.title || this.currentTitle;
      this.lastSnapshot = snap;
    }
    return snap || { url: this.currentUrl, title: this.currentTitle, elements: [], text: '' };
  }

  async _resolveElementGeometry({ ref, selector, text, x, y } = {}) {
    if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) {
      return { found: true, x, y, desc: `(${Math.round(x)}, ${Math.round(y)})` };
    }

    const res = await this._eval(`(() => {
      const refNum = ${ref !== undefined && ref !== null ? JSON.stringify(String(ref).replace(/^\[|\]$/g, '')) : 'null'};
      const sel = ${selector ? JSON.stringify(String(selector)) : 'null'};
      const txt = ${text ? JSON.stringify(String(text).trim().toLowerCase()) : 'null'};

      let el = null;
      if (refNum) {
        el = document.querySelector('[data-oc-id="' + CSS.escape(refNum) + '"]');
      }
      if (!el && sel) {
        try { el = document.querySelector(sel); } catch {}
      }
      if (!el && txt) {
        const candidates = Array.from(document.querySelectorAll('a,button,input,textarea,select,[role="button"],[role="link"],[role="textbox"],[role="tab"],[role="menuitem"],label,summary'));
        let best = null;
        let bestScore = -1;
        for (const c of candidates) {
          const r = c.getBoundingClientRect();
          if (r.width < 3 || r.height < 3) continue;
          const hay = [
            c.innerText || c.textContent || '',
            c.getAttribute('aria-label') || '',
            c.getAttribute('placeholder') || '',
            c.getAttribute('title') || '',
            c.getAttribute('name') || '',
            c.value || ''
          ].join(' ').replace(/\\s+/g, ' ').trim().toLowerCase();
          if (!hay) continue;
          let score = -1;
          if (hay === txt) score = 100;
          else if (hay.startsWith(txt)) score = 80;
          else if (hay.includes(txt)) score = 60;
          if (score > bestScore) {
            bestScore = score;
            best = c;
          }
        }
        el = best;
      }

      if (!el) return { found: false };

      try {
        el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
      } catch {
        try { el.scrollIntoView(); } catch {}
      }
      const rect = el.getBoundingClientRect();
      const label = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.tagName || '')
        .replace(/\\s+/g, ' ').trim().slice(0, 50);
      return {
        found: true,
        x: Math.round(rect.left + rect.width / 2),
        y: Math.round(rect.top + rect.height / 2),
        tag: el.tagName.toLowerCase(),
        type: (el.type || '').toLowerCase(),
        desc: el.tagName.toLowerCase() + (label ? ' "' + label + '"' : ''),
        ocId: el.getAttribute('data-oc-id') || '',
      };
    })()`);

    return res || { found: false };
  }

  /**
   * Main unified entry point for all browser actions.
   */
  async execute(rawAction, args = {}, { resolvePath } = {}) {
    const action = normalizeBrowserAction(rawAction);

    if (action === 'close') {
      await this.close();
      return {
        ok: true,
        action: 'close',
        summary: 'Браузер закрыт',
        output: 'Браузер успешно закрыт.',
      };
    }

    if (action === 'download') {
      return await this._actionDownload(args, resolvePath);
    }

    const mode = await this.ensureReady();
    if (mode === 'http-fallback') {
      return await this._executeHttpFallback(action, args, resolvePath);
    }

    switch (action) {
      case 'open': {
        const url = normalizeUrl(args.url || args.target || args.query || 'about:blank');
        const loadP = this.cdp.waitForEvent('Page.loadEventFired', 10000);
        await this.cdp.send('Page.navigate', { url });
        await loadP;
        await sleep(350);
        const snap = await this._captureSnapshot({ full: Boolean(args.full) });
        const tabs = await this._listTargets().catch(() => []);
        return {
          ok: true,
          action: 'open',
          url: snap.url,
          title: snap.title,
          summary: `Открыт сайт ${snap.url}`,
          output: formatSnapshotForModel(snap, tabs),
        };
      }

      case 'search': {
        const query = String(args.query || args.text || args.value || '').trim();
        if (!query) {
          return { ok: false, action: 'search', error: 'Не указан поисковый запрос (query).' };
        }
        const url = buildSearchUrl(query, args.engine || 'duckduckgo');
        const loadP = this.cdp.waitForEvent('Page.loadEventFired', 10000);
        await this.cdp.send('Page.navigate', { url });
        await loadP;
        await sleep(550);
        const snap = await this._captureSnapshot({ full: Boolean(args.full) });
        const tabs = await this._listTargets().catch(() => []);
        return {
          ok: true,
          action: 'search',
          url: snap.url,
          title: snap.title,
          summary: `Поиск в интернете: «${query}»`,
          output: formatSnapshotForModel(snap, tabs, `Результаты поиска по запросу «${query}»:`),
        };
      }

      case 'snapshot': {
        const snap = await this._captureSnapshot({ full: Boolean(args.full), filter: args.filter || '' });
        const tabs = await this._listTargets().catch(() => []);
        return {
          ok: true,
          action: 'snapshot',
          url: snap.url,
          title: snap.title,
          summary: `Снимок страницы ${snap.title || snap.url}`,
          output: formatSnapshotForModel(snap, tabs),
        };
      }

      case 'click': {
        const geom = await this._resolveElementGeometry({
          ref: args.ref,
          selector: args.selector,
          text: args.text || args.target,
          x: args.x,
          y: args.y,
        });
        if (!geom.found) {
          return {
            ok: false,
            action: 'click',
            error: `Элемент для клика не найден (ref=${args.ref ?? '-'}, selector=${args.selector ?? '-'}, text=${args.text ?? '-'}). Сделайте snapshot чтобы увидеть актуальные номера [ref].`,
          };
        }

        const button = args.right ? 'right' : 'left';
        const clickCount = args.double ? 2 : 1;
        await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: geom.x, y: geom.y });
        await this.cdp.send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x: geom.x,
          y: geom.y,
          button,
          clickCount,
        });
        await this.cdp.send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x: geom.x,
          y: geom.y,
          button,
          clickCount,
        });

        // Wait briefly for possible SPA update or navigation
        await Promise.race([this.cdp.waitForEvent('Page.loadEventFired', 2500), sleep(550)]);
        await sleep(250);
        const snap = await this._captureSnapshot();
        const tabs = await this._listTargets().catch(() => []);
        return {
          ok: true,
          action: 'click',
          url: snap.url,
          title: snap.title,
          summary: `Клик по ${args.ref ? `[${args.ref}] ` : ''}${geom.desc}`,
          output: formatSnapshotForModel(snap, tabs, `Выполнен клик по ${geom.desc}.`),
        };
      }

      case 'hover': {
        const geom = await this._resolveElementGeometry({
          ref: args.ref,
          selector: args.selector,
          text: args.text || args.target,
          x: args.x,
          y: args.y,
        });
        if (!geom.found) {
          return { ok: false, action: 'hover', error: 'Элемент для наведения не найден.' };
        }
        await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: geom.x, y: geom.y });
        await sleep(300);
        const snap = await this._captureSnapshot();
        return {
          ok: true,
          action: 'hover',
          url: snap.url,
          title: snap.title,
          summary: `Наведение на ${geom.desc}`,
          output: formatSnapshotForModel(snap, [], `Курсор наведён на ${geom.desc}.`),
        };
      }

      case 'type': {
        const inputValue = String(args.value ?? args.text ?? '');
        const hasTarget = args.ref !== undefined || args.selector || (args.text && args.value !== undefined);
        let desc = 'активное поле';
        if (hasTarget) {
          const geom = await this._resolveElementGeometry({
            ref: args.ref,
            selector: args.selector,
            text: args.value !== undefined ? args.text : undefined,
          });
          if (!geom.found) {
            return {
              ok: false,
              action: 'type',
              error: `Поле ввода не найдено (ref=${args.ref ?? '-'}, selector=${args.selector ?? '-'}).`,
            };
          }
          desc = geom.desc;
          // Click to focus genuinely
          await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: geom.x, y: geom.y });
          await this.cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: geom.x, y: geom.y, button: 'left', clickCount: 1 });
          await this.cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: geom.x, y: geom.y, button: 'left', clickCount: 1 });
          await sleep(80);

          if (args.clear !== false) {
            // Select all & clear cleanly for inputs / textareas / contenteditable
            await this._eval(`(() => {
              const el = document.activeElement;
              if (!el) return;
              if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                el.select?.();
              } else if (el.isContentEditable) {
                const r = document.createRange();
                r.selectNodeContents(el);
                const sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(r);
              }
            })()`);
            await this.cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
            await this.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
          }
        }

        if (inputValue) {
          // Input.insertText supports Cyrillic, Unicode, and Emoji seamlessly!
          await this.cdp.send('Input.insertText', { text: inputValue });
        }

        if (args.submit || args.enter) {
          const loadP = this.cdp.waitForEvent('Page.loadEventFired', 4000);
          await this.cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
          await this.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
          await Promise.race([loadP, sleep(750)]);
        } else {
          await sleep(180);
        }

        const snap = await this._captureSnapshot();
        return {
          ok: true,
          action: 'type',
          url: snap.url,
          title: snap.title,
          summary: `Введён текст в ${desc}${args.submit ? ' + Enter' : ''}`,
          output: formatSnapshotForModel(snap, [], `Введён текст «${inputValue.slice(0, 60)}» в ${desc}.`),
        };
      }

      case 'press': {
        const keySpec = parseKeyDescriptor(args.key || args.value || 'Enter');
        await this.cdp.send('Input.dispatchKeyEvent', {
          type: 'rawKeyDown',
          key: keySpec.key,
          code: keySpec.code,
          windowsVirtualKeyCode: keySpec.vk,
          modifiers: keySpec.modifiers,
          ...(keySpec.text ? { text: keySpec.text } : {}),
        });
        await this.cdp.send('Input.dispatchKeyEvent', {
          type: 'keyUp',
          key: keySpec.key,
          code: keySpec.code,
          windowsVirtualKeyCode: keySpec.vk,
          modifiers: keySpec.modifiers,
        });
        await sleep(350);
        const snap = await this._captureSnapshot();
        return {
          ok: true,
          action: 'press',
          url: snap.url,
          title: snap.title,
          summary: `Нажата клавиша ${args.key || 'Enter'}`,
          output: formatSnapshotForModel(snap, [], `Нажата клавиша ${args.key || 'Enter'}.`),
        };
      }

      case 'select': {
        const targetVal = String(args.value ?? args.text ?? '');
        const okSelect = await this._eval(`(() => {
          const refNum = ${args.ref !== undefined ? JSON.stringify(String(args.ref)) : 'null'};
          const sel = ${args.selector ? JSON.stringify(String(args.selector)) : 'null'};
          let el = refNum ? document.querySelector('[data-oc-id="' + CSS.escape(refNum) + '"]') : null;
          if (!el && sel) el = document.querySelector(sel);
          if (!el || el.tagName !== 'SELECT') return { ok: false, error: 'Элемент <select> не найден' };
          const want = ${JSON.stringify(targetVal.toLowerCase())};
          const opt = Array.from(el.options).find(o => o.value.toLowerCase() === want || o.text.trim().toLowerCase() === want || o.text.trim().toLowerCase().includes(want));
          if (!opt) return { ok: false, error: 'Опция не найдена в списке' };
          el.value = opt.value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return { ok: true, chosen: opt.text.trim() };
        })()`);
        if (!okSelect?.ok) {
          return { ok: false, action: 'select', error: okSelect?.error || 'Не удалось выбрать значение' };
        }
        await sleep(250);
        const snap = await this._captureSnapshot();
        return {
          ok: true,
          action: 'select',
          url: snap.url,
          title: snap.title,
          summary: `Выбрано «${okSelect.chosen}»`,
          output: formatSnapshotForModel(snap, [], `В списке выбрано значение «${okSelect.chosen}».`),
        };
      }

      case 'upload': {
        const rawPath = args.path || args.file;
        if (!rawPath) return { ok: false, action: 'upload', error: 'Укажите путь к файлу (path) для загрузки.' };
        const absPath = resolvePath ? resolvePath(rawPath) : path.resolve(rawPath);
        if (!fs.existsSync(absPath)) {
          return { ok: false, action: 'upload', error: `Файл не найден на диске: ${absPath}` };
        }
        const cssSel = args.ref
          ? `[data-oc-id="${String(args.ref).replace(/"/g, '')}"]`
          : args.selector || 'input[type="file"]';
        const doc = await this.cdp.send('DOM.getDocument', { depth: -1 });
        const node = await this.cdp.send('DOM.querySelector', {
          nodeId: doc.root.nodeId,
          selector: cssSel,
        });
        if (!node?.nodeId) {
          return { ok: false, action: 'upload', error: `Поле <input type="file"> не найдено (${cssSel}).` };
        }
        await this.cdp.send('DOM.setFileInputFiles', {
          nodeId: node.nodeId,
          files: [absPath],
        });
        await sleep(300);
        const snap = await this._captureSnapshot();
        return {
          ok: true,
          action: 'upload',
          url: snap.url,
          title: snap.title,
          summary: `Загружен файл ${path.basename(absPath)}`,
          output: formatSnapshotForModel(snap, [], `Файл ${absPath} успешно прикреплён в форму.`),
        };
      }

      case 'scroll': {
        const dir = String(args.direction || 'down').toLowerCase();
        const amount = Math.min(5000, Math.max(100, Number(args.amount) || 650));
        await this._eval(`(() => {
          const dir = ${JSON.stringify(dir)};
          const amt = ${amount};
          if (dir === 'top') window.scrollTo(0, 0);
          else if (dir === 'bottom') window.scrollTo(0, document.body.scrollHeight || 999999);
          else if (dir === 'up') window.scrollBy(0, -amt);
          else if (dir === 'left') window.scrollBy(-amt, 0);
          else if (dir === 'right') window.scrollBy(amt, 0);
          else window.scrollBy(0, amt);
        })()`);
        await sleep(250);
        const snap = await this._captureSnapshot();
        return {
          ok: true,
          action: 'scroll',
          url: snap.url,
          title: snap.title,
          summary: `Прокрутка (${dir}) — ${snap.scrollPct ?? 0}%`,
          output: formatSnapshotForModel(snap),
        };
      }

      case 'back':
      case 'forward': {
        const hist = await this.cdp.send('Page.getNavigationHistory');
        const nextIdx = action === 'back' ? hist.currentIndex - 1 : hist.currentIndex + 1;
        if (!hist.entries || nextIdx < 0 || nextIdx >= hist.entries.length) {
          return {
            ok: false,
            action,
            error: action === 'back' ? 'Нельзя вернуться назад — начало истории.' : 'Нет следующей страницы в истории.',
          };
        }
        const loadP = this.cdp.waitForEvent('Page.loadEventFired', 6000);
        await this.cdp.send('Page.navigateToHistoryEntry', { entryId: hist.entries[nextIdx].id });
        await Promise.race([loadP, sleep(1200)]);
        await sleep(250);
        const snap = await this._captureSnapshot();
        return {
          ok: true,
          action,
          url: snap.url,
          title: snap.title,
          summary: action === 'back' ? `Назад -> ${snap.url}` : `Вперёд -> ${snap.url}`,
          output: formatSnapshotForModel(snap),
        };
      }

      case 'reload': {
        const loadP = this.cdp.waitForEvent('Page.loadEventFired', 8000);
        await this.cdp.send('Page.reload', { ignoreCache: Boolean(args.hard) });
        await Promise.race([loadP, sleep(1500)]);
        await sleep(250);
        const snap = await this._captureSnapshot();
        return {
          ok: true,
          action: 'reload',
          url: snap.url,
          title: snap.title,
          summary: `Страница обновлена (${snap.url})`,
          output: formatSnapshotForModel(snap),
        };
      }

      case 'wait': {
        const ms = Math.min(15000, Math.max(100, Number(args.ms || args.timeout) || 1500));
        if (args.selector || args.text) {
          const deadline = Date.now() + Math.min(15000, Number(args.timeout) || 8000);
          let matched = false;
          while (Date.now() < deadline) {
            const ok = await this._eval(`(() => {
              const sel = ${args.selector ? JSON.stringify(String(args.selector)) : 'null'};
              const txt = ${args.text ? JSON.stringify(String(args.text).toLowerCase()) : 'null'};
              if (sel && document.querySelector(sel)) return true;
              if (txt && (document.body?.innerText || '').toLowerCase().includes(txt)) return true;
              return false;
            })()`);
            if (ok) {
              matched = true;
              break;
            }
            await sleep(250);
          }
          const snap = await this._captureSnapshot();
          return {
            ok: matched,
            action: 'wait',
            url: snap.url,
            title: snap.title,
            summary: matched ? 'Ожидаемый элемент появился' : 'Таймаут ожидания элемента',
            output: formatSnapshotForModel(snap, [], matched ? 'Элемент появился на странице.' : 'Элемент не появился за отведённое время.'),
          };
        }
        await sleep(ms);
        const snap = await this._captureSnapshot();
        return {
          ok: true,
          action: 'wait',
          url: snap.url,
          title: snap.title,
          summary: `Ожидание ${ms} мс`,
          output: formatSnapshotForModel(snap),
        };
      }

      case 'screenshot': {
        await fsp.mkdir(this.shotsDir, { recursive: true });
        const shotRes = await this.cdp.send('Page.captureScreenshot', {
          format: 'png',
          captureBeyondViewport: Boolean(args.full_page),
        });
        const b64 = shotRes?.data || '';
        if (!b64) return { ok: false, action: 'screenshot', error: 'Браузер не вернул изображение скриншота.' };
        const buf = Buffer.from(b64, 'base64');
        const id = `${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
        const outPath = args.path
          ? resolvePath
            ? resolvePath(args.path)
            : path.resolve(args.path)
          : path.join(this.shotsDir, `shot-${id}.png`);
        await fsp.mkdir(path.dirname(outPath), { recursive: true });
        await fsp.writeFile(outPath, buf);

        this.shotsRegistry.set(id, outPath);
        if (this.shotsRegistry.size > 40) {
          const oldest = this.shotsRegistry.keys().next().value;
          this.shotsRegistry.delete(oldest);
        }

        const shotMeta = {
          id,
          path: outPath,
          size: buf.length,
          url: this.currentUrl,
          title: this.currentTitle,
          ts: Date.now(),
        };
        this.lastScreenshot = shotMeta;

        return {
          ok: true,
          action: 'screenshot',
          url: this.currentUrl,
          title: this.currentTitle,
          path: outPath,
          screenshotId: id,
          imageBase64: b64,
          summary: `Скриншот сохранён (${path.basename(outPath)})`,
          output: `Скриншот текущей страницы (${this.currentUrl}) сохранён: ${outPath} (${(buf.length / 1024).toFixed(1)} КБ).`,
        };
      }

      case 'eval': {
        const code = String(args.code || args.script || args.expression || args.value || '').trim();
        if (!code) return { ok: false, action: 'eval', error: 'Не передан JS-код (code).' };
        // Support both plain expressions (`document.title`) and statement blocks (`const x = 1; return x;`)
        const wrapped = /\breturn\b/.test(code) ? `(async () => {\n${code}\n})()` : `(async () => (\n${code}\n))()`;
        const val = await this._eval(wrapped, 15000);
        let serialized;
        try {
          serialized = typeof val === 'string' ? val : JSON.stringify(val, null, 2);
        } catch {
          serialized = String(val);
        }
        if (serialized === undefined) serialized = 'undefined';
        if (serialized.length > 8000) serialized = `${serialized.slice(0, 8000)}\n... [обрезано]`;
        return {
          ok: true,
          action: 'eval',
          url: this.currentUrl,
          title: this.currentTitle,
          summary: 'Выполнен JavaScript на странице',
          output: `Результат JS:\n${serialized}`,
        };
      }

      case 'tabs': {
        const tabs = await this._listTargets();
        const lines = tabs.map((t) => `[${t.index}${t.active ? '*' : ''}] ${t.title} — ${t.url}`);
        return {
          ok: true,
          action: 'tabs',
          tabs,
          summary: `Открыто вкладок: ${tabs.length}`,
          output: lines.length ? `Открытые вкладки:\n${lines.join('\n')}` : 'Нет открытых вкладок.',
        };
      }

      case 'new_tab': {
        const url = args.url ? normalizeUrl(args.url) : 'about:blank';
        const created = await this._openTargetEndpoint(url);
        const tabs = await this._listTargets();
        const target = tabs.find((t) => t.id === created?.id) || tabs[tabs.length - 1];
        if (target) {
          await this._attachTarget(target);
          await this.cdp.send('Page.bringToFront').catch(() => {});
          if (url !== 'about:blank') await sleep(600);
        }
        const snap = await this._captureSnapshot();
        const refreshedTabs = await this._listTargets().catch(() => []);
        return {
          ok: true,
          action: 'new_tab',
          url: snap.url,
          title: snap.title,
          summary: `Открыта новая вкладка (${snap.url})`,
          output: formatSnapshotForModel(snap, refreshedTabs, 'Открыта новая вкладка.'),
        };
      }

      case 'switch_tab': {
        const tabs = await this._listTargets();
        let target = null;
        if (args.tab !== undefined && args.tab !== null && !Number.isNaN(Number(args.tab))) {
          target = tabs[Number(args.tab)] || null;
        } else if (args.id) {
          target = tabs.find((t) => t.id === args.id) || null;
        } else if (args.url || args.text || args.query) {
          const q = String(args.url || args.text || args.query).toLowerCase();
          target = tabs.find((t) => t.title.toLowerCase().includes(q) || t.url.toLowerCase().includes(q)) || null;
        }
        if (!target) {
          return { ok: false, action: 'switch_tab', error: 'Вкладка не найдена. Вызовите action="tabs" для списка.' };
        }
        await this._attachTarget(target);
        await this.cdp.send('Page.bringToFront').catch(() => {});
        const snap = await this._captureSnapshot();
        const refreshedTabs = await this._listTargets().catch(() => []);
        return {
          ok: true,
          action: 'switch_tab',
          url: snap.url,
          title: snap.title,
          summary: `Переключено на вкладку [${target.index}] ${snap.title}`,
          output: formatSnapshotForModel(snap, refreshedTabs),
        };
      }

      case 'close_tab': {
        const tabs = await this._listTargets();
        let target = null;
        if (args.tab !== undefined && args.tab !== null && !Number.isNaN(Number(args.tab))) {
          target = tabs[Number(args.tab)] || null;
        } else if (args.id) {
          target = tabs.find((t) => t.id === args.id) || null;
        } else {
          target = tabs.find((t) => t.active) || tabs[0] || null;
        }
        if (!target) return { ok: false, action: 'close_tab', error: 'Нет вкладки для закрытия.' };
        await httpJsonRequest(`http://${this.cdpHost}:${this.activePort}/json/close/${target.id}`, 'GET', 4000).catch(() => {});
        await sleep(250);
        const remaining = await this._listTargets().catch(() => []);
        if (remaining.length > 0) {
          await this._attachTarget(remaining[0]);
        } else {
          this.cdp?.close();
          this.cdp = null;
          this.activeTargetId = null;
        }
        return {
          ok: true,
          action: 'close_tab',
          summary: `Вкладка закрыта (осталось ${remaining.length})`,
          output: `Вкладка «${target.title}» закрыта. Осталось вкладок: ${remaining.length}.`,
        };
      }

      case 'cookies': {
        const modeOp = String(args.mode || 'get').toLowerCase();
        if (modeOp === 'clear') {
          await this.cdp.send('Network.clearBrowserCookies');
          return { ok: true, action: 'cookies', summary: 'Cookies очищены', output: 'Все cookies браузера очищены.' };
        }
        if (modeOp === 'set' && args.name && args.value !== undefined) {
          await this.cdp.send('Network.setCookie', {
            name: String(args.name),
            value: String(args.value),
            url: args.url || this.currentUrl || 'https://example.com',
          });
          return { ok: true, action: 'cookies', summary: `Cookie ${args.name} установлен`, output: `Cookie ${args.name} сохранён.` };
        }
        const res = await this.cdp.send('Network.getCookies', this.currentUrl ? { urls: [this.currentUrl] } : {});
        const list = (res.cookies || []).slice(0, 30).map((c) => `${c.name}=${String(c.value).slice(0, 40)} (${c.domain})`);
        return {
          ok: true,
          action: 'cookies',
          summary: `Найдено cookies: ${(res.cookies || []).length}`,
          output: list.length ? `Cookies:\n${list.join('\n')}` : 'Cookies для этой страницы отсутствуют.',
        };
      }

      default:
        return {
          ok: false,
          action,
          error: `Неизвестное действие браузера: "${rawAction}". Доступны: open, search, snapshot, click, type, press, hover, select, upload, scroll, back, forward, reload, wait, screenshot, eval, tabs, new_tab, switch_tab, close_tab, cookies, download, close.`,
        };
    }
  }

  async _actionDownload(args, resolvePath) {
    const url = normalizeUrl(args.url || this.currentUrl);
    if (!url || url === 'about:blank') {
      return { ok: false, action: 'download', error: 'Укажите URL для скачивания (url).' };
    }

    const headers = { 'User-Agent': USER_AGENT };
    if (this.mode === 'cdp' && this.cdp?.connected) {
      try {
        const ck = await this.cdp.send('Network.getCookies', { urls: [url] });
        if (ck?.cookies?.length) {
          headers.Cookie = ck.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
        }
      } catch {
        // ignore
      }
    }

    const res = await fetch(url, { headers, redirect: 'follow' });
    if (!res.ok) {
      return { ok: false, action: 'download', error: `Ошибка скачивания HTTP ${res.status} (${url})` };
    }
    const buf = Buffer.from(await res.arrayBuffer());

    let outPath;
    if (args.path) {
      outPath = resolvePath ? resolvePath(args.path) : path.resolve(args.path);
    } else {
      const uObj = new URL(url);
      let baseName = path.basename(uObj.pathname) || `download-${Date.now()}.bin`;
      baseName = baseName.replace(/[<>:"/\\|?*]/g, '_');
      outPath = path.join(this.downloadsDir, baseName);
    }
    await fsp.mkdir(path.dirname(outPath), { recursive: true });
    await fsp.writeFile(outPath, buf);

    return {
      ok: true,
      action: 'download',
      path: outPath,
      summary: `Скачан файл ${path.basename(outPath)} (${(buf.length / 1024).toFixed(1)} КБ)`,
      output: `Файл успешно скачан с ${url} и сохранён в: ${outPath} (${buf.length} байт).`,
    };
  }

  /**
   * Graceful HTTP-only fallback when Chromium/Edge isn't installed on the host.
   */
  async _executeHttpFallback(action, args, resolvePath) {
    const fetchPage = async (targetUrl, pushHistory = true) => {
      const res = await fetch(targetUrl, {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          ...(this._httpCookies ? { Cookie: this._httpCookies } : {}),
        },
        redirect: 'follow',
      });
      const finalUrl = res.url || targetUrl;
      const body = await res.text();
      const parsed = parseHtmlFallback(body, finalUrl);
      this.currentUrl = finalUrl;
      this.currentTitle = parsed.title;
      this._httpElements = parsed.elements;
      if (pushHistory) {
        this._httpHistory = this._httpHistory.slice(0, this._httpIndex + 1);
        this._httpHistory.push(finalUrl);
        this._httpIndex = this._httpHistory.length - 1;
      }
      const snap = {
        url: finalUrl,
        title: parsed.title,
        elements: parsed.elements,
        text: parsed.text.slice(0, args.full ? 7000 : 2800),
      };
      this.lastSnapshot = snap;
      return snap;
    };

    if (action === 'open' || action === 'search') {
      const url =
        action === 'search'
          ? buildSearchUrl(args.query || args.text || '', args.engine || 'duckduckgo')
          : normalizeUrl(args.url || args.target || 'about:blank');
      const snap = await fetchPage(url, true);
      return {
        ok: true,
        action,
        url: snap.url,
        title: snap.title,
        summary: `${action === 'search' ? 'Поиск' : 'Открыт сайт'} (HTTP-режим): ${snap.url}`,
        output: formatSnapshotForModel(
          snap,
          [],
          'Примечание: Chrome/Edge не найден в системе, работает облегчённый HTTP-режим (чтение и переходы по ссылкам).'
        ),
      };
    }

    if (action === 'snapshot' && this.lastSnapshot) {
      return {
        ok: true,
        action: 'snapshot',
        url: this.currentUrl,
        title: this.currentTitle,
        summary: `Снимок страницы ${this.currentTitle}`,
        output: formatSnapshotForModel(this.lastSnapshot),
      };
    }

    if (action === 'click') {
      let href = null;
      if (args.ref) {
        const el = this._httpElements.find((e) => e.ref === Number(args.ref));
        href = el?.href || null;
      } else if (args.text) {
        const q = String(args.text).toLowerCase();
        const el = this._httpElements.find((e) => e.label.toLowerCase().includes(q));
        href = el?.href || null;
      }
      if (!href) {
        return { ok: false, action: 'click', error: 'Ссылка для перехода не найдена (в HTTP-режиме доступны только ссылки [ref]).' };
      }
      const snap = await fetchPage(href, true);
      return {
        ok: true,
        action: 'click',
        url: snap.url,
        title: snap.title,
        summary: `Переход по ссылке -> ${snap.url}`,
        output: formatSnapshotForModel(snap),
      };
    }

    if (action === 'back' && this._httpIndex > 0) {
      this._httpIndex -= 1;
      const snap = await fetchPage(this._httpHistory[this._httpIndex], false);
      return { ok: true, action: 'back', url: snap.url, title: snap.title, summary: `Назад -> ${snap.url}`, output: formatSnapshotForModel(snap) };
    }

    if (action === 'forward' && this._httpIndex < this._httpHistory.length - 1) {
      this._httpIndex += 1;
      const snap = await fetchPage(this._httpHistory[this._httpIndex], false);
      return { ok: true, action: 'forward', url: snap.url, title: snap.title, summary: `Вперёд -> ${snap.url}`, output: formatSnapshotForModel(snap) };
    }

    if (action === 'reload' && this.currentUrl) {
      const snap = await fetchPage(this.currentUrl, false);
      return { ok: true, action: 'reload', url: snap.url, title: snap.title, summary: `Обновлено ${snap.url}`, output: formatSnapshotForModel(snap) };
    }

    if (action === 'download') {
      return await this._actionDownload(args, resolvePath);
    }

    return {
      ok: false,
      action,
      error: `Действие "${action}" требует установленного Chrome / Edge / Brave (укажите путь в OLLAMACODE_BROWSER_PATH). В текущем HTTP-режиме доступны: open, search, snapshot, click (по ссылкам), back, forward, reload, download.`,
    };
  }

  async close() {
    if (this.cdp) {
      this.cdp.close();
      this.cdp = null;
    }
    if (this.proc) {
      const child = this.proc;
      this.proc = null;
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
    this.activePort = null;
    this.activeTargetId = null;
    this.mode = 'idle';
  }
}

export function normalizeBrowserAction(raw) {
  const a = String(raw || '').trim().toLowerCase();
  const map = {
    open: 'open',
    goto: 'open',
    go: 'open',
    navigate: 'open',
    visit: 'open',
    browse: 'open',
    url: 'open',
    search: 'search',
    google: 'search',
    find: 'search',
    web_search: 'search',
    snapshot: 'snapshot',
    read: 'snapshot',
    inspect: 'snapshot',
    content: 'snapshot',
    get_text: 'snapshot',
    state: 'snapshot',
    page: 'snapshot',
    click: 'click',
    tap: 'click',
    press_button: 'click',
    hover: 'hover',
    mouseover: 'hover',
    type: 'type',
    fill: 'type',
    input: 'type',
    write: 'type',
    press: 'press',
    key: 'press',
    hotkey: 'press',
    shortcut: 'press',
    select: 'select',
    choose: 'select',
    upload: 'upload',
    scroll: 'scroll',
    back: 'back',
    forward: 'forward',
    reload: 'reload',
    refresh: 'reload',
    wait: 'wait',
    sleep: 'wait',
    screenshot: 'screenshot',
    shot: 'screenshot',
    capture: 'screenshot',
    eval: 'eval',
    js: 'eval',
    javascript: 'eval',
    script: 'eval',
    execute: 'eval',
    tabs: 'tabs',
    list_tabs: 'tabs',
    new_tab: 'new_tab',
    open_tab: 'new_tab',
    switch_tab: 'switch_tab',
    focus_tab: 'switch_tab',
    close_tab: 'close_tab',
    cookies: 'cookies',
    cookie: 'cookies',
    download: 'download',
    close: 'close',
    quit: 'close',
    stop: 'close',
  };
  return map[a] || a;
}

export const READ_ONLY_BROWSER_ACTIONS = new Set([
  'open',
  'search',
  'snapshot',
  'scroll',
  'back',
  'forward',
  'reload',
  'wait',
  'screenshot',
  'tabs',
  'switch_tab',
  'close',
]);
