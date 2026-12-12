import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const PERMISSION_MODES = {
  FULL_COMPUTER: 'full-computer',
  WORKSPACE_AUTO: 'workspace-auto',
  ASK_EACH: 'ask-each',
  READ_ONLY: 'read-only',
};

export const PERMISSION_MODE_META = {
  [PERMISSION_MODES.FULL_COMPUTER]: {
    id: PERMISSION_MODES.FULL_COMPUTER,
    badge: 'полный доступ',
    shortLabel: 'Полный доступ к файлам и системе ПК',
    description:
      'Свободное создание, редактирование, перемещение, копирование, удаление файлов/папок и выполнение команд в любой папке ПК (с авто-бэкапом /undo; опасные команды переспрашиваются).',
  },
  [PERMISSION_MODES.WORKSPACE_AUTO]: {
    id: PERMISSION_MODES.WORKSPACE_AUTO,
    badge: 'папка: авто',
    shortLabel: 'Рабочая папка (авто)',
    description:
      'Автоматическое чтение, создание и редактирование файлов и папок внутри рабочей папки (с /undo). Удаление, команды и выход за пределы папки требуют подтверждения.',
  },
  [PERMISSION_MODES.ASK_EACH]: {
    id: PERMISSION_MODES.ASK_EACH,
    badge: 'по запросу',
    shortLabel: 'Подтверждать каждое изменение',
    description:
      'Чтение разрешено. Перед каждым созданием, изменением, удалением файла/папки или запуском команды показывается diff и запрос [y/n/a].',
  },
  [PERMISSION_MODES.READ_ONLY]: {
    id: PERMISSION_MODES.READ_ONLY,
    badge: 'только чтение',
    shortLabel: 'Только чтение / Чат',
    description:
      'Модель может только читать файлы и отвечать на вопросы. Изменение файлов и запуск команд запрещены (можно включить позже через /perm).',
  },
};

const DANGEROUS_COMMAND_PATTERNS = [
  /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(\/|~|\$HOME|\*|\.\.)/i,
  /\brm\s+-[a-zA-Z]*f[a-zA-Z]*r[a-zA-Z]*\s+(\/|~|\$HOME|\*|\.\.)/i,
  /\bmkfs(\.[a-z0-9]+)?\b/i,
  /\bdd\s+if=/i,
  /\bformat\s+[a-z]:/i,
  /\bdel\s+\/[a-z\s]*[sq][a-z\s]*[a-z]:\\/i,
  /\brd\s+\/s\s+\/q\s+[a-z]:\\/i,
  /\brmdir\s+\/s\s+\/q\s+[a-z]:\\/i,
  /\b(shutdown|reboot|poweroff|halt)\b/i,
  /:\(\)\s*\{\s*:\|:\s*&\s*\}\s*;\s*:/,
  />\s*\/dev\/(sd[a-z]|nvme\d|disk\d)/i,
  /\breg\s+delete\s+HK(LM|CU|CR)\\/i,
];

/**
 * Resolve the deepest existing ancestor via realpathSync to prevent symlink traversal.
 */
function resolveRealAware(targetPath) {
  const abs = path.resolve(targetPath);
  const tail = [];
  let cursor = abs;

  while (true) {
    try {
      const real = fs.realpathSync(cursor);
      return tail.length ? path.join(real, ...tail.reverse()) : real;
    } catch {
      const parent = path.dirname(cursor);
      if (parent === cursor) {
        return abs;
      }
      tail.push(path.basename(cursor));
      cursor = parent;
    }
  }
}

export function isDangerousCommand(command) {
  if (!command || typeof command !== 'string') return false;
  return DANGEROUS_COMMAND_PATTERNS.some((re) => re.test(command));
}

/**
 * Detect key OS paths (Desktop, Documents, Downloads, Home) once for system prompt context.
 */
