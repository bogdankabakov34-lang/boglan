import fs from 'node:fs';
import path from 'node:path';
import {
  RECOMMENDED_MODELS,
  calculateOptimalNumCtx,
  discoverOllama,
  startOllamaDaemon,
} from './ollama.js';
import {
  PERMISSION_MODES,
  PERMISSION_MODE_META,
  PermissionManager,
} from './permissions.js';
import { ToolExecutor, UndoManager } from './tools.js';
import { ContextManager } from './context.js';
import { AgentEngine } from './agent.js';
import {
  LinePrompt,
  Spinner,
  c,
  hr,
  paint,
  renderBanner,
  renderBenchmarkTable,
  renderDiff,
  renderModelsList,
  renderPanel,
  renderPermissionDialog,
  renderTelemetry,
} from './ui.js';

const VERSION = '1.0.0';

const SLASH_COMMANDS = [
  '/help',
  '/model',
  '/models',
  '/pull',
  '/perm',
  '/dir',
  '/undo',
  '/diff',
  '/ctx',
  '/mode',
  '/protocol',
  '/think',
  '/bench',
  '/compact',
  '/clear',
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
    think: false,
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
      case '--think':
        opts.think = true;
        break;
      default:
        break;
    }
  }
  return opts;
}

function mapPermShortcut(input) {
  const v = String(input || '').trim().toLowerCase();
  if (v === '1' || v === 'workspace' || v === 'workspace-auto' || v === 'w' || v === '') {
    return PERMISSION_MODES.WORKSPACE_AUTO;
  }
  if (v === '2' || v === 'ask' || v === 'ask-each' || v === 'safe') {
    return PERMISSION_MODES.ASK_EACH;
  }
  if (v === '3' || v === 'full' || v === 'full-computer' || v === 'auto' || v === 'all') {
    return PERMISSION_MODES.FULL_COMPUTER;
  }
  if (v === '4' || v === 'readonly' || v === 'read-only' || v === 'ro' || v === 'chat') {
    return PERMISSION_MODES.READ_ONLY;
  }
  return null;
}

function printCliHelp() {
  console.log(`
OllamaCode v${VERSION} — быстрый локальный AI-кодер по типу OpenCode (оптимизирован для 3B–10B Ollama)

Использование:
  ollamacode [опции]

Опции:
  -d, --dir <путь>          Рабочая папка проекта (по умолчанию текущая)
  -m, --model <имя>         Сразу выбрать модель Ollama (например, qwen2.5-coder:7b)
  -H, --host <url>          Адрес Ollama (по умолчанию автопоиск 127.0.0.1:11434 / OLLAMA_HOST)
  --ctx <число>             Размер контекста num_ctx (по умолчанию автоподбор 4096–8192)
  --mode <agent|fast|chat>  Режим работы (по умолчанию agent)
  --protocol <auto|tag|native> Протокол инструментов (по умолчанию auto -> быстрый tag для 3B–10B)
  --perm <workspace|ask|full|readonly> Предустановить уровень доступа к компьютеру
  --think                   Включить режим размышлений для thinking-моделей (qwen3, deepseek-r1)
  -h, --help                Показать справку
  -v, --version             Показать версию
`);
}

