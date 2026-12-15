import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import https from 'https';
import crypto from 'crypto';
import { performance } from 'perf_hooks';

export const EXTERNAL_AUTH_TYPES = {
  NONE: 'none',
  BEARER: 'bearer',
  HEADER: 'header',
  QUERY: 'query',
  BASIC: 'basic',
};

export const EXTERNAL_API_TEMPLATES = [
  {
    id: 'custom_rest',
    name: 'Свой REST / JSON API',
    icon: '🔌',
    description: 'Любой сторонний HTTP/REST API, бэкенд, CRM или микросервис',
    baseUrl: 'https://api.example.com/v1',
    authType: 'bearer',
    authHeaderName: 'Authorization',
    authQueryParam: 'api_key',
    headers: { Accept: 'application/json' },
    endpoints: [
      { method: 'GET', path: '/status', description: 'Проверка доступности API' },
    ],
  },
  {
    id: 'telegram_bot',
    name: 'Telegram Bot API',
    icon: '✈️',
    description: 'Отправка сообщений, уведомлений и чтение обновлений через Telegram-бота',
    baseUrl: 'https://api.telegram.org/bot{token}',
    authType: 'none',
    authHeaderName: '',
    authQueryParam: '',
    headers: { 'Content-Type': 'application/json' },
    endpoints: [
      { method: 'GET', path: '/getMe', description: 'Проверить токен бота' },
      { method: 'POST', path: '/sendMessage', description: 'Отправить сообщение: {"chat_id":"...","text":"..."}' },
      { method: 'GET', path: '/getUpdates', description: 'Получить последние входящие сообщения' },
    ],
  },
  {
    id: 'discord_webhook',
    name: 'Discord Webhook',
    icon: '💬',
    description: 'Отправка сообщений и уведомлений в канал Discord по Webhook URL',
    baseUrl: 'https://discord.com/api/webhooks/ID/TOKEN',
    authType: 'none',
    authHeaderName: '',
    authQueryParam: '',
    headers: { 'Content-Type': 'application/json' },
    endpoints: [
      { method: 'POST', path: '', description: 'Отправить сообщение: {"content":"Привет из OllamaCode!"}' },
    ],
  },
  {
    id: 'openweather',
    name: 'OpenWeatherMap API',
    icon: '🌤️',
    description: 'Актуальная погода и прогноз по любому городу мира',
    baseUrl: 'https://api.openweathermap.org/data/2.5',
    authType: 'query',
    authHeaderName: '',
    authQueryParam: 'appid',
    headers: { Accept: 'application/json' },
    endpoints: [
      { method: 'GET', path: '/weather?q=Moscow&units=metric&lang=ru', description: 'Текущая погода' },
      { method: 'GET', path: '/forecast?q=Moscow&units=metric&lang=ru', description: 'Прогноз на 5 дней' },
    ],
  },
  {
    id: 'notion_api',
    name: 'Notion API',
    icon: '📝',
    description: 'Поиск, чтение и создание страниц и баз данных в Notion',
    baseUrl: 'https://api.notion.com/v1',
    authType: 'bearer',
    authHeaderName: 'Authorization',
    authQueryParam: '',
    headers: { 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
    endpoints: [
      { method: 'POST', path: '/search', description: 'Поиск страниц и баз: {"query":"..."}' },
      { method: 'GET', path: '/users/me', description: 'Проверить интеграцию Notion' },
    ],
  },
  {
    id: 'coingecko',
    name: 'CoinGecko Crypto API (без ключа)',
    icon: '🪙',
    description: 'Бесплатные курсы криптовалют в реальном времени без API-ключа',
    baseUrl: 'https://api.coingecko.com/api/v3',
    authType: 'none',
    authHeaderName: '',
    authQueryParam: '',
    headers: { Accept: 'application/json' },
    endpoints: [
      { method: 'GET', path: '/simple/price?ids=bitcoin,ethereum,toncoin&vs_currencies=usd,rub', description: 'Курсы BTC, ETH, TON' },
      { method: 'GET', path: '/ping', description: 'Проверка доступности CoinGecko' },
    ],
  },
  {
    id: 'webhook_n8n',
    name: 'Webhook / n8n / Make / Zapier',
    icon: '⚡',
    description: 'Запуск автоматизаций и сценариев через сторонний Webhook',
    baseUrl: 'https://hooks.example.com/webhook/my-flow',
    authType: 'header',
    authHeaderName: 'X-Webhook-Secret',
    authQueryParam: '',
    headers: { 'Content-Type': 'application/json' },
    endpoints: [
      { method: 'POST', path: '', description: 'Запустить сценарий с JSON-данными' },
    ],
  },
];

export function maskApiSecret(secret) {
  const s = String(secret || '').trim();
  if (!s) return '';
  if (s.length <= 6) return '••••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

/**
 * Parse headers entered either as a JSON object or as newline-separated `Key: Value` pairs.
 */
export function parseFlexibleHeaders(raw) {
  if (!raw) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      const key = String(k || '').trim();
      if (key && v !== undefined && v !== null) out[key] = String(v).trim();
    }
    return out;
  }
  const str = String(raw).trim();
  if (!str) return {};
  if (str.startsWith('{')) {
    try {
      const parsed = JSON.parse(str);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parseFlexibleHeaders(parsed);
      }
    } catch {
      // fall through to Key: Value parsing
    }
  }
  const out = {};
  for (const line of str.split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean || clean.startsWith('#')) continue;
    const idx = clean.indexOf(':');
    if (idx > 0) {
      const k = clean.slice(0, idx).trim();
      const v = clean.slice(idx + 1).trim();
      if (k) out[k] = v;
    }
  }
  return out;
}

