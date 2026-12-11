import readline from 'node:readline';

const USE_COLOR =
  process.env.NO_COLOR === undefined &&
  (process.env.FORCE_COLOR === '1' || Boolean(process.stdout.isTTY));

const USE_TRUECOLOR =
  USE_COLOR &&
  (process.env.FORCE_COLOR === '1' ||
    /truecolor|24bit/i.test(process.env.COLORTERM || '') ||
    Boolean(process.env.WT_SESSION) ||
    Boolean(process.env.TERM_PROGRAM) ||
    /256color|kitty|ghostty|wezterm|xterm/i.test(process.env.TERM || '') ||
    process.platform === 'win32');

const fgRgb = (r, g, b, fallbackCode) => {
  if (!USE_COLOR) return '';
  return USE_TRUECOLOR ? `\x1b[38;2;${r};${g};${b}m` : `\x1b[${fallbackCode}m`;
};

const bgRgb = (r, g, b, fallbackCode = null) => {
  if (!USE_COLOR) return '';
  if (USE_TRUECOLOR) return `\x1b[48;2;${r};${g};${b}m`;
  return fallbackCode ? `\x1b[${fallbackCode}m` : '';
};

const ansi = (code) => (USE_COLOR ? `\x1b[${code}m` : '');

export const THEMES = {
  opencode: {
    name: 'opencode',
    label: 'OpenCode (Индиго / Циан)',
    primary: [56, 189, 248, '96'],      // Sky cyan #38BDF8
    secondary: [167, 139, 250, '95'],   // Soft violet #A78BFA
    accent: [94, 234, 212, '96'],       // Mint teal #5EEAD4
    success: [74, 222, 128, '92'],      // Emerald #4ADE80
    warning: [251, 191, 36, '93'],      // Warm amber #FBBF24
    danger: [251, 113, 133, '91'],      // Soft rose #FB7185
    text: [241, 245, 249, '97'],        // Crisp off-white #F1F5F9
    muted: [148, 163, 184, '90'],       // Cool slate #94A3B8
    border: [71, 85, 105, '90'],        // Slate border #475569
    surfaceBg: [24, 31, 44, null],      // Subtle card tint #181F2C
    codeBg: [19, 26, 38, null],         // Inline code pill #131A26
    diffAddBg: [16, 40, 30, null],      // Dark emerald tint
    diffDelBg: [48, 20, 28, null],      // Dark rose tint
    selectBg: [30, 41, 59, null],       // Active menu highlight #1E293B
    grad: [
      [56, 189, 248],
      [129, 140, 248],
      [192, 132, 252],
    ],
  },
  emerald: {
    name: 'emerald',
    label: 'Emerald (Изумруд / Графит)',
    primary: [52, 211, 153, '92'],
    secondary: [45, 212, 191, '96'],
    accent: [163, 230, 53, '92'],
    success: [74, 222, 128, '92'],
    warning: [250, 204, 21, '93'],
    danger: [248, 113, 113, '91'],
    text: [236, 253, 245, '97'],
    muted: [148, 163, 184, '90'],
    border: [63, 98, 86, '90'],
    surfaceBg: [18, 32, 28, null],
    codeBg: [14, 26, 22, null],
    diffAddBg: [14, 42, 30, null],
    diffDelBg: [48, 20, 24, null],
    selectBg: [22, 46, 38, null],
    grad: [
      [16, 185, 129],
      [45, 212, 191],
      [163, 230, 53],
    ],
  },
  amber: {
    name: 'amber',
    label: 'Amber (Янтарь / Карбон)',
    primary: [251, 191, 36, '93'],
    secondary: [251, 146, 60, '93'],
    accent: [253, 224, 71, '93'],
    success: [74, 222, 128, '92'],
    warning: [251, 146, 60, '93'],
    danger: [248, 113, 113, '91'],
    text: [250, 250, 249, '97'],
    muted: [168, 162, 158, '90'],
    border: [87, 83, 78, '90'],
    surfaceBg: [34, 30, 26, null],
    codeBg: [28, 25, 23, null],
    diffAddBg: [18, 40, 26, null],
    diffDelBg: [50, 22, 22, null],
    selectBg: [48, 40, 32, null],
    grad: [
      [245, 158, 11],
      [251, 146, 60],
      [253, 224, 71],
    ],
  },
};

let activeTheme = THEMES.opencode;

export const c = {};

function rebuildPalette() {
  const t = activeTheme;
  Object.assign(c, {
    reset: ansi('0'),
    bold: ansi('1'),
    dim: ansi('2'),
    italic: ansi('3'),
    underline: ansi('4'),
    inverse: ansi('7'),

    primary: fgRgb(...t.primary),
    secondary: fgRgb(...t.secondary),
    accent: fgRgb(...t.accent),
    success: fgRgb(...t.success),
    warning: fgRgb(...t.warning),
    danger: fgRgb(...t.danger),
    text: fgRgb(...t.text),
    muted: fgRgb(...t.muted),
    border: fgRgb(...t.border),

    surfaceBg: bgRgb(...t.surfaceBg),
    codeBg: bgRgb(...t.codeBg),
    diffAddBg: bgRgb(...t.diffAddBg),
    diffDelBg: bgRgb(...t.diffDelBg),
    selectBg: bgRgb(...t.selectBg),

    // Backwards-compatible semantic aliases
    cyan: fgRgb(...t.primary),
    brightCyan: fgRgb(...t.primary),
    green: fgRgb(...t.success),
    brightGreen: fgRgb(...t.success),
    yellow: fgRgb(...t.warning),
    brightYellow: fgRgb(...t.warning),
    red: fgRgb(...t.danger),
    brightRed: fgRgb(...t.danger),
    magenta: fgRgb(...t.secondary),
    gray: fgRgb(...t.muted),
    white: fgRgb(...t.text),

    // Syntax highlighting colors
    synKeyword: fgRgb(192, 132, 252, '95'),
    synString: fgRgb(134, 239, 172, '92'),
    synNumber: fgRgb(253, 186, 116, '93'),
    synComment: `${ansi('3')}${fgRgb(100, 116, 139, '90')}`,
    synFn: fgRgb(96, 165, 250, '94'),
  });
}

