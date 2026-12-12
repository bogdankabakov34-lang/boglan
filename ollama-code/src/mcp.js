import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFile } from 'node:child_process';

const MCP_PROTOCOL_VERSION = '2024-11-05';

function execFileAsync(cmd, args = [], opts = {}) {
  return new Promise((resolve) => {
    try {
      execFile(
        cmd,
        args,
        {
          timeout: opts.timeout || 12000,
          maxBuffer: opts.maxBuffer || 4 * 1024 * 1024,
          windowsHide: true,
          encoding: 'utf8',
          ...(opts.env ? { env: opts.env } : {}),
        },
        (err, stdout, stderr) => {
          resolve({
            ok: !err,
            stdout: String(stdout || ''),
            stderr: String(stderr || ''),
            error: err ? err.message : null,
          });
        }
      );
    } catch (err) {
      resolve({ ok: false, stdout: '', stderr: '', error: err.message });
    }
  });
}

function runPowerShell(script, timeout = 12000) {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  return execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    { timeout }
  );
}

function safeReadJson(filePath, fallback = null) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return raw.trim() ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJsonSync(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const content = JSON.stringify(data, null, 2);
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  try {
    fs.renameSync(tmp, filePath);
  } catch {
    fs.writeFileSync(filePath, content, 'utf8');
    try {
      fs.unlinkSync(tmp);
    } catch {
      // ignore
    }
  }
}

function formatBytes(n) {
  const v = Number(n) || 0;
  if (v >= 1024 ** 3) return `${(v / 1024 ** 3).toFixed(2)} ГБ`;
  if (v >= 1024 ** 2) return `${(v / 1024 ** 2).toFixed(1)} МБ`;
  if (v >= 1024) return `${(v / 1024).toFixed(1)} КБ`;
  return `${Math.round(v)} Б`;
}

// ============================================================================
// 1. BUILTIN FULL-PC MCP SERVER (0 ms, Zero Dependencies, Win/Linux/macOS)
// ============================================================================

const BUILTIN_PC_TOOLS = [
  {
    name: 'pc_system_info',
    description: 'Полная сводка о компьютере: ОС, CPU, RAM, диски, сеть, пользователь и папки',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'pc_processes',
    description: 'Список запущенных программ и процессов на ПК (можно фильтровать по имени)',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        filter: { type: 'string', description: 'Часть имени процесса (необязательно)' },
        limit: { type: 'integer', description: 'Максимум строк (по умолч. 25)' },
      },
    },
  },
  {
    name: 'pc_installed_apps',
    description: 'Найти установленные программы на ПК (реестр/меню Пуск/Applications)',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Поиск по названию программы' },
      },
    },
  },
  {
    name: 'pc_launch_app',
    description: 'Запустить любую программу, файл или URL на компьютере (notepad, calc, chrome, code, telegram и др.)',
    readOnly: false,
    inputSchema: {
      type: 'object',
      properties: {
        target: { type: 'string', description: 'Имя программы, путь к .exe, документу или URL' },
        args: { type: 'string', description: 'Аргументы запуска (необязательно)' },
      },
      required: ['target'],
    },
  },
  {
    name: 'pc_kill_process',
    description: 'Закрыть запущенную программу / процесс по имени или PID',
    readOnly: false,
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Имя процесса (напр. notepad)' },
        pid: { type: 'integer', description: 'PID процесса' },
      },
    },
  },
  {
    name: 'pc_windows',
    description: 'Список открытых окон рабочего стола или управление окном (list / focus / minimize / maximize)',
    readOnly: false,
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'list | focus | minimize | maximize' },
        title: { type: 'string', description: 'Часть заголовка окна для focus/minimize/maximize' },
      },
    },
  },
  {
    name: 'pc_clipboard',
    description: 'Прочитать или записать текст в системный буфер обмена компьютера',
    readOnly: false,
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'read | write' },
        text: { type: 'string', description: 'Текст для записи в буфер (при action=write)' },
      },
    },
  },
  {
    name: 'pc_screenshot_screen',
    description: 'Сделать реальный скриншот всего экрана компьютера и сохранить PNG',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        outputPath: { type: 'string', description: 'Куда сохранить PNG (необязательно)' },
      },
    },
  },
  {
    name: 'pc_volume',
    description: 'Управление системной громкостью ПК (mute / unmute / up / down / set)',
    readOnly: false,
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', description: 'mute | up | down | set' },
        level: { type: 'integer', description: 'Уровень 0..100 (для set)' },
      },
    },
  },
  {
    name: 'pc_notify',
    description: 'Показать системное уведомление на рабочем столе',
    readOnly: false,
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Заголовок уведомления' },
        message: { type: 'string', description: 'Текст уведомления' },
      },
      required: ['message'],
    },
  },
];

const BUILTIN_FS_TOOLS = [
  {
    name: 'fs_drives',
    description: 'Список всех дисков/разделов компьютера и свободное место',
    readOnly: true,
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'fs_find_files',
    description: 'Быстрый поиск файлов и папок по имени в любой директории ПК',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        dir: { type: 'string', description: 'Начальная папка (напр. C:\\Users или ~)' },
        pattern: { type: 'string', description: 'Часть имени файла' },
        maxResults: { type: 'integer', description: 'Лимит результатов (по умолч. 40)' },
      },
      required: ['pattern'],
    },
  },
  {
    name: 'fs_stat_info',
    description: 'Подробная информация о файле/папке (размер, даты, SHA-256 для файлов до 20 МБ)',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Путь к файлу или папке' },
      },
      required: ['path'],
    },
  },
];

// Builtin Obsidian Vault MCP (works instantly with zero npm/python dependencies!)
const BUILTIN_OBSIDIAN_TOOLS = [
  {
    name: 'obsidian_list_notes',
    description: 'Список Markdown-заметок в Obsidian Vault',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Фильтр по названию заметки' } },
    },
  },
  {
    name: 'obsidian_read_note',
    description: 'Прочитать заметку из Obsidian Vault',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: { note: { type: 'string', description: 'Имя или путь заметки (.md)' } },
      required: ['note'],
    },
  },
  {
    name: 'obsidian_write_note',
    description: 'Создать, обновить или дописать заметку в Obsidian Vault',
    readOnly: false,
    inputSchema: {
      type: 'object',
      properties: {
        note: { type: 'string', description: 'Имя заметки (напр. Идеи.md)' },
        content: { type: 'string', description: 'Содержимое заметки' },
        append: { type: 'boolean', description: 'Дописать в конец вместо перезаписи' },
      },
      required: ['note', 'content'],
    },
  },
  {
    name: 'obsidian_search',
    description: 'Полнотекстовый поиск по всем заметкам в Obsidian Vault',
    readOnly: true,
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Текст для поиска' } },
      required: ['query'],
    },
  },
];

