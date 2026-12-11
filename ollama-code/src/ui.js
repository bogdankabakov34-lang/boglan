import readline from 'node:readline';

const USE_COLOR =
  process.env.NO_COLOR === undefined &&
  (process.env.FORCE_COLOR === '1' || Boolean(process.stdout.isTTY));

const ansi = (code) => (USE_COLOR ? `\x1b[${code}m` : '');

export const c = {
  reset: ansi('0'),
  bold: ansi('1'),
  dim: ansi('2'),
  italic: ansi('3'),
  underline: ansi('4'),
  red: ansi('31'),
  green: ansi('32'),
  yellow: ansi('33'),
  blue: ansi('34'),
  magenta: ansi('35'),
  cyan: ansi('36'),
  white: ansi('37'),
  gray: ansi('90'),
  brightCyan: ansi('96'),
  brightGreen: ansi('92'),
  brightYellow: ansi('93'),
  brightRed: ansi('91'),
  bgDark: ansi('48;5;236'),
};

export const paint = {
  bold: (s) => `${c.bold}${s}${c.reset}`,
  dim: (s) => `${c.dim}${s}${c.reset}`,
  gray: (s) => `${c.gray}${s}${c.reset}`,
  cyan: (s) => `${c.brightCyan}${s}${c.reset}`,
  green: (s) => `${c.brightGreen}${s}${c.reset}`,
  yellow: (s) => `${c.brightYellow}${s}${c.reset}`,
  red: (s) => `${c.brightRed}${s}${c.reset}`,
  magenta: (s) => `${c.magenta}${s}${c.reset}`,
};

export function termWidth() {
  return Math.min(100, Math.max(52, process.stdout.columns || 80));
}

export function hr(char = '─') {
  return paint.gray(char.repeat(Math.min(72, termWidth() - 2)));
}

/**
 * Render an OpenCode-style left-accent panel (never breaks alignment on Windows/UTF-8!).
 */
export function renderPanel(title, lines, accent = c.brightCyan) {
  const bar = `${accent}│${c.reset}`;
  const top = `${accent}╭── ${c.bold}${title}${c.reset}`;
  const bottom = `${accent}╰${'─'.repeat(Math.min(64, termWidth() - 4))}${c.reset}`;
  const flatLines = lines.flatMap((l) => String(l).split('\n'));
  const body = flatLines.map((l) => `${bar} ${l}`).join('\n');
  return `\n${top}\n${body}\n${bottom}`;
}

export function renderBanner() {
  const lines = [
    `${paint.bold(paint.cyan('OllamaCode'))} ${paint.gray('v1.0')}  ${paint.dim('— локальный AI-кодер по типу OpenCode')}`,
    `${paint.gray('Оптимизирован под 3B–10B модели Ollama · скорость как в консоли · /help для команд')}`,
  ];
  return renderPanel('LOCAL CODING AGENT', lines, c.brightCyan);
}

/**
 * Render the immediate startup permission dialog requesting computer access.
 */
export function renderPermissionDialog(workspaceDir) {
  const lines = [
    `${paint.bold('Программа запрашивает разрешение на подключение к компьютеру')}`,
    `${paint.gray('Рабочая папка:')} ${paint.cyan(workspaceDir)}`,
    '',
    `${paint.gray('Доступные операции с файловой системой:')}`,
    `  ${paint.green('•')} Чтение файлов и поиск по проекту`,
    `  ${paint.green('•')} Создание новых файлов и папок`,
    `  ${paint.green('•')} Редактирование и изменение существующих файлов ${paint.dim('(с авто-бэкапом /undo)')}`,
    `  ${paint.yellow('•')} Удаление файлов и выполнение команд в терминале`,
    '',
    `${paint.bold('Выберите уровень доступа:')}`,
    `  ${paint.cyan('[1]')} ${paint.bold('Разрешить в рабочей папке (Рекомендуется)')}`,
    `      ${paint.gray('Автоматическое чтение, создание и правка файлов внутри папки; удаление и команды — по запросу.')}`,
    `  ${paint.cyan('[2]')} ${paint.bold('Подтверждать каждое изменение (Безопасный режим)')}`,
    `      ${paint.gray('Чтение без вопросов; перед каждой правкой показывается цветной diff и запрос [y/n/a].')}`,
    `  ${paint.cyan('[3]')} ${paint.bold('Полный доступ к компьютеру (Авто-режим)')}`,
    `      ${paint.gray('Создание, редактирование, изменение файлов и запуск команд в любых папках ПК (с /undo).')}`,
    `  ${paint.cyan('[4]')} ${paint.bold('Только чтение / режим чата')}`,
    `      ${paint.gray('Запись и команды отключены (можно включить позже командой /perm).')}`,
    `  ${paint.gray('[d] Изменить рабочую папку перед стартом')}`,
  ];
  return renderPanel('ЗАПРОС РАЗРЕШЕНИЯ НА ПОДКЛЮЧЕНИЕ К ПК', lines, c.brightYellow);
}

