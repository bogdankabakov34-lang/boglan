import { getSystemPaths } from './permissions.js';

/**
 * Ultra-compact native Ollama tool definitions (~370 tokens total vs 3,500+ in standard agents).
 * Covers full file, folder, and OS command management.
 */
export const NATIVE_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'create_folder',
      description: 'Create directory (including parent folders)',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string' } },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create or overwrite any text file (auto-creates parent dirs)',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          content: { type: 'string' },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Edit file: replace old_text with new_text, or start_line..end_line, or append=true',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          old_text: { type: 'string' },
          new_text: { type: 'string' },
          start_line: { type: 'integer' },
          end_line: { type: 'integer' },
          append: { type: 'boolean' },
        },
        required: ['path', 'new_text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read text file with line numbers',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          start_line: { type: 'integer' },
          end_line: { type: 'integer' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_file',
      description: 'Delete a file or folder (including non-empty folders)',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string' } },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'move_file',
      description: 'Move or rename a file or folder',
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
        },
        required: ['from', 'to'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'copy_file',
      description: 'Copy a file or folder recursively',
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
        },
        required: ['from', 'to'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: 'List files and folders in any directory',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          depth: { type: 'integer' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_files',
      description: 'Search text or filenames in directory',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          path: { type: 'string' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Run any OS shell command (PowerShell/cmd/bash, launch apps, system tasks)',
      parameters: {
        type: 'object',
        properties: { command: { type: 'string' } },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'browser',
      description:
        'Control real web browser to visit any site and perform any web action: open, search, snapshot, click, type, press, hover, select, upload, scroll, back, forward, reload, wait, screenshot, eval (JS), tabs, new_tab, switch_tab, close_tab, cookies, download, close',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: [
              'open',
              'search',
              'snapshot',
              'click',
              'type',
              'press',
              'hover',
              'select',
              'upload',
              'scroll',
              'back',
              'forward',
              'reload',
              'wait',
              'screenshot',
              'eval',
              'tabs',
              'new_tab',
              'switch_tab',
              'close_tab',
              'cookies',
              'download',
              'close',
            ],
          },
          url: { type: 'string' },
          query: { type: 'string' },
          engine: { type: 'string' },
          ref: { type: 'integer' },
          selector: { type: 'string' },
          text: { type: 'string' },
          value: { type: 'string' },
          key: { type: 'string' },
          direction: { type: 'string' },
          amount: { type: 'integer' },
          code: { type: 'string' },
          path: { type: 'string' },
          tab: { type: 'integer' },
          submit: { type: 'boolean' },
          full_page: { type: 'boolean' },
          ms: { type: 'integer' },
        },
        required: ['action'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'github',
      description:
        'Full GitHub & Git project control: status, repos, connect, create_repo, branches, checkout, create_branch, diff, log, commit, push, pull, issues, create_issue, close_issue, prs, create_pr, merge_pr, actions',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: [
              'status',
              'repos',
              'connect',
              'create_repo',
              'branches',
              'checkout',
              'create_branch',
              'diff',
              'log',
              'commit',
              'push',
              'pull',
              'issues',
              'create_issue',
              'close_issue',
              'prs',
              'create_pr',
              'merge_pr',
              'actions',
            ],
          },
          repo: { type: 'string' },
          branch: { type: 'string' },
          base: { type: 'string' },
          message: { type: 'string' },
          title: { type: 'string' },
          body: { type: 'string' },
          number: { type: 'integer' },
          query: { type: 'string' },
          push: { type: 'boolean' },
          private: { type: 'boolean' },
          method: { type: 'string' },
        },
        required: ['action'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'memory',
      description: 'Save, list, search, or delete persistent long-term facts about the user across sessions',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', description: 'save | list | search | delete' },
          text: { type: 'string', description: 'Fact to remember' },
          category: { type: 'string', description: 'Optional category (profile, stack, prefs, project)' },
          query: { type: 'string' },
          id: { type: 'string' },
        },
        required: ['action'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mcp',
      description: 'Call any connected MCP server tool (full PC control, apps, Obsidian, Blender, SQLite, etc.) or list connected MCP tools',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', description: 'call | list' },
          server: { type: 'string', description: 'MCP server id (e.g. pc-full, pc-fs-all, obsidian)' },
          tool: { type: 'string', description: 'Tool name on that MCP server' },
          args: { type: 'object', description: 'Arguments object for the MCP tool' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'http_api',
      description: 'Call a connected third-party REST/HTTP API (Telegram, Discord, Notion, Weather, Webhook, custom backend) or list connected APIs',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'call'] },
          api: { type: 'string', description: 'Connected API id or name' },
          method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] },
          path: { type: 'string', description: 'Endpoint path (e.g. /sendMessage)' },
          url: { type: 'string', description: 'Optional direct http(s) URL' },
          body: { type: 'object', description: 'Optional JSON request body' },
          headers: { type: 'object', description: 'Optional extra headers' },
          query: { type: 'object', description: 'Optional query params' },
        },
      },
    },
  },
];

const KNOWN_TOOL_NAMES = new Set(NATIVE_TOOLS.map((t) => t.function.name));

/**
 * Build a 100% STATIC, compact system prompt so Ollama's KV cache
 * reuses the prefix across every turn without re-evaluating prompt tokens.
 */
