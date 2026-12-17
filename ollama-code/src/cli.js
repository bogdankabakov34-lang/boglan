import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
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
import { processDiskFile } from './attachments.js';
import { MODEL_LIBRARY, shouldShowContextMemoryWarning } from './models-catalog.js';
import { VoiceManager } from './voice.js';
import { AppStorage } from './storage.js';
import { SystemTelemetry } from './telemetry.js';
import { McpManager } from './mcp.js';
import { CLOUD_MODES, FREE_PROVIDER_PRESETS, CloudMeshManager, ResilientClientRouter, parseAiApiSnippet } from './cloud-mesh.js';
import { LocalTurboEngine, RECOMMENDED_8GB_10B_MODELS } from './local-turbo.js';
import { ExternalApiManager } from './external-apis.js';
import { ResourceAllocator } from './resource-allocator.js';
import { openInBrowser, startWebServer } from './web-server.js';
import {
  LinePrompt,
  Spinner,
  StreamingMarkdownRenderer,
  THEMES,
  c,
  getTheme,
  hr,
  paint,
  renderAssistantHeader,
  renderBanner,
  renderBenchmarkTable,
  renderContextGauge,
  renderDiff,
  renderModelsList,
  renderPanel,
  renderPermissionDialog,
  renderPromptFrame,
  renderTelemetry,
  renderToolStatusLine,
  setTheme,
} from './ui.js';

const VERSION = '1.10.0';

const SLASH_COMMANDS = [
  '/help',
  '/api',
  '/cloud',
  '/turbo',
  '/web',
  '/jarvis',
  '/voice',
  '/memory',
  '/persona',
  '/stats',
  '/unload',
  '/browser',
  '/github',
  '/attach',
  '/file',
  '/img',
  '/model',
  '/models',
  '/pull',
  '/perm',
  '/mcp',
  '/dir',
  '/undo',
  '/diff',
  '/ctx',
  '/mode',
  '/protocol',
  '/think',
  '/theme',
  '/donate',
  '/bench',
  '/compact',
  '/clear',
  '/cls',
  '/status',
  '/exit',
];

export function parseCliArgs(argv) {
  const opts = {
    dir: process.cwd(),
    model: null,
    host: null,
    ctx: null,
    mode: 'agent',
    protocol: 'auto',
    perm: null,
    theme: 'opencode',
    think: false,
    web: false,
    cli: false,
    port: 3456,
    lan: false,
    bind: null,
    turbo: false,
    noOpen: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    switch (arg) {
      case '-h':
      case '--help':
        opts.help = true;
        break;
      case '-v':
      case '--version':
        opts.version = true;
        break;
      case '-d':
      case '--dir':
        if (next) { opts.dir = path.resolve(next); i++; }
        break;
      case '-m':
      case '--model':
        if (next) { opts.model = next; i++; }
        break;
      case '-H':
      case '--host':
        if (next) { opts.host = next; i++; }
        break;
      case '--ctx':
        if (next) { opts.ctx = Number(next); i++; }
        break;
      case '--mode':
        if (next && ['agent', 'fast', 'chat'].includes(next)) { opts.mode = next; i++; }
        break;
      case '--protocol':
        if (next && ['auto', 'tag', 'native'].includes(next)) { opts.protocol = next; i++; }
        break;
      case '--perm':
        if (next) { opts.perm = next; i++; }
        break;
      case '--theme':
        if (next) { opts.theme = next; i++; }
        break;
      case '--think':
        opts.think = true;
        break;
      case '--web':
        opts.web = true;
        break;
      case '--cli':
        opts.cli = true;
        break;
      case '--port':
        if (next && Number.isFinite(Number(next))) { opts.port = Number(next); i++; }
        break;
      case '--lan':
        opts.lan = true;
        break;
      case '--bind':
        if (next) { opts.bind = next; i++; }
        break;
      case '--turbo':
      case '--cloud':
        opts.turbo = true;
        break;
      case '--no-open':
        opts.noOpen = true;
        break;
      default:
        break;
    }
  }
  return opts;
}

function mapPermShortcut(input) {
  const v = String(input || '').trim().toLowerCase();
  if (v === '1' || v === 'full' || v === 'full-computer' || v === 'auto' || v === 'all' || v === '') {
    return PERMISSION_MODES.FULL_COMPUTER;
  }
  if (v === '2' || v === 'workspace' || v === 'workspace-auto' || v === 'w') {
    return PERMISSION_MODES.WORKSPACE_AUTO;
  }
  if (v === '3' || v === 'ask' || v === 'ask-each' || v === 'safe') {
    return PERMISSION_MODES.ASK_EACH;
  }
  if (v === '4' || v === 'readonly' || v === 'read-only' || v === 'ro' || v === 'chat') {
    return PERMISSION_MODES.READ_ONLY;
  }
  return null;
}

function printCliHelp() {
  console.log(`
OllamaCode v${VERSION} — быстрый локальный AI-агент по типу OpenCode (оптимизирован для 3B–10B Ollama)

Использование:
  ollamacode [опции]

Опции:
  -d, --dir <путь>          Рабочая папка проекта (по умолчанию текущая)
  -m, --model <имя>         Сразу выбрать модель Ollama (например, qwen2.5-coder:7b)
  -H, --host <url>          Адрес Ollama (по умолчанию автопоиск 127.0.0.1:11434 / OLLAMA_HOST)
  --ctx <число>             Размер контекста num_ctx (по умолчанию автоподбор 4096–8192)
  --mode <agent|fast|chat>  Режим работы (по умолчанию agent)
  --protocol <auto|tag|native> Протокол инструментов (auto -> native для tools-моделей, иначе tag)
  --perm <full|workspace|ask|readonly> Предустановить уровень доступа к компьютеру
  --theme <opencode|emerald|amber> Цветовая тема интерфейса (по умолчанию opencode)
  --think                   Включить режим размышлений для thinking-моделей (qwen3, deepseek-r1)
  --web                     Запустить удобный визуальный интерфейс в браузере (по умолчанию при двойном клике)
  --cli                     Запустить классический консольный режим в терминале
  --port <число>            Порт локального веб-интерфейса (по умолчанию 3456)
  --lan                     Открыть доступ по локальной Wi-Fi сети (0.0.0.0) для Android APK / телефона
  --bind <ip>               Явный IP-адрес для веб-сервера (по умолчанию 127.0.0.1)
  --turbo, --cloud          Сразу включить бесперебойный Турбо-Кластер бесплатных серверов (Failover)
  --no-open                 Не открывать браузер автоматически в режиме --web
  -h, --help                Показать справку
  -v, --version             Показать версию
`);
}

function printSlashHelp() {
  const lines = [
    `${paint.cyan('/cloud')} ${paint.gray('[turbo|local|probe|add <preset> <key> [model]]')} ⚡ Бесперебойный Турбо-Кластер бесплатных серверов`,
    `${paint.cyan('/web')}                     Открыть десктопный визуальный интерфейс`,
    `${paint.cyan('/jarvis')} / ${paint.cyan('/voice')} ${paint.gray('[on|off|say <текст>|status]')} Голосовой режим Джарвис`,
    `${paint.cyan('/browser')} ${paint.gray('[url|close|headless|visible]')} Управление встроенным браузером`,
    `${paint.cyan('/github')} ${paint.gray('[login|repos|connect|commit|push|pull|prs|issues]')} Подключение GitHub и контроль проектов`,
    `${paint.cyan('/attach')} ${paint.gray('<путь|clear>')}     Прикрепить фото, PDF, Word, Excel, ZIP или любой файл (также /img, /file)`,
    `${paint.cyan('/model')} ${paint.gray('[имя]')}             Выбрать модель Ollama (стрелки ↑/↓ + автопрогрев)`,
    `${paint.cyan('/pull')} ${paint.gray('<модель>')}           Скачать модель из Ollama (напр.: /pull qwen2.5-coder:7b)`,
    `${paint.cyan('/perm')} ${paint.gray('[режим]')}            Настроить права доступа к ПК (workspace | ask | full | readonly)`,
    `${paint.cyan('/mcp')} ${paint.gray('[pc|presets|add|off]')} Подключить MCP программ или всего ПК (/mcp pc — в 1 команду!)`,
    `${paint.cyan('/dir')} ${paint.gray('<путь>')}              Сменить рабочую папку`,
    `${paint.cyan('/undo')} ${paint.gray('[list]')}             Откатить последнее изменение файла (или история правок)`,
    `${paint.cyan('/diff')}                    Показать цветные diff всех изменений за сессию`,
    `${paint.cyan('/bench')}                   Сравнить скорость чистой консоли (ollama run) vs OllamaCode`,
    `${paint.cyan('/theme')} ${paint.gray('[имя]')}             Переключить тему оформления (opencode | emerald | amber)`,
    `${paint.cyan('/ctx')} ${paint.gray('<размер>')}            Установить num_ctx (2048, 4096, 8192, 16384)`,
    `${paint.cyan('/mode')} ${paint.gray('<agent|fast|chat>')}  Переключить режим скорости и инструментов`,
    `${paint.cyan('/protocol')} ${paint.gray('<auto|tag|native>')} Переключить протокол вызова инструментов`,
    `${paint.cyan('/think')} ${paint.gray('<on|off>')}          Вкл/выкл размышления (для qwen3, deepseek-r1)`,
    `${paint.cyan('/compact')}                 Сжать историю диалога для освобождения контекста`,
    `${paint.cyan('/clear')} ${paint.gray('/ /cls')}            Очистить историю чата / очистить экран терминала`,
    `${paint.cyan('/status')}                  Диагностика Ollama, VRAM, контекста и прав`,
    `${paint.cyan('/donate')}                  Поддержать автора (DonationAlerts)`,
    `${paint.cyan('/exit')}                    Выход из программы`,
    '',
    `${paint.bold('Советы для максимальной скорости на 3B–10B:')}`,
    `  ${paint.green('●')} Пишите ${paint.cyan('@путь/файл.js')} в запросе — файл мгновенно прикрепится без лишнего шага!`,
    `  ${paint.green('●')} Символ ${paint.cyan('\\')} в конце строки позволяет ввести многострочный запрос.`,
    `  ${paint.green('●')} ${paint.cyan('Ctrl+C')} во время генерации мгновенно останавливает ответ без выхода.`,
  ];
  console.log(renderPanel('КОМАНДЫ OLLAMACODE', lines, c.primary));
}

function buildCompleter(permissions) {
  return (line) => {
    if (line.startsWith('/')) {
      const hits = SLASH_COMMANDS.filter((cmd) => cmd.startsWith(line));
      return [hits.length ? hits : SLASH_COMMANDS, line];
    }
    const atMatch = line.match(/(^|\s)@([^\s]*)$/);
    if (atMatch) {
      const partial = atMatch[2] || '';
      const dirPart = partial.includes('/') ? partial.slice(0, partial.lastIndexOf('/') + 1) : '';
      const basePart = partial.slice(dirPart.length);
      const searchDir = path.resolve(permissions.workspaceDir, dirPart || '.');
      try {
        const entries = fs.readdirSync(searchDir, { withFileTypes: true });
        const matches = entries
          .filter((e) => !e.name.startsWith('.') && e.name !== 'node_modules' && e.name.startsWith(basePart))
          .slice(0, 20)
          .map((e) => `@${dirPart}${e.name}${e.isDirectory() ? '/' : ''}`);
        return [matches, `@${partial}`];
      } catch {
        return [[], line];
      }
    }
    return [[], line];
  };
}

