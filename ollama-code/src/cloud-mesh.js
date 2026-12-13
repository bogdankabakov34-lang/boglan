import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';

export const CLOUD_MODES = {
  LOCAL_ONLY: 'local_only',
  TURBO_FAILOVER: 'turbo_failover',
  LOCAL_FIRST: 'local_first',
  CLOUD_ONLY: 'cloud_only',
};

export const CLOUD_STRATEGIES = {
  FASTEST: 'fastest',
  PRIORITY: 'priority',
  ROUND_ROBIN: 'round_robin',
};

/**
 * Curated catalog of verified free high-speed OpenAI-compatible inference servers (2026).
 * Grouped into zero-key (instant out-of-the-box) and free-key (no credit card, 100–2000+ tok/s).
 */
export const FREE_PROVIDER_PRESETS = [
  {
    id: 'groq',
    name: 'Groq LPU (Сверхбыстрый)',
    badge: '500–1000 т/с · Без карты',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['GROQ_API_KEY'],
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    suggestedModels: [
      'openai/gpt-oss-120b',
      'openai/gpt-oss-20b',
      'qwen/qwen3.8-27b',
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
    ],
    speedHint: '500–1000+ ток/с',
    speedScore: 820,
    freeLimits: '30 запр/мин · 1 000 запр/день · 200K токенов/день (без карты)',
    signupUrl: 'https://console.groq.com/keys',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'gemini',
    name: 'Google AI Studio (Gemini Free)',
    badge: 'Постоянный Free · Без карты',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: [
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
      'gemini-2.5-pro',
      'gemma-4-31b-it',
    ],
    speedHint: '150–350 ток/с',
    speedScore: 340,
    freeLimits: 'Постоянный Free-тариф без карты (Flash + Gemma 4, большой контекст)',
    signupUrl: 'https://aistudio.google.com/apikey',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'nvidia_nim',
    name: 'NVIDIA NIM Free Endpoints',
    badge: '~40 RPM · Без лимита токенов',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['NVIDIA_API_KEY', 'NVAPI_KEY'],
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    defaultModel: 'deepseek-ai/deepseek-v4.1-flash',
    suggestedModels: [
      'deepseek-ai/deepseek-v4.1-flash',
      'nvidia/nemotron-3-super-120b-a12b',
      'meta/llama-3.3-70b-instruct',
      'openai/gpt-oss-120b',
      'qwen/qwen3-coder-480b-a35b-instruct',
    ],
    speedHint: '120–300 ток/с',
    speedScore: 280,
    freeLimits: 'До 40 запр/мин бесплатно (NVIDIA Developer Program, без карты)',
    signupUrl: 'https://build.nvidia.com',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'openrouter',
    name: 'OpenRouter (:free Auto-Router)',
    badge: 'Десятки :free моделей',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['OPENROUTER_API_KEY'],
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
    suggestedModels: [
      'openrouter/free',
      'google/gemma-4-31b-it:free',
      'nvidia/nemotron-3-super-120b-a12b:free',
      'qwen/qwen3-coder:free',
      'meta-llama/llama-3.3-70b-instruct:free',
    ],
    speedHint: '80–250 ток/с',
    speedScore: 210,
    freeLimits: '20 запр/мин · 50 запр/день бесплатно (1 000/день после 1 пополнения)',
    signupUrl: 'https://openrouter.ai/keys',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {
      'HTTP-Referer': 'https://github.com/bogdankabakov34-lang/boglan',
      'X-Title': 'OllamaCode',
    },
  },
  {
    id: 'cerebras',
    name: 'Cerebras Wafer-Scale',
    badge: '1000–2000+ т/с 🚀',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['CEREBRAS_API_KEY'],
    baseUrl: 'https://api.cerebras.ai/v1',
    defaultModel: 'gpt-oss-120b',
    suggestedModels: [
      'gpt-oss-120b',
      'qwen-3.8-27b',
      'llama-3.3-70b',
    ],
    speedHint: '1000–2000+ ток/с',
    speedScore: 980,
    freeLimits: 'Рекордная скорость на чипах WSE (стартовый $5 триал или свой ключ)',
    signupUrl: 'https://cloud.cerebras.ai',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'sambanova',
    name: 'SambaNova Cloud RDU',
    badge: 'Быстрый RDU · Free Tier',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['SAMBANOVA_API_KEY'],
    baseUrl: 'https://api.sambanova.ai/v1',
    defaultModel: 'Meta-Llama-3.3-70B-Instruct',
    suggestedModels: [
      'gpt-oss-120b',
      'Meta-Llama-3.3-70B-Instruct',
      'DeepSeek-V3.2',
      'gemma-4-31B-it',
    ],
    speedHint: '250–600 ток/с',
    speedScore: 460,
    freeLimits: '20 запр/мин · 200K токенов/день на бесплатном тарифе',
    signupUrl: 'https://cloud.sambanova.ai/apis',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'ollama_cloud',
    name: 'Ollama Cloud (Официальный)',
    badge: 'Free сессии · OpenAI API',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['OLLAMA_CLOUD_API_KEY', 'OLLAMA_API_KEY'],
    baseUrl: 'https://ollama.com/v1',
    defaultModel: 'qwen3-coder:480b-cloud',
    suggestedModels: [
      'qwen3-coder:480b-cloud',
      'deepseek-v3.1:671b-cloud',
      'gpt-oss:120b-cloud',
      'gemma4:31b-cloud',
    ],
    speedHint: '100–250 ток/с',
    speedScore: 220,
    freeLimits: 'Бесплатный облачный тариф Ollama (обновление квоты каждые 5 ч / 7 дней)',
    signupUrl: 'https://ollama.com/settings/keys',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare Workers AI',
    badge: '10 000 Neurons/день · Без карты',
    category: 'fast_free',
    requiresKey: true,
    needsAccountId: true,
    defaultApiKey: '',
    envKeys: ['CLOUDFLARE_API_TOKEN'],
    baseUrl: 'https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/v1',
    defaultModel: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    suggestedModels: [
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '@cf/qwen/qwen2.5-coder-32b-instruct',
      '@cf/meta/llama-3.1-8b-instruct-fast',
    ],
    speedHint: '90–200 ток/с',
    speedScore: 170,
    freeLimits: '10 000 бесплатных Neurons каждый день без карты (нужен Account ID + API Token)',
    signupUrl: 'https://dash.cloudflare.com',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: false,
    extraHeaders: {},
  },
  {
    id: 'pollinations_key',
    name: 'Pollinations.AI Unified (Ключ)',
    badge: 'Бесплатные квесты Pollen',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['POLLINATIONS_API_KEY'],
    baseUrl: 'https://gen.pollinations.ai/v1',
    defaultModel: 'openai-fast',
    suggestedModels: [
      'openai-fast',
      'openai',
      'gemini-fast',
      'deepseek',
      'qwen-coder',
    ],
    speedHint: '80–180 ток/с',
    speedScore: 165,
    freeLimits: 'Бесплатные баллы Quest Pollen через GitHub без карты',
    signupUrl: 'https://enter.pollinations.ai/keys',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: false,
    extraHeaders: {},
  },
  {
    id: 'pollinations_free',
    name: 'Pollinations.AI Classic (Без ключа)',
    badge: 'Без регистрации · Сразу готов',
    category: 'keyless',
    requiresKey: false,
    defaultApiKey: '',
    envKeys: [],
    baseUrl: 'https://text.pollinations.ai/openai',
    defaultModel: 'openai',
    suggestedModels: ['openai', 'openai-fast'],
    speedHint: '40–120 ток/с',
    speedScore: 110,
    freeLimits: 'Без ключа и регистрации (лимит по IP ~100 отв/день; при 402/429 авто-переход)',
    signupUrl: 'https://pollinations.ai',
    supportsTools: false,
    supportsVision: false,
    supportsThinking: false,
    extraHeaders: {},
  },
  {
    id: 'aihorde_free',
    name: 'AI Horde Community (Без ключа)',
    badge: 'Без регистрации · GPU волонтёров',
    category: 'keyless',
    requiresKey: false,
    defaultApiKey: '0000000000',
    envKeys: ['AIHORDE_API_KEY'],
    baseUrl: 'https://oai.aihorde.net/v1',
    defaultModel: 'auto',
    suggestedModels: ['auto'],
    speedHint: '20–90 ток/с',
    speedScore: 60,
    freeLimits: 'Бесплатная волонтёрская GPU-сеть (анонимный ключ 0000000000, без карты)',
    signupUrl: 'https://aihorde.net/register',
    supportsTools: false,
    supportsVision: false,
    supportsThinking: false,
    extraHeaders: {},
  },
  {
    id: 'custom_openai',
    name: 'Свой OpenAI-совместимый сервер',
    badge: 'vLLM / LM Studio / VPS / Proxy',
    category: 'custom',
    requiresKey: false,
    defaultApiKey: '',
    envKeys: [],
    baseUrl: 'http://127.0.0.1:8000/v1',
    defaultModel: 'default',
    suggestedModels: [],
    speedHint: 'Зависит от сервера',
    speedScore: 200,
    freeLimits: 'Любой OpenAI-совместимый URL (/v1/chat/completions)',
    signupUrl: '',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
];

const PRESET_MAP = new Map(FREE_PROVIDER_PRESETS.map((p) => [p.id, p]));

export function getProviderPreset(presetId) {
  return PRESET_MAP.get(String(presetId || '').trim()) || null;
}

export function maskApiKey(rawKey) {
  const keys = parseKeyPool(rawKey);
  if (keys.length === 0) return '';
  const k = keys[0];
  if (k === '0000000000') return '0000000000 (анонимный)';
  const maskedFirst = k.length <= 8 ? '••••' : `${k.slice(0, 4)}…${k.slice(-4)}`;
  return keys.length > 1 ? `${maskedFirst} (+${keys.length - 1} ключей)` : maskedFirst;
}

export function parseKeyPool(rawKey) {
  if (!rawKey || typeof rawKey !== 'string') return [];
  const parts = rawKey
    .split(/[\r\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
}

export function parseRetryAfterMs(headerVal) {
  if (headerVal === undefined || headerVal === null || headerVal === '') return null;
  const str = String(headerVal).trim();
  if (/^\d+(\.\d+)?$/.test(str)) {
    const sec = Number(str);
    if (Number.isFinite(sec) && sec >= 0) {
      return Math.max(3000, Math.min(600000, Math.round(sec * 1000)));
    }
  }
  const dateMs = Date.parse(str);
  if (Number.isFinite(dateMs)) {
    const delta = dateMs - Date.now();
    return Math.max(3000, Math.min(600000, delta));
  }
  return null;
}

/**
 * Normalize an OpenAI-compatible base URL and compute chat/models endpoint URLs cleanly.
 */
export function resolveOpenAiEndpoint(baseUrl, suffix = '/chat/completions', accountId = '') {
  let clean = String(baseUrl || '').trim();
  if (!clean) throw new Error('Не указан URL сервера.');
  if (accountId && clean.includes('{accountId}')) {
    clean = clean.replace(/\{accountId\}/g, encodeURIComponent(String(accountId).trim()));
  }
  if (!/^https?:\/\//i.test(clean)) {
    clean = `https://${clean}`;
  }
  clean = clean.replace(/\/+$/, '');
  // If user pasted the full /chat/completions endpoint directly, handle gracefully
  if (/\/chat\/completions$/i.test(clean)) {
    return suffix === '/chat/completions' ? clean : clean.replace(/\/chat\/completions$/i, suffix);
  }
  // Pollinations classic endpoint https://text.pollinations.ai/openai accepts POST directly or /chat/completions
  if (/text\.pollinations\.ai\/openai$/i.test(clean) && suffix === '/chat/completions') {
    return `${clean}/chat/completions`;
  }
  return `${clean}${suffix}`;
}

/**
 * Classify a provider failure into a circuit-breaker action & cooldown duration.
 */
export function classifyProviderError(err, consecutiveFailures = 1) {
  if (!err) return { kind: 'unknown', retryable: true, cooldownMs: 15000, status: 'degraded', label: 'Неизвестная ошибка' };
  if (err.name === 'AbortError' || err.userAborted) {
    return { kind: 'abort', retryable: false, cooldownMs: 0, status: 'healthy', label: 'Отменено пользователем' };
  }
  const code = Number(err.statusCode || 0);
  const msg = String(err.message || '');
  const lower = msg.toLowerCase();
  const attemptIdx = Math.max(0, Math.min(3, (Number(consecutiveFailures) || 1) - 1));

  if (err.code === 'TTFT_TIMEOUT' || err.code === 'IDLE_TIMEOUT' || /timeout|timed out/i.test(lower)) {
    const table = [12000, 35000, 90000, 180000];
    return {
      kind: 'timeout',
      retryable: true,
      cooldownMs: table[attemptIdx],
      status: 'cooldown',
      label: err.code === 'TTFT_TIMEOUT' ? 'Таймаут первого токена (TTFT)' : 'Таймаут ответа сервера',
    };
  }

  if (code === 429 || code === 402 || /rate.?limit|too many requests|quota|exceeded|pollen|credit|capacity|overloaded/i.test(lower)) {
    const retryAfter = parseRetryAfterMs(err.retryAfter);
    const table = [15000, 45000, 120000, 300000];
    return {
      kind: 'rate_limit',
      retryable: true,
      rotateKeyFirst: true,
      cooldownMs: retryAfter ?? table[attemptIdx],
      status: 'cooldown',
      label: code === 402 ? 'Лимит бесплатной квоты (402)' : 'Лимит запросов (429 Rate Limit)',
    };
  }

  if (code === 401 || code === 403 || /invalid.*api.?key|unauthorized|authentication|forbidden|invalid_api_key/i.test(lower)) {
    return {
      kind: 'auth',
      retryable: true,
      rotateKeyFirst: true,
      cooldownMs: 600000,
      status: 'auth_error',
      label: `Ошибка ключа/доступа (HTTP ${code || 401})`,
    };
  }

  if (code === 404 || /model.*not.*found|does not exist|decommissioned|not_found/i.test(lower)) {
    return {
      kind: 'model_not_found',
      retryable: true,
      cooldownMs: 180000,
      status: 'degraded',
      label: 'Модель недоступна на сервере (404)',
    };
  }

  if (code === 400 || code === 413 || code === 422) {
    const isCompat = /tool|function|image|vision|multimodal|stream_options|unknown|unsupported|developer|prompt.*long|too large/i.test(lower);
    return {
      kind: isCompat ? 'compat' : 'bad_request',
      retryable: true,
      cooldownMs: isCompat ? 0 : 30000,
      status: isCompat ? 'healthy' : 'degraded',
      label: `Ошибка формата запроса (HTTP ${code})`,
    };
  }

  if (code >= 500 && code < 600) {
    const table = [10000, 30000, 90000, 180000];
    return {
      kind: 'server_error',
      retryable: true,
      cooldownMs: table[attemptIdx],
      status: 'cooldown',
      label: `Сбой сервера (HTTP ${code})`,
    };
  }

  // Network / DNS / Socket reset
  const table = [10000, 30000, 90000, 180000];
  return {
    kind: 'network',
    retryable: true,
    cooldownMs: table[attemptIdx],
    status: 'offline',
    label: `Сетевая ошибка (${err.code || 'connection'})`,
  };
}

/**
 * Convert Ollama message array (including base64 images and tool calls) into OpenAI Chat Completions format.
 */
export function convertOllamaMessagesToOpenAi(messages = [], { allowVision = true } = {}) {
  const out = [];
  let syntheticToolId = 1;
  const lastToolCallIds = [];

  for (const m of messages || []) {
    if (!m || !m.role) continue;
    const role = m.role;

    if (role === 'tool') {
      const tcId = m.tool_call_id || lastToolCallIds.shift() || `call_${syntheticToolId++}`;
      out.push({
        role: 'tool',
        tool_call_id: tcId,
        content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? ''),
      });
      continue;
    }

    if (role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length > 0) {
      const mappedCalls = m.tool_calls.map((tc) => {
        const id = tc.id || `call_${syntheticToolId++}`;
        lastToolCallIds.push(id);
        const fn = tc.function || tc;
        const argsStr = typeof fn.arguments === 'string' ? fn.arguments : JSON.stringify(fn.arguments || {});
        return {
          id,
          type: 'function',
          function: {
            name: fn.name || 'tool',
            arguments: argsStr,
          },
        };
      });
      out.push({
        role: 'assistant',
        content: typeof m.content === 'string' && m.content.length > 0 ? m.content : null,
        tool_calls: mappedCalls,
      });
      continue;
    }

    if (allowVision && Array.isArray(m.images) && m.images.length > 0) {
      const parts = [];
      if (m.content) {
        parts.push({ type: 'text', text: String(m.content) });
      }
      for (const img of m.images) {
        if (typeof img !== 'string' || !img.trim()) continue;
        const url = img.startsWith('data:') || img.startsWith('http') ? img : `data:image/jpeg;base64,${img}`;
        parts.push({ type: 'image_url', image_url: { url } });
      }
      out.push({ role, content: parts.length > 0 ? parts : String(m.content || '') });
      continue;
    }

    out.push({
      role,
      content: typeof m.content === 'string' ? m.content : String(m.content ?? ''),
    });
  }

  return out;
}

export function convertOllamaToolsToOpenAi(tools) {
  if (!Array.isArray(tools) || tools.length === 0) return undefined;
  return tools.map((t) => {
    if (t.type === 'function' && t.function) return t;
    return {
      type: 'function',
      function: {
        name: t.name || t.function?.name || 'tool',
        description: t.description || t.function?.description || '',
        parameters: t.parameters || t.function?.parameters || { type: 'object', properties: {} },
      },
    };
  });
}

// Persistent HTTP/HTTPS keep-alive agents for minimal TLS handshake overhead across turns
const sharedHttpAgent = new http.Agent({ keepAlive: true, keepAliveMsecs: 60000, maxSockets: 16 });
const sharedHttpsAgent = new https.Agent({ keepAlive: true, keepAliveMsecs: 60000, maxSockets: 16 });

/**
 * Low-level OpenAI-compatible SSE streaming request with:
 *  - TCP_NODELAY + persistent Keep-Alive
 *  - First-Token Stall Watchdog (TTFT timeout)
 *  - Idle Chunk Watchdog (prevents hung mid-stream sockets)
 *  - Full tool_calls delta reconstruction + reasoning/thinking support
 *  - Graceful fallback if provider responds with non-stream JSON
 */
export function openaiChatStream({
  baseUrl,
  accountId = '',
  apiKey = '',
  model,
  messages,
  tools = undefined,
  options = {},
  extraHeaders = {},
  includeUsage = true,
  allowVision = true,
  firstTokenTimeoutMs = 14000,
  idleTimeoutMs = 25000,
  signal = null,
  onToken = null,
  onThinking = null,
  onProgress = null,
}) {
  return new Promise((resolve, reject) => {
    let endpointUrl;
    try {
      endpointUrl = new URL(resolveOpenAiEndpoint(baseUrl, '/chat/completions', accountId));
    } catch (err) {
      reject(err);
      return;
    }

    const body = {
      model: String(model || 'auto'),
      messages: convertOllamaMessagesToOpenAi(messages, { allowVision }),
      stream: true,
    };

    if (includeUsage) {
      body.stream_options = { include_usage: true };
    }
    if (Number.isFinite(options?.temperature)) {
      body.temperature = options.temperature;
    }
    if (Number.isFinite(options?.top_p)) {
      body.top_p = options.top_p;
    }
    if (Number.isFinite(options?.num_predict) && options.num_predict > 0) {
      body.max_tokens = Math.round(options.num_predict);
    }
    if (Number.isFinite(options?.seed)) {
      body.seed = Math.round(options.seed);
    }

    const mappedTools = convertOllamaToolsToOpenAi(tools);
    if (mappedTools && mappedTools.length > 0) {
      body.tools = mappedTools;
      body.tool_choice = 'auto';
    }

    const payload = Buffer.from(JSON.stringify(body), 'utf8');
    const isHttps = endpointUrl.protocol === 'https:';
    const transport = isHttps ? https : http;

    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': payload.length,
      Accept: 'text/event-stream, application/json',
      'User-Agent': 'OllamaCode/1.6',
      ...(extraHeaders || {}),
    };
    if (apiKey && String(apiKey).trim()) {
      headers.Authorization = `Bearer ${String(apiKey).trim()}`;
    }

    const tStart = performance.now();
    let tFirstToken = null;
    let ttftMs = null;
    let streamedTokens = 0;
    let lastProgressAt = 0;
    let content = '';
    let thinking = '';
    let doneReason = 'stop';
    let usagePromptTokens = 0;
    let usageCompletionTokens = 0;
    const toolCallMap = new Map(); // index -> { id, name, argumentsStr }

    let ttftTimer = null;
    let idleTimer = null;
    let settled = false;

    const clearTimers = () => {
      if (ttftTimer) { clearTimeout(ttftTimer); ttftTimer = null; }
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    };

    const emitProgress = (phase, force = false) => {
      if (!onProgress) return;
      const now = performance.now();
      if (!force && now - lastProgressAt < 55) return;
      lastProgressAt = now;
      const genMs = tFirstToken !== null ? Math.max(0, now - tFirstToken) : 0;
      const tokPerSec =
        streamedTokens >= 2 && genMs >= 25
          ? Number(((streamedTokens - 1) / (genMs / 1000)).toFixed(1))
          : streamedTokens > 0 && now - tStart > 0
            ? Number((streamedTokens / ((now - tStart) / 1000)).toFixed(1))
            : 0;
      onProgress({
        tokens: streamedTokens,
        tokPerSec,
        ttftMs: ttftMs ?? Math.round(now - tStart),
        elapsedMs: Math.round(now - tStart),
        genMs: Math.round(genMs),
        phase,
      });
    };

    const markFirst = () => {
      if (tFirstToken === null) {
        tFirstToken = performance.now();
        ttftMs = Math.round(tFirstToken - tStart);
        if (ttftTimer) { clearTimeout(ttftTimer); ttftTimer = null; }
      }
    };

    const bumpIdleTimer = (req) => {
      if (idleTimer) clearTimeout(idleTimer);
      if (idleTimeoutMs > 0 && !settled) {
        idleTimer = setTimeout(() => {
          const err = new Error(`Сервер перестал присылать токены более ${Math.round(idleTimeoutMs / 1000)} сек.`);
          err.code = 'IDLE_TIMEOUT';
          req.destroy(err);
          finish(err);
        }, idleTimeoutMs);
      }
    };

    const finalizeToolCalls = () => {
      const out = [];
      const sortedKeys = Array.from(toolCallMap.keys()).sort((a, b) => a - b);
      for (const idx of sortedKeys) {
        const entry = toolCallMap.get(idx);
        if (!entry?.name) continue;
        let parsedArgs = {};
        try {
          parsedArgs = entry.argumentsStr ? JSON.parse(entry.argumentsStr) : {};
        } catch {
          parsedArgs = { _raw: entry.argumentsStr || '' };
        }
        out.push({
          id: entry.id || `call_${idx + 1}`,
          function: {
            name: entry.name,
            arguments: parsedArgs,
          },
        });
      }
      return out;
    };

    const finish = (err, result) => {
      if (settled) return;
      settled = true;
      clearTimers();
      if (signal) signal.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve(result);
    };

    const req = transport.request(
      {
        protocol: endpointUrl.protocol,
        hostname: endpointUrl.hostname,
        port: endpointUrl.port || (isHttps ? 443 : 80),
        path: `${endpointUrl.pathname}${endpointUrl.search}`,
        method: 'POST',
        agent: isHttps ? sharedHttpsAgent : sharedHttpAgent,
        headers,
      },
      (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          const errChunks = [];
          res.on('data', (c) => errChunks.push(c));
          res.on('end', () => {
            const raw = Buffer.concat(errChunks).toString('utf8');
            let errMsg = raw;
            try {
              const parsed = JSON.parse(raw);
              if (parsed?.error?.message) errMsg = parsed.error.message;
              else if (typeof parsed?.error === 'string') errMsg = parsed.error;
              else if (parsed?.message) errMsg = parsed.message;
            } catch {
              // keep raw
            }
            const err = new Error((errMsg || `HTTP ${res.statusCode}`).slice(0, 400));
            err.statusCode = res.statusCode;
            err.retryAfter = res.headers['retry-after'] || res.headers['x-ratelimit-reset-requests'] || null;
            finish(err);
          });
          res.on('error', (e) => finish(e));
          return;
        }

        const contentType = String(res.headers['content-type'] || '').toLowerCase();

        // Fallback for endpoints that ignore stream=true and return plain application/json
        if (contentType.includes('application/json') && !contentType.includes('event-stream')) {
          const jsonChunks = [];
          res.on('data', (c) => {
            bumpIdleTimer(req);
            jsonChunks.push(c);
          });
          res.on('end', () => {
            try {
              const obj = JSON.parse(Buffer.concat(jsonChunks).toString('utf8'));
              if (obj?.error) {
                const err = new Error(obj.error?.message || String(obj.error));
                err.statusCode = 500;
                finish(err);
                return;
              }
              const choice = obj?.choices?.[0];
              const msg = choice?.message || {};
              const txt = typeof msg.content === 'string' ? msg.content : '';
              const thinkTxt = typeof msg.reasoning_content === 'string'
                ? msg.reasoning_content
                : typeof msg.reasoning === 'string' ? msg.reasoning : '';
              if (thinkTxt) {
                markFirst();
                thinking += thinkTxt;
                if (onThinking) onThinking(thinkTxt);
              }
              if (txt) {
                markFirst();
                content += txt;
                streamedTokens = Math.max(1, Math.ceil(txt.length / 4));
                if (onToken) onToken(txt);
              }
              if (Array.isArray(msg.tool_calls)) {
                msg.tool_calls.forEach((tc, i) => {
                  toolCallMap.set(i, {
                    id: tc.id || `call_${i + 1}`,
                    name: tc.function?.name || '',
                    argumentsStr: typeof tc.function?.arguments === 'string'
                      ? tc.function.arguments
                      : JSON.stringify(tc.function?.arguments || {}),
                  });
                });
              }
              usagePromptTokens = obj?.usage?.prompt_tokens || 0;
              usageCompletionTokens = obj?.usage?.completion_tokens || streamedTokens;
              doneReason = choice?.finish_reason || 'stop';

              const totalMs = Math.max(1, Math.round(performance.now() - tStart));
              const evalCount = usageCompletionTokens || streamedTokens;
              const evalMs = Math.max(1, totalMs - (ttftMs ?? 0));
              const tokPerSec = evalCount > 0 ? Number((evalCount / (totalMs / 1000)).toFixed(1)) : 0;
              emitProgress('done', true);
              finish(null, {
                content,
                thinking,
                toolCalls: finalizeToolCalls(),
                metrics: {
                  ttftMs: ttftMs ?? totalMs,
                  totalMs,
                  loadMs: 0,
                  promptEvalCount: usagePromptTokens,
                  promptEvalMs: 0,
                  evalCount,
                  evalMs,
                  tokPerSec,
                  doneReason,
                },
              });
            } catch (e) {
              finish(new Error(`Некорректный JSON от сервера: ${e.message}`));
            }
          });
          res.on('error', (e) => finish(e));
          return;
        }

        // Standard OpenAI SSE stream (`data: {...}`)
        const decoder = new StringDecoder('utf8');
        let lineBuf = '';

        const processLine = (rawLine) => {
          const line = rawLine.trim();
          if (!line || line.startsWith(':')) return;
          if (!line.startsWith('data:')) return;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr || payloadStr === '[DONE]') return;

          let obj;
          try {
            obj = JSON.parse(payloadStr);
          } catch {
            return;
          }

          if (obj.error) {
            const err = new Error(obj.error?.message || String(obj.error));
            err.statusCode = Number(obj.error?.code || 500);
            req.destroy(err);
            finish(err);
            return;
          }

          if (obj.usage) {
            if (Number.isFinite(obj.usage.prompt_tokens)) usagePromptTokens = obj.usage.prompt_tokens;
            if (Number.isFinite(obj.usage.completion_tokens)) usageCompletionTokens = obj.usage.completion_tokens;
          }

          const choice = obj.choices?.[0];
          if (!choice) return;
          if (choice.finish_reason) doneReason = choice.finish_reason;

          const delta = choice.delta || choice.message || {};
          const reasonChunk =
            typeof delta.reasoning_content === 'string'
              ? delta.reasoning_content
              : typeof delta.reasoning === 'string'
                ? delta.reasoning
                : '';

          if (reasonChunk.length > 0) {
            markFirst();
            streamedTokens++;
            thinking += reasonChunk;
            if (onThinking) onThinking(reasonChunk);
            emitProgress('thinking', streamedTokens === 1);
          }

          if (typeof delta.content === 'string' && delta.content.length > 0) {
            markFirst();
            streamedTokens++;
            content += delta.content;
            if (onToken) onToken(delta.content);
            emitProgress('generating', streamedTokens === 1);
          }

          if (Array.isArray(delta.tool_calls) && delta.tool_calls.length > 0) {
            markFirst();
            for (const tc of delta.tool_calls) {
              const idx = Number.isInteger(tc.index) ? tc.index : 0;
              if (!toolCallMap.has(idx)) {
                toolCallMap.set(idx, { id: tc.id || `call_${idx + 1}`, name: '', argumentsStr: '' });
              }
              const entry = toolCallMap.get(idx);
              if (tc.id) entry.id = tc.id;
              if (tc.function?.name) entry.name += tc.function.name;
              if (typeof tc.function?.arguments === 'string') {
                entry.argumentsStr += tc.function.arguments;
                streamedTokens++;
              }
            }
            emitProgress('tool', true);
          }
        };

        res.on('data', (chunk) => {
          bumpIdleTimer(req);
          lineBuf += decoder.write(chunk);
          let nl;
          while ((nl = lineBuf.indexOf('\n')) !== -1) {
            const line = lineBuf.slice(0, nl);
            lineBuf = lineBuf.slice(nl + 1);
            processLine(line);
          }
        });

        res.on('end', () => {
          lineBuf += decoder.end();
          if (lineBuf.trim()) processLine(lineBuf);

          const toolCalls = finalizeToolCalls();
          if (!content && !thinking && toolCalls.length === 0) {
            const emptyErr = new Error('Сервер вернул пустой ответ (0 токенов).');
            emptyErr.statusCode = 502;
            finish(emptyErr);
            return;
          }

          const totalMs = Math.max(1, Math.round(performance.now() - tStart));
          const evalMs = tFirstToken !== null ? Math.max(1, Math.round(performance.now() - tFirstToken)) : totalMs;
          const evalCount = usageCompletionTokens || streamedTokens || Math.max(1, Math.ceil((content.length + thinking.length) / 4));
          const tokPerSec =
            evalCount > 0 && evalMs >= 20
              ? Number((evalCount / (evalMs / 1000)).toFixed(1))
              : evalCount > 0
                ? Number((evalCount / (totalMs / 1000)).toFixed(1))
                : 0;

          if (onProgress) {
            onProgress({
              tokens: evalCount,
              tokPerSec,
              ttftMs: ttftMs ?? totalMs,
              elapsedMs: totalMs,
              genMs: evalMs,
              phase: 'done',
            });
          }

          finish(null, {
            content,
            thinking,
            toolCalls,
            metrics: {
              ttftMs: ttftMs ?? totalMs,
              totalMs,
              loadMs: 0,
              promptEvalCount: usagePromptTokens,
              promptEvalMs: 0,
              evalCount,
              evalMs,
              tokPerSec,
              doneReason,
            },
          });
        });

        res.on('error', (err) => finish(err));
      }
    );

    req.on('socket', (sock) => {
      if (sock && typeof sock.setNoDelay === 'function') {
        sock.setNoDelay(true);
      }
    });

    if (firstTokenTimeoutMs > 0) {
      ttftTimer = setTimeout(() => {
        if (tFirstToken === null && !settled) {
          const err = new Error(`Превышен таймаут ожидания первого токена (${Math.round(firstTokenTimeoutMs / 1000)} сек).`);
          err.code = 'TTFT_TIMEOUT';
          req.destroy(err);
          finish(err);
        }
      }, firstTokenTimeoutMs);
    }

    const onAbort = () => {
      const abortErr = new Error('Генерация прервана пользователем');
      abortErr.name = 'AbortError';
      abortErr.userAborted = true;
      req.destroy(abortErr);
      finish(abortErr);
    };

    if (signal) {
      if (signal.aborted) {
        onAbort();
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    req.on('error', (err) => finish(err));
    req.write(payload);
    req.end();
  });
}

/**
 * Fetch available models from an OpenAI-compatible /models endpoint.
 */
export async function fetchOpenAiModels({ baseUrl, accountId = '', apiKey = '', extraHeaders = {}, timeoutMs = 8000 }) {
  const urlStr = resolveOpenAiEndpoint(baseUrl, '/models', accountId);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const headers = {
      Accept: 'application/json',
      'User-Agent': 'OllamaCode/1.6',
      ...(extraHeaders || {}),
    };
    if (apiKey && String(apiKey).trim()) {
      headers.Authorization = `Bearer ${String(apiKey).trim()}`;
    }
    const res = await fetch(urlStr, { method: 'GET', headers, signal: ctrl.signal });
    const latencyMs = Math.round(performance.now() - t0);
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(text.slice(0, 220) || `HTTP ${res.status}`);
      err.statusCode = res.status;
      throw err;
    }
    const json = await res.json().catch(() => ({}));
    const rawList = Array.isArray(json?.data)
      ? json.data
      : Array.isArray(json?.models)
        ? json.models
        : Array.isArray(json)
          ? json
          : [];
    let ids = rawList
      .map((m) => (typeof m === 'string' ? m : m?.id || m?.name || m?.model))
      .filter((id) => typeof id === 'string' && id.trim().length > 0);
    ids = Array.from(new Set(ids));

    // For OpenRouter, prioritize :free models so user stays strictly on $0 models
    if (/openrouter\.ai/i.test(baseUrl)) {
      const freeIds = ids.filter((id) => id.endsWith(':free') || id === 'openrouter/free');
      if (!freeIds.includes('openrouter/free')) freeIds.unshift('openrouter/free');
      ids = freeIds;
    }
    return { ok: true, latencyMs, models: ids.slice(0, 120) };
  } finally {
    clearTimeout(timer);
  }
}

function safeWriteJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const content = JSON.stringify(data, null, 2);
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(5).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  try {
    fs.renameSync(tmp, filePath);
  } catch {
    fs.writeFileSync(filePath, content, 'utf8');
    try { fs.unlinkSync(tmp); } catch {}
  }
}

/**
 * Uninterrupted Multi-Provider Free Cloud Failover Mesh Manager.
 * Features:
 *  - Circuit breaker with adaptive cooldowns & Retry-After parsing
 *  - Multi-key rotation per provider node
 *  - Speed-weighted (EMA tok/s), manual priority, and Round-Robin quota balancing
 *  - TTFT Stall Watchdog + Mid-Stream recovery
 *  - Seamless local Ollama fallback
 */
export class CloudMeshManager {
  constructor({ configPath = null } = {}) {
    this.configPath = configPath || path.join(os.homedir(), '.ollamacode', 'cloud-mesh.json');
    this.rrCursor = 0;
    this.health = new Map(); // nodeId -> live circuit breaker & speed metrics
    this.events = []; // recent routing / failover log (max 30)
    this.config = this._loadConfig();
    this._ingestEnvKeys();
    this._ensureHealthRecords();
  }

  _defaultNodes() {
    const p1 = getProviderPreset('pollinations_free');
    const p2 = getProviderPreset('aihorde_free');
    return [
      {
        id: 'node_pollinations_free',
        presetId: p1.id,
        name: p1.name,
        baseUrl: p1.baseUrl,
        apiKey: '',
        accountId: '',
        model: p1.defaultModel,
        enabled: true,
        priority: 100,
        supportsTools: false,
        supportsVision: false,
        supportsThinking: false,
        extraHeaders: {},
      },
      {
        id: 'node_aihorde_free',
        presetId: p2.id,
        name: p2.name,
        baseUrl: p2.baseUrl,
        apiKey: p2.defaultApiKey,
        accountId: '',
        model: p2.defaultModel,
        enabled: true,
        priority: 110,
        supportsTools: false,
        supportsVision: false,
        supportsThinking: false,
        extraHeaders: {},
      },
    ];
  }