async function executeBuiltinPcTool(toolName, args = {}, ctx = {}) {
  const plat = process.platform;

  if (toolName === 'pc_system_info') {
    const cpus = os.cpus() || [];
    const total = os.totalmem();
    const free = os.freemem();
    const nets = os.networkInterfaces() || {};
    const ips = [];
    for (const [ifName, addrs] of Object.entries(nets)) {
      for (const a of addrs || []) {
        if (!a.internal && a.family === 'IPv4') ips.push(`${ifName}: ${a.address}`);
      }
    }
    const info = [
      `ОС: ${os.type()} ${os.release()} (${plat} ${os.arch()})`,
      `Имя ПК: ${os.hostname()} | Пользователь: ${os.userInfo().username}`,
      `CPU: ${cpus[0]?.model || 'unknown'} (${cpus.length} потоков)`,
      `RAM: занято ${formatBytes(total - free)} / ${formatBytes(total)} (свободно ${formatBytes(free)})`,
      `Аптайм: ${(os.uptime() / 3600).toFixed(1)} ч`,
      `Домашняя папка: ${os.homedir()}`,
      `Рабочая папка: ${ctx.workspaceDir || process.cwd()}`,
      ips.length ? `Сеть: ${ips.join(', ')}` : 'Сеть: локальная',
    ];
    return { ok: true, text: info.join('\n') };
  }

  if (toolName === 'pc_processes') {
    const filter = String(args.filter || '').trim().toLowerCase();
    const limit = Math.min(80, Math.max(5, Number(args.limit) || 25));
    if (plat === 'win32') {
      const ps = `Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 120 ProcessName,Id,@{N='MemMB';E={[math]::Round($_.WorkingSet64/1MB,1)}},MainWindowTitle | ConvertTo-Json -Compress`;
      const r = await runPowerShell(ps);
      if (!r.ok) return { ok: false, text: `Ошибка получения процессов: ${r.error || r.stderr}` };
      let list = [];
      try {
        const parsed = JSON.parse(r.stdout || '[]');
        list = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        return { ok: true, text: r.stdout.slice(0, 3000) };
      }
      if (filter) {
        list = list.filter(
          (p) =>
            String(p.ProcessName || '').toLowerCase().includes(filter) ||
            String(p.MainWindowTitle || '').toLowerCase().includes(filter)
        );
      }
      const lines = list
        .slice(0, limit)
        .map((p) => `[PID ${p.Id}] ${p.ProcessName} — ${p.MemMB} МБ${p.MainWindowTitle ? ` (${p.MainWindowTitle})` : ''}`);
      return { ok: true, text: lines.length ? lines.join('\n') : 'Подходящих процессов не найдено.' };
    }
    const r = await execFileAsync('ps', ['-eo', 'pid,pcpu,pmem,comm', '--sort=-pmem']);
    if (!r.ok) return { ok: false, text: `Ошибка ps: ${r.error}` };
    let lines = r.stdout.split(/\r?\n/).filter(Boolean);
    const header = lines.shift() || '';
    if (filter) lines = lines.filter((l) => l.toLowerCase().includes(filter));
    return { ok: true, text: [header, ...lines.slice(0, limit)].join('\n') };
  }

  if (toolName === 'pc_installed_apps') {
    const q = String(args.query || '').trim().toLowerCase();
    if (plat === 'win32') {
      const ps = `
$paths = @(
  'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
  'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
)
$apps = Get-ItemProperty $paths -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName } | Select-Object -ExpandProperty DisplayName -Unique | Sort-Object
$apps | ConvertTo-Json -Compress`;
      const r = await runPowerShell(ps, 15000);
      if (!r.ok) return { ok: false, text: `Не удалось прочитать список программ: ${r.error || r.stderr}` };
      let apps = [];
      try {
        const parsed = JSON.parse(r.stdout || '[]');
        apps = Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        apps = [];
      }
      if (q) apps = apps.filter((a) => String(a).toLowerCase().includes(q));
      return {
        ok: true,
        text: apps.length
          ? `Найдено программ (${apps.length}):\n${apps.slice(0, 60).map((a) => `- ${a}`).join('\n')}`
          : 'Программы по запросу не найдены.',
      };
    }
    if (plat === 'darwin') {
      const entries = await fsp.readdir('/Applications').catch(() => []);
      let apps = entries.filter((e) => e.endsWith('.app')).map((e) => e.replace(/\.app$/, ''));
      if (q) apps = apps.filter((a) => a.toLowerCase().includes(q));
      return { ok: true, text: apps.length ? apps.slice(0, 60).join('\n') : 'Приложения не найдены.' };
    }
    // Linux: scan .desktop files & common binaries
    const desktopDirs = ['/usr/share/applications', path.join(os.homedir(), '.local/share/applications')];
    const found = new Set();
    for (const d of desktopDirs) {
      try {
        const files = await fsp.readdir(d);
        for (const f of files) {
          if (f.endsWith('.desktop')) found.add(f.replace(/\.desktop$/, ''));
        }
      } catch {
        // ignore
      }
    }
    let apps = Array.from(found).sort();
    if (q) apps = apps.filter((a) => a.toLowerCase().includes(q));
    return {
      ok: true,
      text: apps.length ? `Установленные приложения (${apps.length}):\n${apps.slice(0, 60).join('\n')}` : 'Список GUI-приложений пуст (консольный Linux).',
    };
  }

  if (toolName === 'pc_launch_app') {
    const target = String(args.target || '').trim();
    const extraArgs = String(args.args || '').trim();
    if (!target) return { ok: false, text: 'Укажите программу, файл или URL (target).' };
    try {
      if (plat === 'win32') {
        const safeTarget = target.replace(/'/g, "''");
        const safeArgs = extraArgs.replace(/'/g, "''");
        const ps = extraArgs
          ? `Start-Process -FilePath '${safeTarget}' -ArgumentList '${safeArgs}'`
          : `Start-Process -FilePath '${safeTarget}'`;
        const r = await runPowerShell(ps);
        return r.ok
          ? { ok: true, text: `Запущено: ${target}${extraArgs ? ` ${extraArgs}` : ''}` }
          : { ok: false, text: `Не удалось запустить ${target}: ${r.stderr || r.error}` };
      }
      if (plat === 'darwin') {
        const r = await execFileAsync('open', [target]);
        return r.ok ? { ok: true, text: `Открыто: ${target}` } : { ok: false, text: r.stderr || r.error };
      }
      // On Linux open URLs or existing files/folders with xdg-open; otherwise launch binary directly
      if (/^https?:\/\//i.test(target) || (!extraArgs && fs.existsSync(target))) {
        const child = spawn('xdg-open', [target], { detached: true, stdio: 'ignore' });
        child.on('error', () => {});
        child.unref();
        return { ok: true, text: `Открыто через xdg-open: ${target}` };
      }
      const child = spawn(target, extraArgs ? extraArgs.split(/\s+/) : [], {
        detached: true,
        stdio: 'ignore',
      });
      child.on('error', () => {});
      child.unref();
      return { ok: true, text: `Запущено: ${target}` };
    } catch (err) {
      return { ok: false, text: `Ошибка запуска: ${err.message}` };
    }
  }

  if (toolName === 'pc_kill_process') {
    const pid = Number(args.pid);
    const name = String(args.name || '').trim();
    if (!pid && !name) return { ok: false, text: 'Укажите pid или name процесса.' };
    if (plat === 'win32') {
      const safeName = name.replace(/\.exe$/i, '').replace(/'/g, "''");
      const ps = pid
        ? `Stop-Process -Id ${Math.round(pid)} -Force -ErrorAction Stop`
        : `Stop-Process -Name '${safeName}' -Force -ErrorAction Stop`;
      const r = await runPowerShell(ps);
      return r.ok
        ? { ok: true, text: `Процесс завершён: ${pid || name}` }
        : { ok: false, text: `Не удалось завершить процесс: ${r.stderr || r.error}` };
    }
    if (pid) {
      try {
        process.kill(Math.round(pid), 'SIGTERM');
        return { ok: true, text: `Отправлен SIGTERM процессу ${pid}` };
      } catch (err) {
        return { ok: false, text: err.message };
      }
    }
    const r = await execFileAsync('pkill', ['-f', name]);
    return r.ok ? { ok: true, text: `Процесс завершён: ${name}` } : { ok: false, text: r.stderr || r.error || 'Процесс не найден' };
  }

  if (toolName === 'pc_windows') {
    const action = String(args.action || 'list').toLowerCase();
    const title = String(args.title || '').trim();
    if (plat === 'win32') {
      if (action === 'list') {
        const ps = `Get-Process | Where-Object { $_.MainWindowTitle -ne '' } | Select-Object Id,ProcessName,MainWindowTitle | ConvertTo-Json -Compress`;
        const r = await runPowerShell(ps);
        if (!r.ok) return { ok: false, text: r.stderr || r.error };
        let wins = [];
        try {
          const p = JSON.parse(r.stdout || '[]');
          wins = Array.isArray(p) ? p : [p];
        } catch {
          wins = [];
        }
        return {
          ok: true,
          text: wins.length
            ? wins.map((w) => `[PID ${w.Id}] ${w.ProcessName}: ${w.MainWindowTitle}`).join('\n')
            : 'Открытых окон не найдено.',
        };
      }
      if (!title) return { ok: false, text: 'Укажите часть заголовка окна (title).' };
      const swCmd = action === 'minimize' ? 6 : action === 'maximize' ? 3 : 9;
      const safeTitle = title.replace(/'/g, "''");
      const ps = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Focus {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
}
"@
$p = Get-Process | Where-Object { $_.MainWindowTitle -like '*${safeTitle}*' } | Select-Object -First 1
if (-not $p) { throw "Окно не найдено" }
[Win32Focus]::ShowWindow($p.MainWindowHandle, ${swCmd}) | Out-Null
if (${swCmd} -ne 6) { [Win32Focus]::SetForegroundWindow($p.MainWindowHandle) | Out-Null }
Write-Output $p.MainWindowTitle`;
      const r = await runPowerShell(ps);
      return r.ok
        ? { ok: true, text: `Окно (${action}): ${r.stdout.trim() || title}` }
        : { ok: false, text: r.stderr || r.error };
    }
    if (action === 'list') {
      const r = await execFileAsync('wmctrl', ['-l']);
      return r.ok
        ? { ok: true, text: r.stdout || 'Открытых окон нет.' }
        : { ok: true, text: 'Управление окнами доступно на Windows (Win32) или Linux с установленным wmctrl.' };
    }
    if (!title) return { ok: false, text: 'Укажите часть заголовка окна (title).' };
    const wmFlag = action === 'close' ? ['-c', title] : action === 'maximize' ? ['-r', title, '-b', 'add,maximized_vert,maximized_horz'] : ['-a', title];
    const r = await execFileAsync('wmctrl', wmFlag);
    return r.ok
      ? { ok: true, text: `Окно (${action}): ${title}` }
      : { ok: false, text: 'Для управления окнами на Linux установите wmctrl.' };
  }

  if (toolName === 'pc_clipboard') {
    const action = String(args.action || (args.text !== undefined ? 'write' : 'read')).toLowerCase();
    const pipeTextToCmd = (cmd, cmdArgs, txt) =>
      new Promise((resolve) => {
        try {
          const ch = spawn(cmd, cmdArgs);
          ch.on('error', () => resolve(false));
          ch.on('close', (code) => resolve(code === 0));
          ch.stdin.end(txt);
        } catch {
          resolve(false);
        }
      });

    if (action === 'write') {
      const txt = String(args.text || '');
      if (plat === 'win32') {
        const b64 = Buffer.from(txt, 'utf8').toString('base64');
        const r = await runPowerShell(
          `$t = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${b64}')); Set-Clipboard -Value $t`
        );
        return r.ok ? { ok: true, text: `Скопировано в буфер обмена (${txt.length} симв.)` } : { ok: false, text: r.stderr || r.error };
      }
      if (plat === 'darwin') {
        const ok = await pipeTextToCmd('pbcopy', [], txt);
        return ok ? { ok: true, text: `Скопировано в буфер обмена (${txt.length} симв.)` } : { ok: false, text: 'pbcopy недоступен' };
      }
      // Linux: support Wayland (wl-copy) and X11 (xclip / xsel)
      for (const [cmd, cArgs] of [
        ['wl-copy', []],
        ['xclip', ['-selection', 'clipboard']],
        ['xsel', ['--clipboard', '--input']],
      ]) {
        if (await pipeTextToCmd(cmd, cArgs, txt)) {
          return { ok: true, text: `Скопировано в буфер обмена (${txt.length} симв.)` };
        }
      }
      return { ok: false, text: 'Буфер обмена на Linux требует wl-copy (Wayland) или xclip/xsel (X11).' };
    }
    // Read clipboard
    if (plat === 'win32') {
      const r = await runPowerShell('Get-Clipboard -Raw');
      return r.ok ? { ok: true, text: r.stdout || '(буфер обмена пуст)' } : { ok: false, text: r.stderr || r.error };
    }
    if (plat === 'darwin') {
      const r = await execFileAsync('pbpaste');
      return r.ok ? { ok: true, text: r.stdout || '(буфер обмена пуст)' } : { ok: false, text: r.error };
    }
    for (const [cmd, cArgs] of [
      ['wl-paste', ['--no-newline']],
      ['xclip', ['-o', '-selection', 'clipboard']],
      ['xsel', ['--clipboard', '--output']],
    ]) {
      const r = await execFileAsync(cmd, cArgs);
      if (r.ok) return { ok: true, text: r.stdout || '(буфер обмена пуст)' };
    }
    return { ok: false, text: 'Буфер обмена на Linux требует wl-paste (Wayland) или xclip/xsel (X11).' };
  }

  if (toolName === 'pc_screenshot_screen') {
    const outDir = path.join(os.homedir(), '.ollamacode', 'screenshots');
    await fsp.mkdir(outDir, { recursive: true });
    const outPath = args.outputPath ? path.resolve(ctx.workspaceDir || process.cwd(), args.outputPath) : path.join(outDir, `screen_${Date.now()}.png`);
    if (plat === 'win32') {
      const safeOut = outPath.replace(/'/g, "''");
      const ps = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
$bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size)
$bmp.Save('${safeOut}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Output '${safeOut}'`;
      const r = await runPowerShell(ps);
      return r.ok
        ? { ok: true, text: `Скриншот экрана сохранён: ${outPath}` }
        : { ok: false, text: `Ошибка скриншота: ${r.stderr || r.error}` };
    }
    if (plat === 'darwin') {
      const r = await execFileAsync('screencapture', ['-x', outPath]);
      return r.ok ? { ok: true, text: `Скриншот сохранён: ${outPath}` } : { ok: false, text: r.error };
    }
    // Linux: Wayland (grim) + GNOME + KDE Spectacle + X11 (scrot / import)
    for (const [cmd, cArgs] of [
      ['grim', [outPath]],
      ['gnome-screenshot', ['-f', outPath]],
      ['spectacle', ['-b', '-n', '-o', outPath]],
      ['scrot', [outPath]],
      ['import', ['-window', 'root', outPath]],
    ]) {
      const r = await execFileAsync(cmd, cArgs);
      if (r.ok && fs.existsSync(outPath)) {
        return { ok: true, text: `Скриншот сохранён (${cmd}): ${outPath}` };
      }
    }
    return { ok: false, text: 'Скриншот экрана на Linux требует grim (Wayland), gnome-screenshot, spectacle или scrot.' };
  }

  if (toolName === 'pc_volume') {
    const act = String(args.action || 'mute').toLowerCase();
    const lvl = Math.min(100, Math.max(0, Number(args.level) || 50));
    if (plat === 'win32') {
      const key = act === 'up' ? 175 : act === 'down' ? 174 : 173; // VK_VOLUME_UP / DOWN / MUTE
      const reps = act === 'up' || act === 'down' ? 5 : 1;
      const ps = `$w = New-Object -ComObject WScript.Shell; 1..${reps} | ForEach-Object { $w.SendKeys([char]${key}) }`;
      const r = await runPowerShell(ps);
      return r.ok ? { ok: true, text: `Громкость изменена (${act})` } : { ok: false, text: r.stderr || r.error };
    }
    if (plat === 'darwin') {
      const script = act === 'mute' ? 'set volume with output muted' : `set volume output volume ${lvl}`;
      const r = await execFileAsync('osascript', ['-e', script]);
      return r.ok ? { ok: true, text: `Громкость обновлена (${act})` } : { ok: false, text: r.error };
    }
    // Linux: PipeWire (wpctl), PulseAudio (pactl), ALSA (amixer)
    const linuxVolCmds =
      act === 'mute'
        ? [
            ['wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', 'toggle']],
            ['pactl', ['set-sink-mute', '@DEFAULT_SINK@', 'toggle']],
            ['amixer', ['-q', 'sset', 'Master', 'toggle']],
          ]
        : act === 'up'
          ? [
              ['wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', '10%+']],
              ['pactl', ['set-sink-volume', '@DEFAULT_SINK@', '+10%']],
              ['amixer', ['-q', 'sset', 'Master', '10%+']],
            ]
          : act === 'down'
            ? [
                ['wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', '10%-']],
                ['pactl', ['set-sink-volume', '@DEFAULT_SINK@', '-10%']],
                ['amixer', ['-q', 'sset', 'Master', '10%-']],
              ]
            : [
                ['wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', `${(lvl / 100).toFixed(2)}`]],
                ['pactl', ['set-sink-volume', '@DEFAULT_SINK@', `${lvl}%`]],
                ['amixer', ['-q', 'sset', 'Master', `${lvl}%`]],
              ];
    for (const [cmd, cArgs] of linuxVolCmds) {
      const r = await execFileAsync(cmd, cArgs);
      if (r.ok) return { ok: true, text: `Громкость изменена на Linux (${cmd}: ${act})` };
    }
    return { ok: false, text: 'Управление громкостью на Linux требует wpctl, pactl или amixer.' };
  }

  if (toolName === 'pc_notify') {
    const title = String(args.title || 'OllamaCode').slice(0, 80);
    const msg = String(args.message || '').slice(0, 240);
    if (plat === 'win32') {
      const sT = title.replace(/'/g, "''");
      const sM = msg.replace(/'/g, "''");
      const ps = `
Add-Type -AssemblyName System.Windows.Forms
$n = New-Object System.Windows.Forms.NotifyIcon
$n.Icon = [System.Drawing.SystemIcons]::Information
$n.Visible = $true
$n.ShowBalloonTip(4000, '${sT}', '${sM}', [System.Windows.Forms.ToolTipIcon]::Info)
Start-Sleep -Milliseconds 300
$n.Dispose()`;
      const r = await runPowerShell(ps);
      return r.ok ? { ok: true, text: `Уведомление показано: ${title} — ${msg}` } : { ok: false, text: r.stderr || r.error };
    }
    if (plat === 'darwin') {
      await execFileAsync('osascript', ['-e', `display notification "${msg.replace(/"/g, '\\"')}" with title "${title.replace(/"/g, '\\"')}"`]);
      return { ok: true, text: `Уведомление показано: ${title}` };
    }
    await execFileAsync('notify-send', [title, msg]);
    return { ok: true, text: `Уведомление отправлено: ${title} — ${msg}` };
  }

  return { ok: false, text: `Неизвестный встроенный PC инструмент: ${toolName}` };
}

async function executeBuiltinFsTool(toolName, args = {}, ctx = {}) {
  if (toolName === 'fs_drives') {
    if (process.platform === 'win32') {
      const ps = `Get-PSDrive -PSProvider FileSystem | Select-Object Name,Root,@{N='UsedGB';E={[math]::Round($_.Used/1GB,2)}},@{N='FreeGB';E={[math]::Round($_.Free/1GB,2)}} | ConvertTo-Json -Compress`;
      const r = await runPowerShell(ps);
      if (r.ok && r.stdout.trim()) {
        try {
          const parsed = JSON.parse(r.stdout);
          const arr = Array.isArray(parsed) ? parsed : [parsed];
          return {
            ok: true,
            text: arr.map((d) => `Диск ${d.Root} — свободно ${d.FreeGB} ГБ, занято ${d.UsedGB} ГБ`).join('\n'),
          };
        } catch {
          return { ok: true, text: r.stdout };
        }
      }
    }
    const r = await execFileAsync('df', ['-h']);
    return r.ok ? { ok: true, text: r.stdout.trim() } : { ok: false, text: r.error };
  }

  if (toolName === 'fs_find_files') {
    const rawDir = String(args.dir || ctx.workspaceDir || os.homedir()).replace(/^~(?=$|[\\/])/, os.homedir());
    const pattern = String(args.pattern || '').trim().toLowerCase();
    const maxResults = Math.min(100, Math.max(5, Number(args.maxResults) || 40));
    if (!pattern) return { ok: false, text: 'Укажите pattern для поиска.' };
    const hits = [];
    const skip = new Set(['node_modules', '.git', '$Recycle.Bin', 'System Volume Information', 'Windows']);
    const walk = async (dir, depth = 0) => {
      if (hits.length >= maxResults || depth > 5) return;
      let entries;
      try {
        entries = await fsp.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (hits.length >= maxResults) break;
        if (skip.has(e.name)) continue;
        const full = path.join(dir, e.name);
        if (e.name.toLowerCase().includes(pattern)) {
          hits.push(`${e.isDirectory() ? '[DIR]' : '[FILE]'} ${full}`);
        }
        if (e.isDirectory()) {
          await walk(full, depth + 1);
        }
      }
    };
    await walk(path.resolve(rawDir), 0);
    return { ok: true, text: hits.length ? hits.join('\n') : `Ничего не найдено по шаблону «${pattern}» в ${rawDir}` };
  }

  if (toolName === 'fs_stat_info') {
    const raw = String(args.path || '').replace(/^~(?=$|[\\/])/, os.homedir());
    if (!raw) return { ok: false, text: 'Укажите путь (path).' };
    const abs = path.resolve(ctx.workspaceDir || process.cwd(), raw);
    try {
      const st = await fsp.stat(abs);
      const lines = [
        `Путь: ${abs}`,
        `Тип: ${st.isDirectory() ? 'Папка' : 'Файл'}`,
        `Размер: ${formatBytes(st.size)} (${st.size} байт)`,
        `Изменён: ${st.mtime.toISOString()}`,
      ];
      if (st.isFile() && st.size <= 20 * 1024 * 1024) {
        const hash = crypto.createHash('sha256').update(await fsp.readFile(abs)).digest('hex');
        lines.push(`SHA-256: ${hash}`);
      }
      return { ok: true, text: lines.join('\n') };
    } catch (err) {
      return { ok: false, text: `Ошибка чтения: ${err.message}` };
    }
  }

  return { ok: false, text: `Неизвестный инструмент: ${toolName}` };
}

async function executeBuiltinObsidianTool(toolName, args = {}, serverConfig = {}) {
  const vaultRaw =
    serverConfig.env?.OBSIDIAN_VAULT_PATH ||
    serverConfig.env?.OBSIDIAN_VAULT ||
    serverConfig.vaultDir ||
    '';
  const vaultDir = path.resolve(String(vaultRaw).replace(/^~(?=$|[\\/])/, os.homedir()));
  if (!vaultRaw || !fs.existsSync(vaultDir)) {
    return { ok: false, text: `Папка Obsidian Vault не найдена: ${vaultRaw || '(не указана)'}` };
  }

  const resolveNote = (noteName) => {
    const clean = String(noteName || '').trim().replace(/^[/\\]+/, '');
    const withExt = clean.endsWith('.md') ? clean : `${clean}.md`;
    const full = path.resolve(vaultDir, withExt);
    if (!full.startsWith(vaultDir)) throw new Error('Недопустимый путь за пределами Obsidian Vault');
    return full;
  };

  const collectMd = async (dir, rel = '', acc = []) => {
    if (acc.length >= 200) return acc;
    const entries = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) await collectMd(full, r, acc);
      else if (e.name.toLowerCase().endsWith('.md')) acc.push({ rel: r, full });
    }
    return acc;
  };

  if (toolName === 'obsidian_list_notes') {
    const q = String(args.query || '').trim().toLowerCase();
    let notes = await collectMd(vaultDir);
    if (q) notes = notes.filter((n) => n.rel.toLowerCase().includes(q));
    return {
      ok: true,
      text: notes.length ? notes.slice(0, 60).map((n) => `- ${n.rel}`).join('\n') : 'Заметки не найдены.',
    };
  }
  if (toolName === 'obsidian_read_note') {
    const p = resolveNote(args.note);
    const txt = await fsp.readFile(p, 'utf8');
    return { ok: true, text: txt.slice(0, 8000) };
  }
  if (toolName === 'obsidian_write_note') {
    const p = resolveNote(args.note);
    await fsp.mkdir(path.dirname(p), { recursive: true });
    if (args.append && fs.existsSync(p)) {
      await fsp.appendFile(p, `\n${args.content || ''}`, 'utf8');
    } else {
      await fsp.writeFile(p, String(args.content || ''), 'utf8');
    }
    return { ok: true, text: `Заметка сохранена: ${path.relative(vaultDir, p)}` };
  }
  if (toolName === 'obsidian_search') {
    const q = String(args.query || '').trim().toLowerCase();
    const notes = await collectMd(vaultDir);
    const hits = [];
    for (const n of notes) {
      if (hits.length >= 20) break;
      const txt = await fsp.readFile(n.full, 'utf8').catch(() => '');
      const idx = txt.toLowerCase().indexOf(q);
      if (idx >= 0) {
        const snippet = txt.slice(Math.max(0, idx - 40), idx + 120).replace(/\s+/g, ' ');
        hits.push(`• ${n.rel}: …${snippet}…`);
      }
    }
    return { ok: true, text: hits.length ? hits.join('\n') : `Ничего не найдено по «${args.query}».` };
  }
  return { ok: false, text: `Неизвестный инструмент Obsidian: ${toolName}` };
}