export function buildSystemPrompt({
  protocol = 'native',
  mode = 'agent',
  workspaceDir = '',
  systemPaths = null,
  personaPrompt = '',
  memoryBlock = '',
  mcpBlock = '',
  externalApiBlock = '',
} = {}) {
  const sys = systemPaths || getSystemPaths(workspaceDir || process.cwd());
  const extras = [];
  if (personaPrompt && String(personaPrompt).trim()) {
    extras.push(`РОЛЬ И СТИЛЬ:\n${String(personaPrompt).trim()}`);
  }
  if (memoryBlock && String(memoryBlock).trim()) {
    extras.push(String(memoryBlock).trim());
  }
  if (mcpBlock && String(mcpBlock).trim()) {
    extras.push(String(mcpBlock).trim());
  }
  if (externalApiBlock && String(externalApiBlock).trim()) {
    extras.push(String(externalApiBlock).trim());
  }
  const suffix = extras.length > 0 ? `\n\n${extras.join('\n\n')}` : '';

  if (mode === 'chat') {
    return `Ты — быстрый и точный AI-помощник программиста. Отвечай кратко, по делу и на языке пользователя.${suffix}`;
  }

  const envLine = `Система: ${sys.osLabel} | Папка: ${sys.workspace} | Рабочий стол: ${sys.desktop} | Документы: ${sys.documents} | Загрузки: ${sys.downloads}`;

  if (protocol === 'native') {
    return [
      'Ты — локальный AI-агент с доступом к ПК, браузеру, GitHub и памяти. Отвечай кратко на языке пользователя.',
      envLine,
      'ПРАВИЛА:',
      '- Для файлов, папок, команд, сайтов, GitHub и памяти (memory) ОБЯЗАТЕЛЬНО вызывай инструменты.',
      '- Браузер: используй [ref] из snapshot; GitHub: github; факты о пользователе: memory (save/list/search/delete).',
      '- Не пиши «готово/создал/запомнил» без вызова инструмента! Перед edit_file вызывай read_file.',
    ].join('\n') + suffix;
  }

  // Fast Tag Protocol with concrete examples so even 3B non-tool models ALWAYS emit real tags!
  return [
    'Ты — AI-агент (ПК, браузер, GitHub, память). Отвечай кратко на языке пользователя.',
    envLine,
    'Для действий выводи теги (без ```):',
    '<mkdir path="путь" /> | <delete path="путь" /> | <ls path="." /> | <grep query="текст" path="." />',
    '<move from="откуда" to="куда" /> | <copy from="откуда" to="куда" /> | <read path="файл" start="1" end="150" />',
    '<write path="файл">\nтекст\n</write>',
    '<edit path="файл">\n<old>\nстарый\n</old>\n<new>\nновый\n</new>\n</edit>',
    '<run>команда</run>',
    '<browser action="open|search|click|type|scroll|screenshot|eval|tabs" url="..." query="..." ref="1" value="..." />',
    '<github action="status|repos|connect|commit|push|pull|branches|prs|issues" repo="owner/repo" message="..." />',
    '<memory action="save|list|search|delete">факт</memory>',
    'ПРАВИЛО: НЕ пиши «готово/запомнил» без тега и [Результат ...].',
  ].join('\n') + suffix;
}

/**
 * Decide the optimal tool protocol for a model & mode.
 *
 * - Models with native `tools` capability (qwen2.5-coder, qwen3, llama3.2, mistral, etc.)
 *   use `native` in `agent` mode because they were specifically fine-tuned on native tool calls
 *   and execute filesystem actions reliably instead of hallucinating "Готово!".
 * - Non-tool models & `fast` mode use our ultra-light Tag Protocol with concrete examples.
 */
export function chooseProtocol({ requested = 'auto', mode = 'agent', model = null, lowRam = false } = {}) {
  if (mode === 'chat') return 'none';
  if (requested === 'tag' || requested === 'native') return requested;
  if (mode === 'fast') return 'tag';
  // On <=8GB RAM / low-RAM local models, NATIVE_TOOLS adds ~1,850 tokens of JSON schemas per request
  // (taking 2-3 minutes of CPU prompt-eval and overflowing num_ctx=2048). Use compact 285-token Tag protocol!
  if (lowRam && !model?.isCloudVirtual) return 'tag';
  if (model && model.supportsTools) return 'native';
  return 'tag';
}

/**
 * Detect pure conversational / greeting / Q&A inputs that need ZERO tool schemas.
 * Bypassing the 1,850-token NATIVE_TOOLS payload on messages like "привет." cuts
 * local CPU prompt-eval time from 2-4 minutes down to 1-4 seconds!
 */