  _defaultConfig() {
    return {
      mode: CLOUD_MODES.LOCAL_ONLY,
      strategy: CLOUD_STRATEGIES.FASTEST,
      firstTokenTimeoutMs: 14000,
      idleTimeoutMs: 25000,
      maxFailoverAttempts: 6,
      autoFallbackLocal: true,
      seamlessMidStreamResume: true,
      nodes: this._defaultNodes(),
    };
  }

  _loadConfig() {
    const def = this._defaultConfig();
    try {
      if (!fs.existsSync(this.configPath)) return def;
      const raw = fs.readFileSync(this.configPath, 'utf8');
      if (!raw.trim()) return def;
      const parsed = JSON.parse(raw);
      return this._sanitizeConfig({ ...def, ...(parsed || {}) });
    } catch {
      return def;
    }
  }

  _ingestEnvKeys() {
    let prio = 10;
    for (const preset of FREE_PROVIDER_PRESETS) {
      if (!Array.isArray(preset.envKeys) || preset.envKeys.length === 0) continue;
      const envVal = preset.envKeys.map((k) => process.env[k]).find((v) => v && String(v).trim());
      if (!envVal) continue;
      const existing = this.config.nodes.find((n) => n.presetId === preset.id);
      if (existing) {
        if (!existing.apiKey) existing.apiKey = String(envVal).trim();
      } else {
        this.config.nodes.unshift({
          id: `node_${preset.id}_env`,
          presetId: preset.id,
          name: preset.name,
          baseUrl: preset.baseUrl,
          apiKey: String(envVal).trim(),
          accountId: process.env.CLOUDFLARE_ACCOUNT_ID || '',
          model: preset.defaultModel,
          enabled: true,
          priority: prio,
          supportsTools: Boolean(preset.supportsTools),
          supportsVision: Boolean(preset.supportsVision),
          supportsThinking: Boolean(preset.supportsThinking),
          extraHeaders: { ...(preset.extraHeaders || {}) },
        });
        prio += 10;
      }
    }
  }