// ============================================================================
// 2. ONE-CLICK MCP PRESET CATALOG (PC + Popular Apps)
// ============================================================================

export const MCP_PRESETS = [
  {
    id: 'pc-full',
    name: 'Весь ПК — Полный контроль',
    emoji: '🖥️',
    category: 'pc',
    badge: 'Встроенный · 0 мс',
    description: 'Процессы, окна, запуск/закрытие программ, буфер обмена, скриншот экрана, громкость, уведомления и установленные приложения.',
    transport: 'builtin',
    builtinKind: 'pc-full',
    autoConnect: false,
  },
  {
    id: 'pc-fs-all',
    name: 'Диски и быстрый поиск по всему ПК',
    emoji: '💾',
    category: 'pc',
    badge: 'Встроенный · 0 мс',
    description: 'Список всех дисков и свободного места, быстрый поиск файлов по компьютеру и SHA-256 метаданные.',
    transport: 'builtin',
    builtinKind: 'pc-fs',
    autoConnect: false,
  },
  {
    id: 'obsidian',
    name: 'Obsidian (Заметки / Vault)',
    emoji: '💎',
    category: 'apps',
    badge: 'Встроенный · 0 мс',
    description: 'Чтение, запись и полнотекстовый поиск по вашей базе знаний Obsidian без установки Node/Python.',
    transport: 'builtin',
    builtinKind: 'obsidian',
    needsInput: { key: 'OBSIDIAN_VAULT', label: 'Путь к папке Obsidian Vault', placeholder: 'C:\\Users\\Name\\Documents\\Obsidian' },
  },
  {
    id: 'filesystem-npx',
    name: 'Filesystem MCP (Official)',
    emoji: '📁',
    category: 'pc',
    badge: 'stdio · npx',
    description: 'Официальный MCP-сервер @modelcontextprotocol/server-filesystem для выбранной папки.',
    transport: 'stdio',
    command: process.platform === 'win32' ? 'npx.cmd' : 'npx',
    args: ['-y', '@modelcontextprotocol/server-filesystem', os.homedir()],
  },
  {
    id: 'playwright-mcp',
    name: 'Playwright Browser MCP',
    emoji: '🎭',
    category: 'apps',
    badge: 'stdio · npx',
    description: 'Официальный MCP-сервер Microsoft Playwright для автоматизации браузера.',
    transport: 'stdio',
    command: process.platform === 'win32' ? 'npx.cmd' : 'npx',
    args: ['-y', '@playwright/mcp@latest'],
  },
  {
    id: 'github-mcp',
    name: 'GitHub MCP (Official)',
    emoji: '🐙',
    category: 'dev',
    badge: 'stdio · npx',
    description: 'Официальный MCP-сервер GitHub (репозитории, PR, Issues, код).',
    transport: 'stdio',
    command: process.platform === 'win32' ? 'npx.cmd' : 'npx',
    args: ['-y', '@modelcontextprotocol/server-github'],
    needsInput: { key: 'GITHUB_PERSONAL_ACCESS_TOKEN', label: 'GitHub Token (PAT)', placeholder: 'ghp_...' },
  },
  {
    id: 'memory-graph-mcp',
    name: 'Knowledge Graph Memory MCP',
    emoji: '🕸️',
    category: 'apps',
    badge: 'stdio · npx',
    description: 'Граф знаний (сущности и связи) от Anthropic MCP.',
    transport: 'stdio',
    command: process.platform === 'win32' ? 'npx.cmd' : 'npx',
    args: ['-y', '@modelcontextprotocol/server-memory'],
  },
  {
    id: 'sqlite-mcp',
    name: 'SQLite Database MCP',
    emoji: '🗄️',
    category: 'dev',
    badge: 'stdio · uvx',
    description: 'SQL-запросы и анализ локальных баз данных SQLite.',
    transport: 'stdio',
    command: 'uvx',
    args: ['mcp-server-sqlite', '--db-path', path.join(os.homedir(), 'database.db')],
  },
  {
    id: 'blender-mcp',
    name: 'Blender 3D MCP',
    emoji: '🧊',
    category: 'apps',
    badge: 'stdio · uvx',
    description: 'Управление 3D-сценами, объектами и материалами прямо внутри Blender.',
    transport: 'stdio',
    command: 'uvx',
    args: ['blender-mcp'],
  },
  {
    id: 'docker-mcp',
    name: 'Docker Containers MCP',
    emoji: '🐳',
    category: 'dev',
    badge: 'stdio · npx',
    description: 'Управление контейнерами, образами и логами Docker.',
    transport: 'stdio',
    command: process.platform === 'win32' ? 'npx.cmd' : 'npx',
    args: ['-y', 'mcp-server-docker'],
  },
];