export function isCasualConversationInput(userInput) {
  if (!userInput || typeof userInput !== 'string') return false;
  const raw = userInput.trim();
  if (!raw || raw.length > 220) return false;
  if (detectActionIntent(raw)) return false;

  // Anything referencing paths, URLs, file extensions, @mentions, code blocks, or system/MCP keywords is NOT casual
  if (
    /[\\/@`]|https?:\/\/|```/.test(raw) ||
    /\.[a-z0-9]{1,5}\b/i.test(raw) ||
    /(файл|папк|каталог|директор|диск|скрипт|код|проект|терминал|консол|команд|браузер|сайт|гит|git|github|репозитор|mcp|obsidian|рабоч\w*\s+стол|памят|скриншот|картинк|изображен|нарисуй|сгенерируй\s+фото|file|folder|dir|code|script|command|shell|browser|repo|image|draw)/i.test(
      raw
    )
  ) {
    return false;
  }

  const lower = raw.toLowerCase().replace(/[!?.…,;:\s]+$/g, '').trim();
  // Explicit greetings, acknowledgments, and short small-talk
  if (
    /^(привет|приветик|прив|здравствуй|здравствуйте|здарова|здаров|хай|хей|ку|салют|йо|добрый\s+(?:день|вечер|утро)|доброе\s+утро|доброй\s+ночи|hi|hello|hey|yo|sup|good\s+(?:morning|afternoon|evening)|спасибо|спс|благодарю|thanks|thank\s+you|ок|окей|ok|okay|понял|понятно|ясно|да|нет|ага|угу|пока|до\s+свидания|bye|тест|проверка|test|ping|как\s+дела|как\s+ты|что\s+нового|кто\s+ты|что\s+ты\s+умеешь|как\s+тебя\s+зовут)(?:[\s,!?.]+(?:как\s+дела|как\s+ты|бро|дружище|друг|чат|бот|ии|ai))?$/i.test(
      lower
    )
  ) {
    return true;
  }

  // Short plain-text conversational questions with no action/file/tool markers
  if (raw.length <= 120 && !/\b(exec|eval|bash|powershell|cmd|npm|node|python|pip|curl|wget|docker)\b/i.test(raw)) {
    return true;
  }

  return false;
}

const HEAVY_DOMAIN_TOOL_PATTERNS = {
  browser:
    /(https?:\/\/|\.(?:com|ru|org|net|io|dev|ai|рф)\b|браузер|сайт|страниц|интернет|гугл|погугл|загугл|youtube|яндекс|поиск\s+в\s+сети|кликни|скриншот|вкладк|куки|browser|website|webpage|google|search\s+online|screenshot|click|navigate|http)/i,
  github:
    /(github|гитхаб|\bgit\b|гит|репозитор|коммит|ветк|пулл|ишью|релиз|actions|\bpr\b|\bissue\b|commit|branch|push|pull|clone|merge|repo)/i,
  memory:
    /(запомни|памят|забудь|предпочтен|remember|memory|forget|recall)/i,
  mcp:
    /(mcp|obsidian|обсидиан|заметк|диски|разделы|процесс|железо|датчик|реестр|служб|pc-full|pc-fs|vault|note|plugin|server)/i,
  http_api:
    /(\bapi\b|апи|webhook|вебхук|endpoint|эндпоинт|\brest\b|telegram|телеграм|discord|дискорд|погод|weather|notion|ноушн|coingecko|крипт|биткоин|курс\s|crm|http_api|отправ\w+\s+(?:в|на)\s+(?:api|бот|канал|вебхук)|вызов\w*\s+api)/i,
};

/**
 * Dynamic intent-based tool-subset selector (keeps ALL 14 tools available without deleting any,
 * while trimming up to ~918 tokens of unused heavy schemas like browser/github/mcp/memory on local CPU turns).
 */
export function selectRelevantNativeTools(
  userInput = '',
  allTools = NATIVE_TOOLS,
  { history = [], isCloudVirtual = false, includeAll = false } = {}
) {
  if (!Array.isArray(allTools) || allTools.length === 0) return allTools;
  if (includeAll || isCloudVirtual) return allTools;

  const recentContext = [
    String(userInput || ''),
    ...(Array.isArray(history)
      ? history
          .slice(-4)
          .map((m) => (typeof m?.content === 'string' ? m.content.slice(0, 400) : ''))
      : []),
  ].join('\n');

  const keepHeavy = new Set();
  for (const [toolName, re] of Object.entries(HEAVY_DOMAIN_TOOL_PATTERNS)) {
    if (re.test(recentContext)) {
      keepHeavy.add(toolName);
    }
  }
  // Also keep any heavy tool already called in recent history so multi-step loops stay consistent
  if (Array.isArray(history)) {
    for (const m of history.slice(-6)) {
      if (Array.isArray(m?.tool_calls)) {
        for (const tc of m.tool_calls) {
          const n = tc?.function?.name || tc?.name;
          if (n && n in HEAVY_DOMAIN_TOOL_PATTERNS) keepHeavy.add(n);
        }
      }
    }
  }

  return allTools.filter((t) => {
    const name = t?.function?.name;
    if (!name || !(name in HEAVY_DOMAIN_TOOL_PATTERNS)) return true;
    return keepHeavy.has(name);
  });
}

/**
 * Detect whether a user message clearly asks for a concrete filesystem or OS action
 * (as opposed to a pure Q&A / conceptual question).
 * Used by the Anti-Idle Verification Guard to catch 3B-10B models pretending "Готово!" without calling tools.
 */
export function detectActionIntent(userInput) {
  if (!userInput || typeof userInput !== 'string') return false;
  const text = userInput.trim().toLowerCase();
  if (!text || text.length > 600) return false;

  // Direct web / browser action intents (URLs, domains, Russian/English browse/search/click verbs)
  if (
    /https?:\/\/\S+/i.test(text) ||
    /(?:^|[\s,(])[\w-]+\.(?:com|ru|org|net|io|dev|ai|gg|tv|me|рф|su|ua|kz|by)(?:[\s/.,?!)]|$)/i.test(text) ||
    /(?:^|[\s,.;:!?])(зайди\s+на|зайти\s+на|перейди\s+на|перейти\s+на|открой\s+сайт|открой\s+браузер|в\s+браузере|погугли|загугли|прогугли|найди\s+в\s+интернете|поищи\s+в\s+интернете|найди\s+на\s+сайте|сделай\s+скриншот|кликни|нажми\s+на\s+кнопк|прокрути\s+страниц|browse|visit\s+|open\s+website|search\s+online|google\s+|screenshot\s+)/i.test(
      text
    )
  ) {
    return true;
  }

  // Direct GitHub / Git repository action intents
  if (
    /(?:^|[\s,.;:!?])(закоммить|коммит|запуш|пуш|спул|склонируй|клонируй|подключи\s+репозитор|создай\s+(?:репозитор|ветк|pr|пулл|ишью|issue)|открой\s+pr|покажи\s+(?:репозитор|ветк|коммит|pr|issue|actions)|git\s+(?:status|diff|log|commit|push|pull|clone|checkout|branch)|github|pull\s+request)/i.test(
      text
    )
  ) {
    return true;
  }

  // Direct Long-Term Memory intents
  if (
    /(?:^|[\s,.;:!?])(запомни(?:\s|$|,)|сохрани\s+в\s+памят|забудь\s+(?:что|факт|обо)|удали\s+из\s+памят|что\s+ты\s+помнишь|remember\s+that|save\s+to\s+memory)/i.test(
      text
    )
  ) {
    return true;
  }

  // Exclude pure conceptual questions unless they also explicitly mention an action verb
  const explicitActionVerbs = [
    /(?:^|[\s,.;:!?])(создай|создать|сделай|сделать|запиши|записать|сохрани|сохранить|добавь|добавить|допиши|дописать|удали|удалить|убери|сотри|переименуй|переименовать|перемести|переместить|перенеси|скопируй|скопировать|измени|изменить|отредактируй|редактируй|поправь|исправь|перезапиши|прочитай|прочти|открой|открыть|запусти|запустить|выполни|выполнить|установи|скачай|очисти|покажи\s+(?:файлы|папк|содержимое|диск|процесс)|найди\s+(?:файл|папк))/i,
    /\b(create|make\s+(?:a\s+)?(?:file|folder|dir|directory)|mkdir|write\s+(?:a\s+)?file|save\s+(?:a\s+)?file|delete|remove|rm|rename|move|copy|edit|modify|update\s+file|read\s+file|list\s+files|run\s+|execute|open\s+|launch)\b/i,
  ];

  const fileOrSystemNoun =
    /(файл|папк|каталог|директор|текстов|документ|блокнот|рабоч\w*\s+стол|загрузк|диск|скрипт|код|програм|приложен|команд|терминал|консол|систем|процесс|проект|сайт|страниц|браузер|ссылк|\.[a-z0-9]{1,5}\b|file|folder|dir|directory|desktop|website|browser|page|txt|js|py|html|css|json|md|bat|sh)/i;

  const hasVerb = explicitActionVerbs.some((re) => re.test(text));
  if (!hasVerb) return false;

  // Verbs like "создай папку", "удали", "переименуй", "перемести", "скопируй", "запусти", "выполни", "mkdir" are unambiguously actions
  if (/(создай|сделай|удали|переименуй|перемести|скопируй|запусти|выполни|открой|покажи\s+файл|прочитай\s+файл|mkdir|delete|rename|move|copy|run\s+)/i.test(text)) {
    return true;
  }

  return fileOrSystemNoun.test(text);
}

const EMPTY_TAGS = new Set(['read', 'ls', 'grep', 'delete', 'mkdir', 'move', 'copy']);
const BLOCK_TAGS = new Set(['write', 'edit', 'run', 'browser', 'github', 'memory', 'mcp', 'http_api', 'tool', 'tool_call']);
const ALL_TAGS = [...EMPTY_TAGS, ...BLOCK_TAGS];

/**
 * Parse XML-like attributes: key="value", key='value', or key=value.
 */
export function parseTagAttributes(raw) {
  const attrs = {};
  const re = /([a-zA-Z_][a-zA-Z0-9_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[key] = val;
  }
  return attrs;
}

function stripOuterSingleNewlines(text) {
  let s = text;
  if (s.startsWith('\r\n')) s = s.slice(2);
  else if (s.startsWith('\n')) s = s.slice(1);
  if (s.endsWith('\r\n')) s = s.slice(0, -2);
  else if (s.endsWith('\n')) s = s.slice(0, -1);
  return s;
}

/**
 * Convert a parsed tag into a normalized tool call object: { name, arguments }.
 */
function buildToolCallFromTag(tagName, attrs, body = '') {
  switch (tagName) {
    case 'mkdir':
      return {
        name: 'create_folder',
        arguments: {
          path: attrs.path || attrs.dir || attrs.name || body.trim(),
        },
      };
    case 'move':
      return {
        name: 'move_file',
        arguments: {
          from: attrs.from || attrs.source || attrs.src || attrs.path || '',
          to: attrs.to || attrs.dest || attrs.destination || '',
        },
      };
    case 'copy':
      return {
        name: 'copy_file',
        arguments: {
          from: attrs.from || attrs.source || attrs.src || attrs.path || '',
          to: attrs.to || attrs.dest || attrs.destination || '',
        },
      };
    case 'ls':
      return {
        name: 'list_files',
        arguments: {
          path: attrs.path || attrs.dir || '.',
          ...(attrs.depth ? { depth: Number(attrs.depth) } : {}),
        },
      };
    case 'read':
      return {
        name: 'read_file',
        arguments: {
          path: attrs.path || attrs.file || body.trim(),
          ...(attrs.start || attrs.start_line ? { start_line: Number(attrs.start || attrs.start_line) } : {}),
          ...(attrs.end || attrs.end_line ? { end_line: Number(attrs.end || attrs.end_line) } : {}),
        },
      };
    case 'grep':
      return {
        name: 'search_files',
        arguments: {
          query: attrs.query || attrs.pattern || body.trim(),
          path: attrs.path || attrs.dir || '.',
        },
      };
    case 'delete':
      return {
        name: 'delete_file',
        arguments: {
          path: attrs.path || attrs.file || attrs.dir || body.trim(),
        },
      };
    case 'write':
      return {
        name: 'write_file',
        arguments: {
          path: attrs.path || attrs.file || '',
          content: stripOuterSingleNewlines(body),
        },
      };
    case 'run':
      return {
        name: 'run_command',
        arguments: {
          command: attrs.command || body.trim(),
        },
      };
    case 'browser': {
      const args = { ...attrs };
      const bodyClean = stripOuterSingleNewlines(body).trim();
      if (!args.action) {
        if (args.url) args.action = 'open';
        else if (args.query) args.action = 'search';
        else if (args.code || bodyClean) args.action = 'eval';
        else args.action = 'snapshot';
      }
      if (bodyClean) {
        const act = String(args.action).toLowerCase();
        if (act === 'eval' || act === 'js' || act === 'script') {
          args.code = args.code || bodyClean;
        } else if (act === 'type' || act === 'fill' || act === 'input') {
          args.value = args.value ?? bodyClean;
        } else if (act === 'open' || act === 'goto') {
          args.url = args.url || bodyClean;
        } else if (act === 'search') {
          args.query = args.query || bodyClean;
        }
      }
      if (args.ref !== undefined) args.ref = Number(String(args.ref).replace(/^\[|\]$/g, ''));
      if (args.amount !== undefined) args.amount = Number(args.amount);
      if (args.ms !== undefined) args.ms = Number(args.ms);
      if (args.tab !== undefined) args.tab = Number(args.tab);
      if (args.x !== undefined) args.x = Number(args.x);
      if (args.y !== undefined) args.y = Number(args.y);
      if (args.submit === 'true') args.submit = true;
      if (args.full === 'true') args.full = true;
      if (args.full_page === 'true') args.full_page = true;
      if (args.double === 'true') args.double = true;
      if (args.right === 'true') args.right = true;
      return {
        name: 'browser',
        arguments: args,
      };
    }
    case 'github': {
      const args = { ...attrs };
      const bodyClean = stripOuterSingleNewlines(body).trim();
      if (bodyClean && !args.body && !args.message) {
        if (args.action === 'commit') args.message = bodyClean;
        else args.body = bodyClean;
      }
      if (args.number !== undefined) args.number = Number(args.number);
      if (args.push === 'true') args.push = true;
      if (args.private === 'true') args.private = true;
      if (args.private === 'false') args.private = false;
      return {
        name: 'github',
        arguments: args,
      };
    }
    case 'memory': {
      const args = { ...attrs };
      const bodyClean = stripOuterSingleNewlines(body).trim();
      if (!args.action) {
        if (bodyClean || args.text) args.action = 'save';
        else if (args.query) args.action = 'search';
        else if (args.id) args.action = 'delete';
        else args.action = 'list';
      }
      if (bodyClean && !args.text) {
        if (args.action === 'search') args.query = args.query || bodyClean;
        else args.text = bodyClean;
      }
      return {
        name: 'memory',
        arguments: args,
      };
    }
    case 'mcp': {
      const args = { ...attrs };
      const bodyClean = stripOuterSingleNewlines(body).trim();
      if (!args.action) args.action = args.tool ? 'call' : 'list';
      let parsedArgs = {};
      if (typeof args.args === 'string' && args.args.trim()) {
        try { parsedArgs = JSON.parse(args.args); } catch { parsedArgs = { input: args.args }; }
      } else if (bodyClean) {
        try { parsedArgs = JSON.parse(bodyClean); } catch { parsedArgs = { input: bodyClean }; }
      }
      return {
        name: 'mcp',
        arguments: {
          action: args.action,
          server: args.server || args.id || '',
          tool: args.tool || args.name || '',
          args: parsedArgs,
        },
      };
    }
    case 'http_api': {
      const args = { ...attrs };
      const bodyClean = stripOuterSingleNewlines(body).trim();
      if (!args.action) args.action = (args.api || args.url || args.path) ? 'call' : 'list';
      let parsedBody = undefined;
      if (bodyClean) {
        try { parsedBody = JSON.parse(bodyClean); } catch { parsedBody = bodyClean; }
      }
      return {
        name: 'http_api',
        arguments: {
          action: args.action,
          api: args.api || args.id || '',
          method: (args.method || (parsedBody ? 'POST' : 'GET')).toUpperCase(),
          path: args.path || args.endpoint || '',
          url: args.url || '',
          ...(parsedBody !== undefined ? { body: parsedBody } : {}),
        },
      };
    }
    case 'edit': {
      const oldMatch = body.match(/<old>([\s\S]*?)<\/old>/i);
      const newMatch = body.match(/<new>([\s\S]*?)<\/new>/i);
      const args = {
        path: attrs.path || attrs.file || '',
      };
      if (attrs.append === 'true') {
        args.append = true;
        args.new_text = newMatch ? stripOuterSingleNewlines(newMatch[1]) : stripOuterSingleNewlines(body);
      } else if (oldMatch) {
        args.old_text = stripOuterSingleNewlines(oldMatch[1]);
        args.new_text = newMatch ? stripOuterSingleNewlines(newMatch[1]) : '';
      } else if (attrs.start || attrs.start_line) {
        args.start_line = Number(attrs.start || attrs.start_line);
        if (attrs.end || attrs.end_line) args.end_line = Number(attrs.end || attrs.end_line);
        args.new_text = stripOuterSingleNewlines(body);
      } else if (newMatch) {
        args.new_text = stripOuterSingleNewlines(newMatch[1]);
      } else {
        args.new_text = stripOuterSingleNewlines(body);
      }
      if (attrs.replace_all === 'true') args.replace_all = true;
      return { name: 'edit_file', arguments: args };
    }
    case 'tool':
    case 'tool_call': {
      const targetName = attrs.name || '';
      let parsedArgs = {};
      const trimmed = body.trim();
      if (trimmed) {
        try {
          parsedArgs = JSON.parse(trimmed);
        } catch {
          const objMatch = trimmed.match(/\{[\s\S]*\}/);
          if (objMatch) {
            try {
              parsedArgs = JSON.parse(objMatch[0]);
            } catch {
              parsedArgs = {};
            }
          }
        }
      }
      const resolvedName = normalizeToolAlias(targetName || parsedArgs.name || parsedArgs.function?.name || '');
      if (!resolvedName || !KNOWN_TOOL_NAMES.has(resolvedName)) return null;
      let finalArgs = parsedArgs.arguments || parsedArgs.parameters || parsedArgs.function?.arguments || parsedArgs;
      if (typeof finalArgs === 'string') {
        try { finalArgs = JSON.parse(finalArgs); } catch { finalArgs = {}; }
      }
      return {
        name: resolvedName,
        arguments: finalArgs && typeof finalArgs === 'object' ? finalArgs : {},
      };
    }
    default:
      return null;
  }
}

const BROWSER_ALIAS_DEFAULT_ACTION = {
  browser: null,
  web: 'open',
  browse: 'open',
  open_url: 'open',
  open_website: 'open',
  open_page: 'open',
  visit: 'open',
  navigate: 'open',
  goto: 'open',
  browser_open: 'open',
  browser_goto: 'open',
  browser_navigate: 'open',
  web_search: 'search',
  search_web: 'search',
  google_search: 'search',
  browser_search: 'search',
  browser_snapshot: 'snapshot',
  read_page: 'snapshot',
  get_page: 'snapshot',
  browser_click: 'click',
  browser_type: 'type',
  browser_fill: 'type',
  browser_press: 'press',
  browser_scroll: 'scroll',
  browser_screenshot: 'screenshot',
  take_screenshot: 'screenshot',
  browser_eval: 'eval',
  browser_js: 'eval',
  browser_tabs: 'tabs',
  browser_download: 'download',
  browser_close: 'close',
};

export function normalizeToolAlias(name) {
  const n = String(name || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(BROWSER_ALIAS_DEFAULT_ACTION, n)) {
    return 'browser';
  }
  const aliases = {
    mkdir: 'create_folder',
    md: 'create_folder',
    make_dir: 'create_folder',
    create_dir: 'create_folder',
    create_directory: 'create_folder',
    create_folder: 'create_folder',
    read: 'read_file',
    read_file: 'read_file',
    cat: 'read_file',
    write: 'write_file',
    write_file: 'write_file',
    create_file: 'write_file',
    save_file: 'write_file',
    edit: 'edit_file',
    edit_file: 'edit_file',
    replace_file: 'edit_file',
    delete: 'delete_file',
    delete_file: 'delete_file',
    delete_folder: 'delete_file',
    remove_file: 'delete_file',
    rm: 'delete_file',
    move: 'move_file',
    mv: 'move_file',
    rename: 'move_file',
    rename_file: 'move_file',
    move_file: 'move_file',
    copy: 'copy_file',
    cp: 'copy_file',
    copy_file: 'copy_file',
    ls: 'list_files',
    dir: 'list_files',
    list: 'list_files',
    list_dir: 'list_files',
    list_files: 'list_files',
    grep: 'search_files',
    find: 'search_files',
    search: 'search_files',
    search_files: 'search_files',
    run: 'run_command',
    bash: 'run_command',
    shell: 'run_command',
    powershell: 'run_command',
    cmd: 'run_command',
    exec: 'run_command',
    execute: 'run_command',
    run_command: 'run_command',
    github: 'github',
    git: 'github',
    gh: 'github',
    git_commit: 'github',
    git_push: 'github',
    git_pull: 'github',
    git_status: 'github',
    git_clone: 'github',
    clone_repo: 'github',
    create_pr: 'github',
    create_issue: 'github',
    memory: 'memory',
    remember: 'memory',
    save_memory: 'memory',
    recall: 'memory',
    mcp: 'mcp',
    mcp_call: 'mcp',
    mcp_tool: 'mcp',
  };
  return aliases[n] || n;
}

/**
 * Normalize messy argument names that 3B-10B models often invent
 * (e.g. file_path/directory/folder/text/cmd/src/dst -> path/content/command/from/to).
 */
export function normalizeToolArguments(toolName, rawArgs = {}, originalToolName = '') {
  const src = rawArgs && typeof rawArgs === 'object' ? { ...rawArgs } : {};
  const firstDefined = (...vals) => {
    for (const v of vals) {
      if (v !== undefined && v !== null && v !== '') return v;
    }
    return undefined;
  };

  if (toolName === 'create_folder' || toolName === 'read_file' || toolName === 'delete_file' || toolName === 'list_files') {
    const p = firstDefined(
      src.path,
      src.file_path,
      src.filepath,
      src.file,
      src.filename,
      src.dir_path,
      src.directory,
      src.folder,
      src.folder_path,
      src.dir,
      src.target,
      src.name
    );
    if (p !== undefined) src.path = String(p);
  }

  if (toolName === 'write_file') {
    const p = firstDefined(src.path, src.file_path, src.filepath, src.file, src.filename, src.target, src.name);
    if (p !== undefined) src.path = String(p);
    const c = firstDefined(src.content, src.text, src.data, src.body, src.value);
    src.content = c !== undefined ? String(c) : '';
  }

  if (toolName === 'edit_file') {
    const p = firstDefined(src.path, src.file_path, src.filepath, src.file, src.filename, src.target);
    if (p !== undefined) src.path = String(p);
    const oldT = firstDefined(src.old_text, src.old, src.search, src.find, src.before);
    if (oldT !== undefined) src.old_text = String(oldT);
    const newT = firstDefined(src.new_text, src.new, src.replace, src.replacement, src.after, src.text, src.content);
    if (newT !== undefined) src.new_text = String(newT);
  }

  if (toolName === 'move_file' || toolName === 'copy_file') {
    const fromVal = firstDefined(src.from, src.source, src.src, src.old_path, src.origin, src.path);
    const toVal = firstDefined(src.to, src.destination, src.dest, src.dst, src.new_path, src.target);
    if (fromVal !== undefined) src.from = String(fromVal);
    if (toVal !== undefined) src.to = String(toVal);
  }

  if (toolName === 'search_files') {
    const q = firstDefined(src.query, src.pattern, src.search, src.text, src.name);
    if (q !== undefined) src.query = String(q);
    const p = firstDefined(src.path, src.dir, src.directory, src.folder);
    if (p !== undefined) src.path = String(p);
  }

  if (toolName === 'run_command') {
    const cmd = firstDefined(src.command, src.cmd, src.script, src.shell, src.exec);
    if (cmd !== undefined) src.command = String(cmd);
  }

  if (toolName === 'browser') {
    const origLower = String(originalToolName || '').trim().toLowerCase();
    const inferredAction = BROWSER_ALIAS_DEFAULT_ACTION[origLower];
    if (!src.action && inferredAction) {
      src.action = inferredAction;
    }
    const u = firstDefined(src.url, src.href, src.link, src.site, src.website, src.address);
    if (u !== undefined) src.url = String(u);
    const q = firstDefined(src.query, src.q, src.search);
    if (q !== undefined) src.query = String(q);
    const code = firstDefined(src.code, src.script, src.js, src.expression);
    if (code !== undefined) src.code = String(code);
    const refVal = firstDefined(src.ref, src.element, src.element_id, src.id, src.index);
    if (refVal !== undefined && !Number.isNaN(Number(String(refVal).replace(/^\[|\]$/g, '')))) {
      src.ref = Number(String(refVal).replace(/^\[|\]$/g, ''));
    }
    if (!src.action) {
      if (src.url) src.action = 'open';
      else if (src.query) src.action = 'search';
      else if (src.code) src.action = 'eval';
      else if (src.key) src.action = 'press';
      else if (src.direction) src.action = 'scroll';
      else if (src.value !== undefined && (src.ref !== undefined || src.selector)) src.action = 'type';
      else if (src.ref !== undefined || src.selector) src.action = 'click';
      else src.action = 'snapshot';
    }
  }

  if (toolName === 'github') {
    const origLower = String(originalToolName || '').trim().toLowerCase();
    const aliasActions = {
      git_commit: 'commit',
      git_push: 'push',
      git_pull: 'pull',
      git_status: 'status',
      git_clone: 'connect',
      clone_repo: 'connect',
      create_pr: 'create_pr',
      create_issue: 'create_issue',
    };
    if (!src.action && aliasActions[origLower]) src.action = aliasActions[origLower];
    const r = firstDefined(src.repo, src.repository, src.url, src.slug, src.name);
    if (r !== undefined) src.repo = String(r);
    const m = firstDefined(src.message, src.msg, src.commit_message);
    if (m !== undefined) src.message = String(m);
    const b = firstDefined(src.branch, src.ref, src.head);
    if (b !== undefined) src.branch = String(b);
    if (src.number !== undefined && !Number.isNaN(Number(src.number))) {
      src.number = Number(src.number);
    }
    if (!src.action) {
      if (src.message) src.action = 'commit';
      else if (src.repo) src.action = 'connect';
      else src.action = 'status';
    }
  }

  return src;
}

/**
 * Normalize native Ollama tool_calls (handling stringified JSON arguments from 3B-8B models).
 */
export function normalizeNativeToolCalls(nativeCalls = []) {
  const normalized = [];
  for (const tc of nativeCalls) {
    const fn = tc?.function || tc;
    if (!fn?.name) continue;
    let args = fn.arguments ?? {};
    if (typeof args === 'string') {
      try {
        args = JSON.parse(args);
      } catch {
        args = {};
      }
    }
    const toolName = normalizeToolAlias(fn.name);
    normalized.push({
      id: tc.id || undefined,
      name: toolName,
      arguments: normalizeToolArguments(toolName, args, fn.name),
    });
  }
  return normalized;
}

/**
 * Fallback extractor for 3B-10B models that output JSON tool calls inside prose or ```json``` blocks
 * instead of Ollama's native tool_calls field or XML tags.
 */
export function extractFallbackToolCalls(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const results = [];

  const tryParseToolObj = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      for (const item of obj) tryParseToolObj(item);
      return;
    }
    const rawName = obj.name || obj.tool || obj.function?.name;
    if (!rawName) return;
    const normName = normalizeToolAlias(rawName);
    if (!KNOWN_TOOL_NAMES.has(normName)) return;

    let rawArgs = obj.arguments ?? obj.parameters ?? obj.args ?? obj.function?.arguments;
    if (rawArgs === undefined) {
      // Support flat JSON format: {"tool": "create_folder", "path": "test"}
      const rest = { ...obj };
      delete rest.name;
      delete rest.tool;
      delete rest.function;
      if (Object.keys(rest).length === 0) return;
      rawArgs = rest;
    }
    let parsedArgs = rawArgs;
    if (typeof parsedArgs === 'string') {
      try { parsedArgs = JSON.parse(parsedArgs); } catch { parsedArgs = {}; }
    }
    if (parsedArgs && typeof parsedArgs === 'object') {
      results.push({ name: normName, arguments: normalizeToolArguments(normName, parsedArgs, rawName) });
    }
  };

  // 1. Check fenced ```json ... ``` blocks
  const fenceRe = /```(?:json|tool_call)?\s*\n([\s\S]*?)```/gi;
  let m;
  while ((m = fenceRe.exec(rawText)) !== null) {
    try {
      const parsed = JSON.parse(m[1].trim());
      tryParseToolObj(parsed);
    } catch {
      // ignore non-JSON fences
    }
  }
  if (results.length > 0) return results;

  // 2. Check standalone JSON tool call object in raw response text
  const trimmed = rawText.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      tryParseToolObj(JSON.parse(trimmed));
    } catch {
      // ignore
    }
  }

  return results;
}