rebuildPalette();

export function setTheme(name) {
  const key = String(name || '').trim().toLowerCase();
  if (!THEMES[key]) return false;
  activeTheme = THEMES[key];
  rebuildPalette();
  return true;
}

export function getTheme() {
  return activeTheme;
}

export const paint = {
  bold: (s) => `${c.bold}${s}${c.reset}`,
  dim: (s) => `${c.dim}${s}${c.reset}`,
  italic: (s) => `${c.italic}${s}${c.reset}`,
  gray: (s) => `${c.muted}${s}${c.reset}`,
  border: (s) => `${c.border}${s}${c.reset}`,
  text: (s) => `${c.text}${s}${c.reset}`,
  cyan: (s) => `${c.primary}${s}${c.reset}`,
  accent: (s) => `${c.accent}${s}${c.reset}`,
  green: (s) => `${c.success}${s}${c.reset}`,
  yellow: (s) => `${c.warning}${s}${c.reset}`,
  red: (s) => `${c.danger}${s}${c.reset}`,
  magenta: (s) => `${c.secondary}${s}${c.reset}`,
  pill: (label, fg = c.primary) =>
    USE_TRUECOLOR
      ? `${c.surfaceBg}${fg}${c.bold} ${label} ${c.reset}`
      : `${fg}[${label}]${c.reset}`,
  badge: (label, fg = c.muted) =>
    USE_TRUECOLOR
      ? `${c.codeBg}${fg} ${label} ${c.reset}`
      : `${fg}[${label}]${c.reset}`,
};

export function stripAnsi(str) {
  return String(str ?? '').replace(/\x1b\[[0-9;]*m/g, '');
}

export function termWidth() {
  return Math.min(104, Math.max(58, process.stdout.columns || 86));
}

export function hr(char = '─') {
  return `${c.border}${char.repeat(Math.min(78, termWidth() - 2))}${c.reset}`;
}

/**
 * Apply a smooth horizontal TrueColor gradient across a string.
 */
function gradientText(str, stops = activeTheme.grad) {
  if (!USE_COLOR) return str;
  if (!USE_TRUECOLOR) return `${c.bold}${c.primary}${str}${c.reset}`;
  const chars = [...str];
  const len = Math.max(1, chars.length - 1);
  let out = c.bold;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === ' ') {
      out += ' ';
      continue;
    }
    const t = i / len;
    const seg = t * (stops.length - 1);
    const idx = Math.min(stops.length - 2, Math.floor(seg));
    const localT = seg - idx;
    const a = stops[idx];
    const b = stops[idx + 1];
    const r = Math.round(a[0] + (b[0] - a[0]) * localT);
    const g = Math.round(a[1] + (b[1] - a[1]) * localT);
    const bl = Math.round(a[2] + (b[2] - a[2]) * localT);
    out += `\x1b[38;2;${r};${g};${bl}m${ch}`;
  }
  return `${out}${c.reset}`;
}

/**
 * Render an OpenCode-style left-accent card panel (aligns cleanly across all terminals).
 */
export function renderPanel(title, lines, accent = null) {
  const color = accent || c.primary;
  const width = Math.min(74, termWidth() - 4);
  const titleVisibleLen = stripAnsi(title).length;
  const topLineLen = Math.max(4, width - titleVisibleLen - 5);
  const bar = `${color}│${c.reset}`;
  const top = `${color}╭─ ${c.bold}${title}${c.reset} ${c.border}${'─'.repeat(topLineLen)}${c.reset}`;
  const bottom = `${color}╰${c.border}${'─'.repeat(width)}${c.reset}`;
  const flatLines = lines.flatMap((l) => String(l).split('\n'));
  const body = flatLines.map((l) => `${bar} ${l}`).join('\n');
  return `\n${top}\n${body}\n${bottom}`;
}

/**
 * Compact geometric OpenCode-style splash banner with TrueColor gradient.
 */