// ============================================================================
// 3. STANDARD MCP CLIENT TRANSPORTS (stdio JSON-RPC 2.0 + Streamable HTTP/SSE)
// ============================================================================

class StdioMcpConnection {
  constructor(config) {
    this.config = config;
    this.proc = null;
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = Buffer.alloc(0);
    this.stderrLog = [];
    this.connected = false;
  }

  async connect(timeoutMs = 15000) {
    const env = { ...process.env, ...(this.config.env || {}) };
    this.proc = spawn(this.config.command, Array.isArray(this.config.args) ? this.config.args : [], {
      cwd: this.config.cwd || undefined,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });

    this.proc.stdout.on('data', (chunk) => this._onData(chunk));
    this.proc.stderr.on('data', (chunk) => {
      const line = chunk.toString('utf8').trim();
      if (line) {
        this.stderrLog.push(line.slice(0, 300));
        if (this.stderrLog.length > 20) this.stderrLog.shift();
      }
    });

    const failAll = (reason) => {
      this.connected = false;
      for (const [, p] of this.pending) {
        clearTimeout(p.timer);
        p.reject(new Error(reason));
      }
      this.pending.clear();
    };

    this.proc.on('error', (err) => failAll(`Ошибка запуска MCP (${this.config.command}): ${err.message}`));
    this.proc.on('close', (code) => failAll(`MCP-сервер остановился (код ${code})`));

    // MCP handshake: initialize -> notifications/initialized
    await this.request(
      'initialize',
      {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { roots: { listChanged: false } },
        clientInfo: { name: 'OllamaCode', version: '1.3.0' },
      },
      timeoutMs
    );
    this.notify('notifications/initialized', {});
    this.connected = true;
  }