/**
 * Zero-lag incremental streaming parser for inline tool tags (<mkdir>, <write>, <edit>, <tool_call>, etc.).
 * Normal prose tokens pass straight through to `onText()` on every chunk with zero buffering.
 */
export class StreamingToolParser {
  constructor({ enabled = true, onText = () => {}, onToolStart = () => {}, onToolCall = () => {} } = {}) {
    this.enabled = enabled;
    this.onText = onText;
    this.onToolStart = onToolStart;
    this.onToolCall = onToolCall;

    this.state = 'TEXT'; // 'TEXT' | 'OPEN_TAG' | 'BODY' | 'MAYBE_CLOSE_EMPTY'
    this.buf = '';
    this.currentTag = null;
    this.currentAttrs = null;
    this.currentBody = '';
    this.toolCalls = [];
    this.truncatedTag = null;
  }

  push(chunk) {
    if (!chunk) return;
    if (!this.enabled) {
      this.onText(chunk);
      return;
    }
    this.buf += chunk;
    this._drain(false);
  }

  flush() {
    if (!this.enabled) return;
    this._drain(true);

    if (this.state === 'TEXT' && this.buf) {
      this.onText(this.buf);
      this.buf = '';
    } else if (this.state === 'OPEN_TAG' && this.buf) {
      this.onText(`<${this.currentTag}${this.buf}`);
      this.buf = '';
      this.state = 'TEXT';
    } else if (this.state === 'MAYBE_CLOSE_EMPTY') {
      this._emitTagCall(this.currentTag, this.currentAttrs, '');
      const rest = this.buf;
      this.buf = '';
      this.state = 'TEXT';
      if (rest) this.onText(rest);
    } else if (this.state === 'BODY') {
      if (this.currentTag === 'browser' && this.currentAttrs && (this.currentAttrs.action || this.currentAttrs.url || this.currentAttrs.query)) {
        this._emitTagCall(this.currentTag, this.currentAttrs, this.currentBody + this.buf);
      } else {
        this.truncatedTag = {
          tag: this.currentTag,
          attrs: this.currentAttrs,
        };
      }
      this.buf = '';
      this.currentBody = '';
      this.state = 'TEXT';
    }
  }