/**
 * Render discovered Ollama models table.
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
        `  ${paint.gray(' - ')}   ${paint.gray(paddedName)}  ${paint.gray('[embedding — не для чата]')}`
      );
      continue;
    }
    chatIndex++;
    const num = paint.cyan(`[${chatIndex}]`);
    const activeMark = m.name === activeModelName ? paint.green('● ') : '  ';
    const nameStr = m.name === activeModelName ? paint.bold(paint.green(paddedName)) : paint.bold(paddedName);
    const meta = [
      m.parameterSize || '?',
      m.quantization || '',
      m.sizeHuman || '',
    ]
      .filter(Boolean)
      .join(' · ')
      .padEnd(21);

    const badges = [];
    if (m.isLoaded) badges.push(paint.green('в памяти'));
    if (m.isOptimalSize) badges.push(paint.cyan('★ 3-10B'));
    if (m.isCodingModel) badges.push(paint.magenta('код'));
    if (m.supportsTools) badges.push(paint.gray('tools'));
    if (m.supportsThinking) badges.push(paint.gray('think'));

    rows.push(`  ${num} ${activeMark}${nameStr}  ${paint.gray(meta)}  ${badges.join(' ')}`);
  }
  return rows.join('\n');
}

/**
 * Render colored unified diff.
 */
export function renderDiff(diff, title = '') {
  if (!diff || !diff.lines || diff.lines.length === 0) return '';
  const out = [];
  if (title) {
    out.push(
      `  ${paint.gray('diff')} ${paint.bold(title)} ${paint.green(`+${diff.added}`)} ${paint.red(`-${diff.removed}`)}`
    );
  }
  for (const line of diff.lines) {
    if (line.type === '...') {
      out.push(`  ${paint.gray('    ...')}`);
    } else if (line.type === '+') {
      const ln = String(line.newLine ?? '').padStart(4, ' ');
      out.push(`  ${paint.green(`${ln} + ${line.text}`)}`);
    } else if (line.type === '-') {
      const ln = String(line.oldLine ?? '').padStart(4, ' ');
      out.push(`  ${paint.red(`${ln} - ${line.text}`)}`);
    } else {
      const ln = String(line.newLine ?? line.oldLine ?? '').padStart(4, ' ');
      out.push(`  ${paint.gray(`${ln}   ${line.text}`)}`);
    }
  }
  if (diff.truncated) {
    out.push(`  ${paint.gray('... (diff сокращён для компактности)')}`);
  }
  return out.join('\n');
}

/**
 * Render compact speed & context telemetry after each assistant turn.
 */
