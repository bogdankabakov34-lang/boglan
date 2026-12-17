import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { BrowserController, normalizeBrowserAction, READ_ONLY_BROWSER_ACTIONS } from './browser.js';
import { GitHubManager } from './github.js';
import { AppStorage } from './storage.js';
import { McpManager } from './mcp.js';
import { ExternalApiManager } from './external-apis.js';

const READ_ONLY_GITHUB_ACTIONS = new Set([
  'status',
  'repos',
  'branches',
  'diff',
  'log',
  'issues',
  'prs',
  'actions',
]);

const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '__pycache__',
  '.venv',
  'venv',
  '.pytest_cache',
  '.mypy_cache',
  '.ruff_cache',
  '.cache',
  'coverage',
  'target',
  '.idea',
  '.vscode',
]);

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.svgz',
  '.pdf', '.zip', '.tar', '.gz', '.7z', '.rar', '.exe', '.dll', '.so', '.dylib',
  '.woff', '.woff2', '.ttf', '.eot', '.mp3', '.mp4', '.avi', '.mov', '.wav', '.ogg',
  '.sqlite', '.db', '.bin', '.wasm', '.pyc', '.class', '.o', '.a',
]);

function isLikelyBinary(filePath, buffer = null) {
  const ext = path.extname(filePath).toLowerCase();
  if (BINARY_EXTENSIONS.has(ext)) return true;
  if (buffer && buffer.length > 0) {
    const sampleLen = Math.min(buffer.length, 4096);
    for (let i = 0; i < sampleLen; i++) {
      if (buffer[i] === 0) return true;
    }
  }
  return false;
}

function detectEol(text) {
  const crlf = (text.match(/\r\n/g) || []).length;
  const lf = (text.match(/(?<!\r)\n/g) || []).length;
  return crlf > lf ? '\r\n' : '\n';
}

function normalizeLf(text) {
  return String(text ?? '').replace(/\r\n/g, '\n');
}

function pluralLinesRu(n) {
  const abs = Math.abs(n) % 100;
  const mod10 = abs % 10;
  if (abs >= 11 && abs <= 19) return `${n} строк`;
  if (mod10 === 1) return `${n} строка`;
  if (mod10 >= 2 && mod10 <= 4) return `${n} строки`;
  return `${n} строк`;
}

/**
 * Compute a compact line-by-line diff with surrounding context (pure JS, fast).
 */
export function computeCompactDiff(oldText, newText, { contextLines = 2, maxLines = 80 } = {}) {
  const a = oldText === null || oldText === undefined ? [] : normalizeLf(oldText).split('\n');
  const b = newText === null || newText === undefined ? [] : normalizeLf(newText).split('\n');

  if (oldText === null || oldText === undefined) {
    const lines = b.slice(0, maxLines).map((l, idx) => ({ type: '+', newLine: idx + 1, text: l }));
    return {
      added: b.length,
      removed: 0,
      lines,
      truncated: b.length > maxLines,
    };
  }

  if (newText === null || newText === undefined) {
    const lines = a.slice(0, maxLines).map((l, idx) => ({ type: '-', oldLine: idx + 1, text: l }));
    return {
      added: 0,
      removed: a.length,
      lines,
      truncated: a.length > maxLines,
    };
  }

  // Trim common prefix and suffix for O(D) speed on large files
  let prefix = 0;
  const minLen = Math.min(a.length, b.length);
  while (prefix < minLen && a[prefix] === b[prefix]) prefix++;

  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix++;
  }

  const aMid = a.slice(prefix, a.length - suffix);
  const bMid = b.slice(prefix, b.length - suffix);

  const ops = [];
  // Add leading context
  const ctxStart = Math.max(0, prefix - contextLines);
  for (let i = ctxStart; i < prefix; i++) {
    ops.push({ type: ' ', oldLine: i + 1, newLine: i + 1, text: a[i] });
  }

  // Use LCS DP when middle segment is reasonably sized; otherwise compact replace block
  if (aMid.length * bMid.length <= 250000) {
    const m = aMid.length;
    const n = bMid.length;
    const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (aMid[i] === bMid[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
        else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (aMid[i] === bMid[j]) {
        ops.push({ type: ' ', oldLine: prefix + i + 1, newLine: prefix + j + 1, text: aMid[i] });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        ops.push({ type: '-', oldLine: prefix + i + 1, text: aMid[i] });
        i++;
      } else {
        ops.push({ type: '+', newLine: prefix + j + 1, text: bMid[j] });
        j++;
      }
    }
    while (i < m) {
      ops.push({ type: '-', oldLine: prefix + i + 1, text: aMid[i] });
      i++;
    }
    while (j < n) {
      ops.push({ type: '+', newLine: prefix + j + 1, text: bMid[j] });
      j++;
    }
  } else {
    for (let i = 0; i < aMid.length; i++) {
      ops.push({ type: '-', oldLine: prefix + i + 1, text: aMid[i] });
    }
    for (let j = 0; j < bMid.length; j++) {
      ops.push({ type: '+', newLine: prefix + j + 1, text: bMid[j] });
    }
  }

  // Add trailing context
  const trailEnd = Math.min(suffix, contextLines);
  for (let k = 0; k < trailEnd; k++) {
    const oldIdx = a.length - suffix + k;
    const newIdx = b.length - suffix + k;
    ops.push({ type: ' ', oldLine: oldIdx + 1, newLine: newIdx + 1, text: a[oldIdx] });
  }

  // Filter long unchanged spans inside ops
  const changedIndices = [];
  for (let idx = 0; idx < ops.length; idx++) {
    if (ops[idx].type !== ' ') changedIndices.push(idx);
  }

  let added = 0;
  let removed = 0;
  for (const op of ops) {
    if (op.type === '+') added++;
    else if (op.type === '-') removed++;
  }

  if (changedIndices.length === 0) {
    return { added: 0, removed: 0, lines: [], truncated: false };
  }

  const visible = [];
  let lastShown = -1;
  for (let idx = 0; idx < ops.length; idx++) {
    const nearChange = changedIndices.some((c) => Math.abs(c - idx) <= contextLines);
    if (nearChange) {
      if (lastShown !== -1 && idx - lastShown > 1) {
        visible.push({ type: '...', text: '...' });
      }
      visible.push(ops[idx]);
      lastShown = idx;
    }
  }

  return {
    added,
    removed,
    lines: visible.slice(0, maxLines),
    truncated: visible.length > maxLines,
  };
}

/**
 * Smart multi-strategy edit engine tailored for 3B-10B models.
 * Supports:
 *   1. Line-range replacement (start_line..end_line)
 *   2. Exact string match
 *   3. LF/CRLF normalized match (preserving file's original EOL)
 *   4. Indentation/whitespace-tolerant line-block match (when unique)
 */