export function renderBanner() {
  const logoLines = [
    ' ▄▀▀▄ █   █   ▄▀▄ █▄ ▄█ ▄▀▄   ▄▀▀▀ ▄▀▀▄ █▀▄ █▀▀',
    ' █  █ █   █   █▀█ █ ▀ █ █▀█   █    █  █ █ █ █▀▀',
    '  ▀▀  ▀▀▀ ▀▀▀ ▀ ▀ ▀   ▀ ▀ ▀    ▀▀▀  ▀▀  ▀▀  ▀▀▀',
  ];

  const pills = [
    paint.pill('v1.0', c.primary),
    paint.badge('3B–10B Turbo', c.secondary),
    paint.badge('KV-Cache', c.success),
    paint.badge('Скорость консоли', c.accent),
  ].join(' ');

  const lines = [
    ...logoLines.map((l) => gradientText(l)),
    '',
    `  ${pills}`,
    `  ${paint.gray('Локальный AI-кодер по типу OpenCode · автопоиск Ollama · /help · /theme')}`,
  ];
  return renderPanel('LOCAL CODING AGENT', lines, c.primary);
}

/**
 * Render the immediate startup permission dialog requesting computer access.
 */
export function renderPermissionDialog(workspaceDir) {
  const lines = [
    `${paint.bold(paint.text('Программа запрашивает разрешение на подключение к компьютеру'))}`,
    `${paint.gray('Рабочая папка:')} ${paint.cyan(workspaceDir)}`,
    '',
    `${paint.gray('Полное управление компьютером:')}`,
    `  ${paint.green('●')} Создание, чтение, копирование и перемещение любых файлов и папок`,
    `  ${paint.green('●')} Редактирование и удаление файлов/папок ${paint.gray('(авто-бэкап /undo)')}`,
    `  ${paint.yellow('●')} Запуск программ, PowerShell/cmd/bash и системных команд`,
    '',
    `${paint.bold(paint.text('Выберите уровень доступа:'))}`,
    `  ${paint.cyan('[1]')} ${paint.bold('Полный доступ к файлам и системе ПК')} ${paint.badge('Рекомендуется', c.success)}`,
    `      ${paint.gray('Свободная работа со всеми папками (Рабочий стол, диски, проекты) и командами ПК.')}`,
    `  ${paint.cyan('[2]')} ${paint.bold('Только рабочая папка')} ${paint.badge('Проект', c.primary)}`,
    `      ${paint.gray('Авто-работа внутри рабочей папки; выход за пределы и команды — по запросу.')}`,
    `  ${paint.cyan('[3]')} ${paint.bold('Подтверждать каждое изменение')} ${paint.badge('Безопасный', c.warning)}`,
    `      ${paint.gray('Чтение без вопросов; перед каждой правкой — цветной diff и запрос [y/n/a].')}`,
    `  ${paint.cyan('[4]')} ${paint.bold('Только чтение / режим чата')}`,
    `      ${paint.gray('Запись и команды отключены (можно включить позже командой /perm).')}`,
    `  ${paint.gray('[d] Изменить рабочую папку перед стартом')}`,
  ];
  return renderPanel('ЗАПРОС РАЗРЕШЕНИЯ НА ПОДКЛЮЧЕНИЕ К ПК', lines, c.warning);
}

/**
 * Render discovered Ollama models table with aligned columns and pill badges.
 */
export function renderModelsList(models, activeModelName = null) {
  if (!models || models.length === 0) {
    return paint.yellow('  Локальные модели Ollama не найдены.');
  }
  const maxNameLen = Math.min(26, Math.max(16, ...models.map((m) => (m.name || '').length)));
  const rows = [];
  let chatIndex = 0;
  for (const m of models) {
    const paddedName = (m.name || '').padEnd(maxNameLen);
    if (m.isEmbedding) {
      rows.push(
        `  ${paint.gray(' · ')}   ${paint.gray(paddedName)}  ${paint.gray('[embedding — не для чата]')}`
      );
      continue;
    }
    chatIndex++;
    const num = paint.cyan(`[${chatIndex}]`);
    const activeMark = m.name === activeModelName ? paint.green('● ') : paint.gray('○ ');
    const nameStr =
      m.name === activeModelName ? paint.bold(paint.green(paddedName)) : paint.bold(paint.text(paddedName));
    const meta = [
      m.parameterSize || '?',
      m.quantization || '',
      m.sizeHuman || '',
    ]
      .filter(Boolean)
      .join(' · ')
      .padEnd(21);

    const badges = [];
    if (m.isLoaded) badges.push(paint.badge('в памяти', c.success));
    if (m.isOptimalSize) badges.push(paint.badge('★ 3-10B', c.primary));
    if (m.isCodingModel) badges.push(paint.badge('код', c.secondary));
    if (m.supportsVision) badges.push(paint.badge('фото', c.accent));
    if (m.supportsTools) badges.push(paint.gray('tools'));
    if (m.supportsThinking) badges.push(paint.gray('think'));

    rows.push(`  ${num} ${activeMark}${nameStr}  ${paint.gray(meta)}  ${badges.join(' ')}`);
  }
  return rows.join('\n');
}

/**
 * Build a crisp 10-slot visual progress meter for context window usage.
 */
export function renderContextGauge(pct, slots = 10) {
  const clamped = Math.max(0, Math.min(100, Math.round(pct || 0)));
  const filled = Math.round((clamped / 100) * slots);
  const barColor = clamped >= 75 ? c.danger : clamped >= 50 ? c.warning : c.success;
  const bar = `${barColor}${'█'.repeat(filled)}${c.border}${'░'.repeat(slots - filled)}${c.reset}`;
  return `${bar} ${barColor}${clamped}%${c.reset}`;
}