export function getSystemPaths(workspaceDir = process.cwd()) {
  const home = os.homedir();
  const findExisting = (...candidates) => {
    for (const c of candidates) {
      if (c && fs.existsSync(c)) return c;
    }
    return candidates[0] || home;
  };

  const desktop = findExisting(
    path.join(home, 'Desktop'),
    path.join(home, 'OneDrive', 'Desktop'),
    path.join(home, 'Рабочий стол')
  );
  const documents = findExisting(
    path.join(home, 'Documents'),
    path.join(home, 'OneDrive', 'Documents'),
    path.join(home, 'Документы')
  );
  const downloads = findExisting(
    path.join(home, 'Downloads'),
    path.join(home, 'Загрузки')
  );

  const osLabel =
    process.platform === 'win32'
      ? 'Windows'
      : process.platform === 'darwin'
        ? 'macOS'
        : 'Linux';

  return {
    osLabel,
    platform: process.platform,
    home,
    desktop,
    documents,
    downloads,
    workspace: path.resolve(workspaceDir),
  };
}

/**
 * Expand ~, $HOME, and Windows %ENVVAR% (e.g. %USERPROFILE%\Desktop) cleanly.
 */
export function expandPath(inputPath, fallback = '') {
  if (!inputPath || typeof inputPath !== 'string') return fallback;
  let p = inputPath.trim();

  // Strip wrapping quotes if a small model included them
  if ((p.startsWith('"') && p.endsWith('"')) || (p.startsWith("'") && p.endsWith("'"))) {
    p = p.slice(1, -1).trim();
  }

  // Expand Windows %VAR% references
  p = p.replace(/%([A-Za-z0-9_]+)%/g, (full, name) => {
    if (process.env[name] !== undefined) return process.env[name];
    const upper = name.toUpperCase();
    if (upper === 'USERPROFILE' || upper === 'HOME') return os.homedir();
    if (upper === 'TEMP' || upper === 'TMP') return os.tmpdir();
    for (const [k, v] of Object.entries(process.env)) {
      if (k.toUpperCase() === upper && v !== undefined) return v;
    }
    return full;
  });

  // Expand $HOME and ${HOME}
  p = p.replace(/\$\{HOME\}|\$HOME\b/g, os.homedir());

  // Expand leading ~
  if (p === '~' || p.startsWith('~/') || p.startsWith('~\\')) {
    p = path.join(os.homedir(), p.slice(1));
  }

  return p;
}

export class PermissionManager {
  constructor({ workspaceDir = process.cwd(), mode = PERMISSION_MODES.ASK_EACH } = {}) {
    this.workspaceDir = path.resolve(workspaceDir);
    this.workspaceReal = resolveRealAware(this.workspaceDir);
    this.mode = mode;
    this.alwaysAllowedOps = new Set();
    this.auditLog = [];
    this.grantedAt = null;
  }

  setMode(mode) {
    if (!PERMISSION_MODE_META[mode]) {
      throw new Error(`Неизвестный режим прав доступа: ${mode}`);
    }
    this.mode = mode;
    this.alwaysAllowedOps.clear();
    this.grantedAt = new Date().toISOString();
  }

  setWorkspaceDir(dir) {
    const expanded = this.expandPath(dir);
    const resolved = path.resolve(this.workspaceDir, expanded);
    this.workspaceDir = resolved;
    this.workspaceReal = resolveRealAware(resolved);
    return this.workspaceDir;
  }

  getModeMeta() {
    return PERMISSION_MODE_META[this.mode] || PERMISSION_MODE_META[PERMISSION_MODES.ASK_EACH];
  }

  getSystemPaths() {
    return getSystemPaths(this.workspaceDir);
  }

  expandPath(inputPath) {
    return expandPath(inputPath, this.workspaceDir);
  }