export function applySmartEdit(originalContent, args) {
  const eol = detectEol(originalContent);
  const contentLf = normalizeLf(originalContent);

  // Strategy 0: Append text to end of file
  if (args.append) {
    const addition = normalizeLf(args.new_text ?? args.content ?? '');
    const sep = contentLf.length > 0 && !contentLf.endsWith('\n') ? '\n' : '';
    const updated = `${contentLf}${sep}${addition}`.replace(/\n/g, eol);
    return { ok: true, updated, strategy: 'append' };
  }

  // Strategy 1: Line-range edit (super reliable for 3B models!)
  const startLine = args.start_line ? Number(args.start_line) : null;
  const endLine = args.end_line ? Number(args.end_line) : startLine;
  if (startLine && Number.isInteger(startLine) && startLine >= 1 && !args.old_text) {
    const lines = contentLf.split('\n');
    const clampedEnd = Math.min(lines.length, Math.max(startLine, endLine || startLine));
    if (startLine > lines.length + 1) {
      return {
        ok: false,
        error: `Строка ${startLine} выходит за пределы файла (всего ${lines.length} строк).`,
      };
    }
    const replacementLines =
      args.new_text === '' ? [] : normalizeLf(args.new_text ?? '').split('\n');
    lines.splice(startLine - 1, clampedEnd - startLine + 1, ...replacementLines);
    const updated = lines.join('\n').replace(/\n/g, eol);
    return { ok: true, updated, strategy: 'line-range' };
  }

  const oldRaw = args.old_text;
  const newRaw = args.new_text ?? '';
  if (typeof oldRaw !== 'string' || oldRaw.length === 0) {
    return {
      ok: false,
      error: 'Укажите непустой old_text (или start_line/end_line) для edit_file.',
    };
  }

  const oldLf = normalizeLf(oldRaw);
  const newLf = normalizeLf(newRaw);
  const replaceAll = Boolean(args.replace_all);

  // Strategy 2 & 3: Exact / EOL-normalized match
  let occurrences = 0;
  let idx = contentLf.indexOf(oldLf);
  while (idx !== -1) {
    occurrences++;
    idx = contentLf.indexOf(oldLf, idx + Math.max(1, oldLf.length));
  }

  if (occurrences === 1 || (occurrences > 1 && replaceAll)) {
    const updatedLf = replaceAll
      ? contentLf.split(oldLf).join(newLf)
      : contentLf.replace(oldLf, () => newLf);
    const updated = updatedLf.replace(/\n/g, eol);
    return { ok: true, updated, strategy: 'exact', occurrences };
  }

  if (occurrences > 1) {
    return {
      ok: false,
      error: `Фрагмент old_text найден ${occurrences} раз(а). Добавьте больше окружающих строк для уникального совпадения или передайте replace_all: true.`,
    };
  }

  // Strategy 4: Whitespace-trimmed line-block fuzzy match (handles 3B-8B indentation slips)
  const fileLines = contentLf.split('\n');
  const oldLines = oldLf.split('\n');
  // Strip single leading/trailing empty line caused by XML tag formatting
  while (oldLines.length > 1 && oldLines[0].trim() === '') oldLines.shift();
  while (oldLines.length > 1 && oldLines[oldLines.length - 1].trim() === '') oldLines.pop();

  const targetTrimmed = oldLines.map((l) => l.trim());
  if (targetTrimmed.length > 0 && targetTrimmed.some((l) => l.length > 0)) {
    const matches = [];
    for (let i = 0; i <= fileLines.length - targetTrimmed.length; i++) {
      let matched = true;
      for (let j = 0; j < targetTrimmed.length; j++) {
        if (fileLines[i + j].trim() !== targetTrimmed[j]) {
          matched = false;
          break;
        }
      }
      if (matched) matches.push(i);
    }

    if (matches.length === 1) {
      const matchStart = matches[0];
      // Preserve leading indentation shift from the original first non-empty line
      const origIndent = (fileLines[matchStart].match(/^(\s*)/) || ['', ''])[1];
      const oldIndent = (oldLines[0].match(/^(\s*)/) || ['', ''])[1];
      let newLines = newLf.split('\n');
      if (newLines.length > 1 && newLines[0] === '' && oldRaw.startsWith('\n')) newLines.shift();
      if (newLines.length > 1 && newLines[newLines.length - 1] === '' && oldRaw.endsWith('\n')) newLines.pop();

      if (origIndent !== oldIndent) {
        newLines = newLines.map((line) => {
          if (!line.trim()) return line;
          if (oldIndent && line.startsWith(oldIndent)) {
            return origIndent + line.slice(oldIndent.length);
          }
          if (!oldIndent && origIndent && !line.startsWith(origIndent)) {
            return origIndent + line;
          }
          return line;
        });
      }

      fileLines.splice(matchStart, targetTrimmed.length, ...newLines);
      const updated = fileLines.join('\n').replace(/\n/g, eol);
      return { ok: true, updated, strategy: 'fuzzy-indent', occurrences: 1 };
    }
  }

  return {
    ok: false,
    error: 'Фрагмент old_text не найден в файле. Прочитайте нужные строки через read_file и повторите с точным фрагментом или номерами строк.',
  };
}

/**
 * Tracks all file mutations in memory so every change can be undone with /undo or inspected via /diff.
 */
export class UndoManager {
  constructor() {
    this.history = []; // stack of { id, ts, action, filePath, fromPath?, existedBefore, beforeContent, afterContent, diff }
  }

  record({ action, filePath, fromPath = null, existedBefore, beforeContent, afterContent, diff }) {
    const entry = {
      id: this.history.length + 1,
      ts: new Date().toISOString(),
      action,
      filePath,
      fromPath,
      existedBefore,
      beforeContent,
      afterContent,
      diff,
    };
    this.history.push(entry);
    return entry;
  }

  async undoLast() {
    if (this.history.length === 0) {
      return { ok: false, message: 'Нет изменений для отката.' };
    }
    const last = this.history.pop();

    if (last.action === 'mkdir') {
      try {
        await fsp.rmdir(last.filePath);
        return { ok: true, entry: last, message: `Удалена созданная папка: ${last.filePath}` };
      } catch (err) {
        return { ok: false, entry: last, message: `Не удалось удалить папку ${last.filePath} (возможно, она уже не пуста): ${err.message}` };
      }
    }

    if (last.action === 'move' && last.fromPath) {
      await fsp.mkdir(path.dirname(last.fromPath), { recursive: true });
      await fsp.rename(last.filePath, last.fromPath);
      return { ok: true, entry: last, message: `Возвращено обратно: ${last.filePath} -> ${last.fromPath}` };
    }

    if (last.action === 'copy') {
      await fsp.rm(last.filePath, { recursive: true, force: true });
      return { ok: true, entry: last, message: `Удалена копия: ${last.filePath}` };
    }

    if (last.existedBefore) {
      await fsp.mkdir(path.dirname(last.filePath), { recursive: true });
      await fsp.writeFile(last.filePath, last.beforeContent ?? '', 'utf8');
      return {
        ok: true,
        entry: last,
        message: `Восстановлен файл: ${last.filePath}`,
      };
    } else {
      try {
        await fsp.unlink(last.filePath);
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
      }
      return {
        ok: true,
        entry: last,
        message: `Удалён созданный ранее файл: ${last.filePath}`,
      };
    }
  }

  getHistory() {
    return this.history.slice();
  }

  clear() {
    this.history.length = 0;
  }
}

export class ToolExecutor {
  constructor({ permissions, undoManager = new UndoManager(), browser = null, github = null, storage = null, mcp = null, externalApis = null }) {
    this.permissions = permissions;
    this.undo = undoManager;
    this.browser = browser;
    this.github = github;
    this.storage = storage;
    this.mcp = mcp;
    this.externalApis = externalApis;
  }

  getExternalApis() {
    if (!this.externalApis) {
      this.externalApis = new ExternalApiManager();
    }
    return this.externalApis;
  }

  getMcp() {
    if (!this.mcp) {
      this.mcp = new McpManager({ workspaceDir: this.permissions.workspaceDir });
    }
    return this.mcp;
  }

  getStorage() {
    if (!this.storage) {
      this.storage = new AppStorage();
    }
    return this.storage;
  }

  getGitHub() {
    if (!this.github) {
      this.github = new GitHubManager();
    }
    return this.github;
  }