/**
 * Interactive startup permission dialog requesting computer access.
 * Supports ↑/↓ arrow navigation + Enter + hotkeys (1-4, d) in TTY,
 * and clean numbered prompt in non-TTY environments.
 */
async function runPermissionGate(prompt, permissions, { allowDirChange = true } = {}) {
  while (true) {
    const sys = permissions.getSystemPaths();
    const headerLines = [
      `${paint.bold(paint.text('Программа запрашивает разрешение на подключение к компьютеру'))}`,
      `${paint.gray('Рабочая папка:')} ${paint.cyan(permissions.workspaceDir)}`,
      `${paint.gray('Рабочий стол:')}  ${paint.gray(sys.desktop)}`,
      '',
      `${paint.green('●')} Создание папок и файлов  ${paint.green('●')} Редактирование (/undo)  ${paint.green('●')} Перемещение/удаление  ${paint.yellow('●')} Команды ПК`,
    ];

    const options = [
      {
        key: '1',
        value: PERMISSION_MODES.FULL_COMPUTER,
        label: 'Полный доступ к файлам и системе ПК',
        badge: 'Рекомендуется',
        badgeColor: c.success,
        description: 'Свободное управление всеми файлами, папками (Рабочий стол, диски, проекты) и командами ОС.',
      },
      {
        key: '2',
        value: PERMISSION_MODES.WORKSPACE_AUTO,
        label: 'Только рабочая папка',
        badge: 'Проект',
        badgeColor: c.primary,
        description: 'Авто-работа внутри рабочей папки; выход за пределы и команды — по запросу.',
      },
      {
        key: '3',
        value: PERMISSION_MODES.ASK_EACH,
        label: 'Подтверждать каждое изменение',
        badge: 'Безопасный',
        badgeColor: c.warning,
        description: 'Чтение без вопросов; перед каждой правкой — цветной diff и запрос [y/n/a].',
      },
      {
        key: '4',
        value: PERMISSION_MODES.READ_ONLY,
        label: 'Только чтение / режим чата',
        description: 'Запись и команды отключены (можно включить позже командой /perm).',
      },
    ];

    const extraHotkeys = allowDirChange ? { d: 'change_dir' } : {};
    const footerHint = allowDirChange
      ? '↑/↓ навигация · Enter выбрать · 1-4 быстрый выбор · [d] сменить папку'
      : '↑/↓ навигация · Enter выбрать · 1-4 быстрый выбор';

    const choice = await prompt.selectInteractive({
      title: 'ЗАПРОС РАЗРЕШЕНИЯ НА ПОДКЛЮЧЕНИЕ К ПК',
      headerLines,
      options,
      footerHint,
      accent: c.warning,
      extraHotkeys,
      defaultIndex: 0,
      fallbackRender: () => renderPermissionDialog(permissions.workspaceDir),
      fallbackPrompt: `\n${paint.yellow('❯')} Ваш выбор ${paint.gray('[1/2/3/4/d, Enter=1]')}: `,
    });

    if (choice.type === 'cancel' || (choice.type === 'text' && choice.value === null)) {
      return false;
    }

    const wantsDirChange =
      (choice.type === 'hotkey' && choice.value === 'change_dir') ||
      (choice.type === 'text' && /^(d|dir)$/i.test((choice.value || '').trim()));

    if (allowDirChange && wantsDirChange) {
      const newDir = await prompt.ask(`${paint.cyan('❯')} Введите путь к рабочей папке: `);
      if (newDir && newDir.trim()) {
        const resolved = permissions.resolveTargetPath(newDir.trim());
        try {
          if (!fs.existsSync(resolved)) {
            const createAns = await prompt.ask(
              `${paint.yellow('?')} Папка ${resolved} не существует. Создать её? ${paint.gray('[y/n]')}: `
            );
            if (createAns && /^y|д/i.test(createAns.trim())) {
              fs.mkdirSync(resolved, { recursive: true });
            } else {
              continue;
            }
          }
          permissions.setWorkspaceDir(resolved);
          console.log(`${paint.green('✓')} Рабочая папка изменена: ${paint.cyan(permissions.workspaceDir)}`);
        } catch (err) {
          console.log(`${paint.red('✗')} Не удалось открыть папку: ${err.message}`);
        }
      }
      continue;
    }

    const chosenMode =
      choice.type === 'option'
        ? choice.value
        : choice.type === 'escape'
          ? PERMISSION_MODES.FULL_COMPUTER
          : mapPermShortcut(choice.value);

    if (!chosenMode) {
      console.log(paint.red('  Введите 1, 2, 3, 4 или d.'));
      continue;
    }

    permissions.setMode(chosenMode);
    const meta = permissions.getModeMeta();
    console.log(
      `${paint.green('✓')} Доступ к ПК настроен: ${paint.bold(paint.text(meta.shortLabel))} ${paint.gray(`(${permissions.workspaceDir})`)}`
    );
    return true;
  }
}

/**
 * Helper to pull a model with live terminal progress bar.
 */
async function interactivePullModel(client, modelName, signal = null) {
  console.log(`\n${paint.cyan('↓')} Загрузка модели ${paint.bold(modelName)} через Ollama...`);
  let lastStatus = '';
  let lastPct = -1;
  try {
    await client.pullModel(modelName, {
      signal,
      onProgress: (ev) => {
        const status = ev.status || '';
        if (ev.total && ev.completed) {
          const pct = Math.min(100, Math.round((ev.completed / ev.total) * 100));
          if (pct !== lastPct || status !== lastStatus) {
            lastPct = pct;
            lastStatus = status;
            const barWidth = 26;
            const filled = Math.round((pct / 100) * barWidth);
            const bar = `${c.primary}${'█'.repeat(filled)}${c.border}${'░'.repeat(barWidth - filled)}${c.reset}`;
            if (process.stdout.isTTY) {
              process.stdout.write(`\r\x1b[2K  ${bar} ${paint.bold(`${String(pct).padStart(3)}%`)} ${paint.gray(status)}`);
            }
          }
        } else if (status && status !== lastStatus) {
          lastStatus = status;
          if (process.stdout.isTTY) {
            process.stdout.write(`\r\x1b[2K  ${paint.gray(status)}`);
          } else {
            console.log(`  ${status}`);
          }
        }
      },
    });
    if (process.stdout.isTTY) process.stdout.write('\r\x1b[2K');
    console.log(`${paint.green('✓')} Модель ${paint.bold(modelName)} успешно загружена!`);
    return true;
  } catch (err) {
    if (process.stdout.isTTY) process.stdout.write('\r\x1b[2K');
    console.log(`${paint.red('✗')} Ошибка загрузки ${modelName}: ${err.message}`);
    return false;
  }
}

/**
 * Build interactive option entries from discovered Ollama chat models.
 */
function buildModelMenuOptions(chatModels) {
  return chatModels.map((m, idx) => {
    const meta = [m.parameterSize || '?', m.quantization || '', m.sizeHuman || '']
      .filter(Boolean)
      .join(' · ');
    const tags = [];
    if (m.isLoaded) tags.push('в памяти');
    if (m.isOptimalSize) tags.push('★ 3-10B');
    if (m.isCodingModel) tags.push('код');
    if (m.supportsTools) tags.push('tools');
    if (m.supportsThinking) tags.push('think');

    return {
      key: idx < 9 ? String(idx + 1) : undefined,
      value: m,
      label: m.name,
      badge: m.isLoaded ? 'в памяти' : m.isOptimalSize ? '★ 3-10B' : undefined,
      badgeColor: m.isLoaded ? c.success : c.primary,
      description: `${meta}${tags.length ? `  ·  ${tags.join(' · ')}` : ''}`,
    };
  });
}

/**
 * Interactive model selection when multiple models are found or none exist yet.
 */
