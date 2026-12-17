import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';
import { parseCurlCommand, parseFlexibleHeaders } from './external-apis.js';

export const API_PROTOCOLS = {
  OPENAI: 'openai',               // OpenAI Chat Completions (/chat/completions)
  ANTHROPIC: 'anthropic',         // Native Anthropic Claude Messages API (/v1/messages)
  GEMINI_NATIVE: 'gemini_native', // Native Google Gemini REST API (/v1beta/models/{m}:streamGenerateContent)
  OLLAMA_REMOTE: 'ollama_remote', // Remote Ollama REST API (/api/chat + /api/tags)
  AZURE_OPENAI: 'azure_openai',   // Azure OpenAI Service (api-key header + ?api-version=...)
};

export const API_AUTH_TYPES = {
  AUTO: 'auto',
  BEARER: 'bearer',
  X_API_KEY: 'x-api-key',
  API_KEY: 'api-key',
  CUSTOM_HEADER: 'custom_header',
  QUERY: 'query',
  NONE: 'none',
};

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
 * Curated catalog of 30 verified OpenAI-compatible inference servers (Dec 2026).
 * Categories:
 *  - fast_free: Permanent or renewable free-tier APIs (no credit card required, zero volunteer queue)
 *  - keyless:   Zero-registration anonymous servers that work out of the box
 *  - turbo_key: Additional ultra-fast / optional-key providers
 *  - custom:    Any self-hosted vLLM / LM Studio / llama.cpp / VPS / LAN / Colab Ollama gateway
 */