  getBrowser() {
    if (!this.browser) {
      const sys = this.permissions.getSystemPaths();
      this.browser = new BrowserController({
        downloadsDir: sys.downloads,
      });
    }
    return this.browser;
  }

  async closeBrowser() {
    if (this.browser) {
      await this.browser.close().catch(() => {});
    }
  }

  /**
   * Map tool name to permission action type.
   */
  getPermissionAction(toolName, args = {}) {
    switch (toolName) {
      case 'read_file': return 'read';
      case 'list_files': return 'list';
      case 'search_files': return 'search';
      case 'write_file': return 'write';
      case 'edit_file': return 'edit';
      case 'create_folder': return 'mkdir';
      case 'move_file': return 'move';
      case 'copy_file': return 'copy';
      case 'delete_file': return 'delete';
      case 'run_command': return 'run';
      case 'browser': {
        const sub = normalizeBrowserAction(args.action || 'snapshot');
        return READ_ONLY_BROWSER_ACTIONS.has(sub) ? 'browser_read' : 'browser_act';
      }
      case 'github': {
        const sub = String(args.action || 'status').toLowerCase();
        return READ_ONLY_GITHUB_ACTIONS.has(sub) ? 'github_read' : 'github_act';
      }
      case 'memory': {
        const sub = String(args.action || 'list').toLowerCase();
        return sub === 'list' || sub === 'search' ? 'memory_read' : 'memory_write';
      }
      case 'mcp': {
        const sub = String(args.action || (args.tool ? 'call' : 'list')).toLowerCase();
        if (sub === 'list') return 'mcp_read';
        const mgr = this.mcp;
        if (mgr && mgr.isToolReadOnly(args.server, args.tool)) return 'mcp_read';
        return 'mcp_act';
      }
      case 'http_api': {
        const apiRef = args.api || args.api_id || args.id || '';
        const sub = String(args.action || ((apiRef || args.url) ? 'call' : 'list')).toLowerCase();
        if (sub === 'list') return 'browser_read';
        const m = String(args.method || 'GET').toUpperCase();
        return m === 'GET' || m === 'HEAD' ? 'browser_read' : 'browser_act';
      }
      default: return 'run';
    }
  }

  /**
   * Build a dry-run preview (including diff) BEFORE asking user confirmation.
   */
  async preview(toolName, args = {}) {
    const action = this.getPermissionAction(toolName, args);
    const primaryInput = args.path || args.from || args.source || '';
    const targetPath = primaryInput
      ? this.permissions.resolveTargetPath(primaryInput)
      : this.permissions.workspaceDir;
    const displayPath = this.permissions.formatDisplayPath(targetPath);

    if (toolName === 'browser') {
      const sub = normalizeBrowserAction(args.action || 'snapshot');
      const targetDesc =
        args.url ||
        args.query ||
        (args.ref !== undefined ? `[${args.ref}]` : '') ||
        args.selector ||
        args.text ||
        args.key ||
        args.direction ||
        '';
      const labelMap = {
        open: `Открытие сайта ${targetDesc || ''}`.trim(),
        search: `Поиск в интернете: «${args.query || args.text || ''}»`,
        snapshot: 'Чтение текущей страницы браузера',
        click: `Клик в браузере по ${targetDesc || 'элементу'}`,
        hover: `Наведение курсора на ${targetDesc || 'элемент'}`,
        type: `Ввод текста в браузере (${targetDesc || 'активное поле'})`,
        press: `Нажатие клавиши ${args.key || 'Enter'} в браузере`,
        select: `Выбор опции «${args.value || args.text || ''}» в браузере`,
        upload: `Загрузка файла в форму: ${args.path || ''}`,
        scroll: `Прокрутка страницы (${args.direction || 'down'})`,
        back: 'Браузер: Назад',
        forward: 'Браузер: Вперёд',
        reload: 'Браузер: Обновить страницу',
        wait: 'Браузер: Ожидание загрузки',
        screenshot: 'Скриншот страницы браузера',
        eval: `Выполнение JavaScript на странице`,
        tabs: 'Список вкладок браузера',
        new_tab: `Новая вкладка браузера ${args.url || ''}`.trim(),
        switch_tab: `Переключение вкладки браузера (${args.tab ?? targetDesc})`,
        close_tab: 'Закрытие вкладки браузера',
        cookies: `Cookies браузера (${args.mode || 'get'})`,
        download: `Скачивание файла ${args.url || ''}`.trim(),
        close: 'Закрытие браузера',
      };
      return {
        action,
        targetPath: args.path ? targetPath : this.permissions.workspaceDir,
        displayPath: targetDesc || sub,
        url: args.url || this.browser?.currentUrl || '',
        summary: labelMap[sub] || `Браузер: ${sub}`,
        diff: null,
      };
    }

    if (toolName === 'http_api') {
      const apiRef = args.api || args.api_id || args.id || '';
      const sub = String(args.action || ((apiRef || args.url) ? 'call' : 'list')).toLowerCase();
      const method = String(args.method || 'GET').toUpperCase();
      const target = apiRef ? `${apiRef}${args.path ? ` ${args.path}` : ''}` : (args.url || 'список API');
      return {
        action,
        targetPath: this.permissions.workspaceDir,
        displayPath: target,
        summary: sub === 'list' ? 'Сторонние API: список подключений' : `HTTP API ${method}: ${target}`,
        diff: null,
      };
    }

    if (toolName === 'github') {
      const sub = String(args.action || 'status').toLowerCase();
      const ghLabels = {
        status: 'GitHub / Git: проверка статуса проекта',
        repos: 'GitHub: список репозиториев',
        connect: `GitHub: подключение репозитория ${args.repo || ''}`.trim(),
        create_repo: `GitHub: создание нового репозитория ${args.repo || args.name || ''}`.trim(),
        branches: 'Git: список веток',
        checkout: `Git: переключение на ветку ${args.branch || ''}`.trim(),
        create_branch: `Git: создание ветки ${args.branch || ''}`.trim(),
        diff: 'Git: просмотр diff изменений',
        log: 'Git: история коммитов',
        commit: `Git: коммит «${args.message || ''}»`,
        push: `Git: push в origin${args.branch ? ` (${args.branch})` : ''}`,
        pull: 'Git: pull обновлений с GitHub',
        issues: 'GitHub: список Issues',
        create_issue: `GitHub: создание Issue «${args.title || ''}»`,
        close_issue: `GitHub: закрытие Issue #${args.number || ''}`,
        prs: 'GitHub: список Pull Requests',
        create_pr: `GitHub: создание Pull Request «${args.title || ''}»`,
        merge_pr: `GitHub: слияние Pull Request #${args.number || ''}`,
        actions: 'GitHub Actions: статус CI-запусков',
      };
      return {
        action,
        targetPath: this.permissions.workspaceDir,
        displayPath: args.repo || args.branch || sub,
        summary: ghLabels[sub] || `GitHub: ${sub}`,
        diff: null,
      };
    }

    if (toolName === 'create_folder') {
      return {
        action,
        targetPath,
        displayPath,
        summary: `Создание папки ${targetPath}`,
        diff: null,
      };
    }

    if (toolName === 'move_file' || toolName === 'copy_file') {
      const destInput = args.to || args.destination || args.dest || '';
      const destPath = destInput ? this.permissions.resolveTargetPath(destInput) : this.permissions.workspaceDir;
      const destDisplay = this.permissions.formatDisplayPath(destPath);
      return {
        action,
        targetPath,
        secondaryPath: destPath,
        displayPath: `${displayPath} -> ${destDisplay}`,
        summary:
          toolName === 'move_file'
            ? `Перемещение / переименование ${displayPath} -> ${destDisplay}`
            : `Копирование ${displayPath} -> ${destDisplay}`,
        diff: null,
      };
    }

    if (toolName === 'write_file') {
      let existed = false;
      let before = null;
      try {
        before = await fsp.readFile(targetPath, 'utf8');
        existed = true;
      } catch {
        existed = false;
      }
      const next = String(args.content ?? '');
      const diff = computeCompactDiff(before, next);
      return {
        action,
        targetPath,
        displayPath,
        summary: existed ? `Перезапись файла ${targetPath}` : `Создание файла ${targetPath}`,
        existed,
        diff,
      };
    }

    if (toolName === 'edit_file') {
      try {
        const before = await fsp.readFile(targetPath, 'utf8');
        const res = applySmartEdit(before, args);
        if (!res.ok) {
          return {
            action,
            targetPath,
            displayPath,
            summary: `Редактирование ${targetPath}`,
            previewError: res.error,
            diff: null,
          };
        }
        const diff = computeCompactDiff(before, res.updated);
        return {
          action,
          targetPath,
          displayPath,
          summary: `Редактирование ${targetPath} (${res.strategy})`,
          diff,
        };
      } catch (err) {
        return {
          action,
          targetPath,
          displayPath,
          summary: `Редактирование ${targetPath}`,
          previewError: `Файл не найден: ${displayPath} (${err.code || err.message})`,
          diff: null,
        };
      }
    }

    if (toolName === 'delete_file') {
      let before = null;
      let isDir = false;
      try {
        const st = await fsp.stat(targetPath);
        isDir = st.isDirectory();
        if (!isDir) {
          before = await fsp.readFile(targetPath, 'utf8');
        }
      } catch {
        before = null;
      }
      return {
        action,
        targetPath,
        displayPath,
        summary: isDir ? `Удаление папки ${targetPath}` : `Удаление файла ${targetPath}`,
        diff: before !== null ? computeCompactDiff(before, null, { maxLines: 25 }) : null,
      };
    }

    if (toolName === 'memory') {
      const sub = String(args.action || 'list').toLowerCase();
      const labels = {
        save: `Память ИИ: запомнить «${String(args.text || '').slice(0, 80)}»`,
        list: 'Память ИИ: просмотр сохранённых фактов',
        search: `Память ИИ: поиск «${args.query || args.text || ''}»`,
        delete: `Память ИИ: удалить запись ${args.id || args.query || ''}`.trim(),
      };
      return {
        action,
        targetPath: this.permissions.workspaceDir,
        displayPath: 'Долговременная память',
        summary: labels[sub] || `Память ИИ: ${sub}`,
        diff: null,
      };
    }

    if (toolName === 'mcp') {
      const sub = String(args.action || (args.tool ? 'call' : 'list')).toLowerCase();
      return {
        action,
        targetPath: this.permissions.workspaceDir,
        displayPath: args.server ? `${args.server} / ${args.tool || 'list'}` : (args.tool || 'MCP'),
        summary: sub === 'list'
          ? 'MCP: список подключённых серверов и инструментов'
          : `MCP [${args.server || 'auto'}]: ${args.tool || 'tool'}`,
        diff: null,
      };
    }

    if (toolName === 'run_command') {
      return {
        action,
        targetPath: this.permissions.workspaceDir,
        displayPath: this.permissions.workspaceDir,
        summary: `Выполнение команды: ${args.command || ''}`,
        command: args.command || '',
        diff: null,
      };
    }

    return {
      action,
      targetPath,
      displayPath,
      summary: `${toolName} ${displayPath}`,
      diff: null,
    };
  }