  _sanitizeNode(raw, fallbackPriority = 50) {
    const preset = getProviderPreset(raw?.presetId);
    const id = String(raw?.id || '').trim() || `node_${crypto.randomBytes(4).toString('hex')}`;
    return {
      id,
      presetId: preset ? preset.id : String(raw?.presetId || 'custom_openai'),
      name: String(raw?.name || preset?.name || 'OpenAI Сервер').trim().slice(0, 80),
      baseUrl: String(raw?.baseUrl || preset?.baseUrl || '').trim(),
      apiKey: typeof raw?.apiKey === 'string' ? raw.apiKey.trim() : (preset?.defaultApiKey || ''),
      accountId: typeof raw?.accountId === 'string' ? raw.accountId.trim() : '',
      model: String(raw?.model || preset?.defaultModel || 'auto').trim().slice(0, 140),
      enabled: raw?.enabled !== false,
      priority: Number.isFinite(Number(raw?.priority)) ? Number(raw.priority) : fallbackPriority,
      supportsTools: typeof raw?.supportsTools === 'boolean' ? raw.supportsTools : Boolean(preset?.supportsTools ?? true),
      supportsVision: typeof raw?.supportsVision === 'boolean' ? raw.supportsVision : Boolean(preset?.supportsVision ?? false),
      supportsThinking: typeof raw?.supportsThinking === 'boolean' ? raw.supportsThinking : Boolean(preset?.supportsThinking ?? false),
      extraHeaders: raw?.extraHeaders && typeof raw.extraHeaders === 'object'
        ? { ...raw.extraHeaders }
        : { ...(preset?.extraHeaders || {}) },
    };
  }