  resolveTargetPath(inputPath) {
    const expanded = this.expandPath(inputPath);
    if (path.isAbsolute(expanded)) {
      return path.resolve(expanded);
    }

    // Smart OS shortcut folder resolution when user/model writes "Рабочий стол/файл.txt" or "Desktop/папка"
    const normalized = expanded.replace(/\\/g, '/');
    const sys = this.getSystemPaths();
    const shortcuts = [
      { prefixes: ['рабочий стол', 'desktop'], base: sys.desktop, checkLocal: 'Desktop' },
      { prefixes: ['документы', 'documents'], base: sys.documents, checkLocal: 'Documents' },
      { prefixes: ['загрузки', 'downloads'], base: sys.downloads, checkLocal: 'Downloads' },
    ];

    const lowerNorm = normalized.toLowerCase();
    for (const sc of shortcuts) {
      for (const prefix of sc.prefixes) {
        if (lowerNorm === prefix || lowerNorm.startsWith(`${prefix}/`)) {
          // If workspace itself doesn't explicitly contain a local subfolder with that English name, map to real OS folder
          const localCandidate = path.join(this.workspaceDir, sc.checkLocal);
          const isRussian = /[^\x00-\x7f]/.test(prefix);
          if (isRussian || !fs.existsSync(localCandidate)) {
            const rest = normalized.slice(prefix.length).replace(/^\/+/, '');
            return rest ? path.resolve(sc.base, rest) : path.resolve(sc.base);
          }
        }
      }
    }

    return path.resolve(this.workspaceDir, expanded);
  }

  isInsideWorkspace(targetPath) {
    const realTarget = resolveRealAware(targetPath);
    let base = this.workspaceReal;
    let target = realTarget;

    if (process.platform === 'win32') {
      base = base.toLowerCase();
      target = target.toLowerCase();
    }

    const rel = path.relative(base, target);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  }

  formatDisplayPath(absPath) {
    if (this.isInsideWorkspace(absPath)) {
      const rel = path.relative(this.workspaceDir, absPath);
      return rel ? rel.replace(/\\/g, '/') : '.';
    }
    return absPath;
  }