  /**
   * Execute a validated & permitted tool call.
   * Always returns compact, token-efficient output designed for 3B-10B context windows.
   */
  async execute(toolName, args = {}, { signal = null } = {}) {
    switch (toolName) {
      case 'read_file': return this._readFile(args);
      case 'write_file': return this._writeFile(args);
      case 'edit_file': return this._editFile(args);
      case 'create_folder': return this._createFolder(args);
      case 'move_file': return this._moveFile(args);
      case 'copy_file': return this._copyFile(args);
      case 'delete_file': return this._deleteFile(args);
      case 'list_files': return this._listFiles(args);
      case 'search_files': return this._searchFiles(args);
      case 'run_command': return this._runCommand(args, signal);
      case 'browser': return this._browser(args);
      case 'github': return this._github(args);
      case 'memory': return this._memory(args);
      case 'mcp': return this._mcp(args);
      case 'http_api': return this._httpApi(args);
      default:
        return { ok: false, output: `Неизвестный инструмент: ${toolName}` };
    }
  }

  async _httpApi(args = {}) {
    const mgr = this.getExternalApis();
    const apiRef = args.api || args.api_id || args.id || '';
    const sub = String(args.action || ((apiRef || args.url) ? 'call' : 'list')).toLowerCase();
    if (sub === 'list') {
      const st = mgr.getStatus();
      if (st.apis.length === 0) {
        return { ok: true, output: 'Нет подключённых сторонних REST API. Добавьте их в «☁ Облако → 🔌 Сторонние API».' };
      }
      const lines = st.apis.map((a) => `• ${a.id} (${a.name})${a.enabled ? '' : ' [выкл]'}: ${a.baseUrl}${a.description ? ` — ${a.description}` : ''}`);
      return { ok: true, output: `Подключённые сторонние REST API (${st.apis.length}):\n${lines.join('\n')}` };
    }
    try {
      const res = await mgr.callApi({
        api: apiRef,
        url: args.url || '',
        method: args.method || 'GET',
        reqPath: args.path || '',
        query: args.query || null,
        headers: args.headers || null,
        body: args.body !== undefined ? args.body : null,
      });
      const bodyStr = res.json !== null ? JSON.stringify(res.json, null, 2) : String(res.text || '');
      const clipped = bodyStr.length > 5000 ? `${bodyStr.slice(0, 5000)}\n...[обрезано ${bodyStr.length - 5000} симв.]` : bodyStr;
      return {
        ok: res.ok,
        output: `HTTP ${res.statusCode} (${res.latencyMs} мс) ${res.requestMethod} ${res.displayUrl}\n${clipped || '(пустой ответ)'}`,
      };
    } catch (err) {
      return { ok: false, output: `Ошибка запроса к стороннему API: ${err.message}` };
    }
  }

  async _mcp(args = {}) {
    const mgr = this.getMcp();
    mgr.setWorkspaceDir(this.permissions.workspaceDir);
    const sub = String(args.action || (args.tool ? 'call' : 'list')).toLowerCase();
    if (sub === 'list') {
      const st = mgr.getStatus();
      const connected = st.servers.filter((s) => s.status === 'connected');
      if (connected.length === 0) {
        return { ok: true, output: 'Нет подключённых MCP-серверов. Подключите их в панели 🔌 MCP.' };
      }
      const lines = connected.map(
        (s) => `• ${s.id} (${s.name}): ${s.tools.map((t) => t.name).join(', ')}`
      );
      return { ok: true, output: `Подключённые MCP-серверы (${connected.length}):\n${lines.join('\n')}` };
    }
    const toolArgs =
      typeof args.args === 'string'
        ? (() => { try { return JSON.parse(args.args); } catch { return { input: args.args }; } })()
        : (args.args && typeof args.args === 'object' ? args.args : {});
    const res = await mgr.callTool(args.server || '', args.tool || '', toolArgs);
    const outText = String(res.text || '').slice(0, 6000);
    return {
      ok: Boolean(res.ok),
      mcpServer: args.server || '',
      mcpTool: args.tool || '',
      output: outText || (res.ok ? 'Выполнено' : 'Ошибка MCP'),
    };
  }