function printSlashHelp() {
  const lines = [
    `${paint.cyan('/model')} ${paint.gray('[имя]')}          Показать найденные модели Ollama и переключить модель`,
    `${paint.cyan('/pull')} ${paint.gray('<модель>')}        Скачать модель из Ollama (например: /pull qwen2.5-coder:7b)`,
    `${paint.cyan('/perm')} ${paint.gray('[режим]')}         Изменить права доступа к ПК (workspace | ask | full | readonly)`,
    `${paint.cyan('/dir')} ${paint.gray('<путь>')}           Сменить рабочую папку`,
    `${paint.cyan('/undo')} ${paint.gray('[list]')}          Откатить последнее изменение файла (или список правок)`,
    `${paint.cyan('/diff')}                 Показать цветные diff всех изменений за сессию`,
    `${paint.cyan('/bench')}                Сравнить скорость чистой консоли (ollama run) vs OllamaCode`,
    `${paint.cyan('/ctx')} ${paint.gray('<размер>')}         Установить num_ctx (2048, 4096, 8192, 16384)`,
    `${paint.cyan('/mode')} ${paint.gray('<agent|fast|chat>')} Переключить режим скорости и инструментов`,
    `${paint.cyan('/protocol')} ${paint.gray('<auto|tag|native>')} Переключить протокол вызова инструментов`,
    `${paint.cyan('/think')} ${paint.gray('<on|off>')}       Вкл/выкл скрытые размышления (для qwen3, deepseek-r1)`,
    `${paint.cyan('/compact')}              Сжать историю диалога для освобождения контекста`,
    `${paint.cyan('/clear')}                Очистить историю чата`,
    `${paint.cyan('/status')}               Показать состояние Ollama, VRAM, контекста и прав`,
    `${paint.cyan('/exit')}                 Выход из программы`,
    '',
    `${paint.bold('Советы для максимальной скорости на 3B–10B:')}`,
    `  ${paint.green('•')} Упоминайте файлы через ${paint.cyan('@путь/файл.js')} — файл сразу прикрепится без лишнего шага!`,
    `  ${paint.green('•')} В конце строки ${paint.cyan('\\')} позволяет ввести многострочный запрос.`,
    `  ${paint.green('•')} ${paint.cyan('Ctrl+C')} во время ответа мгновенно останавливает генерацию без выхода.`,
  ];
  console.log(renderPanel('КОМАНДЫ OLLAMACODE', lines, c.brightCyan));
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
 * Ask user for computer access permissions right at startup (or via /perm).
 */
async function runPermissionGate(prompt, permissions, { allowDirChange = true } = {}) {
  while (true) {
    console.log(renderPermissionDialog(permissions.workspaceDir));
    const answer = await prompt.ask(`\n${paint.yellow('❯')} Ваш выбор ${paint.gray('[1/2/3/4/d, Enter=1]')}: `);
    if (answer === null) return false;

    const trimmed = answer.trim();
    if (allowDirChange && (trimmed.toLowerCase() === 'd' || trimmed.toLowerCase() === 'dir')) {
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

    const chosenMode = mapPermShortcut(trimmed);
    if (!chosenMode) {
      console.log(paint.red('  Введите 1, 2, 3, 4 или d.'));
      continue;
    }

    permissions.setMode(chosenMode);
    const meta = permissions.getModeMeta();
    console.log(
      `\n${paint.green('✓')} Доступ к ПК настроен: ${paint.bold(meta.shortLabel)} ${paint.gray(`(${permissions.workspaceDir})`)}`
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
            const barWidth = 24;
            const filled = Math.round((pct / 100) * barWidth);
            const bar = `${'█'.repeat(filled)}${'░'.repeat(barWidth - filled)}`;
            if (process.stdout.isTTY) {
              process.stdout.write(`\r\x1b[2K  ${paint.cyan(bar)} ${String(pct).padStart(3)}% ${paint.gray(status)}`);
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
 * Interactive model selection when multiple models are found or none exist yet.
 */
async function selectInitialModel(prompt, discovery, explicitModelName, explicitCtx) {
  let current = discovery;

  // Handle Ollama server not running yet
  if (!current.connected) {
    const lines = [
      `${paint.red('Сервер Ollama не обнаружен')} ${paint.gray(`(проверены: ${current.triedHosts.join(', ')})`)}`,
    ];
    if (current.ollamaCli?.installed) {
      lines.push(`${paint.green('•')} Найдена установленная утилита: ${paint.bold(current.ollamaCli.version)}`);
      lines.push(`${paint.gray('Можно запустить сервер автоматически прямо сейчас (ollama serve).')}`);
    } else {
      lines.push(`${paint.yellow('•')} Установите Ollama с https://ollama.com и запустите его, либо укажите --host <url>.`);
    }
    console.log(renderPanel('ПОДКЛЮЧЕНИЕ К OLLAMA', lines, c.brightRed));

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

  // Connected! Check installed chat models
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
    console.log(renderPanel('МОДЕЛИ OLLAMA', recLines, c.brightYellow));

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

  // Explicit --model flag match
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

  // Immediately pre-warm the top-ranked 3B-10B model in the background while showing the list!
  const warmupPromise = current.client.warmupModel(topModel.name, topCtx, '30m').catch(() => ({ ok: false }));

  if (chatModels.length === 1) {
    console.log(
      renderPanel(
        `OLLAMA ПОДКЛЮЧЁН (${current.baseUrl})`,
        [
          `${paint.green('✓')} Найдена модель и выбрана автоматически:`,
          renderModelsList(current.models, topModel.name),
        ],
        c.brightGreen
      )
    );
    await warmupPromise;
    return { discovery: current, model: topModel, numCtx: topCtx };
  }

  // Multiple models found: show ranked list, Enter immediately selects recommended #1 (already warming up!)
  console.log(
    renderPanel(
      `НАЙДЕНО МОДЕЛЕЙ OLLAMA: ${chatModels.length} (${current.baseUrl})`,
      [
        renderModelsList(current.models, topModel.name),
        '',
        `${paint.gray('Рекомендована для 3B–10B:')} ${paint.bold(paint.green(topModel.name))} ${paint.gray('(прогревается в фоне)')}`,
      ],
      c.brightGreen
    )
  );

  const pickAns = await prompt.ask(
    `\n${paint.cyan('❯')} Номер модели ${paint.gray(`[1-${chatModels.length}, Enter=${topModel.name}]`)}: `
  );

  let selected = topModel;
  if (pickAns && pickAns.trim()) {
    const num = Number(pickAns.trim());
    if (Number.isInteger(num) && num >= 1 && num <= chatModels.length) {
      selected = chatModels[num - 1];
    } else {
      const byName = chatModels.find((m) => m.name.toLowerCase().includes(pickAns.trim().toLowerCase()));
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

  // 1. Display clean OpenCode-like banner immediately
  console.log(renderBanner());

  // 2. Start Ollama auto-discovery in PARALLEL while user reads the permission request!
  const discoveryPromise = discoverOllama({ explicitHost: opts.host });

  const permissions = new PermissionManager({ workspaceDir: opts.dir });
  const undoManager = new UndoManager();
  const tools = new ToolExecutor({ permissions, undoManager });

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

  // 3. Immediately request computer access permissions (unless explicitly passed via --perm)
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

  // 4. Await parallel Ollama auto-discovery (almost instant!) and warm up selected model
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

  const context = new ContextManager({ numCtx: initialCtx });
  const agent = new AgentEngine({
    client,
    permissions,
    tools,
    context,
    model: activeModel,
    mode: opts.mode,
    requestedProtocol: opts.protocol,
    think: opts.think,
    numCtx: initialCtx,
  });

  if (activeModel) {
    console.log(
      `\n${paint.green('⚡')} Готов к работе: ${paint.bold(paint.cyan(activeModel.name))} ` +
        `${paint.gray(`(${activeModel.parameterSize} · ctx=${agent.numCtx} · протокол=${agent.activeProtocol} · keep_alive=30m)`)}`
    );
    console.log(paint.gray('  Введите задачу (например: «создай файл hello.js») или /help для списка команд.\n'));
  } else {
    console.log(
      `\n${paint.yellow('!')} Модель пока не выбрана. Запустите Ollama и используйте ${paint.cyan('/model')} или ${paint.cyan('/pull qwen2.5-coder:7b')}.\n`
    );
  }

  // 5. Main OpenCode-style interactive REPL loop
  try {
    while (true) {
      const ctxStats = context.getUsageStats();
      const modelLabel = activeModel ? activeModel.name : 'нет модели';
      const permBadge = permissions.getModeMeta().badge;
      const statusHeader =
        `${paint.gray('[')}${paint.cyan(modelLabel)} ${paint.gray('·')} ` +
        `${paint.yellow(permBadge)} ${paint.gray('·')} ` +
        `${paint.gray(`${ctxStats.pct}% ctx`)}` +
        `${agent.mode !== 'agent' ? paint.gray(` · ${agent.mode}`) : ''}` +
        `${paint.gray(']')}`;

      console.log(statusHeader);

      let line = await prompt.ask(`${paint.bold(paint.cyan('❯'))} `);
      if (line === null) break;

      // Support multi-line continuation with trailing backslash `\`
      while (line.endsWith('\\')) {
        const cont = await prompt.ask(`${paint.gray('…')} `);
        if (cont === null) break;
        line = `${line.slice(0, -1)}\n${cont}`;
      }

      const trimmed = line.trim();
      if (!trimmed) continue;

      // Handle slash commands
      if (trimmed.startsWith('/')) {
        const [rawCmd, ...restParts] = trimmed.split(/\s+/);
        const cmd = rawCmd.toLowerCase();
        const argStr = restParts.join(' ').trim();

        if (cmd === '/exit' || cmd === '/quit' || cmd === '/q') {
          console.log(paint.gray('До встречи!'));
          break;
        }

        if (cmd === '/help' || cmd === '/h') {
          printSlashHelp();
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

        if (cmd === '/undo') {
          if (argStr === 'list') {
            const hist = undoManager.getHistory();
            if (hist.length === 0) {
              console.log(paint.gray('Изменений файлов за сессию пока нет.'));
            } else {
              for (const h of hist) {
                console.log(
                  `  ${paint.cyan(`#${h.id}`)} ${paint.bold(h.action)} ${permissions.formatDisplayPath(h.filePath)} ` +
                    `${paint.green(`+${h.diff?.added ?? 0}`)} ${paint.red(`-${h.diff?.removed ?? 0}`)}`
                );
              }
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
            console.log('Укажите имя модели, например: /pull qwen2.5-coder:7b');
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
            console.log(renderPanel('ДОСТУПНЫЕ МОДЕЛИ OLLAMA', [renderModelsList(allModels, activeModel?.name)], c.brightCyan));
            const ans = await prompt.ask(`${paint.cyan('❯')} Выберите номер модели ${paint.gray('[Enter = оставить текущую]')}: `);
            if (!ans || !ans.trim()) continue;
            const idx = Number(ans.trim());
            if (Number.isInteger(idx) && idx >= 1 && idx <= chatModels.length) {
              chosen = chatModels[idx - 1];
            } else {
              chosen = chatModels.find((m) => m.name.toLowerCase().includes(ans.trim().toLowerCase()));
            }
            if (!chosen) {
              console.log(paint.red('Модель не распознана.'));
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
            `${paint.green('✓')} Активная модель: ${paint.bold(activeModel.name)} ${paint.gray(`(${activeModel.parameterSize} · ctx=${agent.numCtx} · протокол=${agent.activeProtocol})`)}`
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

        if (cmd === '/status') {
          const stats = context.getUsageStats();
          const lines = [
            `Ollama хост:      ${paint.cyan(client.baseUrl)}`,
            `Модель:           ${activeModel ? paint.bold(activeModel.name) : paint.yellow('не выбрана')} ${activeModel ? paint.gray(`(${activeModel.parameterSize} · ${activeModel.quantization || 'default'})`) : ''}`,
            `Режим / Протокол: ${paint.bold(agent.mode)} / ${paint.bold(agent.activeProtocol)} ${paint.gray(`(think=${agent.think ? 'on' : 'off'})`)}`,
            `Контекст:         ${stats.estimated} / ${stats.numCtx} токенов (${stats.pct}%), сжатий: ${stats.compactions}`,
            `Рабочая папка:    ${paint.cyan(permissions.workspaceDir)}`,
            `Права доступа:    ${paint.yellow(permissions.getModeMeta().shortLabel)}`,
            `Правок в /undo:   ${undoManager.getHistory().length}`,
          ];
          console.log(renderPanel('СОСТОЯНИЕ СЕССИИ', lines, c.brightCyan));
          continue;
        }

        console.log(`${paint.yellow('!')} Неизвестная команда: ${cmd}. Введите ${paint.cyan('/help')}.`);
        continue;
      }

      // Regular user prompt -> run streaming agent turn!
      if (!activeModel) {
        console.log(`${paint.yellow('!')} Модель Ollama не подключена. Используйте ${paint.cyan('/model')} или ${paint.cyan('/pull qwen2.5-coder:7b')}.`);
        continue;
      }

      activeAbortController = new AbortController();
      const spinner = new Spinner('Генерация...');
      let wroteAnyText = false;
      let inThinkingBlock = false;
      let endsWithNewline = true;

      const ensureNewline = () => {
        if (!endsWithNewline) {
          process.stdout.write('\n');
          endsWithNewline = true;
        }
      };

      spinner.start();
      try {
        const turnResult = await agent.runTurn(trimmed, {
          signal: activeAbortController.signal,
          onStepStart: (step) => {
            if (step > 1) {
              spinner.start(`Шаг ${step}...`);
            }
          },
          onFirstToken: () => {
            spinner.stop();
          },
          onThinking: (chunk) => {
            if (!inThinkingBlock) {
              inThinkingBlock = true;
              process.stdout.write(`${paint.gray('[размышление] ')}`);
            }
            process.stdout.write(paint.gray(chunk));
            endsWithNewline = chunk.endsWith('\n');
          },
          onText: (chunk) => {
            if (inThinkingBlock) {
              inThinkingBlock = false;
              ensureNewline();
            }
            process.stdout.write(chunk);
            wroteAnyText = true;
            endsWithNewline = chunk.endsWith('\n');
          },
          onToolStart: ({ tag, attrs }) => {
            spinner.stop();
            ensureNewline();
            const target = attrs?.path || attrs?.query || attrs?.name || '';
            const label = target ? `${tag} ${target}` : tag;
            console.log(`  ${paint.cyan('▸')} ${paint.gray(label)}...`);
          },
          onPermissionRequest: async ({ call, preview, permEval }) => {
            spinner.stop();
            ensureNewline();
            const panelAccent = permEval.dangerous ? c.brightRed : c.brightYellow;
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
            ensureNewline();
            const icon = result.ok ? paint.green('✓') : result.denied ? paint.yellow('⊘') : paint.red('✗');
            const firstLine = (result.output || '').split('\n')[0];
            console.log(`  ${icon} ${paint.bold(call.name)} ${paint.gray(preview.displayPath || '')} ${paint.dim('—')} ${firstLine}`);
            if (result.ok && result.diff && result.diff.lines.length > 0) {
              console.log(renderDiff(result.diff));
            }
          },
          onNotice: (msg) => {
            spinner.stop();
            ensureNewline();
            console.log(`  ${paint.yellow('!')} ${paint.gray(msg)}`);
          },
          onCompacted: ({ before, after }) => {
            spinner.stop();
            ensureNewline();
            console.log(`  ${paint.cyan('↻')} ${paint.gray(`Автосжатие контекста для сохранения скорости: ~${before} -> ~${after} ток.`)}`);
          },
        });

        spinner.stop();
        ensureNewline();
        if (wroteAnyText || turnResult.toolExecutions > 0) {
          console.log(renderTelemetry(turnResult.metrics, turnResult.contextUsage, agent.activeProtocol));
        }
        console.log(hr());
      } catch (err) {
        spinner.stop();
        ensureNewline();
        if (err.name === 'AbortError') {
          console.log(`  ${paint.yellow('■')} ${paint.gray('Генерация остановлена.')}`);
        } else {
          console.log(`  ${paint.red('✗')} Ошибка: ${err.message}`);
        }
      } finally {
        activeAbortController = null;
      }
    }
  } finally {
    prompt.close();
    client.destroy();
  }

  return 0;
}