/**
 * Parse a pasted `curl ...` command into a structured HTTP/REST API definition.
 */
export function parseCurlCommand(rawText) {
  const text = String(rawText || '')
    .replace(/\\\r?\n/g, ' ')
    .replace(/\^\r?\n/g, ' ')
    .trim();
  if (!text) return null;

  // Tokenize shell-like quotes cleanly
  const tokens = [];
  let cur = '';
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < text.length) {
        cur += text[++i];
      } else if (ch === quote) {
        quote = null;
      } else {
        cur += ch;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) {
        tokens.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur) tokens.push(cur);

  let method = '';
  let url = '';
  const headers = {};
  let data = '';

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'curl') continue;
    if ((t === '-X' || t === '--request') && i + 1 < tokens.length) {
      method = tokens[++i].toUpperCase();
    } else if ((t === '-H' || t === '--header') && i + 1 < tokens.length) {
      const h = tokens[++i];
      const idx = h.indexOf(':');
      if (idx > 0) {
        headers[h.slice(0, idx).trim()] = h.slice(idx + 1).trim();
      }
    } else if ((t === '-d' || t === '--data' || t === '--data-raw' || t === '--data-binary') && i + 1 < tokens.length) {
      data = tokens[++i];
    } else if ((t === '-u' || t === '--user') && i + 1 < tokens.length) {
      headers.__basicAuth = tokens[++i];
    } else if (/^https?:\/\//i.test(t)) {
      url = t;
    }
  }

  if (!url) return null;
  if (!method) method = data ? 'POST' : 'GET';

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    return null;
  }

  let authType = 'none';
  let authHeaderName = '';
  let authQueryParam = '';
  let apiKey = '';
  const cleanHeaders = {};

  if (headers.__basicAuth) {
    authType = 'basic';
    apiKey = headers.__basicAuth;
    delete headers.__basicAuth;
  }

  for (const [k, v] of Object.entries(headers)) {
    const kl = k.toLowerCase();
    if (kl === 'authorization' && /^bearer\s+/i.test(v)) {
      authType = 'bearer';
      authHeaderName = 'Authorization';
      apiKey = v.replace(/^bearer\s+/i, '').trim();
    } else if (kl === 'authorization' && /^basic\s+/i.test(v)) {
      authType = 'basic';
      apiKey = Buffer.from(v.replace(/^basic\s+/i, '').trim(), 'base64').toString('utf8');
    } else if (kl === 'x-api-key' || kl === 'api-key' || kl === 'x-goog-api-key' || kl === 'x-auth-token') {
      authType = 'header';
      authHeaderName = k;
      apiKey = v;
    } else {
      cleanHeaders[k] = v;
    }
  }

  // Check common query-string API keys if no header auth was found
  if (authType === 'none') {
    for (const qk of ['key', 'api_key', 'apikey', 'appid', 'token', 'access_token']) {
      if (parsedUrl.searchParams.has(qk)) {
        authType = 'query';
        authQueryParam = qk;
        apiKey = parsedUrl.searchParams.get(qk) || '';
        parsedUrl.searchParams.delete(qk);
        break;
      }
    }
  }

  const baseUrl = `${parsedUrl.origin}`;
  const reqPath = `${parsedUrl.pathname}${parsedUrl.search}`;

  return {
    name: parsedUrl.hostname.replace(/^api\./i, ''),
    url: parsedUrl.toString(),
    baseUrl,
    path: reqPath,
    method,
    authType,
    authHeaderName,
    authQueryParam,
    apiKey,
    headers: cleanHeaders,
    body: data,
  };
}