  async _memory(args = {}) {
    const store = this.getStorage();
    const sub = String(args.action || (args.text ? 'save' : 'list')).toLowerCase();
    try {
      if (sub === 'save' || sub === 'add' || sub === 'remember') {
        const text = String(args.text || args.fact || args.content || '').trim();
        if (!text) return { ok: false, output: 'Укажите текст факта (text) для сохранения в память.' };
        const res = store.addMemory({
          text,
          category: args.category || 'general',
          source: 'ai',
        });
        return {
          ok: true,
          memoryChanged: true,
          output: res.duplicate
            ? `Факт уже есть в памяти [${res.item.id}]: ${res.item.text}`
            : `Запомнено навсегда [${res.item.id}]: ${res.item.text}`,
        };
      }
      if (sub === 'delete' || sub === 'remove' || sub === 'forget') {
        const id = String(args.id || '').trim();
        if (!id && args.query) {
          const matches = store.searchMemories(args.query);
          if (matches.length === 0) return { ok: false, output: `В памяти ничего не найдено по запросу «${args.query}».` };
          store.deleteMemory(matches[0].id);
          return { ok: true, memoryChanged: true, output: `Удалено из памяти: ${matches[0].text}` };
        }
        const ok = store.deleteMemory(id);
        return ok
          ? { ok: true, memoryChanged: true, output: `Запись ${id} удалена из памяти.` }
          : { ok: false, output: `Запись ${id} не найдена.` };
      }
      if (sub === 'search' || sub === 'find') {
        const items = store.searchMemories(args.query || args.text || '');
        if (items.length === 0) return { ok: true, output: 'Подходящих записей в долговременной памяти нет.' };
        return {
          ok: true,
          output: items.slice(0, 20).map((m) => `[${m.id}] (${m.category}) ${m.text}`).join('\n'),
        };
      }
      const items = store.listMemories();
      if (items.length === 0) return { ok: true, output: 'Долговременная память пока пуста.' };
      return {
        ok: true,
        output: `Записей в памяти (${items.length}):\n` + items.slice(0, 25).map((m) => `[${m.id}] (${m.category}) ${m.text}`).join('\n'),
      };
    } catch (err) {
      return { ok: false, output: `Ошибка памяти: ${err.message}` };
    }
  }

  async _github(args = {}) {
    const gh = this.getGitHub();
    const sub = String(args.action || 'status').toLowerCase();
    const dir = this.permissions.workspaceDir;

    try {
      if (sub === 'status') {
        const st = await gh.getStatus(dir);
        const r = st.activeRepo;
        const lines = [
          `Аккаунт GitHub: ${st.authenticated ? `@${st.user?.login || 'подключён'}` : 'не авторизован (доступны публичные репо)'}`,
          `Рабочая папка: ${dir}`,
        ];
        if (r?.isGitRepo) {
          lines.push(`Репозиторий: ${r.githubRepo || r.remoteUrl || r.repoRoot}`);
          lines.push(`Ветка: ${r.branch || 'detached'} (ahead ${r.ahead}, behind ${r.behind})`);
          if (r.files.length === 0) {
            lines.push('Изменений нет (clean working tree).');
          } else {
            lines.push(`Изменённых файлов (${r.files.length}):`);
            for (const f of r.files.slice(0, 30)) lines.push(`  ${f.status} ${f.path}`);
          }
        } else {
          lines.push('Текущая папка не является git-репозиторием.');
        }
        if (st.connectedRepos.length) {
          lines.push(`Подключённые проекты: ${st.connectedRepos.map((c) => `${c.fullName} (${c.localPath})`).join(', ')}`);
        }
        return { ok: true, githubAction: sub, displayPath: r?.githubRepo || dir, output: lines.join('\n') };
      }

      if (sub === 'repos') {
        const repos = await gh.listRepos({ query: args.query || '', perPage: 30 });
        if (!repos.length) return { ok: true, githubAction: sub, output: 'Репозитории не найдены.' };
        const lines = repos.slice(0, 25).map(
          (r) => `${r.connected ? '✓' : '·'} ${r.fullName} [${r.private ? 'private' : 'public'}]${r.language ? ` (${r.language})` : ''}${r.description ? ` — ${r.description.slice(0, 70)}` : ''}`
        );
        return { ok: true, githubAction: sub, output: lines.join('\n') };
      }

      if (sub === 'connect' || sub === 'clone') {
        const res = await gh.connectRepo({
          repo: args.repo,
          branch: args.branch || null,
          targetDir: args.path || null,
        });
        this.permissions.setWorkspaceDir(res.project.localPath);
        return {
          ok: true,
          githubAction: 'connect',
          workspaceChanged: res.project.localPath,
          fullPath: res.project.localPath,
          displayPath: res.project.fullName,
          output: `Репозиторий ${res.project.fullName} подключён в ${res.project.localPath} и выбран текущей рабочей папкой!`,
        };
      }

      if (sub === 'create_repo') {
        const res = await gh.createRepo({
          name: args.repo || args.name || args.title,
          description: args.body || args.description || '',
          isPrivate: args.private !== false,
          autoInit: true,
          connect: true,
        });
        if (res.connected?.localPath) {
          this.permissions.setWorkspaceDir(res.connected.localPath);
        }
        return {
          ok: true,
          githubAction: sub,
          workspaceChanged: res.connected?.localPath || null,
          fullPath: res.connected?.localPath || null,
          displayPath: res.repo.fullName,
          output: `Создан и подключён репозиторий ${res.repo.fullName}: ${res.repo.htmlUrl} (папка: ${res.connected?.localPath || dir})`,
        };
      }

      if (sub === 'branches') {
        const info = await gh.inspectLocalRepo(dir);
        if (!info.isGitRepo) return { ok: false, githubAction: sub, output: 'Текущая папка не является git-репозиторием.' };
        const lines = info.branches.map((b) => `${b.current ? '* ' : '  '}${b.name}`);
        return { ok: true, githubAction: sub, output: lines.join('\n') || 'Веток пока нет.' };
      }

      if (sub === 'checkout' || sub === 'create_branch') {
        const res = await gh.checkoutBranch(dir, args.branch, { create: sub === 'create_branch' });
        return { ok: true, githubAction: sub, displayPath: res.branch, output: `Ветка переключена: ${res.branch}` };
      }

      if (sub === 'diff') {
        const diff = await gh.getDiff(dir, { staged: Boolean(args.staged) });
        return { ok: true, githubAction: sub, output: diff };
      }

      if (sub === 'log') {
        const info = await gh.inspectLocalRepo(dir);
        if (!info.isGitRepo) return { ok: false, githubAction: sub, output: 'Не git-репозиторий.' };
        const lines = info.commits.map((c) => `${c.hash} ${c.subject} (${c.author}, ${c.relDate})`);
        return { ok: true, githubAction: sub, output: lines.join('\n') || 'Коммитов пока нет.' };
      }

      if (sub === 'commit') {
        const res = await gh.commitChanges(dir, { message: args.message, push: Boolean(args.push) });
        return {
          ok: true,
          githubAction: sub,
          output: `${res.output}${res.pushed ? `\nPush: ${res.pushOutput}` : ''}`,
        };
      }

      if (sub === 'push') {
        const res = await gh.pushRepo(dir, { branch: args.branch || null });
        return { ok: true, githubAction: sub, displayPath: res.branch, output: res.output };
      }

      if (sub === 'pull') {
        const res = await gh.pullRepo(dir, { branch: args.branch || null });
        return { ok: true, githubAction: sub, output: res.output };
      }

      if (sub === 'issues') {
        const issues = await gh.listIssues(dir, { repo: args.repo || null });
        if (!issues.length) return { ok: true, githubAction: sub, output: 'Открытых Issues нет.' };
        const lines = issues.map((i) => `#${i.number} ${i.title} (@${i.author})${i.labels.length ? ` [${i.labels.join(', ')}]` : ''}`);
        return { ok: true, githubAction: sub, output: lines.join('\n') };
      }

      if (sub === 'create_issue') {
        const res = await gh.createIssue(dir, { repo: args.repo || null, title: args.title || args.message, body: args.body || '' });
        return { ok: true, githubAction: sub, output: `Создана Issue #${res.number}: ${res.title} (${res.htmlUrl})` };
      }

      if (sub === 'close_issue') {
        const res = await gh.closeIssue(dir, { repo: args.repo || null, number: args.number });
        return { ok: true, githubAction: sub, output: `Issue #${res.number} закрыта.` };
      }

      if (sub === 'prs') {
        const prs = await gh.listPullRequests(dir, { repo: args.repo || null });
        if (!prs.length) return { ok: true, githubAction: sub, output: 'Открытых Pull Requests нет.' };
        const lines = prs.map((p) => `#${p.number} ${p.title} (${p.head} -> ${p.base}, @${p.author})`);
        return { ok: true, githubAction: sub, output: lines.join('\n') };
      }

      if (sub === 'create_pr') {
        const res = await gh.createPullRequest(dir, {
          repo: args.repo || null,
          title: args.title || args.message,
          body: args.body || '',
          head: args.branch || null,
          base: args.base || 'main',
        });
        return { ok: true, githubAction: sub, output: `Создан PR #${res.number}: ${res.title} (${res.htmlUrl})` };
      }

      if (sub === 'merge_pr') {
        const res = await gh.mergePullRequest(dir, { repo: args.repo || null, number: args.number, method: args.method || 'merge' });
        return { ok: res.ok, githubAction: sub, output: `PR #${args.number}: ${res.message}` };
      }

      if (sub === 'actions') {
        const runs = await gh.listWorkflowRuns(dir, { repo: args.repo || null });
        if (!runs.length) return { ok: true, githubAction: sub, output: 'Запусков GitHub Actions пока нет.' };
        const lines = runs.map((r) => `[${r.conclusion || r.status}] ${r.name} (${r.branch}) — ${r.title}`);
        return { ok: true, githubAction: sub, output: lines.join('\n') };
      }

      return { ok: false, githubAction: sub, output: `Неизвестное действие github: ${sub}` };
    } catch (err) {
      return { ok: false, githubAction: sub, output: `Ошибка GitHub (${sub}): ${err.message}` };
    }
  }