export const FREE_PROVIDER_PRESETS = [
  // ===================== 1. FAST FREE TIERS (NO CARD, NO QUEUE) =====================
  {
    id: 'groq',
    name: 'Groq LPU (Сверхбыстрый)',
    badge: '500–1000 т/с · Без карты · 0 очередей',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['GROQ_API_KEY'],
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'openai/gpt-oss-120b',
    defaultFallbackModels: ['qwen/qwen3.8-27b', 'openai/gpt-oss-20b'],
    suggestedModels: [
      'openai/gpt-oss-120b',
      'qwen/qwen3.8-27b',
      'openai/gpt-oss-20b',
      'groq/compound',
      'groq/compound-mini',
    ],
    speedHint: '500–1000+ ток/с',
    speedScore: 840,
    freeLimits: '30 запр/мин · 1 000 запр/день · 200K токенов/день на каждую модель (без карты)',
    signupUrl: 'https://console.groq.com/keys',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'gemini',
    name: 'Google AI Studio (Gemini Free)',
    badge: 'Постоянный Free · Без карты · 0 очередей',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-3.6-flash',
    defaultFallbackModels: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemma-4-31b-it'],
    suggestedModels: [
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash-lite',
      'gemma-4-31b-it',
    ],
    speedHint: '150–350 ток/с',
    speedScore: 370,
    freeLimits: 'Постоянный Free-тариф Google без карты (Gemini 3.8/3.6 Flash, Flash-Lite, Gemma 4, 1M контекст)',
    signupUrl: 'https://aistudio.google.com/apikey',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'nvidia_nim',
    name: 'NVIDIA NIM Free Endpoints',
    badge: '~40 RPM · 70B–550B · Без дневн. лимита',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['NVIDIA_API_KEY', 'NVAPI_KEY'],
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    defaultModel: 'deepseek-ai/deepseek-v4.1-flash',
    defaultFallbackModels: ['nvidia/nemotron-3-ultra-550b-a55b', 'meta/llama-3.3-70b-instruct'],
    suggestedModels: [
      'deepseek-ai/deepseek-v4.1-flash',
      'nvidia/nemotron-3-ultra-550b-a55b',
      'meta/llama-3.3-70b-instruct',
      'openai/gpt-oss-120b',
      'qwen/qwen3-coder-480b-a35b-instruct',
    ],
    speedHint: '120–300 ток/с',
    speedScore: 300,
    freeLimits: 'До 40 запр/мин бесплатно на серверах NVIDIA без дневного лимита токенов (без карты)',
    signupUrl: 'https://build.nvidia.com',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'opentyphoon',
    name: 'OpenTyphoon API (SCB 10X)',
    badge: '200 RPM · Без дневного лимита · Без карты',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['OPENTYPHOON_API_KEY', 'TYPHOON_API_KEY'],
    baseUrl: 'https://api.opentyphoon.ai/v1',
    defaultModel: 'typhoon-v2.5-30b-a3b-instruct',
    defaultFallbackModels: ['typhoon-v2.1-12b-instruct'],
    suggestedModels: [
      'typhoon-v2.5-30b-a3b-instruct',
      'typhoon-v2.1-12b-instruct',
    ],
    speedHint: '140–320 ток/с',
    speedScore: 310,
    freeLimits: '200 запр/мин (5 запр/сек) и НЕТ опубликованного дневного лимита (MoE Qwen3-30B-A3B, без карты)',
    signupUrl: 'https://playground.opentyphoon.ai/api-key',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'dreamprompting',
    name: 'DreamPrompting Gateway (Auto)',
    badge: '100 RPM · 5 000 запр/день · Без карты',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['DREAMPROMPTING_API_KEY'],
    baseUrl: 'https://dreamprompting.com/api/v1',
    defaultModel: 'auto',
    defaultFallbackModels: ['groq/openai/gpt-oss-120b', 'google/gemini-3.5-flash-lite'],
    suggestedModels: [
      'auto',
      'groq/openai/gpt-oss-120b',
      'google/gemini-3.5-flash-lite',
    ],
    speedHint: '130–350 ток/с',
    speedScore: 305,
    freeLimits: '100 запр/мин · 5 000 запр/день · 500K токенов/день, встроенный авто-фейловер по 24 провайдерам (без карты)',
    signupUrl: 'https://dreamprompting.com/account',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'vaaya',
    name: 'Vaaya AI (Free 30 RPM)',
    badge: '30 RPM · 200K ток/день · Без карты',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['VAAYA_API_KEY'],
    baseUrl: 'https://vaaya.ai/api/llm/v1',
    defaultModel: 'openai/gpt-oss-120b',
    defaultFallbackModels: ['google/gemma-4-26b', 'deepseek-ai/deepseek-v4-flash', 'openai/gpt-oss-20b'],
    suggestedModels: [
      'openai/gpt-oss-120b',
      'google/gemma-4-26b',
      'deepseek-ai/deepseek-v4-flash',
      'openai/gpt-oss-20b',
    ],
    speedHint: '110–260 ток/с',
    speedScore: 260,
    freeLimits: '30 запр/мин · 200 000 токенов/день постоянно бесплатно (без карты, без очередей)',
    signupUrl: 'https://vaaya.ai',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'requesty',
    name: 'Requesty Free Gateway',
    badge: '20 RPM · 200 запр/день · Без карты',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['REQUESTY_API_KEY'],
    baseUrl: 'https://router.requesty.ai/v1',
    defaultModel: 'google/gemma-4-31b-it',
    defaultFallbackModels: ['nvidia/nemotron-3-ultra-550b-a55b', 'nvidia/nemotron-3.5-lightning-30b-a3b'],
    suggestedModels: [
      'google/gemma-4-31b-it',
      'nvidia/nemotron-3-ultra-550b-a55b',
      'nvidia/nemotron-3.5-lightning-30b-a3b',
    ],
    speedHint: '100–250 ток/с',
    speedScore: 255,
    freeLimits: 'Постоянный Free-план без карты и очередей: 20 запр/мин · 200 запр/день ($0/токен)',
    signupUrl: 'https://app.requesty.ai',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'openrouter',
    name: 'OpenRouter (:free Auto-Router)',
    badge: '20+ :free моделей · Автороутер',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['OPENROUTER_API_KEY'],
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
    defaultFallbackModels: ['google/gemma-4-31b-it:free', 'nvidia/nemotron-3-super-120b-a12b:free'],
    suggestedModels: [
      'openrouter/free',
      'google/gemma-4-31b-it:free',
      'nvidia/nemotron-3-super-120b-a12b:free',
      'qwen/qwen3-coder:free',
      'meta-llama/llama-3.3-70b-instruct:free',
    ],
    speedHint: '90–260 ток/с',
    speedScore: 230,
    freeLimits: '20 запр/мин · 50 запр/день бесплатно (1 000/день после $10 пополнения)',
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
    id: 'zai_glm',
    name: 'Z.ai / Zhipu GLM Flash (Free $0)',
    badge: 'Постоянно $0 · Без карты и тел.',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['ZAI_API_KEY', 'ZAI_GLM_API_KEY', 'ZHIPU_API_KEY'],
    baseUrl: 'https://api.z.ai/api/paas/v4',
    defaultModel: 'glm-4.7-flash',
    defaultFallbackModels: ['glm-4.5-flash', 'glm-4.6V-flash'],
    suggestedModels: [
      'glm-4.7-flash',
      'glm-4.5-flash',
      'glm-4.6V-flash',
    ],
    speedHint: '100–240 ток/с',
    speedScore: 225,
    freeLimits: 'Официально $0 навсегда на GLM Flash (без карты, без телефона, можно для коммерции)',
    signupUrl: 'https://z.ai/manage-apikey/apikey-list',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'cohere',
    name: 'Cohere Trial API (Free)',
    badge: '20 RPM · 1000 запр/мес · Без карты',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['COHERE_API_KEY', 'CO_API_KEY'],
    baseUrl: 'https://api.cohere.ai/compatibility/v1',
    defaultModel: 'command-a-03-2025',
    defaultFallbackModels: ['command-a-reasoning-08-2025', 'north-mini-code-1-0'],
    suggestedModels: [
      'command-a-03-2025',
      'command-a-reasoning-08-2025',
      'north-mini-code-1-0',
      'command-r-08-2024',
    ],
    speedHint: '90–210 ток/с',
    speedScore: 195,
    freeLimits: 'Бесплатный Trial-ключ без карты: 20 запр/мин, 1 000 вызовов/мес (некоммерч.)',
    signupUrl: 'https://dashboard.cohere.com/api-keys',
    supportsTools: true,
    supportsVision: false,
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
    defaultFallbackModels: ['@cf/openai/gpt-oss-120b', '@cf/qwen/qwen2.5-coder-32b-instruct'],
    suggestedModels: [
      '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      '@cf/openai/gpt-oss-120b',
      '@cf/openai/gpt-oss-20b',
      '@cf/qwen/qwen2.5-coder-32b-instruct',
      '@cf/meta/llama-3.1-8b-instruct-fast',
    ],
    speedHint: '100–220 ток/с',
    speedScore: 205,
    freeLimits: '10 000 бесплатных Neurons каждый день без карты (до 300 RPM; нужен Account ID)',
    signupUrl: 'https://dash.cloudflare.com',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: false,
    extraHeaders: {},
  },
  {
    id: 'ollama_cloud',
    name: 'Ollama Cloud (Официальный)',
    badge: 'Free квоты 5ч / 7д · 480B+',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['OLLAMA_CLOUD_API_KEY', 'OLLAMA_API_KEY'],
    baseUrl: 'https://ollama.com/v1',
    defaultModel: 'qwen3-coder:480b-cloud',
    defaultFallbackModels: ['gpt-oss:120b-cloud', 'deepseek-v3.1:671b-cloud'],
    suggestedModels: [
      'qwen3-coder:480b-cloud',
      'gpt-oss:120b-cloud',
      'gpt-oss:20b-cloud',
      'deepseek-v3.1:671b-cloud',
      'gemma4:31b-cloud',
    ],
    speedHint: '100–250 ток/с',
    speedScore: 240,
    freeLimits: 'Бесплатный облачный тариф Ollama (обновление квоты каждые 5 ч / 7 дней)',
    signupUrl: 'https://ollama.com/settings/keys',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'anyapi',
    name: 'AnyAPI Free Gateway',
    badge: '20 RPM · 200 RPD · Без карты',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['ANYAPI_API_KEY'],
    baseUrl: 'https://api.anyapi.ai/v1',
    defaultModel: 'gpt-oss-120b',
    defaultFallbackModels: ['qwen3-coder', 'gemma-4-31b'],
    suggestedModels: [
      'gpt-oss-120b',
      'qwen3-coder',
      'gemma-4-31b',
      'deepseek-chat',
      'llama-3.3-70b',
    ],
    speedHint: '90–220 ток/с',
    speedScore: 200,
    freeLimits: '20 запр/мин · 200 запр/день бесплатно через единый OpenAI-шлюз',
    signupUrl: 'https://anyapi.ai',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'meganova',
    name: 'MegaNova AI (Free Tier)',
    badge: '20–200 RPM · Обновляемый Free',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['MEGANOVA_API_KEY'],
    baseUrl: 'https://api.meganova.ai/v1',
    defaultModel: 'zai-org/GLM-4.7-Flash',
    defaultFallbackModels: ['mistralai/Mistral-Small-3.2-24B-Instruct-2506', 'meganova-ai/manta-flash-1.0'],
    suggestedModels: [
      'zai-org/GLM-4.7-Flash',
      'mistralai/Mistral-Small-3.2-24B-Instruct-2506',
      'meganova-ai/manta-flash-1.0',
    ],
    speedHint: '90–210 ток/с',
    speedScore: 190,
    freeLimits: 'Обновляемая бесплатная квота 50–500 запр/день без карты',
    signupUrl: 'https://meganova.ai',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: false,
    extraHeaders: {},
  },
  {
    id: 'fireworks',
    name: 'Fireworks AI (Быстрый GPU)',
    badge: '150–400 т/с · $1 старт без карты',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['FIREWORKS_API_KEY'],
    baseUrl: 'https://api.fireworks.ai/inference/v1',
    defaultModel: 'accounts/fireworks/models/gpt-oss-120b',
    defaultFallbackModels: ['accounts/fireworks/models/llama-v3p3-70b-instruct'],
    suggestedModels: [
      'accounts/fireworks/models/gpt-oss-120b',
      'accounts/fireworks/models/llama-v3p3-70b-instruct',
      'accounts/fireworks/models/deepseek-v3p1',
    ],
    speedHint: '150–400 ток/с',
    speedScore: 350,
    freeLimits: '$1 стартовый кредит без привязки карты (10 RPM), высокая скорость инференса',
    signupUrl: 'https://fireworks.ai/account/api-keys',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'alibaba_qwen',
    name: 'Alibaba Model Studio (Qwen Intl)',
    badge: '60 RPM · ~1M ток/модель',
    category: 'fast_free',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['DASHSCOPE_API_KEY', 'ALIBABA_MODEL_STUDIO_API_KEY'],
    baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    defaultFallbackModels: ['qwen-turbo', 'qwen3-coder-plus'],
    suggestedModels: [
      'qwen-plus',
      'qwen-turbo',
      'qwen3-coder-plus',
      'qwen-max',
    ],
    speedHint: '100–260 ток/с',
    speedScore: 235,
    freeLimits: 'Международный endpoint (Сингапур): ~1M бесплатных токенов на модель (90 дней, 60 RPM)',
    signupUrl: 'https://modelstudio.console.alibabacloud.com',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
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
    defaultFallbackModels: ['openai', 'gemini-fast', 'qwen-coder'],
    suggestedModels: [
      'openai-fast',
      'openai',
      'gemini-fast',
      'deepseek',
      'qwen-coder',
    ],
    speedHint: '80–180 ток/с',
    speedScore: 175,
    freeLimits: 'Бесплатные баллы Quest Pollen через GitHub без карты (sk_ ключ)',
    signupUrl: 'https://enter.pollinations.ai/keys',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: false,
    extraHeaders: {},
  },

  // ===================== 2. KEYLESS / ZERO-SIGNUP SERVERS =====================
  {
    id: 'blockrun_free',
    name: 'BlockRun Free (Без ключа · 300/ч)',
    badge: 'Без аккаунта · 30 RPM / 300/ч · 200 OK автозамена',
    category: 'keyless',
    requiresKey: false,
    defaultApiKey: '',
    envKeys: ['BLOCKRUN_API_KEY'],
    baseUrl: 'https://blockrun.ai/api/v1',
    defaultModel: 'nvidia/nemotron-3.5-lightning',
    defaultFallbackModels: [
      'nvidia/nemotron-3-super-120b',
      'nvidia/nemotron-3-ultra-550b',
      'nvidia/nemotron-3.5-bolt',
      'poolside/laguna-xs-2.1',
    ],
    suggestedModels: [
      'nvidia/nemotron-3.5-lightning',
      'nvidia/nemotron-3-super-120b',
      'nvidia/nemotron-3-ultra-550b',
      'nvidia/nemotron-3.5-bolt',
      'nvidia/minimax-m3.1-flash',
      'poolside/laguna-xs-2.1',
    ],
    speedHint: '100–250 ток/с',
    speedScore: 245,
    freeLimits: 'Без регистрации и без ключа: 30 RPM · 300 запр/час на IP, 9 OSS-моделей (1M ctx), при занятости сам подменяет модель',
    signupUrl: 'https://blockrun.ai/free',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'kilo_gateway',
    name: 'Kilo AI Gateway (Без ключа · 200/ч)',
    badge: 'Без регистрации · 200 запр/час · Автороутер',
    category: 'keyless',
    requiresKey: false,
    defaultApiKey: '',
    envKeys: ['KILO_API_KEY'],
    baseUrl: 'https://api.kilo.ai/api/gateway',
    defaultModel: 'kilo-auto/free',
    defaultFallbackModels: [
      'nvidia/nemotron-3.5-super-vl:free',
      'cohere/north-mini-code:free',
      'nvidia/nemotron-3.5-lightning:free',
    ],
    suggestedModels: [
      'kilo-auto/free',
      'nvidia/nemotron-3.5-super-vl:free',
      'cohere/north-mini-code:free',
      'nvidia/nemotron-3.5-lightning:free',
      'baidu/ernie-5.5-flash-preview:free',
    ],
    speedHint: '90–220 ток/с',
    speedScore: 230,
    freeLimits: 'Без регистрации и без очередей: 200 запр/час на IP + умный автороутер kilo-auto/free (256K контекст)',
    signupUrl: 'https://app.kilo.ai',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'ovhcloud_free',
    name: 'OVHcloud AI Endpoints EU (Без ключа)',
    badge: 'Без регистрации · Евро-сервер',
    category: 'keyless',
    requiresKey: false,
    defaultApiKey: '',
    envKeys: ['OVH_AI_ENDPOINTS_ACCESS_TOKEN'],
    baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
    defaultModel: 'gpt-oss-120b',
    defaultFallbackModels: ['Qwen3.8-27B', 'Qwen3-Coder-30B-A3B-Instruct', 'Meta-Llama-3_3-70B-Instruct'],
    suggestedModels: [
      'gpt-oss-120b',
      'Qwen3.8-27B',
      'Qwen3-Coder-30B-A3B-Instruct',
      'Meta-Llama-3_3-70B-Instruct',
      'Mistral-Nemo-Instruct-2407',
    ],
    speedHint: '60–160 ток/с',
    speedScore: 155,
    freeLimits: 'Европейский ЦОД без регистрации (2 RPM на модель; авто-ротация моделей; с ключом 400 RPM)',
    signupUrl: 'https://endpoints.ai.cloud.ovh.net',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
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
    defaultFallbackModels: ['openai-fast'],
    suggestedModels: ['openai', 'openai-fast'],
    speedHint: '40–120 ток/с',
    speedScore: 115,
    freeLimits: 'Без ключа и регистрации (~100 отв/день на IP; при 402/429 мгновенный переход)',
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
    defaultFallbackModels: [],
    suggestedModels: ['auto'],
    speedHint: '20–90 ток/с',
    speedScore: 65,
    freeLimits: 'Бесплатная волонтёрская GPU-сеть (анонимный ключ 0000000000, без карты)',
    signupUrl: 'https://aihorde.net/register',
    supportsTools: false,
    supportsVision: false,
    supportsThinking: false,
    extraHeaders: {},
  },

  // ===================== 3. ADDITIONAL ULTRA-FAST / KEY PROVIDERS =====================
  {
    id: 'cerebras',
    name: 'Cerebras Wafer-Scale',
    badge: '1000–2000+ т/с 🚀',
    category: 'turbo_key',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['CEREBRAS_API_KEY'],
    baseUrl: 'https://api.cerebras.ai/v1',
    defaultModel: 'gpt-oss-120b',
    defaultFallbackModels: ['qwen-3.8-27b'],
    suggestedModels: [
      'gpt-oss-120b',
      'qwen-3.8-27b',
      'llama-3.3-70b',
    ],
    speedHint: '1000–2000+ ток/с',
    speedScore: 980,
    freeLimits: 'Рекордная скорость на чипах WSE ($5 триал 30 дн. или свой API-ключ)',
    signupUrl: 'https://cloud.cerebras.ai',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'sambanova',
    name: 'SambaNova Cloud RDU',
    badge: '250–600 т/с · RDU',
    category: 'turbo_key',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['SAMBANOVA_API_KEY'],
    baseUrl: 'https://api.sambanova.ai/v1',
    defaultModel: 'gpt-oss-120b',
    defaultFallbackModels: ['Meta-Llama-3.3-70B-Instruct', 'DeepSeek-V3.2'],
    suggestedModels: [
      'gpt-oss-120b',
      'Meta-Llama-3.3-70B-Instruct',
      'DeepSeek-V3.2',
      'gemma-4-31B-it',
    ],
    speedHint: '250–600 ток/с',
    speedScore: 460,
    freeLimits: 'Высокоскоростной RDU-кластер (20 RPM / 200K TPD на аккаунтах с Free/кредитами)',
    signupUrl: 'https://cloud.sambanova.ai/apis',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'siliconflow',
    name: 'SiliconFlow (Free Open Models)',
    badge: 'Free малые модели · 1000 RPM',
    category: 'turbo_key',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['SILICONFLOW_API_KEY'],
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen3-8B',
    defaultFallbackModels: ['deepseek-ai/DeepSeek-R1-0528-Qwen3-8B', 'THUDM/GLM-4-9B-0414'],
    suggestedModels: [
      'Qwen/Qwen3-8B',
      'deepseek-ai/DeepSeek-R1-0528-Qwen3-8B',
      'THUDM/GLM-4-9B-0414',
      'XingChenAGI/Xing4.0-29B',
    ],
    speedHint: '120–260 ток/с',
    speedScore: 215,
    freeLimits: 'Постоянно бесплатные открытые модели 7B–29B (требуется верификация аккаунта)',
    signupUrl: 'https://cloud.siliconflow.cn',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'huggingface',
    name: 'Hugging Face Inference Router',
    badge: '200+ моделей · Мульти-провайдер',
    category: 'turbo_key',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['HF_TOKEN', 'HUGGINGFACE_API_KEY'],
    baseUrl: 'https://router.huggingface.co/v1',
    defaultModel: 'openai/gpt-oss-120b',
    defaultFallbackModels: ['deepseek-ai/DeepSeek-V3-0324', 'Qwen/Qwen3-Coder-480B-A35B-Instruct'],
    suggestedModels: [
      'openai/gpt-oss-120b',
      'deepseek-ai/DeepSeek-V3-0324',
      'Qwen/Qwen3-Coder-480B-A35B-Instruct',
      'meta-llama/Llama-3.3-70B-Instruct',
    ],
    speedHint: '100–280 ток/с',
    speedScore: 245,
    freeLimits: 'Единый роутер 200+ моделей Hugging Face (HF токен с балансом / PRO)',
    signupUrl: 'https://huggingface.co/settings/tokens',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'mistral',
    name: 'Mistral La Plateforme (EU)',
    badge: 'Евро-сервер · Codestral',
    category: 'turbo_key',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['MISTRAL_API_KEY'],
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    defaultFallbackModels: ['codestral-latest', 'open-mistral-nemo'],
    suggestedModels: [
      'mistral-small-latest',
      'codestral-latest',
      'open-mistral-nemo',
      'mistral-large-latest',
    ],
    speedHint: '100–240 ток/с',
    speedScore: 220,
    freeLimits: 'Быстрые европейские модели Mistral и Codestral (нужен активный ключ)',
    signupUrl: 'https://console.mistral.ai/api-keys',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: false,
    extraHeaders: {},
  },
  {
    id: 'deepseek',
    name: 'DeepSeek Direct API',
    badge: 'Прямой V3 / Reasoner',
    category: 'turbo_key',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['DEEPSEEK_API_KEY'],
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    defaultFallbackModels: ['deepseek-reasoner'],
    suggestedModels: [
      'deepseek-chat',
      'deepseek-reasoner',
    ],
    speedHint: '80–180 ток/с',
    speedScore: 185,
    freeLimits: 'Прямой высокостабильный API DeepSeek (по своему API-ключу)',
    signupUrl: 'https://platform.deepseek.com/api_keys',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'together',
    name: 'Together AI (GPU Cluster)',
    badge: 'Высокая скорость · Open Models',
    category: 'turbo_key',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['TOGETHER_API_KEY'],
    baseUrl: 'https://api.together.xyz/v1',
    defaultModel: 'Prism-ML/Ternary-Bonsai-27B',
    defaultFallbackModels: ['openai/gpt-oss-120b', 'Qwen/Qwen3-Coder-480B-A35B-Instruct-FP8'],
    suggestedModels: [
      'Prism-ML/Ternary-Bonsai-27B',
      'openai/gpt-oss-120b',
      'Qwen/Qwen3-Coder-480B-A35B-Instruct-FP8',
      'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    ],
    speedHint: '140–320 ток/с',
    speedScore: 310,
    freeLimits: 'Быстрый облачный GPU-кластер (включая $0 модель Ternary-Bonsai-27B при активном ключе)',
    signupUrl: 'https://api.together.xyz/settings/api-keys',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },

  // ===================== 4. THIRD-PARTY AI APIs & GATEWAYS =====================
  {
    id: 'openai_official',
    name: 'OpenAI Official API',
    badge: 'GPT-5 / o4-mini · Свой ключ',
    category: 'third_party',
    apiProtocol: 'openai',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['OPENAI_API_KEY'],
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-5.2-mini',
    defaultFallbackModels: ['gpt-4.1-mini', 'o4-mini'],
    suggestedModels: ['gpt-5.4', 'gpt-5.2-mini', 'gpt-4.1', 'gpt-4.1-mini', 'o4-mini'],
    speedHint: '80–180 ток/с',
    speedScore: 340,
    freeLimits: 'Официальный OpenAI API по вашему ключу (sk-...)',
    signupUrl: 'https://platform.openai.com/api-keys',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'anthropic_claude',
    name: 'Anthropic Claude API (Нативный)',
    badge: 'Claude Sonnet / Opus / Haiku · /v1/messages',
    category: 'third_party',
    apiProtocol: 'anthropic',
    authType: 'x-api-key',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['ANTHROPIC_API_KEY'],
    baseUrl: 'https://api.anthropic.com',
    defaultModel: 'claude-sonnet-4-5',
    defaultFallbackModels: ['claude-haiku-4-5'],
    suggestedModels: ['claude-sonnet-4-5', 'claude-opus-4-5', 'claude-haiku-4-5', 'claude-3-7-sonnet-latest'],
    speedHint: '60–140 ток/с',
    speedScore: 335,
    freeLimits: 'Нативный Anthropic Messages API (x-api-key + tool_use + thinking)',
    signupUrl: 'https://console.anthropic.com/settings/keys',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'deepseek_official',
    name: 'DeepSeek Official API',
    badge: 'DeepSeek V3 / R1 · Ультрадёшево',
    category: 'third_party',
    apiProtocol: 'openai',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['DEEPSEEK_API_KEY'],
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    defaultFallbackModels: ['deepseek-reasoner'],
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    speedHint: '60–120 ток/с',
    speedScore: 315,
    freeLimits: 'Официальный API DeepSeek по вашему ключу',
    signupUrl: 'https://platform.deepseek.com/api_keys',
    supportsTools: true,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'xai_grok',
    name: 'xAI Grok API',
    badge: 'Grok 4 / Grok 3 Mini · OpenAI-совм.',
    category: 'third_party',
    apiProtocol: 'openai',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['XAI_API_KEY'],
    baseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-3-mini',
    defaultFallbackModels: ['grok-4'],
    suggestedModels: ['grok-4', 'grok-3', 'grok-3-mini'],
    speedHint: '90–200 ток/с',
    speedScore: 325,
    freeLimits: 'Официальный API xAI Grok (xai-...)',
    signupUrl: 'https://console.x.ai/',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'mistral_official',
    name: 'Mistral AI Official',
    badge: 'Mistral Large / Codestral · EU API',
    category: 'third_party',
    apiProtocol: 'openai',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['MISTRAL_API_KEY'],
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'codestral-latest',
    defaultFallbackModels: ['mistral-large-latest', 'mistral-small-latest'],
    suggestedModels: ['codestral-latest', 'mistral-large-latest', 'mistral-small-latest'],
    speedHint: '90–180 ток/с',
    speedScore: 315,
    freeLimits: 'Официальный Mistral API (включая Codestral для кода)',
    signupUrl: 'https://console.mistral.ai/api-keys/',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: false,
    extraHeaders: {},
  },
  {
    id: 'perplexity_api',
    name: 'Perplexity Sonar API',
    badge: 'Веб-поиск в реальном времени',
    category: 'third_party',
    apiProtocol: 'openai',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['PERPLEXITY_API_KEY'],
    baseUrl: 'https://api.perplexity.ai',
    defaultModel: 'sonar',
    defaultFallbackModels: ['sonar-pro'],
    suggestedModels: ['sonar', 'sonar-pro', 'sonar-reasoning-pro'],
    speedHint: '70–140 ток/с',
    speedScore: 300,
    freeLimits: 'API Perplexity с живым поиском в интернете (pplx-...)',
    signupUrl: 'https://www.perplexity.ai/settings/api',
    supportsTools: false,
    supportsVision: false,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'gemini_native_api',
    name: 'Google Gemini Native REST API',
    badge: 'Нативный /v1beta · x-goog-api-key',
    category: 'third_party',
    apiProtocol: 'gemini_native',
    authType: 'custom_header',
    authHeaderName: 'x-goog-api-key',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    baseUrl: 'https://generativelanguage.googleapis.com',
    defaultModel: 'gemini-3.6-flash',
    defaultFallbackModels: ['gemini-3.5-flash-lite', 'gemini-2.5-flash'],
    suggestedModels: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'],
    speedHint: '150–300 ток/с',
    speedScore: 350,
    freeLimits: 'Прямой нативный Google Gemini REST API (streamGenerateContent + functionCall)',
    signupUrl: 'https://aistudio.google.com/apikey',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'azure_openai',
    name: 'Azure OpenAI Service',
    badge: 'api-key + api-version · Enterprise',
    category: 'third_party',
    apiProtocol: 'azure_openai',
    authType: 'api-key',
    apiVersion: '2024-10-21',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['AZURE_OPENAI_API_KEY'],
    baseUrl: 'https://YOUR-RESOURCE.openai.azure.com/openai/deployments/YOUR-DEPLOYMENT',
    defaultModel: 'gpt-4o',
    defaultFallbackModels: [],
    suggestedModels: ['gpt-4o', 'gpt-4o-mini', 'o3-mini'],
    speedHint: '80–160 ток/с',
    speedScore: 310,
    freeLimits: 'Корпоративный Azure OpenAI (заголовок api-key + ?api-version=2024-10-21)',
    signupUrl: 'https://portal.azure.com/',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'proxyapi_ru',
    name: 'ProxyAPI.ru (Без VPN из РФ)',
    badge: 'OpenAI / Claude / Gemini · Рубли · Без VPN',
    category: 'third_party',
    apiProtocol: 'openai',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['PROXYAPI_KEY'],
    baseUrl: 'https://api.proxyapi.ru/openai/v1',
    defaultModel: 'gpt-4.1-mini',
    defaultFallbackModels: ['gpt-4o-mini'],
    suggestedModels: ['gpt-5.2-mini', 'gpt-4.1', 'gpt-4.1-mini', 'o4-mini'],
    speedHint: '80–180 ток/с',
    speedScore: 330,
    freeLimits: 'Работает напрямую из РФ без VPN, оплата в рублях',
    signupUrl: 'https://console.proxyapi.ru/',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'vsegpt_ru',
    name: 'VseGPT.ru (Единый API из РФ)',
    badge: 'GPT / Claude / DeepSeek / Gemini · Без VPN',
    category: 'third_party',
    apiProtocol: 'openai',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['VSEGPT_API_KEY'],
    baseUrl: 'https://api.vsegpt.ru/v1',
    defaultModel: 'openai/gpt-4.1-mini',
    defaultFallbackModels: ['deepseek/deepseek-chat'],
    suggestedModels: ['openai/gpt-4.1-mini', 'anthropic/claude-sonnet-4-5', 'deepseek/deepseek-chat', 'google/gemini-2.5-flash'],
    speedHint: '70–160 ток/с',
    speedScore: 320,
    freeLimits: 'Единый OpenAI-совместимый шлюз к десяткам моделей из РФ без VPN',
    signupUrl: 'https://vsegpt.ru/Docs/API',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'bothub_ru',
    name: 'BotHub API (Без VPN из РФ)',
    badge: 'GPT / Claude / Gemini · OpenAI-совм.',
    category: 'third_party',
    apiProtocol: 'openai',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['BOTHUB_API_KEY'],
    baseUrl: 'https://bothub.chat/api/v2/openai/v1',
    defaultModel: 'gpt-4.1-mini',
    defaultFallbackModels: ['claude-haiku-4-5'],
    suggestedModels: ['gpt-4.1-mini', 'gpt-4o', 'claude-sonnet-4-5', 'deepseek-chat'],
    speedHint: '70–150 ток/с',
    speedScore: 310,
    freeLimits: 'Агрегатор OpenAI/Claude/Gemini из РФ без VPN',
    signupUrl: 'https://bothub.chat/',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'aitunnel_ru',
    name: 'AITunnel.ru (Без VPN из РФ)',
    badge: 'OpenAI / Claude / DeepSeek · Без VPN',
    category: 'third_party',
    apiProtocol: 'openai',
    requiresKey: true,
    defaultApiKey: '',
    envKeys: ['AITUNNEL_API_KEY'],
    baseUrl: 'https://api.aitunnel.ru/v1',
    defaultModel: 'gpt-4.1-mini',
    defaultFallbackModels: ['deepseek-chat'],
    suggestedModels: ['gpt-4.1-mini', 'claude-sonnet-4-5', 'deepseek-chat', 'gemini-2.5-flash'],
    speedHint: '70–150 ток/с',
    speedScore: 310,
    freeLimits: 'OpenAI-совместимый шлюз для РФ без VPN',
    signupUrl: 'https://aitunnel.ru/',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'remote_ollama',
    name: 'Удалённый Ollama (VPS / LAN / Colab)',
    badge: 'Нативный /api/chat · Свой GPU-сервер',
    category: 'custom',
    apiProtocol: 'ollama_remote',
    authType: 'bearer',
    requiresKey: false,
    defaultApiKey: '',
    envKeys: [],
    baseUrl: 'http://192.168.1.50:11434',
    defaultModel: 'qwen2.5-coder:7b',
    defaultFallbackModels: [],
    suggestedModels: ['qwen2.5-coder:7b', 'qwen2.5-coder:14b', 'mistral-nemo:12b'],
    speedHint: 'Зависит от GPU сервера',
    speedScore: 320,
    freeLimits: 'Подключение к удалённому Ollama (Kaggle/Colab туннель, VPS или 2-й ПК в LAN)',
    signupUrl: '',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'lm_studio',
    name: 'LM Studio (Локально / LAN)',
    badge: 'localhost:1234 · GGUF / MLX',
    category: 'custom',
    apiProtocol: 'openai',
    authType: 'none',
    requiresKey: false,
    defaultApiKey: '',
    envKeys: [],
    baseUrl: 'http://127.0.0.1:1234/v1',
    defaultModel: 'local-model',
    defaultFallbackModels: [],
    suggestedModels: [],
    speedHint: 'Зависит от ПК',
    speedScore: 280,
    freeLimits: 'Локальный или сетевой сервер LM Studio OpenAI API',
    signupUrl: 'https://lmstudio.ai/',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },
  {
    id: 'vllm_llamacpp',
    name: 'vLLM / llama.cpp Server (llama-server)',
    badge: 'localhost:8080 · RPC / MTP / Speculative',
    category: 'custom',
    apiProtocol: 'openai',
    authType: 'none',
    requiresKey: false,
    defaultApiKey: '',
    envKeys: [],
    baseUrl: 'http://127.0.0.1:8080/v1',
    defaultModel: 'default',
    defaultFallbackModels: [],
    suggestedModels: [],
    speedHint: 'Зависит от сервера',
    speedScore: 290,
    freeLimits: 'Сервер llama-server (включая --rpc и --spec-type draft-mtp) или vLLM',
    signupUrl: '',
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    extraHeaders: {},
  },

  // ===================== 5. CUSTOM / SELF-HOSTED =====================
  {
    id: 'custom_openai',
    name: 'Свой OpenAI-совместимый сервер',
    badge: 'Любой URL · Свои заголовки и авторизация',
    category: 'custom',
    apiProtocol: 'openai',
    requiresKey: false,
    defaultApiKey: '',
    envKeys: [],
    baseUrl: 'http://127.0.0.1:8000/v1',
    defaultModel: 'default',
    defaultFallbackModels: [],
    suggestedModels: [],
    speedHint: 'Зависит от сервера',
    speedScore: 260,
    freeLimits: 'Любой сторонний OpenAI / Anthropic / Gemini / Ollama / Azure API URL',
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

export function parseModelList(rawModels) {
  if (Array.isArray(rawModels)) {
    return Array.from(new Set(rawModels.map((s) => String(s || '').trim()).filter(Boolean)));
  }
  if (typeof rawModels === 'string') {
    return Array.from(
      new Set(
        rawModels
          .split(/[\r\n,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      )
    );
  }
  return [];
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
  if (/\/chat\/completions$/i.test(clean)) {
    return suffix === '/chat/completions' ? clean : clean.replace(/\/chat\/completions$/i, suffix);
  }
  if (/text\.pollinations\.ai\/openai$/i.test(clean) && suffix === '/chat/completions') {
    return `${clean}/chat/completions`;
  }
  return `${clean}${suffix}`;
}

/**
 * Apply flexible authentication (Bearer, x-api-key, api-key, custom header, query param, or none)
 * to a URL object + headers map for any third-party AI API protocol.
 */
export function applyNodeAuth(
  urlObj,
  headers,
  { apiKey = '', authType = 'auto', authHeaderName = '', authQueryParam = '', apiProtocol = 'openai' } = {}
) {
  const key = String(apiKey || '').trim();
  if (!key || authType === 'none') return;

  let eff = authType || 'auto';
  if (eff === 'auto') {
    if (apiProtocol === API_PROTOCOLS.ANTHROPIC) eff = 'x-api-key';
    else if (apiProtocol === API_PROTOCOLS.GEMINI_NATIVE) eff = 'custom_header';
    else if (apiProtocol === API_PROTOCOLS.AZURE_OPENAI) eff = 'api-key';
    else eff = 'bearer';
  }

  if (eff === 'bearer') {
    headers.Authorization = `Bearer ${key}`;
  } else if (eff === 'x-api-key') {
    headers['x-api-key'] = key;
  } else if (eff === 'api-key') {
    headers['api-key'] = key;
  } else if (eff === 'custom_header') {
    const hName = String(authHeaderName || (apiProtocol === API_PROTOCOLS.GEMINI_NATIVE ? 'x-goog-api-key' : 'X-API-Key')).trim();
    if (hName) headers[hName] = key;
  } else if (eff === 'query') {
    const qName = String(authQueryParam || 'key').trim();
    if (qName && urlObj && !urlObj.searchParams.has(qName)) {
      urlObj.searchParams.set(qName, key);
    }
  }
}

/**
 * Auto-detect a known third-party AI API provider from an API key prefix.
 */
export function detectApiKeyProvider(rawKey) {
  const k = String(rawKey || '').trim();
  if (!k || /\s/.test(k)) return null;
  if (/^sk-ant-/i.test(k)) return { presetId: 'anthropic_claude', apiProtocol: 'anthropic', authType: 'x-api-key' };
  if (/^sk-or-v1-/i.test(k)) return { presetId: 'openrouter', apiProtocol: 'openai', authType: 'bearer' };
  if (/^gsk_/i.test(k)) return { presetId: 'groq', apiProtocol: 'openai', authType: 'bearer' };
  if (/^AIza[0-9A-Za-z_-]{20,}$/.test(k)) return { presetId: 'gemini_native_api', apiProtocol: 'gemini_native', authType: 'custom_header', authHeaderName: 'x-goog-api-key' };
  if (/^xai-/i.test(k)) return { presetId: 'xai_grok', apiProtocol: 'openai', authType: 'bearer' };
  if (/^nvapi-/i.test(k)) return { presetId: 'nvidia_nim', apiProtocol: 'openai', authType: 'bearer' };
  if (/^pplx-/i.test(k)) return { presetId: 'perplexity_api', apiProtocol: 'openai', authType: 'bearer' };
  if (/^sk-proj-/i.test(k)) return { presetId: 'openai_official', apiProtocol: 'openai', authType: 'bearer' };
  if (/^sk-[a-zA-Z0-9]{20,}$/.test(k)) return { presetId: 'openai_official', apiProtocol: 'openai', authType: 'bearer' };
  return null;
}

/**
 * Smart parser: accepts a pasted `curl ...` command, an API key, or a raw URL,
 * and returns a ready-to-save third-party AI API node draft!
 */
export function parseAiApiSnippet(rawInput) {
  const txt = String(rawInput || '').trim();
  if (!txt) throw new Error('Вставьте команду cURL, URL сервера или API-ключ.');

  // 1. Pasted cURL command
  if (/^curl\b/i.test(txt) || /\s-H\s/i.test(txt)) {
    const parsed = parseCurlCommand(txt);
    if (!parsed) throw new Error('Не удалось разобрать команду cURL. Проверьте URL.');
    const fullUrl = parsed.url;
    let apiProtocol = API_PROTOCOLS.OPENAI;
    let baseUrl = fullUrl;
    let model = '';
    let apiVersion = '';

    let parsedBody = null;
    if (parsed.body) {
      try { parsedBody = JSON.parse(parsed.body); } catch {}
    }
    if (parsedBody?.model) model = String(parsedBody.model);

    if (/\/v1\/messages\b/i.test(fullUrl) || /anthropic\.com/i.test(fullUrl)) {
      apiProtocol = API_PROTOCOLS.ANTHROPIC;
      baseUrl = fullUrl.replace(/\/v1\/messages.*$/i, '');
      model = model || 'claude-sonnet-4-5';
    } else if (/generativelanguage\.googleapis\.com/i.test(fullUrl) && !/\/openai/i.test(fullUrl)) {
      apiProtocol = API_PROTOCOLS.GEMINI_NATIVE;
      const mm = fullUrl.match(/\/models\/([^:/?]+)/i);
      if (mm) model = mm[1];
      baseUrl = 'https://generativelanguage.googleapis.com';
      model = model || 'gemini-3.6-flash';
    } else if (/\.openai\.azure\.com/i.test(fullUrl)) {
      apiProtocol = API_PROTOCOLS.AZURE_OPENAI;
      const u = new URL(fullUrl);
      apiVersion = u.searchParams.get('api-version') || '2024-10-21';
      baseUrl = `${u.origin}${u.pathname.replace(/\/chat\/completions$/i, '')}`;
    } else if (/\/api\/chat\b/i.test(fullUrl) || /:11434\b/.test(fullUrl)) {
      apiProtocol = API_PROTOCOLS.OLLAMA_REMOTE;
      baseUrl = fullUrl.replace(/\/api\/(chat|generate|tags).*$/i, '');
    } else {
      baseUrl = fullUrl.replace(/\/chat\/completions.*$/i, '').replace(/\/models.*$/i, '');
    }

    let authType = 'auto';
    if (parsed.authType === 'bearer') authType = 'bearer';
    else if (parsed.authType === 'header') {
      const hl = (parsed.authHeaderName || '').toLowerCase();
      authType = hl === 'x-api-key' ? 'x-api-key' : hl === 'api-key' ? 'api-key' : 'custom_header';
    } else if (parsed.authType === 'query') authType = 'query';
    else if (parsed.authType === 'none') authType = 'none';

    const cleanHeaders = { ...(parsed.headers || {}) };
    delete cleanHeaders['Content-Type'];
    delete cleanHeaders['content-type'];
    delete cleanHeaders['Accept'];

    return {
      detectedFrom: 'curl',
      presetId: apiProtocol === 'anthropic' ? 'anthropic_claude' : apiProtocol === 'gemini_native' ? 'gemini_native_api' : apiProtocol === 'ollama_remote' ? 'remote_ollama' : apiProtocol === 'azure_openai' ? 'azure_openai' : 'custom_openai',
      name: parsed.name || 'Сторонний API',
      apiProtocol,
      baseUrl,
      authType,
      authHeaderName: parsed.authHeaderName || '',
      authQueryParam: parsed.authQueryParam || '',
      apiVersion,
      apiKey: parsed.apiKey || '',
      model: model || 'default',
      extraHeaders: cleanHeaders,
    };
  }

  // 2. Pasted raw URL
  if (/^https?:\/\//i.test(txt) && !/\s/.test(txt)) {
    const u = new URL(txt);
    let apiProtocol = API_PROTOCOLS.OPENAI;
    let baseUrl = txt.replace(/\/+$/, '');
    let presetId = 'custom_openai';
    let model = 'default';
    let apiVersion = '';
    if (/anthropic\.com/i.test(u.hostname) || /\/v1\/messages/i.test(u.pathname)) {
      apiProtocol = API_PROTOCOLS.ANTHROPIC;
      presetId = 'anthropic_claude';
      baseUrl = `${u.origin}`;
      model = 'claude-sonnet-4-5';
    } else if (/generativelanguage\.googleapis\.com/i.test(u.hostname) && !/\/openai/i.test(u.pathname)) {
      apiProtocol = API_PROTOCOLS.GEMINI_NATIVE;
      presetId = 'gemini_native_api';
      baseUrl = `${u.origin}`;
      model = 'gemini-3.6-flash';
    } else if (/\.openai\.azure\.com/i.test(u.hostname)) {
      apiProtocol = API_PROTOCOLS.AZURE_OPENAI;
      presetId = 'azure_openai';
      apiVersion = u.searchParams.get('api-version') || '2024-10-21';
      baseUrl = `${u.origin}${u.pathname.replace(/\/chat\/completions$/i, '')}`;
      model = 'gpt-4o';
    } else if (u.port === '11434' || /\/api\/chat/i.test(u.pathname)) {
      apiProtocol = API_PROTOCOLS.OLLAMA_REMOTE;
      presetId = 'remote_ollama';
      baseUrl = `${u.origin}`;
      model = 'qwen2.5-coder:7b';
    } else {
      baseUrl = baseUrl.replace(/\/chat\/completions$/i, '');
    }
    return {
      detectedFrom: 'url',
      presetId,
      name: u.hostname.replace(/^api\./i, ''),
      apiProtocol,
      baseUrl,
      authType: 'auto',
      authHeaderName: '',
      authQueryParam: '',
      apiVersion,
      apiKey: '',
      model,
      extraHeaders: {},
    };
  }

  // 3. Pasted API key
  const byKey = detectApiKeyProvider(txt);
  if (byKey) {
    const preset = getProviderPreset(byKey.presetId);
    return {
      detectedFrom: 'api_key',
      presetId: preset?.id || byKey.presetId,
      name: preset?.name || 'Сторонний API',
      apiProtocol: byKey.apiProtocol || preset?.apiProtocol || 'openai',
      baseUrl: preset?.baseUrl || '',
      authType: byKey.authType || preset?.authType || 'auto',
      authHeaderName: byKey.authHeaderName || preset?.authHeaderName || '',
      authQueryParam: '',
      apiVersion: preset?.apiVersion || '',
      apiKey: txt,
      model: preset?.defaultModel || 'default',
      extraHeaders: { ...(preset?.extraHeaders || {}) },
    };
  }

  throw new Error('Формат не распознан. Вставьте команду cURL, URL (https://...) или API-ключ (sk-..., sk-ant-..., gsk_..., AIza...).');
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
      nodeWide: true,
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
      tryFallbackModel: true,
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
      nodeWide: true,
      cooldownMs: 600000,
      status: 'auth_error',
      label: `Ошибка ключа/доступа (HTTP ${code || 401})`,
    };
  }

  if (code === 404 || /model.*not.*found|does not exist|decommissioned|not_found/i.test(lower)) {
    return {
      kind: 'model_not_found',
      retryable: true,
      tryFallbackModel: true,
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
      nodeWide: true,
      cooldownMs: table[attemptIdx],
      status: 'cooldown',
      label: `Сбой сервера (HTTP ${code})`,
    };
  }

  const table = [10000, 30000, 90000, 180000];
  return {
    kind: 'network',
    retryable: true,
    nodeWide: true,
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
const sharedHttpAgent = new http.Agent({ keepAlive: true, keepAliveMsecs: 60000, maxSockets: 24 });
const sharedHttpsAgent = new https.Agent({ keepAlive: true, keepAliveMsecs: 60000, maxSockets: 24 });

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
  apiProtocol = 'openai',
  authType = 'auto',
  authHeaderName = '',
  authQueryParam = '',
  apiVersion = '',
  model,
  messages,
  tools = undefined,
  options = {},
  extraHeaders = {},
  extraBody = null,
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
      if (apiProtocol === API_PROTOCOLS.AZURE_OPENAI) {
        const ver = String(apiVersion || '2024-10-21').trim();
        if (ver && !endpointUrl.searchParams.has('api-version')) {
          endpointUrl.searchParams.set('api-version', ver);
        }
      }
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

    if (extraBody && typeof extraBody === 'object' && !Array.isArray(extraBody)) {
      Object.assign(body, extraBody);
    }

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream, application/json',
      'User-Agent': 'OllamaCode/1.9',
      ...(extraHeaders || {}),
    };
    applyNodeAuth(endpointUrl, headers, {
      apiKey,
      authType,
      authHeaderName,
      authQueryParam,
      apiProtocol,
    });

    const payload = Buffer.from(JSON.stringify(body), 'utf8');
    headers['Content-Length'] = payload.length;
    const isHttps = endpointUrl.protocol === 'https:';
    const transport = isHttps ? https : http;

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
    const toolCallMap = new Map();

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
 * Native Anthropic Claude Messages API streaming client (POST /v1/messages).
 * Supports x-api-key, anthropic-version, text/thinking SSE deltas, vision images & native tool_use!
 */
export function anthropicChatStream({
  baseUrl,
  apiKey = '',
  authType = 'auto',
  authHeaderName = '',
  authQueryParam = '',
  model,
  messages,
  tools = undefined,
  options = {},
  extraHeaders = {},
  extraBody = null,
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
      let clean = String(baseUrl || 'https://api.anthropic.com').trim().replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(clean)) clean = `https://${clean}`;
      if (!/\/v1\/messages$/i.test(clean)) {
        clean = clean.endsWith('/v1') ? `${clean}/messages` : `${clean}/v1/messages`;
      }
      endpointUrl = new URL(clean);
    } catch (err) {
      reject(err);
      return;
    }

    const systemParts = [];
    const mappedMsgs = [];
    for (const m of messages || []) {
      if (!m) continue;
      if (m.role === 'system') {
        if (m.content) systemParts.push(String(m.content));
        continue;
      }
      if (m.role === 'tool') {
        mappedMsgs.push({
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: m.tool_call_id || 'tool_1',
              content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content || ''),
            },
          ],
        });
        continue;
      }
      const role = m.role === 'assistant' ? 'assistant' : 'user';
      const blocks = [];
      if (allowVision && Array.isArray(m.images) && m.images.length > 0 && role === 'user') {
        for (const img of m.images) {
          const b64 = String(img || '').replace(/^data:image\/[^;]+;base64,/i, '').trim();
          if (b64) {
            blocks.push({
              type: 'image',
              source: { type: 'base64', media_type: 'image/png', data: b64 },
            });
          }
        }
      }
      if (m.content) {
        blocks.push({ type: 'text', text: String(m.content) });
      }
      if (role === 'assistant' && Array.isArray(m.tool_calls)) {
        for (const tc of m.tool_calls) {
          const fn = tc?.function || tc;
          let inputObj = fn?.arguments || {};
          if (typeof inputObj === 'string') {
            try { inputObj = JSON.parse(inputObj); } catch { inputObj = { raw: inputObj }; }
          }
          blocks.push({
            type: 'tool_use',
            id: tc.id || `toolu_${crypto.randomBytes(4).toString('hex')}`,
            name: fn?.name || 'tool',
            input: inputObj && typeof inputObj === 'object' ? inputObj : {},
          });
        }
      }
      if (blocks.length > 0) {
        mappedMsgs.push({ role, content: blocks.length === 1 && blocks[0].type === 'text' ? blocks[0].text : blocks });
      }
    }

    const body = {
      model: String(model || 'claude-sonnet-4-5'),
      max_tokens: Number.isFinite(options?.num_predict) && options.num_predict > 0 ? Math.round(options.num_predict) : 4096,
      messages: mappedMsgs.length > 0 ? mappedMsgs : [{ role: 'user', content: 'Hello' }],
      stream: true,
    };
    if (systemParts.length > 0) body.system = systemParts.join('\n\n');
    if (Number.isFinite(options?.temperature)) body.temperature = Math.min(1, Math.max(0, options.temperature));
    if (Number.isFinite(options?.top_p)) body.top_p = options.top_p;

    const mappedTools = convertOllamaToolsToOpenAi(tools);
    if (mappedTools && mappedTools.length > 0) {
      body.tools = mappedTools.map((t) => ({
        name: t.function.name,
        description: t.function.description || '',
        input_schema: t.function.parameters || { type: 'object', properties: {} },
      }));
    }
    if (extraBody && typeof extraBody === 'object' && !Array.isArray(extraBody)) {
      Object.assign(body, extraBody);
    }

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream, application/json',
      'anthropic-version': '2023-06-01',
      'User-Agent': 'OllamaCode/1.9',
      ...(extraHeaders || {}),
    };
    applyNodeAuth(endpointUrl, headers, {
      apiKey,
      authType,
      authHeaderName,
      authQueryParam,
      apiProtocol: API_PROTOCOLS.ANTHROPIC,
    });

    const payload = Buffer.from(JSON.stringify(body), 'utf8');
    headers['Content-Length'] = payload.length;
    const isHttps = endpointUrl.protocol === 'https:';
    const transport = isHttps ? https : http;

    const tStart = performance.now();
    let tFirstToken = null;
    let ttftMs = null;
    let streamedTokens = 0;
    let content = '';
    let thinking = '';
    let usageIn = 0;
    let usageOut = 0;
    const toolBlocks = new Map();
    let settled = false;
    let ttftTimer = null;
    let idleTimer = null;

    const clearTimers = () => {
      if (ttftTimer) { clearTimeout(ttftTimer); ttftTimer = null; }
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    };
    const finish = (err, resObj) => {
      if (settled) return;
      settled = true;
      clearTimers();
      if (signal) signal.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve(resObj);
    };
    const markFirst = () => {
      if (tFirstToken === null) {
        tFirstToken = performance.now();
        ttftMs = Math.max(1, Math.round(tFirstToken - tStart));
        if (ttftTimer) { clearTimeout(ttftTimer); ttftTimer = null; }
      }
    };

    const req = transport.request(
      {
        protocol: endpointUrl.protocol,
        hostname: endpointUrl.hostname,
        port: endpointUrl.port || (isHttps ? 443 : 80),
        path: `${endpointUrl.pathname}${endpointUrl.search}`,
        method: 'POST',
        headers,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status < 200 || status >= 300) {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            const rawErr = Buffer.concat(chunks).toString('utf8');
            let msg = `HTTP ${status}`;
            try {
              const j = JSON.parse(rawErr);
              msg = j?.error?.message || j?.message || msg;
            } catch {
              if (rawErr) msg = rawErr.slice(0, 260);
            }
            const err = new Error(msg);
            err.statusCode = status;
            err.retryAfter = res.headers['retry-after'] || null;
            finish(err);
          });
          return;
        }

        const decoder = new StringDecoder('utf8');
        let lineBuf = '';
        const processLine = (line) => {
          const t = line.trim();
          if (!t.startsWith('data:')) return;
          const ds = t.slice(5).trim();
          if (!ds || ds === '[DONE]') return;
          let ev;
          try { ev = JSON.parse(ds); } catch { return; }

          if (ev.type === 'message_start' && ev.message?.usage) {
            usageIn = ev.message.usage.input_tokens || 0;
          } else if (ev.type === 'message_delta' && ev.usage) {
            usageOut = ev.usage.output_tokens || usageOut;
          } else if (ev.type === 'content_block_start' && ev.content_block?.type === 'tool_use') {
            markFirst();
            toolBlocks.set(ev.index ?? 0, {
              id: ev.content_block.id || `toolu_${ev.index ?? 0}`,
              name: ev.content_block.name || '',
              jsonStr: '',
            });
          } else if (ev.type === 'content_block_delta' && ev.delta) {
            if (ev.delta.type === 'text_delta' && ev.delta.text) {
              markFirst();
              streamedTokens++;
              content += ev.delta.text;
              if (onToken) onToken(ev.delta.text);
              if (onProgress) {
                const elapsedMs = Math.max(1, Math.round(performance.now() - tStart));
                onProgress({ tokens: streamedTokens, tokPerSec: Number((streamedTokens / (elapsedMs / 1000)).toFixed(1)), ttftMs, elapsedMs, phase: 'generating' });
              }
            } else if (ev.delta.type === 'thinking_delta' && ev.delta.thinking) {
              markFirst();
              streamedTokens++;
              thinking += ev.delta.thinking;
              if (onThinking) onThinking(ev.delta.thinking);
            } else if (ev.delta.type === 'input_json_delta' && ev.delta.partial_json) {
              const tb = toolBlocks.get(ev.index ?? 0);
              if (tb) tb.jsonStr += ev.delta.partial_json;
            }
          } else if (ev.type === 'error' && ev.error) {
            const err = new Error(ev.error.message || 'Anthropic stream error');
            err.statusCode = 500;
            finish(err);
          }
        };

        res.on('data', (chunk) => {
          if (idleTimer) clearTimeout(idleTimer);
          idleTimer = setTimeout(() => {
            const e = new Error(`Таймаут Anthropic API (${idleTimeoutMs}мс)`);
            e.code = 'IDLE_TIMEOUT';
            req.destroy(e);
            finish(e);
          }, idleTimeoutMs);
          lineBuf += decoder.write(chunk);
          let nl;
          while ((nl = lineBuf.indexOf('\n')) !== -1) {
            processLine(lineBuf.slice(0, nl));
            lineBuf = lineBuf.slice(nl + 1);
          }
        });

        res.on('end', () => {
          lineBuf += decoder.end();
          if (lineBuf.trim()) processLine(lineBuf);
          const toolCalls = Array.from(toolBlocks.values()).map((tb) => {
            let args = {};
            try { args = JSON.parse(tb.jsonStr || '{}'); } catch { args = {}; }
            return { id: tb.id, function: { name: tb.name, arguments: args } };
          });
          if (!content && !thinking && toolCalls.length === 0) {
            const emptyErr = new Error('Anthropic API вернул пустой ответ.');
            emptyErr.statusCode = 502;
            finish(emptyErr);
            return;
          }
          const totalMs = Math.max(1, Math.round(performance.now() - tStart));
          const evalMs = tFirstToken !== null ? Math.max(1, Math.round(performance.now() - tFirstToken)) : totalMs;
          const evalCount = usageOut || streamedTokens || Math.max(1, Math.ceil((content.length + thinking.length) / 4));
          const tokPerSec = evalCount > 0 ? Number((evalCount / Math.max(0.05, evalMs / 1000)).toFixed(1)) : 0;
          finish(null, {
            content,
            thinking,
            toolCalls,
            doneReason: 'stop',
            metrics: {
              evalCount,
              promptEvalCount: usageIn,
              tokPerSec,
              ttftMs: ttftMs ?? totalMs,
              totalMs,
              provider: 'anthropic',
            },
          });
        });
      }
    );

    ttftTimer = setTimeout(() => {
      if (tFirstToken === null) {
        const e = new Error(`Anthropic API не начал ответ за ${Math.round(firstTokenTimeoutMs / 1000)}с`);
        e.code = 'TTFT_TIMEOUT';
        req.destroy(e);
        finish(e);
      }
    }, firstTokenTimeoutMs);

    const onAbort = () => {
      const abortErr = new Error('Генерация прервана пользователем');
      abortErr.name = 'AbortError';
      abortErr.userAborted = true;
      req.destroy(abortErr);
      finish(abortErr);
    };
    if (signal) {
      if (signal.aborted) { onAbort(); return; }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    req.on('error', (err) => finish(err));
    req.write(payload);
    req.end();
  });
}