  /**
   * Evaluate whether an operation is 'allow', 'ask', or 'deny'.
   *
   * @param {'read'|'list'|'search'|'write'|'edit'|'mkdir'|'move'|'copy'|'delete'|'run'|'browser_read'|'browser_act'} action
   * @param {{ targetPath?: string, secondaryPath?: string, command?: string, url?: string }} context
   */
  evaluate(action, context = {}) {
    const isReadOp = action === 'read' || action === 'list' || action === 'search';
    const isBrowserRead = action === 'browser_read';
    const isBrowserAct = action === 'browser_act';
    const isGithubRead = action === 'github_read';
    const isGithubAct = action === 'github_act';
    const isMemoryRead = action === 'memory_read';
    const isMemoryWrite = action === 'memory_write';
    const isMcpRead = action === 'mcp_read';
    const isMcpAct = action === 'mcp_act';
    const isMutatingFileOp =
      action === 'write' || action === 'edit' || action === 'mkdir' || action === 'move' || action === 'copy';
    const isDeleteOp = action === 'delete';
    const isRunOp = action === 'run';

    const targetPath = context.targetPath ? this.resolveTargetPath(context.targetPath) : this.workspaceDir;
    const secondaryInside = context.secondaryPath
      ? this.isInsideWorkspace(this.resolveTargetPath(context.secondaryPath))
      : true;
    const insideWorkspace = this.isInsideWorkspace(targetPath) && secondaryInside;
    const dangerous = isRunOp && isDangerousCommand(context.command || '');

    // Catastrophic commands ALWAYS require explicit confirmation (or deny in read-only)
    if (dangerous) {
      if (this.mode === PERMISSION_MODES.READ_ONLY) {
        return {
          decision: 'deny',
          reason: 'Режим «Только чтение»: выполнение команд запрещено.',
          dangerous: true,
          insideWorkspace,
          resolvedPath: targetPath,
        };
      }
      return {
        decision: 'ask',
        reason: 'Обнаружена потенциально опасная системная команда!',
        dangerous: true,
        insideWorkspace,
        resolvedPath: targetPath,
      };
    }

    // Browser operations across permission modes
    if (isBrowserRead || isBrowserAct) {
      if (this.mode === PERMISSION_MODES.FULL_COMPUTER) {
        return {
          decision: 'allow',
          reason: 'Полный доступ: управление браузером разрешено',
          insideWorkspace: true,
          resolvedPath: context.url || targetPath,
        };
      }
      if (this.mode === PERMISSION_MODES.READ_ONLY) {
        if (isBrowserRead) {
          return {
            decision: 'allow',
            reason: 'Просмотр страниц в браузере разрешён',
            insideWorkspace: true,
            resolvedPath: context.url || targetPath,
          };
        }
        return {
          decision: 'deny',
          reason: 'Режим «Только чтение»: интерактивные действия в браузере (клики, ввод, JS) отключены. Включите через /perm.',
          insideWorkspace: true,
          resolvedPath: context.url || targetPath,
        };
      }
      if (isBrowserRead) {
        return {
          decision: 'allow',
          reason: 'Просмотр и чтение страницы в браузере',
          insideWorkspace: true,
          resolvedPath: context.url || targetPath,
        };
      }
      if (this.alwaysAllowedOps.has('browser_act')) {
        return {
          decision: 'allow',
          reason: 'Управление браузером разрешено на сессию',
          insideWorkspace: true,
          resolvedPath: context.url || targetPath,
        };
      }
      return {
        decision: 'ask',
        reason: 'Действие в браузере (клик, ввод текста, скрипт или загрузка)',
        insideWorkspace: true,
        resolvedPath: context.url || targetPath,
      };
    }

    // GitHub / Git repository operations across permission modes
    if (isGithubRead || isGithubAct) {
      if (isGithubRead) {
        return {
          decision: 'allow',
          reason: 'Чтение статуса, веток, diff, Issues, PR и CI в GitHub',
          insideWorkspace: true,
          resolvedPath: targetPath,
        };
      }
      if (this.mode === PERMISSION_MODES.READ_ONLY) {
        return {
          decision: 'deny',
          reason: 'Режим «Только чтение»: изменения Git/GitHub (commit, push, PR, clone) отключены. Включите через /perm.',
          insideWorkspace: true,
          resolvedPath: targetPath,
        };
      }
      if (this.mode === PERMISSION_MODES.FULL_COMPUTER || this.mode === PERMISSION_MODES.WORKSPACE_AUTO) {
        return {
          decision: 'allow',
          reason: 'Управление подключённым GitHub-проектом разрешено',
          insideWorkspace: true,
          resolvedPath: targetPath,
        };
      }
      if (this.alwaysAllowedOps.has('github_act')) {
        return {
          decision: 'allow',
          reason: 'Операции Git/GitHub разрешены на сессию',
          insideWorkspace: true,
          resolvedPath: targetPath,
        };
      }
      return {
        decision: 'ask',
        reason: 'Операция Git/GitHub (клонирование, коммит, push, PR, Issue)',
        insideWorkspace: true,
        resolvedPath: targetPath,
      };
    }

    // Long-term AI memory (safe local ~/.ollamacode/memory.json)
    if (isMemoryRead || isMemoryWrite) {
      if (isMemoryRead) {
        return {
          decision: 'allow',
          reason: 'Чтение долговременной памяти ассистента',
          insideWorkspace: true,
          resolvedPath: targetPath,
        };
      }
      if (this.mode === PERMISSION_MODES.READ_ONLY) {
        return {
          decision: 'deny',
          reason: 'Режим «Только чтение»: сохранение новых записей в память отключено.',
          insideWorkspace: true,
          resolvedPath: targetPath,
        };
      }
      return {
        decision: 'allow',
        reason: 'Сохранение факта в локальную долговременную память',
        insideWorkspace: true,
        resolvedPath: targetPath,
      };
    }

    // Connected MCP servers (PC control, apps, Obsidian, Blender, external tools)
    if (isMcpRead || isMcpAct) {
      if (isMcpRead) {
        return {
          decision: 'allow',
          reason: 'Чтение данных через подключённый MCP-сервер',
          insideWorkspace: true,
          resolvedPath: targetPath,
        };
      }
      if (this.mode === PERMISSION_MODES.READ_ONLY) {
        return {
          decision: 'deny',
          reason: 'Режим «Только чтение»: изменяющие действия MCP отключены. Включите через /perm.',
          insideWorkspace: true,
          resolvedPath: targetPath,
        };
      }
      if (this.mode === PERMISSION_MODES.FULL_COMPUTER || this.alwaysAllowedOps.has('mcp_act')) {
        return {
          decision: 'allow',
          reason: 'Полный доступ: выполнение инструмента MCP разрешено',
          insideWorkspace: true,
          resolvedPath: targetPath,
        };
      }
      return {
        decision: 'ask',
        reason: 'Действие через подключённый MCP-сервер (программа / ПК)',
        insideWorkspace: true,
        resolvedPath: targetPath,
      };
    }

    // Mode: READ_ONLY
    if (this.mode === PERMISSION_MODES.READ_ONLY) {
      if (isReadOp && insideWorkspace) {
        return { decision: 'allow', reason: 'Чтение в рабочей папке', insideWorkspace, resolvedPath: targetPath };
      }
      if (isReadOp && !insideWorkspace) {
        return {
          decision: 'ask',
          reason: 'Чтение за пределами рабочей папки',
          insideWorkspace,
          resolvedPath: targetPath,
        };
      }
      return {
        decision: 'deny',
        reason: 'Доступ на запись отключён (режим «Только чтение»). Включите доступ командой /perm.',
        insideWorkspace,
        resolvedPath: targetPath,
      };
    }

    // Mode: FULL_COMPUTER
    if (this.mode === PERMISSION_MODES.FULL_COMPUTER) {
      return {
        decision: 'allow',
        reason: 'Полный доступ к файлам и системе ПК разрешён пользователем',
        insideWorkspace,
        resolvedPath: targetPath,
      };
    }

    // Mode: WORKSPACE_AUTO
    if (this.mode === PERMISSION_MODES.WORKSPACE_AUTO) {
      if (insideWorkspace) {
        if (isReadOp || isMutatingFileOp) {
          return { decision: 'allow', reason: 'Разрешено в рабочей папке', insideWorkspace, resolvedPath: targetPath };
        }
        if ((isDeleteOp || isRunOp) && this.alwaysAllowedOps.has(action)) {
          return { decision: 'allow', reason: 'Разрешено на сессию', insideWorkspace, resolvedPath: targetPath };
        }
        return {
          decision: 'ask',
          reason: isDeleteOp ? 'Удаление файла или папки' : 'Выполнение команды в терминале',
          insideWorkspace,
          resolvedPath: targetPath,
        };
      }
      const key = `outside:${action}`;
      if (this.alwaysAllowedOps.has(key)) {
        return { decision: 'allow', reason: 'Разрешено на сессию', insideWorkspace, resolvedPath: targetPath };
      }
      return {
        decision: 'ask',
        reason: 'Путь находится за пределами рабочей папки',
        insideWorkspace,
        resolvedPath: targetPath,
      };
    }

    // Mode: ASK_EACH
    if (isReadOp && insideWorkspace) {
      return { decision: 'allow', reason: 'Чтение в рабочей папке', insideWorkspace, resolvedPath: targetPath };
    }
    const opKey = insideWorkspace ? action : `outside:${action}`;
    if (this.alwaysAllowedOps.has(opKey)) {
      return { decision: 'allow', reason: 'Разрешено на сессию', insideWorkspace, resolvedPath: targetPath };
    }
    return {
      decision: 'ask',
      reason: insideWorkspace ? 'Требуется подтверждение операции' : 'Путь за пределами рабочей папки',
      insideWorkspace,
      resolvedPath: targetPath,
    };
  }

  grantSessionPermission(action, insideWorkspace = true) {
    const key = insideWorkspace ? action : `outside:${action}`;
    this.alwaysAllowedOps.add(key);
  }

  recordAudit({ action, target, allowed, auto = false, note = '' }) {
    this.auditLog.push({
      ts: new Date().toISOString(),
      action,
      target,
      allowed,
      auto,
      note,
    });
    if (this.auditLog.length > 200) {
      this.auditLog.shift();
    }
  }

  getAuditLog() {
    return this.auditLog.slice();
  }
}