  async _browser(args) {
    const browser = this.getBrowser();
    const res = await browser.execute(args.action || 'snapshot', args, {
      resolvePath: (p) => this.permissions.resolveTargetPath(p),
    });
    if (!res.ok) {
      return {
        ok: false,
        browserAction: res.action,
        displayPath: res.url || args.url || res.action,
        output: `Ошибка браузера (${res.action}): ${res.error || 'не удалось выполнить действие'}`,
      };
    }
    return {
      ok: true,
      browserAction: res.action,
      browserUrl: res.url || browser.currentUrl || '',
      browserTitle: res.title || browser.currentTitle || '',
      screenshotId: res.screenshotId || null,
      imageBase64: res.imageBase64 || null,
      fullPath: res.path || null,
      displayPath: res.summary || res.url || res.action,
      output: res.output || res.summary || 'Готово',
    };
  }

  async _readFile(args) {
    if (!args.path) return { ok: false, output: 'Ошибка: не указан path.' };
    const absPath = this.permissions.resolveTargetPath(args.path);
    const display = this.permissions.formatDisplayPath(absPath);

    let stat;
    try {
      stat = await fsp.stat(absPath);
    } catch {
      return { ok: false, output: `Файл не найден: ${display}` };
    }

    if (stat.isDirectory()) {
      return this._listFiles({ path: args.path });
    }

    const buf = await fsp.readFile(absPath);
    if (isLikelyBinary(absPath, buf)) {
      return {
        ok: false,
        output: `Файл ${display} бинарный (${stat.size} байт), чтение как текст невозможно.`,
      };
    }

    const text = buf.toString('utf8');
    const lines = normalizeLf(text).split('\n');
    const totalLines = lines.length;
    const start = Math.max(1, Number(args.start_line || args.start) || 1);
    const defaultWindow = 150;
    const maxWindow = 250;
    const requestedEnd = Number(args.end_line || args.end);
    const end = requestedEnd
      ? Math.min(totalLines, Math.max(start, Math.min(requestedEnd, start + maxWindow - 1)))
      : Math.min(totalLines, start + defaultWindow - 1);

    const outLines = [];
    let charCount = 0;
    const maxChars = 7500;
    let actualEnd = start - 1;

    for (let i = start; i <= end; i++) {
      const lineStr = `${i}|${lines[i - 1]}`;
      if (charCount + lineStr.length > maxChars && outLines.length > 0) {
        break;
      }
      outLines.push(lineStr);
      charCount += lineStr.length + 1;
      actualEnd = i;
    }

    let header = `[${display}: строки ${start}-${actualEnd} из ${totalLines}]`;
    if (actualEnd < totalLines) {
      header += ` (для чтения дальше укажите start_line=${actualEnd + 1})`;
    }

    return {
      ok: true,
      displayPath: display,
      output: `${header}\n${outLines.join('\n')}`,
    };
  }

  async _writeFile(args) {
    if (!args.path) return { ok: false, output: 'Ошибка: не указан path.' };
    const absPath = this.permissions.resolveTargetPath(args.path);
    const display = this.permissions.formatDisplayPath(absPath);

    let existedBefore = false;
    let beforeContent = null;
    try {
      beforeContent = await fsp.readFile(absPath, 'utf8');
      existedBefore = true;
    } catch {
      existedBefore = false;
    }

    const content = String(args.content ?? '');
    await fsp.mkdir(path.dirname(absPath), { recursive: true });
    await fsp.writeFile(absPath, content, 'utf8');

    // Verify real filesystem write succeeded
    if (!fs.existsSync(absPath)) {
      return { ok: false, displayPath: display, fullPath: absPath, output: `Не удалось подтвердить создание файла: ${absPath}` };
    }

    const diff = computeCompactDiff(beforeContent, content);
    this.undo.record({
      action: existedBefore ? 'overwrite' : 'create',
      filePath: absPath,
      existedBefore,
      beforeContent,
      afterContent: content,
      diff,
    });

    const lineCount = content === '' ? 0 : normalizeLf(content).split('\n').length;
    return {
      ok: true,
      displayPath: display,
      fullPath: absPath,
      diff,
      output: existedBefore
        ? `Файл обновлён: ${display} (+${diff.added}/-${diff.removed}, всего ${pluralLinesRu(lineCount)}) [${absPath}]`
        : `Файл создан: ${display} (${pluralLinesRu(lineCount)}) [${absPath}]`,
    };
  }