export function renderTelemetry(metrics, contextUsage, protocol) {
  const parts = [];
  if (metrics.ttftMs > 0) {
    parts.push(`TTFT ${metrics.ttftMs}мс`);
  }
  if (metrics.tokPerSec > 0) {
    parts.push(`${paint.green(`${metrics.tokPerSec} tok/s`)}`);
  }
  if (metrics.evalCount > 0) {
    parts.push(`${metrics.evalCount} ток.`);
  }
  if (metrics.loadMs > 300) {
    parts.push(paint.yellow(`загрузка ${metrics.loadMs}мс`));
  }
  if (typeof metrics.kvCachePct === 'number') {
    parts.push(`KV-кэш ~${metrics.kvCachePct}%`);
  }
  if (contextUsage) {
    const pctColor =
      contextUsage.pct >= 75 ? paint.red : contextUsage.pct >= 50 ? paint.yellow : paint.gray;
    parts.push(`ctx ${pctColor(`${contextUsage.estimated}/${contextUsage.numCtx} (${contextUsage.pct}%)`)}`);
  }
  if (protocol) {
    parts.push(protocol);
  }
  return paint.gray(`  ▸ ${parts.join(' · ')}`);
}

export function renderBenchmarkTable(modelName, bench) {
  const fmt = (m) =>
    `TTFT: ${String(m.ttftMs).padStart(4)}мс  |  Скорость: ${paint.green(String(m.tokPerSec).padStart(5) + ' tok/s')}  |  Промпт: ${m.promptEvalCount} ток.`;

  const ratio =
    bench.console.tokPerSec > 0 && bench.agentWarm.tokPerSec > 0
      ? Math.round((bench.agentWarm.tokPerSec / bench.console.tokPerSec) * 100)
      : 100;

  const lines = [
    `${paint.bold('Модель:')} ${paint.cyan(modelName)}`,
    '',
    `  ${paint.bold('1. Консоль (ollama run)     ')}  ${fmt(bench.console)}`,
    `  ${paint.bold('2. OllamaCode (1-й шаг)     ')}  ${fmt(bench.agentCold)}`,
    `  ${paint.bold('3. OllamaCode (KV-кэш тёпл.)')}  ${fmt(bench.agentWarm)}`,
    '',
    `  ${paint.green('✓')} Скорость генерации в диалоге: ${paint.bold(`${ratio}%`)} от чистой консоли`,
  ];
  return renderPanel('БЕНЧМАРК СКОРОСТИ: КОНСОЛЬ vs OLLAMACODE', lines, c.brightGreen);
}

/**
 * Minimal non-blocking spinner while waiting for first token (TTFT).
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
    this.timer = setInterval(() => this._render(), 85);
    this.timer.unref?.();
  }

  _render() {
    if (!this.active) return;
    const elapsed = ((Date.now() - this.startedAt) / 1000).toFixed(1);
    const frame = this.frames[this.idx++ % this.frames.length];
    process.stdout.write(`\r\x1b[2K${paint.cyan(frame)} ${paint.gray(`${this.label} (${elapsed}с)`)}`);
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
 * Clean line-based prompt reader that works reliably on Windows, Linux, macOS,
 * interactive TTYs AND piped stdin (for automation/testing).
 */
export class LinePrompt {
  constructor({ input = process.stdin, output = process.stdout, completer = null } = {}) {
    this.input = input;
    this.output = output;
    this.isTty = Boolean(input.isTTY);
    this.closed = false;
    this.bufferedLines = [];
    this.waiters = [];

    if (this.isTty) {
      this.rl = readline.createInterface({
        input,
        output,
        terminal: true,
        completer: completer || undefined,
        historySize: 100,
      });
      this.rl.on('close', () => {
        this.closed = true;
        while (this.waiters.length > 0) {
          this.waiters.shift()(null);
        }
      });
    } else {
      // Buffered non-TTY reader so piped multi-line inputs are NEVER lost between prompts!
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

  ask(promptText = '') {
    if (this.isTty) {
      if (this.closed) return Promise.resolve(null);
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
            this.rl.removeListener('close', onClose);
            resolve(answer);
          }
        });
      });
    }

    // Non-TTY mode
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

  pause() {
    if (this.isTty && !this.closed) {
      this.rl.pause();
    }
  }

  resume() {
    if (this.isTty && !this.closed) {
      this.rl.resume();
    }
  }

  onSigInt(handler) {
    this.rl.on('SIGINT', handler);
  }

  close() {
    if (!this.closed) {
      this.closed = true;
      this.rl.close();
    }
  }
}