/**
 * Render the OpenCode-style interactive prompt header with model status, permission badge & ctx gauge.
 */
export function renderPromptFrame({ modelName, paramSize, permBadge, ctxPct, mode, protocol }) {
  const dot = modelName ? `${c.success}●${c.reset}` : `${c.warning}○${c.reset}`;
  const modelText = modelName
    ? `${c.bold}${c.primary}${modelName}${c.reset}${paramSize ? ` ${c.muted}${paramSize}${c.reset}` : ''}`
    : `${c.warning}нет модели${c.reset}`;
  const modeTag = mode && mode !== 'agent' ? ` ${c.border}·${c.reset} ${c.secondary}${mode}${c.reset}` : '';
  const protoTag = protocol && protocol !== 'none' ? ` ${c.border}·${c.reset} ${c.muted}${protocol}${c.reset}` : '';
  const permText = `${c.warning}${permBadge}${c.reset}`;
  const gauge = renderContextGauge(ctxPct, 8);

  const left = `${c.border}╭─${c.reset} ${dot} ${modelText}${protoTag}${modeTag} ${c.border}·${c.reset} ${permText}`;
  const right = `${c.muted}ctx${c.reset} ${gauge}`;
  const width = Math.min(78, termWidth() - 2);
  const gap = Math.max(2, width - stripAnsi(left).length - stripAnsi(right).length);
  return `${left} ${c.border}${'─'.repeat(gap - 1)}${c.reset} ${right}`;
}

/**
 * Render assistant reply header tag.
 */
export function renderAssistantHeader(modelName) {
  return `  ${c.secondary}◆${c.reset} ${c.bold}${c.text}${modelName}${c.reset}`;
}

/**
 * Render a styled tool action pill line.
 */
export function renderToolStatusLine({ call, preview, result }) {
  const icon = result.ok ? `${c.success}✓${c.reset}` : result.denied ? `${c.warning}⊘${c.reset}` : `${c.danger}✗${c.reset}`;
  const toolColors = {
    create_folder: c.success,
    write_file: c.success,
    edit_file: c.success,
    move_file: c.accent,
    copy_file: c.accent,
    read_file: c.primary,
    list_files: c.primary,
    search_files: c.secondary,
    delete_file: c.danger,
    run_command: c.warning,
    browser: c.secondary,
  };
  const toolColor = toolColors[call.name] || c.primary;
  const firstLine = (result.output || '').split('\n')[0];
  const badgeName = call.name === 'browser' && result.browserAction ? `browser:${result.browserAction}` : call.name;
  const badge = paint.badge(badgeName, toolColor);
  const shownPath = result.fullPath || preview.displayPath || '';
  const target = shownPath ? ` ${paint.bold(paint.text(shownPath))}` : '';
  return `  ${icon} ${badge}${target} ${c.border}—${c.reset} ${paint.gray(firstLine)}`;
}

/**
 * Render colored unified diff with subtle row background tint & clean gutter.
 */
export function renderDiff(diff, title = '') {
  if (!diff || !diff.lines || diff.lines.length === 0) return '';
  const out = [];
  const bar = `${c.border}│${c.reset}`;
  if (title) {
    out.push(
      `  ${c.border}╭─${c.reset} ${paint.badge('DIFF', c.primary)} ${paint.bold(title)} ${paint.green(`+${diff.added}`)} ${paint.red(`-${diff.removed}`)}`
    );
  }
  const padWidth = Math.min(72, Math.max(36, termWidth() - 12));
  for (const line of diff.lines) {
    if (line.type === '...') {
      out.push(`  ${bar} ${paint.gray('     ···')}`);
    } else if (line.type === '+') {
      const ln = String(line.newLine ?? '').padStart(4, ' ');
      const rawContent = `+ ${line.text}`;
      const padded = USE_TRUECOLOR && rawContent.length < padWidth ? rawContent.padEnd(padWidth) : rawContent;
      out.push(`  ${bar} ${c.muted}${ln}${c.reset} ${c.diffAddBg}${c.success}${padded}${c.reset}`);
    } else if (line.type === '-') {
      const ln = String(line.oldLine ?? '').padStart(4, ' ');
      const rawContent = `- ${line.text}`;
      const padded = USE_TRUECOLOR && rawContent.length < padWidth ? rawContent.padEnd(padWidth) : rawContent;
      out.push(`  ${bar} ${c.muted}${ln}${c.reset} ${c.diffDelBg}${c.danger}${padded}${c.reset}`);
    } else {
      const ln = String(line.newLine ?? line.oldLine ?? '').padStart(4, ' ');
      out.push(`  ${bar} ${c.muted}${ln}   ${line.text}${c.reset}`);
    }
  }
  if (diff.truncated) {
    out.push(`  ${bar} ${paint.gray('     ... (diff сокращён для компактности)')}`);
  }
  if (title) {
    out.push(`  ${c.border}╰${'─'.repeat(Math.min(54, termWidth() - 6))}${c.reset}`);
  }
  return out.join('\n');
}

/**
 * Render compact speed & context telemetry footer after each assistant turn.
 */