  async _createFolder(args) {
    const rawPath = args.path || args.dir || args.name || '';
    if (!rawPath) return { ok: false, output: 'Ошибка: не указан path для создания папки.' };
    const absPath = this.permissions.resolveTargetPath(rawPath);
    const display = this.permissions.formatDisplayPath(absPath);

    const existedBefore = fs.existsSync(absPath);
    if (existedBefore) {
      const st = await fsp.stat(absPath);
      if (!st.isDirectory()) {
        return { ok: false, displayPath: display, fullPath: absPath, output: `Путь ${display} уже существует и это файл, а не папка.` };
      }
      return { ok: true, displayPath: display, fullPath: absPath, output: `Папка уже существует: ${display} [${absPath}]` };
    }

    await fsp.mkdir(absPath, { recursive: true });
    if (!fs.existsSync(absPath)) {
      return { ok: false, displayPath: display, fullPath: absPath, output: `Не удалось подтвердить создание папки: ${absPath}` };
    }

    this.undo.record({
      action: 'mkdir',
      filePath: absPath,
      existedBefore: false,
      beforeContent: null,
      afterContent: null,
      diff: null,
    });

    return {
      ok: true,
      displayPath: display,
      fullPath: absPath,
      output: `Папка создана: ${display} [${absPath}]`,
    };
  }

  async _moveFile(args) {
    const fromRaw = args.from || args.source || args.path || '';
    const toRaw = args.to || args.destination || args.dest || '';
    if (!fromRaw || !toRaw) {
      return { ok: false, output: 'Ошибка: укажите from и to для перемещения/переименования.' };
    }
    const fromAbs = this.permissions.resolveTargetPath(fromRaw);
    const toAbs = this.permissions.resolveTargetPath(toRaw);
    const fromDisplay = this.permissions.formatDisplayPath(fromAbs);
    const toDisplay = this.permissions.formatDisplayPath(toAbs);

    if (!fs.existsSync(fromAbs)) {
      return { ok: false, output: `Источник не найден: ${fromDisplay} [${fromAbs}]` };
    }

    await fsp.mkdir(path.dirname(toAbs), { recursive: true });
    try {
      await fsp.rename(fromAbs, toAbs);
    } catch (err) {
      if (err.code === 'EXDEV') {
        // Cross-drive move on Windows (e.g. C:\ -> D:\)
        await fsp.cp(fromAbs, toAbs, { recursive: true });
        await fsp.rm(fromAbs, { recursive: true, force: true });
      } else {
        throw err;
      }
    }

    this.undo.record({
      action: 'move',
      filePath: toAbs,
      fromPath: fromAbs,
      existedBefore: false,
      beforeContent: null,
      afterContent: null,
      diff: null,
    });

    return {
      ok: true,
      displayPath: `${fromDisplay} -> ${toDisplay}`,
      fullPath: toAbs,
      output: `Перемещено: ${fromDisplay} -> ${toDisplay} [${toAbs}]`,
    };
  }

  async _copyFile(args) {
    const fromRaw = args.from || args.source || args.path || '';
    const toRaw = args.to || args.destination || args.dest || '';
    if (!fromRaw || !toRaw) {
      return { ok: false, output: 'Ошибка: укажите from и to для копирования.' };
    }
    const fromAbs = this.permissions.resolveTargetPath(fromRaw);
    const toAbs = this.permissions.resolveTargetPath(toRaw);
    const fromDisplay = this.permissions.formatDisplayPath(fromAbs);
    const toDisplay = this.permissions.formatDisplayPath(toAbs);

    if (!fs.existsSync(fromAbs)) {
      return { ok: false, output: `Источник не найден: ${fromDisplay} [${fromAbs}]` };
    }

    await fsp.mkdir(path.dirname(toAbs), { recursive: true });
    await fsp.cp(fromAbs, toAbs, { recursive: true });

    this.undo.record({
      action: 'copy',
      filePath: toAbs,
      existedBefore: false,
      beforeContent: null,
      afterContent: null,
      diff: null,
    });

    return {
      ok: true,
      displayPath: `${fromDisplay} -> ${toDisplay}`,
      fullPath: toAbs,
      output: `Скопировано: ${fromDisplay} -> ${toDisplay} [${toAbs}]`,
    };
  }

  async _editFile(args) {
    if (!args.path) return { ok: false, output: 'Ошибка: не указан path.' };
    const absPath = this.permissions.resolveTargetPath(args.path);
    const display = this.permissions.formatDisplayPath(absPath);

    let beforeContent;
    try {
      beforeContent = await fsp.readFile(absPath, 'utf8');
    } catch {
      return { ok: false, output: `Файл не найден: ${display}` };
    }

    const res = applySmartEdit(beforeContent, args);
    if (!res.ok) {
      return { ok: false, displayPath: display, output: `Ошибка edit_file (${display}): ${res.error}` };
    }

    if (res.updated === beforeContent) {
      return { ok: true, displayPath: display, fullPath: absPath, output: `Файл ${display} уже содержит нужный текст (без изменений).` };
    }

    await fsp.writeFile(absPath, res.updated, 'utf8');
    const diff = computeCompactDiff(beforeContent, res.updated);
    this.undo.record({
      action: 'edit',
      filePath: absPath,
      existedBefore: true,
      beforeContent,
      afterContent: res.updated,
      diff,
    });

    return {
      ok: true,
      displayPath: display,
      fullPath: absPath,
      diff,
      strategy: res.strategy,
      output: `Файл изменён: ${display} (+${diff.added}/-${diff.removed}) [${absPath}]`,
    };
  }

  async _deleteFile(args) {
    if (!args.path) return { ok: false, output: 'Ошибка: не указан path.' };
    const absPath = this.permissions.resolveTargetPath(args.path);
    const display = this.permissions.formatDisplayPath(absPath);

    let stat;
    try {
      stat = await fsp.stat(absPath);
    } catch {
      return { ok: false, output: `Файл или папка не найдены: ${display}` };
    }

    if (stat.isDirectory()) {
      // Never allow deleting filesystem root!
      if (path.dirname(absPath) === absPath) {
        return { ok: false, output: `Запрещено удалять корневой диск: ${absPath}` };
      }
      await fsp.rm(absPath, { recursive: true, force: true });
      return { ok: true, displayPath: display, fullPath: absPath, output: `Папка удалена: ${display} [${absPath}]` };
    }

    const beforeBuf = await fsp.readFile(absPath);
    const beforeContent = isLikelyBinary(absPath, beforeBuf) ? null : beforeBuf.toString('utf8');
    await fsp.unlink(absPath);

    if (beforeContent !== null) {
      const diff = computeCompactDiff(beforeContent, null, { maxLines: 25 });
      this.undo.record({
        action: 'delete',
        filePath: absPath,
        existedBefore: true,
        beforeContent,
        afterContent: null,
        diff,
      });
    }

    return { ok: true, displayPath: display, fullPath: absPath, output: `Файл удалён: ${display} [${absPath}]` };
  }