async function selectInitialModel(prompt, discovery, explicitModelName, explicitCtx) {
  let current = discovery;

  if (!current.connected) {
    const lines = [
      `${paint.red('Сервер Ollama не обнаружен')} ${paint.gray(`(проверены: ${current.triedHosts.join(', ')})`)}`,
    ];
    if (current.ollamaCli?.installed) {
      lines.push(`${paint.green('●')} Найдена установленная утилита: ${paint.bold(current.ollamaCli.version)}`);
      lines.push(`${paint.gray('Можно запустить сервер автоматически прямо сейчас (ollama serve).')}`);
    } else {
      lines.push(`${paint.yellow('●')} Установите Ollama с https://ollama.com и запустите его, либо укажите --host <url>.`);
    }
    console.log(renderPanel('ПОДКЛЮЧЕНИЕ К OLLAMA', lines, c.danger));

    if (current.ollamaCli?.installed) {
      const startAns = await prompt.ask(`\n${paint.cyan('❯')} Запустить сервер Ollama автоматически? ${paint.gray('[y/n, Enter=y]')}: `);
      if (startAns !== null && (startAns.trim() === '' || /^y|д/i.test(startAns.trim()))) {
        const sp = new Spinner('Запуск ollama serve...');
        sp.start();
        const started = await startOllamaDaemon(current.baseUrl);
        sp.stop();
        if (started.started) {
          console.log(`${paint.green('✓')} Ollama запущен (${started.baseUrl})`);
          current.client.destroy();
          current = await discoverOllama({ explicitHost: started.baseUrl });
        } else {
          console.log(`${paint.red('✗')} ${started.error}`);
        }
      }
    }
    if (!current.connected) {
      return { discovery: current, model: null, numCtx: explicitCtx || 8192 };
    }
  }

  let chatModels = current.models.filter((m) => !m.isEmbedding);

  if (chatModels.length === 0) {
    const recLines = [
      `${paint.green('✓')} Ollama подключён (${paint.cyan(current.baseUrl)}), но локальных чат-моделей пока нет.`,
      '',
      `${paint.bold('Рекомендуемые модели 3B–10B для быстрого кода:')}`,
      ...RECOMMENDED_MODELS.map(
        (r, i) => `  ${paint.cyan(`[${i + 1}]`)} ${paint.bold(r.name.padEnd(20))} ${paint.gray(`${r.params} · ${r.vram}`)} — ${r.desc}`
      ),
      `  ${paint.gray('[0] Пропустить (можно скачать позже командой /pull)')}`,
    ];
    console.log(renderPanel('МОДЕЛИ OLLAMA', recLines, c.warning));

    const ans = await prompt.ask(`\n${paint.cyan('❯')} Скачать модель сейчас? ${paint.gray('[1-4, имя модели или 0]')}: `);
    if (ans && ans.trim() !== '0' && ans.trim() !== '') {
      const idx = Number(ans.trim());
      const targetName =
        Number.isInteger(idx) && idx >= 1 && idx <= RECOMMENDED_MODELS.length
          ? RECOMMENDED_MODELS[idx - 1].name
          : ans.trim();
      const pulled = await interactivePullModel(current.client, targetName);
      if (pulled) {
        current.models = await current.client.listModels();
        chatModels = current.models.filter((m) => !m.isEmbedding);
      }
    }
    if (chatModels.length === 0) {
      return { discovery: current, model: null, numCtx: explicitCtx || 8192 };
    }
  }

  if (explicitModelName) {
    const exact = chatModels.find((m) => m.name === explicitModelName);
    const partial = chatModels.find((m) => m.name.toLowerCase().includes(explicitModelName.toLowerCase()));
    const picked = exact || partial;
    if (picked) {
      const numCtx = calculateOptimalNumCtx(picked, explicitCtx);
      return { discovery: current, model: picked, numCtx };
    }
    console.log(`${paint.yellow('!')} Модель "${explicitModelName}" не найдена локально. Выберите из доступных:`);
  }

  const topModel = chatModels[0];
  const topCtx = calculateOptimalNumCtx(topModel, explicitCtx);

  // Pre-warm the top-ranked 3B-10B model in background while user inspects the list!
  const warmupPromise = current.client.warmupModel(topModel.name, topCtx, '30m').catch(() => ({ ok: false }));

  if (chatModels.length === 1) {
    console.log(
      renderPanel(
        `OLLAMA ПОДКЛЮЧЁН (${current.baseUrl})`,
        [
          `${paint.green('✓')} Найдена модель и выбрана автоматически:`,
          renderModelsList(current.models, topModel.name),
        ],
        c.success
      )
    );
    await warmupPromise;
    return { discovery: current, model: topModel, numCtx: topCtx };
  }

  const embedCount = current.models.length - chatModels.length;
  const pickChoice = await prompt.selectInteractive({
    title: `НАЙДЕНО МОДЕЛЕЙ OLLAMA: ${chatModels.length} (${current.baseUrl})`,
    headerLines: [
      `${paint.gray('Рекомендована для 3B–10B:')} ${paint.bold(paint.green(topModel.name))} ${paint.gray('(прогревается в фоне)')}` +
        (embedCount > 0 ? ` ${paint.gray(`· скрыто embedding: ${embedCount}`)}` : ''),
    ],
    options: buildModelMenuOptions(chatModels),
    footerHint: '↑/↓ навигация · Enter подтвердить · 1-9 быстрый выбор',
    accent: c.success,
    defaultIndex: 0,
    fallbackRender: () =>
      renderPanel(
        `НАЙДЕНО МОДЕЛЕЙ OLLAMA: ${chatModels.length} (${current.baseUrl})`,
        [
          renderModelsList(current.models, topModel.name),
          '',
          `${paint.gray('Рекомендована для 3B–10B:')} ${paint.bold(paint.green(topModel.name))} ${paint.gray('(прогревается в фоне)')}`,
        ],
        c.success
      ),
    fallbackPrompt: `\n${paint.cyan('❯')} Номер модели ${paint.gray(`[1-${chatModels.length}, Enter=${topModel.name}]`)}: `,
  });

  let selected = topModel;
  if (pickChoice.type === 'option' && pickChoice.value) {
    selected = pickChoice.value;
  } else if (pickChoice.type === 'text' && pickChoice.value && pickChoice.value.trim()) {
    const raw = pickChoice.value.trim();
    const num = Number(raw);
    if (Number.isInteger(num) && num >= 1 && num <= chatModels.length) {
      selected = chatModels[num - 1];
    } else {
      const byName = chatModels.find((m) => m.name.toLowerCase().includes(raw.toLowerCase()));
      if (byName) selected = byName;
    }
  }

  const chosenCtx = calculateOptimalNumCtx(selected, explicitCtx);
  if (selected.name === topModel.name && chosenCtx === topCtx) {
    await warmupPromise;
  } else {
    const sp = new Spinner(`Прогрев ${selected.name} (ctx=${chosenCtx})...`);
    sp.start();
    await current.client.warmupModel(selected.name, chosenCtx, '30m');
    sp.stop();
  }

  return { discovery: current, model: selected, numCtx: chosenCtx };
}

/**
 * Launch the user-friendly local Desktop Web UI in the default browser with a sleek terminal control card.
 * Returns 'cli' if the user presses [t] to switch into Terminal CLI mode, or 'exit' to quit cleanly.
 */
async function runWebLauncher(opts) {
  console.log(renderBanner());
  const sp = new Spinner('Запуск визуального интерфейса и поиск моделей Ollama...');
  sp.start();

  const permMapped = opts.perm ? mapPermShortcut(opts.perm) : null;
  const web = await startWebServer({
    workspaceDir: opts.dir,
    explicitHost: opts.host,
    explicitModel: opts.model,
    explicitCtx: opts.ctx,
    mode: opts.mode,
    protocol: opts.protocol,
    permMode: permMapped,
    think: opts.think,
    port: opts.port,
    lan: opts.lan,
    bindHost: opts.bind,
    turbo: opts.turbo,
    version: VERSION,
  });
  sp.stop();

  const opened = opts.noOpen ? false : openInBrowser(web.url);

  const lanLines = web.lanEnabled
    ? [
        `${paint.green('✓')} Режим Wi-Fi / Android APK: ${paint.bold(paint.cyan((web.lanUrls || []).join('  |  ') || `http://<IP-ПК>:${web.port}`))}`,
      ]
    : [
        `${paint.gray('•')} Для подключения с телефона (ollamacode.apk) запустите с флагом ${paint.cyan('--lan')}`,
      ];

  console.log(
    renderPanel(
      `OLLAMACODE DESKTOP v${VERSION} (${process.platform}/${process.arch})`,
      [
        `${paint.green('✓')} Локальный адрес:  ${paint.bold(paint.cyan(web.url))}`,
        ...lanLines,
        opened
          ? `${paint.green('✓')} Окно приложения OllamaCode Desktop открыто автоматически`
          : `${paint.gray('•')} Скопируйте ссылку выше и откройте её в любом браузере`,
        '',
        `  ${paint.green('●')} Минималистичный десктопный интерфейс в стиле OpenCode (вкладки, Тёмная / Светлая темы)`,
        `  ${paint.green('●')} Полное управление реальным браузером (🌐 сайты, поиск, клики, ввод, вкладки, JS, скриншоты)`,
        `  ${paint.green('●')} Визуальный проводник файлов (⊞), команды / и контекст @, палитра Ctrl+K`,
        `  ${paint.green('●')} Скорость токенов в реальном времени (ток/с + живой график) и фото/файлы (Ctrl+V / +)`,
        `  ${paint.green('●')} Полное управление папками, файлами и командами компьютера`,
        '',
        process.stdin.isTTY
          ? `${paint.yellow('[o]')} Открыть окно снова   ${paint.cyan('[t]')} Перейти в консольный режим   ${paint.red('[q]')} Выход`
          : `${paint.gray('Нажмите Ctrl+C для остановки сервера.')}`,
      ],
      c.success
    )
  );

  if (process.stdout.isTTY) {
    process.stdout.write(`\x1b]0;OllamaCode — ${web.url}\x07`);
  }

  return await new Promise((resolve) => {
    let finished = false;
    const done = async (action) => {
      if (finished) return;
      finished = true;
      process.removeListener('SIGINT', onSig);
      process.removeListener('SIGTERM', onSig);
      if (process.stdin.isTTY) {
        process.stdin.removeListener('keypress', onKey);
        try { process.stdin.setRawMode(false); } catch { /* ignore */ }
        process.stdin.pause();
      }
      await web.close();
      resolve(action);
    };

    const onSig = () => {
      console.log(`\n${paint.gray('Остановка сервера OllamaCode...')}`);
      done('exit');
    };
    process.on('SIGINT', onSig);
    process.on('SIGTERM', onSig);

    const onKey = (str, key = {}) => {
      if ((key.ctrl && key.name === 'c') || (str && str.toLowerCase() === 'q')) {
        console.log(`\n${paint.gray('До встречи!')}`);
        done('exit');
      } else if (str && str.toLowerCase() === 'o') {
        openInBrowser(web.url);
        console.log(`  ${paint.green('✓')} Открываю ${paint.cyan(web.url)} в браузере...`);
      } else if (str && str.toLowerCase() === 't') {
        console.log(`\n  ${paint.cyan('↻')} Переключаюсь в консольный режим (CLI)...\n`);
        done('cli');
      }
    };

    if (process.stdin.isTTY) {
      readline.emitKeypressEvents(process.stdin);
      try { process.stdin.setRawMode(true); } catch { /* ignore */ }
      process.stdin.resume();
      process.stdin.on('keypress', onKey);
    }
  });
}

/**
 * Main interactive CLI entrypoint.
 */