export function renderTelemetry(metrics, contextUsage, protocol) {
  const sep = ` ${c.border}│${c.reset} `;
  const parts = [];
  if (metrics.ttftMs > 0) {
    const ttftColor = metrics.ttftMs <= 500 ? c.success : metrics.ttftMs <= 1500 ? c.warning : c.danger;
    parts.push(`${c.muted}TTFT${c.reset} ${ttftColor}${metrics.ttftMs}мс${c.reset}`);
  }
  if (metrics.tokPerSec > 0) {
    parts.push(`${c.bold}${c.success}${metrics.tokPerSec} tok/s${c.reset}`);
  }
  if (metrics.evalCount > 0) {
    parts.push(`${c.muted}${metrics.evalCount} ток.${c.reset}`);
  }
  if (metrics.loadMs > 300) {
    parts.push(`${c.warning}загрузка ${metrics.loadMs}мс${c.reset}`);
  }
  if (typeof metrics.kvCachePct === 'number') {
    parts.push(`${c.accent}KV-кэш ~${metrics.kvCachePct}%${c.reset}`);
  }
  if (contextUsage) {
    const pctColor =
      contextUsage.pct >= 75 ? c.danger : contextUsage.pct >= 50 ? c.warning : c.muted;
    parts.push(`${c.muted}ctx${c.reset} ${pctColor}${contextUsage.estimated}/${contextUsage.numCtx} (${contextUsage.pct}%)${c.reset}`);
  }
  if (protocol) {
    parts.push(`${c.muted}${protocol}${c.reset}`);
  }
  return `  ${c.primary}⚡${c.reset} ${parts.join(sep)}`;
}

/**
 * Render side-by-side benchmark table with visual horizontal speed bars.
 */
export function renderBenchmarkTable(modelName, bench) {
  const maxSpeed = Math.max(1, bench.console.tokPerSec, bench.agentCold.tokPerSec, bench.agentWarm.tokPerSec);
  const makeBar = (speed, color) => {
    const slots = 16;
    const filled = Math.max(1, Math.round((speed / maxSpeed) * slots));
    return `${color}${'█'.repeat(filled)}${c.border}${'░'.repeat(slots - filled)}${c.reset}`;
  };

  const fmt = (m, barColor) =>
    `${makeBar(m.tokPerSec, barColor)}  ${c.bold}${barColor}${String(m.tokPerSec).padStart(5)} tok/s${c.reset}  ` +
    `${c.muted}TTFT ${String(m.ttftMs).padStart(4)}мс · промпт ${m.promptEvalCount} ток.${c.reset}`;

  const ratio =
    bench.console.tokPerSec > 0 && bench.agentWarm.tokPerSec > 0
      ? Math.round((bench.agentWarm.tokPerSec / bench.console.tokPerSec) * 100)
      : 100;

  const lines = [
    `${paint.gray('Модель:')} ${paint.bold(paint.cyan(modelName))}`,
    '',
    `  ${paint.bold('1. Консоль (ollama run)     ')}  ${fmt(bench.console, c.primary)}`,
    `  ${paint.bold('2. OllamaCode (1-й шаг)     ')}  ${fmt(bench.agentCold, c.secondary)}`,
    `  ${paint.bold('3. OllamaCode (KV-кэш тёпл.)')}  ${fmt(bench.agentWarm, c.success)}`,
    '',
    `  ${paint.green('✓')} Скорость генерации в диалоге: ${paint.bold(paint.green(`${ratio}%`))} от чистой консоли`,
  ];
  return renderPanel('БЕНЧМАРК СКОРОСТИ: КОНСОЛЬ vs OLLAMACODE', lines, c.success);
}

/**
 * Fast, zero-dependency syntax highlighter for a single line inside a fenced code block.
 */
const CODE_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'def',
  'default', 'delete', 'do', 'elif', 'else', 'enum', 'except', 'export', 'extends',
  'false', 'finally', 'fn', 'for', 'from', 'func', 'function', 'if', 'impl', 'import',
  'in', 'interface', 'let', 'match', 'new', 'nil', 'none', 'null', 'of', 'package',
  'pass', 'private', 'pub', 'public', 'raise', 'return', 'self', 'static', 'struct',
  'super', 'switch', 'this', 'throw', 'true', 'try', 'type', 'typeof', 'undefined',
  'var', 'void', 'while', 'with', 'yield',
]);

export function highlightCodeLine(line, lang = '') {
  if (!USE_COLOR || !line) return line;
  const trimmed = line.trimStart();
  const isHashComment = /^(py|python|sh|bash|zsh|yaml|yml|toml|rb|ruby|dockerfile)$/i.test(lang);
  if (trimmed.startsWith('//') || (isHashComment && trimmed.startsWith('#'))) {
    return `${c.synComment}${line}${c.reset}`;
  }

  let out = '';
  let i = 0;
  while (i < line.length) {
    const ch = line[i];

    // Line comments mid-line
    if (ch === '/' && line[i + 1] === '/') {
      out += `${c.synComment}${line.slice(i)}${c.reset}`;
      break;
    }
    if (isHashComment && ch === '#') {
      out += `${c.synComment}${line.slice(i)}${c.reset}`;
      break;
    }

    // Strings
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      out += `${c.synString}${line.slice(i, j)}${c.reset}`;
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[a-zA-Z0-9_$]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < line.length && /[0-9a-fA-FxX._]/.test(line[j])) j++;
      out += `${c.synNumber}${line.slice(i, j)}${c.reset}`;
      i = j;
      continue;
    }

    // Identifiers & keywords
    if (/[a-zA-Z_$]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[a-zA-Z0-9_$]/.test(line[j])) j++;
      const word = line.slice(i, j);
      if (CODE_KEYWORDS.has(word) || CODE_KEYWORDS.has(word.toLowerCase())) {
        out += `${c.synKeyword}${word}${c.reset}`;
      } else if (line[j] === '(') {
        out += `${c.synFn}${word}${c.reset}`;
      } else {
        out += `${c.text}${word}${c.reset}`;
      }
      i = j;
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