  _onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length > 0) {
      // Support both LSP Content-Length framing and standard MCP NDJSON framing
      const headStr = this.buffer.slice(0, Math.min(64, this.buffer.length)).toString('utf8');
      if (/^Content-Length:\s*\d+/i.test(headStr)) {
        const sepIdx = this.buffer.indexOf('\r\n\r\n');
        if (sepIdx === -1) return;
        const headerText = this.buffer.slice(0, sepIdx).toString('utf8');
        const m = headerText.match(/Content-Length:\s*(\d+)/i);
        const len = m ? Number(m[1]) : 0;
        const totalNeed = sepIdx + 4 + len;
        if (this.buffer.length < totalNeed) return;
        const body = this.buffer.slice(sepIdx + 4, totalNeed).toString('utf8');
        this.buffer = this.buffer.slice(totalNeed);
        this._handleJsonLine(body);
        continue;
      }

      const nlIdx = this.buffer.indexOf('\n');
      if (nlIdx === -1) return;
      const line = this.buffer.slice(0, nlIdx).toString('utf8').trim();
      this.buffer = this.buffer.slice(nlIdx + 1);
      if (line) this._handleJsonLine(line);
    }
  }

  _handleJsonLine(line) {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (msg && msg.id !== undefined && this.pending.has(msg.id)) {
      const p = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) {
        p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      } else {
        p.resolve(msg.result);
      }
    }
  }

  notify(method, params = {}) {
    if (!this.proc || !this.proc.stdin.writable) return;
    const payload = JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n';
    this.proc.stdin.write(payload, 'utf8');
  }

  request(method, params = {}, timeoutMs = 20000) {
    return new Promise((resolve, reject) => {
      if (!this.proc || !this.proc.stdin.writable) {
        return reject(new Error('MCP stdio канал закрыт.'));
      }
      const id = this.nextId++;
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`Таймаут MCP-запроса ${method} (${timeoutMs}мс)`));
        }
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';
      this.proc.stdin.write(payload, 'utf8');
    });
  }

  async listTools() {
    const res = await this.request('tools/list', {});
    return Array.isArray(res?.tools) ? res.tools : [];
  }

  async callTool(name, args = {}) {
    const res = await this.request('tools/call', { name, arguments: args || {} }, 30000);
    return normalizeMcpToolResult(res);
  }

  close() {
    this.connected = false;
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error('MCP отключён'));
    }
    this.pending.clear();
    if (this.proc) {
      try {
        this.proc.kill('SIGTERM');
      } catch {
        // ignore
      }
      this.proc = null;
    }
  }
}