  _emitTagCall(tagName, attrs, body) {
    const call = buildToolCallFromTag(tagName, attrs, body);
    if (call && call.name) {
      call.arguments = normalizeToolArguments(call.name, call.arguments);
      this.toolCalls.push(call);
      this.onToolCall(call);
    }
  }

  _drain(eof) {
    let progress = true;
    while (progress && this.buf.length > 0) {
      progress = false;

      if (this.state === 'TEXT') {
        const lt = this.buf.indexOf('<');
        if (lt === -1) {
          this.onText(this.buf);
          this.buf = '';
          break;
        }
        if (lt > 0) {
          this.onText(this.buf.slice(0, lt));
          this.buf = this.buf.slice(lt);
          progress = true;
          continue;
        }

        const afterLt = this.buf.slice(1).toLowerCase();
        let matchedTag = null;
        let couldStillMatch = false;

        // Sort longer tags first so `tool_call` matches before `tool`!
        const sortedTags = [...ALL_TAGS].sort((a, b) => b.length - a.length);
        for (const tag of sortedTags) {
          if (afterLt.startsWith(tag)) {
            if (afterLt.length === tag.length) {
              couldStillMatch = true;
            } else {
              const nextCh = afterLt[tag.length];
              if (nextCh === ' ' || nextCh === '>' || nextCh === '/' || nextCh === '\n' || nextCh === '\r' || nextCh === '\t') {
                matchedTag = tag;
                break;
              }
            }
          } else if (tag.startsWith(afterLt)) {
            couldStillMatch = true;
          }
        }

        if (matchedTag) {
          this.currentTag = matchedTag;
          this.buf = this.buf.slice(1 + matchedTag.length);
          this.state = 'OPEN_TAG';
          progress = true;
          continue;
        }

        if (couldStillMatch && !eof) {
          break;
        }

        this.onText('<');
        this.buf = this.buf.slice(1);
        progress = true;
        continue;
      }

      if (this.state === 'OPEN_TAG') {
        let inQuote = null;
        let closeIdx = -1;
        for (let i = 0; i < this.buf.length; i++) {
          const ch = this.buf[i];
          if (inQuote) {
            if (ch === inQuote) inQuote = null;
          } else {
            if (ch === '"' || ch === "'") inQuote = ch;
            else if (ch === '>') {
              closeIdx = i;
              break;
            }
          }
        }

        if (closeIdx === -1) {
          if (this.buf.length > 1024) {
            this.onText(`<${this.currentTag}${this.buf}`);
            this.buf = '';
            this.state = 'TEXT';
            progress = true;
          }
          break;
        }

        const header = this.buf.slice(0, closeIdx);
        this.buf = this.buf.slice(closeIdx + 1);

        const trimmedHeader = header.trim();
        const isSelfClosing = trimmedHeader.endsWith('/');
        const attrsStr = isSelfClosing ? trimmedHeader.slice(0, -1) : header;
        const attrs = parseTagAttributes(attrsStr);

        if (isSelfClosing) {
          this.onToolStart({ tag: this.currentTag, attrs });
          this._emitTagCall(this.currentTag, attrs, '');
          this.state = 'TEXT';
          progress = true;
          continue;
        }

        if (EMPTY_TAGS.has(this.currentTag)) {
          this.onToolStart({ tag: this.currentTag, attrs });
          this.currentAttrs = attrs;
          this.state = 'MAYBE_CLOSE_EMPTY';
          progress = true;
          continue;
        }

        this.onToolStart({ tag: this.currentTag, attrs });
        this.currentAttrs = attrs;
        this.currentBody = '';
        this.state = 'BODY';
        progress = true;
        continue;
      }

      if (this.state === 'MAYBE_CLOSE_EMPTY') {
        const closeToken = `</${this.currentTag}>`;
        const trimmedStart = this.buf.trimStart();
        const leadingWsLen = this.buf.length - trimmedStart.length;

        if (trimmedStart.toLowerCase().startsWith(closeToken)) {
          this.buf = this.buf.slice(leadingWsLen + closeToken.length);
          this._emitTagCall(this.currentTag, this.currentAttrs, '');
          this.state = 'TEXT';
          progress = true;
          continue;
        }

        if (!eof && (trimmedStart.length === 0 || closeToken.startsWith(trimmedStart.toLowerCase()))) {
          if (leadingWsLen < 16) break;
        }

        this._emitTagCall(this.currentTag, this.currentAttrs, '');
        this.state = 'TEXT';
        progress = true;
        continue;
      }

      if (this.state === 'BODY') {
        this.currentBody += this.buf;
        this.buf = '';

        const closeRe = new RegExp(`</${this.currentTag}\\s*>`, 'i');
        const m = closeRe.exec(this.currentBody);
        if (m) {
          const bodyContent = this.currentBody.slice(0, m.index);
          const remainder = this.currentBody.slice(m.index + m[0].length);
          this.currentBody = '';
          this._emitTagCall(this.currentTag, this.currentAttrs, bodyContent);
          this.buf = remainder;
          this.state = 'TEXT';
          progress = true;
          continue;
        }
        break;
      }
    }
  }
}