/**
 * Native Google Gemini REST API streaming client
 * (POST /v1beta/models/{model}:streamGenerateContent?alt=sse).
 */
export function geminiNativeChatStream({
  baseUrl,
  apiKey = '',
  authType = 'auto',
  authHeaderName = '',
  authQueryParam = '',
  model,
  messages,
  tools = undefined,
  options = {},
  extraHeaders = {},
  extraBody = null,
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
      let clean = String(baseUrl || 'https://generativelanguage.googleapis.com').trim().replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(clean)) clean = `https://${clean}`;
      const cleanModel = String(model || 'gemini-3.6-flash').replace(/^models\//i, '');
      if (!/:streamGenerateContent/i.test(clean)) {
        clean = clean.includes('/v1beta')
          ? `${clean}/models/${encodeURIComponent(cleanModel)}:streamGenerateContent?alt=sse`
          : `${clean}/v1beta/models/${encodeURIComponent(cleanModel)}:streamGenerateContent?alt=sse`;
      }
      endpointUrl = new URL(clean);
    } catch (err) {
      reject(err);
      return;
    }

    const sysParts = [];
    const contents = [];
    for (const m of messages || []) {
      if (!m) continue;
      if (m.role === 'system') {
        if (m.content) sysParts.push({ text: String(m.content) });
        continue;
      }
      if (m.role === 'tool') {
        contents.push({
          role: 'user',
          parts: [
            {
              functionResponse: {
                name: m.name || 'tool',
                response: { result: typeof m.content === 'string' ? m.content : JSON.stringify(m.content || '') },
              },
            },
          ],
        });
        continue;
      }
      const role = m.role === 'assistant' ? 'model' : 'user';
      const parts = [];
      if (allowVision && Array.isArray(m.images) && role === 'user') {
        for (const img of m.images) {
          const b64 = String(img || '').replace(/^data:image\/[^;]+;base64,/i, '').trim();
          if (b64) parts.push({ inline_data: { mime_type: 'image/png', data: b64 } });
        }
      }
      if (m.content) parts.push({ text: String(m.content) });
      if (parts.length > 0) contents.push({ role, parts });
    }

    const body = {
      contents: contents.length > 0 ? contents : [{ role: 'user', parts: [{ text: 'Hello' }] }],
      generationConfig: {},
    };
    if (sysParts.length > 0) body.systemInstruction = { parts: sysParts };
    if (Number.isFinite(options?.temperature)) body.generationConfig.temperature = options.temperature;
    if (Number.isFinite(options?.top_p)) body.generationConfig.topP = options.top_p;
    if (Number.isFinite(options?.num_predict) && options.num_predict > 0) {
      body.generationConfig.maxOutputTokens = Math.round(options.num_predict);
    }
    const mappedTools = convertOllamaToolsToOpenAi(tools);
    if (mappedTools && mappedTools.length > 0) {
      body.tools = [
        {
          functionDeclarations: mappedTools.map((t) => ({
            name: t.function.name,
            description: t.function.description || '',
            parameters: t.function.parameters || { type: 'object', properties: {} },
          })),
        },
      ];
    }
    if (extraBody && typeof extraBody === 'object' && !Array.isArray(extraBody)) {
      Object.assign(body, extraBody);
    }

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream, application/json',
      'User-Agent': 'OllamaCode/1.9',
      ...(extraHeaders || {}),
    };
    applyNodeAuth(endpointUrl, headers, {
      apiKey,
      authType,
      authHeaderName: authHeaderName || 'x-goog-api-key',
      authQueryParam: authQueryParam || 'key',
      apiProtocol: API_PROTOCOLS.GEMINI_NATIVE,
    });

    const payload = Buffer.from(JSON.stringify(body), 'utf8');
    headers['Content-Length'] = payload.length;
    const isHttps = endpointUrl.protocol === 'https:';
    const transport = isHttps ? https : http;

    const tStart = performance.now();
    let tFirstToken = null;
    let ttftMs = null;
    let streamedTokens = 0;
    let content = '';
    let thinking = '';
    const toolCalls = [];
    let usagePrompt = 0;
    let usageEval = 0;
    let settled = false;
    let ttftTimer = null;
    let idleTimer = null;

    const clearTimers = () => {
      if (ttftTimer) { clearTimeout(ttftTimer); ttftTimer = null; }
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    };
    const finish = (err, resObj) => {
      if (settled) return;
      settled = true;
      clearTimers();
      if (signal) signal.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve(resObj);
    };
    const markFirst = () => {
      if (tFirstToken === null) {
        tFirstToken = performance.now();
        ttftMs = Math.max(1, Math.round(tFirstToken - tStart));
        if (ttftTimer) { clearTimeout(ttftTimer); ttftTimer = null; }
      }
    };

    const req = transport.request(
      {
        protocol: endpointUrl.protocol,
        hostname: endpointUrl.hostname,
        port: endpointUrl.port || (isHttps ? 443 : 80),
        path: `${endpointUrl.pathname}${endpointUrl.search}`,
        method: 'POST',
        headers,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status < 200 || status >= 300) {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            const rawErr = Buffer.concat(chunks).toString('utf8');
            let msg = `HTTP ${status}`;
            try { msg = JSON.parse(rawErr)?.error?.message || msg; } catch { if (rawErr) msg = rawErr.slice(0, 260); }
            const err = new Error(msg);
            err.statusCode = status;
            finish(err);
          });
          return;
        }
        const decoder = new StringDecoder('utf8');
        let lineBuf = '';
        const processLine = (line) => {
          const t = line.trim();
          if (!t.startsWith('data:')) return;
          const ds = t.slice(5).trim();
          if (!ds || ds === '[DONE]') return;
          let obj;
          try { obj = JSON.parse(ds); } catch { return; }
          if (obj.usageMetadata) {
            usagePrompt = obj.usageMetadata.promptTokenCount || usagePrompt;
            usageEval = obj.usageMetadata.candidatesTokenCount || usageEval;
          }
          const parts = obj.candidates?.[0]?.content?.parts || [];
          for (const p of parts) {
            if (p.thought && p.text) {
              markFirst();
              thinking += p.text;
              if (onThinking) onThinking(p.text);
            } else if (typeof p.text === 'string' && p.text.length > 0) {
              markFirst();
              streamedTokens++;
              content += p.text;
              if (onToken) onToken(p.text);
              if (onProgress) {
                const elapsedMs = Math.max(1, Math.round(performance.now() - tStart));
                onProgress({ tokens: streamedTokens, tokPerSec: Number((streamedTokens / (elapsedMs / 1000)).toFixed(1)), ttftMs, elapsedMs, phase: 'generating' });
              }
            } else if (p.functionCall?.name) {
              markFirst();
              toolCalls.push({
                id: `gem_${toolCalls.length + 1}`,
                function: { name: p.functionCall.name, arguments: p.functionCall.args || {} },
              });
            }
          }
        };
        res.on('data', (chunk) => {
          if (idleTimer) clearTimeout(idleTimer);
          idleTimer = setTimeout(() => {
            const e = new Error(`Таймаут Gemini API (${idleTimeoutMs}мс)`);
            e.code = 'IDLE_TIMEOUT';
            req.destroy(e);
            finish(e);
          }, idleTimeoutMs);
          lineBuf += decoder.write(chunk);
          let nl;
          while ((nl = lineBuf.indexOf('\n')) !== -1) {
            processLine(lineBuf.slice(0, nl));
            lineBuf = lineBuf.slice(nl + 1);
          }
        });
        res.on('end', () => {
          lineBuf += decoder.end();
          if (lineBuf.trim()) processLine(lineBuf);
          if (!content && !thinking && toolCalls.length === 0) {
            const emptyErr = new Error('Gemini Native API вернул пустой ответ.');
            emptyErr.statusCode = 502;
            finish(emptyErr);
            return;
          }
          const totalMs = Math.max(1, Math.round(performance.now() - tStart));
          const evalMs = tFirstToken !== null ? Math.max(1, Math.round(performance.now() - tFirstToken)) : totalMs;
          const evalCount = usageEval || streamedTokens || Math.max(1, Math.ceil((content.length + thinking.length) / 4));
          const tokPerSec = evalCount > 0 ? Number((evalCount / Math.max(0.05, evalMs / 1000)).toFixed(1)) : 0;
          finish(null, {
            content,
            thinking,
            toolCalls,
            doneReason: 'stop',
            metrics: { evalCount, promptEvalCount: usagePrompt, tokPerSec, ttftMs: ttftMs ?? totalMs, totalMs, provider: 'gemini_native' },
          });
        });
      }
    );

    ttftTimer = setTimeout(() => {
      if (tFirstToken === null) {
        const e = new Error(`Gemini Native API не ответил за ${Math.round(firstTokenTimeoutMs / 1000)}с`);
        e.code = 'TTFT_TIMEOUT';
        req.destroy(e);
        finish(e);
      }
    }, firstTokenTimeoutMs);

    const onAbort = () => {
      const abortErr = new Error('Генерация прервана пользователем');
      abortErr.name = 'AbortError';
      abortErr.userAborted = true;
      req.destroy(abortErr);
      finish(abortErr);
    };
    if (signal) {
      if (signal.aborted) { onAbort(); return; }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    req.on('error', (err) => finish(err));
    req.write(payload);
    req.end();
  });
}