  _sanitizeConfig(raw) {
    const validModes = Object.values(CLOUD_MODES);
    const validStrategies = Object.values(CLOUD_STRATEGIES);
    const nodes = Array.isArray(raw?.nodes)
      ? raw.nodes.map((n, idx) => this._sanitizeNode(n, (idx + 1) * 10)).filter((n) => n.baseUrl)
      : this._defaultNodes();
    nodes.sort((a, b) => a.priority - b.priority);
    return {
      mode: validModes.includes(raw?.mode) ? raw.mode : CLOUD_MODES.LOCAL_ONLY,
      strategy: validStrategies.includes(raw?.strategy) ? raw.strategy : CLOUD_STRATEGIES.FASTEST,
      firstTokenTimeoutMs: Math.max(3000, Math.min(60000, Number(raw?.firstTokenTimeoutMs) || 14000)),
      idleTimeoutMs: Math.max(5000, Math.min(120000, Number(raw?.idleTimeoutMs) || 25000)),
      maxFailoverAttempts: Math.max(1, Math.min(15, Number(raw?.maxFailoverAttempts) || 6)),
      autoFallbackLocal: raw?.autoFallbackLocal !== false,
      seamlessMidStreamResume: raw?.seamlessMidStreamResume !== false,
      nodes,
    };
  }

  _saveConfig() {
    try {
      safeWriteJsonAtomic(this.configPath, this.config);
    } catch {
      // ignore disk errors in read-only sandboxes
    }
  }

  _ensureHealthRecords() {
    const liveIds = new Set(this.config.nodes.map((n) => n.id));
    for (const id of Array.from(this.health.keys())) {
      if (!liveIds.has(id)) this.health.delete(id);
    }
    for (const node of this.config.nodes) {
      if (!this.health.has(node.id)) {
        this.health.set(node.id, {
          status: 'healthy',
          consecutiveFailures: 0,
          cooldownUntil: 0,
          lastError: '',
          lastErrorKind: '',
          lastLatencyMs: null,
          avgTokPerSec: 0,
          avgTtftMs: 0,
          successCount: 0,
          failCount: 0,
          totalTokens: 0,
          lastSuccessAt: null,
          lastCheckedAt: null,
          liveModels: [],
        });
      }
    }
  }

  _getHealth(nodeId) {
    this._ensureHealthRecords();
    const h = this.health.get(nodeId);
    // Auto-transition expired cooldowns to half-open healthy state!
    if (h && h.cooldownUntil > 0 && Date.now() >= h.cooldownUntil) {
      h.cooldownUntil = 0;
      if (h.status === 'cooldown' || h.status === 'offline' || h.status === 'degraded') {
        h.status = 'healthy';
      }
    }
    return h;
  }

  _recordEvent(type, message, meta = {}) {
    this.events.unshift({
      id: crypto.randomBytes(4).toString('hex'),
      ts: new Date().toISOString(),
      type,
      message,
      ...meta,
    });
    if (this.events.length > 30) this.events.length = 30;
  }

  _recordSuccess(node, metrics = {}) {
    const h = this._getHealth(node.id);
    if (!h) return;
    h.status = 'healthy';
    h.consecutiveFailures = 0;
    h.cooldownUntil = 0;
    h.lastError = '';
    h.lastErrorKind = '';
    h.successCount++;
    h.lastSuccessAt = new Date().toISOString();
    h.totalTokens += Number(metrics.evalCount || 0);
    if (metrics.tokPerSec > 0) {
      h.avgTokPerSec = h.avgTokPerSec > 0
        ? Number((h.avgTokPerSec * 0.65 + metrics.tokPerSec * 0.35).toFixed(1))
        : Number(metrics.tokPerSec.toFixed(1));
    }
    if (metrics.ttftMs > 0) {
      h.avgTtftMs = h.avgTtftMs > 0
        ? Math.round(h.avgTtftMs * 0.65 + metrics.ttftMs * 0.35)
        : Math.round(metrics.ttftMs);
    }
  }

  _recordFailure(node, err) {
    const h = this._getHealth(node.id);
    if (!h) return { kind: 'unknown', retryable: true, cooldownMs: 15000, label: 'Ошибка' };
    h.consecutiveFailures++;
    h.failCount++;
    const cls = classifyProviderError(err, h.consecutiveFailures);
    h.lastError = String(err?.message || cls.label).slice(0, 220);
    h.lastErrorKind = cls.kind;
    if (cls.cooldownMs > 0) {
      h.status = cls.status;
      h.cooldownUntil = Date.now() + cls.cooldownMs;
    }
    return cls;
  }

  isCloudActive() {
    return this.config.mode !== CLOUD_MODES.LOCAL_ONLY;
  }

  getEnabledReadyCloudNodes() {
    return this.config.nodes.filter((n) => {
      if (!n.enabled || !n.baseUrl) return false;
      const preset = getProviderPreset(n.presetId);
      if (preset?.requiresKey && parseKeyPool(n.apiKey).length === 0) return false;
      if (preset?.needsAccountId && !n.accountId) return false;
      return true;
    });
  }

  /**
   * True if OllamaCode can currently serve a chat request (either locally or via Cloud Mesh).
   */
  canServe(localConnected, localModel) {
    const hasLocal = Boolean(localConnected && localModel);
    const hasCloud = this.isCloudActive() && this.getEnabledReadyCloudNodes().length > 0;
    if (this.config.mode === CLOUD_MODES.LOCAL_ONLY) return hasLocal;
    if (this.config.mode === CLOUD_MODES.CLOUD_ONLY) return hasCloud;
    return hasLocal || hasCloud;
  }

  /**
   * Provide a synthetic virtual model descriptor when user chats via Cloud Mesh without local Ollama.
   */
  getVirtualModelInfo(localModel = null) {
    if (localModel) return localModel;
    if (!this.isCloudActive()) return null;
    const ready = this.getEnabledReadyCloudNodes();
    if (ready.length === 0) return null;
    const primary = ready[0];
    return {
      name: `⚡ ${primary.name} (${primary.model})`,
      size: 0,
      sizeHuman: 'Облако',
      parameterSize: 'Cloud',
      paramsB: 70,
      isLoaded: true,
      isCloudVirtual: true,
      supportsTools: ready.some((n) => n.supportsTools),
      supportsVision: ready.some((n) => n.supportsVision),
      supportsThinking: ready.some((n) => n.supportsThinking),
      capabilities: ['completion'],
      maxContext: 32768,
      isEmbedding: false,
    };
  }