/**
 * Zero-lag streaming Markdown renderer for terminal output.
 *
 * - Prose tokens stream straight through to `write()` immediately (0ms line buffering!).
 * - Supports headings (#/##/###), bullet lists (- / *), **bold**, `inline code`,
 *   and fenced ```lang code blocks with styled borders & syntax highlighting.
 * - Passes raw text untouched when NO_COLOR is set.
 */
export class StreamingMarkdownRenderer {
  constructor({ write = (s) => process.stdout.write(s), enabled = USE_COLOR } = {}) {
    this.write = write;
    this.enabled = Boolean(enabled);
    this.atLineStart = true;
    this.inHeading = false;
    this.inBold = false;
    this.inInlineCode = false;
    this.inCodeBlock = false;
    this.codeLang = '';
    this.codeLineBuf = '';
    this.pending = '';
    this.endedWithNewline = true;
  }

  push(chunk) {
    if (!chunk) return;
    if (!this.enabled) {
      this.write(chunk);
      this.endedWithNewline = chunk.endsWith('\n');
      return;
    }
    this.pending += chunk;
    this._drain(false);
  }

  flush() {
    if (!this.enabled) return;
    this._drain(true);
    if (this.inCodeBlock) {
      if (this.codeLineBuf) {
        this._emitCodeLine(this.codeLineBuf, false);
        this.codeLineBuf = '';
      }
      this._emit(`\n  ${c.border}╰${'─'.repeat(Math.min(54, termWidth() - 6))}${c.reset}`);
      this.inCodeBlock = false;
    }
    if (this.pending) {
      this._emit(this.pending);
      this.pending = '';
    }
    if (this.inBold || this.inInlineCode || this.inHeading) {
      this._emit(c.reset);
      this.inBold = false;
      this.inInlineCode = false;
      this.inHeading = false;
    }
  }

  _emit(str) {
    if (!str) return;
    this.write(str);
    const plain = stripAnsi(str);
    if (plain.length > 0) {
      this.endedWithNewline = plain.endsWith('\n');
    }
  }

  _emitCodeLine(line, withNewline = true) {
    const highlighted = highlightCodeLine(line, this.codeLang);
    this._emit(`  ${c.secondary}│${c.reset} ${highlighted}${withNewline ? '\n' : ''}`);
  }