/**
 * Remote Ollama REST API streaming client (POST /api/chat NDJSON with optional auth/headers).
 */
export function remoteOllamaChatStream({
  baseUrl,
  apiKey = '',
  authType = 'auto',
  authHeaderName = '',
  authQueryParam = '',
  model,
  messages,
  tools = undefined,
  options = {},
  extraHeaders = {},
  extraBody = null,
  firstTokenTimeoutMs = 20000,
  idleTimeoutMs = 30000,
  signal = null,
  onToken = null,
  onThinking = null,
  onProgress = null,
}) {
  return new Promise((resolve, reject) => {
    let endpointUrl;
    try {
      let clean = String(baseUrl || '').trim().replace(/\/+$/, '');
      if (!/^https?:\/\//i.test(clean)) clean = `http://${clean}`;
      if (!/\/api\/chat$/i.test(clean)) clean = `${clean}/api/chat`;
      endpointUrl = new URL(clean);
    } catch (err) {
      reject(err);
      return;
    }

    const body = {
      model: String(model || 'qwen2.5-coder:7b'),
      messages: Array.isArray(messages) ? messages : [],
      stream: true,
      options: options || {},
    };
    if (Array.isArray(tools) && tools.length > 0) body.tools = tools;
    if (extraBody && typeof extraBody === 'object' && !Array.isArray(extraBody)) {
      Object.assign(body, extraBody);
    }

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/x-ndjson, application/json',
      'User-Agent': 'OllamaCode/1.9',
      ...(extraHeaders || {}),
    };
    applyNodeAuth(endpointUrl, headers, {
      apiKey,
      authType,
      authHeaderName,
      authQueryParam,
      apiProtocol: API_PROTOCOLS.OLLAMA_REMOTE,
    });

    const payload = Buffer.from(JSON.stringify(body), 'utf8');
    headers['Content-Length'] = payload.length;
    const isHttps = endpointUrl.protocol === 'https:';
    const transport = isHttps ? https : http;

    const tStart = performance.now();
    let tFirstToken = null;
    let ttftMs = null;
    let streamedTokens = 0;
    let content = '';
    let thinking = '';
    let toolCalls = [];
    let evalCount = 0;
    let promptEvalCount = 0;
    let settled = false;
    let ttftTimer = null;
    let idleTimer = null;

    const clearTimers = () => {
      if (ttftTimer) { clearTimeout(ttftTimer); ttftTimer = null; }
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    };
    const finish = (err, resObj) => {
      if (settled) return;
      settled = true;
      clearTimers();
      if (signal) signal.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve(resObj);
    };
    const markFirst = () => {
      if (tFirstToken === null) {
        tFirstToken = performance.now();
        ttftMs = Math.max(1, Math.round(tFirstToken - tStart));
        if (ttftTimer) { clearTimeout(ttftTimer); ttftTimer = null; }
      }
    };

    const req = transport.request(
      {
        protocol: endpointUrl.protocol,
        hostname: endpointUrl.hostname,
        port: endpointUrl.port || (isHttps ? 443 : 80),
        path: `${endpointUrl.pathname}${endpointUrl.search}`,
        method: 'POST',
        headers,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status < 200 || status >= 300) {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            const rawErr = Buffer.concat(chunks).toString('utf8');
            const err = new Error(rawErr.slice(0, 240) || `HTTP ${status}`);
            err.statusCode = status;
            finish(err);
          });
          return;
        }
        const decoder = new StringDecoder('utf8');
        let lineBuf = '';
        const processLine = (line) => {
          const t = line.trim();
          if (!t) return;
          let obj;
          try { obj = JSON.parse(t); } catch { return; }
          if (obj.error) {
            const err = new Error(String(obj.error));
            err.statusCode = 500;
            finish(err);
            return;
          }
          const msg = obj.message || {};
          if (msg.thinking) {
            markFirst();
            thinking += msg.thinking;
            if (onThinking) onThinking(msg.thinking);
          }
          if (msg.content) {
            markFirst();
            streamedTokens++;
            content += msg.content;
            if (onToken) onToken(msg.content);
            if (onProgress) {
              const elapsedMs = Math.max(1, Math.round(performance.now() - tStart));
              onProgress({ tokens: streamedTokens, tokPerSec: Number((streamedTokens / (elapsedMs / 1000)).toFixed(1)), ttftMs, elapsedMs, phase: 'generating' });
            }
          }
          if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
            markFirst();
            toolCalls = toolCalls.concat(msg.tool_calls);
          }
          if (obj.done) {
            evalCount = obj.eval_count || evalCount;
            promptEvalCount = obj.prompt_eval_count || promptEvalCount;
          }
        };
        res.on('data', (chunk) => {
          if (idleTimer) clearTimeout(idleTimer);
          idleTimer = setTimeout(() => {
            const e = new Error(`Таймаут удалённого Ollama (${idleTimeoutMs}мс)`);
            e.code = 'IDLE_TIMEOUT';
            req.destroy(e);
            finish(e);
          }, idleTimeoutMs);
          lineBuf += decoder.write(chunk);
          let nl;
          while ((nl = lineBuf.indexOf('\n')) !== -1) {
            processLine(lineBuf.slice(0, nl));
            lineBuf = lineBuf.slice(nl + 1);
          }
        });
        res.on('end', () => {
          lineBuf += decoder.end();
          if (lineBuf.trim()) processLine(lineBuf);
          const totalMs = Math.max(1, Math.round(performance.now() - tStart));
          const evalMs = tFirstToken !== null ? Math.max(1, Math.round(performance.now() - tFirstToken)) : totalMs;
          const finalEval = evalCount || streamedTokens || Math.max(1, Math.ceil((content.length + thinking.length) / 4));
          const tokPerSec = finalEval > 0 ? Number((finalEval / Math.max(0.05, evalMs / 1000)).toFixed(1)) : 0;
          finish(null, {
            content,
            thinking,
            toolCalls,
            doneReason: 'stop',
            metrics: { evalCount: finalEval, promptEvalCount, tokPerSec, ttftMs: ttftMs ?? totalMs, totalMs, provider: 'ollama_remote' },
          });
        });
      }
    );

    ttftTimer = setTimeout(() => {
      if (tFirstToken === null) {
        const e = new Error(`Удалённый Ollama не ответил за ${Math.round(firstTokenTimeoutMs / 1000)}с`);
        e.code = 'TTFT_TIMEOUT';
        req.destroy(e);
        finish(e);
      }
    }, firstTokenTimeoutMs);

    const onAbort = () => {
      const abortErr = new Error('Генерация прервана пользователем');
      abortErr.name = 'AbortError';
      abortErr.userAborted = true;
      req.destroy(abortErr);
      finish(abortErr);
    };
    if (signal) {
      if (signal.aborted) { onAbort(); return; }
      signal.addEventListener('abort', onAbort, { once: true });
    }
    req.on('error', (err) => finish(err));
    req.write(payload);
    req.end();
  });
}

