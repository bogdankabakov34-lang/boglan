/**
 * Self-contained modern Desktop Web UI for OllamaCode.
 * Zero external dependencies, zero CDN requests — works 100% offline inside single-file ollamacode.exe!
 */
export function buildWebUiHtml({ sessionToken, version = '1.0.0' }) {
  const safeToken = JSON.stringify(String(sessionToken || ''));
  const safeVersion = JSON.stringify(String(version || '1.0.0'));

  return `<!DOCTYPE html>
<html lang="ru" data-theme="dark">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>OllamaCode — Умный локальный ИИ-помощник</title>
<style>
  :root, [data-theme="dark"] {
    --bg: #0c1017;
    --bg-elev: #131924;
    --bg-card: #182030;
    --bg-hover: #1f2a3d;
    --bg-input: #111722;
    --border: #263248;
    --border-strong: #374a6b;
    --text: #eef3fb;
    --text-muted: #93a4bd;
    --text-soft: #6c7f9c;
    --primary: #58a6ff;
    --primary-strong: #3b82f6;
    --primary-glow: rgba(88, 166, 255, 0.16);
    --secondary: #a78bfa;
    --success: #34d399;
    --success-bg: rgba(52, 211, 153, 0.13);
    --warning: #fbbf24;
    --warning-bg: rgba(251, 191, 36, 0.14);
    --danger: #f87171;
    --danger-bg: rgba(248, 113, 113, 0.14);
    --code-bg: #0a0e14;
    --user-bubble: #1b2c47;
    --shadow: 0 12px 36px rgba(0, 0, 0, 0.45);
  }

  [data-theme="light"] {
    --bg: #f3f6fb;
    --bg-elev: #ffffff;
    --bg-card: #ffffff;
    --bg-hover: #eef2f8;
    --bg-input: #f8fafd;
    --border: #dce4f0;
    --border-strong: #bfd0e6;
    --text: #162033;
    --text-muted: #52637c;
    --text-soft: #7a8aa3;
    --primary: #2563eb;
    --primary-strong: #1d4ed8;
    --primary-glow: rgba(37, 99, 235, 0.12);
    --secondary: #7c3aed;
    --success: #059669;
    --success-bg: rgba(5, 150, 105, 0.11);
    --warning: #d97706;
    --warning-bg: rgba(217, 119, 6, 0.11);
    --danger: #dc2626;
    --danger-bg: rgba(220, 38, 38, 0.11);
    --code-bg: #121824;
    --user-bubble: #dbeafe;
    --shadow: 0 12px 32px rgba(22, 32, 51, 0.12);
  }

  [data-theme="emerald"] {
    --bg: #081210;
    --bg-elev: #0e1c19;
    --bg-card: #132521;
    --bg-hover: #1a332d;
    --bg-input: #0b1614;
    --border: #1e3b34;
    --border-strong: #2d594e;
    --text: #ebf9f5;
    --text-muted: #8cb7ab;
    --text-soft: #638e83;
    --primary: #34d399;
    --primary-strong: #10b981;
    --primary-glow: rgba(52, 211, 153, 0.16);
    --secondary: #38bdf8;
    --success: #4ade80;
    --success-bg: rgba(74, 222, 128, 0.14);
    --warning: #facc15;
    --warning-bg: rgba(250, 204, 21, 0.14);
    --danger: #fb7185;
    --danger-bg: rgba(251, 113, 133, 0.15);
    --code-bg: #060d0b;
    --user-bubble: #14362c;
    --shadow: 0 12px 36px rgba(0, 0, 0, 0.5);
  }

  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; width: 100%;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", "Noto Sans", sans-serif;
    background: var(--bg); color: var(--text);
    -webkit-font-smoothing: antialiased;
    overflow: hidden;
  }

  button, input, select, textarea { font-family: inherit; color: inherit; }

  .app {
    display: grid;
    grid-template-columns: 292px 1fr;
    height: 100vh;
    width: 100vw;
  }

  /* Sidebar */
  .sidebar {
    background: var(--bg-elev);
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    padding: 16px 14px;
    gap: 14px;
  }
  .brand {
    display: flex; align-items: center; justify-content: space-between;
    padding: 2px 4px;
  }
  .brand-left { display: flex; align-items: center; gap: 10px; }
  .brand-logo {
    width: 34px; height: 34px; border-radius: 10px;
    background: linear-gradient(135deg, var(--primary), var(--secondary));
    display: flex; align-items: center; justify-content: center;
    font-weight: 800; font-size: 16px; color: #fff;
    box-shadow: 0 4px 14px var(--primary-glow);
  }
  .brand-title { font-weight: 700; font-size: 16px; letter-spacing: -0.01em; }
  .brand-sub { font-size: 11px; color: var(--text-muted); }

  .btn {
    border: 1px solid var(--border);
    background: var(--bg-card);
    color: var(--text);
    border-radius: 10px;
    padding: 8px 12px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; gap: 7px;
    transition: background .15s, border-color .15s, transform .08s;
  }
  .btn:hover { background: var(--bg-hover); border-color: var(--border-strong); }
  .btn:active { transform: translateY(1px); }
  .btn:disabled { opacity: .45; cursor: not-allowed; }
  .btn-primary {
    background: linear-gradient(135deg, var(--primary-strong), var(--secondary));
    border-color: transparent; color: #fff; font-weight: 600;
  }
  .btn-primary:hover { filter: brightness(1.08); background: linear-gradient(135deg, var(--primary-strong), var(--secondary)); }
  .btn-danger { background: var(--danger-bg); border-color: var(--danger); color: var(--danger); }
  .btn-success { background: var(--success-bg); border-color: var(--success); color: var(--success); }
  .btn-sm { padding: 5px 9px; font-size: 12px; border-radius: 8px; }
  .btn-full { width: 100%; }

  .side-card {
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 11px 12px;
    display: flex; flex-direction: column; gap: 8px;
  }
  .side-label {
    font-size: 11px; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.05em; color: var(--text-soft);
    display: flex; align-items: center; justify-content: space-between;
  }

  select.select, input.input {
    width: 100%;
    background: var(--bg-input);
    border: 1px solid var(--border);
    border-radius: 9px;
    padding: 8px 10px;
    font-size: 13px;
    color: var(--text);
    outline: none;
  }
  select.select:focus, input.input:focus { border-color: var(--primary); }

  .pill-row { display: flex; flex-wrap: wrap; gap: 5px; }
  .pill {
    display: inline-flex; align-items: center; gap: 4px;
    font-size: 11px; font-weight: 600;
    padding: 3px 8px; border-radius: 999px;
    background: var(--bg-hover); color: var(--text-muted);
    border: 1px solid var(--border);
  }
  .pill.green { background: var(--success-bg); color: var(--success); border-color: transparent; }
  .pill.blue { background: var(--primary-glow); color: var(--primary); border-color: transparent; }
  .pill.yellow { background: var(--warning-bg); color: var(--warning); border-color: transparent; }
  .pill.red { background: var(--danger-bg); color: var(--danger); border-color: transparent; }

  .path-box {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px; color: var(--text-muted);
    background: var(--bg-input); border: 1px solid var(--border);
    border-radius: 8px; padding: 6px 8px;
    word-break: break-all; line-height: 1.35;
  }

  .quick-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .quick-btn {
    padding: 7px 8px; font-size: 12px; justify-content: flex-start; text-align: left;
  }

  /* Main Area */
  .main {
    display: flex; flex-direction: column; height: 100vh; min-width: 0;
    position: relative;
  }

  /* Topbar with REAL-TIME TOKEN SPEED HUD */
  .topbar {
    min-height: 58px;
    background: var(--bg-elev);
    border-bottom: 1px solid var(--border);
    padding: 8px 18px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    flex-wrap: wrap;
  }
  .topbar-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .menu-toggle { display: none; }
  .status-dot {
    width: 9px; height: 9px; border-radius: 50%; background: var(--success); flex-shrink: 0;
  }
  .status-dot.offline { background: var(--danger); }
  .status-dot.busy {
    background: var(--success);
    box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.7);
    animation: pulse 1.2s infinite;
  }
  @keyframes pulse {
    0% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.7); }
    70% { box-shadow: 0 0 0 9px rgba(52, 211, 153, 0); }
    100% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0); }
  }

  .live-hud {
    display: flex; align-items: center; gap: 10px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 5px 12px;
    font-size: 12.5px;
    transition: border-color .2s, box-shadow .2s;
  }
  .live-hud.streaming {
    border-color: var(--success);
    box-shadow: 0 0 0 3px var(--success-bg);
  }
  .speed-value {
    font-weight: 800; font-size: 14px; color: var(--success);
    font-variant-numeric: tabular-nums;
    min-width: 78px;
  }
  .hud-sep { color: var(--border-strong); }
  .hud-stat { color: var(--text-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .sparkline { width: 58px; height: 20px; display: block; }

  .ctx-meter {
    display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-muted);
  }
  .ctx-bar {
    width: 56px; height: 7px; background: var(--bg-input);
    border-radius: 99px; overflow: hidden; border: 1px solid var(--border);
  }
  .ctx-fill { height: 100%; background: var(--success); width: 0%; transition: width .25s; }

  /* Chat Stream */
  .chat-scroll {
    flex: 1; overflow-y: auto; padding: 20px 20px 16px;
    scroll-behavior: smooth;
  }
  .chat-inner {
    max-width: 880px; margin: 0 auto;
    display: flex; flex-direction: column; gap: 16px;
  }

  /* Welcome empty state */
  .welcome {
    margin: 28px auto 12px; max-width: 720px; text-align: center;
    display: flex; flex-direction: column; align-items: center; gap: 14px;
  }
  .welcome h1 { margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; }
  .welcome p { margin: 0; color: var(--text-muted); font-size: 14.5px; line-height: 1.5; max-width: 560px; }
  .starter-grid {
    display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; width: 100%; margin-top: 8px;
  }
  .starter-card {
    background: var(--bg-card); border: 1px solid var(--border);
    border-radius: 14px; padding: 13px 15px; text-align: left;
    cursor: pointer; transition: border-color .15s, background .15s, transform .1s;
    display: flex; flex-direction: column; gap: 4px;
  }
  .starter-card:hover { border-color: var(--primary); background: var(--bg-hover); transform: translateY(-1px); }
  .starter-title { font-weight: 600; font-size: 13.5px; color: var(--text); }
  .starter-desc { font-size: 12px; color: var(--text-muted); }

  /* Messages */
  .msg { display: flex; flex-direction: column; gap: 6px; animation: fadeIn .16s ease; }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
  .msg.user { align-items: flex-end; }
  .msg.assistant { align-items: flex-start; }

  .msg-head {
    display: flex; align-items: center; gap: 7px;
    font-size: 12px; color: var(--text-muted); padding: 0 4px;
  }
  .msg-bubble {
    max-width: 92%;
    border-radius: 16px;
    padding: 13px 16px;
    line-height: 1.58;
    font-size: 14.5px;
    word-wrap: break-word;
  }
  .msg.user .msg-bubble {
    background: var(--user-bubble);
    border: 1px solid var(--border);
    border-bottom-right-radius: 5px;
    white-space: pre-wrap;
  }
  .msg.assistant .msg-bubble {
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-bottom-left-radius: 5px;
    width: 100%;
    max-width: 100%;
  }

  /* Attachment chips & thumbnails inside messages & composer */
  .att-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
  .att-thumb {
    position: relative; border-radius: 10px; overflow: hidden;
    border: 1px solid var(--border-strong); background: var(--bg-input);
    cursor: pointer; max-width: 180px;
  }
  .att-thumb img { display: block; max-width: 180px; max-height: 130px; object-fit: cover; }
  .att-thumb-cap {
    font-size: 11px; padding: 3px 6px; background: rgba(0,0,0,0.65); color: #fff;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .att-chip {
    display: inline-flex; align-items: center; gap: 8px;
    background: var(--bg-input); border: 1px solid var(--border-strong);
    border-radius: 10px; padding: 6px 10px; font-size: 12.5px;
    max-width: 260px;
  }
  .att-chip-info { min-width: 0; }
  .att-chip-name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .att-chip-meta { font-size: 11px; color: var(--text-muted); }
  .att-remove {
    background: var(--bg-hover); border: none; color: var(--text-muted);
    width: 20px; height: 20px; border-radius: 50%; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; font-size: 13px; flex-shrink: 0;
  }
  .att-remove:hover { background: var(--danger); color: #fff; }
  .att-thumb .att-remove { position: absolute; top: 4px; right: 4px; background: rgba(0,0,0,0.7); color: #fff; }

  /* Markdown rendering inside assistant bubble */
  .md-body p { margin: 0 0 9px; }
  .md-body p:last-child { margin-bottom: 0; }
  .md-body h1, .md-body h2, .md-body h3 { margin: 12px 0 6px; font-weight: 700; color: var(--primary); }
  .md-body h1 { font-size: 19px; }
  .md-body h2 { font-size: 16.5px; }
  .md-body h3 { font-size: 15px; }
  .md-body ul, .md-body ol { margin: 6px 0 9px; padding-left: 22px; }
  .md-body li { margin: 3px 0; }
  .md-body code.inline {
    background: var(--bg-input); border: 1px solid var(--border);
    padding: 1px 6px; border-radius: 6px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 13px; color: var(--primary);
  }
  .code-block {
    margin: 10px 0; border-radius: 11px; overflow: hidden;
    border: 1px solid var(--border-strong); background: var(--code-bg);
  }
  .code-head {
    display: flex; align-items: center; justify-content: space-between;
    padding: 6px 12px; background: rgba(255,255,255,0.04);
    border-bottom: 1px solid rgba(255,255,255,0.08);
    font-size: 11.5px; color: #9fb0c9;
  }
  .code-copy {
    background: rgba(255,255,255,0.08); border: none; color: #e2e8f0;
    border-radius: 6px; padding: 3px 9px; font-size: 11.5px; cursor: pointer;
  }
  .code-copy:hover { background: rgba(255,255,255,0.18); }
  .code-block pre {
    margin: 0; padding: 12px 14px; overflow-x: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 13px; line-height: 1.5; color: #e6edf3;
  }

  /* Thinking collapsible */
  .think-box {
    margin-bottom: 10px; border: 1px dashed var(--border-strong);
    border-radius: 10px; background: var(--bg-input); padding: 7px 10px;
    font-size: 12.5px; color: var(--text-muted);
  }
  .think-box summary { cursor: pointer; font-weight: 600; color: var(--secondary); }
  .think-box pre { margin: 6px 0 0; white-space: pre-wrap; font-family: inherit; font-size: 12.5px; }

  /* Tool Action Cards */
  .tool-cards { display: flex; flex-direction: column; gap: 7px; margin: 10px 0; }
  .tool-card {
    background: var(--bg-input); border: 1px solid var(--border);
    border-left: 3px solid var(--success);
    border-radius: 10px; padding: 9px 12px; font-size: 13px;
  }
  .tool-card.error { border-left-color: var(--danger); }
  .tool-card.denied { border-left-color: var(--warning); }
  .tool-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .tool-card-title { font-weight: 600; display: flex; align-items: center; gap: 7px; }
  .tool-card-path {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11.5px; color: var(--primary); margin-top: 4px; word-break: break-all;
  }
  .tool-card-out {
    margin-top: 6px; font-size: 12px; color: var(--text-muted);
    white-space: pre-wrap; max-height: 140px; overflow-y: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  .diff-box {
    margin-top: 7px; border-radius: 8px; overflow: hidden; border: 1px solid var(--border);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px;
  }
  .diff-line { padding: 1px 8px; white-space: pre-wrap; word-break: break-all; }
  .diff-line.add { background: rgba(52, 211, 153, 0.16); color: var(--success); }
  .diff-line.del { background: rgba(248, 113, 113, 0.16); color: var(--danger); }
  .diff-line.ctx { color: var(--text-muted); }

  .notice-pill {
    margin: 6px 0; padding: 7px 11px; border-radius: 9px;
    background: var(--warning-bg); color: var(--warning);
    font-size: 12.5px; display: flex; align-items: center; gap: 7px;
  }

  /* Message live speed footer */
  .msg-stats {
    display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
    margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--border);
    font-size: 12px; color: var(--text-muted);
    font-variant-numeric: tabular-nums;
  }
  .msg-stats .speed-strong { color: var(--success); font-weight: 700; }

  /* Composer */
  .composer-wrap {
    background: var(--bg-elev);
    border-top: 1px solid var(--border);
    padding: 12px 18px 15px;
  }
  .composer-inner { max-width: 880px; margin: 0 auto; display: flex; flex-direction: column; gap: 8px; }

  .vision-alert {
    display: none; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    background: var(--warning-bg); border: 1px solid var(--warning);
    border-radius: 10px; padding: 8px 12px; font-size: 12.5px; color: var(--text);
  }
  .vision-alert.show { display: flex; }

  .composer-box {
    display: flex; align-items: flex-end; gap: 8px;
    background: var(--bg-input);
    border: 1.5px solid var(--border);
    border-radius: 15px;
    padding: 8px 10px;
    transition: border-color .15s, box-shadow .15s;
  }
  .composer-box:focus-within {
    border-color: var(--primary);
    box-shadow: 0 0 0 3px var(--primary-glow);
  }
  .composer-textarea {
    flex: 1; background: transparent; border: none; outline: none; resize: none;
    font-size: 14.5px; line-height: 1.45; min-height: 24px; max-height: 180px;
    padding: 4px 4px;
  }
  .icon-btn {
    width: 38px; height: 38px; border-radius: 11px; border: 1px solid var(--border);
    background: var(--bg-card); color: var(--text); cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
    font-size: 17px; flex-shrink: 0; transition: background .15s, border-color .15s;
  }
  .icon-btn:hover { background: var(--bg-hover); border-color: var(--primary); }
  .send-btn {
    height: 38px; padding: 0 16px; border-radius: 11px; border: none;
    background: linear-gradient(135deg, var(--primary-strong), var(--secondary));
    color: #fff; font-weight: 600; font-size: 13.5px; cursor: pointer;
    display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;
  }
  .send-btn:hover { filter: brightness(1.08); }
  .send-btn.stop { background: var(--danger); }

  .composer-hint {
    display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap;
    font-size: 11.5px; color: var(--text-soft); padding: 0 4px;
  }

  /* Drag & Drop Overlay */
  .drop-overlay {
    position: fixed; inset: 0; z-index: 90;
    background: rgba(12, 16, 23, 0.84);
    backdrop-filter: blur(5px);
    display: none; align-items: center; justify-content: center;
  }
  .drop-overlay.show { display: flex; }
  .drop-box {
    border: 2.5px dashed var(--primary); border-radius: 22px;
    padding: 48px 64px; text-align: center; background: var(--bg-card);
    box-shadow: var(--shadow);
  }
  .drop-box h2 { margin: 10px 0 6px; font-size: 22px; }
  .drop-box p { margin: 0; color: var(--text-muted); font-size: 14px; }

  /* Modals */
  .modal-bg {
    position: fixed; inset: 0; z-index: 100;
    background: rgba(8, 11, 18, 0.72);
    backdrop-filter: blur(4px);
    display: none; align-items: center; justify-content: center; padding: 18px;
  }
  .modal-bg.show { display: flex; }
  .modal {
    background: var(--bg-elev); border: 1px solid var(--border-strong);
    border-radius: 18px; max-width: 620px; width: 100%; max-height: 90vh;
    overflow-y: auto; padding: 22px 24px; box-shadow: var(--shadow);
    display: flex; flex-direction: column; gap: 14px;
  }
  .modal h2 { margin: 0; font-size: 20px; font-weight: 800; }
  .modal p { margin: 0; font-size: 13.5px; color: var(--text-muted); line-height: 1.5; }

  .perm-options { display: flex; flex-direction: column; gap: 9px; }
  .perm-opt {
    border: 1.5px solid var(--border); background: var(--bg-card);
    border-radius: 13px; padding: 12px 14px; cursor: pointer; text-align: left;
    display: flex; align-items: flex-start; gap: 12px; transition: border-color .15s, background .15s;
  }
  .perm-opt:hover { border-color: var(--primary); background: var(--bg-hover); }
  .perm-opt.selected { border-color: var(--success); background: var(--success-bg); }
  .perm-opt-icon { font-size: 20px; line-height: 1.2; }
  .perm-opt-title { font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 8px; }
  .perm-opt-desc { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }

  .progress-track {
    width: 100%; height: 10px; border-radius: 99px;
    background: var(--bg-input); border: 1px solid var(--border); overflow: hidden;
  }
  .progress-fill {
    height: 100%; width: 0%; background: linear-gradient(90deg, var(--primary), var(--success));
    transition: width .2s;
  }

  .lightbox img {
    max-width: 92vw; max-height: 86vh; border-radius: 12px;
    border: 1px solid var(--border-strong); box-shadow: var(--shadow);
  }

  @media (max-width: 860px) {
    .app { grid-template-columns: 1fr; }
    .sidebar {
      position: fixed; left: 0; top: 0; bottom: 0; width: 292px; z-index: 60;
      transform: translateX(-100%); transition: transform .2s ease; box-shadow: var(--shadow);
    }
    .sidebar.open { transform: translateX(0); }
    .menu-toggle { display: inline-flex; }
    .starter-grid { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<div class="app">
  <!-- LEFT SIDEBAR -->
  <aside class="sidebar" id="sidebar">
    <div class="brand">
      <div class="brand-left">
        <div class="brand-logo">OC</div>
        <div>
          <div class="brand-title">OllamaCode</div>
          <div class="brand-sub">Локальный ИИ · v<span id="appVersion"></span></div>
        </div>
      </div>
      <button class="btn btn-sm" id="btnNewChat" title="Начать новый диалог">+ Чат</button>
    </div>

    <!-- Model card -->
    <div class="side-card">
      <div class="side-label">
        <span>Модель Ollama</span>
        <button class="btn btn-sm" id="btnRefreshModels" style="padding:2px 7px;font-size:11px">↻</button>
      </div>
      <select class="select" id="modelSelect"></select>
      <div class="pill-row" id="modelBadges"></div>
      <button class="btn btn-sm btn-full" id="btnOpenPull">⬇ Скачать другую модель / Vision</button>
    </div>

    <!-- Access & Folder card -->
    <div class="side-card">
      <div class="side-label">
        <span>Доступ к компьютеру</span>
        <button class="btn btn-sm" id="btnOpenPerm" style="padding:2px 7px;font-size:11px">Изменить</button>
      </div>
      <div class="pill-row">
        <span class="pill green" id="permBadgeSide">Полный доступ</span>
      </div>
      <div class="path-box" id="workspacePathSide">...</div>
      <div class="pill-row">
        <button class="btn btn-sm" id="btnJumpDesktop" title="Перейти на Рабочий стол">🖥 Стол</button>
        <button class="btn btn-sm" id="btnJumpDocs" title="Перейти в Документы">📄 Док.</button>
        <button class="btn btn-sm" id="btnJumpDownloads" title="Перейти в Загрузки">📥 Загр.</button>
      </div>
      <button class="btn btn-sm btn-full" id="btnUndo" disabled>↩ Откатить последнее (0)</button>
    </div>

    <!-- Quick actions -->
    <div class="side-card">
      <div class="side-label"><span>Быстрые действия</span></div>
      <div class="quick-grid">
        <button class="btn quick-btn" id="qCreate">📁 Создать</button>
        <button class="btn quick-btn" id="qList">📂 Файлы</button>
        <button class="btn quick-btn" id="qAttach">📎 Прикрепить</button>
        <button class="btn quick-btn" id="qBench">⚡ Скорость</button>
      </div>
    </div>

    <!-- Simple Settings -->
    <div class="side-card">
      <div class="side-label"><span>Настройки</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
        <div>
          <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Тема</div>
          <select class="select" id="themeSelect" style="padding:5px 7px;font-size:12px">
            <option value="dark">Тёмная</option>
            <option value="light">Светлая</option>
            <option value="emerald">Изумрудная</option>
          </select>
        </div>
        <div>
          <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Протокол</div>
          <select class="select" id="protoSelect" style="padding:5px 7px;font-size:12px">
            <option value="auto">Авто</option>
            <option value="native">Native</option>
            <option value="tag">Быстрые теги</option>
          </select>
        </div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px">
        <label style="font-size:12px;color:var(--text-muted);display:flex;align-items:center;gap:6px;cursor:pointer">
          <input type="checkbox" id="thinkCheck" /> Размышления (think)
        </label>
        <select class="select" id="ctxSelect" style="width:94px;padding:4px 6px;font-size:11.5px" title="Размер памяти контекста">
          <option value="4096">4K ctx</option>
          <option value="6144">6K ctx</option>
          <option value="8192">8K ctx</option>
          <option value="16384">16K ctx</option>
        </select>
      </div>
    </div>
  </aside>

  <!-- MAIN CHAT AREA -->
  <main class="main">
    <header class="topbar">
      <div class="topbar-left">
        <button class="btn btn-sm menu-toggle" id="btnMenuToggle">☰</button>
        <span class="status-dot" id="statusDot"></span>
        <div style="min-width:0">
          <div style="font-weight:700;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" id="topModelName">Подключение к Ollama...</div>
          <div style="font-size:11.5px;color:var(--text-muted)" id="topStatusSub">Поиск локальных моделей</div>
        </div>
      </div>

      <!-- LIVE REAL-TIME TOKEN SPEED HUD -->
      <div class="live-hud" id="liveHud" title="Скорость генерации в реальном времени (токенов в секунду)">
        <span style="font-size:14px">⚡</span>
        <span class="speed-value" id="hudSpeed">0.0 ток/с</span>
        <svg class="sparkline" id="hudSpark" viewBox="0 0 60 20" preserveAspectRatio="none">
          <polyline id="hudSparkLine" fill="none" stroke="var(--success)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="0,18 60,18"></polyline>
        </svg>
        <span class="hud-sep">|</span>
        <span class="hud-stat" id="hudTokens">0 ток.</span>
        <span class="hud-sep">|</span>
        <span class="hud-stat" id="hudTime">0.0с</span>
        <span class="hud-sep">|</span>
        <div class="ctx-meter" title="Заполнение контекста модели">
          <span>Память</span>
          <div class="ctx-bar"><div class="ctx-fill" id="ctxFill"></div></div>
          <span id="ctxPct">0%</span>
        </div>
      </div>
    </header>

    <div class="chat-scroll" id="chatScroll">
      <div class="chat-inner" id="chatInner">
        <div class="welcome" id="welcomeBox">
          <h1>Чем помочь на компьютере?</h1>
          <p>
            Пишите обычными словами: создавайте папки и файлы, редактируйте код, запускайте программы,
            прикрепляйте <b>изображения, PDF, Word, Excel, ZIP и любые другие файлы</b> — всё работает локально на вашем ПК.
          </p>
          <div class="starter-grid">
            <button class="starter-card" data-prompt="Создай на рабочем столе папку Проект и внутри текстовый файл заметки.txt с текстом Привет из OllamaCode!">
              <span class="starter-title">📁 Создать папку и файл</span>
              <span class="starter-desc">Создаст реальную папку и текстовый файл на Рабочем столе</span>
            </button>
            <button class="starter-card" data-prompt="Покажи список файлов и папок в текущей рабочей папке">
              <span class="starter-title">📂 Обзор файлов в папке</span>
              <span class="starter-desc">Быстро покажет структуру текущей директории</span>
            </button>
            <button class="starter-card" id="starterAttach">
              <span class="starter-title">🖼 Отправить фото или документ</span>
              <span class="starter-desc">PNG, JPG, PDF, Word, Excel, ZIP, код — или просто Ctrl+V</span>
            </button>
            <button class="starter-card" data-prompt="Напиши простой и красивый HTML-файл index.html с часами и сохрани его в текущей папке">
              <span class="starter-title">✨ Создать готовую программу</span>
              <span class="starter-desc">Напишет код и сразу сохранит рабочий файл на диск</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- BOTTOM COMPOSER -->
    <div class="composer-wrap">
      <div class="composer-inner">
        <div class="vision-alert" id="visionAlert">
          <span id="visionAlertText"></span>
          <button class="btn btn-sm btn-primary" id="visionAlertBtn"></button>
        </div>

        <div class="att-grid" id="pendingAtts" style="display:none;margin-bottom:0"></div>

        <div class="composer-box">
          <input type="file" id="fileInput" multiple style="display:none" />
          <button class="icon-btn" id="btnAttach" title="Прикрепить изображения, PDF, Word, Excel, архивы или любые другие файлы">📎</button>
          <textarea
            id="msgInput"
            class="composer-textarea"
            rows="1"
            placeholder="Напишите задачу, перетащите сюда любые файлы или вставьте скриншот (Ctrl+V)..."
          ></textarea>
          <button class="send-btn" id="btnSend">Отправить ➤</button>
        </div>

        <div class="composer-hint">
          <span>Enter — отправить · Shift+Enter — новая строка · 📎 / Drag&Drop / Ctrl+V — фото и любые файлы</span>
          <span id="livePhaseHint"></span>
        </div>
      </div>
    </div>
  </main>
</div>

<!-- DRAG & DROP OVERLAY -->
<div class="drop-overlay" id="dropOverlay">
  <div class="drop-box">
    <div style="font-size:44px">📎</div>
    <h2>Отпустите файлы здесь</h2>
    <p>Поддерживаются изображения (PNG, JPG, WebP), PDF, Word, Excel, PowerPoint, ZIP, код и любые другие файлы</p>
  </div>
</div>

<!-- STARTUP / CHANGE PERMISSION MODAL -->
<div class="modal-bg" id="permModal">
  <div class="modal">
    <h2>🔐 Доступ к компьютеру и файлам</h2>
    <p>Выберите, какие действия OllamaCode может выполнять на вашем ПК. Все правки файлов сохраняют резервную копию для кнопки «Откатить».</p>
    <div class="perm-options" id="permOptions">
      <button class="perm-opt selected" data-mode="full-computer">
        <span class="perm-opt-icon">🟢</span>
        <div>
          <div class="perm-opt-title">Полный доступ к файлам и системе ПК <span class="pill green">Рекомендуется</span></div>
          <div class="perm-opt-desc">Свободное создание, чтение, редактирование, перемещение, удаление файлов/папок (Рабочий стол, диски, проекты) и запуск команд.</div>
        </div>
      </button>
      <button class="perm-opt" data-mode="workspace-auto">
        <span class="perm-opt-icon">📁</span>
        <div>
          <div class="perm-opt-title">Только рабочая папка</div>
          <div class="perm-opt-desc">Автоматическая работа внутри выбранной папки; выход за её пределы и системные команды — по подтверждению.</div>
        </div>
      </button>
      <button class="perm-opt" data-mode="ask-each">
        <span class="perm-opt-icon">🛡️</span>
        <div>
          <div class="perm-opt-title">Спрашивать перед каждым действием</div>
          <div class="perm-opt-desc">Перед созданием, изменением, удалением файла или запуском команды покажет окно подтверждения с diff.</div>
        </div>
      </button>
      <button class="perm-opt" data-mode="read-only">
        <span class="perm-opt-icon">👀</span>
        <div>
          <div class="perm-opt-title">Только общение и чтение</div>
          <div class="perm-opt-desc">Изменение файлов и выполнение команд отключены.</div>
        </div>
      </button>
    </div>

    <div>
      <div style="font-size:12px;color:var(--text-muted);margin-bottom:5px">Рабочая папка по умолчанию:</div>
      <input class="input" id="permDirInput" placeholder="C:\\Users\\..." />
      <div class="pill-row" style="margin-top:6px">
        <button class="btn btn-sm" id="permPickDesktop">🖥 Рабочий стол</button>
        <button class="btn btn-sm" id="permPickDocs">📄 Документы</button>
        <button class="btn btn-sm" id="permPickDownloads">📥 Загрузки</button>
      </div>
    </div>

    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px">
      <button class="btn btn-primary" id="btnSavePerm" style="padding:10px 20px">Начать работу →</button>
    </div>
  </div>
</div>

<!-- RUNTIME PERMISSION APPROVAL MODAL (for ask-each / dangerous commands) -->
<div class="modal-bg" id="approvalModal">
  <div class="modal">
    <h2 id="approvalTitle">Подтвердите действие</h2>
    <p id="approvalSummary" style="color:var(--text);font-weight:600"></p>
    <p id="approvalReason"></p>
    <div id="approvalExtra"></div>
    <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap">
      <button class="btn btn-danger" id="btnApproveDeny">Отклонить</button>
      <button class="btn" id="btnApproveAlways">Разрешить всегда в сессии</button>
      <button class="btn btn-success" id="btnApproveYes">✓ Разрешить</button>
    </div>
  </div>
</div>

<!-- MODEL PULL MODAL -->
<div class="modal-bg" id="pullModal">
  <div class="modal">
    <h2>⬇ Скачать локальную модель Ollama</h2>
    <p>Выберите рекомендуемую модель (3B–8B работают со скоростью консоли) или введите любое название из каталога Ollama.</p>
    <div id="recommendedList" style="display:flex;flex-direction:column;gap:7px"></div>
    <div style="display:flex;gap:8px">
      <input class="input" id="pullCustomInput" placeholder="Например: gemma3:4b или qwen2.5-coder:7b" />
      <button class="btn btn-primary" id="btnPullCustom">Скачать</button>
    </div>
    <div id="pullProgressWrap" style="display:none;flex-direction:column;gap:6px">
      <div style="font-size:12.5px;color:var(--text-muted)" id="pullProgressText">Подготовка...</div>
      <div class="progress-track"><div class="progress-fill" id="pullProgressBar"></div></div>
    </div>
    <div style="display:flex;justify-content:flex-end">
      <button class="btn" id="btnClosePull">Закрыть</button>
    </div>
  </div>
</div>

<!-- BENCHMARK MODAL -->
<div class="modal-bg" id="benchModal">
  <div class="modal">
    <h2>⚡ Тест скорости модели</h2>
    <p id="benchSub">Сравниваем чистую консоль (ollama run) против OllamaCode с KV-кэшем...</p>
    <div id="benchBody"></div>
    <div style="display:flex;justify-content:flex-end">
      <button class="btn" id="btnCloseBench">Закрыть</button>
    </div>
  </div>
</div>

<!-- IMAGE LIGHTBOX -->
<div class="modal-bg lightbox" id="lightboxModal">
  <img id="lightboxImg" src="" alt="Просмотр изображения" />
</div>

<script>
(() => {
  const SESSION_TOKEN = ${safeToken};
  const APP_VERSION = ${safeVersion};
  document.getElementById('appVersion').textContent = APP_VERSION;

  const state = {
    connected: false,
    models: [],
    recommendedModels: [],
    activeModel: null,
    permissionMode: 'full-computer',
    permissionConfirmed: false,
    workspaceDir: '',
    systemPaths: {},
    protocol: 'auto',
    numCtx: 8192,
    think: false,
    undoCount: 0,
    pendingAttachments: [],
    isStreaming: false,
    selectedPermMode: 'full-computer',
    pendingApprovalId: null,
    sparkPoints: [],
  };

  // --- Theme setup ---
  const savedTheme = localStorage.getItem('oc_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
  document.getElementById('themeSelect').value = savedTheme;
  document.getElementById('themeSelect').addEventListener('change', (e) => {
    const t = e.target.value;
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem('oc_theme', t);
  });

  // --- API helper ---
  async function api(url, opts = {}) {
    const headers = Object.assign({ 'X-OllamaCode-Token': SESSION_TOKEN }, opts.headers || {});
    if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(url, Object.assign({}, opts, { headers }));
    if (!res.ok) {
      let msg = 'HTTP ' + res.status;
      try { const j = await res.json(); if (j.error) msg = j.error; } catch {}
      throw new Error(msg);
    }
    return res.json();
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // --- Clean safe Markdown renderer with copyable code blocks ---
  function renderMarkdown(raw) {
    if (!raw) return '';
    const blocks = [];
    let text = String(raw).replace(/\\r\\n/g, '\\n');

    // Extract fenced code blocks first
    text = text.replace(/\`\`\`([a-zA-Z0-9_+-]*)\\n([\\s\\S]*?)(?:\`\`\`|$)/g, (_, lang, code) => {
      const idx = blocks.length;
      const cleanLang = (lang || 'code').trim();
      const id = 'cb_' + Math.random().toString(36).slice(2, 9);
      blocks.push(
        '<div class="code-block">' +
          '<div class="code-head"><span>' + esc(cleanLang) + '</span>' +
          '<button class="code-copy" data-copy-id="' + id + '">Копировать</button></div>' +
          '<pre id="' + id + '">' + esc(code.replace(/\\n$/, '')) + '</pre>' +
        '</div>'
      );
      return '\\x00BLOCK' + idx + '\\x00';
    });

    const lines = text.split('\\n');
    const out = [];
    let inUl = false;
    let inOl = false;

    const closeLists = () => {
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (inOl) { out.push('</ol>'); inOl = false; }
    };

    const inlineFmt = (s) => {
      let h = esc(s);
      h = h.replace(/\`([^\`]+)\`/g, '<code class="inline">$1</code>');
      h = h.replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>');
      h = h.replace(/(^|[^*])\\*([^*\\n]+)\\*(?!\\*)/g, '$1<em>$2</em>');
      return h;
    };

    for (const line of lines) {
      const blockMatch = line.match(/^\\x00BLOCK(\\d+)\\x00$/);
      if (blockMatch) {
        closeLists();
        out.push(blocks[Number(blockMatch[1])]);
        continue;
      }
      if (!line.trim()) {
        closeLists();
        continue;
      }
      const hm = line.match(/^(#{1,3})\\s+(.*)$/);
      if (hm) {
        closeLists();
        const lvl = hm[1].length;
        out.push('<h' + lvl + '>' + inlineFmt(hm[2]) + '</h' + lvl + '>');
        continue;
      }
      const ulm = line.match(/^\\s*[-*•]\\s+(.*)$/);
      if (ulm) {
        if (inOl) { out.push('</ol>'); inOl = false; }
        if (!inUl) { out.push('<ul>'); inUl = true; }
        out.push('<li>' + inlineFmt(ulm[1]) + '</li>');
        continue;
      }
      const olm = line.match(/^\\s*\\d+\\.\\s+(.*)$/);
      if (olm) {
        if (inUl) { out.push('</ul>'); inUl = false; }
        if (!inOl) { out.push('<ol>'); inOl = true; }
        out.push('<li>' + inlineFmt(olm[1]) + '</li>');
        continue;
      }
      closeLists();
      out.push('<p>' + inlineFmt(line) + '</p>');
    }
    closeLists();

    let html = out.join('');
    html = html.replace(/\\x00BLOCK(\\d+)\\x00/g, (_, idx) => blocks[Number(idx)] || '');
    return html;
  }

  // Delegate code-copy clicks
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.code-copy');
    if (!btn) return;
    const pre = document.getElementById(btn.dataset.copyId);
    if (!pre) return;
    navigator.clipboard?.writeText(pre.textContent || '').then(() => {
      const old = btn.textContent;
      btn.textContent = '✓ Скопировано';
      setTimeout(() => { btn.textContent = old; }, 1400);
    }).catch(() => {});
  });

  // --- Live Token Speed HUD updater ---
  function updateLiveHud({ tokPerSec = 0, tokens = 0, elapsedMs = 0, streaming = false, resetSpark = false }) {
    const hud = document.getElementById('liveHud');
    const dot = document.getElementById('statusDot');
    hud.classList.toggle('streaming', streaming);
    dot.classList.toggle('busy', streaming);
    dot.classList.toggle('offline', !state.connected);

    document.getElementById('hudSpeed').textContent = (Number(tokPerSec) || 0).toFixed(1) + ' ток/с';
    document.getElementById('hudTokens').textContent = (Number(tokens) || 0) + ' ток.';
    document.getElementById('hudTime').textContent = ((Number(elapsedMs) || 0) / 1000).toFixed(1) + 'с';

    if (resetSpark) state.sparkPoints = [];
    if (tokPerSec > 0) {
      state.sparkPoints.push(Number(tokPerSec));
      if (state.sparkPoints.length > 24) state.sparkPoints.shift();
    }
    const pts = state.sparkPoints;
    const poly = document.getElementById('hudSparkLine');
    if (pts.length >= 2) {
      const maxV = Math.max(10, ...pts);
      const stepX = 60 / (pts.length - 1);
      const coords = pts.map((v, i) => (i * stepX).toFixed(1) + ',' + (19 - Math.min(17, (v / maxV) * 17)).toFixed(1));
      poly.setAttribute('points', coords.join(' '));
    } else if (resetSpark) {
      poly.setAttribute('points', '0,18 60,18');
    }
  }

  function updateContextMeter(usage) {
    if (!usage) return;
    const pct = Math.max(0, Math.min(100, usage.pct || 0));
    const fill = document.getElementById('ctxFill');
    fill.style.width = pct + '%';
    fill.style.background = pct >= 75 ? 'var(--danger)' : pct >= 50 ? 'var(--warning)' : 'var(--success)';
    document.getElementById('ctxPct').textContent = pct + '%';
  }

  // --- Refresh full UI state from server ---
  async function loadState(openPermIfUnconfirmed = false) {
    try {
      const s = await api('/api/state');
      state.connected = s.connected;
      state.models = s.models || [];
      state.recommendedModels = s.recommendedModels || [];
      state.activeModel = s.activeModel;
      state.permissionMode = s.permissionMode;
      state.permissionConfirmed = s.permissionConfirmed;
      state.workspaceDir = s.workspaceDir;
      state.systemPaths = s.systemPaths || {};
      state.protocol = s.protocol || 'auto';
      state.numCtx = s.numCtx || 8192;
      state.think = Boolean(s.think);
      state.undoCount = s.undoCount || 0;

      renderSidebarAndTopbar(s);
      updateContextMeter(s.contextUsage);
      updateVisionAlert();

      if (openPermIfUnconfirmed && !s.permissionConfirmed) {
        openPermModal();
      }
    } catch (err) {
      document.getElementById('topModelName').textContent = 'Ошибка соединения';
      document.getElementById('topStatusSub').textContent = err.message;
    }
  }

  function renderSidebarAndTopbar(s) {
    const dot = document.getElementById('statusDot');
    dot.classList.toggle('offline', !state.connected);

    const sel = document.getElementById('modelSelect');
    sel.innerHTML = '';
    const chatModels = state.models.filter((m) => !m.isEmbedding);

    if (!state.connected) {
      sel.innerHTML = '<option value="">Ollama не запущена</option>';
      document.getElementById('topModelName').textContent = 'Ollama не найдена';
      document.getElementById('topStatusSub').textContent = 'Запустите Ollama и нажмите ↻';
    } else if (chatModels.length === 0) {
      sel.innerHTML = '<option value="">Нет установленных моделей</option>';
      document.getElementById('topModelName').textContent = 'Нет моделей — нажмите «Скачать»';
      document.getElementById('topStatusSub').textContent = s.ollamaUrl || '';
    } else {
      for (const m of chatModels) {
        const opt = document.createElement('option');
        opt.value = m.name;
        const tags = [];
        if (m.supportsVision) tags.push('👁 фото');
        if (m.isLoaded) tags.push('в памяти');
        opt.textContent = m.name + ' (' + (m.parameterSize || '?') + (tags.length ? ' · ' + tags.join(', ') : '') + ')';
        if (state.activeModel && m.name === state.activeModel.name) opt.selected = true;
        sel.appendChild(opt);
      }
      const am = state.activeModel;
      document.getElementById('topModelName').textContent = am ? am.name : 'Модель не выбрана';
      document.getElementById('topStatusSub').textContent = am
        ? (am.parameterSize || '?') + (am.supportsVision ? ' · 👁 Понимает фото' : '') + ' · ' + (s.activeProtocol || 'auto')
        : '';
    }

    // Model capability pills
    const badges = document.getElementById('modelBadges');
    badges.innerHTML = '';
    if (state.activeModel) {
      const m = state.activeModel;
      if (m.isLoaded) badges.innerHTML += '<span class="pill green">🟢 В памяти</span>';
      if (m.isOptimalSize) badges.innerHTML += '<span class="pill blue">★ Быстрая 3–10B</span>';
      if (m.supportsVision) badges.innerHTML += '<span class="pill green">👁 Видит фото</span>';
      if (m.supportsTools) badges.innerHTML += '<span class="pill">🛠 Управление ПК</span>';
    }

    // Permissions & workspace
    const modeLabels = {
      'full-computer': '🟢 Полный доступ к ПК',
      'workspace-auto': '📁 Рабочая папка',
      'ask-each': '🛡️ Спрашивать каждый раз',
      'read-only': '👀 Только чтение',
    };
    const pBadge = document.getElementById('permBadgeSide');
    pBadge.textContent = modeLabels[state.permissionMode] || state.permissionMode;
    pBadge.className = 'pill ' + (state.permissionMode === 'read-only' ? 'yellow' : state.permissionMode === 'full-computer' ? 'green' : 'blue');
    document.getElementById('workspacePathSide').textContent = state.workspaceDir || '—';

    const undoBtn = document.getElementById('btnUndo');
    undoBtn.textContent = '↩ Откатить последнее (' + state.undoCount + ')';
    undoBtn.disabled = state.undoCount === 0;

    document.getElementById('protoSelect').value = state.protocol;
    document.getElementById('thinkCheck').checked = state.think;
    const ctxSel = document.getElementById('ctxSelect');
    if ([...ctxSel.options].some((o) => Number(o.value) === state.numCtx)) {
      ctxSel.value = String(state.numCtx);
    }
  }

  // --- Permission modal ---
  function openPermModal() {
    state.selectedPermMode = state.permissionMode || 'full-computer';
    document.getElementById('permDirInput').value = state.workspaceDir || '';
    document.querySelectorAll('#permOptions .perm-opt').forEach((el) => {
      el.classList.toggle('selected', el.dataset.mode === state.selectedPermMode);
    });
    document.getElementById('permModal').classList.add('show');
  }

  document.querySelectorAll('#permOptions .perm-opt').forEach((el) => {
    el.addEventListener('click', () => {
      state.selectedPermMode = el.dataset.mode;
      document.querySelectorAll('#permOptions .perm-opt').forEach((o) => o.classList.remove('selected'));
      el.classList.add('selected');
    });
  });

  document.getElementById('permPickDesktop').addEventListener('click', () => {
    if (state.systemPaths.desktop) document.getElementById('permDirInput').value = state.systemPaths.desktop;
  });
  document.getElementById('permPickDocs').addEventListener('click', () => {
    if (state.systemPaths.documents) document.getElementById('permDirInput').value = state.systemPaths.documents;
  });
  document.getElementById('permPickDownloads').addEventListener('click', () => {
    if (state.systemPaths.downloads) document.getElementById('permDirInput').value = state.systemPaths.downloads;
  });

  document.getElementById('btnSavePerm').addEventListener('click', async () => {
    try {
      await api('/api/permissions', {
        method: 'POST',
        body: {
          mode: state.selectedPermMode,
          workspaceDir: document.getElementById('permDirInput').value.trim(),
        },
      });
      document.getElementById('permModal').classList.remove('show');
      await loadState(false);
    } catch (err) {
      alert('Ошибка настройки папки: ' + err.message);
    }
  });
  document.getElementById('btnOpenPerm').addEventListener('click', openPermModal);

  async function jumpWorkspace(dir) {
    if (!dir) return;
    await api('/api/permissions', { method: 'POST', body: { mode: state.permissionMode, workspaceDir: dir } });
    await loadState(false);
  }
  document.getElementById('btnJumpDesktop').addEventListener('click', () => jumpWorkspace(state.systemPaths.desktop));
  document.getElementById('btnJumpDocs').addEventListener('click', () => jumpWorkspace(state.systemPaths.documents));
  document.getElementById('btnJumpDownloads').addEventListener('click', () => jumpWorkspace(state.systemPaths.downloads));

  // --- Model & Settings switching ---
  async function applyModelSettings(extra = {}) {
    const modelName = extra.model || document.getElementById('modelSelect').value;
    if (!modelName) return;
    document.getElementById('topStatusSub').textContent = 'Прогрев модели...';
    await api('/api/model', {
      method: 'POST',
      body: {
        model: modelName,
        protocol: document.getElementById('protoSelect').value,
        numCtx: Number(document.getElementById('ctxSelect').value),
        think: document.getElementById('thinkCheck').checked,
      },
    });
    await loadState(false);
  }
  document.getElementById('modelSelect').addEventListener('change', () => applyModelSettings());
  document.getElementById('protoSelect').addEventListener('change', () => applyModelSettings());
  document.getElementById('ctxSelect').addEventListener('change', () => applyModelSettings());
  document.getElementById('thinkCheck').addEventListener('change', () => applyModelSettings());

  document.getElementById('btnRefreshModels').addEventListener('click', async () => {
    await api('/api/refresh-models', { method: 'POST', body: { autoStart: true } });
    await loadState(false);
  });

  // --- Attachments (Images + PDF + Word + Excel + ZIP + ANY file!) ---
  function fileIcon(att) {
    if (att.kind === 'image') return '🖼';
    if (att.ext === '.pdf') return '📕';
    if (att.ext === '.docx' || att.ext === '.odt') return '📘';
    if (att.ext === '.xlsx' || att.ext === '.csv') return '📗';
    if (att.ext === '.pptx') return '📙';
    if (att.ext === '.zip' || att.ext === '.rar' || att.ext === '.7z') return '🗜';
    if (att.kind === 'text') return '📄';
    return '📦';
  }

  function updateVisionAlert() {
    const alertBox = document.getElementById('visionAlert');
    const hasImage = state.pendingAttachments.some((a) => a.kind === 'image');
    const modelHasVision = Boolean(state.activeModel?.supportsVision);

    if (!hasImage || modelHasVision) {
      alertBox.classList.remove('show');
      return;
    }

    const installedVision = state.models.find((m) => !m.isEmbedding && m.supportsVision);
    const txt = document.getElementById('visionAlertText');
    const btn = document.getElementById('visionAlertBtn');

    if (installedVision) {
      txt.textContent = 'Текущая модель не видит фото, но у вас установлена Vision-модель ' + installedVision.name + '.';
      btn.textContent = 'Переключить на ' + installedVision.name;
      btn.onclick = () => applyModelSettings({ model: installedVision.name });
    } else {
      txt.textContent = 'Текущая модель текстовая — чтобы ИИ видел содержимое фото, скачайте компактную Vision-модель (gemma3:4b).';
      btn.textContent = '⬇ Скачать gemma3:4b';
      btn.onclick = () => {
        openPullModal();
        startPullModel('gemma3:4b');
      };
    }
    alertBox.classList.add('show');
  }

  function renderPendingAttachments() {
    const tray = document.getElementById('pendingAtts');
    if (state.pendingAttachments.length === 0) {
      tray.style.display = 'none';
      tray.innerHTML = '';
      updateVisionAlert();
      return;
    }
    tray.style.display = 'flex';
    tray.innerHTML = '';

    for (const att of state.pendingAttachments) {
      if (att.kind === 'image' && att.previewDataUrl) {
        const div = document.createElement('div');
        div.className = 'att-thumb';
        div.innerHTML =
          '<img src="' + att.previewDataUrl + '" alt="' + esc(att.name) + '" />' +
          '<div class="att-thumb-cap">' + esc(att.name) + ' · ' + esc(att.sizeHuman) + '</div>' +
          '<button class="att-remove" title="Убрать">×</button>';
        div.querySelector('img').addEventListener('click', () => openLightbox(att.previewDataUrl));
        div.querySelector('.att-remove').addEventListener('click', (e) => {
          e.stopPropagation();
          state.pendingAttachments = state.pendingAttachments.filter((x) => x.id !== att.id);
          renderPendingAttachments();
        });
        tray.appendChild(div);
      } else {
        const chip = document.createElement('div');
        chip.className = 'att-chip';
        chip.innerHTML =
          '<span style="font-size:18px">' + fileIcon(att) + '</span>' +
          '<div class="att-chip-info">' +
            '<div class="att-chip-name">' + esc(att.name) + '</div>' +
            '<div class="att-chip-meta">' + esc(att.summary) + '</div>' +
          '</div>' +
          '<button class="att-remove" title="Убрать">×</button>';
        chip.querySelector('.att-remove').addEventListener('click', () => {
          state.pendingAttachments = state.pendingAttachments.filter((x) => x.id !== att.id);
          renderPendingAttachments();
        });
        tray.appendChild(chip);
      }
    }
    updateVisionAlert();
  }

  function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const comma = dataUrl.indexOf(',');
        resolve({ dataUrl, base64: comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl });
      };
      reader.onerror = () => reject(new Error('Не удалось прочитать файл ' + file.name));
      reader.readAsDataURL(file);
    });
  }

  async function uploadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    document.getElementById('livePhaseHint').textContent = 'Загрузка файлов...';
    for (const file of files) {
      if (file.size > 50 * 1024 * 1024) {
        alert('Файл ' + file.name + ' больше 50 МБ — для огромных файлов укажите путь к нему в сообщении.');
        continue;
      }
      try {
        const { dataUrl, base64 } = await readFileAsBase64(file);
        const res = await api('/api/upload', {
          method: 'POST',
          body: {
            name: file.name || ('pasted-' + Date.now() + '.png'),
            mimeType: file.type || '',
            dataBase64: base64,
          },
        });
        const att = res.attachment;
        if (att.kind === 'image') {
          att.previewDataUrl = dataUrl;
        }
        state.pendingAttachments.push(att);
        renderPendingAttachments();
      } catch (err) {
        alert('Ошибка загрузки ' + file.name + ': ' + err.message);
      }
    }
    document.getElementById('livePhaseHint').textContent = '';
  }

  const fileInput = document.getElementById('fileInput');
  document.getElementById('btnAttach').addEventListener('click', () => fileInput.click());
  document.getElementById('qAttach').addEventListener('click', () => fileInput.click());
  document.getElementById('starterAttach').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    uploadFiles(fileInput.files);
    fileInput.value = '';
  });

  // Paste screenshots or files via Ctrl+V!
  document.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (const item of items) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      uploadFiles(files);
    }
  });

  // Full-window Drag & Drop
  let dragDepth = 0;
  const dropOverlay = document.getElementById('dropOverlay');
  window.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragDepth++;
    dropOverlay.classList.add('show');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropOverlay.classList.remove('show');
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.classList.remove('show');
    if (e.dataTransfer?.files?.length) {
      uploadFiles(e.dataTransfer.files);
    }
  });

  // --- Lightbox ---
  function openLightbox(src) {
    document.getElementById('lightboxImg').src = src;
    document.getElementById('lightboxModal').classList.add('show');
  }
  document.getElementById('lightboxModal').addEventListener('click', () => {
    document.getElementById('lightboxModal').classList.remove('show');
  });

  // --- Chat rendering helpers ---
  function scrollToBottom() {
    const el = document.getElementById('chatScroll');
    el.scrollTop = el.scrollHeight;
  }

  function appendUserBubble(text, attachments) {
    const welcome = document.getElementById('welcomeBox');
    if (welcome) welcome.style.display = 'none';

    const wrap = document.createElement('div');
    wrap.className = 'msg user';
    let attHtml = '';
    if (attachments.length > 0) {
      attHtml = '<div class="att-grid">';
      for (const att of attachments) {
        if (att.kind === 'image' && att.previewDataUrl) {
          attHtml +=
            '<div class="att-thumb" data-lightbox="' + esc(att.previewDataUrl) + '">' +
              '<img src="' + att.previewDataUrl + '" alt="' + esc(att.name) + '" />' +
              '<div class="att-thumb-cap">' + esc(att.name) + '</div>' +
            '</div>';
        } else {
          attHtml +=
            '<div class="att-chip"><span>' + fileIcon(att) + '</span>' +
            '<div class="att-chip-info"><div class="att-chip-name">' + esc(att.name) + '</div>' +
            '<div class="att-chip-meta">' + esc(att.summary) + '</div></div></div>';
        }
      }
      attHtml += '</div>';
    }

    wrap.innerHTML =
      '<div class="msg-head">Вы</div>' +
      '<div class="msg-bubble">' + attHtml + (text ? esc(text) : '<span style="color:var(--text-muted)">(прикреплённые файлы)</span>') + '</div>';

    wrap.querySelectorAll('[data-lightbox]').forEach((el) => {
      el.addEventListener('click', () => openLightbox(el.dataset.lightbox));
    });

    document.getElementById('chatInner').appendChild(wrap);
    scrollToBottom();
  }

  function createAssistantBubble(modelName) {
    const wrap = document.createElement('div');
    wrap.className = 'msg assistant';
    wrap.innerHTML =
      '<div class="msg-head"><span style="color:var(--secondary)">◆</span> <b>' + esc(modelName || 'OllamaCode') + '</b></div>' +
      '<div class="msg-bubble">' +
        '<details class="think-box" style="display:none"><summary>Размышления модели</summary><pre class="think-pre"></pre></details>' +
        '<div class="md-body"></div>' +
        '<div class="tool-cards"></div>' +
        '<div class="notices-area"></div>' +
        '<div class="msg-stats"><span class="speed-strong">⚡ Подготовка ответа...</span></div>' +
      '</div>';
    document.getElementById('chatInner').appendChild(wrap);
    scrollToBottom();
    return {
      wrap,
      thinkBox: wrap.querySelector('.think-box'),
      thinkPre: wrap.querySelector('.think-pre'),
      mdBody: wrap.querySelector('.md-body'),
      toolCards: wrap.querySelector('.tool-cards'),
      noticesArea: wrap.querySelector('.notices-area'),
      statsBar: wrap.querySelector('.msg-stats'),
      rawText: '',
      rawThink: '',
    };
  }

  function renderToolCard(call, preview, result) {
    const icons = {
      create_folder: '📁',
      write_file: '📄',
      edit_file: '✏️',
      move_file: '➜',
      copy_file: '❐',
      delete_file: '🗑',
      read_file: '📖',
      list_files: '📂',
      search_files: '🔎',
      run_command: '💻',
    };
    const labels = {
      create_folder: 'Папка',
      write_file: 'Запись файла',
      edit_file: 'Правка файла',
      move_file: 'Перемещение',
      copy_file: 'Копирование',
      delete_file: 'Удаление',
      read_file: 'Чтение файла',
      list_files: 'Список файлов',
      search_files: 'Поиск',
      run_command: 'Команда ПК',
    };
    const card = document.createElement('div');
    card.className = 'tool-card' + (result.denied ? ' denied' : !result.ok ? ' error' : '');

    const shownPath = result.fullPath || preview.targetPath || preview.displayPath || '';
    const firstLine = String(result.output || '').split('\\n')[0];

    let diffHtml = '';
    if (result.ok && result.diff && Array.isArray(result.diff.lines) && result.diff.lines.length > 0) {
      diffHtml = '<div class="diff-box">';
      for (const l of result.diff.lines.slice(0, 30)) {
        const cls = l.type === '+' ? 'add' : l.type === '-' ? 'del' : 'ctx';
        const prefix = l.type === '+' ? '+ ' : l.type === '-' ? '- ' : '  ';
        diffHtml += '<div class="diff-line ' + cls + '">' + esc(prefix + (l.text || '')) + '</div>';
      }
      diffHtml += '</div>';
    }

    card.innerHTML =
      '<div class="tool-card-head">' +
        '<div class="tool-card-title">' +
          '<span>' + (result.ok ? '✓' : result.denied ? '⊘' : '✗') + '</span>' +
          '<span>' + (icons[call.name] || '🛠') + ' ' + esc(labels[call.name] || call.name) + '</span>' +
        '</div>' +
        '<span class="pill ' + (result.ok ? 'green' : result.denied ? 'yellow' : 'red') + '">' + esc(call.name) + '</span>' +
      '</div>' +
      (shownPath ? '<div class="tool-card-path">' + esc(shownPath) + '</div>' : '') +
      '<div class="tool-card-out">' + esc(call.name === 'run_command' ? result.output : firstLine) + '</div>' +
      diffHtml;
    return card;
  }

  // --- Send message with SSE streaming & real-time token speed ---
  function setStreamingUi(active) {
    state.isStreaming = active;
    const btn = document.getElementById('btnSend');
    if (active) {
      btn.textContent = '■ Стоп';
      btn.classList.add('stop');
    } else {
      btn.textContent = 'Отправить ➤';
      btn.classList.remove('stop');
      document.getElementById('livePhaseHint').textContent = '';
    }
  }

  async function sendMessage(overrideText = null) {
    if (state.isStreaming) {
      await api('/api/abort', { method: 'POST' }).catch(() => {});
      return;
    }

    const input = document.getElementById('msgInput');
    const text = (overrideText !== null ? overrideText : input.value).trim();
    const atts = state.pendingAttachments.slice();
    if (!text && atts.length === 0) return;

    if (overrideText === null) {
      input.value = '';
      input.style.height = 'auto';
    }
    state.pendingAttachments = [];
    renderPendingAttachments();

    appendUserBubble(text, atts);
    const bubble = createAssistantBubble(state.activeModel?.name || 'OllamaCode');
    setStreamingUi(true);
    updateLiveHud({ tokPerSec: 0, tokens: 0, elapsedMs: 0, streaming: true, resetSpark: true });

    let renderScheduled = false;
    const flushMd = () => {
      renderScheduled = false;
      bubble.mdBody.innerHTML = renderMarkdown(bubble.rawText);
      scrollToBottom();
    };
    const scheduleMd = () => {
      if (!renderScheduled) {
        renderScheduled = true;
        requestAnimationFrame(flushMd);
      }
    };

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-OllamaCode-Token': SESSION_TOKEN,
        },
        body: JSON.stringify({
          message: text,
          attachmentIds: atts.map((a) => a.id),
        }),
      });

      if (!response.ok) {
        let msg = 'HTTP ' + response.status;
        try { const j = await response.json(); if (j.error) msg = j.error; } catch {}
        throw new Error(msg);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buf = '';

      const handleEvent = (evName, data) => {
        if (evName === 'progress') {
          updateLiveHud({
            tokPerSec: data.tokPerSec,
            tokens: data.tokens,
            elapsedMs: data.elapsedMs,
            streaming: data.phase !== 'done',
          });
          const phaseLabel = data.phase === 'thinking' ? 'Размышляет' : data.phase === 'done' ? 'Готово' : 'Генерация';
          document.getElementById('livePhaseHint').textContent = phaseLabel + ' · ' + (data.tokPerSec || 0).toFixed(1) + ' ток/с';
          bubble.statsBar.innerHTML =
            '<span class="speed-strong">⚡ ' + (Number(data.tokPerSec) || 0).toFixed(1) + ' ток/с</span>' +
            '<span>·</span><span>' + (data.tokens || 0) + ' ток.</span>' +
            '<span>·</span><span>' + ((data.elapsedMs || 0) / 1000).toFixed(1) + 'с</span>' +
            (data.ttftMs ? '<span>·</span><span>TTFT ' + data.ttftMs + 'мс</span>' : '');
        } else if (evName === 'thinking') {
          bubble.thinkBox.style.display = 'block';
          bubble.rawThink += data.chunk || '';
          bubble.thinkPre.textContent = bubble.rawThink;
          scrollToBottom();
        } else if (evName === 'text') {
          bubble.rawText += data.chunk || '';
          scheduleMd();
        } else if (evName === 'tool_start') {
          document.getElementById('livePhaseHint').textContent = 'Выполняю: ' + (data.tag || 'инструмент') + '...';
        } else if (evName === 'tool_result') {
          bubble.toolCards.appendChild(renderToolCard(data.call, data.preview, data.result));
          scrollToBottom();
        } else if (evName === 'notice') {
          const n = document.createElement('div');
          n.className = 'notice-pill';
          n.textContent = 'ℹ ' + (data.message || '');
          bubble.noticesArea.appendChild(n);
          scrollToBottom();
        } else if (evName === 'permission_request') {
          openApprovalModal(data);
        } else if (evName === 'done') {
          flushMd();
          const m = data.metrics || {};
          updateLiveHud({
            tokPerSec: m.tokPerSec || 0,
            tokens: m.evalCount || 0,
            elapsedMs: m.totalMs || 0,
            streaming: false,
          });
          updateContextMeter(data.contextUsage);
          if (typeof data.undoCount === 'number') {
            state.undoCount = data.undoCount;
            const ub = document.getElementById('btnUndo');
            ub.textContent = '↩ Откатить последнее (' + state.undoCount + ')';
            ub.disabled = state.undoCount === 0;
          }
          const parts = [
            '<span class="speed-strong">⚡ ' + (Number(m.tokPerSec) || 0).toFixed(1) + ' ток/с</span>',
            (m.evalCount || 0) + ' токенов',
            'TTFT ' + (m.ttftMs || 0) + 'мс',
          ];
          if (typeof m.kvCachePct === 'number') parts.push('KV-кэш ~' + m.kvCachePct + '%');
          if (data.toolExecutions > 0) parts.push('действий на ПК: ' + data.toolExecutions);
          bubble.statsBar.innerHTML = parts.join(' <span>·</span> ');
        } else if (evName === 'error') {
          const errDiv = document.createElement('div');
          errDiv.className = 'notice-pill';
          errDiv.style.background = 'var(--danger-bg)';
          errDiv.style.color = 'var(--danger)';
          errDiv.textContent = '✗ ' + (data.message || 'Неизвестная ошибка');
          bubble.noticesArea.appendChild(errDiv);
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let sepIdx;
        while ((sepIdx = buf.indexOf('\\n\\n')) !== -1) {
          const rawEv = buf.slice(0, sepIdx);
          buf = buf.slice(sepIdx + 2);
          let evName = 'message';
          let dataStr = '';
          for (const line of rawEv.split('\\n')) {
            if (line.startsWith('event:')) evName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          if (dataStr) {
            try { handleEvent(evName, JSON.parse(dataStr)); } catch {}
          }
        }
      }
    } catch (err) {
      const errDiv = document.createElement('div');
      errDiv.className = 'notice-pill';
      errDiv.style.background = 'var(--danger-bg)';
      errDiv.style.color = 'var(--danger)';
      errDiv.textContent = '✗ ' + err.message;
      bubble.noticesArea.appendChild(errDiv);
    } finally {
      setStreamingUi(false);
      document.getElementById('liveHud').classList.remove('streaming');
      document.getElementById('statusDot').classList.remove('busy');
    }
  }

  // --- Runtime Permission Approval Modal ---
  function openApprovalModal(req) {
    state.pendingApprovalId = req.requestId;
    document.getElementById('approvalTitle').textContent = req.dangerous
      ? '⚠ Опасная операция — подтвердите'
      : '🛡 Подтвердите действие на компьютере';
    document.getElementById('approvalSummary').textContent = req.summary || '';
    document.getElementById('approvalReason').textContent = req.reason || '';

    const extra = document.getElementById('approvalExtra');
    extra.innerHTML = '';
    if (req.command) {
      extra.innerHTML = '<div class="path-box">$ ' + esc(req.command) + '</div>';
    } else if (req.diff && req.diff.lines && req.diff.lines.length) {
      let html = '<div class="diff-box">';
      for (const l of req.diff.lines.slice(0, 25)) {
        const cls = l.type === '+' ? 'add' : l.type === '-' ? 'del' : 'ctx';
        html += '<div class="diff-line ' + cls + '">' + esc((l.type === '+' ? '+ ' : l.type === '-' ? '- ' : '  ') + (l.text || '')) + '</div>';
      }
      html += '</div>';
      extra.innerHTML = html;
    }

    document.getElementById('btnApproveAlways').style.display = req.dangerous ? 'none' : 'inline-flex';
    document.getElementById('approvalModal').classList.add('show');
  }

  async function replyApproval(decision) {
    const id = state.pendingApprovalId;
    state.pendingApprovalId = null;
    document.getElementById('approvalModal').classList.remove('show');
    if (!id) return;
    await api('/api/permission-reply', { method: 'POST', body: { requestId: id, decision } }).catch(() => {});
  }
  document.getElementById('btnApproveYes').addEventListener('click', () => replyApproval('allow'));
  document.getElementById('btnApproveAlways').addEventListener('click', () => replyApproval('always'));
  document.getElementById('btnApproveDeny').addEventListener('click', () => replyApproval('deny'));

  // --- Model Pull Modal ---
  function openPullModal() {
    const list = document.getElementById('recommendedList');
    list.innerHTML = '';
    for (const r of state.recommendedModels) {
      const row = document.createElement('div');
      row.className = 'perm-opt';
      row.style.cursor = 'default';
      row.innerHTML =
        '<div style="flex:1">' +
          '<div class="perm-opt-title">' + esc(r.name) +
            ' <span class="pill blue">' + esc(r.params) + '</span>' +
            ' <span class="pill">' + esc(r.vram) + '</span>' +
            (r.vision ? ' <span class="pill green">👁 Фото</span>' : '') +
          '</div>' +
          '<div class="perm-opt-desc">' + esc(r.desc) + '</div>' +
        '</div>' +
        '<button class="btn btn-sm btn-primary">Скачать</button>';
      row.querySelector('button').addEventListener('click', () => startPullModel(r.name));
      list.appendChild(row);
    }
    document.getElementById('pullModal').classList.add('show');
  }

  async function startPullModel(modelName) {
    const clean = String(modelName || '').trim();
    if (!clean) return;
    const wrap = document.getElementById('pullProgressWrap');
    const txt = document.getElementById('pullProgressText');
    const bar = document.getElementById('pullProgressBar');
    wrap.style.display = 'flex';
    txt.textContent = 'Начинаю загрузку ' + clean + '...';
    bar.style.width = '5%';

    try {
      const response = await fetch('/api/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-OllamaCode-Token': SESSION_TOKEN },
        body: JSON.stringify({ model: clean }),
      });
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\\n\\n')) !== -1) {
          const raw = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          let ev = 'message'; let ds = '';
          for (const l of raw.split('\\n')) {
            if (l.startsWith('event:')) ev = l.slice(6).trim();
            else if (l.startsWith('data:')) ds += l.slice(5).trim();
          }
          if (!ds) continue;
          const d = JSON.parse(ds);
          if (ev === 'progress') {
            const pct = d.total > 0 ? Math.min(100, Math.round((d.completed / d.total) * 100)) : 20;
            bar.style.width = pct + '%';
            txt.textContent = (d.status || 'Загрузка') + (d.total > 0 ? ' — ' + pct + '%' : '');
          } else if (ev === 'done') {
            bar.style.width = '100%';
            txt.textContent = '✓ Модель ' + clean + ' загружена и выбрана!';
            await loadState(false);
          } else if (ev === 'error') {
            txt.textContent = '✗ Ошибка: ' + d.message;
          }
        }
      }
    } catch (err) {
      txt.textContent = '✗ Ошибка: ' + err.message;
    }
  }

  document.getElementById('btnOpenPull').addEventListener('click', openPullModal);
  document.getElementById('btnClosePull').addEventListener('click', () => {
    document.getElementById('pullModal').classList.remove('show');
  });
  document.getElementById('btnPullCustom').addEventListener('click', () => {
    startPullModel(document.getElementById('pullCustomInput').value);
  });

  // --- Speed Benchmark Modal ---
  document.getElementById('qBench').addEventListener('click', async () => {
    document.getElementById('benchModal').classList.add('show');
    document.getElementById('benchSub').textContent = 'Измеряю реальную скорость на вашем ПК (займёт несколько секунд)...';
    document.getElementById('benchBody').innerHTML = '';
    try {
      const res = await api('/api/bench', { method: 'POST' });
      const b = res.bench;
      const maxSp = Math.max(1, b.console.tokPerSec, b.agentCold.tokPerSec, b.agentWarm.tokPerSec);
      const ratio = b.console.tokPerSec > 0 ? Math.round((b.agentWarm.tokPerSec / b.console.tokPerSec) * 100) : 100;
      const mkRow = (label, m) =>
        '<div style="margin-bottom:10px">' +
          '<div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px">' +
            '<b>' + label + '</b>' +
            '<span style="color:var(--success);font-weight:700">' + m.tokPerSec + ' ток/с · TTFT ' + m.ttftMs + 'мс</span>' +
          '</div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + Math.round((m.tokPerSec / maxSp) * 100) + '%"></div></div>' +
        '</div>';
      document.getElementById('benchSub').textContent = 'Модель: ' + res.model + ' · Скорость диалога: ' + ratio + '% от чистой консоли!';
      document.getElementById('benchBody').innerHTML =
        mkRow('1. Чистая консоль (ollama run)', b.console) +
        mkRow('2. OllamaCode (первый шаг)', b.agentCold) +
        mkRow('3. OllamaCode (тёплый KV-кэш)', b.agentWarm);
    } catch (err) {
      document.getElementById('benchSub').textContent = '✗ Ошибка бенчмарка: ' + err.message;
    }
  });
  document.getElementById('btnCloseBench').addEventListener('click', () => {
    document.getElementById('benchModal').classList.remove('show');
  });

  // --- Undo, New Chat & Quick Actions ---
  document.getElementById('btnUndo').addEventListener('click', async () => {
    const res = await api('/api/undo', { method: 'POST' });
    state.undoCount = res.undoCount || 0;
    const ub = document.getElementById('btnUndo');
    ub.textContent = '↩ Откатить последнее (' + state.undoCount + ')';
    ub.disabled = state.undoCount === 0;
    alert(res.message);
  });

  document.getElementById('btnNewChat').addEventListener('click', async () => {
    await api('/api/clear', { method: 'POST' });
    const inner = document.getElementById('chatInner');
    inner.querySelectorAll('.msg').forEach((el) => el.remove());
    const w = document.getElementById('welcomeBox');
    if (w) w.style.display = 'flex';
    updateLiveHud({ tokPerSec: 0, tokens: 0, elapsedMs: 0, streaming: false, resetSpark: true });
    updateContextMeter({ pct: 0 });
  });

  document.getElementById('qCreate').addEventListener('click', () => {
    const input = document.getElementById('msgInput');
    input.value = 'Создай папку и текстовый файл с названием ';
    input.focus();
  });
  document.getElementById('qList').addEventListener('click', () => {
    sendMessage('Покажи список файлов и папок в текущей рабочей папке');
  });

  document.querySelectorAll('.starter-card[data-prompt]').forEach((card) => {
    card.addEventListener('click', () => sendMessage(card.dataset.prompt));
  });

  // --- Composer textarea auto-resize & Enter handling ---
  const msgInput = document.getElementById('msgInput');
  msgInput.addEventListener('input', () => {
    msgInput.style.height = 'auto';
    msgInput.style.height = Math.min(180, msgInput.scrollHeight) + 'px';
  });
  msgInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
  document.getElementById('btnSend').addEventListener('click', () => sendMessage());

  // Mobile sidebar toggle
  document.getElementById('btnMenuToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // Initial load!
  loadState(true);
})();
</script>
</body>
</html>`;
}