function safeWriteJsonAtomic(filePath, obj) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function httpRequestRaw({ url, method = 'GET', headers = {}, body = null, timeoutMs = 15000, maxResponseBytes = 256 * 1024 }) {
  return new Promise((resolve, reject) => {
    let target;
    try {
      target = new URL(url);
    } catch (err) {
      reject(new Error(`Некорректный URL: ${url}`));
      return;
    }
    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
      reject(new Error(`Неподдерживаемый протокол: ${target.protocol}`));
      return;
    }

    const isHttps = target.protocol === 'https:';
    const transport = isHttps ? https : http;
    const bodyBuf =
      body === null || body === undefined || body === ''
        ? null
        : Buffer.isBuffer(body)
          ? body
          : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8');

    const reqHeaders = {
      'User-Agent': 'OllamaCode/1.9',
      Accept: 'application/json, text/plain, */*',
      ...headers,
    };
    if (bodyBuf && !Object.keys(reqHeaders).some((k) => k.toLowerCase() === 'content-length')) {
      reqHeaders['Content-Length'] = bodyBuf.length;
    }
    if (bodyBuf && typeof body === 'object' && !Buffer.isBuffer(body) && !Object.keys(reqHeaders).some((k) => k.toLowerCase() === 'content-type')) {
      reqHeaders['Content-Type'] = 'application/json';
    }

    const t0 = performance.now();
    const req = transport.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || (isHttps ? 443 : 80),
        path: `${target.pathname}${target.search}`,
        method: String(method || 'GET').toUpperCase(),
        headers: reqHeaders,
        timeout: Math.max(1000, Math.min(60000, Number(timeoutMs) || 15000)),
      },
      (res) => {
        const chunks = [];
        let total = 0;
        let truncated = false;
        res.on('data', (chunk) => {
          if (total + chunk.length <= maxResponseBytes) {
            chunks.push(chunk);
            total += chunk.length;
          } else if (!truncated) {
            const rem = maxResponseBytes - total;
            if (rem > 0) chunks.push(chunk.subarray(0, rem));
            total = maxResponseBytes;
            truncated = true;
          }
        });
        res.on('end', () => {
          const latencyMs = Math.round(performance.now() - t0);
          const rawText = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(rawText);
          } catch {
            // plain text / HTML
          }
          resolve({
            ok: (res.statusCode || 0) >= 200 && (res.statusCode || 0) < 300,
            statusCode: res.statusCode || 0,
            statusMessage: res.statusMessage || '',
            latencyMs,
            headers: res.headers || {},
            text: rawText,
            json,
            truncated,
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Таймаут запроса (${timeoutMs} мс)`));
    });
    req.on('error', (err) => reject(err));
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

/**
 * ExternalApiManager — Universal manager for connecting ANY third-party REST/HTTP API
 * (Telegram, Discord, OpenWeather, Notion, CRM, custom backends, webhooks) to OllamaCode & the AI Agent.
 */
export class ExternalApiManager {
  constructor({ storageDir = null, configPath = null } = {}) {
    const baseDir = storageDir || path.join(os.homedir(), '.ollamacode');
    this.configPath = configPath || path.join(baseDir, 'external-apis.json');
    this.apis = [];
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.configPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        if (Array.isArray(parsed?.apis)) {
          this.apis = parsed.apis.map((a) => this._sanitizeApi(a)).filter((a) => a.baseUrl);
        }
      }
    } catch {
      this.apis = [];
    }
  }

  _save() {
    try {
      safeWriteJsonAtomic(this.configPath, { version: 1, apis: this.apis });
    } catch {
      // ignore read-only errors
    }
  }

  _sanitizeApi(raw, existing = null) {
    const id =
      String(raw?.id || existing?.id || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .slice(0, 48) || `api_${crypto.randomBytes(3).toString('hex')}`;
    const validAuth = Object.values(EXTERNAL_AUTH_TYPES);
    const authType = validAuth.includes(raw?.authType) ? raw.authType : (existing?.authType || 'none');
    const keepExistingKey =
      raw?.apiKey === undefined ||
      raw?.apiKey === null ||
      (typeof raw?.apiKey === 'string' && raw.apiKey.includes('••••'));
    const apiKey = keepExistingKey ? (existing?.apiKey || '') : String(raw.apiKey).trim();

    let baseUrl = String(raw?.baseUrl ?? existing?.baseUrl ?? '').trim();
    if (baseUrl && !/^https?:\/\//i.test(baseUrl)) {
      baseUrl = `https://${baseUrl}`;
    }
    baseUrl = baseUrl.replace(/\/+$/, '');

    const endpoints = Array.isArray(raw?.endpoints)
      ? raw.endpoints
          .filter((e) => e && typeof e === 'object')
          .map((e) => ({
            method: String(e.method || 'GET').toUpperCase().slice(0, 10),
            path: String(e.path || '').trim().slice(0, 240),
            description: String(e.description || '').trim().slice(0, 200),
          }))
          .slice(0, 20)
      : (existing?.endpoints || []);

    return {
      id,
      templateId: String(raw?.templateId || existing?.templateId || 'custom_rest').trim(),
      name: String(raw?.name || existing?.name || id).trim().slice(0, 80),
      description: String(raw?.description ?? existing?.description ?? '').trim().slice(0, 280),
      baseUrl,
      authType,
      authHeaderName: String(raw?.authHeaderName ?? existing?.authHeaderName ?? (authType === 'header' ? 'X-API-Key' : '')).trim().slice(0, 80),
      authQueryParam: String(raw?.authQueryParam ?? existing?.authQueryParam ?? (authType === 'query' ? 'api_key' : '')).trim().slice(0, 60),
      apiKey,
      headers: raw?.headers !== undefined ? parseFlexibleHeaders(raw.headers) : (existing?.headers || {}),
      endpoints,
      enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : (existing?.enabled !== false),
      timeoutMs: Math.max(2000, Math.min(60000, Number(raw?.timeoutMs ?? existing?.timeoutMs ?? 15000) || 15000)),
      lastTest: existing?.lastTest || null,
    };
  }

  _toPublic(api) {
    return {
      id: api.id,
      templateId: api.templateId,
      name: api.name,
      description: api.description,
      baseUrl: api.baseUrl,
      authType: api.authType,
      authHeaderName: api.authHeaderName,
      authQueryParam: api.authQueryParam,
      hasKey: Boolean(api.apiKey),
      apiKeyMasked: maskApiSecret(api.apiKey),
      headers: api.headers,
      endpoints: api.endpoints,
      enabled: api.enabled,
      timeoutMs: api.timeoutMs,
      lastTest: api.lastTest,
    };
  }

  getStatus() {
    return {
      apis: this.apis.map((a) => this._toPublic(a)),
      enabledCount: this.apis.filter((a) => a.enabled).length,
      templates: EXTERNAL_API_TEMPLATES,
    };
  }

  saveApi(input = {}) {
    const existing = input.id ? this.apis.find((a) => a.id === input.id) : null;
    const clean = this._sanitizeApi(input, existing);
    if (!clean.baseUrl) {
      throw new Error('Укажите Base URL стороннего API (например https://api.example.com/v1).');
    }
    if (existing) {
      const idx = this.apis.findIndex((a) => a.id === existing.id);
      this.apis[idx] = clean;
    } else {
      this.apis.push(clean);
    }
    this._save();
    return this._toPublic(clean);
  }

  deleteApi(id) {
    const before = this.apis.length;
    this.apis = this.apis.filter((a) => a.id !== id);
    if (this.apis.length !== before) this._save();
    return this.apis.length !== before;
  }

  findApi(idOrName) {
    const needle = String(idOrName || '').trim().toLowerCase();
    if (!needle) return null;
    return (
      this.apis.find((a) => a.id.toLowerCase() === needle) ||
      this.apis.find((a) => a.name.toLowerCase() === needle) ||
      this.apis.find((a) => a.name.toLowerCase().includes(needle) || a.id.toLowerCase().includes(needle)) ||
      null
    );
  }

  /**
   * Execute an HTTP request against either a saved External API connector OR a direct draft config / URL.
   */
  async callApi({
    api = '',
    draft = null,
    url = '',
    method = 'GET',
    reqPath = '',
    query = null,
    headers = null,
    body = null,
    timeoutMs = null,
  } = {}) {
    let conn = null;
    if (draft && typeof draft === 'object') {
      const existing = draft.id ? this.findApi(draft.id) : null;
      conn = this._sanitizeApi(draft, existing);
    } else if (api) {
      conn = this.findApi(api);
      if (!conn) {
        throw new Error(
          `Сторонний API «${api}» не найден. Подключённые API: ${this.apis.map((a) => a.id).join(', ') || '(нет)'}`
        );
      }
      if (!conn.enabled) {
        throw new Error(`Сторонний API «${conn.name}» сейчас отключён.`);
      }
    }

    let finalUrl = '';
    const mergedHeaders = {};
    let effectiveTimeout = Number(timeoutMs) || 15000;

    if (conn) {
      effectiveTimeout = Number(timeoutMs) || conn.timeoutMs || 15000;
      let base = conn.baseUrl;
      // Support token/key placeholder inside baseUrl (e.g. Telegram https://api.telegram.org/bot{token})
      if (conn.apiKey && /\{(token|key|api_key)\}/i.test(base)) {
        base = base.replace(/\{(token|key|api_key)\}/gi, encodeURIComponent(conn.apiKey));
      }
      const p = String(reqPath || '').trim();
      if (/^https?:\/\//i.test(p)) {
        finalUrl = p;
      } else if (!p) {
        finalUrl = base;
      } else {
        finalUrl = `${base.replace(/\/+$/, '')}/${p.replace(/^\/+/, '')}`;
      }

      Object.assign(mergedHeaders, conn.headers || {});
      if (conn.apiKey) {
        if (conn.authType === 'bearer') {
          mergedHeaders.Authorization = `Bearer ${conn.apiKey}`;
        } else if (conn.authType === 'header' && conn.authHeaderName) {
          mergedHeaders[conn.authHeaderName] = conn.apiKey;
        } else if (conn.authType === 'basic') {
          mergedHeaders.Authorization = `Basic ${Buffer.from(conn.apiKey, 'utf8').toString('base64')}`;
        } else if (conn.authType === 'query' && conn.authQueryParam) {
          const u = new URL(finalUrl);
          if (!u.searchParams.has(conn.authQueryParam)) {
            u.searchParams.set(conn.authQueryParam, conn.apiKey);
          }
          finalUrl = u.toString();
        }
      }
    } else if (url && /^https?:\/\//i.test(String(url).trim())) {
      finalUrl = String(url).trim();
    } else {
      throw new Error('Укажите id подключённого API (параметр api) или полный http(s) URL.');
    }

    if (query && typeof query === 'object') {
      const u = new URL(finalUrl);
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null) u.searchParams.set(k, String(v));
      }
      finalUrl = u.toString();
    }

    if (headers) {
      Object.assign(mergedHeaders, parseFlexibleHeaders(headers));
    }

    let parsedBody = body;
    if (typeof body === 'string' && body.trim().startsWith('{')) {
      try {
        parsedBody = JSON.parse(body);
      } catch {
        // send raw string
      }
    }

    const res = await httpRequestRaw({
      url: finalUrl,
      method,
      headers: mergedHeaders,
      body: parsedBody,
      timeoutMs: effectiveTimeout,
    });

    // Save lastTest timestamp on saved connectors
    if (conn && !draft) {
      conn.lastTest = {
        at: new Date().toISOString(),
        ok: res.ok,
        statusCode: res.statusCode,
        latencyMs: res.latencyMs,
      };
      this._save();
    }

    return {
      ...res,
      apiId: conn?.id || null,
      apiName: conn?.name || null,
      requestMethod: String(method || 'GET').toUpperCase(),
      // Mask any secret in returned display URL
      displayUrl: conn?.apiKey ? finalUrl.split(conn.apiKey).join('***') : finalUrl,
    };
  }

  /**
   * Compact prompt block for AgentEngine — returns empty string (0 tokens!) when no external APIs are enabled.
   */
  buildPromptBlock() {
    const active = this.apis.filter((a) => a.enabled);
    if (active.length === 0) return '';
    const lines = active.slice(0, 10).map((a) => {
      const eps = (a.endpoints || [])
        .slice(0, 3)
        .map((e) => `${e.method} ${e.path || '/'}`)
        .join(', ');
      return `- api="${a.id}" (${a.name}): ${a.description || a.baseUrl}${eps ? ` [${eps}]` : ''}`;
    });
    return `\nПодключённые сторонние REST API (инструмент http_api):\n${lines.join('\n')}\n`;
  }
}