class HttpMcpConnection {
  constructor(config) {
    this.config = config;
    this.url = String(config.url || '').trim();
    this.headers = config.headers && typeof config.headers === 'object' ? config.headers : {};
    this.sessionId = null;
    this.nextId = 1;
    this.connected = false;
  }

  async _rpc(method, params = {}, isNotification = false) {
    const bodyObj = isNotification
      ? { jsonrpc: '2.0', method, params }
      : { jsonrpc: '2.0', id: this.nextId++, method, params };
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...this.headers,
    };
    if (this.sessionId) headers['Mcp-Session-Id'] = this.sessionId;

    const resp = await fetch(this.url, {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyObj),
      signal: AbortSignal.timeout(20000),
    });
    const sid = resp.headers.get('mcp-session-id');
    if (sid) this.sessionId = sid;

    if (isNotification) return null;
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`HTTP ${resp.status}: ${errText.slice(0, 200)}`);
    }

    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    const raw = await resp.text();
    let parsed = null;
    if (ct.includes('text/event-stream')) {
      // Parse SSE data lines for Streamable HTTP servers
      for (const line of raw.split(/\r?\n/)) {
        if (line.startsWith('data:')) {
          try {
            const obj = JSON.parse(line.slice(5).trim());
            if (obj && (obj.result !== undefined || obj.error !== undefined)) parsed = obj;
          } catch {
            // ignore
          }
        }
      }
    } else if (raw.trim()) {
      parsed = JSON.parse(raw);
    }
    if (!parsed) throw new Error('Пустой ответ от HTTP MCP сервера.');
    if (parsed.error) throw new Error(parsed.error.message || JSON.stringify(parsed.error));
    return parsed.result;
  }

  async connect() {
    if (!/^https?:\/\//i.test(this.url)) {
      throw new Error('URL HTTP MCP должен начинаться с http:// или https://');
    }
    await this._rpc('initialize', {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'OllamaCode', version: '1.3.0' },
    });
    await this._rpc('notifications/initialized', {}, true).catch(() => {});
    this.connected = true;
  }

  async listTools() {
    const res = await this._rpc('tools/list', {});
    return Array.isArray(res?.tools) ? res.tools : [];
  }

  async callTool(name, args = {}) {
    const res = await this._rpc('tools/call', { name, arguments: args || {} });
    return normalizeMcpToolResult(res);
  }

  close() {
    this.connected = false;
  }
}