  async _listFiles(args) {
    const absDir = this.permissions.resolveTargetPath(args.path || '.');
    const display = this.permissions.formatDisplayPath(absDir);
    const maxDepth = Math.min(5, Math.max(1, Number(args.depth) || 3));
    const maxEntries = 80;
    const results = [];
    let truncated = false;

    const walk = async (dir, depth) => {
      if (results.length >= maxEntries) {
        truncated = true;
        return;
      }
      let entries;
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      entries.sort((a, b) => {
        if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      for (const entry of entries) {
        if (results.length >= maxEntries) {
          truncated = true;
          return;
        }
        if (entry.isDirectory() && IGNORED_DIRS.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        const rel = path.relative(absDir, full).replace(/\\/g, '/');
        if (entry.isDirectory()) {
          results.push(`${rel}/`);
          if (depth < maxDepth) {
            await walk(full, depth + 1);
          }
        } else {
          results.push(rel);
        }
      }
    };

    try {
      const st = await fsp.stat(absDir);
      if (!st.isDirectory()) {
        return { ok: false, output: `${display} не является папкой.` };
      }
    } catch {
      return { ok: false, output: `Папка не найдена: ${display}` };
    }

    await walk(absDir, 1);
    if (results.length === 0) {
      return { ok: true, displayPath: display, output: `[${display}: папка пуста]` };
    }

    const footer = truncated ? `\n... (показаны первые ${maxEntries} элементов)` : '';
    return {
      ok: true,
      displayPath: display,
      output: `[Файлы в ${display}]\n${results.join('\n')}${footer}`,
    };
  }

  async _searchFiles(args) {
    const query = String(args.query || args.pattern || '').trim();
    if (!query) return { ok: false, output: 'Ошибка: не указан query для поиска.' };
    const absDir = this.permissions.resolveTargetPath(args.path || '.');
    const display = this.permissions.formatDisplayPath(absDir);

    let regex = null;
    try {
      regex = new RegExp(query, 'i');
    } catch {
      regex = null;
    }
    const lowerQuery = query.toLowerCase();

    const matches = [];
    const maxMatches = 30;
    let filesScanned = 0;
    const maxFiles = 400;

    const scanFile = async (filePath) => {
      if (matches.length >= maxMatches || filesScanned >= maxFiles) return;
      if (isLikelyBinary(filePath)) return;
      filesScanned++;
      let st;
      try {
        st = await fsp.stat(filePath);
        if (st.size > 512 * 1024) return; // skip huge files >512KB
      } catch {
        return;
      }
      let buf;
      try {
        buf = await fsp.readFile(filePath);
      } catch {
        return;
      }
      if (isLikelyBinary(filePath, buf)) return;
      const lines = normalizeLf(buf.toString('utf8')).split('\n');
      const rel = this.permissions.formatDisplayPath(filePath).replace(/\\/g, '/');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const hit = regex ? regex.test(line) : line.toLowerCase().includes(lowerQuery);
        if (hit) {
          const clipped = line.trim().slice(0, 140);
          matches.push(`${rel}:${i + 1}: ${clipped}`);
          if (matches.length >= maxMatches) return;
        }
      }
    };

    const walk = async (dir) => {
      if (matches.length >= maxMatches || filesScanned >= maxFiles) return;
      let entries;
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (matches.length >= maxMatches || filesScanned >= maxFiles) return;
        const full = path.join(dir, entry.name);
        const nameHit = regex ? regex.test(entry.name) : entry.name.toLowerCase().includes(lowerQuery);
        if (nameHit) {
          const rel = this.permissions.formatDisplayPath(full).replace(/\\/g, '/');
          matches.push(`${rel}${entry.isDirectory() ? '/' : ''} [имя совпало]`);
          if (matches.length >= maxMatches) return;
        }
        if (entry.isDirectory()) {
          if (!IGNORED_DIRS.has(entry.name)) await walk(full);
        } else {
          await scanFile(full);
        }
      }
    };

    try {
      const st = await fsp.stat(absDir);
      if (st.isFile()) await scanFile(absDir);
      else await walk(absDir);
    } catch {
      return { ok: false, output: `Путь не найден: ${display}` };
    }

    if (matches.length === 0) {
      return { ok: true, displayPath: display, output: `Совпадений для "${query}" в ${display} не найдено.` };
    }

    return {
      ok: true,
      displayPath: display,
      output: `[Найдено ${matches.length} совпадений для "${query}"]\n${matches.join('\n')}`,
    };
  }

  _runCommand(args, signal) {
    const command = String(args.command || '').trim();
    if (!command) return Promise.resolve({ ok: false, output: 'Ошибка: пустая команда.' });
    const timeoutMs = Math.min(60000, Math.max(1000, Number(args.timeout_ms) || 20000));

    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let killedByTimeout = false;
      const maxBuf = 24000;

      const execCmd =
        process.platform === 'win32' && !/^\s*chcp\b/i.test(command)
          ? `chcp 65001>nul & ${command}`
          : command;

      const child = spawn(execCmd, {
        cwd: this.permissions.workspaceDir,
        env: process.env,
        shell: true,
        windowsHide: true,
      });

      const timer = setTimeout(() => {
        killedByTimeout = true;
        try {
          child.kill('SIGTERM');
          setTimeout(() => {
            try { child.kill('SIGKILL'); } catch { /* ignore */ }
          }, 1000).unref();
        } catch {
          // ignore
        }
      }, timeoutMs);

      const onAbort = () => {
        try { child.kill('SIGTERM'); } catch { /* ignore */ }
      };
      if (signal) {
        if (signal.aborted) onAbort();
        else signal.addEventListener('abort', onAbort, { once: true });
      }

      child.stdout?.on('data', (d) => {
        if (stdout.length < maxBuf) stdout += d.toString('utf8');
      });
      child.stderr?.on('data', (d) => {
        if (stderr.length < maxBuf) stderr += d.toString('utf8');
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve({ ok: false, output: `Не удалось запустить команду: ${err.message}` });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);

        const capOutput = (s, maxLen = 2800) => {
          const clean = s.trim();
          if (clean.length <= maxLen) return clean;
          const head = clean.slice(0, Math.floor(maxLen * 0.6));
          const tail = clean.slice(-Math.floor(maxLen * 0.35));
          return `${head}\n... [обрезано ${clean.length - maxLen} символов для экономии контекста] ...\n${tail}`;
        };

        const parts = [];
        parts.push(`[exit=${code}${killedByTimeout ? ', timeout' : ''}]`);
        const outCap = capOutput(stdout);
        const errCap = capOutput(stderr, 1200);
        if (outCap) parts.push(outCap);
        if (errCap) parts.push(`stderr:\n${errCap}`);
        if (!outCap && !errCap) parts.push('(вывод пуст)');

        resolve({
          ok: code === 0 && !killedByTimeout,
          exitCode: code,
          output: parts.join('\n'),
        });
      });
    });
  }
}

/**
 * Helper: read @file references in user messages so 3B-10B models get the file
 * immediately without wasting an extra tool-calling roundtrip!
 */
export function expandAtFileMentions(inputText, permissions) {
  const attached = [];
  // Matches @path/to/file.ext (ignores email addresses like user@domain.com by requiring start or whitespace before @)
  const regex = /(^|\s)@([^\s,;'"`()[\]{}]+)/g;
  const seen = new Set();

  let match;
  while ((match = regex.exec(inputText)) !== null) {
    const rawRef = match[2].replace(/[.,!?:]+$/, '');
    if (!rawRef || seen.has(rawRef)) continue;
    seen.add(rawRef);

    const absPath = permissions.resolveTargetPath(rawRef);
    const evalPerm = permissions.evaluate('read', { targetPath: absPath });
    if (evalPerm.decision !== 'allow') continue;

    try {
      const st = fs.statSync(absPath);
      if (!st.isFile() || st.size > 128 * 1024) continue;
      const buf = fs.readFileSync(absPath);
      if (isLikelyBinary(absPath, buf)) continue;
      const lines = normalizeLf(buf.toString('utf8')).split('\n');
      const capped = lines.slice(0, 150);
      const numbered = capped.map((l, i) => `${i + 1}|${l}`).join('\n');
      const display = permissions.formatDisplayPath(absPath);
      const note = lines.length > 150 ? ` (показаны первые 150 из ${lines.length} строк)` : '';
      attached.push({
        displayPath: display,
        content: `[Файл ${display}${note}]\n${numbered}`,
      });
    } catch {
      // Not an existing file; leave untouched
    }
  }

  if (attached.length === 0) {
    return { text: inputText, attached: [] };
  }

  const contextBlock = attached.map((a) => a.content).join('\n\n');
  return {
    text: `${inputText}\n\n${contextBlock}`,
    attached: attached.map((a) => a.displayPath),
  };
}