  updateConfig(patch = {}) {
    this.config = this._sanitizeConfig({
      ...this.config,
      ...patch,
      nodes: patch.nodes !== undefined ? patch.nodes : this.config.nodes,
    });
    this._ensureHealthRecords();
    this._saveConfig();
    return this.getStatus();
  }

  quickEnableTurbo() {
    // Ensure at least keyless fallback nodes exist if user has no ready nodes
    if (this.getEnabledReadyCloudNodes().length === 0) {
      const defaults = this._defaultNodes();
      for (const dn of defaults) {
        const existing = this.config.nodes.find((n) => n.presetId === dn.presetId);
        if (existing) {
          existing.enabled = true;
        } else {
          this.config.nodes.push(dn);
        }
      }
    }
    this.config.mode = CLOUD_MODES.TURBO_FAILOVER;
    this.config.autoFallbackLocal = true;
    this.resetHealth();
    this._saveConfig();
    this._recordEvent('mode', 'Включён бесперебойный Турбо-Кластер бесплатных серверов');
    return this.getStatus();
  }

  saveNode(input = {}) {
    const existingIdx = input.id ? this.config.nodes.findIndex((n) => n.id === input.id) : -1;
    const existing = existingIdx >= 0 ? this.config.nodes[existingIdx] : null;
    const preset = getProviderPreset(input.presetId || existing?.presetId);

    // Keep existing API key if UI submitted empty/undefined while editing and didn't request clearKey
    let nextApiKey = existing?.apiKey ?? (preset?.defaultApiKey || '');
    if (input.clearKey === true) {
      nextApiKey = '';
    } else if (typeof input.apiKey === 'string' && input.apiKey.trim() !== '') {
      nextApiKey = input.apiKey.trim();
    }

    const defaultPrio = preset?.category === 'fast_free' ? 15 : 90;
    const sanitized = this._sanitizeNode(
      {
        ...(existing || {}),
        ...input,
        id: existing?.id || input.id || `node_${preset?.id || 'custom'}_${crypto.randomBytes(3).toString('hex')}`,
        apiKey: nextApiKey,
        priority: input.priority !== undefined ? Number(input.priority) : (existing?.priority ?? defaultPrio),
      },
      defaultPrio
    );

    if (!sanitized.baseUrl) {
      throw new Error('Укажите базовый URL сервера (например https://api.groq.com/openai/v1).');
    }

    if (existingIdx >= 0) {
      this.config.nodes[existingIdx] = sanitized;
    } else {
      this.config.nodes.push(sanitized);
    }
    this.config.nodes.sort((a, b) => a.priority - b.priority);
    this._ensureHealthRecords();
    // Reset health when credentials or model change
    this.resetHealth(sanitized.id);
    this._saveConfig();
    this._recordEvent('config', `Сохранён узел: ${sanitized.name} (${sanitized.model})`);
    return { node: this._serializeNode(sanitized), status: this.getStatus() };
  }

  deleteNode(nodeId) {
    const idx = this.config.nodes.findIndex((n) => n.id === nodeId);
    if (idx === -1) throw new Error('Узел не найден.');
    const [removed] = this.config.nodes.splice(idx, 1);
    this.health.delete(nodeId);
    this._saveConfig();
    this._recordEvent('config', `Удалён узел: ${removed.name}`);
    return this.getStatus();
  }