export async function runCli(argv = process.argv.slice(2)) {
  const opts = parseCliArgs(argv);
  if (opts.help) {
    printCliHelp();
    return 0;
  }
  if (opts.version) {
    console.log(VERSION);
    return 0;
  }

  if (opts.theme) {
    setTheme(opts.theme);
  }

  // Default to the user-friendly Visual Web Interface on interactive double-click (unless --cli is passed)
  const shouldLaunchWeb = opts.web || (!opts.cli && Boolean(process.stdin.isTTY) && Boolean(process.stdout.isTTY));
  if (shouldLaunchWeb) {
    const action = await runWebLauncher(opts);
    if (action !== 'cli') {
      return 0;
    }
  }

  // 1. Display sleek OpenCode-style splash banner immediately
  console.log(renderBanner());

  // 2. Start Ollama auto-discovery in PARALLEL while user reads the permission request!
  const discoveryPromise = discoverOllama({ explicitHost: opts.host });

  const permissions = new PermissionManager({ workspaceDir: opts.dir });
  const undoManager = new UndoManager();
  const mcpManager = new McpManager({ workspaceDir: opts.dir });
  mcpManager.autoConnectSaved().catch(() => {});
  const externalApis = new ExternalApiManager();
  const tools = new ToolExecutor({ permissions, undoManager, mcp: mcpManager, externalApis });

  const prompt = new LinePrompt({
    completer: buildCompleter(permissions),
  });

  let activeAbortController = null;
  let lastSigIntAt = 0;

  prompt.onSigInt(() => {
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
      return;
    }
    const now = Date.now();
    if (now - lastSigIntAt < 2500) {
      console.log(`\n${paint.gray('До встречи!')}`);
      prompt.close();
      process.exit(0);
    }
    lastSigIntAt = now;
    console.log(`\n${paint.gray('Нажмите Ctrl+C ещё раз или введите /exit для выхода.')}`);
  });

  // 3. Immediately request computer access permissions (unless preset via --perm)
  if (opts.perm) {
    const preset = mapPermShortcut(opts.perm);
    if (preset) {
      permissions.setMode(preset);
      console.log(
        `${paint.green('✓')} Режим доступа: ${paint.bold(permissions.getModeMeta().shortLabel)} ${paint.gray(`(${permissions.workspaceDir})`)}`
      );
    } else {
      const ok = await runPermissionGate(prompt, permissions);
      if (!ok) {
        prompt.close();
        return 0;
      }
    }
  } else {
    const ok = await runPermissionGate(prompt, permissions);
    if (!ok) {
      prompt.close();
      return 0;
    }
  }

  // 4. Await parallel Ollama auto-discovery and warm up selected model
  const spDisc = new Spinner('Поиск локальных моделей Ollama...');
  spDisc.start();
  const initialDiscovery = await discoveryPromise;
  spDisc.stop();

  const { discovery, model: initialModel, numCtx: initialCtx } = await selectInitialModel(
    prompt,
    initialDiscovery,
    opts.model,
    opts.ctx
  );

  const client = discovery.client;
  let allModels = discovery.models || [];
  let activeModel = initialModel;
  const cloudMesh = new CloudMeshManager();
  const localTurbo = new LocalTurboEngine();
  const sysTelemetry = new SystemTelemetry();
  const resourceAlloc = new ResourceAllocator({ telemetry: sysTelemetry });
  localTurbo.setResourceAllocator(resourceAlloc);
  if (opts.turbo) cloudMesh.quickEnableTurbo();
  const routerClient = new ResilientClientRouter({
    cloudMesh,
    localTurbo,
    getLocalClient: () => client,
    getLocalConnected: () => Boolean(discovery.connected),
    getLocalModelName: () => activeModel?.name || null,
    getLocalModelSize: () => activeModel?.size || 0,
    onFailover: (ev) => {
      if (ev?.message) console.log(`\n  ${paint.yellow(ev.message)}`);
    },
  });

  const effectiveInitialCtx = resourceAlloc.config.enabled
    ? resourceAlloc.config.targetNumCtx
    : initialCtx;
  const context = new ContextManager({ numCtx: effectiveInitialCtx, ssdTier: resourceAlloc.ssdTier, sessionId: 'cli' });
  const appStorage = new AppStorage();
  tools.storage = appStorage;
  const effectiveModel = activeModel || cloudMesh.getVirtualModelInfo(null);
  const agent = new AgentEngine({
    client: routerClient,
    permissions,
    tools,
    context,
    model: effectiveModel,
    mode: opts.mode,
    requestedProtocol: opts.protocol,
    think: opts.think,
    numCtx: effectiveModel?.isCloudVirtual ? 32768 : initialCtx,
    storage: appStorage,
    persona: appStorage.getActivePersona(),
    lowRam: localTurbo.hw.ramTier === 'ultra_low_ram' || (localTurbo.isEnabled() && localTurbo.config.maxLocalCtx <= 2048),
  });

  if (activeModel) {
    console.log(
      `\n${paint.green('⚡')} Готов к работе: ${paint.bold(paint.cyan(activeModel.name))} ` +
        `${paint.badge(activeModel.parameterSize || '?', c.secondary)} ` +
        `${paint.badge(`ctx=${agent.numCtx}`, c.primary)} ` +
        `${paint.badge(agent.activeProtocol, c.accent)} ` +
        `${paint.gray('keep_alive=30m')}`
    );
    console.log(
      paint.gray('  Опишите задачу (напр.: «создай файл hello.js»), упомяните файл через @файл или введите /help.\n')
    );
  } else {
    console.log(
      `\n${paint.yellow('!')} Модель пока не выбрана. Запустите Ollama и используйте ${paint.cyan('/model')} или ${paint.cyan('/pull qwen2.5-coder:7b')}.\n`
    );
  }

  // 5. Main OpenCode-style interactive REPL loop
  let pendingAttachments = [];
  let webHandle = null;
  const voiceMgr = new VoiceManager();
  let cliVoiceEnabled = false;
  try {
    while (true) {
      const ctxStats = context.getUsageStats();
      console.log(
        renderPromptFrame({
          modelName: activeModel?.name || null,
          paramSize: activeModel?.parameterSize || '',
          permBadge: permissions.getModeMeta().badge,
          ctxPct: ctxStats.pct,
          mode: agent.mode,
          protocol: agent.activeProtocol,
        })
      );

      if (pendingAttachments.length > 0) {
        console.log(
          `  ${paint.cyan('📎 Прикреплено:')} ${pendingAttachments.map((a) => `${paint.bold(a.name)} ${paint.gray(`(${a.summary})`)}`).join(', ')}`
        );
      }

      let line = await prompt.ask(`${c.border}╰${c.reset}${paint.bold(paint.cyan('❯'))} `);
      if (line === null) break;

      while (line.endsWith('\\')) {
        const cont = await prompt.ask(`${c.border}│${c.reset}${paint.gray('…')} `);
        if (cont === null) break;
        line = `${line.slice(0, -1)}\n${cont}`;
      }

      const trimmed = line.trim();
      if (!trimmed && pendingAttachments.length === 0) continue;

      if (trimmed.startsWith('/')) {
        const [rawCmd, ...restParts] = trimmed.split(/\s+/);
        const cmd = rawCmd.toLowerCase();
        const argStr = restParts.join(' ').trim();

        if (cmd === '/exit' || cmd === '/quit' || cmd === '/q') {
          console.log(paint.gray('До встречи!'));
          break;
        }

        if (cmd === '/resources' || cmd === '/ram' || cmd === '/vram') {
          const parts = (argStr || '').trim().split(/\s+/).filter(Boolean);
          const sub = (parts[0] || 'status').toLowerCase();
          if (sub === 'preset' && parts[1]) {
            const st = await resourceAlloc.applyPreset(parts[1], {
              modelName: activeModel?.name || '',
              modelSizeBytes: activeModel?.size || 0,
            });
            agent.setNumCtx(st.config.targetNumCtx);
            console.log(paint.green(`  ✓ Пресет «${parts[1]}» применён! Контекст: ${st.config.targetNumCtx} ток. (${st.plan.performance.modeSummary})`));
            continue;
          }
          if (sub === 'ctx' && parts[1]) {
            const val = Number(parts[1]);
            if (Number.isFinite(val) && val >= 1024) {
              resourceAlloc.updateConfig({ targetNumCtx: val, enabled: true });
              agent.setNumCtx(resourceAlloc.config.targetNumCtx);
              console.log(paint.green(`  ✓ Контекст обновлён: num_ctx = ${resourceAlloc.config.targetNumCtx} ток.`));
            }
            continue;
          }
          if (sub === 'vram' && parts[1]) {
            resourceAlloc.updateConfig({ vramBudgetPct: Number(parts[1]), enabled: true });
            console.log(paint.green(`  ✓ Бюджет VRAM установлен: ${resourceAlloc.config.vramBudgetPct}%`));
            continue;
          }
          if (sub === 'ram' && parts[1]) {
            resourceAlloc.updateConfig({ ramBudgetPct: Number(parts[1]), enabled: true });
            console.log(paint.green(`  ✓ Бюджет RAM установлен: ${resourceAlloc.config.ramBudgetPct}%`));
            continue;
          }
          if (sub === 'ssd' && parts[1]) {
            resourceAlloc.updateConfig({ ssdBudgetGb: Number(parts[1]), enabled: true });
            console.log(paint.green(`  ✓ Бюджет SSD установлен: ${resourceAlloc.config.ssdBudgetGb} ГБ`));
            continue;
          }
          if (sub === 'bench') {
            const b = resourceAlloc.runSsdBenchmark({ sizeMb: 16 });
            console.log(paint.green(`  💿 SSD (${b.tier}): чтение ${b.readMbSec} МБ/с · запись ${b.writeMbSec} МБ/с`));
            continue;
          }
          const st = await resourceAlloc.getStatus({
            modelName: activeModel?.name || '',
            modelSizeBytes: activeModel?.size || 0,
            sessionId: 'cli',
          });
          const p = st.plan;
          console.log(paint.cyan(`\n  🎛️ Распределение VRAM / RAM / SSD (${p.model.name} · ${p.model.weightsGb} ГБ):`));
          console.log(`    • Режим: ${p.performance.modeSummary} (~${p.performance.estimatedTokPerSec} ток/с)`);
          console.log(`    • 🟣 VRAM: ${p.tiers.vram.layers}/${p.model.totalLayers} слоёв (${p.tiers.vram.usedGb}/${p.tiers.vram.budgetGb} ГБ)`);
          console.log(`    • 🟢 RAM:  ${p.tiers.ram.layers}/${p.model.totalLayers} слоёв (${p.tiers.ram.usedGb}/${p.tiers.ram.budgetGb} ГБ)`);
          console.log(`    • 🟠 SSD:  ${p.tiers.ssd.layers} слоёв mmap (${p.tiers.ssd.weightsSpillGb} ГБ) · архив контекста ${st.ssdContext.session.chunks} фрагм. (${st.ssdContext.session.tokens} ток.)`);
          console.log(`    • 📏 Контекст: ${p.context.targetNumCtx} ток. (макс. безопасно: ${p.context.maxSafeNumCtx}, с SSD: ${p.context.effectiveContextTokens} ток., KV=${p.context.kvCacheType})`);
          console.log(paint.gray('\n  Команды: /resources preset <balanced|max_speed|max_context|eco_background|giant_model_overflow> | /resources ctx <N> | /resources vram <%> | /resources ram <%> | /resources ssd <GB> | /resources bench\n'));
          continue;
        }

        if (cmd === '/api') {
          const parts = (argStr || '').trim().split(/\s+/).filter(Boolean);
          const sub = (parts[0] || 'list').toLowerCase();
          if (sub === 'add' && parts[1]) {
            try {
              const snippet = parts.slice(1).join(' ');
              const draft = /^curl\b|^https?:\/\/|^sk-|^gsk_|^AIza|^xai-|^nvapi-|^pplx-/i.test(snippet)
                ? parseAiApiSnippet(snippet)
                : { baseUrl: parts[1], apiKey: parts[2] || '', model: parts[3] || 'default', apiProtocol: parts[4] || 'openai' };
              const saved = cloudMesh.saveNode(draft);
              console.log(paint.green(`  ✓ Подключён сторонний AI API: ${saved.node.name} [${saved.node.apiProtocol}] (${saved.node.model})`));
            } catch (e) {
              console.log(paint.red(`  ✗ ${e.message}`));
            }
            continue;
          }
          if (sub === 'rest' && parts[1] && parts[2]) {
            try {
              const saved = externalApis.saveApi({ name: parts[1], baseUrl: parts[2], apiKey: parts[3] || '', authType: parts[3] ? 'bearer' : 'none' });
              agent.refreshWorkspacePrompt();
              console.log(paint.green(`  ✓ Подключён сторонний REST API: ${saved.name} (${saved.id}) → ${saved.baseUrl}`));
            } catch (e) {
              console.log(paint.red(`  ✗ ${e.message}`));
            }
            continue;
          }
          const cs = cloudMesh.getStatus();
          const es = externalApis.getStatus();
          console.log(paint.cyan(`\n  🔌 Подключённые AI API (${cs.nodes.length}):`));
          for (const n of cs.nodes) {
            console.log(`    • ${n.name} [${n.apiProtocol || 'openai'}] — ${n.model} (${n.baseUrl})`);
          }
          console.log(paint.cyan(`\n  🌐 Сторонние REST API для Агента (${es.apis.length}):`));
          if (es.apis.length === 0) console.log(paint.gray('    (пока нет — добавьте через /api rest <имя> <url> [ключ] или в UI)'));
          for (const a of es.apis) {
            console.log(`    • ${a.id} (${a.name}) — ${a.baseUrl} [${a.authType}]`);
          }
          console.log(paint.gray('\n  Команды: /api list | /api add <url|key|curl> | /api rest <имя> <url> [ключ]\n'));
          continue;
        }

        if (cmd === '/boost' || (cmd === '/turbo' && ['8gb', '10b', 'env', 'unload', 'bench', 'models', 'boost', 'status'].includes((argStr || '').split(/\s+/)[0]))) {
          const parts = argStr ? argStr.split(/\s+/) : [];
          const sub = parts[0] || 'status';
          if (sub === '8gb' || sub === '10b' || sub === 'boost') {
            const st = localTurbo.applyPreset('8gb_10b_extreme');
            console.log(paint.green(`  🔥 Экстрим-разгон 8GB RAM + 10B ВКЛЮЧЁН! (${st.config.numThread} физ. ядер, ctx=${st.config.maxLocalCtx}, batch=${st.config.numBatch}, KV=${st.config.kvCacheType}, облачное сжатие контекста ON)`));
          } else if (sub === 'env') {
            const res = localTurbo.applyOllamaEnvVars({ persistToOs: true });
            console.log(paint.green('  ⚙️ Применены Turbo env-переменные Ollama:'));
            for (const [k, v] of Object.entries(res.env)) console.log(`    ${paint.bold(k)}=${v}`);
            console.log(paint.gray(`  Скрипты запуска: ${res.batPath} | ${res.shPath}`));
            console.log(paint.yellow(`  ${res.restartHint}`));
          } else if (sub === 'unload') {
            const out = await localTurbo.unloadAllLocalModels(client);
            console.log(paint.green(`  🧹 Выгружено моделей: ${out.count}. Свободно RAM: ${out.freeRamGb} GB.`));
          } else if (sub === 'bench') {
            if (!activeModel) {
              console.log(paint.yellow('  ⚠ Локальная модель Ollama не выбрана.'));
            } else {
              console.log(paint.cyan(`  📊 Замер скорости локальной модели ${activeModel.name}...`));
              const b = await localTurbo.benchmarkLocalModel(client, activeModel.name, activeModel.size || 0);
              console.log(paint.green(`  ⚡ Скорость: ${b.genTokPerSec} ток/с | Prompt Eval: ${b.promptEvalTokPerSec} ток/с | TTFT: ${b.ttftMs} мс | Потоки: ${b.appliedOptions.num_thread} | RAM до/после: ${b.freeBeforeGb}→${b.freeAfterGb} GB`));
            }
          } else if (sub === 'models') {
            console.log(
              renderPanel(
                '🚀 10B-КЛАСС МОДЕЛИ ДЛЯ 8 GB RAM (БЕЗ SWAP)',
                RECOMMENDED_8GB_10B_MODELS.map((m) => `${paint.bold(m.id)} — ${m.sizeGb} GB · ${m.expectedTokSec7430u} · ${m.badge}`),
                c.primary
              )
            );
          } else {
            const st = localTurbo.getStatus({
              currentModelName: activeModel?.name || '',
              currentModelSizeBytes: activeModel?.size || 0,
            });
            console.log(
              renderPanel(
                '🚀 РАЗГОН ЛОКАЛЬНОГО ИИ (LOW-RAM / 10B BOOSTER)',
                [
                  `CPU: ${st.hardware.cpuModel} (${st.hardware.physicalCores} физ. ядер / ${st.hardware.logicalCores} пот.)`,
                  `RAM: свободно ${st.hardware.freeRamGb} / ${st.hardware.totalRamGb} GB  |  Профиль: ${st.hardware.ramTierLabel}`,
                  `Статус: ${st.config.enabled ? paint.green('ВКЛЮЧЁН') : paint.gray('ВЫКЛ')}  |  Режим: ${st.config.acceleratorMode}  |  Потоки: ${st.config.numThread}  |  ctx: ${st.config.maxLocalCtx}  |  KV: ${st.config.kvCacheType}`,
                  `Оценка RAM для модели: ${st.ramFit.statusLabel} (~${st.ramFit.modelFootprintGb} GB, прогноз ~${st.ramFit.estimatedTokSec} ток/с)`,
                  '',
                  paint.gray('Команды: /boost 8gb | /boost env | /boost unload | /boost bench | /boost models'),
                ],
                c.primary
              )
            );
          }
          continue;
        }

        if (cmd === '/cloud' || cmd === '/turbo') {
          const parts = argStr ? argStr.split(/\s+/) : [];
          const sub = cmd === '/turbo' ? (parts[0] || 'toggle') : (parts[0] || 'status');
          if (sub === 'toggle') {
            if (cloudMesh.isCloudActive()) {
              cloudMesh.updateConfig({ mode: CLOUD_MODES.LOCAL_ONLY });
              console.log(paint.gray('  Режим переключён на локальную Ollama (local_only).'));
            } else {
              cloudMesh.quickEnableTurbo();
              console.log(paint.green('  ⚡ Бесперебойный Турбо-Кластер бесплатных серверов ВКЛЮЧЁН!'));
            }
          } else if (sub === 'turbo' || sub === 'on') {
            cloudMesh.quickEnableTurbo();
            console.log(paint.green('  ⚡ Режим turbo_failover включён (бесплатные облака → локальная Ollama).'));
          } else if (sub === 'local' || sub === 'off') {
            cloudMesh.updateConfig({ mode: CLOUD_MODES.LOCAL_ONLY });
            console.log(paint.gray('  Режим local_only (только локальная Ollama).'));
          } else if (sub === 'probe' || sub === 'test') {
            console.log(paint.cyan('  Проверка доступности всех серверов кластера...'));
            const pr = await cloudMesh.probeAllNodes();
            for (const r of pr.results) {
              console.log(
                r.ok
                  ? `  ${paint.green('✓ Заведомо рабочий')} ${r.name} — ${r.latencyMs} мс (${r.modelsCount || 0} моделей)`
                  : `  ${paint.red('✗ Недоступен')} ${r.name} — ${r.error}`
              );
            }
          } else if (sub === 'find' || sub === 'working') {
            console.log(paint.cyan('  Поиск самого быстрого заведомо рабочего сервера...'));
            const out = await cloudMesh.findBestVerifiedNode();
            if (out.ok && out.best) {
              console.log(paint.green(`  🎯 Закреплён заведомо рабочий сервер: ${out.best.name} (${out.best.latencyMs} мс, живых всего: ${out.verifiedCount})`));
            } else {
              console.log(paint.yellow('  ⚠ Ни один облачный узел не ответил — при генерации сработает резерв на локальную Ollama.'));
            }
          } else if (sub === 'list' || sub === 'presets') {
            console.log(
              renderPanel(
                `КАТАЛОГ БЕСПЛАТНЫХ И БЫСТРЫХ СЕРВЕРОВ (${FREE_PROVIDER_PRESETS.length})`,
                FREE_PROVIDER_PRESETS.map((p) => `${paint.bold(p.id.padEnd(18))} ${p.name} — ${p.badge}`),
                c.primary
              )
            );
          } else if (sub === 'add' && parts[1]) {
            try {
              const presetId = parts[1];
              const apiKey = parts[2] || '';
              const model = parts[3] || undefined;
              const saved = cloudMesh.saveNode({ presetId, apiKey, ...(model ? { model } : {}), enabled: true });
              if (!cloudMesh.isCloudActive()) cloudMesh.updateConfig({ mode: CLOUD_MODES.TURBO_FAILOVER });
              console.log(paint.green(`  ✓ Добавлен узел ${saved.node.name} (${saved.node.model}) и активирован Турбо-Кластер!`));
            } catch (e) {
              console.log(paint.red(`  ✗ ${e.message}`));
            }
          } else {
            const st = cloudMesh.getStatus();
            console.log(
              renderPanel(
                '⚡ БЕСПЕРЕБОЙНЫЙ ТУРБО-КЛАСТЕР (FREE FAST FAILOVER)',
                [
                  `Режим: ${paint.bold(st.mode)}  |  Стратегия: ${st.strategy}  |  Заведомо рабочих: ${st.verifiedCount}/${st.readyCount}`,
                  '',
                  ...st.nodes.map((n, i) => {
                    const tag = n.health.verified ? '✓ ЗАВЕДОМО РАБОЧИЙ' : n.health.status;
                    const star = n.isActiveWorking ? '★ ' : '';
                    return `${i + 1}. ${star}[${tag}] ${n.name} (${n.model}) ${n.health.avgTokPerSec ? `⚡ ${n.health.avgTokPerSec} т/с` : n.speedHint}`;
                  }),
                  '',
                  paint.gray('Команды: /cloud turbo | /cloud find | /cloud probe | /cloud list | /cloud add <id> <API_KEY> [model]'),
                  paint.gray('Примеры ID: groq, gemini, nvidia_nim, openrouter, zai_glm, cohere, ovhcloud_free, fireworks, alibaba_qwen, anyapi, meganova'),
                ],
                c.primary
              )
            );
          }
          const nextEff = activeModel || cloudMesh.getVirtualModelInfo(null);
          if (nextEff) agent.setModel(nextEff, nextEff.isCloudVirtual ? 32768 : agent.numCtx);
          continue;
        }

        if (cmd === '/help' || cmd === '/h') {
          printSlashHelp();
          continue;
        }

        if (cmd === '/web') {
          if (!webHandle) {
            webHandle = await startWebServer({
              workspaceDir: permissions.workspaceDir,
              explicitHost: opts.host || client.baseUrl,
              explicitModel: activeModel?.name || opts.model,
              explicitCtx: agent.numCtx,
              mode: agent.mode,
              protocol: agent.requestedProtocol,
              permMode: permissions.mode,
              think: agent.think,
              port: opts.port,
              version: VERSION,
            });
          }
          openInBrowser(webHandle.url);
          console.log(`${paint.green('✓')} Визуальный интерфейс открыт: ${paint.bold(paint.cyan(webHandle.url))}`);
          continue;
        }

        if (cmd === '/jarvis' || cmd === '/voice') {
          const sub = argStr.trim();
          const low = sub.toLowerCase();
          if (!sub || low === 'on' || low === 'start') {
            cliVoiceEnabled = true;
            const st = await voiceMgr.getStatus();
            console.log(
              `${paint.green('✓')} Голосовой режим ${paint.bold('Джарвис')} включён! ` +
                `${paint.gray(`(TTS: ${st.systemTts.label}; для полного голографического HUD с микрофоном — /web и Alt+V)`)}`
            );
            if (st.systemTts.available) {
              await voiceMgr.speakDirect(`Все системы ${voiceMgr.config.assistantName || 'Джарвис'} в норме и готовы к работе${voiceMgr.config.addressUser ? `, ${voiceMgr.config.addressUser}` : ''}.`);
            }
            continue;
          }
          if (low === 'off' || low === 'stop') {
            cliVoiceEnabled = false;
            console.log(`${paint.green('✓')} Голосовая озвучка в консоли выключена.`);
            continue;
          }
          if (low === 'status') {
            const st = await voiceMgr.getStatus();
            console.log(
              `${paint.cyan('🎙 Джарвис:')} ${cliVoiceEnabled ? paint.green('ВКЛ') : paint.gray('выкл')} | ` +
                `TTS: ${st.systemTts.label} | ` +
                `Whisper: ${st.whisper.installed ? paint.green('установлен') : paint.gray('не установлен')}`
            );
            continue;
          }
          if (low.startsWith('say ')) {
            const phrase = sub.slice(4).trim();
            const r = await voiceMgr.speakDirect(phrase);
            if (!r.ok) console.log(`${paint.red('✗')} ${r.error || 'Не удалось озвучить.'}`);
            continue;
          }
          console.log(`${paint.gray('Использование:')} ${paint.cyan('/voice on | off | status | say <текст>')}`);
          continue;
        }

        if (cmd === '/browser') {
          const br = tools.getBrowser();
          const sub = argStr.trim();
          if (!sub || sub.toLowerCase() === 'status') {
            const st = await br.getStatus();
            console.log(
              st.running
                ? `${paint.green('✓')} Браузер активен (${st.mode}, ${st.headless ? 'фон' : 'окно'}): ${paint.cyan(st.url || 'about:blank')} | вкладок: ${st.tabs.length}`
                : `${paint.gray('•')} Браузер пока не запущен (${st.executable ? `найден: ${st.executable}` : 'HTTP-режим'}). Напишите например: ${paint.cyan('/browser https://example.com')} или просто попросите ИИ зайти на любой сайт.`
            );
            continue;
          }
          if (sub.toLowerCase() === 'close' || sub.toLowerCase() === 'stop') {
            await br.close();
            console.log(`${paint.green('✓')} Браузер закрыт.`);
            continue;
          }
          if (sub.toLowerCase() === 'headless') {
            await br.setHeadless(true);
            console.log(`${paint.green('✓')} Включён фоновый режим браузера (headless).`);
            continue;
          }
          if (sub.toLowerCase() === 'visible' || sub.toLowerCase() === 'show') {
            await br.setHeadless(false);
            console.log(`${paint.green('✓')} Включён видимый режим окна браузера.`);
            continue;
          }
          const res = await br.execute('open', { url: sub });
          console.log(
            res.ok
              ? `${paint.green('✓')} ${res.summary} (${res.title || ''})`
              : `${paint.red('✗')} ${res.error || 'Не удалось открыть страницу'}`
          );
          continue;
        }

        if (cmd === '/github') {
          const gh = tools.getGitHub();
          const parts = argStr.trim().split(/\s+/).filter(Boolean);
          const sub = (parts[0] || 'status').toLowerCase();
          const rest = argStr.trim().slice(parts[0]?.length || 0).trim();
          try {
            if (sub === 'login') {
              const res = !rest || rest === 'gh'
                ? await gh.connectFromGhCli()
                : await gh.connectWithToken(rest);
              console.log(`${paint.green('✓')} GitHub подключён: ${paint.bold('@' + res.user.login)}`);
            } else if (sub === 'logout') {
              await gh.disconnectAccount();
              console.log(`${paint.green('✓')} Аккаунт GitHub отключён.`);
            } else if (sub === 'connect' || sub === 'clone') {
              const out = await tools.execute('github', { action: 'connect', repo: rest });
              if (out.workspaceChanged) agent.refreshWorkspacePrompt();
              console.log(out.ok ? `${paint.green('✓')} ${out.output}` : `${paint.red('✗')} ${out.output}`);
            } else if (sub === 'commit') {
              const out = await tools.execute('github', { action: 'commit', message: rest });
              console.log(out.ok ? `${paint.green('✓')} ${out.output}` : `${paint.red('✗')} ${out.output}`);
            } else {
              const out = await tools.execute('github', { action: sub, repo: rest || undefined, branch: rest || undefined, query: rest || undefined });
              console.log(out.ok ? out.output : `${paint.red('✗')} ${out.output}`);
            }
          } catch (err) {
            console.log(`${paint.red('✗')} ${err.message}`);
          }
          continue;
        }

        if (cmd === '/attach' || cmd === '/file' || cmd === '/img') {
          if (!argStr) {
            if (pendingAttachments.length === 0) {
              console.log(
                `${paint.gray('Использование:')} ${paint.cyan('/attach <путь к файлу или фото>')} ${paint.gray('(или перетащите файл в окно, либо /attach clear)')}`
              );
            } else {
              console.log(
                `${paint.cyan('Прикреплено:')} ${pendingAttachments.map((a) => `${a.name} (${a.summary})`).join(', ')}`
              );
            }
            continue;
          }
          if (argStr.toLowerCase() === 'clear' || argStr.toLowerCase() === 'очистить') {
            pendingAttachments = [];
            console.log(`${paint.green('✓')} Список вложений очищен.`);
            continue;
          }
          try {
            const abs = permissions.resolveTargetPath(argStr);
            const att = await processDiskFile(abs);
            pendingAttachments.push(att);
            console.log(
              `${paint.green('✓')} Прикреплено: ${paint.bold(att.name)} ${paint.gray(`(${att.summary})`)}`
            );
            if (att.kind === 'image' && activeModel && !activeModel.supportsVision) {
              console.log(
                `  ${paint.yellow('!')} Совет: ${activeModel.name} текстовая. Для распознавания фото переключитесь через ${paint.cyan('/model')} на Vision-модель (gemma3:4b, qwen2.5vl:3b, llava).`
              );
            }
          } catch (err) {
            console.log(`${paint.red('✗')} Не удалось прикрепить файл: ${err.message}`);
          }
          continue;
        }

        if (cmd === '/cls') {
          if (process.stdout.isTTY) {
            process.stdout.write('\x1b[2J\x1b[H');
          }
          console.log(renderBanner());
          continue;
        }

        if (cmd === '/clear') {
          context.clear();
          console.log(`${paint.green('✓')} История диалога очищена (контекст 0%).`);
          continue;
        }

        if (cmd === '/compact') {
          const res = context.compact();
          console.log(
            res.compacted
              ? `${paint.green('✓')} Контекст сжат: ~${res.before} -> ~${res.after} токенов.`
              : `${paint.gray('Контекст уже компактный.')}`
          );
          continue;
        }

        if (cmd === '/donate') {
          const donateUrl = 'https://www.donationalerts.com/r/torgovec_ah';
          console.log(`${paint.green('♥')} Поддержать автора: ${paint.cyan(donateUrl)}`);
          openInBrowser(donateUrl, { appMode: false });
          continue;
        }

        if (cmd === '/theme') {
          if (argStr) {
            if (setTheme(argStr)) {
              console.log(`${paint.green('✓')} Тема оформлена: ${paint.bold(paint.cyan(getTheme().label))}`);
            } else {
              console.log(paint.red(`Доступные темы: ${Object.keys(THEMES).join(' | ')}`));
            }
          } else {
            const themeKeys = Object.keys(THEMES);
            const curName = getTheme().name;
            const choice = await prompt.selectInteractive({
              title: 'ВЫБОР ЦВЕТОВОЙ ТЕМЫ',
              options: themeKeys.map((k, idx) => ({
                key: String(idx + 1),
                value: k,
                label: THEMES[k].label,
                badge: k === curName ? 'активна' : undefined,
                badgeColor: c.success,
              })),
              accent: c.secondary,
              defaultIndex: Math.max(0, themeKeys.indexOf(curName)),
              fallbackRender: () =>
                renderPanel(
                  'ДОСТУПНЫЕ ТЕМЫ',
                  themeKeys.map((k, i) => `  [${i + 1}] ${THEMES[k].label}${k === curName ? ' (активна)' : ''}`),
                  c.secondary
                ),
              fallbackPrompt: `${paint.cyan('❯')} Номер темы [1-${themeKeys.length}]: `,
            });
            let picked = null;
            if (choice.type === 'option') picked = choice.value;
            else if (choice.type === 'text' && choice.value?.trim()) {
              const n = Number(choice.value.trim());
              picked = Number.isInteger(n) && themeKeys[n - 1] ? themeKeys[n - 1] : choice.value.trim();
            }
            if (picked && setTheme(picked)) {
              console.log(`${paint.green('✓')} Тема переключена: ${paint.bold(paint.cyan(getTheme().label))}`);
            }
          }
          continue;
        }

        if (cmd === '/perm') {
          if (argStr) {
            const mapped = mapPermShortcut(argStr);
            if (mapped) {
              permissions.setMode(mapped);
              console.log(`${paint.green('✓')} Режим доступа: ${paint.bold(permissions.getModeMeta().shortLabel)}`);
            } else {
              console.log(paint.red('Укажите: workspace | ask | full | readonly'));
            }
          } else {
            await runPermissionGate(prompt, permissions);
            agent.refreshWorkspacePrompt();
          }
          continue;
        }

        if (cmd === '/dir') {
          if (!argStr) {
            console.log(`${paint.gray('Текущая рабочая папка:')} ${paint.cyan(permissions.workspaceDir)}`);
            continue;
          }
          const target = permissions.resolveTargetPath(argStr);
          if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
            console.log(`${paint.red('✗')} Папка не найдена: ${target}`);
            continue;
          }
          permissions.setWorkspaceDir(target);
          agent.refreshWorkspacePrompt();
          console.log(`${paint.green('✓')} Рабочая папка: ${paint.cyan(permissions.workspaceDir)}`);
          continue;
        }

        if (cmd === '/mcp') {
          const parts = argStr.split(/\s+/).filter(Boolean);
          const sub = (parts[0] || '').toLowerCase();
          mcpManager.setWorkspaceDir(permissions.workspaceDir);
          if (!sub || sub === 'status' || sub === 'list') {
            const st = mcpManager.getStatus();
            const rows = st.servers.length
              ? st.servers.map(
                  (s) =>
                    `  ${s.connected ? paint.green('●') : paint.gray('○')} ${paint.bold(s.id)} (${s.name}) — ${
                      s.connected ? `${s.toolCount} инстр.` : s.error ? paint.red(s.error) : 'отключён'
                    }`
                )
              : ['  Нет подключённых MCP. Быстрый старт: /mcp pc (весь ПК) или /mcp presets'];
            console.log(renderPanel('🔌 MCP HUB (Программы и Весь ПК)', rows, c.primary));
          } else if (sub === 'pc' || sub === 'full') {
            const sv = await mcpManager.connectPreset('pc-full');
            agent.refreshWorkspacePrompt();
            console.log(`${paint.green('✓')} Подключён Full PC MCP (${sv.toolCount} системных инструментов)!`);
          } else if (sub === 'presets') {
            const rows = mcpManager.getStatus().presets.map(
              (p) => `  ${paint.cyan(p.id.padEnd(16))} ${p.icon} ${paint.bold(p.name)} — ${p.description}`
            );
            console.log(renderPanel('КАТАЛОГ MCP ПРЕСЕТОВ (/mcp connect <id>)', rows, c.primary));
          } else if (sub === 'connect' && parts[1]) {
            const targetId = parts[1];
            const isPreset = mcpManager.getStatus().presets.some((p) => p.id === targetId);
            const sv = isPreset ? await mcpManager.connectPreset(targetId) : await mcpManager.connect(targetId);
            agent.refreshWorkspacePrompt();
            console.log(`${paint.green('✓')} MCP "${sv.name}" подключён (${sv.toolCount} инстр.).`);
          } else if ((sub === 'off' || sub === 'disconnect') && parts[1]) {
            mcpManager.disconnect(parts[1], true);
            agent.refreshWorkspacePrompt();
            console.log(`${paint.yellow('○')} MCP "${parts[1]}" отключён.`);
          } else if (sub === 'add' && parts.length >= 3) {
            const name = parts[1];
            const target = parts[2];
            const isUrl = /^https?:\/\//i.test(target);
            const rec = mcpManager.upsertServer(
              isUrl
                ? { name, transport: 'http', url: target, autoConnect: true }
                : { name, transport: 'stdio', command: target, args: parts.slice(3), autoConnect: true }
            );
            const sv = await mcpManager.connect(rec.id);
            agent.refreshWorkspacePrompt();
            console.log(`${paint.green('✓')} MCP "${sv.name}" добавлен и подключён (${sv.toolCount} инстр.).`);
          } else {
            console.log(paint.gray('Использование: /mcp | /mcp pc | /mcp presets | /mcp connect <id> | /mcp off <id> | /mcp add <имя> <cmd|url> [args]'));
          }
          continue;
        }

        if (cmd === '/undo') {
          if (argStr === 'list') {
            const hist = undoManager.getHistory();
            if (hist.length === 0) {
              console.log(paint.gray('Изменений файлов за сессию пока нет.'));
            } else {
              const rows = hist.map(
                (h) =>
                  `  ${paint.cyan(`#${h.id}`)} ${paint.badge(h.action, c.primary)} ${paint.bold(permissions.formatDisplayPath(h.filePath))} ` +
                  `${paint.green(`+${h.diff?.added ?? 0}`)} ${paint.red(`-${h.diff?.removed ?? 0}`)}`
              );
              console.log(renderPanel('ИСТОРИЯ ИЗМЕНЕНИЙ (/undo)', rows, c.primary));
            }
          } else {
            const res = await undoManager.undoLast();
            console.log(res.ok ? `${paint.green('✓')} ${res.message}` : `${paint.yellow('!')} ${res.message}`);
          }
          continue;
        }

        if (cmd === '/diff') {
          const hist = undoManager.getHistory();
          if (hist.length === 0) {
            console.log(paint.gray('За эту сессию файлы ещё не изменялись.'));
          } else {
            for (const h of hist) {
              const rel = permissions.formatDisplayPath(h.filePath);
              console.log(renderDiff(h.diff, `${h.action}: ${rel}`));
            }
          }
          continue;
        }

        if (cmd === '/ctx') {
          const val = Number(argStr);
          if (!Number.isFinite(val) || val < 2048 || val > 131072) {
            console.log(
              `${paint.gray(`Текущий num_ctx: ${agent.numCtx}.`)} Укажите число от 2048 до 131072 (для 3B–10B рекомендуется 4096 или 8192).`
            );
            continue;
          }
          agent.setNumCtx(val);
          if (activeModel) {
            const sp = new Spinner(`Перенастройка контекста ${activeModel.name} (num_ctx=${agent.numCtx})...`);
            sp.start();
            await client.warmupModel(activeModel.name, agent.numCtx, '30m');
            sp.stop();
          }
          console.log(`${paint.green('✓')} num_ctx установлен: ${paint.bold(String(agent.numCtx))}`);
          if (shouldShowContextMemoryWarning(activeModel, agent.numCtx)) {
            console.log(paint.yellow('⚠️ Большой контекст может вызвать нехватку памяти на этом ПК'));
          }
          continue;
        }

        if (cmd === '/mode') {
          if (!['agent', 'fast', 'chat'].includes(argStr)) {
            console.log(`${paint.gray(`Текущий режим: ${agent.mode}.`)} Доступно: /mode agent | fast | chat`);
            continue;
          }
          agent.setMode(argStr);
          console.log(
            `${paint.green('✓')} Режим: ${paint.bold(agent.mode)} ${paint.gray(`(протокол: ${agent.activeProtocol})`)}`
          );
          continue;
        }

        if (cmd === '/protocol') {
          if (!['auto', 'tag', 'native'].includes(argStr)) {
            console.log(
              `${paint.gray(`Текущий протокол: ${agent.activeProtocol} (${agent.requestedProtocol}).`)} Доступно: /protocol auto | tag | native`
            );
            continue;
          }
          agent.setProtocol(argStr);
          console.log(`${paint.green('✓')} Протокол инструментов: ${paint.bold(agent.activeProtocol)}`);
          continue;
        }

        if (cmd === '/think') {
          if (argStr === 'on' || argStr === 'true' || argStr === '1') {
            agent.setThink(true);
            console.log(`${paint.green('✓')} Режим размышлений (think): ${paint.bold('включён')}`);
          } else if (argStr === 'off' || argStr === 'false' || argStr === '0') {
            agent.setThink(false);
            console.log(`${paint.green('✓')} Режим размышлений (think): ${paint.bold('выключен (макс. скорость)')}`);
          } else {
            console.log(`${paint.gray(`Сейчас think=${agent.think ? 'on' : 'off'}.`)} Используйте: /think on | off`);
          }
          continue;
        }

        if (cmd === '/pull') {
          if (!argStr) {
            const sampleAbl = MODEL_LIBRARY.filter((m) => m.uncensored).slice(0, 6);
            console.log('Укажите имя модели, например: /pull qwen2.5-coder:7b');
            console.log(paint.gray('Популярные Abliterated (без цензуры) модели из каталога:'));
            for (const m of sampleAbl) {
              console.log(`  ${paint.cyan(`/pull ${m.name}`)} ${paint.gray(`(${m.params}, ${m.size}) — ${m.desc}`)}`);
            }
            continue;
          }
          const ok = await interactivePullModel(client, argStr);
          if (ok) {
            allModels = await client.listModels();
            const newlyPulled = allModels.find((m) => m.name === argStr || m.name.startsWith(`${argStr}:`));
            if (newlyPulled && !newlyPulled.isEmbedding) {
              activeModel = newlyPulled;
              const newCtx = calculateOptimalNumCtx(activeModel, opts.ctx);
              agent.setModel(activeModel, newCtx);
              await client.warmupModel(activeModel.name, agent.numCtx, '30m');
              console.log(`${paint.green('✓')} Активирована модель: ${paint.bold(activeModel.name)}`);
            }
          }
          continue;
        }

        if (cmd === '/model' || cmd === '/models') {
          const sp = new Spinner('Обновление списка моделей Ollama...');
          sp.start();
          try {
            allModels = await client.listModels();
          } catch (err) {
            sp.stop();
            console.log(`${paint.red('✗')} Не удалось получить список моделей: ${err.message}`);
            continue;
          }
          sp.stop();

          const chatModels = allModels.filter((m) => !m.isEmbedding);
          if (chatModels.length === 0) {
            console.log(paint.yellow('Локальные чат-модели не найдены. Скачайте через /pull qwen2.5-coder:7b'));
            continue;
          }

          let chosen = null;
          if (argStr) {
            const idx = Number(argStr);
            if (Number.isInteger(idx) && idx >= 1 && idx <= chatModels.length) {
              chosen = chatModels[idx - 1];
            } else {
              chosen = chatModels.find((m) => m.name.toLowerCase().includes(argStr.toLowerCase()));
            }
            if (!chosen) {
              console.log(`${paint.red('✗')} Модель "${argStr}" не найдена.`);
              console.log(renderModelsList(allModels, activeModel?.name));
              continue;
            }
          } else {
            const curIdx = Math.max(0, chatModels.findIndex((m) => m.name === activeModel?.name));
            const choice = await prompt.selectInteractive({
              title: `ДОСТУПНЫЕ МОДЕЛИ OLLAMA (${client.baseUrl})`,
              options: buildModelMenuOptions(chatModels),
              footerHint: '↑/↓ навигация · Enter переключить · Esc отмена',
              accent: c.primary,
              defaultIndex: curIdx,
              fallbackRender: () =>
                renderPanel('ДОСТУПНЫЕ МОДЕЛИ OLLAMA', [renderModelsList(allModels, activeModel?.name)], c.primary),
              fallbackPrompt: `${paint.cyan('❯')} Выберите номер модели ${paint.gray('[Enter = оставить текущую]')}: `,
            });

            if (choice.type === 'cancel' || choice.type === 'escape') continue;
            if (choice.type === 'option') {
              chosen = choice.value;
            } else if (choice.type === 'text' && choice.value?.trim()) {
              const raw = choice.value.trim();
              const idx = Number(raw);
              chosen =
                Number.isInteger(idx) && idx >= 1 && idx <= chatModels.length
                  ? chatModels[idx - 1]
                  : chatModels.find((m) => m.name.toLowerCase().includes(raw.toLowerCase()));
              if (!chosen) {
                console.log(paint.red('Модель не распознана.'));
                continue;
              }
            } else {
              continue;
            }
          }

          activeModel = chosen;
          const newCtx = calculateOptimalNumCtx(activeModel, opts.ctx);
          agent.setModel(activeModel, newCtx);
          const spW = new Spinner(`Прогрев ${activeModel.name} (ctx=${agent.numCtx})...`);
          spW.start();
          await client.warmupModel(activeModel.name, agent.numCtx, '30m');
          spW.stop();
          console.log(
            `${paint.green('✓')} Активная модель: ${paint.bold(paint.cyan(activeModel.name))} ${paint.gray(`(${activeModel.parameterSize} · ctx=${agent.numCtx} · протокол=${agent.activeProtocol})`)}`
          );
          continue;
        }

        if (cmd === '/bench') {
          if (!activeModel) {
            console.log(paint.yellow('Сначала выберите модель через /model.'));
            continue;
          }
          const spB = new Spinner(`Бенчмарк скорости ${activeModel.name} (консоль vs OllamaCode)...`);
          spB.start();
          activeAbortController = new AbortController();
          try {
            const bench = await client.runSpeedBenchmark({
              model: activeModel.name,
              numCtx: agent.numCtx,
              systemPrompt: context.systemPrompt,
              tools: agent.getActiveToolsForRequest(),
              think: activeModel.supportsThinking ? agent.think : undefined,
              signal: activeAbortController.signal,
            });
            spB.stop();
            console.log(renderBenchmarkTable(activeModel.name, bench));
          } catch (err) {
            spB.stop();
            console.log(`${paint.red('✗')} Ошибка бенчмарка: ${err.message}`);
          } finally {
            activeAbortController = null;
          }
          continue;
        }

        if (cmd === '/memory') {
          const sub = rest.trim();
          if (!sub || sub === 'list') {
            const items = appStorage.listMemories();
            if (items.length === 0) {
              console.log(`${paint.gray('Долговременная память пуста. Добавьте факт:')} ${paint.cyan('/memory add <факт>')}`);
            } else {
              const lines = items.slice(0, 20).map((m) => `${paint.cyan(m.id)} ${paint.gray(`[${m.category}]`)} ${m.text}`);
              console.log(renderPanel(`ДОЛГОВРЕМЕННАЯ ПАМЯТЬ (${items.length})`, lines, c.primary));
            }
          } else if (sub.startsWith('add ')) {
            const added = appStorage.addMemory({ text: sub.slice(4).trim(), category: 'cli' });
            agent.refreshWorkspacePrompt();
            console.log(`${paint.green('✓')} Запомнено [${added.item.id}]: ${added.item.text}`);
          } else if (sub.startsWith('del ')) {
            const ok = appStorage.deleteMemory(sub.slice(4).trim());
            agent.refreshWorkspacePrompt();
            console.log(ok ? `${paint.green('✓')} Запись удалена.` : `${paint.yellow('!')} Запись не найдена.`);
          } else if (sub === 'clear') {
            const n = appStorage.clearMemories();
            agent.refreshWorkspacePrompt();
            console.log(`${paint.green('✓')} Очищено записей памяти: ${n}`);
          } else {
            const added = appStorage.addMemory({ text: sub, category: 'cli' });
            agent.refreshWorkspacePrompt();
            console.log(`${paint.green('✓')} Запомнено [${added.item.id}]: ${added.item.text}`);
          }
          continue;
        }

        if (cmd === '/persona') {
          const personas = appStorage.listPersonas();
          const arg = rest.trim().toLowerCase();
          if (!arg) {
            const activeId = agent.persona?.id || 'default';
            const lines = personas.map((p) => `${p.id === activeId ? paint.green('●') : paint.gray('○')} ${p.emoji} ${paint.bold(p.id)} — ${p.name}`);
            lines.push(paint.gray('Переключить: /persona <id>'));
            console.log(renderPanel('ПЕРСОНЫ ИИ', lines, c.accent));
          } else {
            const found = personas.find((p) => p.id.toLowerCase() === arg || p.name.toLowerCase().includes(arg));
            if (!found) {
              console.log(`${paint.yellow('!')} Персона не найдена: ${rest}`);
            } else {
              appStorage.selectPersona(found.id);
              agent.setPersona(found);
              console.log(`${paint.green('✓')} Активная персона: ${found.emoji} ${paint.bold(found.name)}`);
            }
          }
          continue;
        }

        if (cmd === '/stats') {
          const t = await sysTelemetry.collect({ ollamaClient: client });
          const lines = [
            `${paint.gray('CPU:     ')} ${paint.bold(`${t.cpu.usagePct}%`)} ${paint.gray(`(${t.cpu.model}, ${t.cpu.cores} потоков)`)}`,
            `${paint.gray('RAM:     ')} ${paint.bold(`${t.ram.usedHuman} / ${t.ram.totalHuman}`)} (${t.ram.pct}%)`,
          ];
          for (const g of t.gpus) {
            lines.push(`${paint.gray('GPU:     ')} ${paint.cyan(g.name)} — ${g.utilPct}%, VRAM ${g.vramUsedMb}/${g.vramTotalMb} МБ (${g.vramPct}%)${g.tempC !== null ? `, ${g.tempC}°C` : ''}`);
          }
          if (t.runningModels.length > 0) {
            lines.push(`${paint.gray('В VRAM:  ')} ${t.runningModels.map((m) => `${m.name} (${m.sizeVramHuman})`).join(', ')}`);
          } else {
            lines.push(`${paint.gray('В VRAM:  ')} нет загруженных моделей`);
          }
          console.log(renderPanel('МОНИТОР ПК & VRAM', lines, c.secondary));
          continue;
        }

        if (cmd === '/unload') {
          const target = rest.trim() || activeModel?.name;
          if (!target) {
            console.log(`${paint.yellow('!')} Укажите имя модели: /unload <model>`);
          } else {
            const r = await client.unloadModel(target);
            console.log(r.ok ? `${paint.green('✓')} Модель ${target} выгружена из VRAM.` : `${paint.red('✗')} ${r.error}`);
          }
          continue;
        }

        if (cmd === '/status') {
          const stats = context.getUsageStats();
          const lines = [
            `${paint.gray('Ollama хост:      ')} ${paint.cyan(client.baseUrl)}`,
            `${paint.gray('Модель:           ')} ${activeModel ? paint.bold(paint.text(activeModel.name)) : paint.yellow('не выбрана')} ${activeModel ? paint.gray(`(${activeModel.parameterSize} · ${activeModel.quantization || 'default'})`) : ''}`,
            `${paint.gray('Режим / Протокол: ')} ${paint.bold(agent.mode)} / ${paint.bold(agent.activeProtocol)} ${paint.gray(`(think=${agent.think ? 'on' : 'off'})`)}`,
            `${paint.gray('Контекст:         ')} ${renderContextGauge(stats.pct, 12)} ${paint.gray(`(${stats.estimated}/${stats.numCtx} ток., сжатий: ${stats.compactions})`)}`,
            `${paint.gray('Рабочая папка:    ')} ${paint.cyan(permissions.workspaceDir)}`,
            `${paint.gray('Права доступа:    ')} ${paint.yellow(permissions.getModeMeta().shortLabel)}`,
            `${paint.gray('Тема оформления:  ')} ${paint.magenta(getTheme().label)}`,
            `${paint.gray('Правок в /undo:   ')} ${paint.bold(String(undoManager.getHistory().length))}`,
          ];
          console.log(renderPanel('СОСТОЯНИЕ СЕССИИ', lines, c.primary));
          continue;
        }

        console.log(`${paint.yellow('!')} Неизвестная команда: ${cmd}. Введите ${paint.cyan('/help')}.`);
        continue;
      }

      if (!activeModel) {
        console.log(`${paint.yellow('!')} Модель Ollama не подключена. Используйте ${paint.cyan('/model')} или ${paint.cyan('/pull qwen2.5-coder:7b')}.`);
        continue;
      }

      activeAbortController = new AbortController();
      const spinner = new Spinner('Генерация...');
      const md = new StreamingMarkdownRenderer();
      let showedHeader = false;
      let wroteAnyText = false;
      let inThinkingBlock = false;

      const showHeaderOnce = () => {
        if (!showedHeader) {
          showedHeader = true;
          console.log(renderAssistantHeader(activeModel.name));
        }
      };

      const ensureCleanLine = () => {
        md.flush();
        if (!md.endedWithNewline) {
          process.stdout.write('\n');
          md.endedWithNewline = true;
        }
      };

      const turnAttachments = pendingAttachments.slice();
      pendingAttachments = [];

      spinner.start();
      try {
        let cliSpokenText = '';
        const turnResult = await agent.runTurn(trimmed, {
          attachments: turnAttachments,
          voiceMode: cliVoiceEnabled,
          voiceConfig: voiceMgr.config,
          signal: activeAbortController.signal,
          onStepStart: (step) => {
            if (step > 1) {
              spinner.start(`Шаг ${step}...`);
            }
          },
          onFirstToken: () => {
            spinner.stop();
            showHeaderOnce();
          },
          onProgress: (prog) => {
            if (process.stdout.isTTY) {
              process.stdout.write(
                `\x1b]0;OllamaCode · ⚡ ${Number(prog.tokPerSec || 0).toFixed(1)} ток/с · ${prog.tokens || 0} ток.\x07`
              );
            }
          },
          onThinking: (chunk) => {
            if (!inThinkingBlock) {
              inThinkingBlock = true;
              process.stdout.write(`  ${paint.italic(paint.gray('[размышление] '))}`);
            }
            process.stdout.write(paint.gray(chunk));
            md.endedWithNewline = chunk.endsWith('\n');
          },
          onText: (chunk) => {
            if (inThinkingBlock) {
              inThinkingBlock = false;
              if (!md.endedWithNewline) process.stdout.write('\n');
            }
            cliSpokenText += chunk;
            md.push(chunk);
            wroteAnyText = true;
          },
          onToolStart: ({ tag, attrs }) => {
            spinner.stop();
            showHeaderOnce();
            ensureCleanLine();
            const target =
              attrs?.from && attrs?.to
                ? `${attrs.from} -> ${attrs.to}`
                : attrs?.path || attrs?.query || attrs?.name || '';
            const label = target ? `${tag} ${target}` : tag;
            console.log(`  ${paint.cyan('▸')} ${paint.gray(label)}...`);
          },
          onPermissionRequest: async ({ call, preview, permEval }) => {
            spinner.stop();
            ensureCleanLine();
            const panelAccent = permEval.dangerous ? c.danger : c.warning;
            const panelTitle = permEval.dangerous
              ? 'ОПАСНАЯ ОПЕРАЦИЯ — ПОДТВЕРЖДЕНИЕ'
              : 'ЗАПРОС РАЗРЕШЕНИЯ НА ОПЕРАЦИЮ';

            const pLines = [
              `${paint.bold(preview.summary)}`,
              `${paint.gray('Причина:')} ${permEval.dangerous ? paint.red(permEval.reason) : permEval.reason}`,
            ];
            if (preview.previewError) {
              pLines.push(`${paint.red('Примечание:')} ${preview.previewError}`);
            }
            console.log(renderPanel(panelTitle, pLines, panelAccent));

            if (preview.diff && preview.diff.lines.length > 0) {
              console.log(renderDiff(preview.diff, preview.displayPath));
            } else if (call.name === 'run_command') {
              console.log(`  ${paint.yellow('$')} ${paint.bold(call.arguments.command || '')}`);
            }

            const optsHint = permEval.dangerous ? '[y] Да / [n] Нет' : '[y] Да / [n] Нет / [a] Всегда в сессии';
            const ans = await prompt.ask(`  ${paint.yellow('?')} Разрешить? ${paint.gray(optsHint)}: `);
            if (!ans) return 'deny';
            const k = ans.trim().toLowerCase();
            if (k === 'a' || k === 'all' || k === 'always' || k === 'в') {
              return permEval.dangerous ? 'allow' : 'always';
            }
            if (k === 'y' || k === 'yes' || k === 'д' || k === 'да') {
              return 'allow';
            }
            return 'deny';
          },
          onToolResult: ({ call, preview, result }) => {
            spinner.stop();
            showHeaderOnce();
            ensureCleanLine();
            console.log(renderToolStatusLine({ call, preview, result }));
            if (result.ok && result.diff && result.diff.lines.length > 0) {
              console.log(renderDiff(result.diff));
            }
          },
          onNotice: (msg) => {
            spinner.stop();
            ensureCleanLine();
            console.log(`  ${paint.yellow('!')} ${paint.gray(msg)}`);
          },
          onLoopReset: () => {
            spinner.stop();
            ensureCleanLine();
            cliSpokenText = '';
            inThinkingBlock = false;
            spinner.start('Перезапуск ответа (анти-зацикливание)...');
          },
          onCompacted: ({ before, after }) => {
            spinner.stop();
            ensureCleanLine();
            console.log(`  ${paint.cyan('↻')} ${paint.gray(`Автосжатие контекста для сохранения скорости: ~${before} -> ~${after} ток.`)}`);
          },
        });

        spinner.stop();
        ensureCleanLine();
        if (wroteAnyText || turnResult.toolExecutions > 0) {
          console.log(renderTelemetry(turnResult.metrics, turnResult.contextUsage, agent.activeProtocol));
        }
        if (cliVoiceEnabled && cliSpokenText.trim()) {
          await voiceMgr.speakDirect(cliSpokenText).catch(() => {});
        }
        console.log(hr());
      } catch (err) {
        spinner.stop();
        ensureCleanLine();
        if (err.name === 'AbortError') {
          console.log(`  ${paint.yellow('■')} ${paint.gray('Генерация остановлена.')}`);
        } else {
          console.log(`  ${paint.red('✗')} Ошибка: ${err.message}`);
        }
      } finally {
        activeAbortController = null;
        if (process.stdout.isTTY) {
          process.stdout.write('\x1b]0;OllamaCode — Локальный AI-агент\x07');
        }
      }
    }
  } finally {
    if (webHandle) await webHandle.close().catch(() => {});
    mcpManager.closeAll();
    await tools.closeBrowser().catch(() => {});
    prompt.close();
    client.destroy();
  }

  return 0;
}