function normalizeMcpToolResult(res) {
  if (!res) return { ok: true, text: '(пустой ответ MCP)' };
  const isError = Boolean(res.isError);
  if (Array.isArray(res.content)) {
    const parts = res.content.map((c) => {
      if (c.type === 'text') return c.text || '';
      if (c.type === 'image') return `[Изображение ${c.mimeType || 'image/png'}, ${Math.round((c.data || '').length * 0.75)} Б]`;
      if (c.type === 'resource') return c.resource?.text || c.resource?.uri || JSON.stringify(c);
      return JSON.stringify(c);
    });
    return { ok: !isError, text: parts.join('\n').trim() || '(успешно)' };
  }
  return {
    ok: !isError,
    text: typeof res === 'string' ? res : JSON.stringify(res, null, 2),
  };
}

// ============================================================================
// 4. AUTO-DISCOVER MCP SERVERS FROM OTHER INSTALLED APPS ON THIS PC
// ============================================================================

export function discoverExternalMcpConfigs() {
  const home = os.homedir();
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const candidates = [
    { source: 'Claude Desktop', file: path.join(appData, 'Claude', 'claude_desktop_config.json') },
    { source: 'Claude Desktop (macOS)', file: path.join(home, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json') },
    { source: 'Cursor', file: path.join(home, '.cursor', 'mcp.json') },
    { source: 'Windsurf', file: path.join(home, '.codeium', 'windsurf', 'mcp_config.json') },
    { source: 'VS Code', file: path.join(appData, 'Code', 'User', 'mcp.json') },
    { source: 'VS Code (Linux)', file: path.join(home, '.config', 'Code', 'User', 'mcp.json') },
  ];

  const discovered = [];
  for (const cand of candidates) {
    const json = safeReadJson(cand.file, null);
    const map = json?.mcpServers || json?.servers;
    if (!map || typeof map !== 'object') continue;
    for (const [key, cfg] of Object.entries(map)) {
      if (!cfg || typeof cfg !== 'object') continue;
      if (cfg.url) {
        discovered.push({
          id: `ext_${key.toLowerCase().replace(/[^a-z0-9_-]+/g, '_')}`,
          name: key,
          source: cand.source,
          transport: 'http',
          url: cfg.url,
          headers: cfg.headers || {},
        });
      } else if (cfg.command) {
        discovered.push({
          id: `ext_${key.toLowerCase().replace(/[^a-z0-9_-]+/g, '_')}`,
          name: key,
          source: cand.source,
          transport: 'stdio',
          command: cfg.command,
          args: Array.isArray(cfg.args) ? cfg.args : [],
          env: cfg.env && typeof cfg.env === 'object' ? cfg.env : {},
        });
      }
    }
  }
  return discovered;
}

// ============================================================================
// 5. MCP HUB MANAGER (Config Persistence, Connect/Disconnect, Tool Bridge)
// ============================================================================

export class McpManager {
  constructor({ configPath = null, workspaceDir = process.cwd() } = {}) {
    this.configPath = configPath || path.join(os.homedir(), '.ollamacode', 'mcp.json');
    this.workspaceDir = workspaceDir;
    this.servers = new Map(); // id -> config
    this.runtime = new Map(); // id -> { status, conn, tools, error, connectedAt }
    this._loadConfig();
  }

  _loadConfig() {
    const data = safeReadJson(this.configPath, { servers: [] });
    const list = Array.isArray(data?.servers) ? data.servers : [];
    for (const s of list) {
      if (s && s.id) this.servers.set(s.id, s);
    }
  }

  _saveConfig() {
    safeWriteJsonSync(this.configPath, {
      version: 1,
      servers: Array.from(this.servers.values()),
    });
  }

  setWorkspaceDir(dir) {
    if (dir) this.workspaceDir = dir;
  }

  /**
   * Add or update an MCP server configuration (from preset, form, or raw mcpServers JSON).
   */
  upsertServer(cfg = {}) {
    const name = String(cfg.name || cfg.id || '').trim().slice(0, 60);
    if (!name) throw new Error('Укажите название MCP-сервера.');

    const transport = ['builtin', 'stdio', 'http'].includes(cfg.transport)
      ? cfg.transport
      : cfg.url
        ? 'http'
        : 'stdio';

    if (transport === 'stdio' && !String(cfg.command || '').trim()) {
      throw new Error('Для stdio MCP укажите команду запуска (command).');
    }
    if (transport === 'http' && !/^https?:\/\//i.test(String(cfg.url || '').trim())) {
      throw new Error('Для HTTP/SSE MCP укажите корректный URL (http:// или https://).');
    }

    const cleanId =
      String(cfg.id || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_') || `mcp_${crypto.randomBytes(4).toString('hex')}`;

    const record = {
      id: cleanId,
      name,
      emoji: String(cfg.emoji || (transport === 'builtin' ? '⚡' : transport === 'http' ? '🌐' : '🔌')).slice(0, 6),
      description: String(cfg.description || '').slice(0, 220),
      transport,
      builtinKind: transport === 'builtin' ? cfg.builtinKind || 'pc-full' : undefined,
      command: transport === 'stdio' ? String(cfg.command).trim() : undefined,
      args: transport === 'stdio' ? (Array.isArray(cfg.args) ? cfg.args.map(String) : []) : undefined,
      cwd: transport === 'stdio' && cfg.cwd ? String(cfg.cwd).trim() : undefined,
      url: transport === 'http' ? String(cfg.url).trim() : undefined,
      headers: transport === 'http' && cfg.headers ? cfg.headers : undefined,
      env: cfg.env && typeof cfg.env === 'object' ? cfg.env : undefined,
      autoConnect: Boolean(cfg.autoConnect),
    };
    this.servers.set(cleanId, record);
    this._saveConfig();
    return record;
  }

  /**
   * Import standard Claude Desktop / Cursor `{ "mcpServers": { ... } }` JSON snippet.
   */
  importFromJson(rawJson) {
    const obj = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    const map = obj?.mcpServers || obj?.servers || obj;
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
      throw new Error('Ожидается JSON формата {"mcpServers": {"name": {"command": "...", "args": [...]}}}.');
    }
    const added = [];
    for (const [key, cfg] of Object.entries(map)) {
      if (!cfg || typeof cfg !== 'object') continue;
      if (!cfg.command && !cfg.url) continue;
      const rec = this.upsertServer({
        id: key.toLowerCase().replace(/[^a-z0-9_-]+/g, '_'),
        name: key,
        transport: cfg.url ? 'http' : 'stdio',
        command: cfg.command,
        args: Array.isArray(cfg.args) ? cfg.args : [],
        url: cfg.url,
        headers: cfg.headers,
        env: cfg.env,
        autoConnect: true,
      });
      added.push(rec);
    }
    if (added.length === 0) throw new Error('В JSON не найдено ни одного MCP-сервера с command или url.');
    return added;
  }

  /**
   * 1-click connect a preset from MCP_PRESETS (such as 'pc-full', 'pc-fs-all', 'obsidian', etc.).
   */
  async connectPreset(presetId, extraEnv = {}) {
    const preset = MCP_PRESETS.find((p) => p.id === presetId);
    if (!preset) throw new Error(`Пресет MCP не найден: ${presetId}`);
    const existing = this.servers.get(preset.id);
    const mergedEnv = { ...(existing?.env || {}), ...(extraEnv || {}) };
    this.upsertServer({
      ...preset,
      env: Object.keys(mergedEnv).length ? mergedEnv : undefined,
      autoConnect: true,
    });
    return await this.connect(preset.id);
  }

  async connect(serverId) {
    const cfg = this.servers.get(serverId);
    if (!cfg) throw new Error(`MCP-сервер не найден: ${serverId}`);

    // Disconnect previous handle cleanly
    this.disconnect(serverId, false);

    if (cfg.transport === 'builtin') {
      const tools =
        cfg.builtinKind === 'pc-fs'
          ? BUILTIN_FS_TOOLS
          : cfg.builtinKind === 'obsidian'
            ? BUILTIN_OBSIDIAN_TOOLS
            : BUILTIN_PC_TOOLS;
      const rt = {
        status: 'connected',
        conn: null,
        tools,
        error: null,
        connectedAt: new Date().toISOString(),
      };
      this.runtime.set(serverId, rt);
      cfg.autoConnect = true;
      this._saveConfig();
      return this.getServerView(serverId);
    }

    const conn = cfg.transport === 'http' ? new HttpMcpConnection(cfg) : new StdioMcpConnection(cfg);
    try {
      await conn.connect();
      const tools = await conn.listTools();
      this.runtime.set(serverId, {
        status: 'connected',
        conn,
        tools,
        error: null,
        connectedAt: new Date().toISOString(),
      });
      cfg.autoConnect = true;
      this._saveConfig();
      return this.getServerView(serverId);
    } catch (err) {
      conn.close();
      this.runtime.set(serverId, {
        status: 'error',
        conn: null,
        tools: [],
        error: err.message,
        connectedAt: null,
      });
      throw err;
    }
  }

  disconnect(serverId, disableAuto = true) {
    const rt = this.runtime.get(serverId);
    if (rt?.conn) {
      rt.conn.close();
    }
    this.runtime.set(serverId, {
      status: 'disconnected',
      conn: null,
      tools: [],
      error: null,
      connectedAt: null,
    });
    if (disableAuto && this.servers.has(serverId)) {
      this.servers.get(serverId).autoConnect = false;
      this._saveConfig();
    }
  }

  removeServer(serverId) {
    this.disconnect(serverId, false);
    const existed = this.servers.delete(serverId);
    this.runtime.delete(serverId);
    if (existed) this._saveConfig();
    return existed;
  }

  async autoConnectSaved() {
    for (const cfg of this.servers.values()) {
      if (cfg.autoConnect) {
        await this.connect(cfg.id).catch(() => {});
      }
    }
  }

  async callTool(serverId, toolName, args = {}) {
    let targetId = serverId;
    // Allow omitting serverId if toolName uniquely identifies a connected tool
    if (!targetId && toolName) {
      for (const [sid, rt] of this.runtime.entries()) {
        if (rt.status === 'connected' && rt.tools.some((t) => t.name === toolName)) {
          targetId = sid;
          break;
        }
      }
    }
    const cfg = this.servers.get(targetId);
    const rt = this.runtime.get(targetId);
    if (!cfg || !rt || rt.status !== 'connected') {
      return { ok: false, text: `MCP-сервер «${targetId || 'не указан'}» не подключён.` };
    }

    if (cfg.transport === 'builtin') {
      if (cfg.builtinKind === 'pc-fs') {
        return await executeBuiltinFsTool(toolName, args, { workspaceDir: this.workspaceDir });
      }
      if (cfg.builtinKind === 'obsidian') {
        return await executeBuiltinObsidianTool(toolName, args, cfg);
      }
      return await executeBuiltinPcTool(toolName, args, { workspaceDir: this.workspaceDir });
    }

    if (!rt.conn) return { ok: false, text: 'Соединение MCP отсутствует.' };
    try {
      return await rt.conn.callTool(toolName, args);
    } catch (err) {
      return { ok: false, text: `Ошибка MCP ${targetId}/${toolName}: ${err.message}` };
    }
  }

  isToolReadOnly(serverId, toolName) {
    const rt = this.runtime.get(serverId);
    const tool = rt?.tools?.find((t) => t.name === toolName);
    if (tool && typeof tool.readOnly === 'boolean') return tool.readOnly;
    if (tool?.annotations?.readOnlyHint === true) return true;
    return /^(get_|list_|read_|search_|find_|stat_|info|status|pc_system_info|pc_processes|pc_installed_apps|pc_screenshot|fs_drives|fs_find|fs_stat|obsidian_list|obsidian_read|obsidian_search)/i.test(
      String(toolName || '')
    );
  }

  getServerView(id) {
    const cfg = this.servers.get(id);
    if (!cfg) return null;
    const rt = this.runtime.get(id) || { status: 'disconnected', tools: [], error: null, connectedAt: null };
    return {
      ...cfg,
      status: rt.status,
      connected: rt.status === 'connected',
      error: rt.error,
      connectedAt: rt.connectedAt,
      toolCount: rt.tools.length,
      tools: rt.tools.map((t) => ({
        name: t.name,
        description: t.description || '',
        readOnly: this.isToolReadOnly(id, t.name),
        inputSchema: t.inputSchema || { type: 'object', properties: {} },
      })),
    };
  }

  getStatus() {
    const servers = Array.from(this.servers.keys()).map((id) => this.getServerView(id));
    const connectedServers = servers.filter((s) => s.status === 'connected');
    const totalTools = connectedServers.reduce((acc, s) => acc + s.toolCount, 0);
    return {
      connectedCount: connectedServers.length,
      totalCount: servers.length,
      totalTools,
      pcFullConnected: connectedServers.some((s) => s.id === 'pc-full'),
      servers,
      presets: MCP_PRESETS.map((p) => ({
        ...p,
        connected: this.runtime.get(p.id)?.status === 'connected',
        configured: this.servers.has(p.id),
      })),
    };
  }

  /**
   * Build a super-compact system prompt block ONLY when at least 1 MCP server is connected,
   * so disconnected MCP adds 0 tokens to 3B-10B context!
   */
  buildPromptBlock(maxChars = 1100) {
    const connected = Array.from(this.servers.keys())
      .map((id) => this.getServerView(id))
      .filter((s) => s && s.status === 'connected' && s.tools.length > 0);
    if (connected.length === 0) return '';

    const lines = ['ПОДКЛЮЧЁННЫЕ MCP-СЕРВЕРЫ (вызывай через инструмент mcp):'];
    let used = lines[0].length;
    for (const s of connected) {
      const toolList = s.tools.map((t) => t.name).join(', ');
      const line = `- server="${s.id}" (${s.name}): ${toolList}`;
      if (used + line.length + 1 > maxChars) break;
      lines.push(line);
      used += line.length + 1;
    }
    return lines.join('\n');
  }

  closeAll() {
    for (const id of this.runtime.keys()) {
      this.disconnect(id, false);
    }
  }
}