  _drain(eof) {
    while (this.pending.length > 0) {
      // Inside a fenced code block
      if (this.inCodeBlock) {
        const nl = this.pending.indexOf('\n');
        if (nl === -1) {
          this.codeLineBuf += this.pending;
          this.pending = '';
          // Prevent unbounded buffering on ultra-long minified lines
          if (this.codeLineBuf.length >= 160 && !this.codeLineBuf.trimStart().startsWith('`')) {
            this._emitCodeLine(this.codeLineBuf, false);
            this.codeLineBuf = '';
          }
          break;
        }
        const fullLine = this.codeLineBuf + this.pending.slice(0, nl);
        this.codeLineBuf = '';
        this.pending = this.pending.slice(nl + 1);

        if (/^\s*```\s*$/.test(fullLine)) {
          this._emit(`  ${c.border}╰${'─'.repeat(Math.min(54, termWidth() - 6))}${c.reset}\n`);
          this.inCodeBlock = false;
          this.codeLang = '';
          this.atLineStart = true;
        } else {
          this._emitCodeLine(fullLine, true);
        }
        continue;
      }

      // Line-start constructs: ``` code fence, headings (#), bullets (- / *)
      if (this.atLineStart) {
        // Check for opening ``` code fence
        if (this.pending.startsWith('`')) {
          if (!eof && (this.pending === '`' || this.pending === '``')) break;
          if (this.pending.startsWith('```')) {
            const nl = this.pending.indexOf('\n');
            if (nl === -1 && !eof) break;
            const headerLine = nl === -1 ? this.pending : this.pending.slice(0, nl);
            this.pending = nl === -1 ? '' : this.pending.slice(nl + 1);
            this.codeLang = headerLine.slice(3).trim();
            const label = this.codeLang ? ` ${this.codeLang} ` : ' code ';
            const barLen = Math.max(8, Math.min(52, termWidth() - 10) - label.length);
            this._emit(
              `  ${c.secondary}╭─${c.reset}${c.codeBg}${c.primary}${c.bold}${label}${c.reset}${c.border}${'─'.repeat(barLen)}${c.reset}\n`
            );
            this.inCodeBlock = true;
            this.codeLineBuf = '';
            this.atLineStart = false;
            continue;
          }
        }

        // Check for markdown heading (# / ## / ###)
        if (this.pending.startsWith('#')) {
          const m = this.pending.match(/^(#{1,4})([ \t]+)/);
          if (m) {
            this.pending = this.pending.slice(m[0].length);
            this.inHeading = true;
            this.atLineStart = false;
            this._emit(`${c.bold}${c.primary}`);
            continue;
          }
          if (!eof && /^#{1,4}$/.test(this.pending)) break;
        }

        // Check for bullet list item (- text or * text)
        if (this.pending.startsWith('- ') || this.pending.startsWith('* ')) {
          this.pending = this.pending.slice(2);
          this.atLineStart = false;
          this._emit(`  ${c.primary}•${c.reset} `);
          continue;
        }
        if (!eof && (this.pending === '-' || this.pending === '*')) break;

        this.atLineStart = false;
      }

      // Inline constructs: newline, `code`, **bold**
      const ch = this.pending[0];

      if (ch === '\n') {
        this.pending = this.pending.slice(1);
        if (this.inHeading) {
          this._emit(`${c.reset}\n`);
          this.inHeading = false;
        } else {
          this._emit('\n');
        }
        this.atLineStart = true;
        continue;
      }

      if (ch === '`') {
        this.pending = this.pending.slice(1);
        if (this.inInlineCode) {
          this.inInlineCode = false;
          this._emit(this.inHeading ? `${c.reset}${c.bold}${c.primary}` : this.inBold ? `${c.reset}${c.bold}` : c.reset);
        } else {
          this.inInlineCode = true;
          this._emit(`${c.codeBg}${c.primary}`);
        }
        continue;
      }

      if (!this.inInlineCode && ch === '*') {
        if (this.pending.length === 1 && !eof) break;
        if (this.pending.startsWith('**')) {
          this.pending = this.pending.slice(2);
          if (this.inBold) {
            this.inBold = false;
            this._emit(this.inHeading ? `${c.reset}${c.bold}${c.primary}` : c.reset);
          } else {
            this.inBold = true;
            this._emit(`${c.bold}${c.text}`);
          }
          continue;
        }
        this._emit('*');
        this.pending = this.pending.slice(1);
        continue;
      }

      // Fast-path: flush contiguous plain text chunk until next special char (\n, `, *)
      let nextSpecial = this.pending.length;
      for (let i = 1; i < this.pending.length; i++) {
        const sc = this.pending[i];
        if (sc === '\n' || sc === '`' || (!this.inInlineCode && sc === '*')) {
          nextSpecial = i;
          break;
        }
      }
      this._emit(this.pending.slice(0, nextSpecial));
      this.pending = this.pending.slice(nextSpecial);
    }
  }
}

/**
 * Smooth non-blocking spinner while waiting for first token (TTFT).
 */
export class Spinner {
  constructor(label = 'Думаю...') {
    this.label = label;
    this.frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
    this.idx = 0;
    this.timer = null;
    this.active = false;
    this.startedAt = 0;
  }

  start(label = null) {
    if (label) this.label = label;
    if (!process.stdout.isTTY || this.active) return;
    this.active = true;
    this.startedAt = Date.now();
    this._render();
    this.timer = setInterval(() => this._render(), 80);
    this.timer.unref?.();
  }

  update(label) {
    this.label = label;
    if (this.active) this._render();
  }

  _render() {
    if (!this.active) return;
    const elapsed = ((Date.now() - this.startedAt) / 1000).toFixed(1);
    const frame = this.frames[this.idx++ % this.frames.length];
    process.stdout.write(`\r\x1b[2K  ${paint.cyan(frame)} ${paint.gray(`${this.label}`)} ${paint.border(`(${elapsed}с)`)}`);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (process.stdout.isTTY) {
      process.stdout.write('\r\x1b[2K');
    }
  }
}

/**
 * Interactive line & arrow-key menu prompt controller.
 * - Uses native ↑/↓ + Enter + hotkey menus in TTY terminals.
 * - Uses clean buffered line reading in non-TTY / piped environments (tests, scripts).
 */
export class LinePrompt {
  constructor({ input = process.stdin, output = process.stdout, completer = null } = {}) {
    this.input = input;
    this.output = output;
    this.completer = completer;
    this.isTty = Boolean(input.isTTY && output.isTTY);
    this.closed = false;
    this.bufferedLines = [];
    this.waiters = [];
    this.history = [];
    this.sigIntHandler = null;
    this.rl = null;

    if (this.isTty) {
      this._createTtyRl();
    } else {
      this.rl = readline.createInterface({
        input,
        terminal: false,
      });
      this.rl.on('line', (line) => {
        if (this.waiters.length > 0) {
          this.waiters.shift()(line);
        } else {
          this.bufferedLines.push(line);
        }
      });
      this.rl.on('close', () => {
        this.closed = true;
        while (this.waiters.length > 0) {
          this.waiters.shift()(null);
        }
      });
    }
  }

  _createTtyRl() {
    if (this.rl) return;
    this.rl = readline.createInterface({
      input: this.input,
      output: this.output,
      terminal: true,
      completer: this.completer || undefined,
      historySize: 100,
      history: this.history,
    });
    if (this.sigIntHandler) {
      this.rl.on('SIGINT', this.sigIntHandler);
    }
    this.rl.on('close', () => {
      if (!this._recreating) {
        this.closed = true;
      }
    });
  }

  _suspendTtyRl() {
    if (!this.isTty || !this.rl) return;
    this._recreating = true;
    this.history = Array.isArray(this.rl.history) ? this.rl.history.slice(0, 100) : this.history;
    this.rl.close();
    this.rl = null;
    this._recreating = false;
  }

  ask(promptText = '') {
    if (this.isTty) {
      if (this.closed) return Promise.resolve(null);
      if (!this.rl) this._createTtyRl();
      return new Promise((resolve) => {
        let resolved = false;
        const onClose = () => {
          if (!resolved) {
            resolved = true;
            resolve(null);
          }
        };
        this.rl.once('close', onClose);
        this.rl.question(promptText, (answer) => {
          if (!resolved) {
            resolved = true;
            this.rl?.removeListener('close', onClose);
            resolve(answer);
          }
        });
      });
    }

    if (promptText) {
      this.output.write(promptText);
    }
    if (this.bufferedLines.length > 0) {
      return Promise.resolve(this.bufferedLines.shift());
    }
    if (this.closed) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      this.waiters.push(resolve);
    });
  }

  /**
   * Interactive arrow-key (↑/↓ + Enter + hotkeys) menu for TTY terminals.
   * Automatically degrades to clean numbered prompt in non-TTY / piped mode.
   */
  async selectInteractive({
    title,
    headerLines = [],
    options = [],
    footerHint = '↑/↓ выбор · Enter подтвердить · цифры 1-9',
    accent = c.primary,
    extraHotkeys = {},
    defaultIndex = 0,
    fallbackRender = null,
    fallbackPrompt = '❯ Выбор: ',
  }) {
    if (!this.isTty || options.length === 0) {
      if (fallbackRender) {
        console.log(fallbackRender());
      }
      const ans = await this.ask(fallbackPrompt);
      return { type: 'text', value: ans };
    }

    this._suspendTtyRl();
    readline.emitKeypressEvents(this.input);
    const prevRaw = Boolean(this.input.isRaw);
    this.input.setRawMode(true);
    this.input.resume();

    let selected = Math.max(0, Math.min(options.length - 1, defaultIndex));
    let renderedLinesCount = 0;

    const render = () => {
      if (renderedLinesCount > 0) {
        this.output.write(`\x1b[${renderedLinesCount}A\x1b[0J`);
      }

      const body = [...headerLines];
      if (headerLines.length > 0) body.push('');

      for (let i = 0; i < options.length; i++) {
        const opt = options[i];
        const isSel = i === selected;
        const keyHint = opt.key ? `[${opt.key}]` : `[${i + 1}]`;
        const badgePart = opt.badge ? ` ${paint.badge(opt.badge, opt.badgeColor || accent)}` : '';
        if (isSel) {
          const line = `${c.selectBg}${accent}${c.bold} ❯ ${keyHint} ${opt.label} ${c.reset}${badgePart}`;
          body.push(line);
          if (opt.description) {
            body.push(`     ${c.text}${opt.description}${c.reset}`);
          }
        } else {
          body.push(`   ${c.muted}${keyHint}${c.reset} ${c.text}${opt.label}${c.reset}${badgePart}`);
          if (opt.description) {
            body.push(`     ${c.muted}${opt.description}${c.reset}`);
          }
        }
      }

      body.push('');
      body.push(`${c.muted}${footerHint}${c.reset}`);

      const panel = renderPanel(title, body, accent);
      const outputStr = `${panel}\n`;
      renderedLinesCount = outputStr.split('\n').length - 1;
      this.output.write(outputStr);
    };

    this.output.write('\x1b[?25l'); // Hide cursor while navigating menu
    render();

    return await new Promise((resolve) => {
      const cleanup = (result) => {
        this.input.removeListener('keypress', onKeypress);
        try {
          this.input.setRawMode(prevRaw);
        } catch {
          // ignore
        }
        this.output.write('\x1b[?25h'); // Always restore cursor
        this._createTtyRl();
        resolve(result);
      };

      const onKeypress = (str, key = {}) => {
        if (key.ctrl && key.name === 'c') {
          cleanup({ type: 'cancel', value: null });
          return;
        }
        if (key.name === 'escape') {
          cleanup({ type: 'escape', value: null });
          return;
        }
        if (key.name === 'up' || str === 'k') {
          selected = (selected - 1 + options.length) % options.length;
          render();
          return;
        }
        if (key.name === 'down' || str === 'j') {
          selected = (selected + 1) % options.length;
          render();
          return;
        }
        if (key.name === 'return' || key.name === 'enter') {
          cleanup({ type: 'option', value: options[selected].value, index: selected });
          return;
        }

        if (str) {
          const lower = str.toLowerCase();
          if (extraHotkeys[lower]) {
            cleanup({ type: 'hotkey', value: extraHotkeys[lower] });
            return;
          }
          const byKey = options.findIndex(
            (o, idx) => String(o.key || idx + 1).toLowerCase() === lower
          );
          if (byKey !== -1) {
            selected = byKey;
            render();
            cleanup({ type: 'option', value: options[byKey].value, index: byKey });
          }
        }
      };

      this.input.on('keypress', onKeypress);
    });
  }

  onSigInt(handler) {
    this.sigIntHandler = handler;
    if (this.rl) {
      this.rl.on('SIGINT', handler);
    }
  }

  close() {
    if (!this.closed) {
      this.closed = true;
      this.rl?.close();
    }
  }
}