  reorderNode(nodeId, direction = 'up') {
    const idx = this.config.nodes.findIndex((n) => n.id === nodeId);
    if (idx === -1) throw new Error('Узел не найден.');
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx >= 0 && swapIdx < this.config.nodes.length) {
      const tmp = this.config.nodes[idx];
      this.config.nodes[idx] = this.config.nodes[swapIdx];
      this.config.nodes[swapIdx] = tmp;
      this.config.nodes.forEach((n, i) => { n.priority = (i + 1) * 10; });
      this._saveConfig();
    }
    return this.getStatus();
  }

  resetHealth(nodeId = null) {
    this._ensureHealthRecords();
    const ids = nodeId ? [nodeId] : Array.from(this.health.keys());
    for (const id of ids) {
      const h = this.health.get(id);
      if (!h) continue;
      h.status = 'healthy';
      h.consecutiveFailures = 0;
      h.cooldownUntil = 0;
      h.lastError = '';
      h.lastErrorKind = '';
    }
    return this.getStatus();
  }

  _nodeSpeedRank(node) {
    const h = this._getHealth(node.id);
    const preset = getProviderPreset(node.presetId);
    // Prefer real measured EMA tok/s (adjusted by TTFT penalty), else preset speedScore
    if (h && h.avgTokPerSec > 0) {
      const ttftPenalty = Math.min(80, (h.avgTtftMs || 0) / 80);
      return h.avgTokPerSec * 2 - ttftPenalty;
    }
    return (preset?.speedScore || 120) - (node.priority * 0.25);
  }

  /**
   * Build the ordered uninterrupted failover execution plan for the current request.
   */
  selectExecutionPlan({ localConnected = false, localModelName = null } = {}) {
    const mode = this.config.mode;
    const localStep = localConnected && localModelName
      ? { kind: 'local', id: 'local_ollama', name: 'Локальная Ollama', model: localModelName }
      : null;

    if (mode === CLOUD_MODES.LOCAL_ONLY) {
      return localStep ? [localStep] : [];
    }

    const readyCloud = this.getEnabledReadyCloudNodes();
    const now = Date.now();

    const healthyNodes = [];
    const cooldownNodes = [];

    for (const node of readyCloud) {
      const h = this._getHealth(node.id);
      if (h.cooldownUntil > now) {
        cooldownNodes.push({ node, cooldownUntil: h.cooldownUntil, isAuthErr: h.status === 'auth_error' });
      } else {
        healthyNodes.push(node);
      }
    }

    // Order healthy nodes according to routing strategy
    if (this.config.strategy === CLOUD_STRATEGIES.FASTEST) {
      healthyNodes.sort((a, b) => this._nodeSpeedRank(b) - this._nodeSpeedRank(a));
    } else if (this.config.strategy === CLOUD_STRATEGIES.PRIORITY) {
      healthyNodes.sort((a, b) => a.priority - b.priority);
    } else if (this.config.strategy === CLOUD_STRATEGIES.ROUND_ROBIN && healthyNodes.length > 1) {
      healthyNodes.sort((a, b) => a.priority - b.priority);
      const shift = this.rrCursor % healthyNodes.length;
      this.rrCursor = (this.rrCursor + 1) % 1000000;
      const rotated = [...healthyNodes.slice(shift), ...healthyNodes.slice(0, shift)];
      healthyNodes.splice(0, healthyNodes.length, ...rotated);
    }

    // Sort cooldown nodes by earliest expiry (skipping auth_error unless literally nothing else)
    cooldownNodes.sort((a, b) => {
      if (a.isAuthErr !== b.isAuthErr) return a.isAuthErr ? 1 : -1;
      return a.cooldownUntil - b.cooldownUntil;
    });

    const expandNodeKeys = (node, lastResort = false) => {
      const keys = parseKeyPool(node.apiKey);
      if (keys.length <= 1) {
        return [{
          kind: 'cloud',
          id: node.id,
          name: node.name,
          node,
          apiKey: keys[0] || '',
          keyIndex: 0,
          keyCount: keys.length,
          model: node.model,
          lastResort,
        }];
      }
      return keys.map((k, idx) => ({
        kind: 'cloud',
        id: node.id,
        name: `${node.name} [ключ #${idx + 1}]`,
        node,
        apiKey: k,
        keyIndex: idx,
        keyCount: keys.length,
        model: node.model,
        lastResort,
      }));
    };

    const cloudHealthySteps = healthyNodes.flatMap((n) => expandNodeKeys(n, false));
    const cloudLastResortSteps = cooldownNodes
      .filter((c) => !c.isAuthErr)
      .flatMap((c) => expandNodeKeys(c.node, true));

    const plan = [];
    if (mode === CLOUD_MODES.LOCAL_FIRST) {
      if (localStep) plan.push(localStep);
      plan.push(...cloudHealthySteps);
      if (cloudHealthySteps.length === 0) plan.push(...cloudLastResortSteps);
    } else if (mode === CLOUD_MODES.CLOUD_ONLY) {
      plan.push(...cloudHealthySteps);
      plan.push(...cloudLastResortSteps);
    } else {
      // TURBO_FAILOVER: fastest healthy free clouds -> local Ollama safety net -> last-resort cloud retry
      plan.push(...cloudHealthySteps);
      if (this.config.autoFallbackLocal && localStep) plan.push(localStep);
      if (plan.length === 0) plan.push(...cloudLastResortSteps);
    }

    return plan.slice(0, Math.max(this.config.maxFailoverAttempts, plan.length > 0 ? 1 : 0));
  }

  /**
   * Probe a single node's reachability, latency, and live model list.
   */
  async probeNode(nodeId) {
    const node = this.config.nodes.find((n) => n.id === nodeId);
    if (!node) throw new Error('Узел не найден.');
    const h = this._getHealth(node.id);
    const keys = parseKeyPool(node.apiKey);
    const preset = getProviderPreset(node.presetId);
    h.lastCheckedAt = new Date().toISOString();

    if (preset?.requiresKey && keys.length === 0) {
      h.status = 'auth_error';
      h.lastError = 'Требуется бесплатный API-ключ.';
      return { id: node.id, ok: false, error: h.lastError, latencyMs: null, models: [] };
    }
    if (preset?.needsAccountId && !node.accountId) {
      h.status = 'auth_error';
      h.lastError = 'Укажите Cloudflare Account ID.';
      return { id: node.id, ok: false, error: h.lastError, latencyMs: null, models: [] };
    }

    try {
      const res = await fetchOpenAiModels({
        baseUrl: node.baseUrl,
        accountId: node.accountId,
        apiKey: keys[0] || '',
        extraHeaders: node.extraHeaders,
        timeoutMs: 7000,
      });
      h.status = 'healthy';
      h.consecutiveFailures = 0;
      h.cooldownUntil = 0;
      h.lastError = '';
      h.lastLatencyMs = res.latencyMs;
      h.liveModels = res.models;
      return { id: node.id, name: node.name, ok: true, latencyMs: res.latencyMs, modelsCount: res.models.length, models: res.models };
    } catch (err) {
      // Some keyless gateways (like text.pollinations.ai/openai) return 404 on /models even when /chat/completions works!
      if (err.statusCode === 404 && !preset?.requiresKey) {
        h.status = 'healthy';
        h.lastError = '';
        h.lastLatencyMs = h.lastLatencyMs ?? 150;
        return {
          id: node.id,
          name: node.name,
          ok: true,
          latencyMs: h.lastLatencyMs,
          modelsCount: preset?.suggestedModels?.length || 1,
          models: preset?.suggestedModels || [node.model],
          note: 'Сервер отвечает (список /models не используется)',
        };
      }
      this._recordFailure(node, err);
      return { id: node.id, name: node.name, ok: false, error: err.message, statusCode: err.statusCode || 0, latencyMs: null, models: [] };
    }
  }

  async probeAllNodes() {
    const enabled = this.config.nodes.filter((n) => n.enabled);
    const results = await Promise.all(enabled.map((n) => this.probeNode(n.id)));
    const okCount = results.filter((r) => r.ok).length;
    this._recordEvent('probe', `Проверка кластера: ${okCount}/${results.length} узлов готовы к работе`);
    return { results, status: this.getStatus() };
  }

  async fetchModelsForNode({ nodeId = null, baseUrl = '', apiKey = '', accountId = '', presetId = '' } = {}) {
    const existing = nodeId ? this.config.nodes.find((n) => n.id === nodeId) : null;
    const preset = getProviderPreset(presetId || existing?.presetId);
    const effectiveBase = baseUrl || existing?.baseUrl || preset?.baseUrl || '';
    const effectiveKey = parseKeyPool(apiKey || existing?.apiKey || preset?.defaultApiKey || '')[0] || '';
    const effectiveAcc = accountId || existing?.accountId || '';
    const extraHeaders = existing?.extraHeaders || preset?.extraHeaders || {};

    try {
      const res = await fetchOpenAiModels({
        baseUrl: effectiveBase,
        accountId: effectiveAcc,
        apiKey: effectiveKey,
        extraHeaders,
        timeoutMs: 8000,
      });
      if (existing) {
        const h = this._getHealth(existing.id);
        h.liveModels = res.models;
      }
      return { ok: true, models: res.models.length > 0 ? res.models : (preset?.suggestedModels || []), latencyMs: res.latencyMs };
    } catch (err) {
      return {
        ok: false,
        error: err.message,
        models: preset?.suggestedModels || [],
      };
    }
  }

  /**
   * Execute an uninterrupted chatStream across the failover plan!
   */
  async chatStream({
    localClient = null,
    localConnected = false,
    localModelName = null,
    model,
    messages,
    tools = undefined,
    options = {},
    think = undefined,
    keepAlive = '30m',
    signal = null,
    onToken = null,
    onThinking = null,
    onProgress = null,
    onFailover = null,
  }) {
    const plan = this.selectExecutionPlan({
      localConnected,
      localModelName: localModelName || (localConnected ? model : null),
    });

    if (plan.length === 0) {
      throw new Error(
        'Нет доступных серверов для генерации. Включите бесплатный облачный узел в «⚡ Турбо-кластер» или запустите локальную Ollama.'
      );
    }

    const failures = [];
    let accumulatedContent = '';
    let accumulatedThinking = '';
    let failoverCount = 0;

    for (let idx = 0; idx < plan.length; idx++) {
      if (signal?.aborted) {
        const abortErr = new Error('Генерация прервана пользователем');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      const target = plan[idx];
      let emittedTextThisAttempt = '';
      let emittedThinkThisAttempt = '';

      // If a previous node died mid-stream after sending partial text, ask the backup node to seamlessly continue!
      const isContinuation = accumulatedContent.length >= 12 && this.config.seamlessMidStreamResume;
      const attemptMessages = isContinuation
        ? [
            ...messages,
            { role: 'assistant', content: accumulatedContent },
            {
              role: 'user',
              content:
                'Продолжи предыдущий ответ ровно с места обрыва, без повторения уже написанного текста и без извинений.',
            },
          ]
        : messages;

      const wrappedOnToken = (chunk) => {
        emittedTextThisAttempt += chunk;
        accumulatedContent += chunk;
        if (onToken) onToken(chunk);
      };

      const wrappedOnThinking = (chunk) => {
        emittedThinkThisAttempt += chunk;
        accumulatedThinking += chunk;
        if (onThinking) onThinking(chunk);
      };

      const wrappedOnProgress = (prog) => {
        if (onProgress) {
          onProgress({
            ...prog,
            provider: target.kind === 'local' ? 'ollama' : (target.node?.presetId || 'cloud'),
            nodeId: target.id,
            nodeName: target.name,
            nodeModel: target.model,
            failoverCount,
          });
        }
      };

      // ---------- LOCAL OLLAMA EXECUTION ----------
      if (target.kind === 'local') {
        if (!localClient) {
          failures.push({ name: target.name, reason: 'Локальный клиент Ollama не инициализирован' });
          continue;
        }
        try {
          const res = await localClient.chatStream({
            model: target.model,
            messages: attemptMessages,
            tools,
            options,
            think,
            keepAlive,
            signal,
            onToken: wrappedOnToken,
            onThinking: wrappedOnThinking,
            onProgress: wrappedOnProgress,
          });
          return {
            content: accumulatedContent || res.content,
            thinking: accumulatedThinking || res.thinking,
            toolCalls: res.toolCalls || [],
            metrics: {
              ...(res.metrics || {}),
              provider: 'ollama',
              nodeId: 'local_ollama',
              nodeName: 'Локальная Ollama',
              nodeModel: target.model,
              failoverCount,
            },
          };
        } catch (err) {
          if (err?.name === 'AbortError' || signal?.aborted) throw err;
          failures.push({ name: target.name, reason: err.message });
          const next = plan[idx + 1];
          if (next) {
            failoverCount++;
            const note = `⚡ ${target.name} недоступна (${err.message.slice(0, 80)}) → бесшовный переход на ${next.name}`;
            this._recordEvent('failover', note, { from: target.name, to: next.name });
            if (onFailover) onFailover({ from: target.name, to: next.name, reason: err.message, attempt: failoverCount, message: note });
          }
          continue;
        }
      }

      // ---------- CLOUD NODE EXECUTION (with smart compat fallback) ----------
      const node = target.node;
      const runCloudAttempt = async ({ allowTools, allowVision, includeUsage }) => {
        return await openaiChatStream({
          baseUrl: node.baseUrl,
          accountId: node.accountId,
          apiKey: target.apiKey,
          model: target.model,
          messages: attemptMessages,
          tools: allowTools && node.supportsTools ? tools : undefined,
          options,
          extraHeaders: node.extraHeaders,
          includeUsage,
          allowVision: allowVision && node.supportsVision,
          firstTokenTimeoutMs: this.config.firstTokenTimeoutMs,
          idleTimeoutMs: this.config.idleTimeoutMs,
          signal,
          onToken: wrappedOnToken,
          onThinking: wrappedOnThinking,
          onProgress: wrappedOnProgress,
        });
      };

      try {
        let res;
        try {
          res = await runCloudAttempt({ allowTools: true, allowVision: true, includeUsage: true });
        } catch (firstErr) {
          if (firstErr?.name === 'AbortError' || signal?.aborted) throw firstErr;
          // Auto-retry same fast node once without tools/stream_options/images if HTTP 400 compatibility rejection
          const clsFirst = classifyProviderError(firstErr, 1);
          if (clsFirst.kind === 'compat' && !emittedTextThisAttempt && !emittedThinkThisAttempt) {
            res = await runCloudAttempt({ allowTools: false, allowVision: false, includeUsage: false });
          } else {
            throw firstErr;
          }
        }

        this._recordSuccess(node, res.metrics);
        if (failoverCount > 0) {
          this._recordEvent('recovered', `✓ Ответ успешно получен через резервный узел ${target.name} (${res.metrics.tokPerSec} ток/с)`);
        }

        return {
          content: accumulatedContent || res.content,
          thinking: accumulatedThinking || res.thinking,
          toolCalls: res.toolCalls || [],
          metrics: {
            ...(res.metrics || {}),
            provider: node.presetId || 'cloud',
            nodeId: node.id,
            nodeName: target.name,
            nodeModel: target.model,
            failoverCount,
          },
        };
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) throw err;

        // If node has multiple keys and error is rate_limit/auth, only put the whole node on cooldown after last key fails!
        const hasMoreKeysSameNode = target.keyCount > 1 && plan[idx + 1]?.id === target.id;
        const cls = hasMoreKeysSameNode
          ? classifyProviderError(err, 1)
          : this._recordFailure(node, err);

        failures.push({ name: target.name, reason: `${cls.label}: ${err.message.slice(0, 100)}` });

        const next = plan[idx + 1];
        if (next) {
          failoverCount++;
          const midStreamTag = emittedTextThisAttempt.length >= 12 ? ' (бесшовное продолжение ответа)' : '';
          const note = `⚡ ${target.name}: ${cls.label} → автопереключение на ${next.name}${midStreamTag}`;
          this._recordEvent('failover', note, {
            from: target.name,
            to: next.name,
            kind: cls.kind,
            midStream: emittedTextThisAttempt.length >= 12,
          });
          if (onFailover) {
            onFailover({
              from: target.name,
              to: next.name,
              kind: cls.kind,
              reason: err.message,
              attempt: failoverCount,
              midStream: emittedTextThisAttempt.length >= 12,
              message: note,
            });
          }
          continue;
        }
      }
    }

    const summary = failures.map((f, i) => `${i + 1}) ${f.name} — ${f.reason}`).join('\n');
    throw new Error(
      `Все узлы генерации (${failures.length}) временно недоступны:\n${summary}\nОткройте «⚡ Турбо-кластер», чтобы добавить бесплатный ключ (Groq / Gemini / NVIDIA NIM / OpenRouter) или запустить локальную Ollama.`
    );
  }

  _serializeNode(node) {
    const h = this._getHealth(node.id);
    const preset = getProviderPreset(node.presetId);
    const keys = parseKeyPool(node.apiKey);
    const cooldownRemainingSec = h.cooldownUntil > Date.now()
      ? Math.max(1, Math.ceil((h.cooldownUntil - Date.now()) / 1000))
      : 0;
    const missingKey = Boolean(preset?.requiresKey && keys.length === 0);
    const missingAccount = Boolean(preset?.needsAccountId && !node.accountId);
    return {
      id: node.id,
      presetId: node.presetId,
      name: node.name,
      baseUrl: node.baseUrl,
      accountId: node.accountId || '',
      model: node.model,
      enabled: node.enabled,
      priority: node.priority,
      supportsTools: node.supportsTools,
      supportsVision: node.supportsVision,
      supportsThinking: node.supportsThinking,
      requiresKey: Boolean(preset?.requiresKey),
      needsAccountId: Boolean(preset?.needsAccountId),
      hasKey: keys.length > 0,
      keyCount: keys.length,
      maskedKey: maskApiKey(node.apiKey),
      ready: Boolean(node.enabled && node.baseUrl && !missingKey && !missingAccount),
      missingKey,
      missingAccount,
      signupUrl: preset?.signupUrl || '',
      speedHint: preset?.speedHint || '',
      freeLimits: preset?.freeLimits || '',
      suggestedModels: Array.from(new Set([...(h.liveModels || []), ...(preset?.suggestedModels || []), node.model].filter(Boolean))),
      health: {
        status: missingKey || missingAccount ? 'needs_key' : h.status,
        cooldownRemainingSec,
        consecutiveFailures: h.consecutiveFailures,
        lastError: h.lastError,
        lastErrorKind: h.lastErrorKind,
        lastLatencyMs: h.lastLatencyMs,
        avgTokPerSec: h.avgTokPerSec,
        avgTtftMs: h.avgTtftMs,
        successCount: h.successCount,
        failCount: h.failCount,
        totalTokens: h.totalTokens,
        lastSuccessAt: h.lastSuccessAt,
        lastCheckedAt: h.lastCheckedAt,
      },
    };
  }

  getStatus() {
    this._ensureHealthRecords();
    const serializedNodes = this.config.nodes.map((n) => this._serializeNode(n));
    const readyNodes = serializedNodes.filter((n) => n.ready);
    const healthyNodes = readyNodes.filter((n) => n.health.status === 'healthy');
    const peakTokPerSec = serializedNodes.reduce((mx, n) => Math.max(mx, n.health.avgTokPerSec || 0), 0);

    return {
      mode: this.config.mode,
      strategy: this.config.strategy,
      firstTokenTimeoutMs: this.config.firstTokenTimeoutMs,
      idleTimeoutMs: this.config.idleTimeoutMs,
      maxFailoverAttempts: this.config.maxFailoverAttempts,
      autoFallbackLocal: this.config.autoFallbackLocal,
      seamlessMidStreamResume: this.config.seamlessMidStreamResume,
      active: this.isCloudActive(),
      readyCount: readyNodes.length,
      healthyCount: healthyNodes.length,
      totalNodes: serializedNodes.length,
      peakTokPerSec,
      nodes: serializedNodes,
      presets: FREE_PROVIDER_PRESETS,
      events: this.events.slice(0, 20),
    };
  }
}