/**
 * Unified AI API dispatcher across all 5 supported protocols
 * (openai, anthropic, gemini_native, ollama_remote, azure_openai).
 */
export function universalAiChatStream(params) {
  const proto = params?.apiProtocol || API_PROTOCOLS.OPENAI;
  if (proto === API_PROTOCOLS.ANTHROPIC) return anthropicChatStream(params);
  if (proto === API_PROTOCOLS.GEMINI_NATIVE) return geminiNativeChatStream(params);
  if (proto === API_PROTOCOLS.OLLAMA_REMOTE) return remoteOllamaChatStream(params);
  return openaiChatStream(params);
}

/**
 * Fetch available models from OpenAI / Anthropic / Gemini Native / Remote Ollama / Azure endpoints.
 */
export async function fetchOpenAiModels({
  baseUrl,
  accountId = '',
  apiKey = '',
  apiProtocol = 'openai',
  authType = 'auto',
  authHeaderName = '',
  authQueryParam = '',
  apiVersion = '',
  extraHeaders = {},
  timeoutMs = 8000,
  signal = null,
}) {
  let targetUrl;
  let cleanBase = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(cleanBase)) cleanBase = `https://${cleanBase}`;

  if (apiProtocol === API_PROTOCOLS.ANTHROPIC) {
    const u = cleanBase.endsWith('/v1') ? `${cleanBase}/models` : `${cleanBase.replace(/\/v1\/messages$/i, '')}/v1/models`;
    targetUrl = new URL(u);
  } else if (apiProtocol === API_PROTOCOLS.GEMINI_NATIVE) {
    const u = cleanBase.includes('/v1beta') ? `${cleanBase}/models` : `${cleanBase}/v1beta/models`;
    targetUrl = new URL(u);
  } else if (apiProtocol === API_PROTOCOLS.OLLAMA_REMOTE) {
    const u = `${cleanBase.replace(/\/api\/chat$/i, '')}/api/tags`;
    targetUrl = new URL(u);
  } else {
    targetUrl = new URL(resolveOpenAiEndpoint(baseUrl, '/models', accountId));
    if (apiProtocol === API_PROTOCOLS.AZURE_OPENAI) {
      const ver = String(apiVersion || '2024-10-21').trim();
      if (ver && !targetUrl.searchParams.has('api-version')) targetUrl.searchParams.set('api-version', ver);
    }
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onExtAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener('abort', onExtAbort, { once: true });
  }
  const t0 = performance.now();
  try {
    const headers = {
      Accept: 'application/json',
      'User-Agent': 'OllamaCode/1.9',
      ...(apiProtocol === API_PROTOCOLS.ANTHROPIC ? { 'anthropic-version': '2023-06-01' } : {}),
      ...(extraHeaders || {}),
    };
    applyNodeAuth(targetUrl, headers, {
      apiKey,
      authType,
      authHeaderName,
      authQueryParam,
      apiProtocol,
    });
    const res = await fetch(targetUrl.toString(), { method: 'GET', headers, signal: ctrl.signal });
    const latencyMs = Math.round(performance.now() - t0);
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(text.slice(0, 220) || `HTTP ${res.status}`);
      err.statusCode = res.status;
      err.retryAfter = res.headers.get('retry-after') || null;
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
      .filter((id) => typeof id === 'string' && id.trim().length > 0)
      .map((id) => (apiProtocol === API_PROTOCOLS.GEMINI_NATIVE ? id.replace(/^models\//i, '') : id));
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
    if (signal) signal.removeEventListener('abort', onExtAbort);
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
 * Uninterrupted Multi-Provider Free Cloud Failover Mesh Manager (v1.8.0).
 * Features:
 *  - 24 curated OpenAI-compatible servers (including 3 zero-key out-of-the-box nodes)
 *  - Active "Known-Working" (заведомо рабочий) verification & Verified-First routing
 *  - Instant Parallel Rescue Probe on node failure: filters out dead standbys in parallel
 *    and routes straight to the fastest verified-working server!
 *  - Sticky active working node promotion + background health monitor heartbeat
 *  - Multi-key rotation + multi-model fallback per provider node
 *  - Circuit breaker with Retry-After + TTFT Stall Watchdog + Mid-Stream recovery
 *  - Seamless local Ollama fallback
 */
export class CloudMeshManager {
  constructor({ configPath = null } = {}) {
    this.configPath = configPath || path.join(os.homedir(), '.ollamacode', 'cloud-mesh.json');
    this.rrCursor = 0;
    this.health = new Map(); // nodeId -> live circuit breaker, verification & speed metrics
    this.events = []; // recent routing / failover log (max 40)
    this.activeWorkingNodeId = null; // Sticky proven-working server
    this._monitorTimer = null;
    this._probeInFlight = null;
    this.config = this._loadConfig();
    this._ingestEnvKeys();
    this._ensureHealthRecords();
  }

  _defaultNodes() {
    const pBlock = getProviderPreset('blockrun_free');
    const pKilo = getProviderPreset('kilo_gateway');
    const pOvh = getProviderPreset('ovhcloud_free');
    const pPol = getProviderPreset('pollinations_free');
    const pHorde = getProviderPreset('aihorde_free');
    return [
      {
        id: 'node_blockrun_free',
        presetId: pBlock.id,
        name: pBlock.name,
        baseUrl: pBlock.baseUrl,
        apiKey: '',
        accountId: '',
        model: pBlock.defaultModel,
        fallbackModels: [...(pBlock.defaultFallbackModels || [])],
        enabled: true,
        priority: 80,
        supportsTools: true,
        supportsVision: true,
        supportsThinking: true,
        extraHeaders: {},
      },
      {
        id: 'node_kilo_gateway',
        presetId: pKilo.id,
        name: pKilo.name,
        baseUrl: pKilo.baseUrl,
        apiKey: '',
        accountId: '',
        model: pKilo.defaultModel,
        fallbackModels: [...(pKilo.defaultFallbackModels || [])],
        enabled: true,
        priority: 85,
        supportsTools: true,
        supportsVision: true,
        supportsThinking: true,
        extraHeaders: {},
      },
      {
        id: 'node_ovhcloud_free',
        presetId: pOvh.id,
        name: pOvh.name,
        baseUrl: pOvh.baseUrl,
        apiKey: '',
        accountId: '',
        model: pOvh.defaultModel,
        fallbackModels: [...(pOvh.defaultFallbackModels || [])],
        enabled: true,
        priority: 95,
        supportsTools: true,
        supportsVision: false,
        supportsThinking: true,
        extraHeaders: {},
      },
      {
        id: 'node_pollinations_free',
        presetId: pPol.id,
        name: pPol.name,
        baseUrl: pPol.baseUrl,
        apiKey: '',
        accountId: '',
        model: pPol.defaultModel,
        fallbackModels: [...(pPol.defaultFallbackModels || [])],
        enabled: true,
        priority: 105,
        supportsTools: false,
        supportsVision: false,
        supportsThinking: false,
        extraHeaders: {},
      },
      {
        id: 'node_aihorde_free',
        presetId: pHorde.id,
        name: pHorde.name,
        baseUrl: pHorde.baseUrl,
        apiKey: pHorde.defaultApiKey,
        accountId: '',
        model: pHorde.defaultModel,
        fallbackModels: [],
        enabled: true,
        priority: 115,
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
      maxFailoverAttempts: 10,
      autoFallbackLocal: true,
      seamlessMidStreamResume: true,
      preferVerifiedWorking: true,
      rescueProbeOnFailure: true,
      rescueProbeTimeoutMs: 2800,
      verifiedTtlMs: 180000, // 3 minutes freshness window for "заведомо рабочий"
      autoHealthMonitor: true,
      healthCheckIntervalSec: 90,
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
          accountId: preset.needsAccountId ? (process.env.CLOUDFLARE_ACCOUNT_ID || '') : '',
          model: preset.defaultModel,
          fallbackModels: [...(preset.defaultFallbackModels || [])],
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
    const model = String(raw?.model || preset?.defaultModel || 'auto').trim().slice(0, 140);
    const fbRaw = raw?.fallbackModels !== undefined
      ? parseModelList(raw.fallbackModels)
      : (preset?.defaultFallbackModels ? [...preset.defaultFallbackModels] : []);
    const fallbackModels = fbRaw.filter((m) => m && m !== model).slice(0, 6);

    const validProtos = Object.values(API_PROTOCOLS);
    const validAuth = Object.values(API_AUTH_TYPES);
    const apiProtocol = validProtos.includes(raw?.apiProtocol)
      ? raw.apiProtocol
      : (preset?.apiProtocol && validProtos.includes(preset.apiProtocol) ? preset.apiProtocol : API_PROTOCOLS.OPENAI);
    const authType = validAuth.includes(raw?.authType)
      ? raw.authType
      : (preset?.authType && validAuth.includes(preset.authType) ? preset.authType : API_AUTH_TYPES.AUTO);
    let extraBody = null;
    if (raw?.extraBody) {
      if (typeof raw.extraBody === 'string') {
        try {
          const pb = JSON.parse(raw.extraBody);
          if (pb && typeof pb === 'object' && !Array.isArray(pb)) extraBody = pb;
        } catch {}
      } else if (typeof raw.extraBody === 'object' && !Array.isArray(raw.extraBody)) {
        extraBody = { ...raw.extraBody };
      }
    }

    return {
      id,
      presetId: preset ? preset.id : String(raw?.presetId || 'custom_openai'),
      name: String(raw?.name || preset?.name || 'OpenAI Сервер').trim().slice(0, 80),
      apiProtocol,
      authType,
      authHeaderName: String(raw?.authHeaderName ?? preset?.authHeaderName ?? '').trim().slice(0, 80),
      authQueryParam: String(raw?.authQueryParam ?? preset?.authQueryParam ?? '').trim().slice(0, 60),
      apiVersion: String(raw?.apiVersion ?? preset?.apiVersion ?? '').trim().slice(0, 40),
      baseUrl: String(raw?.baseUrl || preset?.baseUrl || '').trim(),
      apiKey: typeof raw?.apiKey === 'string' ? raw.apiKey.trim() : (preset?.defaultApiKey || ''),
      accountId: typeof raw?.accountId === 'string' ? raw.accountId.trim() : '',
      model,
      fallbackModels,
      enabled: raw?.enabled !== false,
      priority: Number.isFinite(Number(raw?.priority)) ? Number(raw.priority) : fallbackPriority,
      supportsTools: typeof raw?.supportsTools === 'boolean' ? raw.supportsTools : Boolean(preset?.supportsTools ?? true),
      supportsVision: typeof raw?.supportsVision === 'boolean' ? raw.supportsVision : Boolean(preset?.supportsVision ?? false),
      supportsThinking: typeof raw?.supportsThinking === 'boolean' ? raw.supportsThinking : Boolean(preset?.supportsThinking ?? false),
      extraHeaders:
        raw?.extraHeaders !== undefined
          ? parseFlexibleHeaders(raw.extraHeaders)
          : { ...(preset?.extraHeaders || {}) },
      extraBody,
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
      firstTokenTimeoutMs: Math.max(2000, Math.min(60000, Number(raw?.firstTokenTimeoutMs) || 14000)),
      idleTimeoutMs: Math.max(4000, Math.min(120000, Number(raw?.idleTimeoutMs) || 25000)),
      maxFailoverAttempts: Math.max(1, Math.min(25, Number(raw?.maxFailoverAttempts) || 10)),
      autoFallbackLocal: raw?.autoFallbackLocal !== false,
      seamlessMidStreamResume: raw?.seamlessMidStreamResume !== false,
      preferVerifiedWorking: raw?.preferVerifiedWorking !== false,
      rescueProbeOnFailure: raw?.rescueProbeOnFailure !== false,
      rescueProbeTimeoutMs: Math.max(600, Math.min(10000, Number(raw?.rescueProbeTimeoutMs) || 2800)),
      verifiedTtlMs: Math.max(15000, Math.min(900000, Number(raw?.verifiedTtlMs) || 180000)),
      autoHealthMonitor: raw?.autoHealthMonitor !== false,
      healthCheckIntervalSec: Math.max(20, Math.min(600, Number(raw?.healthCheckIntervalSec) || 90)),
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
    if (this.activeWorkingNodeId && !liveIds.has(this.activeWorkingNodeId)) {
      this.activeWorkingNodeId = null;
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
          verifiedAt: 0, // ms timestamp of last confirmed live response ("заведомо рабочий")
          verifiedLatencyMs: null,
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
    if (h && h.cooldownUntil > 0 && Date.now() >= h.cooldownUntil) {
      h.cooldownUntil = 0;
      if (h.status === 'cooldown' || h.status === 'offline' || h.status === 'degraded') {
        h.status = 'healthy';
      }
    }
    return h;
  }

  isNodeVerified(nodeId, now = Date.now()) {
    const h = this._getHealth(nodeId);
    if (!h) return false;
    if (h.status !== 'healthy' || h.cooldownUntil > now) return false;
    if (!h.verifiedAt) return false;
    return (now - h.verifiedAt) <= this.config.verifiedTtlMs;
  }

  _recordEvent(type, message, meta = {}) {
    this.events.unshift({
      id: crypto.randomBytes(4).toString('hex'),
      ts: new Date().toISOString(),
      type,
      message,
      ...meta,
    });
    if (this.events.length > 40) this.events.length = 40;
  }

  _recordSuccess(node, metrics = {}) {
    const h = this._getHealth(node.id);
    if (!h) return;
    const now = Date.now();
    h.status = 'healthy';
    h.consecutiveFailures = 0;
    h.cooldownUntil = 0;
    h.lastError = '';
    h.lastErrorKind = '';
    h.successCount++;
    h.lastSuccessAt = new Date(now).toISOString();
    h.verifiedAt = now;
    if (metrics.ttftMs > 0) {
      h.verifiedLatencyMs = Math.round(metrics.ttftMs);
    }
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
    this.activeWorkingNodeId = node.id;
  }

  _recordFailure(node, err) {
    const h = this._getHealth(node.id);
    if (!h) return { kind: 'unknown', retryable: true, cooldownMs: 15000, label: 'Ошибка' };
    h.consecutiveFailures++;
    h.failCount++;
    h.verifiedAt = 0; // Immediately revoke "заведомо рабочий" status!
    if (this.activeWorkingNodeId === node.id) {
      this.activeWorkingNodeId = null;
    }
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

  canServe(localConnected, localModel) {
    const hasLocal = Boolean(localConnected && localModel);
    const hasCloud = this.isCloudActive() && this.getEnabledReadyCloudNodes().length > 0;
    if (this.config.mode === CLOUD_MODES.LOCAL_ONLY) return hasLocal;
    if (this.config.mode === CLOUD_MODES.CLOUD_ONLY) return hasCloud;
    return hasLocal || hasCloud;
  }

  getVirtualModelInfo(localModel = null) {
    if (localModel) return localModel;
    if (!this.isCloudActive()) return null;
    const ready = this.getEnabledReadyCloudNodes();
    if (ready.length === 0) return null;
    const primary =
      (this.activeWorkingNodeId && ready.find((n) => n.id === this.activeWorkingNodeId)) ||
      ready.find((n) => this.isNodeVerified(n.id)) ||
      ready[0];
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

  /**
   * Background Health Monitor: periodically probes enabled ready servers so the cluster
   * always maintains a fresh map of "заведомо рабочих" (verified-working) standby servers!
   */
  startHealthMonitor({ immediate = false } = {}) {
    this.stopHealthMonitor();
    if (!this.config.autoHealthMonitor) return;
    const intervalMs = Math.max(20000, (this.config.healthCheckIntervalSec || 90) * 1000);
    const tick = () => {
      if (!this.isCloudActive() || !this.config.autoHealthMonitor) return;
      if (this._probeInFlight) return;
      const ready = this.getEnabledReadyCloudNodes();
      if (ready.length === 0) return;
      this.probeAllNodes({ silent: true, timeoutMs: 4500 }).catch(() => {});
    };
    if (immediate) tick();
    this._monitorTimer = setInterval(tick, intervalMs);
    if (typeof this._monitorTimer.unref === 'function') {
      this._monitorTimer.unref();
    }
  }

  stopHealthMonitor() {
    if (this._monitorTimer) {
      clearInterval(this._monitorTimer);
      this._monitorTimer = null;
    }
  }

  updateConfig(patch = {}) {
    const prevInterval = this.config.healthCheckIntervalSec;
    const prevAuto = this.config.autoHealthMonitor;
    this.config = this._sanitizeConfig({
      ...this.config,
      ...patch,
      nodes: patch.nodes !== undefined ? patch.nodes : this.config.nodes,
    });
    this._ensureHealthRecords();
    this._saveConfig();
    if (this._monitorTimer && (prevInterval !== this.config.healthCheckIntervalSec || prevAuto !== this.config.autoHealthMonitor)) {
      if (this.config.autoHealthMonitor) this.startHealthMonitor({ immediate: false });
      else this.stopHealthMonitor();
    }
    return this.getStatus();
  }

  quickEnableTurbo() {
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

    let nextApiKey = existing?.apiKey ?? (preset?.defaultApiKey || '');
    if (input.clearKey === true) {
      nextApiKey = '';
    } else if (typeof input.apiKey === 'string' && input.apiKey.trim() !== '') {
      nextApiKey = input.apiKey.trim();
    }

    const defaultPrio = preset?.category === 'fast_free' ? 15 : preset?.category === 'turbo_key' ? 25 : 95;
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
    if (this.activeWorkingNodeId === nodeId) this.activeWorkingNodeId = null;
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
    const stickyBonus = this.activeWorkingNodeId === node.id && this.isNodeVerified(node.id) ? 45 : 0;
    if (h && h.avgTokPerSec > 0) {
      const ttftPenalty = Math.min(80, (h.avgTtftMs || 0) / 80);
      return h.avgTokPerSec * 2 - ttftPenalty + stickyBonus;
    }
    const latencyBonus = h && h.verifiedLatencyMs > 0 ? Math.max(0, 60 - h.verifiedLatencyMs / 40) : 0;
    return (preset?.speedScore || 120) + latencyBonus + stickyBonus - (node.priority * 0.25);
  }

  _sortHealthyBucket(bucket) {
    if (bucket.length <= 1) return bucket;
    if (this.config.strategy === CLOUD_STRATEGIES.FASTEST) {
      bucket.sort((a, b) => this._nodeSpeedRank(b) - this._nodeSpeedRank(a));
    } else if (this.config.strategy === CLOUD_STRATEGIES.PRIORITY) {
      bucket.sort((a, b) => a.priority - b.priority);
    } else if (this.config.strategy === CLOUD_STRATEGIES.ROUND_ROBIN) {
      bucket.sort((a, b) => a.priority - b.priority);
      const shift = this.rrCursor % bucket.length;
      this.rrCursor = (this.rrCursor + 1) % 1000000;
      const rotated = [...bucket.slice(shift), ...bucket.slice(0, shift)];
      bucket.splice(0, bucket.length, ...rotated);
    }
    return bucket;
  }

  /**
   * Build the ordered uninterrupted failover execution plan.
   * When `preferVerifiedWorking` is true (default), freshly verified ("заведомо рабочие")
   * healthy servers ALWAYS come ahead of unverified servers!
   */
  selectExecutionPlan({ localConnected = false, localModelName = null, forceMode = null } = {}) {
    const mode = forceMode || this.config.mode;
    const localStep = localConnected && localModelName
      ? { kind: 'local', id: 'local_ollama', name: 'Локальная Ollama', model: localModelName, verified: true }
      : null;

    if (mode === CLOUD_MODES.LOCAL_ONLY) {
      return localStep ? [localStep] : [];
    }

    const readyCloud = this.getEnabledReadyCloudNodes();
    const now = Date.now();

    const verifiedNodes = [];
    const unverifiedNodes = [];
    const cooldownNodes = [];

    for (const node of readyCloud) {
      const h = this._getHealth(node.id);
      if (h.cooldownUntil > now) {
        cooldownNodes.push({ node, cooldownUntil: h.cooldownUntil, isAuthErr: h.status === 'auth_error' });
      } else if (this.config.preferVerifiedWorking && this.isNodeVerified(node.id, now)) {
        verifiedNodes.push(node);
      } else {
        unverifiedNodes.push(node);
      }
    }

    let orderedHealthy;
    if (this.config.preferVerifiedWorking && verifiedNodes.length > 0 && this.config.strategy !== CLOUD_STRATEGIES.ROUND_ROBIN) {
      this._sortHealthyBucket(verifiedNodes);
      this._sortHealthyBucket(unverifiedNodes);
      orderedHealthy = [...verifiedNodes, ...unverifiedNodes];
    } else {
      const combined = [...verifiedNodes, ...unverifiedNodes];
      this._sortHealthyBucket(combined);
      if (this.config.preferVerifiedWorking && verifiedNodes.length > 0 && this.config.strategy === CLOUD_STRATEGIES.ROUND_ROBIN) {
        // In Round-Robin, still rotate verified nodes ahead of unverified nodes
        this._sortHealthyBucket(verifiedNodes);
        this._sortHealthyBucket(unverifiedNodes);
        orderedHealthy = [...verifiedNodes, ...unverifiedNodes];
      } else {
        orderedHealthy = combined;
      }
    }

    cooldownNodes.sort((a, b) => {
      if (a.isAuthErr !== b.isAuthErr) return a.isAuthErr ? 1 : -1;
      return a.cooldownUntil - b.cooldownUntil;
    });

    const expandNodeKeys = (node, lastResort = false) => {
      const keys = parseKeyPool(node.apiKey);
      const isVer = this.isNodeVerified(node.id, now);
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
          fallbackModels: [...(node.fallbackModels || [])],
          verified: isVer,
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
        fallbackModels: [...(node.fallbackModels || [])],
        verified: isVer,
        lastResort,
      }));
    };

    const cloudHealthySteps = orderedHealthy.flatMap((n) => expandNodeKeys(n, false));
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
      plan.push(...cloudHealthySteps);
      if (this.config.autoFallbackLocal && localStep) plan.push(localStep);
      if (plan.length === 0) plan.push(...cloudLastResortSteps);
    }

    return plan.slice(0, Math.max(this.config.maxFailoverAttempts, plan.length > 0 ? 1 : 0));
  }

  /**
   * Probe a single node's reachability, latency, and live model list.
   * Marks passing nodes as freshly `verified` ("заведомо рабочий").
   */
  async probeNode(nodeId, { timeoutMs = 7000, signal = null, rescueMode = false } = {}) {
    const node = this.config.nodes.find((n) => n.id === nodeId);
    if (!node) throw new Error('Узел не найден.');
    const h = this._getHealth(node.id);
    const keys = parseKeyPool(node.apiKey);
    const preset = getProviderPreset(node.presetId);
    const now = Date.now();
    h.lastCheckedAt = new Date(now).toISOString();

    if (preset?.requiresKey && keys.length === 0) {
      h.status = 'auth_error';
      h.verifiedAt = 0;
      h.lastError = 'Требуется бесплатный API-ключ.';
      return { id: node.id, name: node.name, ok: false, verified: false, definitiveDead: true, error: h.lastError, latencyMs: null, models: [] };
    }
    if (preset?.needsAccountId && !node.accountId) {
      h.status = 'auth_error';
      h.verifiedAt = 0;
      h.lastError = 'Укажите Cloudflare Account ID.';
      return { id: node.id, name: node.name, ok: false, verified: false, definitiveDead: true, error: h.lastError, latencyMs: null, models: [] };
    }

    try {
      const res = await fetchOpenAiModels({
        baseUrl: node.baseUrl,
        accountId: node.accountId,
        apiKey: keys[0] || '',
        apiProtocol: node.apiProtocol || 'openai',
        authType: node.authType || 'auto',
        authHeaderName: node.authHeaderName || '',
        authQueryParam: node.authQueryParam || '',
        apiVersion: node.apiVersion || '',
        extraHeaders: node.extraHeaders,
        timeoutMs,
        signal,
      });
      h.status = 'healthy';
      h.consecutiveFailures = 0;
      h.cooldownUntil = 0;
      h.lastError = '';
      h.lastErrorKind = '';
      h.lastLatencyMs = res.latencyMs;
      h.verifiedAt = Date.now();
      h.verifiedLatencyMs = res.latencyMs;
      h.liveModels = res.models;
      return {
        id: node.id,
        name: node.name,
        ok: true,
        verified: true,
        definitiveDead: false,
        modelsSupported: true,
        latencyMs: res.latencyMs,
        modelsCount: res.models.length,
        models: res.models,
      };
    } catch (err) {
      const code = Number(err.statusCode || 0);
      // Keyless gateways like text.pollinations.ai/openai return 404 on /models while /chat/completions works
      if ((code === 404 || code === 405) && !preset?.requiresKey) {
        h.status = 'healthy';
        h.consecutiveFailures = 0;
        h.cooldownUntil = 0;
        h.lastError = '';
        h.lastLatencyMs = h.lastLatencyMs ?? 180;
        h.verifiedAt = Date.now();
        h.verifiedLatencyMs = h.lastLatencyMs;
        return {
          id: node.id,
          name: node.name,
          ok: true,
          verified: true,
          definitiveDead: false,
          modelsSupported: false,
          latencyMs: h.lastLatencyMs,
          modelsCount: preset?.suggestedModels?.length || 1,
          models: preset?.suggestedModels || [node.model],
          note: 'Сервер отвечает (список /models не используется)',
        };
      }

      // In rescueMode, distinguish definitively dead servers (network/timeout/401/403/429/402/502/503/504)
      // from gateways that simply don't implement GET /models (404/405/500/501)
      const isDefinitiveDead =
        !code ||
        code === 401 ||
        code === 402 ||
        code === 403 ||
        code === 429 ||
        code === 502 ||
        code === 503 ||
        code === 504;

      if (!rescueMode || isDefinitiveDead) {
        this._recordFailure(node, err);
      }

      return {
        id: node.id,
        name: node.name,
        ok: false,
        verified: false,
        definitiveDead: isDefinitiveDead,
        error: err.message,
        statusCode: code,
        latencyMs: null,
        models: [],
      };
    }
  }

  async probeAllNodes({ silent = false, timeoutMs = 6000 } = {}) {
    if (this._probeInFlight) return await this._probeInFlight;
    const run = (async () => {
      const enabled = this.config.nodes.filter((n) => n.enabled);
      const results = await Promise.all(enabled.map((n) => this.probeNode(n.id, { timeoutMs })));
      const okResults = results.filter((r) => r.ok).sort((a, b) => (a.latencyMs ?? 9999) - (b.latencyMs ?? 9999));
      if (okResults.length > 0 && (!this.activeWorkingNodeId || !this.isNodeVerified(this.activeWorkingNodeId))) {
        this.activeWorkingNodeId = okResults[0].id;
      }
      if (!silent) {
        this._recordEvent(
          'probe',
          `Проверка кластера: ${okResults.length}/${results.length} заведомо рабочих узлов` +
            (okResults[0] ? ` (лучший: ${okResults[0].name}, ${okResults[0].latencyMs} мс)` : '')
        );
      }
      return { results, bestNode: okResults[0] || null, status: this.getStatus() };
    })();
    this._probeInFlight = run;
    try {
      return await run;
    } finally {
      this._probeInFlight = null;
    }
  }

  /**
   * 1-Click "Find Known-Working Server": probes all enabled servers in parallel
   * and pins the fastest verified-working server as the active primary target!
   */
  async findBestVerifiedNode({ timeoutMs = 5000 } = {}) {
    const out = await this.probeAllNodes({ silent: true, timeoutMs });
    const okList = out.results
      .filter((r) => r.ok)
      .sort((a, b) => (a.latencyMs ?? 9999) - (b.latencyMs ?? 9999));
    if (okList.length > 0) {
      const best = okList[0];
      this.activeWorkingNodeId = best.id;
      this._recordEvent('verified', `🎯 Выбран заведомо рабочий сервер: ${best.name} (${best.latencyMs} мс, всего живых: ${okList.length})`);
      return { ok: true, best, verifiedCount: okList.length, results: out.results, status: this.getStatus() };
    }
    this._recordEvent('probe', '⚠ Ни один облачный узел не ответил на проверку — при генерации сработает резерв на локальную Ollama');
    return { ok: false, best: null, verifiedCount: 0, results: out.results, status: this.getStatus() };
  }

  /**
   * Instant Parallel Rescue Probe invoked inside chatStream() when the active server fails
   * and remaining standby servers are not yet freshly verified.
   * Eliminates dead standby nodes in parallel (<=2.8s) and promotes the fastest proven-working server!
   */
  async rescueProbeStandby(candidateNodes = [], { timeoutMs = null, signal = null } = {}) {
    const uniqueNodes = [];
    const seen = new Set();
    for (const n of candidateNodes) {
      if (!n || seen.has(n.id)) continue;
      seen.add(n.id);
      uniqueNodes.push(n);
    }
    if (uniqueNodes.length === 0) return { aliveIds: new Set(), deadIds: new Set(), results: [] };

    const effTimeout = Math.max(500, Number(timeoutMs) || this.config.rescueProbeTimeoutMs || 2800);
    const results = await Promise.all(
      uniqueNodes.map((n) =>
        this.probeNode(n.id, { timeoutMs: effTimeout, signal, rescueMode: true }).catch((err) => ({
          id: n.id,
          name: n.name,
          ok: false,
          verified: false,
          definitiveDead: true,
          error: err.message,
          latencyMs: null,
        }))
      )
    );
    const aliveIds = new Set(results.filter((r) => r.ok).map((r) => r.id));
    const deadIds = new Set(results.filter((r) => !r.ok && r.definitiveDead).map((r) => r.id));
    return { aliveIds, deadIds, results };
  }

  async fetchModelsForNode({
    nodeId = null,
    baseUrl = '',
    apiKey = '',
    accountId = '',
    presetId = '',
    apiProtocol = '',
    authType = '',
    authHeaderName = '',
    authQueryParam = '',
    apiVersion = '',
    extraHeaders = null,
  } = {}) {
    const existing = nodeId ? this.config.nodes.find((n) => n.id === nodeId) : null;
    const preset = getProviderPreset(presetId || existing?.presetId);
    const effectiveBase = baseUrl || existing?.baseUrl || preset?.baseUrl || '';
    const effectiveKey = parseKeyPool(apiKey || existing?.apiKey || preset?.defaultApiKey || '')[0] || '';
    const effectiveAcc = accountId || existing?.accountId || '';
    const effectiveProto = apiProtocol || existing?.apiProtocol || preset?.apiProtocol || 'openai';
    const effectiveAuth = authType || existing?.authType || preset?.authType || 'auto';
    const effectiveAuthHeader = authHeaderName || existing?.authHeaderName || preset?.authHeaderName || '';
    const effectiveAuthQuery = authQueryParam || existing?.authQueryParam || preset?.authQueryParam || '';
    const effectiveApiVer = apiVersion || existing?.apiVersion || preset?.apiVersion || '';
    const effHeaders = extraHeaders !== null
      ? parseFlexibleHeaders(extraHeaders)
      : (existing?.extraHeaders || preset?.extraHeaders || {});

    try {
      const res = await fetchOpenAiModels({
        baseUrl: effectiveBase,
        accountId: effectiveAcc,
        apiKey: effectiveKey,
        apiProtocol: effectiveProto,
        authType: effectiveAuth,
        authHeaderName: effectiveAuthHeader,
        authQueryParam: effectiveAuthQuery,
        apiVersion: effectiveApiVer,
        extraHeaders: effHeaders,
        timeoutMs: 8000,
      });
      if (existing) {
        const h = this._getHealth(existing.id);
        h.liveModels = res.models;
        h.verifiedAt = Date.now();
        h.verifiedLatencyMs = res.latencyMs;
        h.lastLatencyMs = res.latencyMs;
        h.status = 'healthy';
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
   * When a server goes down:
   *  1. If rate_limit/404 and node has fallbackModels, can rotate model seamlessly;
   *  2. Always switches to a VERIFIED ("заведомо рабочий") standby server first;
   *  3. If no remaining standby is freshly verified, runs a fast parallel rescue probe
   *     to instantly eliminate dead servers and jump straight to the fastest live server!
   */
  async chatStream({
    localClient = null,
    localConnected = false,
    localModelName = null,
    forceMode = null,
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
      forceMode,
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
    let rescueProbeDone = false;

    for (let idx = 0; idx < plan.length; idx++) {
      if (signal?.aborted) {
        const abortErr = new Error('Генерация прервана пользователем');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      const target = plan[idx];
      let emittedTextThisAttempt = '';
      let emittedThinkThisAttempt = '';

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
            verified: target.kind === 'local' ? true : this.isNodeVerified(target.id),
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
              verified: true,
              failoverCount,
            },
          };
        } catch (err) {
          if (err?.name === 'AbortError' || signal?.aborted) throw err;
          failures.push({ name: target.name, reason: err.message });
          const next = plan[idx + 1];
          if (next) {
            failoverCount++;
            const note = `⚡ ${target.name} недоступна (${err.message.slice(0, 80)}) → автопереключение на ${next.name}`;
            this._recordEvent('failover', note, { from: target.name, to: next.name });
            if (onFailover) onFailover({ from: target.name, to: next.name, reason: err.message, attempt: failoverCount, message: note });
          }
          continue;
        }
      }

      // ---------- CLOUD NODE EXECUTION (with smart compat + multi-model fallback) ----------
      const node = target.node;
      let usedModel = target.model;

      const runCloudAttempt = async ({ modelId, allowTools, allowVision, includeUsage }) => {
        return await universalAiChatStream({
          baseUrl: node.baseUrl,
          accountId: node.accountId,
          apiKey: target.apiKey,
          apiProtocol: node.apiProtocol || 'openai',
          authType: node.authType || 'auto',
          authHeaderName: node.authHeaderName || '',
          authQueryParam: node.authQueryParam || '',
          apiVersion: node.apiVersion || '',
          model: modelId,
          messages: attemptMessages,
          tools: allowTools && node.supportsTools ? tools : undefined,
          options,
          extraHeaders: node.extraHeaders,
          extraBody: node.extraBody,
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
          res = await runCloudAttempt({ modelId: usedModel, allowTools: true, allowVision: true, includeUsage: true });
        } catch (firstErr) {
          if (firstErr?.name === 'AbortError' || signal?.aborted) throw firstErr;
          const clsFirst = classifyProviderError(firstErr, 1);

          // 1) Compatibility retry without tools/vision/stream_options
          if (clsFirst.kind === 'compat' && !emittedTextThisAttempt && !emittedThinkThisAttempt) {
            res = await runCloudAttempt({ modelId: usedModel, allowTools: false, allowVision: false, includeUsage: false });
          } else if (
            // 2) Multi-model fallback on same provider when per-model 429 or 404 model_not_found occurs
            clsFirst.tryFallbackModel &&
            !emittedTextThisAttempt &&
            !emittedThinkThisAttempt &&
            Array.isArray(target.fallbackModels) &&
            target.fallbackModels.length > 0
          ) {
            let recovered = null;
            let lastModelErr = firstErr;
            for (const altModel of target.fallbackModels) {
              if (signal?.aborted) throw firstErr;
              try {
                const fbNote = `⚡ ${target.name}: ${clsFirst.label} на ${usedModel} → запасная модель ${altModel}`;
                this._recordEvent('model_fallback', fbNote, { node: target.name, fromModel: usedModel, toModel: altModel });
                usedModel = altModel;
                recovered = await runCloudAttempt({ modelId: altModel, allowTools: true, allowVision: true, includeUsage: true });
                failoverCount++;
                break;
              } catch (altErr) {
                if (altErr?.name === 'AbortError' || signal?.aborted) throw altErr;
                lastModelErr = altErr;
                const altCls = classifyProviderError(altErr, 1);
                // If provider itself is down (5xx/network/auth), stop trying other models on dead host!
                if (altCls.nodeWide) break;
              }
            }
            if (!recovered) throw lastModelErr;
            res = recovered;
          } else {
            throw firstErr;
          }
        }

        this._recordSuccess(node, res.metrics);
        if (failoverCount > 0) {
          this._recordEvent(
            'recovered',
            `✓ Ответ успешно получен через заведомо рабочий узел ${target.name} [${usedModel}] (${res.metrics.tokPerSec} ток/с)`
          );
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
            nodeModel: usedModel,
            verified: true,
            failoverCount,
          },
        };
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) throw err;

        const hasMoreKeysSameNode = target.keyCount > 1 && plan[idx + 1]?.id === target.id;
        const cls = hasMoreKeysSameNode
          ? classifyProviderError(err, 1)
          : this._recordFailure(node, err);

        failures.push({ name: target.name, reason: `${cls.label}: ${err.message.slice(0, 100)}` });

        // ---------- INSTANT PARALLEL RESCUE PROBE TO FIND A KNOWN-WORKING STANDBY SERVER! ----------
        let skippedDeadNames = [];
        const remainingSlice = plan.slice(idx + 1);
        const remainingCloudSteps = remainingSlice.filter((s) => s.kind === 'cloud' && s.id !== target.id);

        if (
          !hasMoreKeysSameNode &&
          !rescueProbeDone &&
          this.config.rescueProbeOnFailure &&
          remainingCloudSteps.length >= 1 &&
          remainingSlice.length > 1
        ) {
          const alreadyVerifiedRemaining = remainingCloudSteps.filter((s) => this.isNodeVerified(s.id));
          if (alreadyVerifiedRemaining.length === 0) {
            rescueProbeDone = true;
            const probeOut = await this.rescueProbeStandby(
              remainingCloudSteps.map((s) => s.node),
              { timeoutMs: this.config.rescueProbeTimeoutMs, signal }
            );
            const resultById = new Map(probeOut.results.map((r) => [r.id, r]));

            // Remove definitively dead cloud nodes from remaining plan & promote fastest proven-working nodes to front!
            const keptTail = [];
            const verifiedTail = [];
            const localTail = [];
            const seenDead = new Set();

            for (const step of remainingSlice) {
              if (step.kind === 'local') {
                localTail.push(step);
              } else if (probeOut.deadIds.has(step.id)) {
                if (!seenDead.has(step.id)) {
                  seenDead.add(step.id);
                  skippedDeadNames.push(step.name);
                  const deadRes = resultById.get(step.id);
                  failures.push({ name: step.name, reason: `Исключён проверкой: ${deadRes?.error || 'недоступен'}` });
                }
              } else if (probeOut.aliveIds.has(step.id)) {
                step.verified = true;
                verifiedTail.push(step);
              } else {
                keptTail.push(step);
              }
            }

            verifiedTail.sort((a, b) => {
              const ra = resultById.get(a.id);
              const rb = resultById.get(b.id);
              const aFull = ra?.modelsSupported !== false ? 0 : 1;
              const bFull = rb?.modelsSupported !== false ? 0 : 1;
              if (aFull !== bFull) return aFull - bFull;
              return (ra?.latencyMs ?? 99999) - (rb?.latencyMs ?? 99999);
            });
            const reorderedTail = [...verifiedTail, ...keptTail, ...localTail];
            plan.splice(idx + 1, remainingSlice.length, ...reorderedTail);

            if (verifiedTail.length > 0) {
              const bestId = verifiedTail[0].id;
              const bestLat = resultById.get(bestId)?.latencyMs;
              this.activeWorkingNodeId = bestId;
              this._recordEvent(
                'rescue_probe',
                `🎯 Быстрая проверка резерва: найден заведомо рабочий ${verifiedTail[0].name}` +
                  (bestLat !== null && bestLat !== undefined ? ` (${bestLat} мс)` : '') +
                  (skippedDeadNames.length > 0 ? `, пропущено нерабочих: ${skippedDeadNames.length}` : '')
              );
            } else if (skippedDeadNames.length > 0) {
              this._recordEvent(
                'rescue_probe',
                `⚠ Быстрая проверка резерва: ${skippedDeadNames.length} облачных узлов недоступны — мгновенный переход на резерв`
              );
            }
          }
        }

        const next = plan[idx + 1];
        if (next) {
          failoverCount++;
          const midStreamTag = emittedTextThisAttempt.length >= 12 ? ' (бесшовное продолжение ответа)' : '';
          const nextIsVerified = next.kind === 'local' || this.isNodeVerified(next.id) || Boolean(next.verified);
          const nextHealth = next.kind === 'cloud' ? this._getHealth(next.id) : null;
          const pingTag = nextHealth?.verifiedLatencyMs ? ` (${nextHealth.verifiedLatencyMs} мс)` : '';
          const verifiedLabel = nextIsVerified ? 'заведомо рабочий ' : '';
          const skippedTag = skippedDeadNames.length > 0 ? ` [пропущено нерабочих: ${skippedDeadNames.length}]` : '';
          const note = `⚡ ${target.name}: ${cls.label} → переход на ${verifiedLabel}${next.name}${pingTag}${skippedTag}${midStreamTag}`;
          this._recordEvent('failover', note, {
            from: target.name,
            to: next.name,
            verified: nextIsVerified,
            skippedDead: skippedDeadNames,
            kind: cls.kind,
            midStream: emittedTextThisAttempt.length >= 12,
          });
          if (onFailover) {
            onFailover({
              from: target.name,
              to: next.name,
              verified: nextIsVerified,
              latencyMs: nextHealth?.verifiedLatencyMs ?? null,
              skippedDead: skippedDeadNames,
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
      `Все узлы генерации (${failures.length}) временно недоступны:\n${summary}\nОткройте «⚡ Турбо-кластер», чтобы добавить бесплатный ключ (Groq / Gemini / NVIDIA NIM / Z.ai / OpenRouter) или запустить локальную Ollama.`
    );
  }

  _serializeNode(node) {
    const h = this._getHealth(node.id);
    const preset = getProviderPreset(node.presetId);
    const keys = parseKeyPool(node.apiKey);
    const now = Date.now();
    const cooldownRemainingSec = h.cooldownUntil > now
      ? Math.max(1, Math.ceil((h.cooldownUntil - now) / 1000))
      : 0;
    const missingKey = Boolean(preset?.requiresKey && keys.length === 0);
    const missingAccount = Boolean(preset?.needsAccountId && !node.accountId);
    const verified = !missingKey && !missingAccount && this.isNodeVerified(node.id, now);
    const verifiedAgeSec = verified && h.verifiedAt > 0 ? Math.max(0, Math.round((now - h.verifiedAt) / 1000)) : null;

    return {
      id: node.id,
      presetId: node.presetId,
      name: node.name,
      apiProtocol: node.apiProtocol || 'openai',
      authType: node.authType || 'auto',
      authHeaderName: node.authHeaderName || '',
      authQueryParam: node.authQueryParam || '',
      apiVersion: node.apiVersion || '',
      baseUrl: node.baseUrl,
      accountId: node.accountId || '',
      model: node.model,
      fallbackModels: [...(node.fallbackModels || [])],
      enabled: node.enabled,
      priority: node.priority,
      supportsTools: node.supportsTools,
      supportsVision: node.supportsVision,
      supportsThinking: node.supportsThinking,
      extraHeaders: { ...(node.extraHeaders || {}) },
      extraBody: node.extraBody || null,
      requiresKey: Boolean(preset?.requiresKey),
      needsAccountId: Boolean(preset?.needsAccountId),
      hasKey: keys.length > 0,
      keyCount: keys.length,
      maskedKey: maskApiKey(node.apiKey),
      ready: Boolean(node.enabled && node.baseUrl && !missingKey && !missingAccount),
      missingKey,
      missingAccount,
      isActiveWorking: this.activeWorkingNodeId === node.id && verified,
      signupUrl: preset?.signupUrl || '',
      speedHint: preset?.speedHint || '',
      freeLimits: preset?.freeLimits || '',
      suggestedModels: Array.from(new Set([...(h.liveModels || []), ...(preset?.suggestedModels || []), node.model].filter(Boolean))),
      health: {
        status: missingKey || missingAccount ? 'needs_key' : h.status,
        verified,
        verifiedAgeSec,
        verifiedLatencyMs: h.verifiedLatencyMs,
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

  exportNodesJson({ includeKeys = false } = {}) {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      nodes: this.config.nodes.map((n) => ({
        id: n.id,
        presetId: n.presetId,
        name: n.name,
        apiProtocol: n.apiProtocol || 'openai',
        authType: n.authType || 'auto',
        authHeaderName: n.authHeaderName || '',
        authQueryParam: n.authQueryParam || '',
        apiVersion: n.apiVersion || '',
        baseUrl: n.baseUrl,
        accountId: n.accountId || '',
        model: n.model,
        fallbackModels: [...(n.fallbackModels || [])],
        enabled: n.enabled,
        priority: n.priority,
        supportsTools: n.supportsTools,
        supportsVision: n.supportsVision,
        supportsThinking: n.supportsThinking,
        extraHeaders: { ...(n.extraHeaders || {}) },
        extraBody: n.extraBody || null,
        ...(includeKeys && n.apiKey ? { apiKey: n.apiKey } : {}),
      })),
    };
  }

  importNodesJson(rawInput) {
    let obj = rawInput;
    if (typeof rawInput === 'string') {
      obj = JSON.parse(rawInput);
    }
    const list = Array.isArray(obj) ? obj : Array.isArray(obj?.nodes) ? obj.nodes : (obj && obj.baseUrl ? [obj] : []);
    if (list.length === 0) {
      throw new Error('JSON не содержит серверов (ожидается массив nodes с полем baseUrl).');
    }
    let imported = 0;
    for (const item of list.slice(0, 40)) {
      if (!item || !item.baseUrl) continue;
      this.saveNode(item);
      imported++;
    }
    return { ok: true, imported, status: this.getStatus() };
  }

  getStatus() {
    this._ensureHealthRecords();
    const serializedNodes = this.config.nodes.map((n) => this._serializeNode(n));
    const readyNodes = serializedNodes.filter((n) => n.ready);
    const healthyNodes = readyNodes.filter((n) => n.health.status === 'healthy');
    const verifiedNodes = readyNodes.filter((n) => n.health.verified);
    const peakTokPerSec = serializedNodes.reduce((mx, n) => Math.max(mx, n.health.avgTokPerSec || 0), 0);

    return {
      mode: this.config.mode,
      strategy: this.config.strategy,
      firstTokenTimeoutMs: this.config.firstTokenTimeoutMs,
      idleTimeoutMs: this.config.idleTimeoutMs,
      maxFailoverAttempts: this.config.maxFailoverAttempts,
      autoFallbackLocal: this.config.autoFallbackLocal,
      seamlessMidStreamResume: this.config.seamlessMidStreamResume,
      preferVerifiedWorking: this.config.preferVerifiedWorking,
      rescueProbeOnFailure: this.config.rescueProbeOnFailure,
      autoHealthMonitor: this.config.autoHealthMonitor,
      healthCheckIntervalSec: this.config.healthCheckIntervalSec,
      activeWorkingNodeId: this.activeWorkingNodeId,
      active: this.isCloudActive(),
      readyCount: readyNodes.length,
      healthyCount: healthyNodes.length,
      verifiedCount: verifiedNodes.length,
      totalNodes: serializedNodes.length,
      peakTokPerSec,
      nodes: serializedNodes,
      presets: FREE_PROVIDER_PRESETS,
      events: this.events.slice(0, 25),
    };
  }
}

/**
 * Drop-in resilient router wrapping local OllamaClient + CloudMeshManager + LocalTurboEngine.
 */
export class ResilientClientRouter {
  constructor({ cloudMesh, localTurbo = null, getLocalClient, getLocalConnected, getLocalModelName, getLocalModelSize = null, onFailover = null }) {
    this.cloudMesh = cloudMesh;
    this.localTurbo = localTurbo;
    this.getLocalClient = getLocalClient;
    this.getLocalConnected = getLocalConnected;
    this.getLocalModelName = getLocalModelName;
    this.getLocalModelSize = getLocalModelSize;
    this.onFailover = onFailover;
    this._turnFailoverHandler = null;
  }

  setLocalTurbo(localTurbo) {
    this.localTurbo = localTurbo || null;
  }

  setTurnFailoverHandler(fn) {
    this._turnFailoverHandler = typeof fn === 'function' ? fn : null;
  }

  _emitFailover(ev) {
    if (this._turnFailoverHandler) this._turnFailoverHandler(ev);
    if (this.onFailover) this.onFailover(ev);
  }

  async chatStream(params) {
    const localClient = this.getLocalClient();
    const localConnected = Boolean(this.getLocalConnected());
    const localModelName = this.getLocalModelName ? this.getLocalModelName() : params.model;
    const localModelSize = this.getLocalModelSize ? this.getLocalModelSize() : 0;

    if (!this.cloudMesh || !this.cloudMesh.isCloudActive()) {
      if (!localClient) throw new Error('Локальная Ollama не подключена.');
      if (this.localTurbo && typeof this.localTurbo.isEnabled === 'function' && this.localTurbo.isEnabled()) {
        return await this.localTurbo.acceleratedLocalChatStream({
          params,
          localClient,
          modelSizeBytes: localModelSize,
          cloudMesh: this.cloudMesh,
          onFailover: (ev) => this._emitFailover(ev),
        });
      }
      const alloc = this.localTurbo?.resourceAllocator;
      const effectiveParams =
        alloc && alloc.config?.enabled
          ? {
              ...params,
              options: alloc.applyToOllamaOptions(params.options || {}, {
                modelName: params.model,
                modelSizeBytes: localModelSize,
              }),
              keepAlive: alloc.config.keepAlive || params.keepAlive,
            }
          : params;
      const res = await localClient.chatStream(effectiveParams);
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
      onFailover: (ev) => this._emitFailover(ev),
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
    if (this.cloudMesh && typeof this.cloudMesh.stopHealthMonitor === 'function') {
      this.cloudMesh.stopHealthMonitor();
    }
    const lc = this.getLocalClient();
    if (lc && typeof lc.destroy === 'function') lc.destroy();
  }
}