/**
 * Drop-in resilient router wrapping local OllamaClient + CloudMeshManager.
 * Exposes the exact OllamaClient method surface so AgentEngine works seamlessly!
 */
export class ResilientClientRouter {
  constructor({ cloudMesh, getLocalClient, getLocalConnected, getLocalModelName, onFailover = null }) {
    this.cloudMesh = cloudMesh;
    this.getLocalClient = getLocalClient;
    this.getLocalConnected = getLocalConnected;
    this.getLocalModelName = getLocalModelName;
    this.onFailover = onFailover;
    this._turnFailoverHandler = null;
  }

  setTurnFailoverHandler(fn) {
    this._turnFailoverHandler = typeof fn === 'function' ? fn : null;
  }

  async chatStream(params) {
    const localClient = this.getLocalClient();
    const localConnected = Boolean(this.getLocalConnected());
    const localModelName = this.getLocalModelName ? this.getLocalModelName() : params.model;

    if (!this.cloudMesh || !this.cloudMesh.isCloudActive()) {
      if (!localClient) throw new Error('Локальная Ollama не подключена.');
      const res = await localClient.chatStream(params);
      if (res?.metrics) {
        res.metrics.provider = 'ollama';
        res.metrics.nodeName = 'Локальная Ollama';
        res.metrics.nodeModel = params.model;
      }
      return res;
    }

    return await this.cloudMesh.chatStream({
      ...params,
      localClient,
      localConnected,
      localModelName,
      onFailover: (ev) => {
        if (this._turnFailoverHandler) this._turnFailoverHandler(ev);
        if (this.onFailover) this.onFailover(ev);
      },
    });
  }

  async warmupModel(modelName, numCtx, keepAlive) {
    const lc = this.getLocalClient();
    if (!lc || !this.getLocalConnected()) return { ok: false };
    return await lc.warmupModel(modelName, numCtx, keepAlive);
  }

  async listModels() {
    const lc = this.getLocalClient();
    if (!lc || !this.getLocalConnected()) return [];
    return await lc.listModels();
  }

  async listRunningModels() {
    const lc = this.getLocalClient();
    if (!lc || !this.getLocalConnected()) return [];
    return await lc.listRunningModels();
  }

  async unloadModel(modelName) {
    const lc = this.getLocalClient();
    if (!lc) return { ok: false };
    return await lc.unloadModel(modelName);
  }

  async ping(timeoutMs) {
    const lc = this.getLocalClient();
    if (!lc) return false;
    return await lc.ping(timeoutMs);
  }

  async runSpeedBenchmark(args) {
    const lc = this.getLocalClient();
    if (this.cloudMesh && this.cloudMesh.isCloudActive()) {
      const promptText = 'Напиши короткую функцию суммирования массива на JavaScript (3 строки кода).';
      const first = await this.chatStream({
        model: args.model,
        messages: [{ role: 'user', content: promptText }],
        options: { num_ctx: args.numCtx, num_predict: 64, temperature: 0.2 },
        signal: args.signal,
      });
      const second = await this.chatStream({
        model: args.model,
        messages: [
          { role: 'system', content: args.systemPrompt },
          { role: 'user', content: promptText },
        ],
        tools: args.tools,
        options: { num_ctx: args.numCtx, num_predict: 64, temperature: 0.2 },
        signal: args.signal,
      });
      const third = await this.chatStream({
        model: args.model,
        messages: [
          { role: 'system', content: args.systemPrompt },
          { role: 'user', content: promptText },
          { role: 'assistant', content: second.content || 'OK' },
          { role: 'user', content: 'Теперь добавь проверку на пустой массив (3 строки).' },
        ],
        tools: args.tools,
        options: { num_ctx: args.numCtx, num_predict: 64, temperature: 0.2 },
        signal: args.signal,
      });
      return { console: first.metrics, agentCold: second.metrics, agentWarm: third.metrics };
    }
    if (!lc) throw new Error('Ollama не подключена.');
    return await lc.runSpeedBenchmark(args);
  }

  destroy() {
    const lc = this.getLocalClient();
    if (lc && typeof lc.destroy === 'function') lc.destroy();
  }
}
