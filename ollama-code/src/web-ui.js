/**
 * Self-contained OpenCode Desktop-inspired UI for OllamaCode.
 * Minimalist, multifunctional, native-app aesthetic — zero external dependencies, 100% offline.
 */
export function buildWebUiHtml({ sessionToken, version = '1.0.0' }) {
  const safeToken = JSON.stringify(String(sessionToken || ''));
  const safeVersion = JSON.stringify(String(version || '1.0.0'));

  return `<!DOCTYPE html>
<html lang="ru" data-theme="dark">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover" />
<meta name="theme-color" content="#161616" />
<meta name="mobile-web-app-capable" content="yes" />
<title>OllamaCode</title>
<style>
  :root, [data-theme="dark"] {
    --topbar-bg: #0e0e0e;
    --bg: #161616;
    --surface: #1e1e1e;
    --surface-2: #242424;
    --surface-hover: #2a2a2a;
    --border: #282828;
    --border-strong: #3a3a3a;
    --text: #ececec;
    --text-muted: #8e8e8e;
    --text-soft: #636363;
    --wordmark: #2b2b2b;
    --accent: #7aa2f7;
    --accent-soft: rgba(122, 162, 247, 0.16);
    --menu-icon: #7aa2f7;
    --menu-icon-muted: #9aa5b1;
    --btn-primary-bg: #ededed;
    --btn-primary-fg: #141414;
    --success: #4ade80;
    --success-bg: rgba(74, 222, 128, 0.13);
    --warning: #facc15;
    --warning-bg: rgba(250, 204, 21, 0.13);
    --danger: #f87171;
    --danger-bg: rgba(248, 113, 113, 0.14);
    --code-bg: #101010;
    --user-bubble: #232323;
    --send-ready-bg: #ededed;
    --send-ready-fg: #141414;
    --send-idle-bg: #323232;
    --send-idle-fg: #767676;
    --shadow: 0 18px 48px rgba(0, 0, 0, 0.62);
  }

  [data-theme="emerald"] {
    --topbar-bg: #07110e;
    --bg: #0b1612;
    --surface: #11211c;
    --surface-2: #162b24;
    --surface-hover: #1d382f;
    --border: #1e3b31;
    --border-strong: #2c5748;
    --text: #e8f7f1;
    --text-muted: #84b3a2;
    --text-soft: #548373;
    --wordmark: #173329;
    --accent: #10b981;
    --accent-soft: rgba(16, 185, 129, 0.18);
    --menu-icon: #34d399;
    --menu-icon-muted: #34d399;
    --btn-primary-bg: #10b981;
    --btn-primary-fg: #051610;
    --success: #34d399;
    --success-bg: rgba(52, 211, 153, 0.15);
    --warning: #facc15;
    --warning-bg: rgba(250, 204, 21, 0.15);
    --danger: #fb7185;
    --danger-bg: rgba(251, 113, 133, 0.15);
    --code-bg: #07100d;
    --user-bubble: #152b23;
    --send-ready-bg: #10b981;
    --send-ready-fg: #051610;
    --send-idle-bg: #1b342b;
    --send-idle-fg: #5e8f7e;
    --shadow: 0 18px 48px rgba(0, 12, 8, 0.72);
  }

  [data-theme="light"] {
    --topbar-bg: #efefef;
    --bg: #f8f8f8;
    --surface: #ffffff;
    --surface-2: #f1f1f1;
    --surface-hover: #e8e8e8;
    --border: #e1e1e1;
    --border-strong: #c8c8c8;
    --text: #171717;
    --text-muted: #666666;
    --text-soft: #919191;
    --wordmark: #dfdfdf;
    --accent: #2563eb;
    --accent-soft: rgba(37, 99, 235, 0.12);
    --menu-icon: #2563eb;
    --menu-icon-muted: #2563eb;
    --btn-primary-bg: #171717;
    --btn-primary-fg: #ffffff;
    --success: #16a34a;
    --success-bg: rgba(22, 163, 74, 0.12);
    --warning: #b45309;
    --warning-bg: rgba(245, 158, 11, 0.15);
    --danger: #dc2626;
    --danger-bg: rgba(220, 38, 38, 0.12);
    --code-bg: #15171c;
    --user-bubble: #ebebeb;
    --send-ready-bg: #171717;
    --send-ready-fg: #ffffff;
    --send-idle-bg: #e2e2e2;
    --send-idle-fg: #9a9a9a;
    --shadow: 0 18px 42px rgba(0, 0, 0, 0.14);
  }

  [data-theme="cyber"] {
    --topbar-bg: #070812;
    --bg: #0b0d1a;
    --surface: #121528;
    --surface-2: #191d36;
    --surface-hover: #222848;
    --border: #252c52;
    --border-strong: #39447a;
    --text: #eef4ff;
    --text-muted: #93a3cc;
    --text-soft: #63739e;
    --wordmark: #1a2142;
    --accent: #00e5ff;
    --accent-soft: rgba(0, 229, 255, 0.16);
    --menu-icon: #ff4fd8;
    --menu-icon-muted: #00e5ff;
    --btn-primary-bg: #00e5ff;
    --btn-primary-fg: #050814;
    --success: #22f59e;
    --success-bg: rgba(34, 245, 158, 0.15);
    --warning: #ffd166;
    --warning-bg: rgba(255, 209, 102, 0.16);
    --danger: #ff5c8a;
    --danger-bg: rgba(255, 92, 138, 0.16);
    --code-bg: #070914;
    --user-bubble: #181f3d;
    --send-ready-bg: #00e5ff;
    --send-ready-fg: #050814;
    --send-idle-bg: #1c2240;
    --send-idle-fg: #5e6d99;
    --shadow: 0 18px 54px rgba(0, 0, 0, 0.78);
  }

  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; width: 100%;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", Roboto, sans-serif;
    background: var(--bg); color: var(--text);
    -webkit-font-smoothing: antialiased;
    overflow: hidden;
  }
  button, input, select, textarea { font-family: inherit; color: inherit; }

  .shell {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100vw;
    background: var(--bg);
  }

  /* ===== TOP BAR (OpenCode Desktop style) ===== */
  .topbar {
    height: 44px;
    background: var(--topbar-bg);
    border-bottom: 1px solid var(--border);
    padding: 0 10px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    user-select: none;
    flex-shrink: 0;
  }
  .tb-left, .tb-right { display: flex; align-items: center; gap: 4px; min-width: 0; }
  .tb-left { flex: 1; overflow: hidden; }

  .tb-icon {
    width: 30px; height: 30px; border-radius: 7px; border: none;
    background: transparent; color: var(--text-muted); cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
    flex-shrink: 0; transition: background .14s, color .14s;
  }
  .tb-icon:hover { background: var(--surface-hover); color: var(--text); }
  .tb-icon.active { background: var(--surface-2); color: var(--text); }
  .tb-icon svg { width: 16px; height: 16px; stroke: currentColor; fill: none; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }

  .tabs {
    display: flex; align-items: center; gap: 4px;
    overflow-x: auto; scrollbar-width: none; margin-left: 4px;
  }
  .tabs::-webkit-scrollbar { display: none; }

  .tab {
    height: 30px; max-width: 185px; min-width: 96px;
    padding: 0 10px; border-radius: 7px;
    border: 1px solid transparent; background: transparent;
    color: var(--text-muted); font-size: 12.5px; font-weight: 500;
    display: inline-flex; align-items: center; gap: 7px; cursor: pointer;
    flex-shrink: 0; transition: background .14s, color .14s, border-color .14s;
  }
  .tab:hover { background: var(--surface); color: var(--text); }
  .tab.active {
    background: var(--surface-2);
    border-color: var(--border-strong);
    color: var(--text);
  }
  .tab-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; flex: 1; text-align: left; }
  .tab-close {
    width: 16px; height: 16px; border-radius: 4px; border: none;
    background: transparent; color: var(--text-soft); cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
    font-size: 13px; padding: 0; opacity: 0; transition: opacity .12s, background .12s;
  }
  .tab:hover .tab-close, .tab.active .tab-close { opacity: 1; }
  .tab-close:hover { background: var(--surface-hover); color: var(--text); }

  /* Minimal Live Speed Pill in Topbar */
  .speed-pill {
    height: 28px; padding: 0 10px; border-radius: 999px;
    border: 1px solid var(--border); background: var(--surface);
    display: inline-flex; align-items: center; gap: 7px;
    font-size: 12px; color: var(--text-muted);
    font-variant-numeric: tabular-nums;
    transition: border-color .2s, background .2s;
  }
  .speed-pill.live {
    border-color: rgba(74, 222, 128, 0.45);
    background: var(--success-bg);
    color: var(--text);
  }
  .speed-dot {
    width: 7px; height: 7px; border-radius: 50%; background: var(--text-soft);
  }
  .speed-pill.live .speed-dot {
    background: var(--success);
    animation: pulseDot 1.1s infinite;
  }
  .speed-pill.offline .speed-dot { background: var(--danger); }
  @keyframes pulseDot {
    0% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0.7); }
    70% { box-shadow: 0 0 0 7px rgba(74, 222, 128, 0); }
    100% { box-shadow: 0 0 0 0 rgba(74, 222, 128, 0); }
  }
  .speed-num { font-weight: 700; color: var(--text); }
  .speed-pill.live .speed-num { color: var(--success); }
  .spark { width: 42px; height: 15px; display: block; }

  .tb-pill-btn {
    height: 28px; padding: 0 9px; border-radius: 7px;
    border: 1px solid var(--border); background: var(--surface);
    color: var(--text-muted); font-size: 12px; cursor: pointer;
    display: inline-flex; align-items: center; gap: 6px;
    transition: background .14s, color .14s, border-color .14s;
  }
  .tb-pill-btn:hover { background: var(--surface-hover); color: var(--text); border-color: var(--border-strong); }

  .pull-circle {
    width: 26px; height: 26px; border-radius: 50%; border: none;
    background: var(--accent-soft); color: var(--accent);
    cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
    margin-left: 2px; transition: filter .15s, transform .1s;
  }
  .pull-circle:hover { filter: brightness(1.18); transform: translateY(-0.5px); }
  .pull-circle svg { width: 14px; height: 14px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

  /* ===== MAIN WORKSPACE ===== */
  .stage {
    flex: 1;
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }

  /* Empty / Hero State (exact OpenCode Desktop centered layout) */
  .stage.is-empty {
    justify-content: center;
    align-items: center;
    padding: 24px 20px 64px;
  }
  .stage.is-empty .chat-scroll { display: none; }
  .stage.is-empty .hero-logo { display: flex; }
  .stage.is-empty .composer-dock {
    width: 100%; max-width: 680px;
    padding: 0; border-top: none; background: transparent;
  }

  /* Active Chat State */
  .stage:not(.is-empty) .hero-logo { display: none; }
  .stage:not(.is-empty) .chat-scroll { display: block; flex: 1; }
  .stage:not(.is-empty) .composer-dock {
    width: 100%;
    padding: 10px 20px 14px;
    background: linear-gradient(180deg, rgba(22,22,22,0) 0%, var(--bg) 28%);
  }

  .hero-logo {
    flex-direction: column;
    align-items: center;
    margin-bottom: 28px;
    user-select: none;
  }
  .wordmark-svg {
    width: min(390px, 76vw);
    height: auto;
    color: var(--wordmark);
    display: block;
  }

  /* ===== CHAT STREAM ===== */
  .chat-scroll {
    overflow-y: auto;
    padding: 24px 20px 18px;
    scroll-behavior: smooth;
  }
  .chat-inner {
    max-width: 740px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .msg { display: flex; flex-direction: column; gap: 6px; animation: fadeUp .15s ease; }
  @keyframes fadeUp { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
  .msg.user { align-items: flex-end; }
  .msg.assistant { align-items: flex-start; }

  .msg-meta {
    font-size: 11.5px; color: var(--text-soft); padding: 0 4px;
    display: flex; align-items: center; gap: 6px;
  }
  .msg.user .msg-body {
    max-width: 85%;
    background: var(--user-bubble);
    border: 1px solid var(--border);
    border-radius: 14px;
    border-bottom-right-radius: 4px;
    padding: 11px 15px;
    font-size: 14.5px;
    line-height: 1.55;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .msg.assistant .msg-body {
    width: 100%;
    font-size: 14.5px;
    line-height: 1.62;
    padding: 2px 2px;
    word-break: break-word;
  }

  /* Markdown Typography */
  .md p { margin: 0 0 10px; }
  .md p:last-child { margin-bottom: 0; }
  .md h1, .md h2, .md h3 { margin: 14px 0 7px; font-weight: 700; letter-spacing: -0.01em; }
  .md h1 { font-size: 19px; }
  .md h2 { font-size: 16.5px; }
  .md h3 { font-size: 15px; }
  .md ul, .md ol { margin: 6px 0 10px; padding-left: 22px; }
  .md li { margin: 3px 0; }
  .md code.inline {
    background: var(--surface-2); border: 1px solid var(--border);
    padding: 1px 6px; border-radius: 5px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 13px; color: var(--accent);
  }
  .code-block {
    margin: 10px 0; border-radius: 10px; overflow: hidden;
    border: 1px solid var(--border); background: var(--code-bg);
  }
  .code-head {
    display: flex; align-items: center; justify-content: space-between;
    padding: 6px 12px; background: rgba(255,255,255,0.03);
    border-bottom: 1px solid rgba(255,255,255,0.06);
    font-size: 11.5px; color: #8c96a8;
  }
  .code-copy {
    background: rgba(255,255,255,0.07); border: none; color: #d8dee9;
    border-radius: 5px; padding: 3px 8px; font-size: 11px; cursor: pointer;
  }
  .code-copy:hover { background: rgba(255,255,255,0.16); }
  .code-block pre {
    margin: 0; padding: 12px 14px; overflow-x: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 13px; line-height: 1.5; color: #e5e9f0;
  }

  .think-box {
    margin-bottom: 10px; border: 1px solid var(--border);
    border-radius: 9px; background: var(--surface); padding: 7px 11px;
    font-size: 12.5px; color: var(--text-muted);
  }
  .think-box summary { cursor: pointer; font-weight: 500; }
  .think-box pre { margin: 7px 0 0; white-space: pre-wrap; font-family: inherit; }

  /* Action Cards for real PC operations */
  .tool-list { display: flex; flex-direction: column; gap: 7px; margin: 10px 0; }
  .tool-card {
    background: var(--surface); border: 1px solid var(--border);
    border-radius: 10px; padding: 9px 12px; font-size: 13px;
  }
  .tool-card.err { border-color: rgba(248, 113, 113, 0.45); }
  .tool-card-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .tool-card-left { display: flex; align-items: center; gap: 8px; font-weight: 600; }
  .tool-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--success); }
  .tool-card.err .tool-dot { background: var(--danger); }
  .tool-card.warn .tool-dot { background: var(--warning); }
  .tool-path {
    margin-top: 4px; font-size: 12px; color: var(--text-muted);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    word-break: break-all;
  }
  .tool-out {
    margin-top: 6px; padding: 7px 9px; border-radius: 7px; background: var(--bg);
    font-size: 12px; color: var(--text-muted); white-space: pre-wrap;
    max-height: 140px; overflow-y: auto;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  .diff-box {
    margin-top: 7px; border-radius: 7px; overflow: hidden; border: 1px solid var(--border);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px;
  }
  .diff-line { padding: 1px 8px; white-space: pre-wrap; word-break: break-all; }
  .diff-line.add { background: rgba(74, 222, 128, 0.14); color: var(--success); }
  .diff-line.del { background: rgba(248, 113, 113, 0.14); color: var(--danger); }
  .diff-line.ctx { color: var(--text-muted); }

  .notice-row {
    margin: 7px 0; padding: 7px 11px; border-radius: 8px;
    background: var(--warning-bg); color: var(--warning);
    font-size: 12.5px;
  }
  .notice-row.error { background: var(--danger-bg); color: var(--danger); }

  .msg-stats {
    margin-top: 8px; font-size: 11.5px; color: var(--text-soft);
    display: flex; align-items: center; gap: 7px; flex-wrap: wrap;
    font-variant-numeric: tabular-nums;
  }
  .msg-stats .sp-hi { color: var(--success); font-weight: 600; }

  /* Attachments (Thumbnails & File Chips) */
  .att-strip { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 8px; }
  .att-thumb {
    position: relative; border-radius: 9px; overflow: hidden;
    border: 1px solid var(--border-strong); background: var(--bg);
    cursor: pointer; max-width: 150px;
  }
  .att-thumb img { display: block; max-width: 150px; max-height: 105px; object-fit: cover; }
  .att-thumb-name {
    font-size: 10.5px; padding: 2px 6px; background: rgba(0,0,0,0.7); color: #fff;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .att-chip {
    display: inline-flex; align-items: center; gap: 7px;
    background: var(--surface-2); border: 1px solid var(--border-strong);
    border-radius: 8px; padding: 5px 9px; font-size: 12px; max-width: 240px;
  }
  .att-chip-txt { min-width: 0; }
  .att-chip-n { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .att-chip-s { font-size: 10.5px; color: var(--text-muted); }
  .att-x {
    border: none; background: rgba(0,0,0,0.45); color: #fff;
    width: 18px; height: 18px; border-radius: 50%; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; font-size: 12px; flex-shrink: 0;
  }
  .att-thumb .att-x { position: absolute; top: 4px; right: 4px; }
  .att-x:hover { background: var(--danger); }

  /* ===== COMPOSER BOX (Exact OpenCode Desktop Look) ===== */
  .composer-container {
    width: 100%;
    max-width: 700px;
    margin: 0 auto;
    position: relative;
  }

  .vision-bar {
    display: none; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
    margin-bottom: 8px; padding: 7px 11px; border-radius: 10px;
    background: var(--warning-bg); border: 1px solid rgba(250, 204, 21, 0.35);
    font-size: 12px; color: var(--text);
  }
  .vision-bar.show { display: flex; }

  .composer {
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: 14px;
    padding: 12px 13px 10px;
    transition: border-color .15s, box-shadow .15s;
  }
  .composer:focus-within {
    border-color: #505050;
    box-shadow: 0 0 0 1px rgba(255,255,255,0.05);
  }
  [data-theme="light"] .composer:focus-within { border-color: #9e9e9e; }

  .composer-input {
    width: 100%; background: transparent; border: none; outline: none; resize: none;
    font-size: 14.5px; line-height: 1.5; min-height: 26px; max-height: 180px;
    color: var(--text); padding: 0 2px;
  }
  .composer-input::placeholder { color: var(--text-soft); }

  .composer-bar {
    display: flex; align-items: center; justify-content: space-between;
    margin-top: 10px; gap: 8px;
  }
  .composer-bar-left { display: flex; align-items: center; gap: 6px; position: relative; }

  .plus-btn {
    width: 30px; height: 30px; border-radius: 8px; border: none;
    background: transparent; color: var(--text-muted); font-size: 20px; line-height: 1;
    cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
    transition: background .14s, color .14s;
  }
  .plus-btn:hover { background: var(--surface-hover); color: var(--text); }

  .micro-hint {
    font-size: 11.5px; color: var(--text-soft);
    display: inline-flex; align-items: center; gap: 5px;
  }

  .send-sq {
    width: 32px; height: 32px; border-radius: 9px; border: none;
    background: var(--send-idle-bg); color: var(--send-idle-fg);
    cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
    transition: background .14s, color .14s, transform .08s;
  }
  .send-sq.ready { background: var(--send-ready-bg); color: var(--send-ready-fg); }
  .send-sq.stop { background: var(--danger); color: #fff; }
  .send-sq:active { transform: scale(0.95); }
  .send-sq svg { width: 16px; height: 16px; stroke: currentColor; fill: none; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }

  /* Signature Footer Right Underneath Composer (Model left, Path right!) */
  .composer-footer {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    margin-top: 10px; padding: 0 4px;
    font-size: 12.5px; color: var(--text-muted);
    position: relative;
  }
  .model-trigger {
    display: inline-flex; align-items: center; gap: 7px;
    background: transparent; border: none; padding: 4px 7px; margin-left: -7px;
    border-radius: 7px; cursor: pointer; color: var(--text-muted); font-size: 12.5px;
    transition: background .14s, color .14s;
  }
  .model-trigger:hover { background: var(--surface); color: var(--text); }
  .model-badge-sq {
    width: 18px; height: 18px; border-radius: 5px;
    background: var(--surface-2); border: 1px solid var(--border-strong);
    color: var(--text); font-size: 10.5px; font-weight: 700;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .path-trigger {
    background: transparent; border: none; padding: 4px 7px; margin-right: -7px;
    border-radius: 7px; cursor: pointer; color: var(--text-soft); font-size: 12px;
    max-width: 55%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    direction: rtl; text-align: left;
    transition: background .14s, color .14s;
  }
  .path-trigger:hover { background: var(--surface); color: var(--text); }

  /* ===== FLOATING POPOVERS (/ commands, @ files, + attach, model picker) ===== */
  .popover {
    position: absolute;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: 12px;
    padding: 6px;
    box-shadow: var(--shadow);
    z-index: 45;
    display: none;
    flex-direction: column;
    gap: 2px;
    min-width: 250px;
    max-height: 310px;
    overflow-y: auto;
  }
  .popover.show { display: flex; }
  .pop-title {
    font-size: 10.5px; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.05em; color: var(--text-soft); padding: 5px 8px 3px;
  }
  .pop-item {
    border: none; background: transparent; color: var(--text);
    border-radius: 8px; padding: 7px 9px; font-size: 12.5px;
    cursor: pointer; text-align: left;
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    transition: background .1s;
  }
  .pop-item:hover, .pop-item.sel { background: var(--surface-hover); }
  .pop-sub { font-size: 11px; color: var(--text-muted); }
  .pop-div { height: 1px; background: var(--border); margin: 4px 2px; }

  .pill {
    display: inline-flex; align-items: center; gap: 4px;
    padding: 2px 7px; border-radius: 99px; font-size: 10.5px; font-weight: 600;
    background: var(--surface-2); color: var(--text-muted); border: 1px solid var(--border);
  }
  .pill.green { background: var(--success-bg); color: var(--success); border-color: transparent; }
  .pill.blue { background: var(--accent-soft); color: var(--accent); border-color: transparent; }
  .pill.yellow { background: var(--warning-bg); color: var(--warning); border-color: transparent; }

  /* ===== SLIDE-OVER DRAWERS (Left ≡ Sidebar & Right ⊞ File Explorer) ===== */
  .drawer-backdrop {
    position: fixed; inset: 44px 0 0 0; z-index: 50;
    background: rgba(0, 0, 0, 0.42); display: none;
  }
  .drawer-backdrop.show { display: block; }

  .drawer {
    position: fixed; top: 44px; bottom: 0; width: 320px; max-width: 90vw;
    background: var(--topbar-bg); z-index: 55;
    display: flex; flex-direction: column;
    transition: transform .2s ease; box-shadow: var(--shadow);
  }
  .drawer.left { left: 0; border-right: 1px solid var(--border); transform: translateX(-105%); }
  .drawer.right { right: 0; border-left: 1px solid var(--border); transform: translateX(105%); }
  .drawer.open { transform: translateX(0); }

  .drawer-head {
    padding: 13px 14px; border-bottom: 1px solid var(--border);
    display: flex; align-items: center; justify-content: space-between;
    font-weight: 600; font-size: 13.5px;
  }
  .drawer-body {
    flex: 1; overflow-y: auto; padding: 12px 13px;
    display: flex; flex-direction: column; gap: 12px;
  }
  .section-lbl {
    font-size: 11px; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.05em; color: var(--text-soft);
    display: flex; align-items: center; justify-content: space-between;
  }

  .btn {
    border: 1px solid var(--border-strong); background: var(--surface);
    color: var(--text); border-radius: 8px; padding: 7px 11px;
    font-size: 12.5px; font-weight: 500; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    transition: background .14s, border-color .14s;
  }
  .btn:hover { background: var(--surface-hover); }
  .btn:disabled { opacity: .45; cursor: not-allowed; }
  .btn-primary { background: var(--btn-primary-bg); color: var(--btn-primary-fg); border-color: transparent; font-weight: 600; }
  .btn-primary:hover { filter: brightness(0.92); background: var(--btn-primary-bg); }
  .btn-danger { background: var(--danger-bg); color: var(--danger); border-color: rgba(248,113,113,0.4); }
  .btn-success { background: var(--success-bg); color: var(--success); border-color: rgba(74,222,128,0.4); }
  .btn-sm { padding: 4px 8px; font-size: 11.5px; border-radius: 7px; }

  /* Left Menu Themed Icons & Theme Switcher */
  .drawer.left .btn { justify-content: flex-start; }
  .drawer.left .btn-primary { justify-content: center; }
  .menu-ico {
    width: 15px; height: 15px; flex-shrink: 0;
    stroke: var(--menu-icon); fill: none; stroke-width: 1.85;
    stroke-linecap: round; stroke-linejoin: round;
    transition: stroke .18s ease, transform .15s ease;
  }
  .drawer.left .btn-primary .menu-ico { stroke: var(--btn-primary-fg); }
  .drawer.left .pop-item .menu-ico { width: 14px; height: 14px; stroke: var(--menu-icon-muted); }
  .drawer.left .pop-item.sel .menu-ico,
  .drawer.left .pop-item:hover .menu-ico { stroke: var(--menu-icon); }
  [data-theme="emerald"] .tb-icon.active,
  [data-theme="emerald"] .tb-icon:hover { color: var(--menu-icon); }
  [data-theme="emerald"] .tab.active { border-color: var(--border-strong); }

  .theme-row {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px;
  }
  .theme-chip {
    border: 1px solid var(--border-strong); background: var(--surface);
    color: var(--text-muted); border-radius: 8px; padding: 6px 6px;
    font-size: 11.5px; font-weight: 600; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; gap: 5px;
    transition: border-color .15s, background .15s, color .15s;
  }
  .theme-chip:hover { background: var(--surface-hover); color: var(--text); }
  .theme-chip.active {
    border-color: var(--accent); background: var(--accent-soft); color: var(--text);
  }
  .theme-dot { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; border: 1px solid rgba(255,255,255,0.22); }

  .donate-btn {
    text-decoration: none;
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--text);
    font-weight: 600;
  }
  .donate-btn:hover {
    background: var(--accent-soft);
    filter: brightness(1.12);
  }
  .tb-donate-btn {
    text-decoration: none;
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--text);
  }
  .tb-donate-btn:hover {
    background: var(--accent-soft);
    border-color: var(--accent);
    filter: brightness(1.12);
  }
  .tb-donate-btn svg {
    width: 13px; height: 13px; stroke: var(--menu-icon); fill: none; stroke-width: 2;
    stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0;
  }

  /* Yellow Context Memory Warning */
  .ctx-warn {
    display: none;
    align-items: center;
    gap: 6px;
    font-size: 11.5px;
    line-height: 1.35;
    color: var(--warning);
    background: var(--warning-bg);
    border: 1px solid rgba(250, 204, 21, 0.32);
    border-radius: 8px;
    padding: 5px 9px;
    margin-top: 6px;
  }
  .ctx-warn.show { display: flex; }
  .ctx-warn.footer-warn {
    background: transparent;
    border: none;
    padding: 3px 4px 0;
    margin-top: 2px;
    font-size: 11.5px;
  }

  /* Spacious Model Library & Image Studio */
  .modal.lib-modal { max-width: 780px; width: 100%; max-height: 88vh; }
  .cat-bar { display: flex; gap: 5px; flex-wrap: wrap; }
  .cat-pill {
    border: 1px solid var(--border-strong); background: var(--bg);
    color: var(--text-muted); border-radius: 99px; padding: 5px 11px;
    font-size: 12px; font-weight: 600; cursor: pointer;
    transition: background .14s, color .14s, border-color .14s;
  }
  .cat-pill:hover { background: var(--surface-2); color: var(--text); }
  .cat-pill.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); }
  .lib-list {
    display: flex; flex-direction: column; gap: 7px;
    max-height: 44vh; overflow-y: auto; padding-right: 2px;
  }
  .lib-card {
    border: 1px solid var(--border-strong); background: var(--bg);
    border-radius: 11px; padding: 10px 12px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
  }
  .lib-card:hover { background: var(--surface-2); }
  .lib-meta { display: flex; flex-wrap: wrap; gap: 5px; align-items: center; margin-bottom: 3px; }
  .pill.purple { background: rgba(192, 132, 252, 0.16); color: #c084fc; border-color: transparent; }
  .pill.orange { background: rgba(251, 146, 60, 0.16); color: #fb923c; border-color: transparent; }

  .ig-gallery {
    display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;
  }
  .ig-card {
    border: 1px solid var(--border); border-radius: 9px; overflow: hidden;
    background: var(--bg); display: flex; flex-direction: column;
  }
  .ig-card img {
    width: 100%; height: 132px; object-fit: cover; display: block; cursor: zoom-in;
  }
  .ig-card-foot {
    padding: 5px 7px; display: flex; align-items: center; justify-content: space-between; gap: 4px;
    font-size: 10.5px; color: var(--text-muted);
  }
  .ig-card-prompt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }

  /* GitHub Projects & Git Control Drawer */
  .gh-tabs {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px;
    background: var(--bg); padding: 4px; border-radius: 9px; border: 1px solid var(--border);
  }
  .gh-tab {
    border: none; background: transparent; color: var(--text-muted);
    border-radius: 6px; padding: 5px 4px; font-size: 11.5px; font-weight: 600;
    cursor: pointer; transition: background .12s, color .12s;
  }
  .gh-tab:hover { color: var(--text); background: var(--surface-2); }
  .gh-tab.active { background: var(--accent-soft); color: var(--accent); }
  .gh-pane { display: none; flex-direction: column; gap: 9px; }
  .gh-pane.active { display: flex; }
  .gh-card {
    border: 1px solid var(--border-strong); background: var(--bg);
    border-radius: 9px; padding: 8px 10px;
    display: flex; flex-direction: column; gap: 4px;
  }
  .gh-card.active-proj { border-color: var(--success); background: var(--success-bg); }
  .gh-card-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .gh-file-row {
    display: flex; align-items: center; gap: 7px; font-size: 11.5px;
    padding: 3px 6px; border-radius: 5px; background: var(--bg);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  .gh-st { font-weight: 700; min-width: 20px; text-align: center; }
  .gh-st.mod { color: var(--warning); }
  .gh-st.add { color: var(--success); }
  .gh-st.del { color: var(--danger); }
  .gh-diff-pre {
    background: var(--code-bg); color: #d6deeb; border: 1px solid var(--border);
    border-radius: 8px; padding: 8px; font-size: 11px; line-height: 1.4;
    max-height: 220px; overflow: auto; white-space: pre; margin: 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }

  /* J.A.R.V.I.S. Voice Mode & Holographic HUD */
  .mic-btn {
    width: 32px; height: 32px; border-radius: 8px;
    border: 1px solid var(--border-strong); background: var(--surface-2);
    color: var(--text-muted); cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center;
    transition: all .15s; flex-shrink: 0;
  }
  .mic-btn:hover { color: var(--text); border-color: var(--accent); background: var(--accent-soft); }
  .mic-btn.live {
    color: #fff; background: var(--accent); border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
    animation: jarvisPulse 1.4s ease-in-out infinite;
  }
  .mic-btn svg { width: 15px; height: 15px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  @keyframes jarvisPulse {
    0%, 100% { box-shadow: 0 0 0 2px var(--accent-soft); }
    50% { box-shadow: 0 0 0 7px rgba(56,189,248,.22); }
  }

  .jarvis-overlay {
    position: fixed; inset: 0; z-index: 65; display: none;
    flex-direction: column; align-items: center; justify-content: space-between;
    padding: 22px 20px 26px;
    background: radial-gradient(circle at 50% 42%, rgba(8,28,44,.94) 0%, rgba(5,10,18,.97) 68%, rgba(2,5,10,.99) 100%);
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    color: #e6f7ff;
  }
  .jarvis-overlay.open { display: flex; }
  .jarvis-top {
    width: 100%; max-width: 780px;
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
  }
  .jarvis-brand {
    display: flex; align-items: center; gap: 10px;
    font-size: 13px; letter-spacing: 2.5px; font-weight: 700; text-transform: uppercase;
    color: #7dd3fc;
  }
  .jarvis-dot {
    width: 9px; height: 9px; border-radius: 50%; background: #38bdf8;
    box-shadow: 0 0 12px #38bdf8;
  }
  .jarvis-center {
    flex: 1; width: 100%; max-width: 760px;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 16px; min-height: 0;
  }
  .jarvis-orb-wrap {
    position: relative; width: 260px; height: 260px;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; user-select: none;
  }
  #jarvisCanvas { width: 260px; height: 260px; display: block; }
  .jarvis-state-lbl {
    font-size: 12px; letter-spacing: 2px; font-weight: 700; text-transform: uppercase;
    color: #7dd3fc; padding: 4px 12px; border-radius: 999px;
    border: 1px solid rgba(56,189,248,.3); background: rgba(14,165,233,.1);
  }
  .jarvis-state-lbl.listening { color: #67e8f9; border-color: rgba(34,211,238,.5); background: rgba(6,182,212,.16); }
  .jarvis-state-lbl.thinking { color: #fcd34d; border-color: rgba(251,191,36,.5); background: rgba(245,158,11,.15); }
  .jarvis-state-lbl.speaking { color: #6ee7b7; border-color: rgba(52,211,153,.5); background: rgba(16,185,129,.16); }
  .jarvis-transcript {
    min-height: 54px; max-height: 150px; overflow-y: auto; width: 100%; max-width: 640px;
    text-align: center; font-size: 16.5px; line-height: 1.5; color: #f0f9ff;
    padding: 8px 14px; border-radius: 12px;
    background: rgba(15,23,42,.45); border: 1px solid rgba(125,211,252,.14);
  }
  .jarvis-sub {
    font-size: 12px; color: rgba(186,230,253,.72); text-align: center; min-height: 18px;
  }
  .jarvis-modes {
    display: flex; gap: 6px; flex-wrap: wrap; justify-content: center;
  }
  .jarvis-mode-btn {
    border: 1px solid rgba(125,211,252,.22); background: rgba(15,23,42,.6);
    color: #bae6fd; border-radius: 999px; padding: 6px 13px; font-size: 12px;
    font-weight: 600; cursor: pointer; transition: all .15s;
  }
  .jarvis-mode-btn:hover { border-color: rgba(56,189,248,.6); color: #fff; }
  .jarvis-mode-btn.active {
    background: rgba(14,165,233,.25); border-color: #38bdf8; color: #fff;
    box-shadow: 0 0 14px rgba(56,189,248,.22);
  }
  .jarvis-controls {
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center;
  }
  .speak-msg-btn {
    border: 1px solid var(--border-strong); background: var(--surface);
    color: var(--text-muted); border-radius: 6px; padding: 2px 7px; font-size: 11px;
    cursor: pointer; display: inline-flex; align-items: center; gap: 4px;
    transition: all .12s;
  }
  .speak-msg-btn:hover { color: var(--text); border-color: var(--accent); }

  .input, .select {
    width: 100%; background: var(--surface); border: 1px solid var(--border-strong);
    border-radius: 8px; padding: 7px 10px; font-size: 12.5px; color: var(--text); outline: none;
  }
  .input:focus, .select:focus { border-color: var(--accent); }

  .file-row {
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    padding: 6px 8px; border-radius: 7px; font-size: 12.5px; cursor: pointer;
  }
  .file-row:hover { background: var(--surface); }
  .file-row-name {
    display: flex; align-items: center; gap: 7px; min-width: 0; flex: 1;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }

  /* ===== MODALS ===== */
  .modal-bg {
    position: fixed; inset: 0; z-index: 100;
    background: rgba(0, 0, 0, 0.68); backdrop-filter: blur(4px);
    display: none; align-items: center; justify-content: center; padding: 16px;
  }
  .modal-bg.show { display: flex; }
  .modal {
    background: var(--surface); border: 1px solid var(--border-strong);
    border-radius: 16px; max-width: 580px; width: 100%; max-height: 88vh;
    overflow-y: auto; padding: 20px 22px; box-shadow: var(--shadow);
    display: flex; flex-direction: column; gap: 13px;
  }
  .modal h2 { margin: 0; font-size: 18px; font-weight: 700; }
  .modal p { margin: 0; font-size: 13px; color: var(--text-muted); line-height: 1.5; }

  .perm-card {
    border: 1px solid var(--border-strong); background: var(--bg);
    border-radius: 11px; padding: 11px 13px; cursor: pointer; text-align: left;
    display: flex; align-items: flex-start; gap: 11px; transition: border-color .14s, background .14s;
  }
  .perm-card:hover { background: var(--surface-2); }
  .perm-card.sel { border-color: var(--success); background: var(--success-bg); }
  .perm-t { font-weight: 600; font-size: 13.5px; display: flex; align-items: center; gap: 7px; }
  .perm-d { font-size: 12px; color: var(--text-muted); margin-top: 2px; }

  .progress-track {
    width: 100%; height: 8px; border-radius: 99px;
    background: var(--bg); border: 1px solid var(--border); overflow: hidden;
  }
  .progress-fill { height: 100%; width: 0%; background: var(--accent); transition: width .2s; }

  /* Command Palette (Ctrl+K) */
  .palette {
    max-width: 540px; padding: 12px; gap: 8px;
  }
  .palette-list { display: flex; flex-direction: column; gap: 2px; max-height: 320px; overflow-y: auto; }

  /* Drag Overlay */
  .drop-overlay {
    position: fixed; inset: 0; z-index: 95;
    background: rgba(14, 14, 14, 0.84); backdrop-filter: blur(5px);
    display: none; align-items: center; justify-content: center;
  }
  .drop-overlay.show { display: flex; }
  .drop-inner {
    border: 2px dashed var(--border-strong); border-radius: 18px;
    padding: 44px 56px; text-align: center; background: var(--surface);
  }

  .lightbox img { max-width: 92vw; max-height: 86vh; border-radius: 12px; box-shadow: var(--shadow); }

  /* Browser Control Panel & Inline Screenshot Cards */
  .tb-icon.has-live { position: relative; }
  .tb-icon.has-live::after {
    content: ""; position: absolute; right: 4px; top: 4px;
    width: 6px; height: 6px; border-radius: 50%;
    background: var(--success); box-shadow: 0 0 6px var(--success);
  }
  .browser-shot-box {
    border: 1px solid var(--border); border-radius: 10px; overflow: hidden;
    background: var(--bg); position: relative; min-height: 120px;
    display: flex; align-items: center; justify-content: center;
  }
  .browser-shot-box img {
    width: 100%; max-height: 220px; object-fit: cover; object-position: top;
    display: block; cursor: zoom-in;
  }
  .tool-shot-img {
    margin-top: 8px; width: 100%; max-width: 420px; max-height: 220px;
    object-fit: cover; object-position: top; border-radius: 8px;
    border: 1px solid var(--border); cursor: zoom-in; display: block;
  }
  .browser-tab-row {
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    padding: 6px 8px; border-radius: 7px; border: 1px solid transparent;
    cursor: pointer; font-size: 12px; color: var(--text-muted);
  }
  .browser-tab-row:hover { background: var(--surface-2); color: var(--text); }
  .browser-tab-row.active { background: var(--surface-2); border-color: var(--border-strong); color: var(--text); }
  .browser-tab-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }

  @media (max-width: 680px) {
    .speed-pill .spark, .speed-pill .sp-tok { display: none; }
    .tb-pill-btn span.lbl { display: none; }
  }

  /* ===================== ULTIMATE FEATURES CSS ===================== */
  /* Minimalist Zen quick-pills on empty stage */
  .hero-cards {
    display: none;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    width: 100%;
    max-width: 700px;
    margin: 14px auto 0;
    padding: 0 8px;
  }
  .stage.is-empty .hero-cards { display: flex; }
  .hero-card {
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 6px 12px;
    text-align: center;
    cursor: pointer;
    transition: border-color .16s, background .16s, color .16s;
    display: inline-flex; align-items: center; gap: 6px;
    color: var(--text-muted);
    font-size: 12px;
  }
  .hero-card:hover {
    background: var(--surface);
    border-color: var(--border-strong);
    color: var(--text);
  }
  .hero-card.accent-pill {
    border-color: rgba(122, 162, 247, 0.35);
    color: var(--text);
  }
  .hero-card.accent-pill:hover {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .hero-card.connected-pill {
    border-color: var(--success);
    color: var(--success);
    background: var(--success-bg);
  }

  /* Minimalist Topbar & Unified Tools Hub Popover */
  .topbar {
    border-bottom: 1px solid var(--border);
    backdrop-filter: blur(8px);
  }
  .tb-mcp-btn {
    display: inline-flex; align-items: center; gap: 6px;
    height: 28px; padding: 0 10px; border-radius: 999px;
    border: 1px solid var(--border); background: transparent;
    color: var(--text-muted); font-size: 12px; font-weight: 500; cursor: pointer;
    transition: border-color .15s, background .15s, color .15s;
  }
  .tb-mcp-btn:hover { background: var(--surface); color: var(--text); border-color: var(--border-strong); }
  .tb-mcp-btn.has-live {
    border-color: rgba(74, 222, 128, 0.45);
    color: var(--text);
    background: var(--success-bg);
  }
  .tb-mcp-dot {
    width: 6px; height: 6px; border-radius: 50%; background: var(--text-soft);
  }
  .tb-mcp-btn.has-live .tb-mcp-dot {
    background: var(--success); box-shadow: 0 0 6px var(--success);
  }
  .tb-cloud-btn.has-live {
    border-color: rgba(122, 162, 247, 0.55);
    color: var(--text);
    background: rgba(122, 162, 247, 0.14);
  }
  .tb-cloud-btn.has-live .tb-mcp-dot {
    background: var(--accent); box-shadow: 0 0 7px var(--accent);
  }
  .cloud-mode-grid {
    display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px;
  }
  .cloud-mode-btn {
    display: flex; flex-direction: column; gap: 2px;
    padding: 8px 9px; border-radius: 10px; text-align: left;
    border: 1px solid var(--border); background: var(--surface-2);
    color: var(--text-muted); cursor: pointer; font-size: 12px;
    transition: border-color .15s, background .15s, color .15s;
  }
  .cloud-mode-btn:hover { border-color: var(--border-strong); color: var(--text); }
  .cloud-mode-btn.active {
    border-color: var(--accent); background: rgba(122, 162, 247, 0.14); color: var(--text);
  }
  .cloud-mode-btn strong { font-size: 12px; color: var(--text); }
  .cloud-mode-btn span { font-size: 10.5px; color: var(--text-soft); }
  .cloud-node-card {
    border: 1px solid var(--border); border-radius: 11px;
    background: var(--surface-2); padding: 10px; display: flex; flex-direction: column; gap: 7px;
  }
  .cloud-node-card.is-disabled { opacity: 0.58; }
  .cloud-node-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .cloud-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; background: var(--text-soft); }
  .cloud-dot.healthy { background: var(--success); box-shadow: 0 0 6px var(--success); }
  .cloud-dot.cooldown, .cloud-dot.degraded { background: var(--warning); }
  .cloud-dot.auth_error, .cloud-dot.offline { background: var(--danger); }
  .cloud-dot.needs_key { background: var(--text-soft); }
  .cloud-metrics-row {
    display: flex; flex-wrap: wrap; gap: 5px; font-size: 11px; color: var(--text-muted);
    font-family: var(--mono);
  }
  .cloud-badge {
    display: inline-flex; align-items: center; gap: 4px;
    padding: 2px 7px; border-radius: 999px; font-size: 10.5px;
    border: 1px solid var(--border); background: var(--surface);
  }
  .cloud-badge.ok { color: var(--success); border-color: rgba(74, 222, 128, 0.35); }
  .cloud-badge.warn { color: var(--warning); border-color: rgba(251, 191, 36, 0.35); }
  .cloud-badge.err { color: var(--danger); border-color: rgba(248, 113, 113, 0.35); }
  .cloud-log-item {
    font-size: 11.5px; padding: 7px 9px; border-radius: 8px;
    border: 1px solid var(--border); background: var(--surface-2);
    display: flex; flex-direction: column; gap: 2px;
  }

  .tools-hub-pop {
    position: fixed;
    top: 48px;
    right: 12px;
    width: 316px;
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: 14px;
    box-shadow: var(--shadow);
    padding: 10px;
    z-index: 60;
    display: none;
    flex-direction: column;
    gap: 8px;
  }
  .tools-hub-pop.show { display: flex; }
  .tools-hub-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 5px;
  }
  .hub-item {
    display: flex; align-items: center; gap: 8px;
    padding: 8px 9px; border-radius: 9px;
    border: 1px solid transparent; background: var(--surface-2);
    color: var(--text); font-size: 12px; font-weight: 500;
    cursor: pointer; text-align: left; text-decoration: none;
    transition: background .12s, border-color .12s;
    position: relative;
  }
  .hub-item:hover { background: var(--surface-hover); border-color: var(--border-strong); }
  .hub-item.has-live { border-color: rgba(74, 222, 128, 0.35); }
  .hub-item.has-live::after {
    content: ""; position: absolute; right: 7px; top: 7px;
    width: 5px; height: 5px; border-radius: 50%;
    background: var(--success);
  }
  .hub-item svg { width: 14px; height: 14px; stroke: var(--menu-icon); fill: none; stroke-width: 1.9; flex-shrink: 0; }
  .hub-footer {
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    padding-top: 6px; border-top: 1px solid var(--border);
  }

  /* MCP Hub Drawer */
  .mcp-hero-banner {
    border: 1px solid var(--border-strong);
    background: var(--surface-2);
    border-radius: 12px;
    padding: 12px;
    display: flex; flex-direction: column; gap: 8px;
  }
  .mcp-hero-banner.on {
    border-color: var(--success);
    background: var(--success-bg);
  }
  .mcp-card {
    border: 1px solid var(--border);
    background: var(--surface-2);
    border-radius: 10px;
    padding: 9px 11px;
    display: flex; flex-direction: column; gap: 5px;
  }
  .mcp-card.connected { border-color: rgba(74, 222, 128, 0.45); }
  .mcp-card.error { border-color: rgba(248, 113, 113, 0.5); }
  .mcp-tool-row {
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    padding: 5px 7px; border-radius: 7px; background: var(--bg); border: 1px solid var(--border);
    font-size: 11.5px;
  }
  .mcp-out-box {
    background: var(--code-bg); border: 1px solid var(--border); border-radius: 8px;
    padding: 8px 10px; font: 11.5px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    color: var(--text); max-height: 180px; overflow: auto; white-space: pre-wrap; word-break: break-word;
    display: none;
  }
  .mcp-out-box.show { display: block; }

  /* Image Studio Hardware & Resource Sliders */
  .ig-hw-box {
    border: 1px solid var(--border);
    background: var(--surface-2);
    border-radius: 10px;
    padding: 10px 11px;
    display: flex; flex-direction: column; gap: 6px;
    font-size: 11.5px;
  }
  .ig-hw-strip {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding: 6px 9px; border-radius: 9px;
    background: var(--surface-2); border: 1px solid var(--border);
    font-size: 11.5px; color: var(--text-muted);
  }
  .ig-slider-row {
    display: flex; flex-direction: column; gap: 4px;
    padding: 8px 10px; border-radius: 9px;
    background: var(--surface-2); border: 1px solid var(--border);
  }
  .ig-slider-head {
    display: flex; justify-content: space-between; align-items: center; gap: 6px;
    font-size: 12px; font-weight: 500;
  }
  .ig-slider-val {
    font-size: 11.5px; color: var(--accent); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  .ig-slider-row input[type="range"] {
    width: 100%; accent-color: var(--accent); cursor: pointer;
  }
  .ig-preset-bar {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px;
  }
  .ig-est-box {
    border: 1px solid var(--border); background: var(--bg); border-radius: 9px;
    padding: 8px 10px; font-size: 11.5px; display: flex; flex-direction: column; gap: 4px;
  }
  .ig-est-box.warn { border-color: var(--warning); background: rgba(251, 191, 36, 0.08); }
  .ig-err-helper {
    border: 1px solid rgba(248, 113, 113, 0.45);
    background: rgba(248, 113, 113, 0.08);
    border-radius: 10px;
    padding: 9px 10px;
    display: none; flex-direction: column; gap: 7px;
    font-size: 11.5px; line-height: 1.45;
  }
  .ig-err-helper.show { display: flex; }
  .ig-variant-grid {
    display: grid; grid-template-columns: repeat(2, 1fr); gap: 5px;
  }
  .ig-variant-btn {
    border: 1px solid var(--border); background: var(--surface-2); border-radius: 8px;
    padding: 7px 8px; text-align: left; cursor: pointer; color: var(--text);
    display: flex; flex-direction: column; gap: 2px; font-size: 11.5px;
    transition: border-color .14s, background .14s;
  }
  .ig-variant-btn:hover { border-color: var(--accent); background: var(--surface-hover); }
  .ig-variant-btn.installed { border-color: rgba(74, 222, 128, 0.45); }

  /* Floating Scroll-to-Bottom Button */
  .scroll-bottom-btn {
    position: fixed;
    right: 26px;
    bottom: 132px;
    z-index: 25;
    width: 34px; height: 34px;
    border-radius: 999px;
    border: 1px solid var(--border-strong);
    background: var(--surface);
    color: var(--text);
    box-shadow: var(--shadow);
    cursor: pointer;
    display: none;
    align-items: center; justify-content: center;
    font-size: 15px;
    transition: transform .15s, border-color .15s;
  }
  .scroll-bottom-btn.show { display: inline-flex; }
  .scroll-bottom-btn:hover { border-color: var(--accent); transform: translateY(-1px); }

  /* Rich Markdown: Tables, Blockquotes, HR, Checklists, Links & Syntax Highlighting */
  .md table {
    width: 100%; border-collapse: collapse; margin: 10px 0;
    font-size: 13px; border: 1px solid var(--border); border-radius: 8px; overflow: hidden;
  }
  .md th, .md td {
    padding: 7px 10px; border: 1px solid var(--border); text-align: left; vertical-align: top;
  }
  .md th { background: var(--surface-2); font-weight: 600; color: var(--text); }
  .md tr:nth-child(even) td { background: rgba(255,255,255,0.02); }
  .md blockquote {
    margin: 8px 0; padding: 8px 12px;
    border-left: 3px solid var(--accent);
    background: var(--surface); border-radius: 0 8px 8px 0;
    color: var(--text-muted);
  }
  .md hr { border: 0; border-top: 1px solid var(--border); margin: 12px 0; }
  .md a { color: var(--accent); text-decoration: none; }
  .md a:hover { text-decoration: underline; }
  .md .chk-item { list-style: none; margin-left: -14px; display: flex; align-items: flex-start; gap: 7px; }
  .code-actions { display: inline-flex; align-items: center; gap: 5px; }
  .code-btn {
    background: transparent; border: 1px solid var(--border-strong); color: var(--text-muted);
    border-radius: 6px; padding: 2px 8px; font-size: 11px; cursor: pointer;
    transition: background .12s, color .12s, border-color .12s;
  }
  .code-btn:hover { background: var(--surface-hover); color: var(--text); border-color: var(--accent); }
  .code-btn.preview-btn {
    background: var(--accent-soft); border-color: var(--accent); color: var(--accent); font-weight: 600;
  }
  .code-btn.preview-btn:hover { background: var(--accent); color: var(--btn-primary-fg); }
  .tok-kw { color: #c792ea; font-weight: 500; }
  .tok-str { color: #a5e844; }
  .tok-com { color: #677696; font-style: italic; }
  .tok-num { color: #f78c6c; }
  .tok-tag { color: #89ddff; }

  /* Message Hover Action Bar (Hidden at rest for minimalist reading, revealed on hover) */
  .msg-actions {
    display: flex; align-items: center; gap: 4px; margin-top: 6px;
    opacity: 0; transition: opacity .16s ease; flex-wrap: wrap;
  }
  .msg:hover .msg-actions, .msg:focus-within .msg-actions { opacity: 1; }
  .msg-act-btn {
    background: transparent; border: 1px solid transparent; color: var(--text-muted);
    border-radius: 6px; padding: 3px 7px; font-size: 11.5px; cursor: pointer;
    display: inline-flex; align-items: center; gap: 4px;
  }
  .msg-act-btn:hover { background: var(--surface-2); border-color: var(--border); color: var(--text); }
  .edit-inline-box {
    display: flex; flex-direction: column; gap: 7px; width: 100%;
  }
  .edit-inline-ta {
    width: 100%; min-height: 68px; background: var(--bg); color: var(--text);
    border: 1px solid var(--accent); border-radius: 8px; padding: 8px 10px;
    font: inherit; resize: vertical; outline: none;
  }

  /* Session Row Actions in Left Drawer */
  .sess-row {
    display: flex; align-items: center; gap: 4px;
    padding: 5px 7px; border-radius: 8px; border: 1px solid transparent;
    transition: background .12s;
  }
  .sess-row:hover { background: var(--surface-2); }
  .sess-row.sel { background: var(--surface-2); border-color: var(--border-strong); }
  .sess-main {
    flex: 1; min-width: 0; background: none; border: 0; color: var(--text);
    text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 1px; padding: 0;
  }
  .sess-title { font-size: 12.5px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sess-sub { font-size: 10.5px; color: var(--text-soft); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sess-acts { display: inline-flex; gap: 2px; opacity: 0.55; }
  .sess-row:hover .sess-acts, .sess-row.sel .sess-acts { opacity: 1; }
  .sess-act {
    width: 22px; height: 22px; border-radius: 5px; border: 0; background: transparent;
    color: var(--text-muted); cursor: pointer; font-size: 11px;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .sess-act:hover { background: var(--surface-hover); color: var(--text); }
  .sess-act.del:hover { color: var(--danger); }

  /* Context Usage Meter & Sliders */
  .ctx-meter-wrap { display: flex; flex-direction: column; gap: 5px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 9px; padding: 8px 10px; }
  .ctx-meter-top { display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: var(--text-muted); }
  .slider-row { display: flex; flex-direction: column; gap: 3px; }
  .slider-head { display: flex; justify-content: space-between; font-size: 11px; color: var(--text-soft); }
  .slider-row input[type="range"] { width: 100%; accent-color: var(--accent); cursor: pointer; }

  /* Persona Pill in Composer Footer */
  .persona-chip {
    display: inline-flex; align-items: center; gap: 5px;
    background: var(--surface); border: 1px solid var(--border); color: var(--text-muted);
    border-radius: 8px; padding: 3px 8px; font-size: 11.5px; cursor: pointer;
    transition: border-color .15s, color .15s;
  }
  .persona-chip:hover { border-color: var(--accent); color: var(--text); }
  .persona-chip.active-custom { border-color: var(--accent); color: var(--accent); background: var(--accent-soft); }

  /* Studio Drawer (Personas / Memory / Prompts) */
  .studio-tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
  .studio-tab {
    background: var(--surface-2); border: 1px solid var(--border); color: var(--text-muted);
    border-radius: 8px; padding: 7px 6px; font-size: 12px; font-weight: 500; cursor: pointer;
    text-align: center;
  }
  .studio-tab.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); font-weight: 600; }
  .studio-pane { display: none; flex-direction: column; gap: 9px; }
  .studio-pane.active { display: flex; }
  .persona-card {
    border: 1px solid var(--border); background: var(--surface-2); border-radius: 10px;
    padding: 9px 11px; cursor: pointer; display: flex; flex-direction: column; gap: 4px;
    transition: border-color .14s, background .14s;
  }
  .persona-card:hover { border-color: var(--border-strong); background: var(--surface-hover); }
  .persona-card.sel { border-color: var(--accent); background: var(--accent-soft); }
  .mem-item {
    border: 1px solid var(--border); background: var(--surface-2); border-radius: 9px;
    padding: 8px 10px; display: flex; align-items: flex-start; justify-content: space-between; gap: 8px;
    font-size: 12.5px; line-height: 1.4;
  }
  .prompt-card {
    border: 1px solid var(--border); background: var(--surface-2); border-radius: 9px;
    padding: 9px 10px; display: flex; flex-direction: column; gap: 4px; cursor: pointer;
  }
  .prompt-card:hover { border-color: var(--accent); }

  /* Hardware Monitor Drawer */
  .hw-card {
    border: 1px solid var(--border); background: var(--surface-2); border-radius: 10px;
    padding: 10px 12px; display: flex; flex-direction: column; gap: 6px;
  }
  .hw-head { display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; font-weight: 600; }
  .hw-sub { font-size: 11px; color: var(--text-muted); }
  .hw-bar { height: 7px; border-radius: 99px; background: var(--bg); overflow: hidden; border: 1px solid var(--border); }
  .hw-fill { height: 100%; border-radius: 99px; background: var(--accent); transition: width .35s ease; }
  .hw-fill.ok { background: var(--success); }
  .hw-fill.warn { background: var(--warning); }
  .hw-fill.hot { background: var(--danger); }

  /* Model Arena Modal (2-Model Side-by-Side Battle) */
  .modal.arena-modal {
    width: min(1080px, 95vw); max-height: 90vh;
    display: flex; flex-direction: column; gap: 11px;
  }
  .arena-grid {
    display: grid; grid-template-columns: 1fr 1fr; gap: 12px; min-height: 290px; max-height: 52vh;
  }
  @media (max-width: 780px) { .arena-grid { grid-template-columns: 1fr; } }
  .arena-col {
    border: 1px solid var(--border); border-radius: 12px; background: var(--bg);
    display: flex; flex-direction: column; overflow: hidden;
  }
  .arena-col.winner { border-color: var(--success); box-shadow: 0 0 0 1px var(--success); }
  .arena-col-head {
    padding: 8px 11px; background: var(--surface-2); border-bottom: 1px solid var(--border);
    display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12.5px;
  }
  .arena-col-body {
    padding: 12px; overflow-y: auto; flex: 1; font-size: 13.5px; line-height: 1.55;
  }
  .arena-lb-table { width: 100%; border-collapse: collapse; font-size: 12px; }
  .arena-lb-table th, .arena-lb-table td {
    padding: 5px 8px; border-bottom: 1px solid var(--border); text-align: left;
  }
  .arena-lb-table th { color: var(--text-soft); font-weight: 600; }

  /* Live Artifact Sandbox Modal (HTML / SVG / Mermaid Preview) */
  .modal.artifact-modal {
    width: min(1060px, 95vw); height: min(86vh, 820px);
    display: flex; flex-direction: column; gap: 10px;
  }
  .artifact-stage {
    flex: 1; min-height: 0; display: flex; gap: 10px;
    border: 1px solid var(--border); border-radius: 10px; overflow: hidden; background: #0c0e14;
  }
  .artifact-frame-wrap {
    flex: 1; display: flex; align-items: center; justify-content: center; background: #10131c; overflow: auto;
  }
  .artifact-frame {
    width: 100%; height: 100%; border: 0; background: #ffffff; transition: width .2s ease;
  }
  .artifact-frame.mobile {
    width: 390px; height: 96%; border-radius: 18px; border: 6px solid #222634;
    box-shadow: 0 12px 40px rgba(0,0,0,0.5);
  }
  .artifact-editor {
    width: 44%; border-right: 1px solid var(--border); background: var(--code-bg);
    color: var(--text); font: 12.5px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    padding: 12px; border: 0; outline: none; resize: none; display: none;
  }
  .artifact-editor.show { display: block; }

  /* Responsive Mobile / Android APK WebView Adaptation */
  @media (max-width: 768px) {
    html, body { overscroll-behavior-y: contain; -webkit-tap-highlight-color: transparent; }
    .topbar { height: 48px; padding: 0 8px; gap: 4px; }
    .tb-tabs { max-width: 42vw; }
    .speed-pill .spark, .speed-pill #hudTokens { display: none; }
    .drawer, .drawer.right, .drawer.left, #drawerImagine, #drawerMcp, #drawerCloud, #drawerGithub, #drawerStudio {
      width: 100vw !important; max-width: 100vw !important;
      padding-bottom: env(safe-area-inset-bottom, 12px);
    }
    .tools-hub-pop { right: 8px; left: 8px; width: auto; max-width: calc(100vw - 16px); }
    .modal-card { width: 96vw !important; max-width: 96vw !important; max-height: 90vh; }
    .composer-wrap { padding: 8px 10px calc(10px + env(safe-area-inset-bottom, 0px)); }
    .chat-scroll { padding: 14px 12px 18px; }
    .hero-pills { gap: 6px; }
    .btn, .tb-icon { min-height: 36px; }
    .ig-preset-bar { grid-template-columns: repeat(2, 1fr); }
    .ig-variant-grid { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<div class="shell">
  <!-- ULTRA-MINIMALIST TOP BAR -->
  <header class="topbar">
    <div class="tb-left">
      <button class="tb-icon" id="btnDrawerLeft" title="Меню и сессии (≡)">
        <svg viewBox="0 0 24 24"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
      </button>

      <div class="tabs" id="tabsBar"></div>

      <button class="tb-icon" id="btnNewTab" title="Новая сессия (+)">
        <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      </button>
    </div>

    <div class="tb-right">
      <!-- LIVE REAL-TIME TOKEN SPEED (Compact Minimalist) -->
      <div class="speed-pill" id="speedPill" title="Скорость генерации (ток/с)">
        <span class="speed-dot"></span>
        <span class="speed-num" id="hudSpeed">0.0 ток/с</span>
        <svg class="spark" viewBox="0 0 42 15" preserveAspectRatio="none">
          <polyline id="hudSpark" fill="none" stroke="var(--success)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="0,13 42,13"/>
        </svg>
        <span class="sp-tok" id="hudTokens">0 ток.</span>
      </div>

      <!-- 1-CLICK UNINTERRUPTED TURBO CLOUD MESH PILL -->
      <button class="tb-mcp-btn tb-cloud-btn" id="btnDrawerCloud" title="Бесперебойный Турбо-Кластер бесплатных быстрых серверов (Failover)">
        <span class="tb-mcp-dot"></span>
        <span id="cloudTopLbl">⚡ Турбо</span>
      </button>

      <!-- 1-CLICK THIRD-PARTY API CONNECTOR PILL -->
      <button class="tb-mcp-btn" id="btnDrawerThirdPartyApi" title="Подключить сторонние AI API (OpenAI, Claude, DeepSeek, ProxyAPI, Ollama, cURL) и внешние REST API">
        <span>🔌</span>
        <span id="extApiTopLbl">API</span>
      </button>

      <!-- 1-CLICK 3-TIER MEMORY ALLOCATOR (VRAM / RAM / SSD + CONTEXT EXPANDER) -->
      <button class="tb-mcp-btn" id="btnDrawerResources" title="Распределение памяти между VRAM, RAM и SSD для ускорения ИИ и увеличения контекста">
        <span>🎛️</span>
        <span id="resTopLbl">Память</span>
      </button>

      <!-- 1-CLICK MCP HUB PILL (PC & Apps) -->
      <button class="tb-mcp-btn" id="btnDrawerMcp" title="Быстрое подключение MCP программ и всего ПК">
        <span class="tb-mcp-dot"></span>
        <span id="mcpTopLbl">MCP</span>
      </button>

      <button class="tb-pill-btn" id="btnUndoTop" style="display:none" title="Откатить последнее изменение файла">
        <span>↩</span><span class="lbl" id="undoTopLbl">Откат</span>
      </button>

      <!-- UNIFIED MINIMALIST TOOLS HUB POPOVER TRIGGER -->
      <button class="tb-icon" id="btnToolsHub" title="Инструменты: Файлы, Браузер, Фото, GitHub, Джарвис, Арена, Монитор (⊞)">
        <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
      </button>

      <button class="pull-circle" id="btnPullTop" title="Библиотека ИИ-моделей">
        <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="17"/><polyline points="7 12 12 17 17 12"/></svg>
      </button>
    </div>
  </header>

  <!-- UNIFIED MINIMALIST TOOLS HUB POPOVER (all secondary tools tucked cleanly here) -->
  <div class="tools-hub-pop" id="toolsHubPop">
    <div style="display:flex;justify-content:space-between;align-items:center;padding:0 2px">
      <span style="font-size:11px;font-weight:600;color:var(--text-soft);letter-spacing:0.04em;text-transform:uppercase">Инструменты</span>
      <button class="btn btn-sm" id="btnPalette" style="font-size:11px;padding:2px 7px" title="Быстрый поиск (Ctrl+K)">⌘ Ctrl+K</button>
    </div>
    <div class="tools-hub-grid">
      <button class="hub-item" id="btnDrawerFiles" title="Файлы и папки компьютера">
        <svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>
        <span>Файлы ПК</span>
      </button>
      <button class="hub-item" id="btnDrawerBrowser" title="Управление браузером">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>
        <span>Браузер</span>
      </button>
      <button class="hub-item" id="btnDrawerImagine" title="Локальная генерация фото">
        <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>
        <span>Фото-студия</span>
      </button>
      <button class="hub-item" id="btnDrawerGithub" title="GitHub репозитории">
        <svg viewBox="0 0 24 24"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" y1="9" x2="6" y2="21"/></svg>
        <span>GitHub</span>
      </button>
      <button class="hub-item" id="btnJarvisHud" title="Голосовой режим J.A.R.V.I.S. (Alt+V)">
        <svg viewBox="0 0 24 24"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/></svg>
        <span>J.A.R.V.I.S.</span>
      </button>
      <button class="hub-item" id="btnDrawerStudio" title="Персоны, Память и Промпты">
        <svg viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-4 12.74V17a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-2.26A7 7 0 0 0 12 2z"/></svg>
        <span>Студия ИИ</span>
      </button>
      <button class="hub-item" id="btnArenaTop" title="Арена 2 Моделей">
        <svg viewBox="0 0 24 24"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M14.5 6.5L18 3h3v3l-3.5 3.5"/></svg>
        <span>Арена 2 ИИ</span>
      </button>
      <button class="hub-item" id="btnDrawerMonitor" title="Монитор ПК и VRAM">
        <svg viewBox="0 0 24 24"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
        <span>Монитор ПК</span>
      </button>
    </div>
    <div class="hub-footer">
      <button class="tb-pill-btn" id="btnPermTop" style="height:26px;font-size:11.5px" title="Уровень доступа к ПК">
        <span id="permTopDot" style="color:var(--success)">●</span>
        <span class="lbl" id="permTopLbl">Полный доступ</span>
      </button>
      <div style="display:flex;align-items:center;gap:4px">
        <a class="tb-pill-btn tb-donate-btn" id="btnDonateTop" style="height:26px;font-size:11px;padding:0 8px" href="https://www.donationalerts.com/r/torgovec_ah" target="_blank" rel="noopener noreferrer" title="Поддержать автора">
          <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </a>
        <button class="tb-icon" id="btnThemeTop" style="width:26px;height:26px" title="Сменить тему">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
        </button>
      </div>
    </div>
  </div>

  <!-- MAIN STAGE (Hero Centered on Empty Session, Smooth Stream when Chatting!) -->
  <main class="stage is-empty" id="stage">
    <!-- Iconic Geometric Pixel Wordmark (just like OpenCode Desktop!) -->
    <div class="hero-logo">
      <svg class="wordmark-svg" viewBox="0 0 360 54" fill="currentColor" fill-rule="evenodd" aria-label="ollamacode">
        <g opacity="0.82">
          <!-- o -->
          <path d="M6 12h30v34H6V12zm9 8v18h12V20H15z"/>
          <!-- l -->
          <path d="M44 2h9v44h-9V2z"/>
          <!-- l -->
          <path d="M61 2h9v44h-9V2z"/>
          <!-- a -->
          <path d="M78 12h30v34H78V26h21v-6H78v-8zm9 21v5h12v-5H87z"/>
          <!-- m -->
          <path d="M116 12h42v34h-9V20h-7v26h-9V20h-8v26h-9V12z"/>
          <!-- a -->
          <path d="M166 12h30v34h-30V26h21v-6h-21v-8zm9 21v5h12v-5h-12z"/>
        </g>
        <g opacity="1">
          <!-- c -->
          <path d="M210 12h30v8h-21v18h21v8h-30V12z"/>
          <!-- o -->
          <path d="M248 12h30v34h-30V12zm9 8v18h12V20h-12z"/>
          <!-- d -->
          <path d="M307 2h9v44h-30V12h21V2zm-12 18v18h12V20h-12z"/>
          <!-- e -->
          <path d="M324 12h30v21h-21v5h21v8h-30V12zm9 8v6h12v-6h-12z"/>
        </g>
      </svg>
    </div>

    <!-- Chat Stream -->
    <div class="chat-scroll" id="chatScroll">
      <div class="chat-inner" id="chatInner"></div>
    </div>

    <!-- Floating Jump-to-Bottom Button -->
    <button class="scroll-bottom-btn" id="btnScrollBottom" title="Прокрутить вниз">↓</button>

    <!-- Floating Composer Dock -->
    <div class="composer-dock">
      <div class="composer-container">
        <!-- Smart Vision Alert when image attached to non-vision model -->
        <div class="vision-bar" id="visionBar">
          <span id="visionBarText"></span>
          <button class="btn btn-sm btn-primary" id="visionBarBtn"></button>
        </div>

        <!-- Inline Popovers (/ commands, @ files, + attach menu, model selector) -->
        <div class="popover" id="slashPop" style="bottom:calc(100% + 8px);left:0;width:320px"></div>
        <div class="popover" id="atPop" style="bottom:calc(100% + 8px);left:0;width:360px"></div>
        <div class="popover" id="plusPop" style="bottom:calc(100% + 8px);left:0;width:270px">
          <div class="pop-title">Прикрепить в контекст</div>
          <button class="pop-item" id="plusUpload">
            <span>🖼 Фото или любые файлы с ПК</span><span class="pop-sub">Ctrl+V</span>
          </button>
          <button class="pop-item" id="plusBrowse">
            <span>📂 Выбрать файл в проводнике</span><span class="pop-sub">@</span>
          </button>
          <div class="pop-div"></div>
          <div class="pop-title">Быстрые задачи</div>
          <button class="pop-item" data-q="Создай на рабочем столе папку Проект и внутри файл заметки.txt с текстом Привет!">
            <span>📁 Создать папку и файл</span>
          </button>
          <button class="pop-item" data-q="Зайди в браузер, найди свежие новости технологий и кратко расскажи главное">
            <span>🌐 Найти информацию в браузере</span>
          </button>
          <button class="pop-item" data-q="Покажи список файлов и папок в текущей рабочей папке">
            <span>📋 Показать файлы в папке</span>
          </button>
        </div>
        <div class="popover" id="modelPop" style="bottom:36px;left:0;width:340px"></div>

        <!-- Composer Card -->
        <div class="composer">
          <div class="att-strip" id="pendingAtts" style="display:none"></div>
          <textarea
            id="msgInput"
            class="composer-input"
            rows="1"
            placeholder="Спросите что угодно, / — команды, @ — контекст..."
          ></textarea>
          <div class="composer-bar">
            <div class="composer-bar-left">
              <input type="file" id="fileInput" multiple style="display:none" />
              <button class="plus-btn" id="btnPlus" title="Прикрепить изображения, PDF, Word, Excel, ZIP или любые файлы">+</button>
              <span class="micro-hint" id="composerStatus"></span>
            </div>
            <div style="display:flex;align-items:center;gap:6px">
              <button class="mic-btn" id="btnMicQuick" title="Голосовой ввод / Джарвис (клик — диктовка, Alt+V — HUD Джарвиса)">
                <svg viewBox="0 0 24 24"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
              </button>
              <button class="send-sq" id="btnSend" title="Отправить (Enter)">
                <svg id="sendIcon" viewBox="0 0 24 24"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="6 11 12 5 18 11"/></svg>
              </button>
            </div>
          </div>
        </div>

        <!-- Bottom Meta Line (Model Dropdown + Persona Pill on Left, Workspace Path on Right) -->
        <div class="composer-footer">
          <div style="display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap">
            <button class="model-trigger" id="btnModelTrigger" title="Сменить модель Ollama и настройки">
              <span class="model-badge-sq" id="modelSq">M</span>
              <span id="modelNameFoot">Поиск моделей...</span>
              <span style="font-size:10px;opacity:.7">⌄</span>
            </button>
            <button class="persona-chip" id="btnPersonaChip" title="Персона ИИ, Память и Промпты">
              <span id="personaChipEmoji">⚡</span>
              <span id="personaChipName">Агент</span>
              <span id="memBadgeChip" style="display:none;color:var(--accent);font-weight:700"></span>
            </button>
          </div>
          <button class="path-trigger" id="btnPathTrigger" title="Нажмите, чтобы сменить рабочую папку или открыть проводник">...</button>
        </div>
        <div class="ctx-warn footer-warn" id="ctxWarnBottom">⚠️ Большой контекст может вызвать нехватку памяти на этом ПК</div>

        <!-- Minimalist Zen Quick Pills (shown only on empty session) -->
        <div class="hero-cards" id="heroCards">
          <button class="hero-card accent-pill" id="heroPcMcpPill" data-hero-action="mcp-pc-quick">
            <span>🖥️</span><span id="heroPcMcpLbl">Подключить весь ПК (MCP)</span>
          </button>
          <button class="hero-card" data-hero-action="mcp">
            <span>🔌</span><span>MCP программ</span>
          </button>
          <button class="hero-card" data-hero-action="jarvis">
            <span>🎙</span><span>Джарвис</span>
          </button>
          <button class="hero-card" data-hero-action="arena">
            <span>⚔️</span><span>Арена ИИ</span>
          </button>
        </div>
      </div>
    </div>
  </main>
</div>

<!-- DRAWER BACKDROP -->
<div class="drawer-backdrop" id="drawerBackdrop"></div>

<!-- LEFT DRAWER (≡ Sessions, Themes, Settings, Speed Benchmark, Undo) -->
<aside class="drawer left" id="drawerLeft">
  <div class="drawer-head">
    <span style="display:inline-flex;align-items:center;gap:7px">
      <svg class="menu-ico" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
      OllamaCode <span style="color:var(--text-soft);font-weight:400;font-size:12px">v<span id="verSpan"></span></span>
    </span>
    <button class="tb-icon" id="closeLeft">✕</button>
  </div>
  <div class="drawer-body">
    <button class="btn btn-primary" id="dlNewSession">
      <svg class="menu-ico" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      <span>Новая сессия</span>
    </button>

    <div class="section-lbl">
      <span>Сессии (автосохранение)</span>
      <span style="display:inline-flex;gap:3px">
        <button class="btn btn-sm" id="dlExportMd" title="Экспорт текущей сессии в Markdown">⬇ .md</button>
        <button class="btn btn-sm" id="dlExportHtml" title="Экспорт текущей сессии в HTML">⬇ .html</button>
      </span>
    </div>
    <input class="input" id="sessionSearchInp" placeholder="🔎 Поиск по сохранённым сессиям..." style="font-size:12px;padding:6px 9px" />
    <div id="drawerSessionList" style="display:flex;flex-direction:column;gap:3px"></div>

    <div class="pop-div"></div>
    <div class="section-lbl"><span>Тема оформления</span></div>
    <div class="theme-row" id="themeSwitcher" style="grid-template-columns:repeat(2,1fr)">
      <button class="theme-chip" data-theme-pick="dark" title="Тёмная тема">
        <span class="theme-dot" style="background:#7aa2f7"></span><span>Тёмная</span>
      </button>
      <button class="theme-chip" data-theme-pick="emerald" title="Изумрудная тема">
        <span class="theme-dot" style="background:#10b981"></span><span>Изумрудная</span>
      </button>
      <button class="theme-chip" data-theme-pick="cyber" title="Киберпанк Неон">
        <span class="theme-dot" style="background:#00e5ff;box-shadow:0 0 6px #ff4fd8"></span><span>Киберпанк</span>
      </button>
      <button class="theme-chip" data-theme-pick="light" title="Светлая тема">
        <span class="theme-dot" style="background:#f5f5f5;border-color:#aaa"></span><span>Светлая</span>
      </button>
    </div>

    <div class="pop-div"></div>
    <div class="section-lbl"><span>Управление и инструменты</span></div>
    <button class="btn" id="dlCloud">
      <svg class="menu-ico" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
      <span>⚡ Бесперебойный Турбо-Кластер</span>
    </button>
    <button class="btn" id="dlMcp">
      <svg class="menu-ico" viewBox="0 0 24 24"><path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/></svg>
      <span>MCP: Подключить ПК и программы</span>
    </button>
    <button class="btn" id="dlStudio">
      <svg class="menu-ico" viewBox="0 0 24 24"><path d="M12 2a7 7 0 0 0-4 12.74V17a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2v-2.26A7 7 0 0 0 12 2z"/><line x1="9" y1="22" x2="15" y2="22"/></svg>
      <span>Персоны, Память ИИ и Промпты</span>
    </button>
    <button class="btn" id="dlArena">
      <svg class="menu-ico" viewBox="0 0 24 24"><path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M14.5 6.5L18 3h3v3l-3.5 3.5"/></svg>
      <span>Арена Моделей (Битва 2 ИИ)</span>
    </button>
    <button class="btn" id="dlMonitor">
      <svg class="menu-ico" viewBox="0 0 24 24"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
      <span>Монитор ПК: CPU, RAM, GPU, VRAM</span>
    </button>
    <button class="btn" id="dlResources">
      <svg class="menu-ico" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="4" rx="1"/><rect x="3" y="10" width="18" height="4" rx="1"/><rect x="3" y="16" width="18" height="4" rx="1"/></svg>
      <span>🎛️ Распределение VRAM / RAM / SSD &amp; Контекст</span>
    </button>
    <button class="btn" id="dlPull">
      <svg class="menu-ico" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      <span>Библиотека ИИ-моделей (Abliterated)</span>
    </button>
    <button class="btn" id="dlImagine">
      <svg class="menu-ico" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-5L5 20"/></svg>
      <span>Генерация изображений (без цензуры)</span>
    </button>
    <button class="btn" id="dlGithub">
      <svg class="menu-ico" viewBox="0 0 24 24"><circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><line x1="6" y1="9" x2="6" y2="21"/></svg>
      <span>GitHub репозитории и проекты</span>
    </button>
    <button class="btn" id="dlJarvis">
      <svg class="menu-ico" viewBox="0 0 24 24"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
      <span>Голосовой режим Джарвис (Alt+V)</span>
    </button>
    <button class="btn" id="dlBrowser">
      <svg class="menu-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>
      <span>Управление браузером</span>
    </button>
    <button class="btn" id="dlBench">
      <svg class="menu-ico" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
      <span>Тест скорости модели</span>
    </button>
    <button class="btn" id="dlPerm">
      <svg class="menu-ico" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
      <span>Права доступа к компьютеру</span>
    </button>
    <button class="btn" id="dlRefresh">
      <svg class="menu-ico" viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
      <span>Переподключиться к Ollama</span>
    </button>

    <div class="pop-div"></div>
    <div class="section-lbl"><span>Параметры модели</span></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px">
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Протокол</div>
        <select class="select" id="setProto">
          <option value="auto">Авто</option>
          <option value="native">Native</option>
          <option value="tag">Быстрые теги</option>
        </select>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Контекст</div>
        <select class="select" id="setCtx">
          <option value="4096">4 096</option>
          <option value="6144">6 144</option>
          <option value="8192">8 192</option>
          <option value="16384">16 384</option>
        </select>
      </div>
    </div>
    <div class="ctx-warn" id="ctxWarnDrawer">⚠️ Большой контекст может вызвать нехватку памяти на этом ПК</div>
    <label style="font-size:12.5px;color:var(--text-muted);display:flex;align-items:center;gap:7px;cursor:pointer">
      <input type="checkbox" id="setThink" /> Включить размышления (для qwen3 / deepseek-r1)
    </label>
    <label style="font-size:12.5px;color:var(--text-muted);display:flex;align-items:center;gap:7px;cursor:pointer">
      <input type="checkbox" id="setAutoResetLoop" checked /> Автосброс при зацикливании текста (для мелких ИИ)
    </label>
    <label style="font-size:12.5px;color:var(--text-muted);display:flex;align-items:center;gap:7px;cursor:pointer">
      <input type="checkbox" id="setDoneSound" /> Звуковой сигнал по окончании ответа
    </label>

    <div class="ctx-meter-wrap">
      <div class="ctx-meter-top">
        <span>Контекст диалога</span>
        <span id="ctxUsageLbl">0 / 8 192 (0%)</span>
      </div>
      <div class="hw-bar"><div class="hw-fill ok" id="ctxUsageBar" style="width:0%"></div></div>
      <button class="btn btn-sm" id="btnCompactCtx" style="justify-content:center">🗜 Сжать контекст сейчас</button>
    </div>

    <div class="slider-row">
      <div class="slider-head"><span>Температура (креативность)</span><span id="lblTempVal">авто</span></div>
      <input type="range" id="setTempRange" min="0" max="1.5" step="0.05" value="0.2" />
    </div>
    <div class="slider-row">
      <div class="slider-head"><span>Top-P (разнообразие)</span><span id="lblTopPVal">0.90</span></div>
      <input type="range" id="setTopPRange" min="0.1" max="1.0" step="0.05" value="0.9" />
    </div>
    <div class="slider-row">
      <div class="slider-head"><span>Штраф повторов (Repeat Penalty)</span><span id="lblRepPenVal">1.05</span></div>
      <input type="range" id="setRepPenRange" min="1.0" max="1.5" step="0.02" value="1.05" />
    </div>
    <button class="btn btn-sm" id="btnResetGenOpts" style="justify-content:center">↺ Сбросить параметры генерации</button>

    <div class="pop-div"></div>
    <div class="section-lbl">
      <span style="display:inline-flex;align-items:center;gap:5px">
        <svg class="menu-ico" style="width:13px;height:13px" viewBox="0 0 24 24"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>
        История правок (Undo)
      </span>
      <button class="btn btn-sm" id="dlUndoBtn" disabled>
        <svg class="menu-ico" style="width:13px;height:13px" viewBox="0 0 24 24"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>
        Откатить
      </button>
    </div>
    <div id="drawerUndoList" style="font-size:12px;color:var(--text-muted);display:flex;flex-direction:column;gap:4px"></div>

    <div class="pop-div"></div>
    <div class="section-lbl"><span>Поддержка проекта</span></div>
    <a class="btn donate-btn" id="dlDonate" href="https://www.donationalerts.com/r/torgovec_ah" target="_blank" rel="noopener noreferrer" title="Поддержать автора на DonationAlerts">
      <svg class="menu-ico" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
      <span>Поддержать автора</span>
      <span class="pop-sub" style="margin-left:auto">DonationAlerts ↗</span>
    </a>
  </div>
</aside>

<!-- RIGHT DRAWER (⊞ Visual File & Folder Explorer on PC) -->
<aside class="drawer right" id="drawerFiles">
  <div class="drawer-head">
    <span>Файлы компьютера</span>
    <button class="tb-icon" id="closeFiles">✕</button>
  </div>
  <div class="drawer-body">
    <div style="display:flex;flex-wrap:wrap;gap:5px">
      <button class="btn btn-sm" id="feDesktop">🖥 Рабочий стол</button>
      <button class="btn btn-sm" id="feDocs">📄 Документы</button>
      <button class="btn btn-sm" id="feDownloads">📥 Загрузки</button>
    </div>
    <div style="display:flex;gap:5px">
      <input class="input" id="fePathInput" placeholder="Путь к папке..." />
      <button class="btn btn-sm" id="feGoBtn">→</button>
    </div>
    <button class="btn btn-sm btn-primary" id="feSetWorkspace">✓ Сделать текущей рабочей папкой</button>
    <div id="feList" style="display:flex;flex-direction:column;gap:2px"></div>
  </div>
</aside>

<!-- RIGHT DRAWER (🌐 Live Browser Controller & Screenshot Preview) -->
<aside class="drawer right" id="drawerBrowser" style="width:390px">
  <div class="drawer-head">
    <span>🌐 Управление браузером</span>
    <button class="tb-icon" id="closeBrowser">✕</button>
  </div>
  <div class="drawer-body">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <span class="pill" id="brStatusPill">Не запущен</span>
      <div style="display:flex;align-items:center;gap:6px">
        <label style="font-size:11.5px;color:var(--text-muted);display:flex;align-items:center;gap:4px;cursor:pointer" title="Запускать без видимого окна">
          <input type="checkbox" id="brHeadlessChk" /> Фон
        </label>
        <button class="btn btn-sm btn-danger" id="brCloseBtn" style="display:none">Закрыть</button>
      </div>
    </div>

    <div style="display:flex;gap:5px">
      <input class="input" id="brUrlInput" placeholder="https://example.com или запрос..." />
      <button class="btn btn-sm btn-primary" id="brGoBtn">→</button>
    </div>

    <div style="display:flex;gap:5px;flex-wrap:wrap">
      <button class="btn btn-sm" id="brBackBtn" title="Назад">←</button>
      <button class="btn btn-sm" id="brFwdBtn" title="Вперёд">→</button>
      <button class="btn btn-sm" id="brReloadBtn" title="Обновить">↻</button>
      <button class="btn btn-sm" id="brShotBtn" title="Сделать скриншот страницы">📸 Скриншот</button>
      <button class="btn btn-sm" id="brAttachShotBtn" title="Прикрепить скриншот браузера в чат">📎 В чат</button>
    </div>

    <div class="browser-shot-box" id="brShotBox">
      <div style="font-size:12px;color:var(--text-soft);padding:18px;text-align:center">
        Откройте любой сайт или попросите ИИ в чате — например: «зайди на github.com и найди популярные проекты»
      </div>
    </div>

    <div class="section-lbl">
      <span>Вкладки браузера</span>
      <button class="btn btn-sm" id="brNewTabBtn">+ Вкладка</button>
    </div>
    <div id="brTabsList" style="display:flex;flex-direction:column;gap:3px"></div>

    <div style="font-size:11px;color:var(--text-soft);line-height:1.45;border-top:1px solid var(--border);padding-top:10px">
      ИИ умеет сам открывать сайты, искать в интернете, кликать, вводить текст, прокручивать страницы, переключать вкладки, загружать/скачивать файлы, выполнять JavaScript и делать скриншоты.
    </div>
  </div>
</aside>

<!-- RIGHT DRAWER (🎨 Local Uncensored Image Generation Studio) -->
<aside class="drawer right" id="drawerImagine" style="width:455px">
  <div class="drawer-head">
    <span>🎨 Генерация изображений</span>
    <div style="display:flex;gap:6px;align-items:center">
      <button class="btn btn-sm" id="igOpenLibBtn">+ Модели</button>
      <button class="tb-icon" id="closeImagine">✕</button>
    </div>
  </div>
  <div class="studio-tabs" style="padding:10px 14px 0">
    <button class="studio-tab active" data-ig-tab="gen">✨ Генерация</button>
    <button class="studio-tab" data-ig-tab="config">⚙️ Движок и Ресурсы</button>
  </div>
  <div class="drawer-body" style="padding-top:10px">
    <!-- TAB 1: GENERATION -->
    <div id="igPaneGen" style="display:flex;flex-direction:column;gap:10px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <span class="pill" id="igEnginePill">Проверка движка...</span>
        <button class="btn btn-sm" id="igOpenConfigQuickBtn">⚙️ Настроить ресурсы</button>
      </div>

      <div class="ig-hw-strip" id="igHwQuickStrip">
        <span id="igHwQuickText">Определение железа ПК...</span>
        <span class="ig-slider-val" id="igQuickEstText">—</span>
      </div>

      <!-- One-click engine installer when stable-diffusion.cpp is not yet installed -->
      <div id="igInstallBox" style="display:none;border:1px solid var(--border-strong);border-radius:10px;padding:10px;background:var(--bg);flex-direction:column;gap:8px">
        <div style="font-size:12px;color:var(--text);font-weight:600">Локальный движок не установлен</div>
        <div style="font-size:11.5px;color:var(--text-muted);line-height:1.4">
          Выберите сборку под вашу видеокарту (Vulkan — AMD/Intel/NVIDIA, CUDA 12 — NVIDIA, CPU — без видеодрайвера) или укажите Forge / ComfyUI во вкладке «⚙️ Движок и Ресурсы».
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-sm btn-primary" id="igInstallVulkan">🎮 Vulkan GPU</button>
          <button class="btn btn-sm" id="igInstallCudaQuick">🟢 CUDA 12 (NVIDIA)</button>
          <button class="btn btn-sm" id="igInstallCpu">🖥️ CPU (~19 МБ)</button>
        </div>
      </div>

      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Локальная модель (.safetensors / .gguf)</div>
        <select class="select" id="igModelSelect"></select>
      </div>

      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Промпт (описание изображения, лучше на англ.)</div>
        <textarea class="input" id="igPrompt" rows="3" placeholder="cinematic portrait of a cyberpunk samurai in neon rain, 8k, photorealistic, sharp focus" style="resize:vertical"></textarea>
      </div>

      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Негативный промпт (что исключить)</div>
        <input class="input" id="igNegPrompt" value="blurry, lowres, bad anatomy, worst quality, watermark, deformed" />
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
        <div>
          <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Размер</div>
          <select class="select" id="igSize">
            <option value="512x512" selected>512×512</option>
            <option value="512x768">512×768</option>
            <option value="768x512">768×512</option>
            <option value="768x768">768×768</option>
            <option value="1024x1024">1024×1024</option>
            <option value="832x1216">832×1216</option>
          </select>
        </div>
        <div>
          <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Шаги</div>
          <input class="input" id="igSteps" type="number" min="1" max="80" value="20" />
        </div>
        <div>
          <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">CFG</div>
          <input class="input" id="igCfg" type="number" step="0.5" min="1" max="20" value="7" title="CFG Scale" />
        </div>
      </div>

      <div style="display:flex;gap:6px;align-items:center">
        <input class="input" id="igSeed" type="number" value="-1" placeholder="Seed (-1 = случайный)" style="max-width:130px" title="Seed (-1 = случайный)" />
        <button class="btn btn-primary" id="igGenBtn" style="flex:1">✨ Сгенерировать</button>
      </div>

      <div id="igProgWrap" style="display:none;flex-direction:column;gap:5px">
        <div style="font-size:11.5px;color:var(--text-muted)" id="igProgTxt">Генерация...</div>
        <div class="progress-track"><div class="progress-fill" id="igProgBar"></div></div>
      </div>

      <div class="ig-err-helper" id="igErrorHelper">
        <div style="font-weight:600;color:var(--danger)" id="igErrTitle">Ошибка генерации</div>
        <div id="igErrMsg" style="color:var(--text)"></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-sm btn-primary" id="igFixLowVramBtn">🛡️ Эконом VRAM (Offload + Q8)</button>
          <button class="btn btn-sm" id="igFixCpuBtn">🖥️ На CPU</button>
          <button class="btn btn-sm" id="igFixConfigBtn">⚙️ Настройки</button>
        </div>
      </div>

      <div class="section-lbl">
        <span>Галерея (<span id="igCount">0</span>)</span>
        <div style="display:flex;gap:4px">
          <button class="btn btn-sm btn-danger" id="igClearBtn" style="display:none" title="Удалить все сгенерированные изображения">🗑 Очистить</button>
          <button class="btn btn-sm" id="igRefreshBtn" title="Обновить галерею">↻</button>
        </div>
      </div>
      <div class="ig-gallery" id="igGallery"></div>
    </div>

    <!-- TAB 2: HARDWARE, BACKEND & RESOURCE SLIDERS -->
    <div id="igPaneConfig" style="display:none;flex-direction:column;gap:10px">
      <!-- Auto-detected PC hardware card -->
      <div class="ig-hw-box" id="igHwCard">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <span style="font-weight:600;font-size:12.5px">💻 Характеристики вашего ПК</span>
          <div style="display:flex;gap:4px">
            <button class="btn btn-sm" id="igHwRescanBtn" title="Повторно просканировать CPU, RAM и GPU">↻</button>
            <button class="btn btn-sm btn-primary" id="igAutoTuneBtn">✨ Автонастройка</button>
          </div>
        </div>
        <div id="igHwDetails" style="color:var(--text-muted);line-height:1.5">Определение процессора, ОЗУ и видеокарт...</div>
        <div id="igHwRecBadge" style="color:var(--accent);font-size:11.5px"></div>
      </div>

      <!-- Backend / Generation Engine selector -->
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">🔧 Чем генерировать изображения (движок)</div>
        <select class="select" id="igBackendSelect">
          <option value="auto">⚡ Автовыбор (под ваш ПК)</option>
          <option value="cloud_auto">☁️ Бесплатное Облако (Авто-Failover: Cloudflare → Pollinations → AI Horde → ПК)</option>
          <option value="cloudflare_img">⚡ Cloudflare Workers AI (FLUX.1-schnell · 10K Free Neurons/день)</option>
          <option value="pollinations">🌸 Pollinations.AI (Бесплатное облако · Flux)</option>
          <option value="aihorde">🌐 AI Horde GPU (Бесплатное облако · Без ключа)</option>
          <option value="vulkan">🎮 Vulkan GPU (AMD / Intel / NVIDIA)</option>
          <option value="cuda12">🟢 CUDA 12 GPU (NVIDIA — быстрее и стабильнее)</option>
          <option value="rocm">🔴 ROCm GPU (AMD)</option>
          <option value="cpu">🖥️ CPU (Процессор — без видеодрайвера)</option>
          <option value="a1111">🌐 WebUI Forge / Automatic1111 (API)</option>
          <option value="comfyui">🧩 ComfyUI (API)</option>
          <option value="openai_api">🔌 Внешний / Локальный OpenAI Image API</option>
        </select>
      </div>

      <!-- GPU Device selector -->
      <div id="igGpuSelectRow">
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">🎯 Видеокарта (если их несколько — выберите дискретную!)</div>
        <select class="select" id="igGpuSelect"><option value="0">GPU 0 (авто)</option></select>
      </div>

      <!-- External API URLs -->
      <div id="igExternalUrlBox" style="display:none;flex-direction:column;gap:8px;padding:9px 10px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2)">
        <div id="igA1111UrlWrap" style="display:none">
          <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">URL WebUI Forge / Automatic1111 (запущен с --api)</div>
          <input class="input" id="igA1111Url" value="http://127.0.0.1:7860" placeholder="http://127.0.0.1:7860" />
        </div>
        <div id="igComfyUrlWrap" style="display:none">
          <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">URL ComfyUI</div>
          <input class="input" id="igComfyUrl" value="http://127.0.0.1:8188" placeholder="http://127.0.0.1:8188" />
        </div>
        <div id="igOpenaiUrlWrap" style="display:none;flex-direction:column;gap:6px">
          <div style="font-size:11px;color:var(--text-soft)">URL OpenAI-совместимого Image API</div>
          <input class="input" id="igOpenaiUrl" value="http://127.0.0.1:8080/v1/images/generations" placeholder="http://127.0.0.1:8080/v1/images/generations" />
          <input class="input" id="igOpenaiModel" placeholder="Имя модели (необязательно)" />
          <input class="input" id="igOpenaiKey" type="password" placeholder="API-ключ Bearer (необязательно)" />
        </div>
        <div id="igCloudImgWrap" style="display:none;flex-direction:column;gap:6px">
          <div style="font-size:11px;color:var(--text-soft)">☁️ Бесплатные облачные фото-серверы (автопереключение на заведомо рабочий!)</div>
          <input class="input" id="igCfAccountId" placeholder="Cloudflare Account ID (для FLUX.1-schnell — 10K Free Neurons/день)" />
          <input class="input" id="igCfToken" type="password" placeholder="Cloudflare API Token (необязательно)" />
          <input class="input" id="igCfModel" value="@cf/black-forest-labs/flux-1-schnell" placeholder="@cf/black-forest-labs/flux-1-schnell" />
          <input class="input" id="igPollinationsModel" value="flux" placeholder="Модель Pollinations (напр. flux, turbo)" />
          <input class="input" id="igPollinationsKey" type="password" placeholder="Pollinations sk_ ключ (необязательно — enter.pollinations.ai)" />
          <input class="input" id="igAihordeKey" value="0000000000" placeholder="AI Horde ключ (0000000000 — бесплатный анонимный)" />
        </div>
      </div>

      <!-- 1-click engine installers (all 4 coexist!) -->
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:4px">📦 Встроенные движки (можно установить несколько и переключать)</div>
        <div class="ig-variant-grid">
          <button class="ig-variant-btn" id="igInstallVarVulkan" data-install-variant="vulkan">
            <strong>🎮 Vulkan GPU</strong>
            <span style="font-size:11px;color:var(--text-muted)" id="igVarStatusVulkan">Проверка...</span>
          </button>
          <button class="ig-variant-btn" id="igInstallVarCuda" data-install-variant="cuda12">
            <strong>🟢 CUDA 12 (NVIDIA)</strong>
            <span style="font-size:11px;color:var(--text-muted)" id="igVarStatusCuda">Проверка...</span>
          </button>
          <button class="ig-variant-btn" id="igInstallVarCpu" data-install-variant="cpu">
            <strong>🖥️ CPU (Процессор)</strong>
            <span style="font-size:11px;color:var(--text-muted)" id="igVarStatusCpu">Проверка...</span>
          </button>
          <button class="ig-variant-btn" id="igInstallVarRocm" data-install-variant="rocm">
            <strong>🔴 ROCm (AMD)</strong>
            <span style="font-size:11px;color:var(--text-muted)" id="igVarStatusRocm">Проверка...</span>
          </button>
        </div>
      </div>

      <div id="igCfgProgWrap" style="display:none;flex-direction:column;gap:5px">
        <div style="font-size:11.5px;color:var(--text-muted)" id="igCfgProgTxt">Установка...</div>
        <div class="progress-track"><div class="progress-fill" id="igCfgProgBar"></div></div>
      </div>

      <!-- Quick Resource Presets -->
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:4px">⚡ Быстрые профили нагрузки</div>
        <div class="ig-preset-bar">
          <button class="btn btn-sm" data-ig-preset="safe">🛡 Эконом</button>
          <button class="btn btn-sm" data-ig-preset="balanced">⚖️ Баланс</button>
          <button class="btn btn-sm" data-ig-preset="max">🚀 Макс.</button>
          <button class="btn btn-sm" data-ig-preset="cpu">🖥️ CPU</button>
        </div>
      </div>

      <!-- Interactive Resource Sliders -->
      <div class="ig-slider-row">
        <div class="ig-slider-head">
          <span>🎮 Лимит GPU / Видеопамять (VRAM)</span>
          <span class="ig-slider-val" id="igVramVal">70%</span>
        </div>
        <input type="range" id="igVramSlider" min="0" max="100" step="5" value="70" />
        <div style="font-size:11px;color:var(--text-muted)" id="igVramHint">0% = только CPU · ≤45% = выгрузка в RAM + Q8 · &gt;75% = макс. скорость GPU</div>
      </div>

      <div class="ig-slider-row">
        <div class="ig-slider-head">
          <span>🧮 Потоки процессора (CPU)</span>
          <span class="ig-slider-val" id="igCpuVal">4 / 8</span>
        </div>
        <input type="range" id="igCpuSlider" min="1" max="16" step="1" value="4" />
      </div>

      <div class="ig-slider-row">
        <div class="ig-slider-head">
          <span>🧠 Бюджет оперативной памяти (RAM)</span>
          <span class="ig-slider-val" id="igRamVal">70%</span>
        </div>
        <input type="range" id="igRamSlider" min="20" max="95" step="5" value="70" />
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
        <div>
          <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Сжатие весов (RAM/VRAM)</div>
          <select class="select" id="igQuantSelect">
            <option value="auto">Авто (по ползунку)</option>
            <option value="f16">FP16 (оригинал)</option>
            <option value="q8_0">Q8_0 (−42% памяти)</option>
            <option value="q5_0">Q5_0 (−56% памяти)</option>
            <option value="q4_k">Q4_K (−64% памяти)</option>
          </select>
        </div>
        <div>
          <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Семплер</div>
          <select class="select" id="igSamplerSelect">
            <option value="euler_a">Euler a (универсал)</option>
            <option value="euler">Euler</option>
            <option value="dpm++2m">DPM++ 2M</option>
            <option value="dpm++2s_a">DPM++ 2S a</option>
            <option value="lcm">LCM (быстрый)</option>
            <option value="heun">Heun</option>
          </select>
        </div>
      </div>

      <!-- Live Real-time Resource Forecast -->
      <div class="ig-est-box" id="igEstBox">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span style="font-weight:600">📊 Прогноз потребления</span>
          <span class="ig-slider-val" id="igEstNumbers">VRAM ~— · RAM ~—</span>
        </div>
        <div style="color:var(--text-muted)" id="igEstFlags">Активные оптимизации: Flash Attention, VAE Tiling</div>
        <div id="igEstWarn" style="color:var(--warning);display:none"></div>
      </div>

      <!-- Advanced memory & stability switches -->
      <details style="border:1px solid var(--border);border-radius:10px;padding:8px 10px;background:var(--surface-2)">
        <summary style="cursor:pointer;font-size:12px;font-weight:500">🛡️ Тонкие флаги стабильности и памяти</summary>
        <div style="display:flex;flex-direction:column;gap:7px;margin-top:8px;font-size:12px">
          <label style="display:flex;align-items:center;gap:7px;cursor:pointer">
            <input type="checkbox" id="igFlagFa" checked />
            <span>Flash Attention (<code>--diffusion-fa</code>) — в 2–4× меньше буфер VRAM</span>
          </label>
          <label style="display:flex;align-items:center;gap:7px;cursor:pointer">
            <input type="checkbox" id="igFlagTiling" checked />
            <span>VAE Tiling (<code>--vae-tiling</code>) — декодирование плитками</span>
          </label>
          <label style="display:flex;align-items:center;gap:7px;cursor:pointer">
            <input type="checkbox" id="igFlagUnloadOllama" checked />
            <span>Выгружать LLM Ollama из VRAM перед генерацией</span>
          </label>
          <label style="display:flex;align-items:center;gap:7px;cursor:pointer">
            <input type="checkbox" id="igFlagAutoFallback" checked />
            <span>Авто-спасение при вылете (эконом VRAM → CPU)</span>
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:2px">
            <div>
              <div style="font-size:10.5px;color:var(--text-soft);margin-bottom:2px">Offload в RAM</div>
              <select class="select" id="igFlagOffload">
                <option value="auto">Авто</option>
                <option value="on">Вкл</option>
                <option value="off">Выкл</option>
              </select>
            </div>
            <div>
              <div style="font-size:10.5px;color:var(--text-soft);margin-bottom:2px">CLIP на CPU</div>
              <select class="select" id="igFlagClipCpu">
                <option value="auto">Авто</option>
                <option value="on">Вкл</option>
                <option value="off">Выкл</option>
              </select>
            </div>
            <div>
              <div style="font-size:10.5px;color:var(--text-soft);margin-bottom:2px">VAE на CPU</div>
              <select class="select" id="igFlagVaeCpu">
                <option value="auto">Авто</option>
                <option value="on">Вкл</option>
                <option value="off">Выкл</option>
              </select>
            </div>
          </div>
        </div>
      </details>

      <div style="display:flex;gap:8px">
        <button class="btn btn-primary" id="igSaveConfigBtn" style="flex:1">💾 Сохранить и вернуться к генерации</button>
      </div>
    </div>
  </div>
</aside>

<!-- RIGHT DRAWER (GitHub Repositories & Full Project Control) -->
<aside class="drawer right" id="drawerGithub" style="width:440px">
  <div class="drawer-head">
    <span>🐙 GitHub проекты</span>
    <div style="display:flex;align-items:center;gap:6px">
      <button class="btn btn-sm" id="ghRefreshAll" title="Обновить статус">↻</button>
      <button class="tb-icon" id="closeGithub">✕</button>
    </div>
  </div>
  <div class="drawer-body">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <span class="pill" id="ghAccPill">Проверка GitHub...</span>
      <button class="btn btn-sm btn-danger" id="ghLogoutBtn" style="display:none">Выйти</button>
    </div>

    <div id="ghMsgBar" style="display:none;font-size:12px;padding:7px 9px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border-strong)"></div>

    <!-- 4 tabs: Projects, Git, PR & Issues, Actions -->
    <div class="gh-tabs" id="ghTabs">
      <button class="gh-tab active" data-gh-tab="projects">Проекты</button>
      <button class="gh-tab" data-gh-tab="git">Git</button>
      <button class="gh-tab" data-gh-tab="pr">PR & Issues</button>
      <button class="gh-tab" data-gh-tab="actions">Actions</button>
    </div>

    <!-- TAB 1: PROJECTS & ACCOUNT -->
    <div class="gh-pane active" id="ghPane-projects">
      <!-- Auth box when not authenticated -->
      <div id="ghAuthBox" class="gh-card" style="gap:7px">
        <div style="font-size:12.5px;font-weight:600">Подключить аккаунт GitHub</div>
        <div style="font-size:11.5px;color:var(--text-muted);line-height:1.4">
          Вставьте Personal Access Token (<code>repo</code>) — он хранится локально и <b>не попадает</b> в <code>.git/config</code>, либо подхватите авторизацию из <code>gh</code> CLI.
        </div>
        <div style="display:flex;gap:5px">
          <input class="input" id="ghTokenInput" type="password" placeholder="ghp_... или github_pat_..." />
          <button class="btn btn-sm btn-primary" id="ghAuthBtn">Войти</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn btn-sm" id="ghCliAuthBtn">⚡ Подхватить из gh CLI</button>
          <a class="btn btn-sm" style="text-decoration:none" href="https://github.com/settings/tokens/new?scopes=repo,workflow&description=OllamaCode" target="_blank" rel="noopener noreferrer">Создать токен ↗</a>
        </div>
      </div>

      <!-- Direct clone / connect any owner/repo or URL -->
      <div class="section-lbl"><span>Подключить любой репозиторий</span></div>
      <div style="display:flex;gap:5px">
        <input class="input" id="ghCloneInput" placeholder="owner/repo или https://github.com/..." />
        <button class="btn btn-sm btn-primary" id="ghCloneBtn">Подключить</button>
      </div>

      <!-- Connected local projects -->
      <div class="section-lbl"><span>Подключённые проекты (<span id="ghConnCount">0</span>)</span></div>
      <div id="ghConnectedList" style="display:flex;flex-direction:column;gap:6px"></div>

      <!-- Account repos + Create new repo -->
      <div id="ghMyReposWrap" style="display:none;flex-direction:column;gap:7px">
        <div class="section-lbl">
          <span>Мои репозитории GitHub</span>
          <button class="btn btn-sm" id="ghToggleCreateRepo">+ Новый репо</button>
        </div>

        <div id="ghCreateRepoForm" class="gh-card" style="display:none;gap:6px">
          <input class="input" id="ghNewRepoName" placeholder="Имя репозитория (напр.: my-project)" />
          <input class="input" id="ghNewRepoDesc" placeholder="Описание (необязательно)" />
          <label style="font-size:12px;color:var(--text-muted);display:flex;align-items:center;gap:6px;cursor:pointer">
            <input type="checkbox" id="ghNewRepoPrivate" checked /> Приватный репозиторий
          </label>
          <button class="btn btn-sm btn-primary" id="ghCreateRepoBtn">Создать и подключить</button>
        </div>

        <input class="input" id="ghRepoSearch" placeholder="Фильтр репозиториев..." />
        <div id="ghReposList" style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto"></div>
      </div>
    </div>

    <!-- TAB 2: LOCAL GIT CONTROL -->
    <div class="gh-pane" id="ghPane-git">
      <div id="ghNoGitBox" class="gh-card" style="display:none;font-size:12px;color:var(--text-muted)">
        Текущая рабочая папка не является Git-репозиторием. Подключите репозиторий во вкладке «Проекты» или откройте папку с проектом.
      </div>

      <div id="ghGitControls" style="display:flex;flex-direction:column;gap:9px">
        <div class="gh-card">
          <div class="gh-card-row">
            <strong id="ghActiveRepoName" style="font-size:13px">—</strong>
            <span class="pill blue" id="ghSyncPill">0↑ 0↓</span>
          </div>
          <div style="font-size:11px;color:var(--text-soft);word-break:break-all" id="ghActiveRepoPath"></div>
        </div>

        <!-- Branches -->
        <div style="display:grid;grid-template-columns:1fr auto;gap:5px">
          <select class="select" id="ghBranchSelect"></select>
          <button class="btn btn-sm" id="ghToggleNewBranch">+ Ветка</button>
        </div>
        <div id="ghNewBranchRow" style="display:none;gap:5px">
          <input class="input" id="ghNewBranchInput" placeholder="Имя новой ветки (напр.: feat/auth)" />
          <button class="btn btn-sm btn-primary" id="ghCreateBranchBtn">Создать</button>
        </div>

        <!-- Pull / Push / Diff -->
        <div style="display:flex;gap:5px;flex-wrap:wrap">
          <button class="btn btn-sm" id="ghPullBtn">↓ Pull</button>
          <button class="btn btn-sm btn-primary" id="ghPushBtn">↑ Push</button>
          <button class="btn btn-sm" id="ghDiffBtn">± Показать Diff</button>
        </div>

        <pre class="gh-diff-pre" id="ghDiffOut" style="display:none"></pre>

        <!-- Changed files & Commit -->
        <div class="section-lbl"><span>Изменения (<span id="ghChangesCount">0</span>)</span></div>
        <div id="ghFilesList" style="display:flex;flex-direction:column;gap:3px;max-height:150px;overflow-y:auto"></div>

        <input class="input" id="ghCommitMsg" placeholder="Сообщение коммита (напр.: feat: add dashboard)" />
        <div style="display:flex;gap:6px">
          <button class="btn btn-sm" id="ghCommitBtn" style="flex:1">✓ Commit</button>
          <button class="btn btn-sm btn-primary" id="ghCommitPushBtn" style="flex:1">↑ Commit & Push</button>
        </div>

        <div class="section-lbl"><span>Последние коммиты</span></div>
        <div id="ghCommitsList" style="display:flex;flex-direction:column;gap:5px"></div>
      </div>
    </div>

    <!-- TAB 3: PULL REQUESTS & ISSUES -->
    <div class="gh-pane" id="ghPane-pr">
      <div class="section-lbl">
        <span>Pull Requests</span>
        <button class="btn btn-sm" id="ghToggleNewPr">+ Создать PR</button>
      </div>
      <div id="ghNewPrForm" class="gh-card" style="display:none;gap:6px">
        <input class="input" id="ghPrTitle" placeholder="Заголовок Pull Request" />
        <input class="input" id="ghPrBase" value="main" placeholder="Целевая ветка (base, напр. main)" />
        <textarea class="input" id="ghPrBody" rows="2" placeholder="Описание изменений..."></textarea>
        <button class="btn btn-sm btn-primary" id="ghCreatePrBtn">Создать Pull Request</button>
      </div>
      <div id="ghPrList" style="display:flex;flex-direction:column;gap:6px"></div>

      <div class="pop-div"></div>
      <div class="section-lbl">
        <span>Issues (Задачи)</span>
        <button class="btn btn-sm" id="ghToggleNewIssue">+ Новая Issue</button>
      </div>
      <div id="ghNewIssueForm" class="gh-card" style="display:none;gap:6px">
        <input class="input" id="ghIssueTitle" placeholder="Заголовок задачи (Issue)" />
        <textarea class="input" id="ghIssueBody" rows="2" placeholder="Подробности..."></textarea>
        <button class="btn btn-sm btn-primary" id="ghCreateIssueBtn">Создать Issue</button>
      </div>
      <div id="ghIssuesList" style="display:flex;flex-direction:column;gap:6px"></div>
    </div>

    <!-- TAB 4: GITHUB ACTIONS CI -->
    <div class="gh-pane" id="ghPane-actions">
      <div class="section-lbl">
        <span>GitHub Actions (CI / Сборки)</span>
        <button class="btn btn-sm" id="ghReloadDetailsBtn">↻</button>
      </div>
      <div id="ghRunsList" style="display:flex;flex-direction:column;gap:6px"></div>
    </div>
  </div>
</aside>

<!-- RIGHT DRAWER (J.A.R.V.I.S. Voice Settings & Offline Whisper STT) -->
<aside class="drawer right" id="drawerVoice" style="width:410px">
  <div class="drawer-head">
    <span>🎙 Настройки голоса J.A.R.V.I.S.</span>
    <button class="tb-icon" id="closeVoice">✕</button>
  </div>
  <div class="drawer-body">
    <div id="vcMsgBar" style="display:none;font-size:12px;padding:7px 9px;border-radius:8px;background:var(--surface-2);border:1px solid var(--border-strong)"></div>

    <div>
      <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Режим прослушивания</div>
      <select class="select" id="vcMode">
        <option value="jarvis">⚡ Живой диалог (Hands-Free — говорит и сразу слушает)</option>
        <option value="wake">🎯 По кодовому слову («Джарвис, ...»)</option>
        <option value="ptt">🎙 Нажать и говорить (Push-to-Talk / Пробел)</option>
      </select>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Имя ассистента</div>
        <input class="input" id="vcName" value="Джарвис" />
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Обращение к вам</div>
        <input class="input" id="vcAddress" value="сэр" placeholder="сэр / (пусто)" />
      </div>
    </div>

    <div>
      <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Кодовые слова активации (через запятую)</div>
      <input class="input" id="vcWakeWords" value="джарвис, джарвиз, jarvis, эй джарвис" />
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Язык речи</div>
        <select class="select" id="vcLang">
          <option value="ru-RU">Русский (ru-RU)</option>
          <option value="en-US">English (en-US)</option>
          <option value="en-GB">English UK (en-GB)</option>
          <option value="uk-UA">Українська (uk-UA)</option>
        </select>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Движок озвучки (TTS)</div>
        <select class="select" id="vcTtsEngine">
          <option value="browser">Голоса браузера / Edge Natural</option>
          <option value="system">Системный оффлайн (Windows SAPI)</option>
        </select>
      </div>
    </div>

    <div>
      <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Голос Джарвиса</div>
      <div style="display:flex;gap:5px">
        <select class="select" id="vcVoiceSelect" style="flex:1"></select>
        <button class="btn btn-sm" id="vcTestBtn" title="Прослушать голос">🔊 Тест</button>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:2px">Скорость речи: <b id="vcRateVal">1.06</b>x</div>
        <input type="range" id="vcRate" min="0.7" max="1.6" step="0.02" value="1.06" style="width:100%" />
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:2px">Тембр (баритон): <b id="vcPitchVal">0.94</b></div>
        <input type="range" id="vcPitch" min="0.6" max="1.35" step="0.02" value="0.94" style="width:100%" />
      </div>
    </div>

    <div style="display:flex;flex-direction:column;gap:5px;font-size:12.5px;color:var(--text-muted)">
      <label style="display:flex;align-items:center;gap:7px;cursor:pointer"><input type="checkbox" id="vcPersona" checked /> Стиль Джарвиса (лаконичные живые ответы вслух)</label>
      <label style="display:flex;align-items:center;gap:7px;cursor:pointer"><input type="checkbox" id="vcAutoListen" checked /> Автоматически слушать дальше после ответа</label>
      <label style="display:flex;align-items:center;gap:7px;cursor:pointer"><input type="checkbox" id="vcBargeIn" checked /> Перебивание голосом / кликом (Barge-In)</label>
      <label style="display:flex;align-items:center;gap:7px;cursor:pointer"><input type="checkbox" id="vcSoundFx" checked /> Футуристические звуковые эффекты HUD</label>
    </div>

    <div class="pop-div"></div>
    <div class="section-lbl"><span>Распознавание речи (STT)</span></div>
    <div>
      <select class="select" id="vcSttEngine">
        <option value="browser">Встроенное (Web Speech API — мгновенно)</option>
        <option value="whisper">Локальный оффлайн whisper.cpp (без интернета)</option>
      </select>
    </div>

    <div class="gh-card" style="gap:6px">
      <div class="gh-card-row">
        <span style="font-size:12px;font-weight:600">Оффлайн движок whisper.cpp</span>
        <span class="pill" id="vcWhisperPill">Проверка...</span>
      </div>
      <div style="display:flex;gap:5px;flex-wrap:wrap">
        <button class="btn btn-sm btn-primary" id="vcInstallWhisperBtn">⬇ Установить whisper.cpp</button>
        <select class="select" id="vcWhisperModelSel" style="flex:1;min-width:130px"></select>
        <button class="btn btn-sm" id="vcDlWhisperModelBtn">⬇ Модель</button>
      </div>
      <div id="vcWhisperProgWrap" style="display:none;flex-direction:column;gap:4px">
        <div style="font-size:11px;color:var(--text-muted)" id="vcWhisperProgTxt">Загрузка...</div>
        <div class="progress-track"><div class="progress-fill" id="vcWhisperProgBar"></div></div>
      </div>
    </div>

    <button class="btn btn-primary" id="vcSaveBtn">✓ Сохранить настройки голоса</button>
  </div>
</aside>

<!-- FULLSCREEN HOLOGRAPHIC J.A.R.V.I.S. VOICE HUD -->
<div class="jarvis-overlay" id="jarvisOverlay">
  <div class="jarvis-top">
    <div class="jarvis-brand">
      <span class="jarvis-dot" id="jarvisDot"></span>
      <span id="jarvisBrandName">J.A.R.V.I.S.</span>
      <span style="font-size:11px;opacity:.6;letter-spacing:1px" id="jarvisModelLbl"></span>
    </div>
    <div style="display:flex;gap:6px">
      <button class="btn btn-sm" id="jarvisOpenSettings" style="background:rgba(15,23,42,.7);border-color:rgba(125,211,252,.28);color:#bae6fd">⚙ Настройки</button>
      <button class="btn btn-sm" id="jarvisCloseBtn" style="background:rgba(15,23,42,.7);border-color:rgba(125,211,252,.28);color:#bae6fd">✕ В чат</button>
    </div>
  </div>

  <div class="jarvis-center">
    <div class="jarvis-orb-wrap" id="jarvisOrbWrap" title="Нажмите, чтобы говорить или перебить Джарвиса (Пробел)">
      <canvas id="jarvisCanvas" width="520" height="520"></canvas>
    </div>
    <div class="jarvis-state-lbl" id="jarvisStateLbl">ГОТОВ К ДИАЛОГУ</div>
    <div class="jarvis-transcript" id="jarvisTranscript">Нажмите на сферу или скажите «Джарвис», чтобы начать разговор...</div>
    <div class="jarvis-sub" id="jarvisSub">Поддерживаются любые команды: файлы ПК, браузер, GitHub, код и генерация фото</div>
  </div>

  <div style="display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;max-width:760px">
    <div class="jarvis-modes" id="jarvisModeBar">
      <button class="jarvis-mode-btn active" data-jmode="jarvis">⚡ Живой диалог</button>
      <button class="jarvis-mode-btn" data-jmode="wake">🎯 По слову «Джарвис»</button>
      <button class="jarvis-mode-btn" data-jmode="ptt">🎙 Нажать и говорить</button>
    </div>
    <div class="jarvis-controls">
      <button class="btn btn-sm btn-primary" id="jarvisTalkBtn">🎙 Начать слушать</button>
      <button class="btn btn-sm" id="jarvisStopSpeakBtn" style="background:rgba(15,23,42,.7);border-color:rgba(125,211,252,.28);color:#bae6fd">🔇 Прервать речь</button>
      <button class="btn btn-sm btn-danger" id="jarvisStopAllBtn">■ Выключить микрофон</button>
    </div>
  </div>
</div>

<!-- DRAG & DROP OVERLAY -->
<div class="drop-overlay" id="dropOverlay">
  <div class="drop-inner">
    <div style="font-size:38px;margin-bottom:8px">📎</div>
    <div style="font-size:18px;font-weight:700;margin-bottom:4px">Отпустите файлы, чтобы прикрепить</div>
    <div style="font-size:13px;color:var(--text-muted)">Изображения (PNG, JPG, WebP), PDF, Word, Excel, PowerPoint, ZIP, код и любые другие файлы</div>
  </div>
</div>

<!-- COMMAND PALETTE (🔍 / Ctrl+K) -->
<div class="modal-bg" id="paletteModal">
  <div class="modal palette">
    <input class="input" id="paletteInput" placeholder="Поиск команд, сессий, моделей..." style="font-size:14px;padding:10px 12px" />
    <div class="palette-list" id="paletteList"></div>
  </div>
</div>

<!-- PERMISSION MODAL -->
<div class="modal-bg" id="permModal">
  <div class="modal">
    <h2>Доступ к файлам и системе ПК</h2>
    <p>Выберите, что OllamaCode может делать на компьютере. Все изменения файлов автоматически сохраняют бэкап для отката.</p>
    <div id="permCards" style="display:flex;flex-direction:column;gap:8px">
      <button class="perm-card sel" data-mode="full-computer">
        <span style="font-size:18px">🟢</span>
        <div>
          <div class="perm-t">Полный доступ к файлам и системе ПК <span class="pill green">Рекомендуется</span></div>
          <div class="perm-d">Создание, редактирование, перемещение и удаление любых файлов/папок (Рабочий стол, диски, проекты) и запуск команд.</div>
        </div>
      </button>
      <button class="perm-card" data-mode="workspace-auto">
        <span style="font-size:18px">📁</span>
        <div>
          <div class="perm-t">Только рабочая папка</div>
          <div class="perm-d">Автоматическая работа внутри выбранной папки; выход за её пределы и команды — по подтверждению.</div>
        </div>
      </button>
      <button class="perm-card" data-mode="ask-each">
        <span style="font-size:18px">🛡</span>
        <div>
          <div class="perm-t">Спрашивать перед каждым действием</div>
          <div class="perm-d">Перед любой правкой файла или командой покажет diff и запрос подтверждения.</div>
        </div>
      </button>
      <button class="perm-card" data-mode="read-only">
        <span style="font-size:18px">👀</span>
        <div>
          <div class="perm-t">Только чат и чтение</div>
          <div class="perm-d">Без создания и изменения файлов.</div>
        </div>
      </button>
    </div>
    <div>
      <div style="font-size:11.5px;color:var(--text-muted);margin-bottom:5px">Рабочая папка по умолчанию:</div>
      <input class="input" id="permDirInput" />
      <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
        <button class="btn btn-sm" id="pmDesk">🖥 Рабочий стол</button>
        <button class="btn btn-sm" id="pmDocs">📄 Документы</button>
        <button class="btn btn-sm" id="pmDown">📥 Загрузки</button>
      </div>
    </div>
    <div style="display:flex;justify-content:flex-end;gap:8px">
      <button class="btn btn-primary" id="btnSavePerm" style="padding:9px 20px">Продолжить →</button>
    </div>
  </div>
</div>

<!-- RUNTIME APPROVAL MODAL -->
<div class="modal-bg" id="approvalModal">
  <div class="modal">
    <h2 id="appTitle">Подтвердите действие</h2>
    <p id="appSummary" style="color:var(--text);font-weight:600"></p>
    <p id="appReason"></p>
    <div id="appExtra"></div>
    <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap">
      <button class="btn btn-danger" id="appDeny">Отклонить</button>
      <button class="btn" id="appAlways">Разрешить всегда в сессии</button>
      <button class="btn btn-success" id="appYes">✓ Разрешить</button>
    </div>
  </div>
</div>

<!-- MODEL LIBRARY MODAL (↓ button — Large LLM + Abliterated + Uncensored Image Gen Library) -->
<div class="modal-bg" id="pullModal">
  <div class="modal lib-modal">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
      <div>
        <h2>Библиотека ИИ-моделей</h2>
        <p style="margin-top:2px">Большой каталог локальных моделей: <strong>Abliterated / без цензуры</strong>, код, чат, Vision и <strong>генерация изображений без цензуры</strong>.</p>
      </div>
      <button class="tb-icon" id="closePullTop" title="Закрыть">✕</button>
    </div>

    <div style="display:flex;gap:7px;align-items:center">
      <input class="input" id="libSearchInp" placeholder="Поиск: abliterated, dolphin, qwen3, gemma4, vision, 7b, realvis, dreamshaper..." />
    </div>

    <div class="cat-bar" id="libCatBar"></div>

    <!-- Image Gen Engine quick bar (visible on 'imagegen' tab) -->
    <div id="libIgBar" style="display:none;border:1px solid var(--border-strong);border-radius:10px;padding:9px 11px;background:var(--bg);align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <div style="font-size:12px;color:var(--text-muted)">
        <strong style="color:var(--text)" id="libIgEngineTxt">Движок генерации фото:</strong>
        <span id="libIgEngineSub">проверка...</span>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm btn-primary" id="libIgInstallVulkan">⬇ Установить движок (Vulkan GPU)</button>
        <button class="btn btn-sm" id="libIgInstallCpu">CPU</button>
        <button class="btn btn-sm" id="libIgOpenStudio">🎨 Открыть студию</button>
      </div>
    </div>

    <div id="recModelsList" class="lib-list"></div>

    <div style="display:flex;gap:7px">
      <input class="input" id="pullCustomInp" placeholder="Свой тег Ollama или hf.co/... (напр.: huihui_ai/qwen3-abliterated:8b)" />
      <button class="btn btn-primary" id="btnPullCustom">Скачать</button>
    </div>

    <div id="pullProgWrap" style="display:none;flex-direction:column;gap:5px">
      <div style="font-size:12px;color:var(--text-muted)" id="pullProgTxt">Загрузка...</div>
      <div class="progress-track"><div class="progress-fill" id="pullProgBar"></div></div>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
      <span style="font-size:11.5px;color:var(--text-soft)" id="libCountHint"></span>
      <button class="btn" id="closePull">Закрыть</button>
    </div>
  </div>
</div>

<!-- BENCHMARK MODAL -->
<div class="modal-bg" id="benchModal">
  <div class="modal">
    <h2>⚡ Тест скорости модели</h2>
    <p id="benchSub">Измеряем скорость генерации...</p>
    <div id="benchBody"></div>
    <div style="display:flex;justify-content:flex-end">
      <button class="btn" id="closeBench">Закрыть</button>
    </div>
  </div>
</div>

<!-- IMAGE LIGHTBOX -->
<div class="modal-bg lightbox" id="lightboxModal" style="flex-direction:column;gap:12px">
  <img id="lightboxImg" src="" alt="" />
  <div id="lightboxActions" style="display:flex;gap:8px;align-items:center">
    <button class="btn btn-sm btn-danger" id="lightboxDelBtn" style="display:none">🗑 Удалить картинку</button>
    <button class="btn btn-sm" id="lightboxCloseBtn">✕ Закрыть</button>
  </div>
</div>

<!-- RIGHT DRAWER: AI STUDIO (Personas, Long-Term Memory, Quick Prompts) -->
<aside class="drawer right" id="drawerStudio" style="width:420px">
  <div class="drawer-head">
    <span>🧠 Студия ИИ</span>
    <button class="tb-icon" id="closeStudio">✕</button>
  </div>
  <div class="drawer-body">
    <div class="studio-tabs">
      <button class="studio-tab active" data-studio-tab="personas">🎭 Персоны</button>
      <button class="studio-tab" data-studio-tab="memory">🧠 Память (<span id="stMemCnt">0</span>)</button>
      <button class="studio-tab" data-studio-tab="prompts">📚 Промпты</button>
    </div>

    <!-- PANE 1: PERSONAS -->
    <div class="studio-pane active" id="studioPanePersonas">
      <div style="font-size:12px;color:var(--text-muted)">
        Выберите роль и стиль ИИ или создайте свою собственную персону с нужной температурой и промптом.
      </div>
      <div id="personasList" style="display:flex;flex-direction:column;gap:7px"></div>
      <div class="pop-div"></div>
      <div class="section-lbl"><span>+ Создать свою персону</span></div>
      <div style="display:grid;grid-template-columns:64px 1fr;gap:6px">
        <input class="input" id="perNewEmoji" value="✨" maxlength="4" placeholder="✨" />
        <input class="input" id="perNewName" placeholder="Название (напр. Python-гуру)" />
      </div>
      <textarea class="input" id="perNewPrompt" rows="3" placeholder="Системная инструкция для ИИ..."></textarea>
      <div style="display:flex;align-items:center;gap:8px">
        <span style="font-size:11.5px;color:var(--text-soft)">Темп.:</span>
        <input type="range" id="perNewTemp" min="0" max="1.3" step="0.05" value="0.35" style="flex:1;accent-color:var(--accent)" />
        <span id="perNewTempVal" style="font-size:11.5px;width:30px">0.35</span>
        <button class="btn btn-primary btn-sm" id="perSaveBtn">Создать</button>
      </div>
    </div>

    <!-- PANE 2: LONG-TERM MEMORY -->
    <div class="studio-pane" id="studioPaneMemory">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <label style="font-size:12.5px;display:flex;align-items:center;gap:7px;cursor:pointer">
          <input type="checkbox" id="memEnabledChk" checked /> Подключать память во всех чатах
        </label>
        <button class="btn btn-sm btn-danger" id="memClearBtn">🗑 Очистить</button>
      </div>
      <div style="font-size:11.5px;color:var(--text-soft)">
        ИИ помнит эти факты между всеми сессиями. Вы также можете просто написать в чате: «Запомни, что я пишу на Python».
      </div>
      <div style="display:flex;gap:6px">
        <input class="input" id="memAddInput" placeholder="Добавить факт (напр.: Мой стек — Node.js и Rust)..." />
        <button class="btn btn-primary btn-sm" id="memAddBtn">+</button>
      </div>
      <input class="input" id="memSearchInput" placeholder="🔎 Фильтр воспоминаний..." style="font-size:12px;padding:6px 9px" />
      <div id="memoryList" style="display:flex;flex-direction:column;gap:6px"></div>
    </div>

    <!-- PANE 3: QUICK PROMPTS -->
    <div class="studio-pane" id="studioPanePrompts">
      <div style="font-size:12px;color:var(--text-muted)">
        Кликните на любой шаблон, чтобы вставить его в поле ввода.
      </div>
      <div id="promptsList" style="display:flex;flex-direction:column;gap:6px"></div>
      <div class="pop-div"></div>
      <div class="section-lbl"><span>+ Сохранить свой шаблон</span></div>
      <input class="input" id="prmNewTitle" placeholder="Название шаблона..." />
      <textarea class="input" id="prmNewText" rows="3" placeholder="Текст быстрого промпта..."></textarea>
      <button class="btn btn-primary btn-sm" id="prmSaveBtn" style="align-self:flex-end">Сохранить шаблон</button>
    </div>
  </div>
</aside>

<!-- RIGHT DRAWER: HARDWARE MONITOR & VRAM MANAGER -->
<aside class="drawer right" id="drawerMonitor" style="width:410px">
  <div class="drawer-head">
    <span>📊 Монитор ПК &amp; VRAM</span>
    <div style="display:flex;align-items:center;gap:4px">
      <button class="btn btn-sm" id="monRefreshBtn">↻</button>
      <button class="tb-icon" id="closeMonitor">✕</button>
    </div>
  </div>
  <div class="drawer-body">
    <div class="hw-card">
      <div class="hw-head"><span>🖥 Процессор (CPU)</span><span id="monCpuPct">0%</span></div>
      <div class="hw-bar"><div class="hw-fill ok" id="monCpuBar" style="width:0%"></div></div>
      <div class="hw-sub" id="monCpuInfo">Определение процессора...</div>
    </div>

    <div class="hw-card">
      <div class="hw-head"><span>🧠 Оперативная память (RAM)</span><span id="monRamPct">0%</span></div>
      <div class="hw-bar"><div class="hw-fill ok" id="monRamBar" style="width:0%"></div></div>
      <div class="hw-sub" id="monRamInfo">...</div>
    </div>

    <div id="monGpuWrap" style="display:flex;flex-direction:column;gap:8px"></div>

    <div class="pop-div"></div>
    <div class="section-lbl">
      <span>⚡ Модели в VRAM / RAM (Ollama)</span>
      <span id="monRunningCnt" class="pill">0</span>
    </div>
    <div id="monRunningList" style="display:flex;flex-direction:column;gap:7px"></div>
    <div style="font-size:11px;color:var(--text-soft)">
      Нажмите «⏏ Выгрузить», чтобы мгновенно освободить видеопамять для игр или генерации картинок.
    </div>
    <button class="btn btn-primary" id="monOpenResourcesBtn" style="margin-top:6px;width:100%">
      🎛️ Настроить распределение VRAM / RAM / SSD и контекст →
    </button>
  </div>
</aside>

<!-- RIGHT DRAWER: 3-TIER RESOURCE ALLOCATOR (VRAM / RAM / SSD + CONTEXT EXPANDER, v1.10.0) -->
<aside class="drawer right" id="drawerResources" style="width:470px">
  <div class="drawer-head">
    <span style="display:inline-flex;align-items:center;gap:7px">🎛️ Память: VRAM / RAM / SSD &amp; Контекст</span>
    <div style="display:flex;align-items:center;gap:4px">
      <button class="btn btn-sm" id="resRefreshBtn" title="Обновить железо">↻</button>
      <button class="tb-icon" id="closeResources">✕</button>
    </div>
  </div>
  <div class="drawer-body" style="display:flex;flex-direction:column;gap:10px">
    <!-- HERO SUMMARY + 3-COLOR LAYER/MEMORY BAR -->
    <div class="hw-card" style="display:flex;flex-direction:column;gap:7px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
        <span style="font-size:12.5px;font-weight:700" id="resModelTitle">Распределение для модели</span>
        <span class="pill" id="resSpeedBadge">~0 ток/с</span>
      </div>
      <div style="font-size:11px;color:var(--text-muted)" id="resModeSummary">Определение VRAM, RAM и SSD...</div>
      <div style="display:flex;height:12px;border-radius:99px;overflow:hidden;background:var(--bg-soft);border:1px solid var(--border)" id="resTierBar">
        <div id="resBarVram" style="width:0%;background:#8b5cf6;transition:width 0.2s" title="VRAM (GPU)"></div>
        <div id="resBarRam" style="width:0%;background:#10b981;transition:width 0.2s" title="RAM (ОЗУ)"></div>
        <div id="resBarSsd" style="width:0%;background:#f59e0b;transition:width 0.2s" title="SSD (mmap)"></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text-muted);flex-wrap:wrap;gap:4px">
        <span>🟣 VRAM: <strong id="resStatVram">0 слоёв</strong></span>
        <span>🟢 RAM: <strong id="resStatRam">0 слоёв</strong></span>
        <span>🟠 SSD: <strong id="resStatSsd">0 слоёв</strong></span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:2px">
        <div style="background:var(--bg-soft);border:1px solid var(--border);border-radius:8px;padding:6px 8px">
          <div style="font-size:10px;color:var(--text-soft)">Активный контекст (num_ctx)</div>
          <div style="font-size:13px;font-weight:700" id="resActiveCtxLbl">4 096 ток.</div>
          <div style="font-size:10px;color:var(--success)" id="resCtxGainLbl">Макс. безопасно: 8 192</div>
        </div>
        <div style="background:var(--bg-soft);border:1px solid var(--border);border-radius:8px;padding:6px 8px">
          <div style="font-size:10px;color:var(--text-soft)">Эффективный контекст (+SSD)</div>
          <div style="font-size:13px;font-weight:700" id="resEffCtxLbl">262 144 ток.</div>
          <div style="font-size:10px;color:var(--text-muted)" id="resKvSizeLbl">KV-кэш: 0.15 ГБ (q4_0)</div>
        </div>
      </div>
    </div>

    <!-- 5 ONE-CLICK PRESETS -->
    <div style="display:flex;flex-wrap:wrap;gap:5px" id="resPresetsBar">
      <button class="btn btn-sm" data-res-preset="balanced">⚖️ Авто-баланс</button>
      <button class="btn btn-sm" data-res-preset="max_speed">⚡ Макс. скорость</button>
      <button class="btn btn-sm" data-res-preset="max_context">📚 Макс. контекст</button>
      <button class="btn btn-sm" data-res-preset="eco_background">🪶 Экономный</button>
      <button class="btn btn-sm" data-res-preset="giant_model_overflow">🐘 Гигантская (SSD)</button>
    </div>

    <!-- CONTEXT EXPANDER & KV CACHE -->
    <div class="hw-card" style="display:flex;flex-direction:column;gap:7px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span style="font-size:12px;font-weight:700">📏 Расширение контекста (num_ctx)</span>
        <button class="btn btn-sm" id="btnResMaxSafeCtx" title="Автоматически выставить максимальный безопасный num_ctx под ваш VRAM + RAM">✨ Макс. безопасный</button>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted)">
        <span>Целевое окно токенов</span>
        <strong id="resCtxSliderVal">4 096 ток.</strong>
      </div>
      <input type="range" id="resCtxSlider" min="1024" max="65536" step="1024" value="4096" />
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
        <div>
          <label style="font-size:10.5px;color:var(--text-soft);display:block;margin-bottom:2px">Квантование KV-кэша</label>
          <select class="inp" id="resKvSel" style="font-size:11.5px;padding:4px 6px">
            <option value="q4_0">q4_0 (×3.6 больше контекста!)</option>
            <option value="q8_0">q8_0 (×1.9 контекста · баланс)</option>
            <option value="f16">f16 (макс. точность, много RAM)</option>
          </select>
        </div>
        <div>
          <label style="font-size:10.5px;color:var(--text-soft);display:block;margin-bottom:2px">Параллельные слоты</label>
          <select class="inp" id="resParallelSel" style="font-size:11.5px;padding:4px 6px">
            <option value="1">1 слот (экономит ×4 RAM!)</option>
            <option value="2">2 слота</option>
            <option value="4">4 слота (стандарт Ollama)</option>
          </select>
        </div>
      </div>
    </div>

    <!-- TIER 1: VRAM (GPU / iGPU) -->
    <div class="hw-card" style="display:flex;flex-direction:column;gap:7px">
      <div class="hw-head">
        <span>🎮 Уровень 1 — VRAM (Видеокарта)</span>
        <strong id="resVramVal">85%</strong>
      </div>
      <div style="font-size:10.5px;color:var(--text-muted)" id="resVramSub">GPU...</div>
      <input type="range" id="resVramSlider" min="0" max="95" step="5" value="85" />
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
        <div>
          <label style="font-size:10.5px;color:var(--text-soft);display:block;margin-bottom:2px">Слои на GPU (num_gpu)</label>
          <select class="inp" id="resGpuLayersModeSel" style="font-size:11.5px;padding:4px 6px">
            <option value="auto">Авто (под бюджет VRAM)</option>
            <option value="manual">Вручную (точное число слоёв)</option>
          </select>
        </div>
        <div>
          <label style="font-size:10.5px;color:var(--text-soft);display:block;margin-bottom:2px">Резерв VRAM (МБ)</label>
          <input class="inp" id="resVramReserveInp" type="number" min="128" max="4096" step="128" value="512" style="font-size:11.5px;padding:4px 6px" />
        </div>
      </div>
      <div id="resManualLayersWrap" style="display:none;align-items:center;gap:8px">
        <span style="font-size:11px;color:var(--text-muted)">Слоёв в VRAM: <strong id="resManualLayersVal">32</strong></span>
        <input type="range" id="resManualLayersInp" min="0" max="80" step="1" value="32" style="flex:1" />
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">
        <select class="inp" id="resMainGpuSel" style="font-size:11px;padding:3px 6px;flex:1;min-width:140px"></select>
        <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;cursor:pointer">
          <input type="checkbox" id="resVulkanChk" /> Vulkan iGPU (AMD/Intel)
        </label>
      </div>
    </div>

    <!-- TIER 2: RAM -->
    <div class="hw-card" style="display:flex;flex-direction:column;gap:7px">
      <div class="hw-head">
        <span>🧠 Уровень 2 — RAM (Оперативная память)</span>
        <strong id="resRamVal">75%</strong>
      </div>
      <div style="font-size:10.5px;color:var(--text-muted)" id="resRamSub">RAM...</div>
      <input type="range" id="resRamSlider" min="25" max="95" step="5" value="75" />
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
        <div>
          <label style="font-size:10.5px;color:var(--text-soft);display:block;margin-bottom:2px">Резерв ОС (ГБ)</label>
          <input class="inp" id="resOsReserveInp" type="number" min="0.8" max="8" step="0.2" value="2.0" style="font-size:11.5px;padding:4px 6px" />
        </div>
        <div>
          <label style="font-size:10.5px;color:var(--text-soft);display:block;margin-bottom:2px">Batch (prefill)</label>
          <select class="inp" id="resBatchSel" style="font-size:11.5px;padding:4px 6px">
            <option value="128">128 (эконом)</option>
            <option value="256">256 (8 GB)</option>
            <option value="512">512 (быстро)</option>
            <option value="1024">1024 (GPU)</option>
          </select>
        </div>
        <div>
          <label style="font-size:10.5px;color:var(--text-soft);display:block;margin-bottom:2px">Потоки CPU</label>
          <input class="inp" id="resThreadInp" type="number" min="1" max="64" value="6" style="font-size:11.5px;padding:4px 6px" />
        </div>
      </div>
      <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;cursor:pointer">
        <input type="checkbox" id="resMlockChk" /> Закрепить веса в RAM (use_mlock — только при большом запасе RAM)
      </label>
    </div>

    <!-- TIER 3: SSD (MMAP + EXTENDED CONTEXT ARCHIVE) -->
    <div class="hw-card" style="display:flex;flex-direction:column;gap:7px">
      <div class="hw-head">
        <span>💿 Уровень 3 — SSD (NVMe/SATA + Архив контекста)</span>
        <strong id="resSsdVal">8 ГБ</strong>
      </div>
      <div style="font-size:10.5px;color:var(--text-muted)" id="resSsdSub">SSD...</div>
      <input type="range" id="resSsdSlider" min="1" max="64" step="1" value="8" />
      <div style="display:flex;gap:6px;align-items:center">
        <select class="inp" id="resDriveSel" style="font-size:11px;padding:4px 6px;flex:1"></select>
        <button class="btn btn-sm" id="btnResSsdBench" title="Быстрый замер скорости чтения/записи SSD (16 МБ)">⏱️ Тест SSD</button>
      </div>
      <input class="inp" id="resSsdDirInp" placeholder="Папка SSD-кэша контекста (~/.ollamacode/ssd-tier)" style="font-size:11px;padding:4px 7px" />
      <input class="inp" id="resSsdModelsDirInp" placeholder="Опционально: папка моделей OLLAMA_MODELS на быстром NVMe (напр. D:\\OllamaModels)" style="font-size:11px;padding:4px 7px" />
      <div style="display:flex;flex-direction:column;gap:4px">
        <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;cursor:pointer">
          <input type="checkbox" id="resMmapChk" checked /> Использовать SSD mmap (use_mmap — мгновенная подгрузка слоёв с диска)
        </label>
        <label style="display:inline-flex;align-items:center;gap:5px;font-size:11px;cursor:pointer">
          <input type="checkbox" id="resSsdCtxChk" checked /> 📚 SSD-расширение контекста (выгружать старые ходы на SSD и мгновенно находить их)
        </label>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px;color:var(--text-soft)">
        <span id="resSsdStats">Архив SSD: 0 фрагм. (0 ток.)</span>
        <button class="btn btn-sm" id="btnResSsdClear" style="padding:2px 7px;font-size:10.5px">🧹 Очистить архив</button>
      </div>
    </div>

    <!-- ADVICE / WARNINGS -->
    <div id="resAdviceBox" style="display:none;font-size:11px;line-height:1.45;padding:8px 10px;border-radius:8px;background:var(--bg-soft);border:1px solid var(--border);white-space:pre-line"></div>

    <!-- ACTION BUTTONS -->
    <div style="display:flex;gap:6px">
      <button class="btn btn-primary" id="btnResSave" style="flex:1">💾 Сохранить и расширить контекст</button>
      <button class="btn" id="btnResApplyRestart" title="Применить переменные VRAM/KV/SSD в Ollama и перезапустить сервер">🚀 Применить в Ollama</button>
    </div>
    <div id="resMsg" style="display:none;font-size:11px;padding:7px 9px;border-radius:8px;background:var(--bg-soft);border:1px solid var(--border);white-space:pre-wrap"></div>
  </div>
</aside>

<!-- RIGHT DRAWER: 1-CLICK MCP HUB (Full PC & Apps) -->
<aside class="drawer right" id="drawerMcp" style="width:430px">
  <div class="drawer-head">
    <span style="display:inline-flex;align-items:center;gap:7px">🔌 MCP — Весь ПК и Программы</span>
    <button class="tb-icon" id="closeMcp">✕</button>
  </div>
  <div class="drawer-body">
    <!-- PROMINENT 1-CLICK FULL PC MCP TOGGLE -->
    <div class="mcp-hero-banner" id="mcpPcBanner">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <div>
          <div style="font-size:13.5px;font-weight:700">🖥️ Весь компьютер (Full PC MCP)</div>
          <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px" id="mcpPcSub">
            Программы, окна, процессы, буфер, скриншот, громкость — 0 зависимостей
          </div>
        </div>
        <button class="btn btn-primary btn-sm" id="btnTogglePcFull">Подключить</button>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm" id="btnQuickFsAll" style="flex:1">💾 + Все диски ПК</button>
        <button class="btn btn-sm" id="btnQuickDiscover" style="flex:1">🔍 Импорт из программ</button>
      </div>
    </div>

    <!-- MCP TABS -->
    <div class="studio-tabs">
      <button class="studio-tab active" data-mcp-tab="presets">⚡ Быстро</button>
      <button class="studio-tab" data-mcp-tab="active">🔌 Активные (<span id="mcpActiveCnt">0</span>)</button>
      <button class="studio-tab" data-mcp-tab="custom">➕ Свой / JSON</button>
    </div>

    <!-- PANE 1: 1-CLICK PRESETS CATALOG -->
    <div class="studio-pane active" id="mcpPanePresets">
      <div style="font-size:11.5px;color:var(--text-muted)">
        Подключайте системные возможности и любимые программы в 1 клик. Подключённые MCP-инструменты сразу становятся доступны ИИ в чате.
      </div>
      <div id="mcpPresetsList" style="display:flex;flex-direction:column;gap:7px"></div>
    </div>

    <!-- PANE 2: CONNECTED / SAVED SERVERS + LIVE TOOL RUNNER -->
    <div class="studio-pane" id="mcpPaneActive">
      <div id="mcpServersList" style="display:flex;flex-direction:column;gap:8px"></div>
      <div class="mcp-out-box" id="mcpTestOutput"></div>
    </div>

    <!-- PANE 3: AUTO-DISCOVER, JSON PASTE & CUSTOM SERVER -->
    <div class="studio-pane" id="mcpPaneCustom">
      <div class="section-lbl">
        <span>🔍 Найдено на этом ПК (Claude / Cursor / VS Code)</span>
        <button class="btn btn-sm" id="mcpDiscoverBtn">Сканировать</button>
      </div>
      <div id="mcpDiscoveredList" style="display:flex;flex-direction:column;gap:6px">
        <div style="font-size:11.5px;color:var(--text-soft)">Нажмите «Сканировать», чтобы автоматически импортировать MCP из Claude Desktop, Cursor, VS Code или Windsurf.</div>
      </div>

      <div class="pop-div"></div>
      <div class="section-lbl"><span>➕ Добавить свой MCP-сервер</span></div>
      <div style="display:grid;grid-template-columns:1fr 110px;gap:6px">
        <input class="input" id="mcpNewName" placeholder="Название (напр. My App)" />
        <select class="select" id="mcpNewTransport">
          <option value="stdio">stdio (CLI)</option>
          <option value="http">HTTP / SSE</option>
        </select>
      </div>
      <div id="mcpStdioFields" style="display:flex;flex-direction:column;gap:6px">
        <input class="input" id="mcpNewCmd" placeholder="Команда (напр. npx, uvx, python, node)" />
        <input class="input" id="mcpNewArgs" placeholder="Аргументы через пробел (напр. -y @modelcontextprotocol/server-memory)" />
      </div>
      <div id="mcpHttpFields" style="display:none;flex-direction:column;gap:6px">
        <input class="input" id="mcpNewUrl" placeholder="URL (напр. http://127.0.0.1:8080/mcp)" />
      </div>
      <button class="btn btn-primary btn-sm" id="mcpAddCustomBtn">⚡ Подключить сервер</button>

      <div class="pop-div"></div>
      <div class="section-lbl"><span>📋 Быстрый импорт JSON (mcpServers)</span></div>
      <textarea class="input" id="mcpJsonInput" rows="4" placeholder='{"mcpServers": {"my-app": {"command": "npx", "args": ["-y", "..."]}}}' style="font-family:monospace;font-size:11.5px"></textarea>
      <button class="btn btn-sm" id="mcpImportJsonBtn">📥 Импортировать и подключить JSON</button>
    </div>
  </div>
</aside>

<!-- RIGHT DRAWER: UNINTERRUPTED FREE HIGH-SPEED CLOUD MESH (TURBO FAILOVER) -->
<aside class="drawer right" id="drawerCloud" style="width:450px">
  <div class="drawer-head">
    <span style="display:inline-flex;align-items:center;gap:7px">⚡ Бесперебойный Турбо-Кластер</span>
    <button class="tb-icon" id="closeCloud">✕</button>
  </div>
  <div class="drawer-body">
    <!-- 1-CLICK HERO BANNER -->
    <div class="mcp-hero-banner" id="cloudHeroBanner">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <div>
          <div style="font-size:13.5px;font-weight:700" id="cloudHeroTitle">🚀 Высокоскоростные бесплатные серверы</div>
          <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px" id="cloudHeroSub">
            Авто-Failover при 429/сбое/зависании + резерв на локальную Ollama
          </div>
        </div>
        <button class="btn btn-primary btn-sm" id="btnCloudQuickToggle">Включить</button>
      </div>
      <div class="cloud-metrics-row" id="cloudSummaryMetrics">
        <span class="cloud-badge" id="cloudStatReady">Готово: 0</span>
        <span class="cloud-badge" id="cloudStatVerified">Проверено: 0</span>
        <span class="cloud-badge" id="cloudStatSpeed">Пик: —</span>
      </div>
    </div>

    <!-- MODE SELECTOR -->
    <div>
      <div style="font-size:11px;color:var(--text-soft);margin-bottom:5px;text-transform:uppercase;letter-spacing:.04em">Режим маршрутизации</div>
      <div class="cloud-mode-grid" id="cloudModeGrid">
        <button class="cloud-mode-btn" data-cloud-mode="local_only">
          <strong>🖥️ Только ПК</strong>
          <span>100% локальная Ollama</span>
        </button>
        <button class="cloud-mode-btn" data-cloud-mode="turbo_failover">
          <strong>🚀 Турбо-Кластер</strong>
          <span>Быстрое облако → Резерв → ПК</span>
        </button>
        <button class="cloud-mode-btn" data-cloud-mode="local_first">
          <strong>🛡️ ПК + Резерв</strong>
          <span>Ollama → Облако при сбое</span>
        </button>
        <button class="cloud-mode-btn" data-cloud-mode="cloud_only">
          <strong>☁️ Только Облако</strong>
          <span>Работает даже без Ollama</span>
        </button>
      </div>
    </div>

    <!-- ROUTING STRATEGY & WATCHDOG SETTINGS -->
    <div style="display:grid;grid-template-columns:1fr 125px;gap:6px;align-items:end">
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">Алгоритм выбора сервера</div>
        <select class="select" id="cloudStrategySel">
          <option value="fastest">⚡ Самый быстрый (авто по ток/с)</option>
          <option value="priority">📋 По приоритету (сверху вниз)</option>
          <option value="round_robin">⚖️ Балансировка квот (Round-Robin)</option>
        </select>
      </div>
      <div>
        <div style="font-size:11px;color:var(--text-soft);margin-bottom:3px">TTFT-таймаут (сек)</div>
        <input class="input" id="cloudTtftInput" type="number" min="4" max="60" value="14" />
      </div>
    </div>

    <div style="display:flex;flex-wrap:wrap;gap:9px;font-size:11.5px;color:var(--text-muted)">
      <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer" title="При падении сервера автоматически переключаться на проверенный заведомо рабочий узел">
        <input type="checkbox" id="cloudPreferVerifiedChk" checked /> Заведомо рабочие первыми
      </label>
      <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer" title="Фоновая автопроверка живых серверов каждые 90 сек">
        <input type="checkbox" id="cloudAutoMonitorChk" checked /> Авто-мониторинг
      </label>
      <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer">
        <input type="checkbox" id="cloudFallbackLocalChk" checked /> Резерв Ollama
      </label>
      <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer">
        <input type="checkbox" id="cloudMidResumeChk" checked /> Дописывать при обрыве
      </label>
    </div>

    <!-- CLOUD TABS -->
    <div class="studio-tabs" style="flex-wrap:wrap">
      <button class="studio-tab active" data-cloud-tab="nodes">⚡ Пул (<span id="cloudNodesCnt">0</span>)</button>
      <button class="studio-tab" data-cloud-tab="apis">🔌 Свой API</button>
      <button class="studio-tab" data-cloud-tab="boost">🚀 Разгон ПК</button>
      <button class="studio-tab" data-cloud-tab="presets">➕ Серверы (<span id="cloudPresetsCnt">45</span>)</button>
      <button class="studio-tab" data-cloud-tab="log">📜 Лог</button>
    </div>

    <!-- PANE 1: ACTIVE FAILOVER POOL -->
    <div class="studio-pane active" id="cloudPaneNodes">
      <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:5px">
        <button class="btn btn-sm btn-primary" id="btnCloudFindWorking" title="Проверить все узлы и закрепить самый быстрый заведомо рабочий сервер">🎯 Найти рабочий</button>
        <button class="btn btn-sm" id="btnCloudProbeAll">⚡ Проверить все</button>
        <button class="btn btn-sm" id="btnCloudResetAll" title="Сбросить cooldown и ошибки у всех узлов">↻</button>
      </div>
      <div id="cloudNodesList" style="display:flex;flex-direction:column;gap:8px"></div>
    </div>

    <!-- PANE 1A: UNIVERSAL THIRD-PARTY API HUB (AI/LLM + EXTERNAL REST APIs) -->
    <div class="studio-pane" id="cloudPaneApis">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">
        <button class="btn btn-sm btn-primary" id="btnApiSubAi" data-api-sub="ai">🤖 Сторонние AI API</button>
        <button class="btn btn-sm" id="btnApiSubRest" data-api-sub="rest">🌐 REST / HTTP API (<span id="extRestCnt">0</span>)</button>
      </div>

      <!-- SUB-PANEL A: UNIVERSAL THIRD-PARTY AI / LLM API -->
      <div id="apiSubPanelAi" style="display:flex;flex-direction:column;gap:8px">
        <div class="cloud-node-card" style="gap:6px">
          <div style="font-size:12px;font-weight:700">✨ Быстрый импорт из cURL, URL или API-ключа</div>
          <div style="font-size:10.5px;color:var(--text-muted)">Вставьте команду <code>curl ...</code>, URL или ключ (<code>sk-ant-...</code>, <code>sk-...</code>, <code>gsk_...</code>, <code>AIza...</code>) — протокол и поля заполнятся сами.</div>
          <textarea class="input" id="extAiSnippetInp" rows="2" placeholder="curl https://api.anthropic.com/v1/messages -H 'x-api-key: sk-ant-...' или просто sk-ant-..." style="font-size:11px;padding:6px 8px;font-family:var(--mono);resize:vertical"></textarea>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            <button class="btn btn-sm btn-primary" id="btnExtAiParseSnippet">✨ Распознать автоматически</button>
            <button class="btn btn-sm" id="btnExtAiExport" title="Экспортировать настройки подключённых AI API в JSON">📤 Экспорт JSON</button>
            <button class="btn btn-sm" id="btnExtAiImport" title="Импортировать сторонние AI API из JSON">📥 Импорт JSON</button>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:4px" id="extAiQuickChips">
          <button class="btn btn-sm" data-ai-tpl="openai_official">OpenAI</button>
          <button class="btn btn-sm" data-ai-tpl="anthropic_claude">Claude</button>
          <button class="btn btn-sm" data-ai-tpl="deepseek_official">DeepSeek</button>
          <button class="btn btn-sm" data-ai-tpl="xai_grok">Grok</button>
          <button class="btn btn-sm" data-ai-tpl="gemini_native_api">Gemini REST</button>
          <button class="btn btn-sm" data-ai-tpl="proxyapi_ru">ProxyAPI.ru</button>
          <button class="btn btn-sm" data-ai-tpl="vsegpt_ru">VseGPT.ru</button>
          <button class="btn btn-sm" data-ai-tpl="bothub_ru">BotHub</button>
          <button class="btn btn-sm" data-ai-tpl="remote_ollama">Удал. Ollama</button>
          <button class="btn btn-sm" data-ai-tpl="lm_studio">LM Studio</button>
          <button class="btn btn-sm" data-ai-tpl="vllm_llamacpp">vLLM/llama.cpp</button>
          <button class="btn btn-sm" data-ai-tpl="azure_openai">Azure</button>
        </div>

        <div class="cloud-node-card" style="gap:6px">
          <div style="font-size:12px;font-weight:700">🔌 Настройка стороннего AI / LLM API</div>
          <input class="input" id="extAiNameInp" placeholder="Название (например: Мой Claude / ProxyAPI / Домашний GPU)" style="font-size:11.5px;padding:6px 8px" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">
            <label style="display:flex;flex-direction:column;gap:2px;font-size:10.5px;color:var(--text-soft)">Протокол API
              <select class="select" id="extAiProtoSel" style="font-size:11px;padding:5px 6px">
                <option value="openai">OpenAI (/chat/completions)</option>
                <option value="anthropic">Anthropic Claude (/v1/messages)</option>
                <option value="gemini_native">Google Gemini Native (/v1beta)</option>
                <option value="ollama_remote">Удалённый Ollama (/api/chat)</option>
                <option value="azure_openai">Azure OpenAI (api-version)</option>
              </select>
            </label>
            <label style="display:flex;flex-direction:column;gap:2px;font-size:10.5px;color:var(--text-soft)">Авторизация
              <select class="select" id="extAiAuthSel" style="font-size:11px;padding:5px 6px">
                <option value="auto">Авто по протоколу</option>
                <option value="bearer">Authorization: Bearer</option>
                <option value="x-api-key">Заголовок x-api-key</option>
                <option value="api-key">Заголовок api-key</option>
                <option value="custom_header">Свой HTTP-заголовок</option>
                <option value="query">Query-параметр (?key=...)</option>
                <option value="none">Без ключа</option>
              </select>
            </label>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px" id="extAiAuthExtraRow">
            <input class="input" id="extAiAuthParamInp" placeholder="Имя заголовка / query (напр. X-API-Key)" style="font-size:11px;padding:5px 7px" />
            <input class="input" id="extAiApiVerInp" placeholder="api-version (для Azure: 2024-10-21)" style="font-size:11px;padding:5px 7px" />
          </div>
          <input class="input" id="extAiUrlInp" placeholder="Base URL (например: https://api.openai.com/v1 или http://192.168.1.50:11434)" style="font-size:11.5px;padding:6px 8px" />
          <input class="input" id="extAiKeyInp" type="password" placeholder="API-ключ (можно несколько через запятую для ротации)" style="font-size:11.5px;padding:6px 8px" />
          <div style="display:grid;grid-template-columns:1fr auto;gap:5px">
            <input class="input" id="extAiModelInp" placeholder="ID модели (например: claude-sonnet-4-5, gpt-4.1-mini, deepseek-chat)" style="font-size:11.5px;padding:6px 8px" />
            <button class="btn btn-sm" id="btnExtAiFetchModels" title="Загрузить список моделей напрямую с этого API">🔄 Модели</button>
          </div>
          <select class="select" id="extAiModelPick" style="display:none;font-size:11px;padding:5px 6px"></select>
          <input class="input" id="extAiFallbackInp" placeholder="Запасные модели через запятую (опционально)" style="font-size:11px;padding:5px 7px" />
          <details style="font-size:11px">
            <summary style="cursor:pointer;color:var(--text-soft);font-weight:600">⚙️ Доп. заголовки (Headers) и параметры JSON тела</summary>
            <div style="display:flex;flex-direction:column;gap:5px;margin-top:6px">
              <textarea class="input" id="extAiHeadersInp" rows="2" placeholder="Доп. заголовки (Key: Value построчно или JSON)&#10;X-Title: OllamaCode" style="font-size:11px;padding:5px 7px;font-family:var(--mono)"></textarea>
              <textarea class="input" id="extAiExtraBodyInp" rows="2" placeholder='Доп. поля JSON тела (опционально), напр.: {"reasoning_effort":"medium"}' style="font-size:11px;padding:5px 7px;font-family:var(--mono)"></textarea>
              <div style="display:flex;gap:10px;flex-wrap:wrap;color:var(--text-muted)">
                <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" id="extAiToolsChk" checked /> Tools</label>
                <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" id="extAiVisionChk" checked /> Vision</label>
                <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" id="extAiThinkChk" checked /> Thinking</label>
                <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" id="extAiActivateChk" checked /> Сразу переключиться на этот API</label>
              </div>
            </div>
          </details>
          <div style="display:grid;grid-template-columns:1fr auto;gap:5px">
            <button class="btn btn-sm btn-primary" id="btnExtAiSave">💾 Подключить AI API</button>
            <button class="btn btn-sm" id="btnExtAiTest">🧪 Проверить</button>
          </div>
          <div id="extAiMsg" style="display:none;font-size:11px;padding:6px 8px;border-radius:7px;background:var(--surface-2);white-space:pre-wrap;line-height:1.4"></div>
        </div>
      </div>

      <!-- SUB-PANEL B: UNIVERSAL EXTERNAL REST / HTTP APIs FOR AGENT (http_api tool) -->
      <div id="apiSubPanelRest" style="display:none;flex-direction:column;gap:8px">
        <div style="font-size:11px;color:var(--text-muted);line-height:1.4">
          Подключите любой сторонний REST API (Telegram, Discord, погода, Notion, CRM, свой бэкенд) — AI-агент сможет вызывать их по команде через инструмент <code>http_api</code>.
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:4px" id="extRestTemplatesBar"></div>

        <div class="cloud-node-card" style="gap:6px">
          <div style="display:flex;gap:5px">
            <input class="input" id="extRestCurlInp" placeholder="Вставьте curl ... для автозаполнения (опционально)" style="font-size:11px;padding:5px 7px;font-family:var(--mono)" />
            <button class="btn btn-sm" id="btnExtRestParseCurl">✨ cURL</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">
            <input class="input" id="extRestNameInp" placeholder="Название (напр.: Telegram Bot)" style="font-size:11.5px;padding:5px 7px" />
            <input class="input" id="extRestIdInp" placeholder="ID (латиница, напр.: telegram)" style="font-size:11.5px;padding:5px 7px" />
          </div>
          <input class="input" id="extRestUrlInp" placeholder="Base URL (напр.: https://api.telegram.org/bot{token})" style="font-size:11.5px;padding:5px 7px" />
          <input class="input" id="extRestDescInp" placeholder="Описание для ИИ (что умеет этот API)" style="font-size:11px;padding:5px 7px" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">
            <select class="select" id="extRestAuthSel" style="font-size:11px;padding:5px 6px">
              <option value="none">Без авторизации</option>
              <option value="bearer">Bearer Token</option>
              <option value="header">Свой заголовок (API Key)</option>
              <option value="query">Query-параметр (?key=...)</option>
              <option value="basic">Basic Auth (user:pass)</option>
            </select>
            <input class="input" id="extRestAuthNameInp" placeholder="Имя заголовка / query (X-API-Key)" style="font-size:11px;padding:5px 7px" />
          </div>
          <input class="input" id="extRestKeyInp" type="password" placeholder="API-ключ / Токен (сохраняется локально, маскируется)" style="font-size:11.5px;padding:5px 7px" />
          <textarea class="input" id="extRestHeadersInp" rows="2" placeholder="Доп. заголовки (Key: Value построчно или JSON)" style="font-size:11px;padding:5px 7px;font-family:var(--mono)"></textarea>
          <div style="display:grid;grid-template-columns:1fr auto;gap:5px">
            <button class="btn btn-sm btn-primary" id="btnExtRestSave">💾 Сохранить сторонний API</button>
            <button class="btn btn-sm" id="btnExtRestClear">Очистить</button>
          </div>
          <details style="font-size:11px;margin-top:2px">
            <summary style="cursor:pointer;color:var(--accent);font-weight:600">🧪 Живой тест эндпоинта</summary>
            <div style="display:flex;flex-direction:column;gap:5px;margin-top:6px">
              <div style="display:grid;grid-template-columns:80px 1fr auto;gap:5px">
                <select class="select" id="extRestTestMethod" style="font-size:11px;padding:4px 5px">
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="PATCH">PATCH</option>
                  <option value="DELETE">DELETE</option>
                </select>
                <input class="input" id="extRestTestPath" placeholder="/path?a=1 (относительно Base URL)" style="font-size:11px;padding:4px 6px" />
                <button class="btn btn-sm btn-primary" id="btnExtRestTest">▶ Тест</button>
              </div>
              <textarea class="input" id="extRestTestBody" rows="2" placeholder='JSON тело для POST/PUT (опционально)' style="font-size:11px;padding:5px 7px;font-family:var(--mono)"></textarea>
            </div>
          </details>
          <div id="extRestMsg" style="display:none;font-size:11px;padding:6px 8px;border-radius:7px;background:var(--surface-2);white-space:pre-wrap;line-height:1.4;max-height:190px;overflow:auto;font-family:var(--mono)"></div>
        </div>

        <div style="font-size:11.5px;font-weight:700">Подключённые внешние REST API:</div>
        <div id="extRestList" style="display:flex;flex-direction:column;gap:6px"></div>
      </div>
    </div>

    <!-- PANE 1B: LOCAL AI TURBO ACCELERATOR (8GB RAM / 10B BOOSTER) -->
    <div class="studio-pane" id="cloudPaneBoost">
      <div class="cloud-node-card" id="turboHwCard" style="gap:6px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
          <div style="font-size:12.5px;font-weight:700">🚀 Разгон локального ИИ (8GB RAM / 10B)</div>
          <label style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;cursor:pointer;font-weight:600">
            <input type="checkbox" id="turboEnabledChk" /> Вкл
          </label>
        </div>
        <div id="turboHwSummary" style="font-size:11px;color:var(--text-muted);line-height:1.4">Определение железа...</div>
        <div id="turboRamFitBox" style="font-size:11px;line-height:1.4;padding:6px 8px;border-radius:7px;background:var(--surface-2)"></div>
        <div id="turboStatsRow" class="cloud-metrics-row"></div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px">
        <button class="btn btn-sm btn-primary" id="btnTurboPreset8gb" title="Идеально для Ryzen 5 7430U / 8GB RAM + 10B: 6 физ. ядер, q4_0 KV, ctx=2048, облачное сжатие контекста">🔥 8GB + 10B</button>
        <button class="btn btn-sm" id="btnTurboPresetDraft" title="Быстрый сервер накидывает черновик за <1с, локальная модель проверяет и полирует">🚀 Черновик</button>
        <button class="btn btn-sm" id="btnTurboPresetLocal" title="100% оффлайн: только локальная оптимизация без внешних серверов">🔒 Оффлайн</button>
      </div>

      <div style="display:flex;flex-direction:column;gap:5px">
        <div style="font-size:11px;color:var(--text-soft)">Режим ускорения локальной модели:</div>
        <select class="select" id="turboModeSel" style="font-size:11.5px;padding:6px 8px">
          <option value="hybrid_offload">⚡ Гибрид: облачное сжатие + подзадачи + локальный ответ (реком.)</option>
          <option value="cloud_compress">🧠 Облачное сжатие длинного контекста → локальный 10B (×5–×15 старт)</option>
          <option value="draft_refine">🚀 Спекулятивный черновик облака (<1с) → проверка локальной 10B</option>
          <option value="auto_burst">🌊 Авто-бурст (тяжёлые промпты → облако, обычные → локально)</option>
          <option value="local_only_tuned">🔒 Только локальный тюнинг (без интернета)</option>
        </select>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:5px;font-size:11px">
        <label style="display:flex;flex-direction:column;gap:2px;color:var(--text-soft)">Физ. ядра
          <input class="input" id="turboThreadsInp" type="number" min="1" max="64" value="6" style="font-size:11.5px;padding:4px 6px" />
        </label>
        <label style="display:flex;flex-direction:column;gap:2px;color:var(--text-soft)">Макс ctx
          <input class="input" id="turboCtxInp" type="number" min="1024" max="32768" step="512" value="2048" style="font-size:11.5px;padding:4px 6px" />
        </label>
        <label style="display:flex;flex-direction:column;gap:2px;color:var(--text-soft)">KV-кэш
          <select class="select" id="turboKvSel" style="font-size:11px;padding:4px 5px">
            <option value="q4_0">q4_0 (×4 RAM)</option>
            <option value="q8_0">q8_0 (×2 RAM)</option>
            <option value="f16">f16 (станд.)</option>
          </select>
        </label>
        <label style="display:flex;flex-direction:column;gap:2px;color:var(--text-soft)">Batch
          <select class="select" id="turboBatchSel" style="font-size:11px;padding:4px 5px">
            <option value="128">128</option>
            <option value="256" selected>256 (8GB)</option>
            <option value="512">512</option>
          </select>
        </label>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:6px 10px;font-size:11px;color:var(--text-muted)">
        <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer" title="Ускоряет prompt eval на встроенной графике AMD Radeon Vega 7 / RDNA">
          <input type="checkbox" id="turboVulkanChk" /> AMD Vulkan iGPU
        </label>
        <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer">
          <input type="checkbox" id="turboUnloadChk" checked /> Анти-SWAP (выгружать старую)
        </label>
        <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer">
          <input type="checkbox" id="turboPrivacyChk" checked /> Маскировать пароли/ключи
        </label>
        <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer">
          <input type="checkbox" id="turboOffloadHelpersChk" checked /> Подзадачи в облако
        </label>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px">
        <button class="btn btn-sm btn-primary" id="btnTurboFullBoost" style="grid-column:1/-1;font-weight:700" title="Активировать профиль 8GB/10B + Flash Attention + q4_0 KV + NUM_PARALLEL=1 + AboveNormal CPU + Vulkan iGPU + перезапустить Ollama в 1 клик">⚡ Включить ВСЕ ускорения (1 клик)</button>
        <button class="btn btn-sm btn-primary" id="btnTurboApplyEnv" title="Применить Flash Attention + q4_0 KV + NUM_PARALLEL=1 и сразу перезапустить Ollama">⚙️ Оптимизировать и перезапустить Ollama</button>
        <button class="btn btn-sm" id="btnTurboDiagnose" title="Проверить RAM, SSD-своп, iGPU Vulkan и загруженные в Ollama модели прямо сейчас">🩺 Диагностика Ollama</button>
        <button class="btn btn-sm" id="btnTurboCreateModelfile" title="Создать быстрый вариант :turbo-8gb текущей модели в Ollama">🧬 Создать :turbo-8gb</button>
        <button class="btn btn-sm" id="btnTurboUnload" title="Выгрузить все загруженные локальные модели из RAM">🧹 Освободить RAM</button>
        <button class="btn btn-sm" id="btnTurboBench" style="grid-column:1/-1" title="Замерить реальную скорость локальной модели в токенах/сек">📊 Замер скорости</button>
      </div>

      <div id="turboDiagBox" style="display:none;flex-direction:column;gap:5px"></div>
      <div id="turboActionMsg" style="display:none;font-size:11px;padding:7px 9px;border-radius:7px;background:var(--surface-2);line-height:1.45;white-space:pre-wrap"></div>

      <div style="font-size:11.5px;font-weight:700;margin-top:4px">💎 10B-модели, которые реально летают на 8 GB RAM:</div>
      <div id="turboRecModelsList" style="display:flex;flex-direction:column;gap:6px"></div>

      <div style="font-size:11.5px;font-weight:700;margin-top:4px">🌐 Удалённые GPU и распределение (×10–×30):</div>
      <div id="turboGuidesList" style="display:flex;flex-direction:column;gap:6px"></div>
    </div>

    <!-- PANE 2: FREE HIGH-SPEED SERVERS CATALOG & CUSTOM ADD -->
    <div class="studio-pane" id="cloudPanePresets">
      <div style="font-size:11.5px;color:var(--text-muted);line-height:1.45">
        В каталоге <b>30 серверов</b> (включая BlockRun 300/ч и Kilo Gateway 200/ч без ключа, OpenTyphoon без дневного лимита, DreamPrompting 5000/д, Groq, Gemini). Добавьте 3–5 серверов — они ускорят ваш локальный ИИ и подстрахуют при любом сбое!
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:4px" id="cloudCatFilter">
        <button class="btn btn-sm btn-primary" data-cloud-cat="all">Все</button>
        <button class="btn btn-sm" data-cloud-cat="fast_free">⚡ Без карты</button>
        <button class="btn btn-sm" data-cloud-cat="keyless">🆓 Без ключа</button>
        <button class="btn btn-sm" data-cloud-cat="third_party">🔌 Сторонние AI</button>
        <button class="btn btn-sm" data-cloud-cat="turbo_key">🚀 Свой ключ</button>
        <button class="btn btn-sm" data-cloud-cat="custom">⚙️ Свой URL</button>
      </div>
      <input class="input" id="cloudPresetSearch" placeholder="🔍 Поиск (BlockRun, Kilo, OpenTyphoon, DreamPrompting, Groq, Gemini...)" style="font-size:11.5px;padding:6px 9px" />
      <div id="cloudPresetsList" style="display:flex;flex-direction:column;gap:8px"></div>
    </div>

    <!-- PANE 3: LIVE FAILOVER & RECOVERY LOG -->
    <div class="studio-pane" id="cloudPaneLog">
      <div style="font-size:11.5px;color:var(--text-muted)">
        История автоматических переключений, проверок кластера и восстановления после лимитов 429/таймаутов.
      </div>
      <div id="cloudLogList" style="display:flex;flex-direction:column;gap:6px"></div>
    </div>
  </div>
</aside>

<!-- MODEL ARENA MODAL (Side-by-Side 2-Model Battle + Leaderboard) -->
<div class="modal-bg" id="arenaModal">
  <div class="modal arena-modal">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
      <h2 style="margin:0">⚔️ Арена Моделей — Сравнение 2 ИИ бок о бок</h2>
      <button class="tb-icon" id="closeArena">✕</button>
    </div>

    <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center">
      <select class="select" id="arenaModelA"></select>
      <span style="font-weight:700;color:var(--accent);font-size:13px">VS</span>
      <select class="select" id="arenaModelB"></select>
    </div>

    <div style="display:flex;gap:7px">
      <input class="input" id="arenaPromptInp" placeholder="Введите один промпт для обеих моделей (напр.: Напиши быструю сортировку на Python и объясни сложность)..." />
      <button class="btn btn-primary" id="arenaRunBtn">⚔️ Запустить битву</button>
    </div>

    <div class="arena-grid">
      <div class="arena-col" id="arenaColA">
        <div class="arena-col-head">
          <strong id="arenaHeadA">Модель A</strong>
          <span class="pill" id="arenaMetaA">Ожидание</span>
        </div>
        <div class="arena-col-body md" id="arenaOutA">Выберите 2 модели и нажмите «Запустить битву».</div>
      </div>
      <div class="arena-col" id="arenaColB">
        <div class="arena-col-head">
          <strong id="arenaHeadB">Модель B</strong>
          <span class="pill" id="arenaMetaB">Ожидание</span>
        </div>
        <div class="arena-col-body md" id="arenaOutB">Обе модели будут стримить ответ параллельно в реальном времени.</div>
      </div>
    </div>

    <div id="arenaVoteBar" style="display:none;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;background:var(--surface-2);padding:8px 10px;border-radius:10px;border:1px solid var(--border)">
      <span style="font-size:12.5px;color:var(--text-muted)">Кто справился лучше?</span>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn btn-sm" id="arenaVoteA">🏆 Победила A</button>
        <button class="btn btn-sm" id="arenaVoteTie">🤝 Ничья</button>
        <button class="btn btn-sm" id="arenaVoteB">🏆 Победила B</button>
        <button class="btn btn-sm btn-primary" id="arenaUseWinner" style="display:none">💬 Переключиться на победителя</button>
      </div>
    </div>

    <details id="arenaLbDetails" style="background:var(--surface-2);border:1px solid var(--border);border-radius:10px;padding:7px 10px">
      <summary style="cursor:pointer;font-size:12.5px;font-weight:600">🏆 Таблица лидеров твоих локальных моделей (<span id="arenaTotalBattles">0</span> битв)</summary>
      <div id="arenaLeaderboardBox" style="margin-top:8px;max-height:140px;overflow-y:auto"></div>
    </details>
  </div>
</div>

<!-- LIVE ARTIFACT SANDBOX MODAL (HTML / SVG / Mermaid / Interactive Games Preview) -->
<div class="modal-bg" id="artifactModal">
  <div class="modal artifact-modal">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:8px">
        <strong id="artTitle">🚀 Живой Предпросмотр Артефакта</strong>
        <span class="pill blue" id="artLangPill">html</span>
      </div>
      <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
        <button class="btn btn-sm" id="artToggleCode">📝 Код</button>
        <button class="btn btn-sm" id="artToggleViewport">📱 Мобильный</button>
        <button class="btn btn-sm" id="artReloadBtn">↻ Обновить</button>
        <button class="btn btn-sm" id="artSaveDiskBtn">💾 В папку</button>
        <button class="btn btn-sm" id="artDownloadBtn">⬇ Скачать</button>
        <button class="tb-icon" id="closeArtifact">✕</button>
      </div>
    </div>
    <div class="artifact-stage">
      <textarea class="artifact-editor" id="artCodeEditor" spellcheck="false"></textarea>
      <div class="artifact-frame-wrap">
        <iframe class="artifact-frame" id="artFrame" sandbox="allow-scripts" title="Artifact Preview"></iframe>
      </div>
    </div>
  </div>
</div>

<script>
(() => {
  const TOKEN = ${safeToken};
  const VER = ${safeVersion};
  document.getElementById('verSpan').textContent = VER;

  const S = {
    connected: false,
    models: [],
    recommendedModels: [],
    modelCatalog: [],
    modelCategories: [],
    imageGenCatalog: [],
    imageGen: null,
    github: null,
    ghRepos: [],
    ghTab: 'projects',
    voice: {
      mode: 'jarvis',
      wakeWords: ['джарвис', 'джарвиз', 'jarvis', 'эй джарвис'],
      assistantName: 'Джарвис',
      lang: 'ru-RU',
      jarvisPersona: true,
      addressUser: 'сэр',
      ttsEngine: 'browser',
      sttEngine: 'browser',
      voiceName: '',
      rate: 1.06,
      pitch: 0.94,
      volume: 1.0,
      soundFx: true,
      autoListenAfterSpeak: true,
      bargeIn: true,
      whisperModel: 'ggml-tiny.bin',
    },
    voiceStatus: null,
    libCategory: 'all',
    libQuery: '',
    activeModel: null,
    permissionMode: 'full-computer',
    permissionConfirmed: false,
    workspaceDir: '',
    systemPaths: {},
    protocol: 'auto',
    numCtx: 8192,
    think: false,
    autoResetOnLoop: true,
    generationOptions: { temperature: null, topP: null, repeatPenalty: null, seed: null },
    contextUsage: { estimated: 0, numCtx: 8192, pct: 0 },
    personas: [],
    activePersonaId: 'default',
    memoryEnabled: true,
    memoryCount: 0,
    memories: [],
    prompts: [],
    arenaStats: { totalBattles: 0, leaderboard: [], recentBattles: [] },
    sessionSearch: '',
    doneSound: localStorage.getItem('oc_done_sound') === '1',
    undoCount: 0,
    undoHistory: [],
    sessions: [],
    activeSessionId: null,
    activeMessages: [],
    pendingAttachments: [],
    isStreaming: false,
    selectedPermMode: 'full-computer',
    pendingApprovalId: null,
    spark: [],
    feDir: '',
  };

  // --- Theme (Dark / Emerald / Cyber / Light — updates buttons AND left-menu icons!) ---
  const THEMES = ['dark', 'emerald', 'cyber', 'light'];
  const applyTheme = (t) => {
    const clean = THEMES.includes(t) ? t : 'dark';
    document.documentElement.setAttribute('data-theme', clean);
    localStorage.setItem('oc_theme_v2', clean);
    document.querySelectorAll('#themeSwitcher .theme-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themePick === clean);
    });
  };
  applyTheme(localStorage.getItem('oc_theme_v2') || 'dark');
  document.getElementById('btnThemeTop').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length];
    applyTheme(next);
  });
  document.querySelectorAll('#themeSwitcher .theme-chip').forEach((btn) => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themePick));
  });

  // --- Context Memory Warning (8192 or 16384 on 7B+ model) ---
  function isLargeContextFor7B(model, numCtx) {
    const ctx = Number(numCtx) || 0;
    if (ctx < 8192 || !model) return false;
    const paramB = Number(model.parameterCountB) || 0;
    if (paramB >= 6.5) return true;
    const hay = (String(model.name || '') + ' ' + String(model.parameterSize || '')).toLowerCase();
    const m = hay.match(/(?:^|[:\-_.\s/])(\d+(?:\.\d+)?)\s*b(?:$|[:\-_.\s/])/i);
    if (m && parseFloat(m[1]) >= 6.5) return true;
    return false;
  }

  function updateContextMemoryWarning(overrideCtx = null) {
    const ctx = overrideCtx !== null ? Number(overrideCtx) : Number(document.getElementById('setCtx')?.value || S.numCtx);
    const show = isLargeContextFor7B(S.activeModel, ctx);
    const wDrawer = document.getElementById('ctxWarnDrawer');
    const wBottom = document.getElementById('ctxWarnBottom');
    if (wDrawer) wDrawer.classList.toggle('show', show);
    if (wBottom) wBottom.classList.toggle('show', show);
  }

  // --- API helper ---
  async function api(url, opts = {}) {
    const headers = Object.assign({ 'X-OllamaCode-Token': TOKEN }, opts.headers || {});
    if (opts.body && typeof opts.body === 'object') {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(url, Object.assign({}, opts, { headers }));
    if (!res.ok) {
      let m = 'HTTP ' + res.status;
      try { const j = await res.json(); if (j.error) m = j.error; } catch {}
      throw new Error(m);
    }
    return res.json();
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const CODE_STORE = new Map();
  let codeBlockSeq = 0;

  function highlightCode(rawCode, lang) {
    const l = String(lang || '').toLowerCase();
    const safe = esc(rawCode);
    if (!safe || safe.length > 45000) return safe;

    const stash = [];
    const put = (cls, text) => {
      const idx = stash.length;
      stash.push('<span class="' + cls + '">' + text + '</span>');
      return '\\x01T' + idx + '\\x01';
    };

    let s = safe;
    // Comments first
    if (/^(html|xml|svg)$/.test(l)) {
      s = s.replace(/&lt;!--[\\s\\S]*?--&gt;/g, (m) => put('tok-com', m));
      s = s.replace(/&lt;(\\/?[a-zA-Z][\\w:-]*)/g, (_, tag) => '&lt;' + put('tok-tag', tag));
      s = s.replace(/(&quot;[^&]*?&quot;)/g, (m) => put('tok-str', m));
    } else {
      s = s.replace(/(\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*)/g, (m) => put('tok-com', m));
      if (/^(py|python|sh|bash|zsh|yaml|yml|toml|powershell|ps1)$/.test(l)) {
        s = s.replace(/(^|[\\s;])(#[^\\n]*)/gm, (_, p, c) => p + put('tok-com', c));
      }
      // Strings (double, single, backtick)
      s = s.replace(/(&quot;(?:\\\\.|[^&\\n]|&(?!quot;))*?&quot;|'(?:\\\\.|[^'\\n])*?'|\`(?:\\\\.|[^\`])*?\`)/g, (m) => put('tok-str', m));
      // Keywords
      s = s.replace(
        /\\b(const|let|var|function|return|async|await|if|else|for|while|switch|case|break|continue|class|extends|new|import|export|from|default|try|catch|finally|throw|def|elif|pass|with|yield|lambda|None|True|False|true|false|null|undefined|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|JOIN|CREATE|TABLE|fn|pub|struct|impl|enum|match|mut|int|float|void|public|private|static)\\b/g,
        (m) => put('tok-kw', m)
      );
      // Numbers
      s = s.replace(/\\b(\\d+(?:\\.\\d+)?)\\b/g, (m) => put('tok-num', m));
    }
    return s.replace(/\\x01T(\\d+)\\x01/g, (_, idx) => stash[Number(idx)] || '');
  }

  function isPreviewableBlock(lang, code) {
    const l = String(lang || '').toLowerCase();
    if (l === 'html' || l === 'htm' || l === 'svg' || l === 'mermaid') return true;
    if (!l && /^\\s*(?:<!doctype\\s+html|<html|<svg)/i.test(code)) return true;
    return false;
  }

  function renderMd(raw) {
    if (!raw) return '';
    const blocks = [];
    let text = String(raw).replace(/\\r\\n/g, '\\n');
    text = text.replace(/\`\`\`([a-zA-Z0-9_+-]*)\\n([\\s\\S]*?)(?:\`\`\`|$)/g, (_, lang, code) => {
      const i = blocks.length;
      const cleanLang = (lang || 'text').trim();
      const cleanCode = code.replace(/\\n$/, '');
      const id = 'cb_' + (++codeBlockSeq);
      CODE_STORE.set(id, { lang: cleanLang, code: cleanCode });
      if (CODE_STORE.size > 240) {
        const oldest = CODE_STORE.keys().next().value;
        CODE_STORE.delete(oldest);
      }
      const canPrev = isPreviewableBlock(cleanLang, cleanCode);
      const prevBtn = canPrev
        ? '<button class="code-btn preview-btn" data-art-preview="' + id + '" title="Открыть живой интерактивный предпросмотр">▶ Предпросмотр</button>'
        : '';
      blocks.push(
        '<div class="code-block">' +
          '<div class="code-head">' +
            '<span>' + esc(cleanLang) + '</span>' +
            '<div class="code-actions">' +
              prevBtn +
              '<button class="code-btn" data-save-code="' + id + '" title="Сохранить фрагмент в рабочую папку">💾 В папку</button>' +
              '<button class="code-copy code-btn" data-copy="' + id + '">Копировать</button>' +
            '</div>' +
          '</div>' +
          '<pre id="' + id + '">' + highlightCode(cleanCode, cleanLang) + '</pre>' +
        '</div>'
      );
      return '\\x00B' + i + '\\x00';
    });

    const lines = text.split('\\n');
    const out = [];
    let ul = false, ol = false;
    const closeL = () => {
      if (ul) { out.push('</ul>'); ul = false; }
      if (ol) { out.push('</ol>'); ol = false; }
    };
    const inl = (s) =>
      esc(s)
        .replace(/\`([^\`]+)\`/g, '<code class="inline">$1</code>')
        .replace(/\\[([^\\]]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
        .replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*])\\*([^*\\n]+)\\*(?!\\*)/g, '$1<em>$2</em>');

    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      const bm = line.match(/^\\x00B(\\d+)\\x00$/);
      if (bm) { closeL(); out.push(blocks[Number(bm[1])]); continue; }
      if (!line.trim()) { closeL(); continue; }

      // Horizontal rule
      if (/^\\s*(?:---|\\*\\*\\*|___)\\s*$/.test(line)) { closeL(); out.push('<hr/>'); continue; }

      // Markdown Table (| h1 | h2 | followed by | --- | --- |)
      if (line.includes('|') && li + 1 < lines.length && /^\\s*\\|?[\\s:-]+\\|[\\s|:-]+$/.test(lines[li + 1])) {
        closeL();
        const parseRow = (r) => r.trim().replace(/^\\|/, '').replace(/\\|$/, '').split('|').map((c) => c.trim());
        const headers = parseRow(line);
        li += 2;
        const rows = [];
        while (li < lines.length && lines[li].includes('|') && lines[li].trim()) {
          rows.push(parseRow(lines[li]));
          li++;
        }
        li--;
        let tbl = '<table><thead><tr>' + headers.map((h) => '<th>' + inl(h) + '</th>').join('') + '</tr></thead><tbody>';
        for (const r of rows) {
          tbl += '<tr>' + headers.map((_, ci) => '<td>' + inl(r[ci] || '') + '</td>').join('') + '</tr>';
        }
        tbl += '</tbody></table>';
        out.push(tbl);
        continue;
      }

      // Blockquote
      const bq = line.match(/^>\\s?(.*)$/);
      if (bq) { closeL(); out.push('<blockquote>' + inl(bq[1]) + '</blockquote>'); continue; }

      const hm = line.match(/^(#{1,3})\\s+(.*)$/);
      if (hm) { closeL(); out.push('<h' + hm[1].length + '>' + inl(hm[2]) + '</h' + hm[1].length + '>'); continue; }

      // Checklist item
      const chk = line.match(/^\\s*[-*]\\s+\\[([ xX])\\]\\s+(.*)$/);
      if (chk) {
        if (ol) { out.push('</ol>'); ol = false; }
        if (!ul) { out.push('<ul>'); ul = true; }
        const checked = chk[1].toLowerCase() === 'x';
        out.push('<li class="chk-item"><span>' + (checked ? '☑' : '☐') + '</span><span>' + inl(chk[2]) + '</span></li>');
        continue;
      }

      const um = line.match(/^\\s*[-*•]\\s+(.*)$/);
      if (um) { if (ol) { out.push('</ol>'); ol = false; } if (!ul) { out.push('<ul>'); ul = true; } out.push('<li>' + inl(um[1]) + '</li>'); continue; }
      const om = line.match(/^\\s*\\d+\\.\\s+(.*)$/);
      if (om) { if (ul) { out.push('</ul>'); ul = false; } if (!ol) { out.push('<ol>'); ol = true; } out.push('<li>' + inl(om[1]) + '</li>'); continue; }
      closeL();
      out.push('<p>' + inl(line) + '</p>');
    }
    closeL();
    return out.join('').replace(/\\x00B(\\d+)\\x00/g, (_, idx) => blocks[Number(idx)] || '');
  }

  document.addEventListener('click', async (e) => {
    const cp = e.target.closest('.code-copy');
    if (cp) {
      const stored = CODE_STORE.get(cp.dataset.copy);
      const pre = document.getElementById(cp.dataset.copy);
      const txt = stored ? stored.code : (pre ? pre.textContent || '' : '');
      if (txt) {
        navigator.clipboard?.writeText(txt).then(() => {
          cp.textContent = '✓ Скопировано';
          setTimeout(() => { cp.textContent = 'Копировать'; }, 1300);
        }).catch(() => {});
      }
      return;
    }
    const prev = e.target.closest('[data-art-preview]');
    if (prev) {
      const item = CODE_STORE.get(prev.dataset.artPreview);
      if (item && window.__openArtifactPreview) {
        window.__openArtifactPreview(item.code, item.lang);
      }
      return;
    }
    const sv = e.target.closest('[data-save-code]');
    if (sv) {
      const item = CODE_STORE.get(sv.dataset.saveCode);
      if (!item) return;
      const extMap = { html: 'html', htm: 'html', svg: 'svg', css: 'css', js: 'js', javascript: 'js', ts: 'ts', typescript: 'ts', py: 'py', python: 'py', json: 'json', sh: 'sh', bash: 'sh', sql: 'sql', md: 'md', mermaid: 'mmd' };
      const ext = extMap[(item.lang || '').toLowerCase()] || 'txt';
      const suggested = 'snippet_' + Date.now().toString().slice(-4) + '.' + ext;
      const fname = prompt('Имя файла для сохранения в рабочей папке:', suggested);
      if (!fname) return;
      try {
        const res = await api('/api/artifacts/save', { method: 'POST', body: { filename: fname, content: item.code } });
        sv.textContent = '✓ Сохранено';
        setTimeout(() => { sv.textContent = '💾 В папку'; }, 1800);
        if (res.displayPath) document.getElementById('composerStatus').textContent = '💾 Сохранено: ' + res.displayPath;
      } catch (err) {
        alert('Не удалось сохранить: ' + err.message);
      }
    }
  });

  // --- Live Speed HUD ---
  function setSpeedHud({ tokPerSec = 0, tokens = 0, live = false, reset = false, providerLabel = '' }) {
    const pill = document.getElementById('speedPill');
    const cloudReady = Boolean(S.cloud && S.cloud.active && S.cloud.readyCount > 0);
    pill.classList.toggle('live', live);
    pill.classList.toggle('offline', !S.connected && !cloudReady);
    const speedTxt = (Number(tokPerSec) || 0).toFixed(1) + ' ток/с';
    document.getElementById('hudSpeed').textContent = providerLabel ? speedTxt + ' · ' + providerLabel : speedTxt;
    document.getElementById('hudTokens').textContent = (Number(tokens) || 0) + ' ток.';
    if (reset) S.spark = [];
    if (tokPerSec > 0) {
      S.spark.push(Number(tokPerSec));
      if (S.spark.length > 18) S.spark.shift();
    }
    const line = document.getElementById('hudSpark');
    if (S.spark.length >= 2) {
      const mx = Math.max(10, ...S.spark);
      const sx = 42 / (S.spark.length - 1);
      line.setAttribute('points', S.spark.map((v, i) => (i * sx).toFixed(1) + ',' + (14 - Math.min(12, (v / mx) * 12)).toFixed(1)).join(' '));
    } else if (reset) {
      line.setAttribute('points', '0,13 42,13');
    }
  }

  // --- Popovers & Drawers management ---
  const closeAllPopovers = () => {
    ['slashPop', 'atPop', 'plusPop', 'modelPop', 'toolsHubPop'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove('show');
    });
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.popover') && !e.target.closest('#toolsHubPop') && !e.target.closest('#btnToolsHub') && !e.target.closest('#btnPlus') && !e.target.closest('#btnModelTrigger')) {
      closeAllPopovers();
    }
  });
  document.getElementById('btnToolsHub').addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = document.getElementById('toolsHubPop');
    const wasOpen = pop.classList.contains('show');
    closeAllPopovers();
    if (!wasOpen) pop.classList.add('show');
  });
  document.querySelectorAll('#toolsHubPop button, #toolsHubPop a').forEach((el) => {
    el.addEventListener('click', () => document.getElementById('toolsHubPop').classList.remove('show'));
  });

  const closeDrawers = () => {
    document.getElementById('drawerLeft').classList.remove('open');
    document.getElementById('drawerFiles').classList.remove('open');
    document.getElementById('drawerBrowser').classList.remove('open');
    document.getElementById('drawerImagine').classList.remove('open');
    document.getElementById('drawerGithub').classList.remove('open');
    document.getElementById('drawerVoice').classList.remove('open');
    document.getElementById('drawerStudio').classList.remove('open');
    document.getElementById('drawerMonitor').classList.remove('open');
    document.getElementById('drawerResources').classList.remove('open');
    document.getElementById('drawerMcp').classList.remove('open');
    document.getElementById('drawerCloud').classList.remove('open');
    document.getElementById('drawerBackdrop').classList.remove('show');
    document.getElementById('btnDrawerLeft').classList.remove('active');
    document.getElementById('btnDrawerFiles').classList.remove('active');
    document.getElementById('btnDrawerBrowser').classList.remove('active');
    document.getElementById('btnDrawerImagine').classList.remove('active');
    document.getElementById('btnDrawerGithub').classList.remove('active');
    document.getElementById('btnDrawerStudio').classList.remove('active');
    document.getElementById('btnDrawerMonitor').classList.remove('active');
    document.getElementById('btnDrawerResources').classList.remove('active');
    document.getElementById('btnDrawerMcp').classList.remove('active');
    document.getElementById('btnDrawerCloud').classList.remove('active');
    const apiBtn = document.getElementById('btnDrawerThirdPartyApi');
    if (apiBtn) apiBtn.classList.remove('active');
    if (window.__stopMonitorPoll) window.__stopMonitorPoll();
  };
  document.getElementById('drawerBackdrop').addEventListener('click', closeDrawers);
  document.getElementById('closeLeft').addEventListener('click', closeDrawers);
  document.getElementById('closeFiles').addEventListener('click', closeDrawers);
  document.getElementById('closeBrowser').addEventListener('click', closeDrawers);
  document.getElementById('closeImagine').addEventListener('click', closeDrawers);
  document.getElementById('closeGithub').addEventListener('click', closeDrawers);
  document.getElementById('closeVoice').addEventListener('click', closeDrawers);
  document.getElementById('closeStudio').addEventListener('click', closeDrawers);
  document.getElementById('closeMonitor').addEventListener('click', closeDrawers);
  document.getElementById('closeResources').addEventListener('click', closeDrawers);
  document.getElementById('closeMcp').addEventListener('click', closeDrawers);
  document.getElementById('closeCloud').addEventListener('click', closeDrawers);

  document.getElementById('btnDrawerLeft').addEventListener('click', () => {
    const isOpen = document.getElementById('drawerLeft').classList.contains('open');
    closeDrawers();
    if (!isOpen) {
      document.getElementById('drawerLeft').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('show');
      document.getElementById('btnDrawerLeft').classList.add('active');
    }
  });

  function openFileExplorer(dir = null) {
    const isOpen = document.getElementById('drawerFiles').classList.contains('open');
    closeDrawers();
    if (!isOpen || dir) {
      document.getElementById('drawerFiles').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('show');
      document.getElementById('btnDrawerFiles').classList.add('active');
      loadFileExplorer(dir || S.feDir || S.workspaceDir);
    }
  }
  document.getElementById('btnDrawerFiles').addEventListener('click', () => openFileExplorer());
  document.getElementById('btnPathTrigger').addEventListener('click', () => openFileExplorer(S.workspaceDir));

  function openBrowserDrawer() {
    const isOpen = document.getElementById('drawerBrowser').classList.contains('open');
    closeDrawers();
    if (!isOpen) {
      document.getElementById('drawerBrowser').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('show');
      document.getElementById('btnDrawerBrowser').classList.add('active');
      loadBrowserStatus();
    }
  }
  document.getElementById('btnDrawerBrowser').addEventListener('click', openBrowserDrawer);
  document.getElementById('dlBrowser').addEventListener('click', () => { closeDrawers(); openBrowserDrawer(); });

  // --- SSE stream reader helper (reused for pull, imagegen download, install, generate) ---
  async function readSseStream(url, bodyObj, onEvent) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-OllamaCode-Token': TOKEN },
      body: JSON.stringify(bodyObj || {}),
    });
    if (!resp.ok) {
      let msg = 'HTTP ' + resp.status;
      try { const j = await resp.json(); if (j.error) msg = j.error; } catch {}
      throw new Error(msg);
    }
    const reader = resp.body.getReader();
    const dec = new TextDecoder('utf-8');
    let buf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let sep;
      while ((sep = buf.indexOf('\\n\\n')) !== -1) {
        const chunk = buf.slice(0, sep);
        buf = buf.slice(sep + 2);
        let ev = 'message', ds = '';
        for (const l of chunk.split('\\n')) {
          if (l.startsWith('event:')) ev = l.slice(6).trim();
          else if (l.startsWith('data:')) ds += l.slice(5).trim();
        }
        if (ds) {
          try { onEvent(ev, JSON.parse(ds)); } catch {}
        }
      }
    }
  }

  // --- Local Uncensored Image Generation Studio (🎨 Right Drawer, v1.4.0) ---
  function switchImagineTab(tab = 'gen') {
    const isCfg = tab === 'config';
    document.querySelectorAll('[data-ig-tab]').forEach((b) => b.classList.toggle('active', b.dataset.igTab === tab));
    document.getElementById('igPaneGen').style.display = isCfg ? 'none' : 'flex';
    document.getElementById('igPaneConfig').style.display = isCfg ? 'flex' : 'none';
  }
  document.querySelectorAll('[data-ig-tab]').forEach((b) => {
    b.addEventListener('click', () => switchImagineTab(b.dataset.igTab));
  });
  document.getElementById('igOpenConfigQuickBtn').addEventListener('click', () => switchImagineTab('config'));
  document.getElementById('igFixConfigBtn').addEventListener('click', () => switchImagineTab('config'));

  function openImagineDrawer(tab = 'gen') {
    const isOpen = document.getElementById('drawerImagine').classList.contains('open');
    closeDrawers();
    if (!isOpen) {
      document.getElementById('drawerImagine').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('show');
      document.getElementById('btnDrawerImagine').classList.add('active');
      switchImagineTab(tab);
      loadImageGenStatus();
    }
  }
  document.getElementById('btnDrawerImagine').addEventListener('click', () => openImagineDrawer('gen'));
  document.getElementById('dlImagine').addEventListener('click', () => { closeDrawers(); openImagineDrawer('gen'); });

  function readImagineConfigFromForm() {
    const tri = (id) => {
      const v = document.getElementById(id).value;
      return v === 'on' ? true : v === 'off' ? false : null;
    };
    return {
      backend: document.getElementById('igBackendSelect').value || 'auto',
      gpuDeviceIndex: Number(document.getElementById('igGpuSelect').value) || 0,
      a1111Url: document.getElementById('igA1111Url').value.trim(),
      comfyUrl: document.getElementById('igComfyUrl').value.trim(),
      openaiImageUrl: document.getElementById('igOpenaiUrl').value.trim(),
      openaiImageModel: document.getElementById('igOpenaiModel').value.trim(),
      openaiImageApiKey: document.getElementById('igOpenaiKey').value.trim(),
      cloudflareAccountId: document.getElementById('igCfAccountId').value.trim(),
      cloudflareApiToken: document.getElementById('igCfToken').value.trim(),
      cloudflareImageModel: document.getElementById('igCfModel').value.trim() || '@cf/black-forest-labs/flux-1-schnell',
      pollinationsModel: document.getElementById('igPollinationsModel').value.trim() || 'flux',
      pollinationsApiKey: document.getElementById('igPollinationsKey').value.trim(),
      aihordeApiKey: document.getElementById('igAihordeKey').value.trim() || '0000000000',
      vramLimitPct: Number(document.getElementById('igVramSlider').value),
      cpuThreads: Number(document.getElementById('igCpuSlider').value) || 4,
      ramLimitPct: Number(document.getElementById('igRamSlider').value) || 70,
      quantType: document.getElementById('igQuantSelect').value || 'auto',
      sampler: document.getElementById('igSamplerSelect').value || 'euler_a',
      diffusionFa: document.getElementById('igFlagFa').checked,
      vaeTiling: document.getElementById('igFlagTiling').checked,
      unloadOllamaBeforeGen: document.getElementById('igFlagUnloadOllama').checked,
      autoFallbackOnError: document.getElementById('igFlagAutoFallback').checked,
      offloadToCpu: tri('igFlagOffload'),
      clipOnCpu: tri('igFlagClipCpu'),
      vaeOnCpu: tri('igFlagVaeCpu'),
    };
  }

  function updateImagineBackendFieldVisibility() {
    const b = document.getElementById('igBackendSelect').value;
    const isCloudImg = b === 'cloud_auto' || b === 'cloudflare_img' || b === 'pollinations' || b === 'aihorde';
    const isExt = b === 'a1111' || b === 'comfyui' || b === 'openai_api' || isCloudImg;
    document.getElementById('igExternalUrlBox').style.display = isExt ? 'flex' : 'none';
    document.getElementById('igA1111UrlWrap').style.display = b === 'a1111' ? 'block' : 'none';
    document.getElementById('igComfyUrlWrap').style.display = b === 'comfyui' ? 'block' : 'none';
    document.getElementById('igOpenaiUrlWrap').style.display = b === 'openai_api' ? 'flex' : 'none';
    document.getElementById('igCloudImgWrap').style.display = isCloudImg ? 'flex' : 'none';
    document.getElementById('igGpuSelectRow').style.display = (b === 'cpu' || isExt) ? 'none' : 'block';
  }

  function updateImagineResourcePreview() {
    const hw = S.imageGen?.hardware || { cpuCores: 4, ramTotalGb: 8, vramGb: 0, primaryGpu: null };
    const cfg = readImagineConfigFromForm();
    const totalVram = Number(hw.vramGb) || 0;
    const totalRam = Number(hw.ramTotalGb) || 8;
    const cores = Math.max(1, Number(hw.cpuCores) || 4);

    // Slider labels
    const vramBudgetGb = totalVram > 0 ? ((totalVram * cfg.vramLimitPct) / 100).toFixed(1) : '0.0';
    document.getElementById('igVramVal').textContent =
      cfg.vramLimitPct === 0
        ? '0% (CPU)'
        : cfg.vramLimitPct + '%' + (totalVram > 0 ? ' (' + vramBudgetGb + ' / ' + totalVram + ' ГБ)' : '');
    const cpuPct = Math.round((cfg.cpuThreads / cores) * 100);
    document.getElementById('igCpuVal').textContent = cfg.cpuThreads + ' / ' + cores + ' (' + cpuPct + '%)';
    const ramBudgetGb = ((totalRam * cfg.ramLimitPct) / 100).toFixed(1);
    document.getElementById('igRamVal').textContent = cfg.ramLimitPct + '% (' + ramBudgetGb + ' / ' + totalRam + ' ГБ)';

    // Live resource estimation matching backend formula
    const [w, h] = String(document.getElementById('igSize').value || '512x512').split('x').map(Number);
    const selFile = document.getElementById('igModelSelect').value;
    const modInfo = (S.imageGen?.installedModels || []).find((m) => m.filename === selFile);
    const isSdxl = (modInfo?.arch === 'sdxl') || w >= 1024 || h >= 1024;
    const isCpu = cfg.backend === 'cpu' || cfg.vramLimitPct === 0 || (!hw.primaryGpu && cfg.backend === 'auto');
    const budgetNum = Number(vramBudgetGb) || 0;
    const autoLow = !isCpu && (cfg.vramLimitPct <= 45 || (budgetNum > 0 && budgetNum <= 3.8));
    const autoMed = !isCpu && !autoLow && (cfg.vramLimitPct <= 72 || (budgetNum > 0 && budgetNum <= 6.5));
    const offload = cfg.offloadToCpu !== null ? cfg.offloadToCpu : (autoLow || (isSdxl && autoMed));
    const clipCpu = cfg.clipOnCpu !== null ? cfg.clipOnCpu : (autoLow || autoMed);
    const vaeCpu = cfg.vaeOnCpu !== null ? cfg.vaeOnCpu : autoLow;
    let quant = cfg.quantType;
    if (quant === 'auto') quant = isCpu ? (totalRam >= 14 ? 'q8_0' : 'q4_k') : (autoLow ? 'q8_0' : 'f16');

    const qMul = quant === 'q4_k' ? 0.36 : quant === 'q5_0' ? 0.44 : quant === 'q8_0' ? 0.58 : 1.0;
    const baseW = (isSdxl ? 6.2 : 2.0) * qMul;
    const pxF = Math.max(0.5, (w * h) / (512 * 512));
    const graphGb = (isSdxl ? 1.4 : 0.95) * Math.min(2.2, Math.sqrt(pxF)) * (cfg.diffusionFa ? 0.35 : 1.0);
    const vaeGb = (cfg.vaeTiling ? 0.25 : 0.85) * Math.min(2.0, pxF * 0.5);
    const clipGb = isSdxl ? 1.3 : 0.45;
    const estVram = isCpu ? 0 : Number(((offload ? baseW * 0.28 : baseW) + graphGb + (vaeCpu ? 0 : vaeGb) + (clipCpu ? 0 : clipGb)).toFixed(1));
    const estRam = isCpu
      ? Number((baseW + graphGb + vaeGb + clipGb + 0.5).toFixed(1))
      : Number(((offload ? baseW * 0.9 : baseW * 0.25) + (vaeCpu ? vaeGb : 0) + (clipCpu ? clipGb : 0) + 0.7).toFixed(1));

    const flags = [];
    if (cfg.diffusionFa) flags.push('FlashAttn');
    if (cfg.vaeTiling) flags.push('VAE-Tiling');
    if (!isCpu && offload) flags.push('Offload→RAM');
    if (!isCpu && clipCpu) flags.push('CLIP→CPU');
    if (!isCpu && vaeCpu) flags.push('VAE→CPU');
    flags.push(quant.toUpperCase());

    document.getElementById('igEstNumbers').textContent = 'VRAM ~' + estVram + ' ГБ · RAM ~' + estRam + ' ГБ';
    document.getElementById('igEstFlags').textContent = 'Режим: ' + (isCpu ? 'CPU · ' : 'GPU · ') + flags.join(' · ');

    const warnEl = document.getElementById('igEstWarn');
    const estBox = document.getElementById('igEstBox');
    let warnMsg = '';
    if (!isCpu && totalVram > 0 && estVram > totalVram * 0.92) {
      warnMsg = '⚠ Прогноз VRAM (~' + estVram + ' ГБ) близок к пределу видеокарты (' + totalVram + ' ГБ). Уменьшите ползунок GPU или размер картинки.';
    } else if (estRam > totalRam * 0.88) {
      warnMsg = '⚠ Прогноз RAM (~' + estRam + ' ГБ) близок к пределу ОЗУ (' + totalRam + ' ГБ). Выберите сжатие Q8_0 или Q4_K.';
    }
    warnEl.style.display = warnMsg ? 'block' : 'none';
    warnEl.textContent = warnMsg;
    estBox.classList.toggle('warn', Boolean(warnMsg));

    // Also update compact strip on Tab 1
    const bLabelMap = { auto: 'Авто', vulkan: 'Vulkan', cuda12: 'CUDA 12', rocm: 'ROCm', cpu: 'CPU', a1111: 'Forge/A1111', comfyui: 'ComfyUI', openai_api: 'Image API' };
    const gpuName = hw.primaryGpu ? hw.primaryGpu.name + (totalVram > 0 ? ' (' + totalVram + ' ГБ)' : '') : 'CPU (' + cores + ' пот.)';
    document.getElementById('igHwQuickText').textContent = (bLabelMap[cfg.backend] || cfg.backend) + ' · ' + gpuName;
    document.getElementById('igQuickEstText').textContent = (isCpu ? 'RAM ~' + estRam + ' ГБ' : 'VRAM ~' + estVram + ' ГБ') + ' · ' + cfg.cpuThreads + ' пот.';
  }

  function populateImagineConfigForm(ig) {
    const hw = ig?.hardware || {};
    const cfg = ig?.settings || {};
    const variants = ig?.installedVariants || {};

    // Hardware details card
    const cores = Math.max(1, Number(hw.cpuCores) || 4);
    const gpuLines = (hw.gpus && hw.gpus.length > 0)
      ? hw.gpus.map((g) => '• GPU ' + g.index + ': <strong>' + esc(g.name) + '</strong>' + (g.vramTotalMb ? ' (' + (g.vramTotalMb / 1024).toFixed(1) + ' ГБ VRAM)' : '') + (g.integrated ? ' [встроенная]' : '')).join('<br>')
      : '• Видеокарта с поддержкой ускорения не обнаружена (доступен CPU-движок)';
    document.getElementById('igHwDetails').innerHTML =
      '<div><strong>CPU:</strong> ' + esc(hw.cpuModel || 'CPU') + ' (' + cores + ' потоков)</div>' +
      '<div><strong>RAM:</strong> ' + (hw.ramFreeGb ?? '?') + ' ГБ свободно из ' + (hw.ramTotalGb ?? '?') + ' ГБ</div>' +
      '<div><strong>GPU:</strong><br>' + gpuLines + '</div>';
    document.getElementById('igHwRecBadge').textContent = hw.summary ? '💡 ' + hw.summary : '';

    // GPU selector dropdown
    const gpuSel = document.getElementById('igGpuSelect');
    gpuSel.innerHTML = '';
    if (hw.gpus && hw.gpus.length > 0) {
      for (const g of hw.gpus) {
        const opt = document.createElement('option');
        opt.value = String(g.index);
        opt.textContent = 'GPU ' + g.index + ': ' + g.name + (g.vramTotalMb ? ' (' + (g.vramTotalMb / 1024).toFixed(1) + ' ГБ)' : '') + (g.integrated ? ' [встроенная]' : ' [дискретная]');
        gpuSel.appendChild(opt);
      }
    } else {
      const opt = document.createElement('option');
      opt.value = '0';
      opt.textContent = 'GPU 0 (авто)';
      gpuSel.appendChild(opt);
    }

    // Variant installer badges
    const setVarUi = (btnId, lblId, isInst, sizeHint) => {
      const btn = document.getElementById(btnId);
      const lbl = document.getElementById(lblId);
      if (!btn || !lbl) return;
      btn.classList.toggle('installed', Boolean(isInst));
      lbl.textContent = isInst ? '✓ Установлен (переустановить)' : '⬇ Установить (' + sizeHint + ')';
      lbl.style.color = isInst ? 'var(--success)' : 'var(--text-muted)';
    };
    setVarUi('igInstallVarVulkan', 'igVarStatusVulkan', variants.vulkan, '~28 МБ');
    setVarUi('igInstallVarCuda', 'igVarStatusCuda', variants.cuda12, '~45 МБ');
    setVarUi('igInstallVarCpu', 'igVarStatusCpu', variants.cpu, '~19 МБ');
    setVarUi('igInstallVarRocm', 'igVarStatusRocm', variants.rocm, '~35 МБ');

    // Fill form inputs from saved settings
    document.getElementById('igBackendSelect').value = cfg.backend || 'auto';
    if ([...gpuSel.options].some((o) => o.value === String(cfg.gpuDeviceIndex ?? 0))) {
      gpuSel.value = String(cfg.gpuDeviceIndex ?? 0);
    }
    document.getElementById('igA1111Url').value = cfg.a1111Url || 'http://127.0.0.1:7860';
    document.getElementById('igComfyUrl').value = cfg.comfyUrl || 'http://127.0.0.1:8188';
    document.getElementById('igOpenaiUrl').value = cfg.openaiImageUrl || 'http://127.0.0.1:8080/v1/images/generations';
    document.getElementById('igOpenaiModel').value = cfg.openaiImageModel || '';
    document.getElementById('igOpenaiKey').value = cfg.openaiImageApiKey || '';
    document.getElementById('igCfAccountId').value = cfg.cloudflareAccountId || '';
    document.getElementById('igCfToken').value = cfg.cloudflareApiToken || '';
    document.getElementById('igCfModel').value = cfg.cloudflareImageModel || '@cf/black-forest-labs/flux-1-schnell';
    document.getElementById('igPollinationsModel').value = cfg.pollinationsModel || 'flux';
    document.getElementById('igPollinationsKey').value = cfg.pollinationsApiKey || '';
    document.getElementById('igAihordeKey').value = cfg.aihordeApiKey || '0000000000';

    const cpuSlider = document.getElementById('igCpuSlider');
    cpuSlider.max = String(cores);
    cpuSlider.value = String(Math.min(cores, Math.max(1, Number(cfg.cpuThreads) || Math.round(cores * 0.75))));
    document.getElementById('igVramSlider').value = String(cfg.vramLimitPct ?? 70);
    document.getElementById('igRamSlider').value = String(cfg.ramLimitPct ?? 70);
    document.getElementById('igQuantSelect').value = cfg.quantType || 'auto';
    document.getElementById('igSamplerSelect').value = cfg.sampler || 'euler_a';

    document.getElementById('igFlagFa').checked = cfg.diffusionFa !== false;
    document.getElementById('igFlagTiling').checked = cfg.vaeTiling !== false;
    document.getElementById('igFlagUnloadOllama').checked = cfg.unloadOllamaBeforeGen !== false;
    document.getElementById('igFlagAutoFallback').checked = cfg.autoFallbackOnError !== false;

    const setTri = (id, val) => {
      document.getElementById(id).value = val === true ? 'on' : val === false ? 'off' : 'auto';
    };
    setTri('igFlagOffload', cfg.offloadToCpu);
    setTri('igFlagClipCpu', cfg.clipOnCpu);
    setTri('igFlagVaeCpu', cfg.vaeOnCpu);

    updateImagineBackendFieldVisibility();
    updateImagineResourcePreview();
  }

  function renderImageStudio(ig) {
    S.imageGen = ig || null;
    const pill = document.getElementById('igEnginePill');
    const installBox = document.getElementById('igInstallBox');
    const sel = document.getElementById('igModelSelect');
    const gallery = document.getElementById('igGallery');
    const cnt = document.getElementById('igCount');
    const btnTop = document.getElementById('btnDrawerImagine');

    const hasSd = ig?.engine === 'sd-cpp';
    const hasWebui = ig?.engine === 'a1111';
    const hasComfy = ig?.engine === 'comfyui';
    const chosenB = ig?.settings?.backend || 'auto';
    const hasCloudImg = ig?.engine === 'cloud' || chosenB === 'cloud_auto' || chosenB === 'cloudflare_img' || chosenB === 'pollinations' || chosenB === 'aihorde';
    const hasEngine = hasCloudImg || hasSd || hasWebui || hasComfy || chosenB === 'openai_api';
    const models = ig?.installedModels || [];
    const instVars = ig?.installedVariants || {};
    const instList = Object.entries(instVars).filter(([, v]) => v).map(([k]) => k.toUpperCase());
    btnTop.classList.toggle('has-live', hasEngine && (models.length > 0 || hasCloudImg || hasWebui || hasComfy || chosenB === 'openai_api'));

    if (hasCloudImg) {
      pill.className = 'pill green';
      pill.textContent = chosenB === 'cloudflare_img'
        ? '● Cloudflare FLUX (облако)'
        : chosenB === 'aihorde'
          ? '● AI Horde GPU (облако)'
          : chosenB === 'pollinations'
            ? '● Pollinations.AI (облако)'
            : '● Облачный Failover-пул';
      installBox.style.display = 'none';
    } else if (hasSd) {
      pill.className = 'pill green';
      pill.textContent = '● sd.cpp готов' + (instList.length ? ' (' + instList.join(', ') + ')' : '');
      installBox.style.display = 'none';
    } else if (hasWebui) {
      pill.className = 'pill green';
      pill.textContent = '● Forge / A1111 активен';
      installBox.style.display = 'none';
    } else if (hasComfy) {
      pill.className = 'pill green';
      pill.textContent = '● ComfyUI активен';
      installBox.style.display = 'none';
    } else if (chosenB === 'openai_api') {
      pill.className = 'pill green';
      pill.textContent = '● Внешний Image API';
      installBox.style.display = 'none';
    } else {
      pill.className = 'pill yellow';
      pill.textContent = 'Движок не установлен';
      installBox.style.display = 'flex';
    }

    const libSub = document.getElementById('libIgEngineSub');
    if (libSub) {
      libSub.textContent = hasSd
        ? ' ✓ установлен (' + (instList.join(', ') || 'stable-diffusion.cpp') + ')'
        : hasWebui
          ? ' ✓ активен локальный WebUI (порт 7860)'
          : ' не установлен — нажмите кнопку справа для 1-клик установки';
    }

    const prevVal = sel.value;
    sel.innerHTML = '';
    if (models.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Нет скачанных моделей — нажмите «+ Модели»';
      sel.appendChild(opt);
    } else {
      for (const m of models) {
        const opt = document.createElement('option');
        opt.value = m.filename;
        opt.textContent = (m.name || m.filename) + ' (' + (m.sizeHuman || '') + ')';
        sel.appendChild(opt);
      }
      if (prevVal && models.some((m) => m.filename === prevVal)) sel.value = prevVal;
    }

    populateImagineConfigForm(ig);

    const imgs = ig?.gallery || [];
    cnt.textContent = String(imgs.length);
    const clearBtn = document.getElementById('igClearBtn');
    if (clearBtn) clearBtn.style.display = imgs.length > 0 ? 'inline-flex' : 'none';
    gallery.innerHTML = '';
    if (imgs.length === 0) {
      gallery.innerHTML = '<div style="grid-column:1/-1;font-size:12px;color:var(--text-soft);padding:12px 4px">Сгенерированные изображения появятся здесь и сохранятся в папку <code>~/.ollamacode/generated-images</code>.</div>';
    } else {
      for (const item of imgs) {
        const imgUrl = item.imageUrl || ('/api/imagegen/file/' + encodeURIComponent(item.id) + '?token=' + encodeURIComponent(TOKEN));
        const card = document.createElement('div');
        card.className = 'ig-card';
        const metaTip = (item.prompt || '') + (item.backendUsed ? ' [' + item.backendUsed + ']' : '');
        card.innerHTML =
          '<img src="' + esc(imgUrl) + '" alt="' + esc(item.prompt || '') + '" title="' + esc(metaTip) + '" />' +
          '<div class="ig-card-foot">' +
            '<span class="ig-card-prompt" title="' + esc(metaTip) + '">' + esc(item.prompt || item.id) + '</span>' +
            '<div style="display:flex;gap:3px;flex-shrink:0">' +
              '<button class="btn btn-sm" data-ig-act="attach" style="padding:2px 6px;font-size:10.5px" title="Прикрепить в чат">📎</button>' +
              '<button class="btn btn-sm btn-danger" data-ig-act="delete" style="padding:2px 6px;font-size:10.5px" title="Удалить картинку">🗑</button>' +
            '</div>' +
          '</div>';
        card.querySelector('img').addEventListener('click', () => openLightbox(imgUrl, { generatedImageId: item.id }));
        card.querySelector('[data-ig-act="attach"]').addEventListener('click', () => attachGeneratedImage(item.id));
        card.querySelector('[data-ig-act="delete"]').addEventListener('click', () => deleteGeneratedImage(item.id));
        gallery.appendChild(card);
      }
    }
  }

  async function saveImagineSettings(patch = null, returnToGen = false) {
    const payload = patch || readImagineConfigFromForm();
    try {
      const res = await api('/api/imagegen/settings', { method: 'POST', body: payload });
      if (res.imageGen) renderImageStudio(res.imageGen);
      if (returnToGen) switchImagineTab('gen');
      return res;
    } catch (err) {
      alert('Не удалось сохранить настройки: ' + err.message);
      return null;
    }
  }

  async function autoTuneImagineHardware() {
    const btn = document.getElementById('igAutoTuneBtn');
    btn.disabled = true;
    try {
      const res = await api('/api/imagegen/auto-config', { method: 'POST', body: {} });
      if (res.imageGen) renderImageStudio(res.imageGen);
      const badge = document.getElementById('igHwRecBadge');
      if (badge && res.hardware) {
        badge.textContent = '✓ Применено: ' + res.hardware.profileName + ' — ' + res.hardware.summary;
      }
    } catch (err) {
      alert('Ошибка автонастройки: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  }

  function applyImaginePreset(preset) {
    const cores = Math.max(1, Number(S.imageGen?.hardware?.cpuCores) || 4);
    if (preset === 'safe') {
      document.getElementById('igVramSlider').value = '35';
      document.getElementById('igCpuSlider').value = String(Math.max(1, Math.round(cores * 0.6)));
      document.getElementById('igRamSlider').value = '65';
      document.getElementById('igQuantSelect').value = 'q8_0';
      document.getElementById('igFlagFa').checked = true;
      document.getElementById('igFlagTiling').checked = true;
      document.getElementById('igFlagOffload').value = 'on';
      document.getElementById('igFlagClipCpu').value = 'on';
      document.getElementById('igFlagVaeCpu').value = 'on';
    } else if (preset === 'balanced') {
      document.getElementById('igVramSlider').value = '70';
      document.getElementById('igCpuSlider').value = String(Math.max(1, Math.round(cores * 0.75)));
      document.getElementById('igRamSlider').value = '75';
      document.getElementById('igQuantSelect').value = 'auto';
      document.getElementById('igFlagFa').checked = true;
      document.getElementById('igFlagTiling').checked = true;
      document.getElementById('igFlagOffload').value = 'auto';
      document.getElementById('igFlagClipCpu').value = 'auto';
      document.getElementById('igFlagVaeCpu').value = 'auto';
    } else if (preset === 'max') {
      document.getElementById('igVramSlider').value = '95';
      document.getElementById('igCpuSlider').value = String(cores);
      document.getElementById('igRamSlider').value = '90';
      document.getElementById('igQuantSelect').value = 'f16';
      document.getElementById('igFlagFa').checked = true;
      document.getElementById('igFlagTiling').checked = false;
      document.getElementById('igFlagOffload').value = 'off';
      document.getElementById('igFlagClipCpu').value = 'off';
      document.getElementById('igFlagVaeCpu').value = 'off';
    } else if (preset === 'cpu') {
      document.getElementById('igBackendSelect').value = 'cpu';
      document.getElementById('igVramSlider').value = '0';
      document.getElementById('igCpuSlider').value = String(Math.max(1, Math.round(cores * 0.85)));
      document.getElementById('igRamSlider').value = '75';
      document.getElementById('igQuantSelect').value = 'q8_0';
    }
    updateImagineBackendFieldVisibility();
    updateImagineResourcePreview();
  }

  async function deleteGeneratedImage(id) {
    try {
      const res = await api('/api/imagegen/delete-image', { method: 'POST', body: { id } });
      if (res.imageGen) renderImageStudio(res.imageGen);
      else await loadImageGenStatus();
    } catch (err) {
      alert('Не удалось удалить картинку: ' + err.message);
    }
  }

  async function clearGeneratedGallery() {
    if (!confirm('Удалить все сгенерированные изображения из галереи?')) return;
    try {
      const res = await api('/api/imagegen/delete-image', { method: 'POST', body: { all: true } });
      if (res.imageGen) renderImageStudio(res.imageGen);
      else await loadImageGenStatus();
    } catch (err) {
      alert('Не удалось очистить галерею: ' + err.message);
    }
  }
  document.getElementById('igClearBtn').addEventListener('click', clearGeneratedGallery);

  async function loadImageGenStatus() {
    try {
      const res = await api('/api/imagegen/status');
      renderImageStudio(res.imageGen || res);
      if (document.getElementById('pullModal').classList.contains('show') && S.libCategory === 'image-gen') {
        renderModelLibrary();
      }
    } catch {}
  }

  async function installImageEngine(variant = 'vulkan', targetWrap = 'ig') {
    const isLib = targetWrap === 'lib';
    const isCfg = targetWrap === 'cfg';
    const w = document.getElementById(isLib ? 'pullProgWrap' : isCfg ? 'igCfgProgWrap' : 'igProgWrap');
    const t = document.getElementById(isLib ? 'pullProgTxt' : isCfg ? 'igCfgProgTxt' : 'igProgTxt');
    const b = document.getElementById(isLib ? 'pullProgBar' : isCfg ? 'igCfgProgBar' : 'igProgBar');
    w.style.display = 'flex';
    t.textContent = 'Подготовка загрузки stable-diffusion.cpp (' + variant.toUpperCase() + ')...';
    b.style.width = '5%';
    try {
      await readSseStream('/api/imagegen/install-engine', { variant }, (ev, d) => {
        if (ev === 'progress') {
          if (typeof d.pct === 'number') b.style.width = Math.max(5, Math.min(100, d.pct)) + '%';
          t.textContent = d.status || 'Установка...';
        } else if (ev === 'done') {
          b.style.width = '100%';
          t.textContent = '✓ Движок ' + (d.variant || variant).toUpperCase() + ' установлен!';
        } else if (ev === 'error') {
          t.textContent = '✗ ' + (d.message || 'Ошибка установки');
        }
      });
      await loadImageGenStatus();
    } catch (err) {
      t.textContent = '✗ ' + err.message;
    }
  }

  async function downloadImageModel(payload) {
    const w = document.getElementById('pullProgWrap');
    const t = document.getElementById('pullProgTxt');
    const b = document.getElementById('pullProgBar');
    w.style.display = 'flex';
    t.textContent = 'Подключение к HuggingFace...';
    b.style.width = '3%';
    try {
      await readSseStream('/api/imagegen/download-model', payload, (ev, d) => {
        if (ev === 'progress') {
          if (typeof d.pct === 'number') b.style.width = Math.max(3, Math.min(100, d.pct)) + '%';
          t.textContent = d.status || 'Загрузка...';
        } else if (ev === 'done') {
          b.style.width = '100%';
          t.textContent = '✓ Модель ' + (d.filename || '') + ' скачана и готова!';
        } else if (ev === 'error') {
          t.textContent = '✗ ' + (d.message || 'Ошибка загрузки');
        }
      });
      await loadImageGenStatus();
    } catch (err) {
      t.textContent = '✗ ' + err.message;
    }
  }

  async function deleteImageModel(filename) {
    if (!confirm('Удалить локальную модель ' + filename + '?')) return;
    try {
      await api('/api/imagegen/delete-model', { method: 'POST', body: { filename } });
      await loadImageGenStatus();
    } catch (err) {
      alert('Ошибка удаления: ' + err.message);
    }
  }

  async function attachGeneratedImage(id) {
    try {
      const res = await api('/api/imagegen/attach', { method: 'POST', body: { id } });
      if (res.attachment) {
        S.pendingAttachments.push(res.attachment);
        renderPendingAtts();
        closeDrawers();
        msgInput.focus();
      }
    } catch (err) {
      alert('Не удалось прикрепить изображение: ' + err.message);
    }
  }

  function showImagineErrorHelper(message, diagnosis = null) {
    const box = document.getElementById('igErrorHelper');
    document.getElementById('igErrTitle').textContent = diagnosis?.shortTitle || 'Ошибка генерации изображения';
    document.getElementById('igErrMsg').textContent = message || 'Неизвестная ошибка';
    const hasCpu = Boolean(S.imageGen?.installedVariants?.cpu);
    document.getElementById('igFixCpuBtn').textContent = hasCpu ? '🖥️ Переключить на CPU' : '⬇ Установить CPU-движок';
    box.classList.add('show');
  }

  async function generateLocalImage() {
    const prompt = document.getElementById('igPrompt').value.trim();
    if (!prompt) { alert('Введите описание (промпт) изображения.'); return; }
    const model = document.getElementById('igModelSelect').value;
    const negPrompt = document.getElementById('igNegPrompt').value.trim();
    const [width, height] = String(document.getElementById('igSize').value || '512x512').split('x').map(Number);
    const steps = Number(document.getElementById('igSteps').value) || 20;
    const cfgScale = Number(document.getElementById('igCfg').value) || 7;
    const seed = Number(document.getElementById('igSeed').value);

    const btn = document.getElementById('igGenBtn');
    const w = document.getElementById('igProgWrap');
    const t = document.getElementById('igProgTxt');
    const b = document.getElementById('igProgBar');
    document.getElementById('igErrorHelper').classList.remove('show');
    btn.disabled = true;
    w.style.display = 'flex';
    b.style.width = '5%';
    t.textContent = 'Запуск генерации...';

    try {
      await readSseStream('/api/imagegen/generate', {
        modelFile: model, prompt, negativePrompt: negPrompt, width, height, steps, cfg: cfgScale, seed,
      }, (ev, d) => {
        if (ev === 'progress') {
          if (typeof d.pct === 'number') b.style.width = Math.max(5, Math.min(100, d.pct)) + '%';
          t.textContent = d.status || 'Генерация...';
        } else if (ev === 'done') {
          b.style.width = '100%';
          t.textContent = '✓ Готово за ' + ((d.elapsedMs || 0) / 1000).toFixed(1) + 'с' + (d.backendUsed ? ' (' + d.backendUsed + ')' : '') + '!';
        } else if (ev === 'error') {
          t.textContent = '✗ ' + (d.diagnosis?.shortTitle || d.message || 'Ошибка генерации');
          showImagineErrorHelper(d.message, d.diagnosis || null);
        }
      });
      await loadImageGenStatus();
    } catch (err) {
      t.textContent = '✗ ' + err.message;
      showImagineErrorHelper(err.message, null);
    } finally {
      btn.disabled = false;
    }
  }

  document.getElementById('igInstallVulkan').addEventListener('click', () => installImageEngine('vulkan', 'ig'));
  document.getElementById('igInstallCudaQuick').addEventListener('click', () => installImageEngine('cuda12', 'ig'));
  document.getElementById('igInstallCpu').addEventListener('click', () => installImageEngine('cpu', 'ig'));
  document.querySelectorAll('[data-install-variant]').forEach((btn) => {
    btn.addEventListener('click', () => installImageEngine(btn.dataset.installVariant, 'cfg'));
  });
  document.querySelectorAll('[data-ig-preset]').forEach((btn) => {
    btn.addEventListener('click', () => applyImaginePreset(btn.dataset.igPreset));
  });
  ['igBackendSelect', 'igGpuSelect', 'igVramSlider', 'igCpuSlider', 'igRamSlider', 'igQuantSelect', 'igSamplerSelect', 'igFlagFa', 'igFlagTiling', 'igFlagOffload', 'igFlagClipCpu', 'igFlagVaeCpu', 'igSize'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => { updateImagineBackendFieldVisibility(); updateImagineResourcePreview(); });
    el.addEventListener('change', () => { updateImagineBackendFieldVisibility(); updateImagineResourcePreview(); });
  });
  document.getElementById('igSaveConfigBtn').addEventListener('click', () => saveImagineSettings(null, true));
  document.getElementById('igAutoTuneBtn').addEventListener('click', autoTuneImagineHardware);
  document.getElementById('igHwRescanBtn').addEventListener('click', loadImageGenStatus);

  document.getElementById('igFixLowVramBtn').addEventListener('click', async () => {
    applyImaginePreset('safe');
    await saveImagineSettings(null, false);
    document.getElementById('igSize').value = '512x512';
    document.getElementById('igErrorHelper').classList.remove('show');
    generateLocalImage();
  });
  document.getElementById('igFixCpuBtn').addEventListener('click', async () => {
    const hasCpu = Boolean(S.imageGen?.installedVariants?.cpu);
    if (!hasCpu) {
      await installImageEngine('cpu', 'ig');
    }
    applyImaginePreset('cpu');
    await saveImagineSettings(null, false);
    document.getElementById('igErrorHelper').classList.remove('show');
    generateLocalImage();
  });

  document.getElementById('igOpenLibBtn').addEventListener('click', () => { closeDrawers(); openPullModal('image-gen'); });
  document.getElementById('igGenBtn').addEventListener('click', generateLocalImage);
  document.getElementById('igRefreshBtn').addEventListener('click', loadImageGenStatus);
  document.getElementById('igModelSelect').addEventListener('change', (e) => {
    const fn = e.target.value;
    const info = (S.imageGen?.installedModels || []).find((m) => m.filename === fn);
    if (info) {
      if (info.width && info.height) {
        const sz = info.width + 'x' + info.height;
        const sel = document.getElementById('igSize');
        if ([...sel.options].some((o) => o.value === sz)) sel.value = sz;
      }
      if (info.steps) document.getElementById('igSteps').value = info.steps;
      if (info.cfg) document.getElementById('igCfg').value = info.cfg;
    }
    updateImagineResourcePreview();
  });

  // --- GitHub Repositories & Full Project Control Drawer ---
  function ghNotify(msg, isErr = false) {
    const bar = document.getElementById('ghMsgBar');
    if (!msg) { bar.style.display = 'none'; return; }
    bar.style.display = 'block';
    bar.style.color = isErr ? 'var(--danger)' : 'var(--success)';
    bar.textContent = msg;
  }

  function switchGhTab(tab) {
    S.ghTab = tab;
    document.querySelectorAll('#ghTabs .gh-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.ghTab === tab);
    });
    ['projects', 'git', 'pr', 'actions'].forEach((id) => {
      const p = document.getElementById('ghPane-' + id);
      if (p) p.classList.toggle('active', id === tab);
    });
    if (tab === 'pr' || tab === 'actions') loadGithubDetails();
  }
  document.querySelectorAll('#ghTabs .gh-tab').forEach((b) => {
    b.addEventListener('click', () => switchGhTab(b.dataset.ghTab));
  });

  function openGithubDrawer(tab = null) {
    const isOpen = document.getElementById('drawerGithub').classList.contains('open');
    closeDrawers();
    if (!isOpen || tab) {
      document.getElementById('drawerGithub').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('show');
      document.getElementById('btnDrawerGithub').classList.add('active');
      if (tab) switchGhTab(tab);
      loadGithubStatus(true);
    }
  }
  document.getElementById('btnDrawerGithub').addEventListener('click', () => openGithubDrawer());
  document.getElementById('dlGithub').addEventListener('click', () => { closeDrawers(); openGithubDrawer(); });

  function renderGithubReposList() {
    const box = document.getElementById('ghReposList');
    const q = (document.getElementById('ghRepoSearch').value || '').trim().toLowerCase();
    const list = (S.ghRepos || []).filter((r) => {
      if (!q) return true;
      return (r.fullName + ' ' + r.description + ' ' + r.language).toLowerCase().includes(q);
    });
    box.innerHTML = '';
    if (!list.length) {
      box.innerHTML = '<div style="font-size:12px;color:var(--text-soft);padding:6px 2px">Репозитории не найдены</div>';
      return;
    }
    for (const r of list.slice(0, 40)) {
      const card = document.createElement('div');
      card.className = 'gh-card';
      card.innerHTML =
        '<div class="gh-card-row">' +
          '<span style="font-weight:600;font-size:12.5px;word-break:break-all">' + esc(r.fullName) + '</span>' +
          '<button class="btn btn-sm ' + (r.connected ? '' : 'btn-primary') + '">' + (r.connected ? 'Открыть' : 'Подключить') + '</button>' +
        '</div>' +
        '<div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center">' +
          '<span class="pill">' + (r.private ? '🔒 Private' : '🌐 Public') + '</span>' +
          (r.language ? '<span class="pill blue">' + esc(r.language) + '</span>' : '') +
          (r.stars ? '<span class="pill">★ ' + r.stars + '</span>' : '') +
          (r.connected ? '<span class="pill green">✓ Локально</span>' : '') +
        '</div>' +
        (r.description ? '<div style="font-size:11.5px;color:var(--text-muted)">' + esc(r.description) + '</div>' : '');
      card.querySelector('button').addEventListener('click', async () => {
        if (r.connected && r.localPath) {
          await switchGithubProject(r.localPath);
        } else {
          await connectGithubRepo(r.fullName, r.cloneUrl);
        }
      });
      box.appendChild(card);
    }
  }

  function renderGithubDrawer(gh) {
    S.github = gh || null;
    const accPill = document.getElementById('ghAccPill');
    const logoutBtn = document.getElementById('ghLogoutBtn');
    const authBox = document.getElementById('ghAuthBox');
    const myReposWrap = document.getElementById('ghMyReposWrap');
    const btnTop = document.getElementById('btnDrawerGithub');

    const isLive = Boolean(gh?.authenticated || gh?.activeRepo?.isGitRepo || (gh?.connectedRepos?.length || 0) > 0);
    btnTop.classList.toggle('has-live', isLive);

    if (gh?.authenticated && gh?.user) {
      accPill.className = 'pill green';
      accPill.textContent = '● @' + gh.user.login;
      logoutBtn.style.display = 'inline-flex';
      authBox.style.display = 'none';
      myReposWrap.style.display = 'flex';
    } else if (gh?.authenticated) {
      accPill.className = 'pill green';
      accPill.textContent = '● GitHub подключён';
      logoutBtn.style.display = 'inline-flex';
      authBox.style.display = 'none';
      myReposWrap.style.display = 'flex';
    } else {
      accPill.className = 'pill';
      accPill.textContent = gh?.gitInstalled ? 'Без аккаунта (публичные репо)' : 'Git не установлен';
      logoutBtn.style.display = 'none';
      authBox.style.display = 'flex';
      myReposWrap.style.display = 'none';
    }

    // Connected projects list
    const conn = gh?.connectedRepos || [];
    document.getElementById('ghConnCount').textContent = String(conn.length);
    const connBox = document.getElementById('ghConnectedList');
    connBox.innerHTML = '';
    if (!conn.length) {
      connBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Пока нет подключённых проектов. Введите <code>owner/repo</code> выше или выберите из списка репозиториев.</div>';
    } else {
      for (const p of conn) {
        const card = document.createElement('div');
        card.className = 'gh-card' + (p.isActive ? ' active-proj' : '');
        card.innerHTML =
          '<div class="gh-card-row">' +
            '<span style="font-weight:700;font-size:12.5px;word-break:break-all">' + (p.isActive ? '● ' : '') + esc(p.fullName) + '</span>' +
            '<div style="display:flex;gap:4px;flex-shrink:0">' +
              (p.isActive
                ? '<span class="pill green">Активен</span>'
                : '<button class="btn btn-sm btn-primary" data-act="open">Открыть</button>') +
              '<button class="btn btn-sm" data-act="rm" title="Убрать из списка">✕</button>' +
            '</div>' +
          '</div>' +
          '<div style="font-size:11px;color:var(--text-soft);word-break:break-all">' + esc(p.localPath) + '</div>';
        const openB = card.querySelector('[data-act="open"]');
        if (openB) openB.addEventListener('click', () => switchGithubProject(p.localPath));
        card.querySelector('[data-act="rm"]').addEventListener('click', async () => {
          const res = await api('/api/github/disconnect', { method: 'POST', body: { target: p.fullName } });
          renderGithubDrawer(res.github);
        });
        connBox.appendChild(card);
      }
    }

    // Local Git tab
    const active = gh?.activeRepo;
    const noGit = document.getElementById('ghNoGitBox');
    const gitCtrl = document.getElementById('ghGitControls');
    if (!active?.isGitRepo) {
      noGit.style.display = 'block';
      gitCtrl.style.display = 'none';
      return;
    }
    noGit.style.display = 'none';
    gitCtrl.style.display = 'flex';

    document.getElementById('ghActiveRepoName').textContent = active.githubRepo || active.repoRoot;
    document.getElementById('ghActiveRepoPath').textContent = active.repoRoot || '';
    document.getElementById('ghSyncPill').textContent = (active.ahead || 0) + '↑ ' + (active.behind || 0) + '↓';

    const brSel = document.getElementById('ghBranchSelect');
    brSel.innerHTML = '';
    const branches = active.branches || [];
    if (branches.length) {
      for (const b of branches) {
        const opt = document.createElement('option');
        opt.value = b.name;
        opt.textContent = (b.current ? '⎇ ' : '') + b.name;
        if (b.current) opt.selected = true;
        brSel.appendChild(opt);
      }
    } else if (active.branch) {
      const opt = document.createElement('option');
      opt.value = active.branch;
      opt.textContent = '⎇ ' + active.branch;
      brSel.appendChild(opt);
    }

    const files = active.files || [];
    document.getElementById('ghChangesCount').textContent = String(files.length);
    const fBox = document.getElementById('ghFilesList');
    fBox.innerHTML = '';
    if (!files.length) {
      fBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Чистое дерево — все изменения зафиксированы.</div>';
    } else {
      for (const f of files.slice(0, 40)) {
        const stCls = f.untracked || f.status.includes('A') ? 'add' : f.status.includes('D') ? 'del' : 'mod';
        const row = document.createElement('div');
        row.className = 'gh-file-row';
        row.innerHTML = '<span class="gh-st ' + stCls + '">' + esc(f.status) + '</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(f.path) + '</span>';
        fBox.appendChild(row);
      }
    }

    const cBox = document.getElementById('ghCommitsList');
    cBox.innerHTML = '';
    const commits = active.commits || [];
    if (!commits.length) {
      cBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Коммитов пока нет</div>';
    } else {
      for (const c of commits.slice(0, 8)) {
        const card = document.createElement('div');
        card.className = 'gh-card';
        card.style.padding = '6px 8px';
        card.innerHTML =
          '<div style="font-size:12px;font-weight:600">' + esc(c.subject) + '</div>' +
          '<div style="font-size:11px;color:var(--text-soft)"><code>' + esc(c.hash) + '</code> · ' + esc(c.author) + ' · ' + esc(c.relDate) + '</div>';
        cBox.appendChild(card);
      }
    }
  }

  async function loadGithubStatus(alsoLoadRepos = false) {
    try {
      const res = await api('/api/github/status');
      renderGithubDrawer(res.github);
      if (alsoLoadRepos && res.github?.authenticated) {
        loadGithubRepos();
      }
    } catch (err) {
      ghNotify('Ошибка: ' + err.message, true);
    }
  }

  async function loadGithubRepos() {
    try {
      const res = await api('/api/github/repos');
      S.ghRepos = res.repos || [];
      renderGithubReposList();
    } catch {}
  }

  async function connectGithubRepo(repo, cloneUrl = null) {
    ghNotify('Клонирование и подключение ' + repo + '...');
    try {
      const res = await api('/api/github/connect', {
        method: 'POST',
        body: { repo, cloneUrl, switchWorkspace: true },
      });
      renderGithubDrawer(res.github);
      await loadState(false);
      if (res.github?.authenticated) loadGithubRepos();
      ghNotify('✓ Проект ' + res.project.fullName + ' подключён! Рабочая папка обновлена.');
      switchGhTab('git');
    } catch (err) {
      ghNotify('✗ ' + err.message, true);
    }
  }

  async function switchGithubProject(localPath) {
    try {
      const res = await api('/api/github/switch', { method: 'POST', body: { localPath } });
      renderGithubDrawer(res.github);
      await loadState(false);
      ghNotify('✓ Переключено на проект: ' + res.workspaceDir);
      switchGhTab('git');
    } catch (err) {
      ghNotify('✗ ' + err.message, true);
    }
  }

  async function loadGithubDetails() {
    const prBox = document.getElementById('ghPrList');
    const isBox = document.getElementById('ghIssuesList');
    const rBox = document.getElementById('ghRunsList');
    prBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Загрузка...</div>';
    isBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Загрузка...</div>';
    rBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Загрузка...</div>';

    try {
      const d = await api('/api/github/details');

      // PRs
      prBox.innerHTML = '';
      if (d.prsError) {
        prBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">' + esc(d.prsError) + '</div>';
      } else if (!d.prs?.length) {
        prBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Открытых Pull Requests нет</div>';
      } else {
        for (const p of d.prs) {
          const card = document.createElement('div');
          card.className = 'gh-card';
          card.innerHTML =
            '<div class="gh-card-row">' +
              '<a href="' + esc(p.htmlUrl) + '" target="_blank" rel="noopener noreferrer" style="color:var(--text);font-weight:600;font-size:12.5px;text-decoration:none">#' + p.number + ' ' + esc(p.title) + '</a>' +
              '<button class="btn btn-sm btn-success" data-act="merge">✓ Merge</button>' +
            '</div>' +
            '<div style="font-size:11px;color:var(--text-soft)">' + esc(p.head) + ' → ' + esc(p.base) + ' · @' + esc(p.author) + '</div>';
          card.querySelector('[data-act="merge"]').addEventListener('click', async () => {
            if (!confirm('Слить PR #' + p.number + '?')) return;
            try {
              await api('/api/github/pr', { method: 'POST', body: { action: 'merge', number: p.number } });
              ghNotify('✓ PR #' + p.number + ' успешно слит!');
              loadGithubDetails();
            } catch (err) { ghNotify('✗ ' + err.message, true); }
          });
          prBox.appendChild(card);
        }
      }

      // Issues
      isBox.innerHTML = '';
      if (d.issuesError) {
        isBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">' + esc(d.issuesError) + '</div>';
      } else if (!d.issues?.length) {
        isBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Открытых Issues нет</div>';
      } else {
        for (const i of d.issues) {
          const card = document.createElement('div');
          card.className = 'gh-card';
          card.innerHTML =
            '<div class="gh-card-row">' +
              '<a href="' + esc(i.htmlUrl) + '" target="_blank" rel="noopener noreferrer" style="color:var(--text);font-weight:600;font-size:12.5px;text-decoration:none">#' + i.number + ' ' + esc(i.title) + '</a>' +
              '<button class="btn btn-sm" data-act="close">Закрыть</button>' +
            '</div>' +
            '<div style="font-size:11px;color:var(--text-soft)">@' + esc(i.author) + (i.labels?.length ? ' · ' + esc(i.labels.join(', ')) : '') + '</div>';
          card.querySelector('[data-act="close"]').addEventListener('click', async () => {
            try {
              await api('/api/github/issue', { method: 'POST', body: { action: 'close', number: i.number } });
              ghNotify('✓ Issue #' + i.number + ' закрыта');
              loadGithubDetails();
            } catch (err) { ghNotify('✗ ' + err.message, true); }
          });
          isBox.appendChild(card);
        }
      }

      // Actions runs
      rBox.innerHTML = '';
      if (d.runsError) {
        rBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">' + esc(d.runsError) + '</div>';
      } else if (!d.runs?.length) {
        rBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Запусков GitHub Actions пока нет</div>';
      } else {
        for (const r of d.runs) {
          const pillCls = r.conclusion === 'success' ? 'green' : r.conclusion === 'failure' ? 'yellow' : 'blue';
          const card = document.createElement('div');
          card.className = 'gh-card';
          card.innerHTML =
            '<div class="gh-card-row">' +
              '<a href="' + esc(r.htmlUrl) + '" target="_blank" rel="noopener noreferrer" style="color:var(--text);font-weight:600;font-size:12.5px;text-decoration:none">' + esc(r.name) + '</a>' +
              '<span class="pill ' + pillCls + '">' + esc(r.conclusion || r.status) + '</span>' +
            '</div>' +
            '<div style="font-size:11px;color:var(--text-soft)">⎇ ' + esc(r.branch) + ' · ' + esc(r.title) + '</div>';
          rBox.appendChild(card);
        }
      }
    } catch (err) {
      ghNotify('✗ ' + err.message, true);
    }
  }

  document.getElementById('ghRefreshAll').addEventListener('click', () => { ghNotify(''); loadGithubStatus(true); });
  document.getElementById('ghRepoSearch').addEventListener('input', renderGithubReposList);
  document.getElementById('ghAuthBtn').addEventListener('click', async () => {
    const tok = document.getElementById('ghTokenInput').value.trim();
    if (!tok) return;
    ghNotify('Проверка токена GitHub...');
    try {
      const res = await api('/api/github/auth', { method: 'POST', body: { token: tok } });
      document.getElementById('ghTokenInput').value = '';
      renderGithubDrawer(res.github);
      loadGithubRepos();
      ghNotify('✓ Аккаунт @' + res.user.login + ' подключён!');
    } catch (err) { ghNotify('✗ ' + err.message, true); }
  });
  document.getElementById('ghCliAuthBtn').addEventListener('click', async () => {
    ghNotify('Поиск авторизации gh CLI...');
    try {
      const res = await api('/api/github/auth', { method: 'POST', body: { fromGhCli: true } });
      renderGithubDrawer(res.github);
      loadGithubRepos();
      ghNotify('✓ Подхвачен аккаунт @' + res.user.login + ' из gh CLI!');
    } catch (err) { ghNotify('✗ ' + err.message, true); }
  });
  document.getElementById('ghLogoutBtn').addEventListener('click', async () => {
    const res = await api('/api/github/logout', { method: 'POST', body: {} });
    S.ghRepos = [];
    renderGithubDrawer(res.github);
    ghNotify('Вы вышли из аккаунта GitHub.');
  });
  document.getElementById('ghCloneBtn').addEventListener('click', () => {
    const v = document.getElementById('ghCloneInput').value.trim();
    if (v) connectGithubRepo(v);
  });
  document.getElementById('ghToggleCreateRepo').addEventListener('click', () => {
    const f = document.getElementById('ghCreateRepoForm');
    f.style.display = f.style.display === 'none' ? 'flex' : 'none';
  });
  document.getElementById('ghCreateRepoBtn').addEventListener('click', async () => {
    const name = document.getElementById('ghNewRepoName').value.trim();
    if (!name) return;
    ghNotify('Создание репозитория ' + name + '...');
    try {
      const res = await api('/api/github/create-repo', {
        method: 'POST',
        body: {
          name,
          description: document.getElementById('ghNewRepoDesc').value.trim(),
          isPrivate: document.getElementById('ghNewRepoPrivate').checked,
        },
      });
      document.getElementById('ghNewRepoName').value = '';
      document.getElementById('ghCreateRepoForm').style.display = 'none';
      renderGithubDrawer(res.github);
      await loadState(false);
      loadGithubRepos();
      ghNotify('✓ Репозиторий ' + res.repo.fullName + ' создан и подключён!');
    } catch (err) { ghNotify('✗ ' + err.message, true); }
  });
  document.getElementById('ghBranchSelect').addEventListener('change', async (e) => {
    try {
      const res = await api('/api/github/git', { method: 'POST', body: { action: 'checkout', branch: e.target.value } });
      renderGithubDrawer(res.github);
      ghNotify('✓ Ветка переключена: ' + e.target.value);
    } catch (err) { ghNotify('✗ ' + err.message, true); loadGithubStatus(false); }
  });
  document.getElementById('ghToggleNewBranch').addEventListener('click', () => {
    const r = document.getElementById('ghNewBranchRow');
    r.style.display = r.style.display === 'none' ? 'flex' : 'none';
  });
  document.getElementById('ghCreateBranchBtn').addEventListener('click', async () => {
    const b = document.getElementById('ghNewBranchInput').value.trim();
    if (!b) return;
    try {
      const res = await api('/api/github/git', { method: 'POST', body: { action: 'create_branch', branch: b } });
      document.getElementById('ghNewBranchInput').value = '';
      document.getElementById('ghNewBranchRow').style.display = 'none';
      renderGithubDrawer(res.github);
      ghNotify('✓ Создана и выбрана ветка: ' + b);
    } catch (err) { ghNotify('✗ ' + err.message, true); }
  });
  document.getElementById('ghPullBtn').addEventListener('click', async () => {
    ghNotify('Выполняю git pull...');
    try {
      const res = await api('/api/github/git', { method: 'POST', body: { action: 'pull' } });
      renderGithubDrawer(res.github);
      ghNotify('✓ Pull выполнен: ' + (res.result?.output || '').split('\\n')[0]);
    } catch (err) { ghNotify('✗ ' + err.message, true); }
  });
  document.getElementById('ghPushBtn').addEventListener('click', async () => {
    ghNotify('Выполняю git push...');
    try {
      const res = await api('/api/github/git', { method: 'POST', body: { action: 'push' } });
      renderGithubDrawer(res.github);
      ghNotify('✓ Push выполнен успешно!');
    } catch (err) { ghNotify('✗ ' + err.message, true); }
  });
  document.getElementById('ghDiffBtn').addEventListener('click', async () => {
    const pre = document.getElementById('ghDiffOut');
    if (pre.style.display !== 'none') { pre.style.display = 'none'; return; }
    try {
      const res = await api('/api/github/git', { method: 'POST', body: { action: 'diff' } });
      pre.textContent = res.result?.diff || '(нет изменений)';
      pre.style.display = 'block';
    } catch (err) { ghNotify('✗ ' + err.message, true); }
  });
  const doCommit = async (andPush) => {
    const msg = document.getElementById('ghCommitMsg').value.trim();
    if (!msg) { ghNotify('Введите сообщение коммита.', true); return; }
    ghNotify(andPush ? 'Коммит и отправка на GitHub...' : 'Создание коммита...');
    try {
      const res = await api('/api/github/git', { method: 'POST', body: { action: 'commit', message: msg, push: andPush } });
      document.getElementById('ghCommitMsg').value = '';
      renderGithubDrawer(res.github);
      ghNotify(andPush ? '✓ Изменения закоммичены и отправлены на GitHub!' : '✓ Коммит создан!');
    } catch (err) { ghNotify('✗ ' + err.message, true); }
  };
  document.getElementById('ghCommitBtn').addEventListener('click', () => doCommit(false));
  document.getElementById('ghCommitPushBtn').addEventListener('click', () => doCommit(true));
  document.getElementById('ghToggleNewPr').addEventListener('click', () => {
    const f = document.getElementById('ghNewPrForm');
    f.style.display = f.style.display === 'none' ? 'flex' : 'none';
  });
  document.getElementById('ghCreatePrBtn').addEventListener('click', async () => {
    const title = document.getElementById('ghPrTitle').value.trim();
    const base = document.getElementById('ghPrBase').value.trim() || 'main';
    const body = document.getElementById('ghPrBody').value.trim();
    try {
      const res = await api('/api/github/pr', { method: 'POST', body: { action: 'create', title, base, body } });
      document.getElementById('ghPrTitle').value = '';
      document.getElementById('ghPrBody').value = '';
      document.getElementById('ghNewPrForm').style.display = 'none';
      ghNotify('✓ Создан Pull Request #' + res.pr.number);
      loadGithubDetails();
    } catch (err) { ghNotify('✗ ' + err.message, true); }
  });
  document.getElementById('ghToggleNewIssue').addEventListener('click', () => {
    const f = document.getElementById('ghNewIssueForm');
    f.style.display = f.style.display === 'none' ? 'flex' : 'none';
  });
  document.getElementById('ghCreateIssueBtn').addEventListener('click', async () => {
    const title = document.getElementById('ghIssueTitle').value.trim();
    const body = document.getElementById('ghIssueBody').value.trim();
    if (!title) return;
    try {
      const res = await api('/api/github/issue', { method: 'POST', body: { action: 'create', title, body } });
      document.getElementById('ghIssueTitle').value = '';
      document.getElementById('ghIssueBody').value = '';
      document.getElementById('ghNewIssueForm').style.display = 'none';
      ghNotify('✓ Создана Issue #' + res.issue.number);
      loadGithubDetails();
    } catch (err) { ghNotify('✗ ' + err.message, true); }
  });
  document.getElementById('ghReloadDetailsBtn').addEventListener('click', loadGithubDetails);

  function renderBrowserDrawer(br) {
    S.browser = br || { running: false };
    document.getElementById('btnDrawerBrowser').classList.toggle('has-live', Boolean(S.browser.running));

    const pill = document.getElementById('brStatusPill');
    const closeBtn = document.getElementById('brCloseBtn');
    const urlInp = document.getElementById('brUrlInput');
    const hdChk = document.getElementById('brHeadlessChk');
    const shotBox = document.getElementById('brShotBox');
    const tabsBox = document.getElementById('brTabsList');

    if (br?.running) {
      pill.className = 'pill green';
      pill.textContent = br.mode === 'cdp' ? '● Chrome/Edge активен' : '● HTTP-режим';
      closeBtn.style.display = 'inline-flex';
    } else {
      pill.className = 'pill';
      pill.textContent = 'Не запущен';
      closeBtn.style.display = 'none';
    }
    if (typeof br?.headless === 'boolean') hdChk.checked = br.headless;
    if (br?.url && document.activeElement !== urlInp) urlInp.value = br.url;

    if (br?.lastScreenshot?.imageUrl) {
      const imgUrl = br.lastScreenshot.imageUrl + '&t=' + (br.lastScreenshot.ts || Date.now());
      shotBox.innerHTML = '<img src="' + esc(imgUrl) + '" alt="Скриншот браузера" title="Нажмите, чтобы увеличить" />';
      shotBox.querySelector('img').addEventListener('click', () => openLightbox(imgUrl));
    } else {
      shotBox.innerHTML =
        '<div style="font-size:12px;color:var(--text-soft);padding:18px;text-align:center">' +
        (br?.running
          ? 'Нажмите «📸 Скриншот», чтобы увидеть текущую страницу.'
          : 'Введите адрес сайта выше или попросите ИИ в чате — например: «зайди на github.com и найди популярные проекты»') +
        '</div>';
    }

    tabsBox.innerHTML = '';
    const tabs = br?.tabs || [];
    if (tabs.length === 0) {
      tabsBox.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Нет открытых вкладок</div>';
    } else {
      for (const t of tabs) {
        const row = document.createElement('div');
        row.className = 'browser-tab-row' + (t.active ? ' active' : '');
        row.innerHTML =
          '<span class="browser-tab-title" title="' + esc(t.url) + '">' + esc(t.title || t.url || 'Вкладка') + '</span>' +
          '<button class="tab-close" title="Закрыть вкладку" style="opacity:.7">×</button>';
        row.addEventListener('click', (e) => {
          if (e.target.closest('.tab-close')) return;
          runBrowserUiAction('switch_tab', { tab: t.index });
        });
        row.querySelector('.tab-close').addEventListener('click', (e) => {
          e.stopPropagation();
          runBrowserUiAction('close_tab', { tab: t.index });
        });
        tabsBox.appendChild(row);
      }
    }
  }

  async function loadBrowserStatus() {
    try {
      const res = await api('/api/browser/status');
      renderBrowserDrawer(res.browser);
    } catch {}
  }

  async function runBrowserUiAction(action, extra = {}) {
    const pill = document.getElementById('brStatusPill');
    pill.textContent = 'Выполняю...';
    try {
      const res = await api('/api/browser/action', { method: 'POST', body: { action, ...extra } });
      renderBrowserDrawer(res.browser);
      if (!res.ok && res.result?.error) {
        alert(res.result.error);
      }
    } catch (err) {
      alert('Ошибка браузера: ' + err.message);
      await loadBrowserStatus();
    }
  }

  document.getElementById('brGoBtn').addEventListener('click', () => {
    const v = document.getElementById('brUrlInput').value.trim();
    if (v) runBrowserUiAction('open', { url: v });
  });
  document.getElementById('brUrlInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const v = e.target.value.trim();
      if (v) runBrowserUiAction('open', { url: v });
    }
  });
  document.getElementById('brBackBtn').addEventListener('click', () => runBrowserUiAction('back'));
  document.getElementById('brFwdBtn').addEventListener('click', () => runBrowserUiAction('forward'));
  document.getElementById('brReloadBtn').addEventListener('click', () => runBrowserUiAction('reload'));
  document.getElementById('brShotBtn').addEventListener('click', () => runBrowserUiAction('screenshot'));
  document.getElementById('brNewTabBtn').addEventListener('click', () => runBrowserUiAction('new_tab', { url: 'about:blank' }));
  document.getElementById('brCloseBtn').addEventListener('click', () => runBrowserUiAction('close'));
  document.getElementById('brHeadlessChk').addEventListener('change', (e) => {
    runBrowserUiAction('set_headless', { headless: e.target.checked });
  });
  document.getElementById('brAttachShotBtn').addEventListener('click', async () => {
    try {
      const res = await api('/api/browser/attach-shot', { method: 'POST', body: {} });
      if (res.attachment) {
        S.pendingAttachments.push(res.attachment);
        renderPendingAtts();
        closeDrawers();
        msgInput.focus();
      }
    } catch (err) {
      alert('Не удалось прикрепить скриншот: ' + err.message);
    }
  });

  // --- Tabs rendering ---
  function renderTabs() {
    const bar = document.getElementById('tabsBar');
    bar.innerHTML = '';
    for (const s of S.sessions) {
      const active = s.id === S.activeSessionId;
      const tab = document.createElement('div');
      tab.className = 'tab' + (active ? ' active' : '');
      tab.innerHTML =
        '<span style="font-size:12px;opacity:.75">✎</span>' +
        '<span class="tab-title">' + esc(s.title) + '</span>' +
        '<button class="tab-close" title="Закрыть сессию">×</button>';
      tab.addEventListener('click', (e) => {
        if (e.target.closest('.tab-close')) return;
        selectSession(s.id);
      });
      tab.querySelector('.tab-close').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteSession(s.id);
      });
      bar.appendChild(tab);
    }

    // Drawer session list with search filter + rename / duplicate / export / delete actions
    const dList = document.getElementById('drawerSessionList');
    dList.innerHTML = '';
    const q = (S.sessionSearch || '').trim().toLowerCase();
    const filteredSessions = q
      ? S.sessions.filter((s) => (s.title || '').toLowerCase().includes(q) || (s.preview || '').toLowerCase().includes(q))
      : S.sessions;
    if (filteredSessions.length === 0) {
      dList.innerHTML = '<div style="font-size:12px;color:var(--text-soft);padding:6px">Сессии не найдены</div>';
    }
    for (const s of filteredSessions) {
      const row = document.createElement('div');
      row.className = 'sess-row' + (s.id === S.activeSessionId ? ' sel' : '');
      row.innerHTML =
        '<button class="sess-main" title="' + esc(s.preview || s.title) + '">' +
          '<span class="sess-title">' + esc(s.title) + '</span>' +
          '<span class="sess-sub">' + (s.messageCount || 0) + ' сообщ.' + (s.preview ? ' · ' + esc(s.preview) : '') + '</span>' +
        '</button>' +
        '<div class="sess-acts">' +
          '<button class="sess-act" data-sa="ren" title="Переименовать">✎</button>' +
          '<button class="sess-act" data-sa="dup" title="Клонировать (форк)">❐</button>' +
          '<button class="sess-act" data-sa="exp" title="Экспорт в Markdown">⬇</button>' +
          '<button class="sess-act del" data-sa="del" title="Удалить">×</button>' +
        '</div>';
      row.querySelector('.sess-main').addEventListener('click', () => { selectSession(s.id); closeDrawers(); });
      row.querySelector('[data-sa="ren"]').addEventListener('click', async (e) => {
        e.stopPropagation();
        const next = prompt('Новое название сессии:', s.title);
        if (next && next.trim()) {
          const r = await api('/api/sessions/rename', { method: 'POST', body: { sessionId: s.id, title: next.trim() } });
          S.sessions = r.sessions;
          renderTabs();
        }
      });
      row.querySelector('[data-sa="dup"]').addEventListener('click', async (e) => {
        e.stopPropagation();
        const r = await api('/api/sessions/duplicate', { method: 'POST', body: { sessionId: s.id } });
        S.sessions = r.sessions;
        S.activeSessionId = r.activeSessionId;
        S.activeMessages = r.activeMessages || [];
        renderTabs();
        renderAllMessages();
      });
      row.querySelector('[data-sa="exp"]').addEventListener('click', (e) => {
        e.stopPropagation();
        window.open('/api/sessions/export?sessionId=' + encodeURIComponent(s.id) + '&format=md&token=' + encodeURIComponent(TOKEN), '_blank');
      });
      row.querySelector('[data-sa="del"]').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteSession(s.id);
      });
      dList.appendChild(row);
    }
  }

  async function createNewSession() {
    const res = await api('/api/sessions', { method: 'POST', body: {} });
    S.sessions = res.sessions;
    S.activeSessionId = res.activeSessionId;
    S.activeMessages = res.activeMessages || [];
    renderTabs();
    renderAllMessages();
    document.getElementById('msgInput').focus();
  }
  async function selectSession(id) {
    if (id === S.activeSessionId) return;
    const res = await api('/api/sessions/select', { method: 'POST', body: { sessionId: id } });
    S.sessions = res.sessions;
    S.activeSessionId = res.activeSessionId;
    S.activeMessages = res.activeMessages || [];
    renderTabs();
    renderAllMessages();
  }
  async function deleteSession(id) {
    const res = await api('/api/sessions/delete', { method: 'POST', body: { sessionId: id } });
    S.sessions = res.sessions;
    S.activeSessionId = res.activeSessionId;
    S.activeMessages = res.activeMessages || [];
    renderTabs();
    renderAllMessages();
  }
  document.getElementById('btnNewTab').addEventListener('click', createNewSession);
  document.getElementById('dlNewSession').addEventListener('click', () => { createNewSession(); closeDrawers(); });

  // --- Load full state ---
  async function loadState(checkPerm = false) {
    const s = await api('/api/state');
    S.connected = s.connected;
    S.models = s.models || [];
    S.recommendedModels = s.recommendedModels || [];
    S.modelCatalog = s.modelCatalog || s.recommendedModels || [];
    S.modelCategories = s.modelCategories || [];
    S.imageGenCatalog = s.imageGenCatalog || [];
    S.activeModel = s.activeModel;
    S.permissionMode = s.permissionMode;
    S.permissionConfirmed = s.permissionConfirmed;
    S.workspaceDir = s.workspaceDir;
    S.systemPaths = s.systemPaths || {};
    S.protocol = s.protocol || 'auto';
    S.numCtx = s.numCtx || 8192;
    S.think = Boolean(s.think);
    S.autoResetOnLoop = s.autoResetOnLoop !== false;
    S.generationOptions = s.generationOptions || { temperature: null, topP: null, repeatPenalty: null, seed: null };
    S.contextUsage = s.contextUsage || { estimated: 0, numCtx: S.numCtx, pct: 0 };
    S.personas = s.personas || [];
    S.activePersonaId = s.activePersonaId || 'default';
    S.memoryEnabled = s.memoryEnabled !== false;
    S.memoryCount = Number(s.memoryCount) || 0;
    S.prompts = s.prompts || [];
    S.arenaStats = s.arenaStats || { totalBattles: 0, leaderboard: [], recentBattles: [] };
    S.undoCount = s.undoCount || 0;
    S.undoHistory = s.undoHistory || [];
    S.sessions = s.sessions || [];
    S.activeSessionId = s.activeSessionId;
    S.activeMessages = s.activeMessages || [];
    S.browser = s.browser || { running: false };
    S.github = s.github || null;
    S.mcp = s.mcp || { servers: [], presets: [], connectedCount: 0, totalTools: 0 };
    S.cloud = s.cloud || { mode: 'local_only', strategy: 'fastest', active: false, readyCount: 0, healthyCount: 0, nodes: [], presets: [], events: [] };
    if (s.externalApis) S.externalApis = s.externalApis;
    if (s.resources) { S.resources = s.resources; if (window.__renderResourcesUi) window.__renderResourcesUi(); }
    if (s.localTurbo) S.localTurbo = s.localTurbo;
    if (s.voice) S.voice = { ...S.voice, ...s.voice };

    renderChrome();
    if (window.__renderMcpChrome) window.__renderMcpChrome();
    if (window.__renderCloudChrome) window.__renderCloudChrome();
    if (window.__renderLocalTurboUi) window.__renderLocalTurboUi();
    if (window.__renderExternalApisUi) window.__renderExternalApisUi();
    renderTabs();
    renderAllMessages();
    updateVisionBar();
    updateContextMemoryWarning(S.numCtx);
    setSpeedHud({ tokPerSec: 0, tokens: 0, live: false });

    if (checkPerm && !S.permissionConfirmed) {
      openPermModal();
    }
  }

  function renderChrome() {
    document.getElementById('btnDrawerBrowser').classList.toggle('has-live', Boolean(S.browser?.running));
    document.getElementById('btnDrawerGithub').classList.toggle(
      'has-live',
      Boolean(S.github?.authenticated || S.github?.isGitRepo || (S.github?.connectedCount || 0) > 0)
    );
    // Bottom-left model badge
    const cloudLive = Boolean(S.cloud && S.cloud.active && S.cloud.readyCount > 0);
    const mName = cloudLive && S.cloud.mode !== 'local_first'
      ? ('⚡ Турбо-Кластер (' + (S.cloud.healthyCount || S.cloud.readyCount) + ' серв.)')
      : !S.connected
        ? (cloudLive ? ('⚡ Облачный резерв (' + S.cloud.readyCount + ')') : 'Ollama не запущена')
        : S.activeModel
          ? S.activeModel.name
          : 'Выбрать модель';
    document.getElementById('modelNameFoot').textContent = mName;
    document.getElementById('modelSq').textContent = cloudLive && S.cloud.mode !== 'local_first'
      ? '⚡'
      : S.activeModel ? S.activeModel.name[0].toUpperCase() : '!';

    // Bottom-right clickable workspace path (with git branch indicator when inside a GitHub/Git repo)
    const ghBranch = S.github?.isGitRepo && S.github?.branch ? ' [⎇ ' + S.github.branch + ']' : '';
    document.getElementById('btnPathTrigger').textContent = (S.workspaceDir || '') + ghBranch;
    document.getElementById('btnPathTrigger').title = (S.workspaceDir || '') + (S.github?.repo ? ' (' + S.github.repo + ')' : '');

    // Top permission pill
    const pNames = {
      'full-computer': 'Полный доступ',
      'workspace-auto': 'Рабочая папка',
      'ask-each': 'По запросу',
      'read-only': 'Только чтение',
    };
    document.getElementById('permTopLbl').textContent = pNames[S.permissionMode] || S.permissionMode;
    document.getElementById('permTopDot').style.color = S.permissionMode === 'read-only' ? 'var(--warning)' : 'var(--success)';

    // Undo button
    const ubTop = document.getElementById('btnUndoTop');
    ubTop.style.display = S.undoCount > 0 ? 'inline-flex' : 'none';
    document.getElementById('undoTopLbl').textContent = 'Откат (' + S.undoCount + ')';
    const dlUndo = document.getElementById('dlUndoBtn');
    dlUndo.disabled = S.undoCount === 0;
    const uList = document.getElementById('drawerUndoList');
    uList.innerHTML = S.undoHistory.length
      ? S.undoHistory.map((u) => '<div>• <b>' + esc(u.action) + '</b> ' + esc(u.filePath) + '</div>').join('')
      : '<div>Изменений пока нет</div>';

    // Settings controls
    document.getElementById('setProto').value = S.protocol;
    document.getElementById('setThink').checked = S.think;
    document.getElementById('setAutoResetLoop').checked = S.autoResetOnLoop !== false;
    const dsEl = document.getElementById('setDoneSound');
    if (dsEl) dsEl.checked = Boolean(S.doneSound);
    const cs = document.getElementById('setCtx');
    if ([...cs.options].some((o) => Number(o.value) === S.numCtx)) cs.value = String(S.numCtx);
    updateContextMemoryWarning(S.numCtx);

    // Context usage progress bar
    const cu = S.contextUsage || { estimated: 0, numCtx: S.numCtx, pct: 0 };
    const cuLbl = document.getElementById('ctxUsageLbl');
    const cuBar = document.getElementById('ctxUsageBar');
    if (cuLbl) cuLbl.textContent = '~' + (cu.estimated || 0) + ' / ' + (cu.numCtx || S.numCtx) + ' (' + (cu.pct || 0) + '%)';
    if (cuBar) {
      cuBar.style.width = Math.min(100, cu.pct || 0) + '%';
      cuBar.className = 'hw-fill ' + ((cu.pct || 0) >= 80 ? 'hot' : (cu.pct || 0) >= 55 ? 'warn' : 'ok');
    }

    // Persona chip & Studio badge
    const activePer = (S.personas || []).find((p) => p.id === S.activePersonaId) || { id: 'default', emoji: '⚡', name: 'Агент' };
    const pChip = document.getElementById('btnPersonaChip');
    if (pChip) {
      document.getElementById('personaChipEmoji').textContent = activePer.emoji || '⚡';
      document.getElementById('personaChipName').textContent = activePer.id === 'default' ? 'Агент' : activePer.name;
      pChip.classList.toggle('active-custom', activePer.id !== 'default');
    }
    const mb = document.getElementById('memBadgeChip');
    if (mb) {
      mb.style.display = S.memoryEnabled && S.memoryCount > 0 ? 'inline' : 'none';
      mb.textContent = '· 🧠' + S.memoryCount;
    }
    const stMemCnt = document.getElementById('stMemCnt');
    if (stMemCnt) stMemCnt.textContent = String(S.memoryCount || 0);
    document.getElementById('btnDrawerStudio').classList.toggle(
      'has-live',
      Boolean((S.activePersonaId && S.activePersonaId !== 'default') || (S.memoryEnabled && S.memoryCount > 0))
    );

    // Generation sliders
    const go = S.generationOptions || {};
    const tRng = document.getElementById('setTempRange');
    const tpRng = document.getElementById('setTopPRange');
    const rpRng = document.getElementById('setRepPenRange');
    if (tRng) {
      tRng.value = go.temperature !== null && go.temperature !== undefined ? String(go.temperature) : '0.2';
      document.getElementById('lblTempVal').textContent = go.temperature !== null && go.temperature !== undefined ? Number(go.temperature).toFixed(2) : 'авто';
    }
    if (tpRng) {
      tpRng.value = go.topP !== null && go.topP !== undefined ? String(go.topP) : '0.9';
      document.getElementById('lblTopPVal').textContent = go.topP !== null && go.topP !== undefined ? Number(go.topP).toFixed(2) : '0.90';
    }
    if (rpRng) {
      rpRng.value = go.repeatPenalty !== null && go.repeatPenalty !== undefined ? String(go.repeatPenalty) : '1.05';
      document.getElementById('lblRepPenVal').textContent = go.repeatPenalty !== null && go.repeatPenalty !== undefined ? Number(go.repeatPenalty).toFixed(2) : '1.05';
    }
  }

  // --- Model Popover (clicking bottom-left model badge) ---
  function openModelPopover() {
    closeAllPopovers();
    const pop = document.getElementById('modelPop');
    pop.innerHTML = '';

    const t = document.createElement('div');
    t.className = 'pop-title';
    t.textContent = S.connected ? 'Локальные модели Ollama' : 'Ollama не найдена';
    pop.appendChild(t);

    const chatModels = S.models.filter((m) => !m.isEmbedding);
    if (chatModels.length === 0) {
      const empty = document.createElement('div');
      empty.style.padding = '8px 10px';
      empty.style.fontSize = '12px';
      empty.style.color = 'var(--text-muted)';
      empty.textContent = S.connected ? 'Установленных моделей пока нет.' : 'Запустите Ollama на компьютере.';
      pop.appendChild(empty);
    } else {
      for (const m of chatModels) {
        const isAct = S.activeModel && m.name === S.activeModel.name;
        const btn = document.createElement('button');
        btn.className = 'pop-item' + (isAct ? ' sel' : '');
        const tags = [];
        if (m.supportsVision) tags.push('<span class="pill green">👁 фото</span>');
        if (m.isLoaded) tags.push('<span class="pill blue">в памяти</span>');
        else if (m.parameterSize) tags.push('<span class="pop-sub">' + esc(m.parameterSize) + '</span>');
        btn.innerHTML =
          '<span style="font-weight:' + (isAct ? '700' : '500') + '">' + (isAct ? '✓ ' : '') + esc(m.name) + '</span>' +
          '<span style="display:flex;gap:4px;align-items:center">' + tags.join('') + '</span>';
        btn.addEventListener('click', async () => {
          closeAllPopovers();
          await switchModel({ model: m.name });
        });
        pop.appendChild(btn);
      }
    }

    const div = document.createElement('div');
    div.className = 'pop-div';
    pop.appendChild(div);

    const dlBtn = document.createElement('button');
    dlBtn.className = 'pop-item';
    dlBtn.innerHTML = '<span>↓ Библиотека ИИ-моделей (Abliterated + Фото)</span><span class="pop-sub">Каталог</span>';
    dlBtn.addEventListener('click', () => { closeAllPopovers(); openPullModal(); });
    pop.appendChild(dlBtn);

    const refBtn = document.createElement('button');
    refBtn.className = 'pop-item';
    refBtn.innerHTML = '<span>↻ Обновить список моделей</span>';
    refBtn.addEventListener('click', async () => {
      closeAllPopovers();
      await api('/api/refresh-models', { method: 'POST', body: { autoStart: true } });
      await loadState(false);
    });
    pop.appendChild(refBtn);

    pop.classList.add('show');
  }

  document.getElementById('btnModelTrigger').addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = document.getElementById('modelPop');
    if (pop.classList.contains('show')) closeAllPopovers();
    else openModelPopover();
  });

  async function switchModel(patch = {}) {
    document.getElementById('composerStatus').textContent = 'Прогрев модели...';
    await api('/api/model', {
      method: 'POST',
      body: Object.assign({
        model: S.activeModel?.name,
        protocol: document.getElementById('setProto').value,
        numCtx: Number(document.getElementById('setCtx').value),
        think: document.getElementById('setThink').checked,
        autoResetOnLoop: document.getElementById('setAutoResetLoop').checked,
      }, patch),
    });
    document.getElementById('composerStatus').textContent = '';
    await loadState(false);
  }
  document.getElementById('setProto').addEventListener('change', () => switchModel());
  document.getElementById('setCtx').addEventListener('change', (e) => {
    updateContextMemoryWarning(Number(e.target.value));
    switchModel();
  });
  document.getElementById('setThink').addEventListener('change', () => switchModel());
  document.getElementById('setAutoResetLoop').addEventListener('change', () => switchModel());

  // --- Visual File Explorer (Right Drawer ⊞) ---
  async function loadFileExplorer(dir) {
    const list = document.getElementById('feList');
    list.innerHTML = '<div style="font-size:12px;color:var(--text-muted);padding:8px">Загрузка...</div>';
    try {
      const res = await api('/api/files?path=' + encodeURIComponent(dir || ''));
      S.feDir = res.dir;
      document.getElementById('fePathInput').value = res.dir;
      list.innerHTML = '';

      if (res.parent) {
        const up = document.createElement('div');
        up.className = 'file-row';
        up.innerHTML = '<div class="file-row-name"><span>⬆</span><span>.. (на уровень выше)</span></div>';
        up.addEventListener('click', () => loadFileExplorer(res.parent));
        list.appendChild(up);
      }

      for (const e of res.entries) {
        const row = document.createElement('div');
        row.className = 'file-row';
        if (e.isDir) {
          row.innerHTML = '<div class="file-row-name"><span>📁</span><span>' + esc(e.name) + '</span></div>';
          row.addEventListener('click', () => loadFileExplorer(e.path));
        } else {
          row.innerHTML =
            '<div class="file-row-name" title="' + esc(e.path) + '"><span>' + fileEmoji(e.ext) + '</span><span>' + esc(e.name) + '</span></div>' +
            '<span style="font-size:11px;color:var(--text-soft)">' + esc(e.sizeHuman) + '</span>' +
            '<button class="btn btn-sm" title="Прикрепить файл в чат">+</button>';
          row.querySelector('button').addEventListener('click', async (ev) => {
            ev.stopPropagation();
            await attachDiskPath(e.path);
          });
        }
        list.appendChild(row);
      }
      if (res.entries.length === 0) {
        list.innerHTML += '<div style="font-size:12px;color:var(--text-soft);padding:8px">Папка пуста</div>';
      }
    } catch (err) {
      list.innerHTML = '<div style="font-size:12px;color:var(--danger);padding:8px">' + esc(err.message) + '</div>';
    }
  }
  document.getElementById('feDesktop').addEventListener('click', () => loadFileExplorer(S.systemPaths.desktop));
  document.getElementById('feDocs').addEventListener('click', () => loadFileExplorer(S.systemPaths.documents));
  document.getElementById('feDownloads').addEventListener('click', () => loadFileExplorer(S.systemPaths.downloads));
  document.getElementById('feGoBtn').addEventListener('click', () => loadFileExplorer(document.getElementById('fePathInput').value.trim()));
  document.getElementById('feSetWorkspace').addEventListener('click', async () => {
    if (!S.feDir) return;
    await api('/api/permissions', { method: 'POST', body: { mode: S.permissionMode, workspaceDir: S.feDir } });
    await loadState(false);
    closeDrawers();
  });

  // --- File Attachments (Upload + Disk Attach + Drag & Drop + Ctrl+V) ---
  function fileEmoji(ext, kind) {
    if (kind === 'image' || /^\\.(png|jpe?g|webp|gif|bmp)$/i.test(ext || '')) return '🖼';
    if (ext === '.pdf') return '📕';
    if (ext === '.docx' || ext === '.odt') return '📘';
    if (ext === '.xlsx' || ext === '.csv') return '📗';
    if (ext === '.pptx') return '📙';
    if (ext === '.zip' || ext === '.rar' || ext === '.7z') return '🗜';
    return '📄';
  }

  function updateVisionBar() {
    const bar = document.getElementById('visionBar');
    const hasImg = S.pendingAttachments.some((a) => a.kind === 'image');
    if (!hasImg || S.activeModel?.supportsVision) {
      bar.classList.remove('show');
      return;
    }
    const vis = S.models.find((m) => !m.isEmbedding && m.supportsVision);
    const txt = document.getElementById('visionBarText');
    const btn = document.getElementById('visionBarBtn');
    if (vis) {
      txt.textContent = 'Для анализа изображений лучше переключиться на Vision-модель ' + vis.name + '.';
      btn.textContent = 'Переключить на ' + vis.name;
      btn.onclick = () => switchModel({ model: vis.name });
    } else {
      txt.textContent = 'Текущая модель текстовая — чтобы ИИ видел фото, скачайте компактную Vision-модель (gemma3:4b).';
      btn.textContent = '↓ Скачать gemma3:4b';
      btn.onclick = () => { openPullModal(); startPull('gemma3:4b'); };
    }
    bar.classList.add('show');
  }

  function renderPendingAtts() {
    const box = document.getElementById('pendingAtts');
    if (S.pendingAttachments.length === 0) {
      box.style.display = 'none';
      box.innerHTML = '';
      updateVisionBar();
      updateSendReady();
      return;
    }
    box.style.display = 'flex';
    box.innerHTML = '';
    for (const a of S.pendingAttachments) {
      if (a.kind === 'image' && a.previewDataUrl) {
        const d = document.createElement('div');
        d.className = 'att-thumb';
        d.innerHTML =
          '<img src="' + a.previewDataUrl + '" alt="' + esc(a.name) + '"/>' +
          '<div class="att-thumb-name">' + esc(a.name) + '</div>' +
          '<button class="att-x" title="Убрать">×</button>';
        d.querySelector('img').addEventListener('click', () => openLightbox(a.previewDataUrl));
        d.querySelector('.att-x').addEventListener('click', (e) => {
          e.stopPropagation();
          S.pendingAttachments = S.pendingAttachments.filter((x) => x.id !== a.id);
          renderPendingAtts();
        });
        box.appendChild(d);
      } else {
        const c = document.createElement('div');
        c.className = 'att-chip';
        c.innerHTML =
          '<span>' + fileEmoji(a.ext, a.kind) + '</span>' +
          '<div class="att-chip-txt"><div class="att-chip-n">' + esc(a.name) + '</div>' +
          '<div class="att-chip-s">' + esc(a.summary) + '</div></div>' +
          '<button class="att-x" title="Убрать">×</button>';
        c.querySelector('.att-x').addEventListener('click', () => {
          S.pendingAttachments = S.pendingAttachments.filter((x) => x.id !== a.id);
          renderPendingAtts();
        });
        box.appendChild(c);
      }
    }
    updateVisionBar();
    updateSendReady();
  }

  async function attachDiskPath(filePath) {
    try {
      const res = await api('/api/attach-path', { method: 'POST', body: { path: filePath } });
      S.pendingAttachments.push(res.attachment);
      renderPendingAtts();
      document.getElementById('msgInput').focus();
    } catch (err) {
      alert('Не удалось прикрепить файл: ' + err.message);
    }
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        const dataUrl = String(r.result || '');
        const c = dataUrl.indexOf(',');
        resolve({ dataUrl, base64: c >= 0 ? dataUrl.slice(c + 1) : dataUrl });
      };
      r.onerror = () => reject(new Error('Ошибка чтения ' + file.name));
      r.readAsDataURL(file);
    });
  }

  async function uploadFiles(list) {
    const files = Array.from(list || []);
    if (!files.length) return;
    document.getElementById('composerStatus').textContent = 'Загрузка...';
    for (const f of files) {
      if (f.size > 50 * 1024 * 1024) { alert('Файл ' + f.name + ' больше 50 МБ'); continue; }
      try {
        const { dataUrl, base64 } = await fileToBase64(f);
        const res = await api('/api/upload', {
          method: 'POST',
          body: { name: f.name || ('image-' + Date.now() + '.png'), mimeType: f.type || '', dataBase64: base64 },
        });
        const att = res.attachment;
        if (att.kind === 'image') att.previewDataUrl = dataUrl;
        S.pendingAttachments.push(att);
        renderPendingAtts();
      } catch (err) {
        alert('Ошибка загрузки: ' + err.message);
      }
    }
    document.getElementById('composerStatus').textContent = '';
  }

  const fileInput = document.getElementById('fileInput');
  document.getElementById('btnPlus').addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = document.getElementById('plusPop');
    const was = pop.classList.contains('show');
    closeAllPopovers();
    if (!was) pop.classList.add('show');
  });
  document.getElementById('plusUpload').addEventListener('click', () => { closeAllPopovers(); fileInput.click(); });
  document.getElementById('plusBrowse').addEventListener('click', () => { closeAllPopovers(); openFileExplorer(S.workspaceDir); });
  document.querySelectorAll('#plusPop [data-q]').forEach((b) => {
    b.addEventListener('click', () => { closeAllPopovers(); sendMessage(b.dataset.q); });
  });
  fileInput.addEventListener('change', () => { uploadFiles(fileInput.files); fileInput.value = ''; });

  document.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (const it of items) {
      if (it.kind === 'file') { const f = it.getAsFile(); if (f) files.push(f); }
    }
    if (files.length) { e.preventDefault(); uploadFiles(files); }
  });

  let dragC = 0;
  window.addEventListener('dragenter', (e) => { e.preventDefault(); dragC++; document.getElementById('dropOverlay').classList.add('show'); });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('dragleave', () => { dragC = Math.max(0, dragC - 1); if (!dragC) document.getElementById('dropOverlay').classList.remove('show'); });
  window.addEventListener('drop', (e) => {
    e.preventDefault(); dragC = 0; document.getElementById('dropOverlay').classList.remove('show');
    if (e.dataTransfer?.files?.length) uploadFiles(e.dataTransfer.files);
  });

  // --- Lightbox ---
  let lightboxGenId = null;
  function openLightbox(src, opts = {}) {
    lightboxGenId = opts.generatedImageId || null;
    document.getElementById('lightboxImg').src = src;
    document.getElementById('lightboxDelBtn').style.display = lightboxGenId ? 'inline-flex' : 'none';
    document.getElementById('lightboxModal').classList.add('show');
  }
  function closeLightbox() {
    lightboxGenId = null;
    document.getElementById('lightboxModal').classList.remove('show');
  }
  document.getElementById('lightboxModal').addEventListener('click', (e) => {
    if (e.target === document.getElementById('lightboxModal')) closeLightbox();
  });
  document.getElementById('lightboxCloseBtn').addEventListener('click', closeLightbox);
  document.getElementById('lightboxDelBtn').addEventListener('click', async () => {
    const id = lightboxGenId;
    if (!id) return;
    closeLightbox();
    await deleteGeneratedImage(id);
  });

  // --- Messages Rendering (for both live streaming & tab switching!) ---
  function scrollBottom() {
    const sc = document.getElementById('chatScroll');
    sc.scrollTop = sc.scrollHeight;
  }

  function buildToolCardEl(call, preview, result) {
    const icons = {
      create_folder: '📁', write_file: '📄', edit_file: '✏️', move_file: '➜',
      copy_file: '❐', delete_file: '🗑', read_file: '📖', list_files: '📂',
      search_files: '🔎', run_command: '💻', browser: '🌐', github: '🐙', memory: '🧠',
    };
    const names = {
      create_folder: 'Папка создана', write_file: 'Файл записан', edit_file: 'Файл изменён',
      move_file: 'Перемещено', copy_file: 'Скопировано', delete_file: 'Удалено',
      read_file: 'Прочитан файл', list_files: 'Список файлов', search_files: 'Поиск', run_command: 'Команда ПК',
      browser: 'Браузер', github: 'GitHub', memory: 'Долговременная память',
    };
    const brActionIcons = {
      open: '🌐', search: '🔎', snapshot: '📄', click: '🖱', hover: '👆', type: '⌨',
      press: '⌨', select: '☑', upload: '📤', scroll: '📜', back: '←', forward: '→',
      reload: '↻', wait: '⏳', screenshot: '📸', eval: '⚡', tabs: '📑', new_tab: '📑',
      switch_tab: '📑', close_tab: '📑', cookies: '🍪', download: '⬇', close: '✕',
    };
    const card = document.createElement('div');
    card.className = 'tool-card' + (result.denied ? ' warn' : !result.ok ? ' err' : '');
    const isBr = call.name === 'browser';
    const isGh = call.name === 'github';
    const brSub = result.browserAction || call.arguments?.action || '';
    const ghSub = result.githubAction || call.arguments?.action || '';
    const icon = isBr ? (brActionIcons[brSub] || '🌐') : (icons[call.name] || '🛠');
    const title = isBr || isGh ? (preview?.summary || result.displayPath || (isGh ? 'GitHub' : 'Браузер')) : (names[call.name] || call.name);
    const badge = isBr ? ('browser:' + (brSub || 'act')) : isGh ? ('github:' + (ghSub || 'status')) : call.name;
    const p = isBr
      ? (result.browserUrl || preview?.url || result.fullPath || '')
      : (result.fullPath || preview?.targetPath || preview?.displayPath || '');
    const out = call.name === 'run_command' || isGh ? (result.output || '') : String(result.output || '').split('\\n')[0];

    let diffHtml = '';
    if (result.ok && result.diff?.lines?.length) {
      diffHtml = '<div class="diff-box">';
      for (const l of result.diff.lines.slice(0, 28)) {
        const cls = l.type === '+' ? 'add' : l.type === '-' ? 'del' : 'ctx';
        diffHtml += '<div class="diff-line ' + cls + '">' + esc((l.type === '+' ? '+ ' : l.type === '-' ? '- ' : '  ') + (l.text || '')) + '</div>';
      }
      diffHtml += '</div>';
    }

    const shotHtml = result.screenshotUrl
      ? '<img class="tool-shot-img" src="' + esc(result.screenshotUrl) + '" alt="Скриншот страницы" title="Нажмите, чтобы увеличить" />'
      : '';

    card.innerHTML =
      '<div class="tool-card-top">' +
        '<div class="tool-card-left"><span class="tool-dot"></span><span>' + icon + ' ' + esc(title) + '</span></div>' +
        '<span class="pill">' + esc(badge) + '</span>' +
      '</div>' +
      (p ? '<div class="tool-path">' + esc(p) + '</div>' : '') +
      (out ? '<div class="tool-out">' + esc(out) + '</div>' : '') +
      shotHtml +
      diffHtml;
    const shotImg = card.querySelector('.tool-shot-img');
    if (shotImg) shotImg.addEventListener('click', () => openLightbox(result.screenshotUrl));
    return card;
  }

  function renderUserMessageEl(m, msgIndex = -1) {
    const wrap = document.createElement('div');
    wrap.className = 'msg user';
    let attHtml = '';
    if (m.attachments?.length) {
      attHtml = '<div class="att-strip">';
      for (const a of m.attachments) {
        if (a.kind === 'image' && a.previewDataUrl) {
          attHtml += '<div class="att-thumb" data-lb="' + esc(a.previewDataUrl) + '"><img src="' + a.previewDataUrl + '"/><div class="att-thumb-name">' + esc(a.name) + '</div></div>';
        } else {
          attHtml += '<div class="att-chip"><span>' + fileEmoji(a.ext, a.kind) + '</span><div class="att-chip-txt"><div class="att-chip-n">' + esc(a.name) + '</div><div class="att-chip-s">' + esc(a.summary || a.sizeHuman || '') + '</div></div></div>';
        }
      }
      attHtml += '</div>';
    }
    const bodyEl = document.createElement('div');
    bodyEl.className = 'msg-body';
    bodyEl.innerHTML = attHtml + (m.text ? esc(m.text) : '<span style="color:var(--text-muted)">(прикреплённые файлы)</span>');
    wrap.appendChild(bodyEl);

    if (m.text) {
      const actBar = document.createElement('div');
      actBar.className = 'msg-actions';
      actBar.style.justifyContent = 'flex-end';
      const copyBtn = document.createElement('button');
      copyBtn.className = 'msg-act-btn';
      copyBtn.textContent = '📋 Копировать';
      copyBtn.addEventListener('click', () => {
        navigator.clipboard?.writeText(m.text || '').then(() => {
          copyBtn.textContent = '✓ Скопировано';
          setTimeout(() => { copyBtn.textContent = '📋 Копировать'; }, 1200);
        }).catch(() => {});
      });
      actBar.appendChild(copyBtn);

      if (msgIndex >= 0) {
        const editBtn = document.createElement('button');
        editBtn.className = 'msg-act-btn';
        editBtn.textContent = '✏️ Изменить';
        editBtn.title = 'Отредактировать запрос и перезапустить ответ с этого места';
        editBtn.addEventListener('click', () => {
          if (S.isStreaming) return;
          bodyEl.innerHTML =
            '<div class="edit-inline-box">' +
              '<textarea class="edit-inline-ta"></textarea>' +
              '<div style="display:flex;gap:6px;justify-content:flex-end">' +
                '<button class="btn btn-sm" data-ei="cancel">Отмена</button>' +
                '<button class="btn btn-sm btn-primary" data-ei="send">Отправить заново</button>' +
              '</div>' +
            '</div>';
          const ta = bodyEl.querySelector('.edit-inline-ta');
          ta.value = m.text || '';
          ta.focus();
          bodyEl.querySelector('[data-ei="cancel"]').addEventListener('click', () => renderAllMessages());
          bodyEl.querySelector('[data-ei="send"]').addEventListener('click', async () => {
            const nextTxt = ta.value.trim();
            if (!nextTxt) return;
            await truncateAndResend(msgIndex, nextTxt);
          });
        });
        actBar.appendChild(editBtn);
      }
      wrap.appendChild(actBar);
    }

    wrap.querySelectorAll('[data-lb]').forEach((el) => el.addEventListener('click', () => openLightbox(el.dataset.lb)));
    return wrap;
  }

  function createAssistantMessageEl(modelName, msgIndex = -1) {
    const wrap = document.createElement('div');
    wrap.className = 'msg assistant';
    wrap.innerHTML =
      '<div class="msg-meta" style="justify-content:space-between">' +
        '<span style="display:inline-flex;align-items:center;gap:6px"><span style="color:var(--accent)">◆</span> <span>' + esc(modelName || 'OllamaCode') + '</span></span>' +
        '<button class="speak-msg-btn" title="Озвучить ответ голосом Джарвиса">🔊</button>' +
      '</div>' +
      '<div class="msg-body">' +
        '<details class="think-box" style="display:none"><summary>Размышления модели</summary><pre class="t-pre"></pre></details>' +
        '<div class="md"></div>' +
        '<div class="tool-list"></div>' +
        '<div class="n-list"></div>' +
        '<div class="msg-stats"></div>' +
        '<div class="msg-actions">' +
          '<button class="msg-act-btn" data-ma="copy" title="Копировать весь ответ">📋 Копировать</button>' +
          '<button class="msg-act-btn" data-ma="regen" title="Перегенерировать ответ">🔄 Ещё раз</button>' +
          '<button class="msg-act-btn" data-ma="mem" title="Сохранить выжимку в долговременную память ИИ">🧠 В память</button>' +
        '</div>' +
      '</div>';
    const obj = {
      wrap,
      thinkBox: wrap.querySelector('.think-box'),
      thinkPre: wrap.querySelector('.t-pre'),
      md: wrap.querySelector('.md'),
      tools: wrap.querySelector('.tool-list'),
      notices: wrap.querySelector('.n-list'),
      stats: wrap.querySelector('.msg-stats'),
      rawText: '',
      rawThink: '',
      msgIndex,
    };
    const spkBtn = wrap.querySelector('.speak-msg-btn');
    if (spkBtn) {
      spkBtn.addEventListener('click', () => {
        const txt = obj.rawText || obj.md.textContent || '';
        if (txt.trim() && window.__jarvisSpeakText) window.__jarvisSpeakText(txt);
      });
    }
    const copyBtn = wrap.querySelector('[data-ma="copy"]');
    copyBtn.addEventListener('click', () => {
      const txt = obj.rawText || obj.md.textContent || '';
      if (!txt.trim()) return;
      navigator.clipboard?.writeText(txt).then(() => {
        copyBtn.textContent = '✓ Скопировано';
        setTimeout(() => { copyBtn.textContent = '📋 Копировать'; }, 1200);
      }).catch(() => {});
    });
    const regenBtn = wrap.querySelector('[data-ma="regen"]');
    regenBtn.addEventListener('click', async () => {
      if (S.isStreaming) return;
      const idx = obj.msgIndex >= 0 ? obj.msgIndex : S.activeMessages.length - 1;
      // Find the preceding user message
      let userIdx = -1;
      for (let i = Math.min(idx - 1, S.activeMessages.length - 1); i >= 0; i--) {
        if (S.activeMessages[i]?.role === 'user') { userIdx = i; break; }
      }
      if (userIdx >= 0 && S.activeMessages[userIdx]?.text) {
        await truncateAndResend(userIdx, S.activeMessages[userIdx].text);
      }
    });
    const memBtn = wrap.querySelector('[data-ma="mem"]');
    memBtn.addEventListener('click', async () => {
      const src = (obj.rawText || obj.md.textContent || '').trim().slice(0, 320);
      const fact = prompt('Сохранить факт в долговременную память ИИ:', src);
      if (!fact || !fact.trim()) return;
      try {
        const r = await api('/api/memory', { method: 'POST', body: { text: fact.trim(), category: 'chat' } });
        S.memoryCount = r.memoryCount;
        renderChrome();
        memBtn.textContent = '✓ Запомнено';
        setTimeout(() => { memBtn.textContent = '🧠 В память'; }, 1500);
      } catch (err) { alert(err.message); }
    });
    return obj;
  }

  async function truncateAndResend(userMsgIndex, textToSend) {
    try {
      const res = await api('/api/sessions/truncate', {
        method: 'POST',
        body: { sessionId: S.activeSessionId, messageIndex: userMsgIndex },
      });
      S.activeMessages = res.activeMessages || [];
      S.sessions = res.sessions || S.sessions;
      if (res.contextUsage) S.contextUsage = res.contextUsage;
      renderTabs();
      renderAllMessages();
      await sendMessage(textToSend);
    } catch (err) {
      alert('Ошибка перезапуска: ' + err.message);
    }
  }

  function renderAllMessages() {
    const stage = document.getElementById('stage');
    const inner = document.getElementById('chatInner');
    inner.innerHTML = '';

    if (!S.activeMessages || S.activeMessages.length === 0) {
      stage.classList.add('is-empty');
      return;
    }
    stage.classList.remove('is-empty');

    for (let idx = 0; idx < S.activeMessages.length; idx++) {
      const m = S.activeMessages[idx];
      if (m.role === 'user') {
        inner.appendChild(renderUserMessageEl(m, idx));
      } else {
        const a = createAssistantMessageEl(m.model, idx);
        a.rawText = m.text || '';
        a.rawThink = m.thinking || '';
        if (m.thinking) { a.thinkBox.style.display = 'block'; a.thinkPre.textContent = m.thinking; }
        a.md.innerHTML = renderMd(m.text || '');
        for (const t of m.tools || []) a.tools.appendChild(buildToolCardEl(t.call, t.preview, t.result));
        for (const n of m.notices || []) {
          const d = document.createElement('div'); d.className = 'notice-row'; d.textContent = n; a.notices.appendChild(d);
        }
        if (m.metrics) {
          const mt = m.metrics;
          const parts = ['<span class="sp-hi">⚡ ' + (Number(mt.tokPerSec) || 0).toFixed(1) + ' ток/с</span>', (mt.evalCount || 0) + ' ток.', 'TTFT ' + (mt.ttftMs || 0) + 'мс'];
          if (typeof mt.kvCachePct === 'number') parts.push('KV-кэш ~' + mt.kvCachePct + '%');
          a.stats.innerHTML = parts.join(' <span>·</span> ');
        }
        inner.appendChild(a.wrap);
      }
    }
    scrollBottom();
  }

  // --- Interactive / Commands & @ Context Popovers ---
  const SLASH_CMDS = [
    { cmd: '/resources', desc: '🎛️ Распределение VRAM / RAM / SSD и расширение контекста ИИ', run: () => openResourcesDrawer() },
    { cmd: '/api', desc: '🔌 Подключить сторонний API (AI-модели, Claude/OpenAI/ProxyAPI/cURL и внешние REST API)', run: () => openCloudDrawer('apis') },
    { cmd: '/cloud', desc: '⚡ Бесперебойный Турбо-Кластер бесплатных серверов (Failover)', run: () => openCloudDrawer('nodes') },
    { cmd: '/turbo', desc: '🚀 Мгновенно включить/выключить ускорение через бесплатные серверы', run: () => quickToggleCloudTurbo() },
    { cmd: '/mcp', desc: '🔌 MCP Hub: подключить весь ПК и программы в 1 клик', run: () => openMcpDrawer('presets') },
    { cmd: '/pc', desc: '🖥️ Мгновенно подключить/отключить MCP всего ПК', run: () => togglePcFullMcp() },
    { cmd: '/new', desc: 'Новая сессия чата', run: () => createNewSession() },
    { cmd: '/arena', desc: 'Арена Моделей — сравнение 2 ИИ бок о бок (⚔️)', run: () => openArenaModal() },
    { cmd: '/studio', desc: 'Студия ИИ: Персоны, Долговременная Память и Промпты (🧠)', run: () => openStudioDrawer('personas') },
    { cmd: '/memory', desc: 'Открыть Долговременную Память ИИ (🧠)', run: () => openStudioDrawer('memory') },
    { cmd: '/prompts', desc: 'Библиотека быстрых промптов и шаблонов (📚)', run: () => openStudioDrawer('prompts') },
    { cmd: '/monitor', desc: 'Монитор ПК: CPU, RAM, GPU, VRAM и выгрузка моделей (📊)', run: () => openMonitorDrawer() },
    { cmd: '/compact', desc: 'Сжать контекст текущей сессии прямо сейчас (🗜)', run: () => compactContextNow() },
    { cmd: '/export', desc: 'Экспортировать текущий чат в Markdown (.md)', run: () => exportActiveSession('md') },
    { cmd: '/jarvis', desc: 'Открыть голосовой режим J.A.R.V.I.S. (Alt+V)', run: () => openJarvisHud(true) },
    { cmd: '/voice', desc: 'Настройки голоса Джарвиса и оффлайн whisper.cpp', run: () => openVoiceSettingsDrawer() },
    { cmd: '/github', desc: 'Подключить GitHub репозиторий и управлять проектами (🐙)', run: () => openGithubDrawer() },
    { cmd: '/imagine', desc: 'Студия локальной генерации изображений (🎨)', run: () => openImagineDrawer() },
    { cmd: '/library', desc: 'Библиотека моделей (Abliterated, Код, Vision, Фото)', run: () => openPullModal('all') },
    { cmd: '/browser', desc: 'Открыть панель управления браузером (🌐)', run: () => openBrowserDrawer() },
    { cmd: '/files', desc: 'Открыть проводник файлов ПК', run: () => openFileExplorer(S.workspaceDir) },
    { cmd: '/attach', desc: 'Прикрепить фото или любые файлы', run: () => fileInput.click() },
    { cmd: '/model', desc: 'Выбрать модель Ollama', run: () => openModelPopover() },
    { cmd: '/pull', desc: 'Скачать модель Ollama / Abliterated / Фото', run: () => openPullModal('abliterated') },
    { cmd: '/perm', desc: 'Настроить доступ к компьютеру', run: () => openPermModal() },
    { cmd: '/bench', desc: 'Запустить тест скорости модели', run: () => runBenchmark() },
    { cmd: '/undo', desc: 'Откатить последнее изменение', run: () => runUndo() },
    { cmd: '/clear', desc: 'Очистить текущую сессию', run: () => clearCurrentSession() },
    { cmd: '/theme', desc: 'Переключить Тёмную / Изумрудную / Светлую тему', run: () => document.getElementById('btnThemeTop').click() },
    { cmd: '/donate', desc: 'Поддержать автора (DonationAlerts)', run: () => window.open('https://www.donationalerts.com/r/torgovec_ah', '_blank', 'noopener,noreferrer') },
  ];

  function updateInlinePopovers() {
    const val = msgInput.value;
    const slashPop = document.getElementById('slashPop');
    const atPop = document.getElementById('atPop');

    // 1. / commands
    if (val.startsWith('/') && !val.includes(' ')) {
      atPop.classList.remove('show');
      const q = val.toLowerCase();
      const hits = SLASH_CMDS.filter((c) => c.cmd.startsWith(q));
      if (hits.length) {
        slashPop.innerHTML = '<div class="pop-title">Команды</div>';
        for (const h of hits) {
          const b = document.createElement('button');
          b.className = 'pop-item';
          b.innerHTML = '<span><b>' + esc(h.cmd) + '</b></span><span class="pop-sub">' + esc(h.desc) + '</span>';
          b.addEventListener('click', () => {
            msgInput.value = '';
            closeAllPopovers();
            h.run();
          });
          slashPop.appendChild(b);
        }
        slashPop.classList.add('show');
        return;
      }
    }
    slashPop.classList.remove('show');

    // 2. @ context file picker
    const atMatch = val.match(/(?:^|\\s)@([^\\s]*)$/);
    if (atMatch) {
      const q = atMatch[1] || '';
      api('/api/files?path=' + encodeURIComponent(S.workspaceDir) + '&q=' + encodeURIComponent(q))
        .then((res) => {
          const files = (res.entries || []).filter((e) => !e.isDir).slice(0, 10);
          if (!files.length) { atPop.classList.remove('show'); return; }
          atPop.innerHTML = '<div class="pop-title">Прикрепить файл из папки (@)</div>';
          for (const f of files) {
            const b = document.createElement('button');
            b.className = 'pop-item';
            b.innerHTML = '<span>' + fileEmoji(f.ext) + ' ' + esc(f.name) + '</span><span class="pop-sub">' + esc(f.sizeHuman) + '</span>';
            b.addEventListener('click', async () => {
              msgInput.value = val.replace(/@[^\\s]*$/, '').trim();
              closeAllPopovers();
              await attachDiskPath(f.path);
            });
            atPop.appendChild(b);
          }
          atPop.classList.add('show');
        })
        .catch(() => {});
      return;
    }
    atPop.classList.remove('show');
  }

  // --- Send Message & Live SSE Stream ---
  const msgInput = document.getElementById('msgInput');
  function updateSendReady() {
    const btn = document.getElementById('btnSend');
    if (S.isStreaming) return;
    const ready = msgInput.value.trim().length > 0 || S.pendingAttachments.length > 0;
    btn.classList.toggle('ready', ready);
  }
  function setStreaming(active) {
    S.isStreaming = active;
    const btn = document.getElementById('btnSend');
    const icon = document.getElementById('sendIcon');
    btn.classList.toggle('stop', active);
    if (active) {
      btn.classList.remove('ready');
      icon.innerHTML = '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>';
      btn.title = 'Остановить генерацию';
    } else {
      icon.innerHTML = '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="6 11 12 5 18 11"/>';
      btn.title = 'Отправить (Enter)';
      updateSendReady();
    }
  }

  async function sendMessage(overrideText = null, opts = {}) {
    if (S.isStreaming) {
      await api('/api/abort', { method: 'POST' }).catch(() => {});
      return;
    }
    closeAllPopovers();
    const raw = (overrideText !== null ? overrideText : msgInput.value).trim();
    const voiceReply = Boolean(opts.voiceMode);

    // Direct slash command execution
    if (raw.startsWith('/') && !raw.includes(' ')) {
      const hit = SLASH_CMDS.find((c) => c.cmd === raw.toLowerCase());
      if (hit) { msgInput.value = ''; hit.run(); return; }
    }

    const atts = S.pendingAttachments.slice();
    if (!raw && atts.length === 0) return;

    if (overrideText === null) { msgInput.value = ''; msgInput.style.height = 'auto'; }
    S.pendingAttachments = [];
    renderPendingAtts();

    document.getElementById('stage').classList.remove('is-empty');
    const inner = document.getElementById('chatInner');
    const userMsgIdx = S.activeMessages.length;
    const userMsgRec = { role: 'user', text: raw, attachments: atts };
    const assistantMsgIdx = userMsgIdx + 1;
    const assistantMsgRec = { role: 'assistant', model: S.activeModel?.name || 'OllamaCode', text: '', thinking: '', tools: [], notices: [], metrics: null };
    S.activeMessages.push(userMsgRec, assistantMsgRec);
    inner.appendChild(renderUserMessageEl(userMsgRec, userMsgIdx));
    const a = createAssistantMessageEl(S.activeModel?.name || 'OllamaCode', assistantMsgIdx);
    const prepStartMs = Date.now();
    a.stats.innerHTML = '<span class="sp-hi">⚡ Подготовка...</span>';
    let prepTimer = setInterval(() => {
      const sec = Math.floor((Date.now() - prepStartMs) / 1000);
      if (sec < 5) {
        a.stats.innerHTML = '<span class="sp-hi">⚡ Подготовка... ' + sec + 'с</span>';
      } else if (sec < 15) {
        a.stats.innerHTML = '<span class="sp-hi">⚡ Загрузка модели / оценка промпта... ' + sec + 'с</span>';
      } else {
        a.stats.innerHTML =
          '<span class="sp-hi">⚡ Загрузка в RAM (' + sec + 'с)...</span> ' +
          '<span style="color:var(--text3)">Совет: ☁ Облако → 🚀 Разгон ПК → «Оптимизировать и перезапустить Ollama»</span>';
      }
    }, 1000);
    const stopPrepTimer = () => {
      if (prepTimer) { clearInterval(prepTimer); prepTimer = null; }
    };
    inner.appendChild(a.wrap);
    scrollBottom();

    setStreaming(true);
    setSpeedHud({ tokPerSec: 0, tokens: 0, live: true, reset: true });
    if (voiceReply && window.__jarvisOnTurnStart) window.__jarvisOnTurnStart(raw);

    let raf = false;
    const paintMd = () => { raf = false; a.md.innerHTML = renderMd(a.rawText); scrollBottom(); };
    const schedMd = () => { if (!raf) { raf = true; requestAnimationFrame(paintMd); } };

    try {
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-OllamaCode-Token': TOKEN },
        body: JSON.stringify({
          sessionId: S.activeSessionId,
          message: raw,
          attachmentIds: atts.map((x) => x.id),
          voiceMode: voiceReply,
        }),
      });
      if (!resp.ok) {
        let m = 'HTTP ' + resp.status;
        try { const j = await resp.json(); if (j.error) m = j.error; } catch {}
        throw new Error(m);
      }

      const reader = resp.body.getReader();
      const dec = new TextDecoder('utf-8');
      let buf = '';

      const onEv = (ev, d) => {
        if (ev === 'start' && d.sessionTitle) {
          const cur = S.sessions.find((x) => x.id === d.sessionId);
          if (cur) { cur.title = d.sessionTitle; renderTabs(); }
        } else if (ev === 'progress') {
          stopPrepTimer();
          const shortProv = d.provider && d.provider !== 'ollama' ? String(d.nodeName || d.provider).split(' ')[0] : '';
          setSpeedHud({ tokPerSec: d.tokPerSec, tokens: d.tokens, live: d.phase !== 'done', providerLabel: shortProv });
          a.stats.innerHTML =
            '<span class="sp-hi">⚡ ' + (Number(d.tokPerSec) || 0).toFixed(1) + ' ток/с</span>' +
            (d.nodeName && d.provider !== 'ollama' ? ' <span>·</span> <span style="color:var(--accent)">' + esc(d.nodeName) + '</span>' : '') +
            ' <span>·</span> ' + (d.tokens || 0) + ' ток.' +
            ' <span>·</span> ' + ((d.elapsedMs || 0) / 1000).toFixed(1) + 'с' +
            (d.ttftMs ? ' <span>·</span> TTFT ' + d.ttftMs + 'мс' : '');
        } else if (ev === 'thinking') {
          stopPrepTimer();
          a.thinkBox.style.display = 'block';
          a.rawThink += d.chunk || '';
          a.thinkPre.textContent = a.rawThink;
          scrollBottom();
        } else if (ev === 'text') {
          stopPrepTimer();
          a.rawText += d.chunk || '';
          schedMd();
          if (voiceReply && window.__jarvisStreamChunk) window.__jarvisStreamChunk(d.chunk || '', a.rawText);
        } else if (ev === 'tool_start') {
          document.getElementById('composerStatus').textContent = 'Выполняю ' + (d.tag || 'действие') + '...';
          if (voiceReply && window.__jarvisOnTool) window.__jarvisOnTool(d.tag || 'действие');
        } else if (ev === 'tool_result') {
          document.getElementById('composerStatus').textContent = '';
          a.tools.appendChild(buildToolCardEl(d.call, d.preview, d.result));
          if (d.call?.name === 'browser') {
            document.getElementById('btnDrawerBrowser').classList.add('has-live');
          }
          scrollBottom();
        } else if (ev === 'notice') {
          const n = document.createElement('div');
          n.className = 'notice-row'; n.textContent = d.message || '';
          a.notices.appendChild(n); scrollBottom();
        } else if (ev === 'loop_reset') {
          a.rawText = '';
          a.rawThink = '';
          a.md.innerHTML = '';
          a.thinkPre.textContent = '';
          a.thinkBox.style.display = 'none';
          if (voiceReply) {
            stopJarvisSpeech();
            setJarvisState('thinking', 'Перезапуск ответа (анти-зацикливание)...', d.reason || '');
          }
          scrollBottom();
        } else if (ev === 'permission_request') {
          openApprovalModal(d);
        } else if (ev === 'done') {
          paintMd();
          const m = d.metrics || {};
          const shortProvDone = m.provider && m.provider !== 'ollama' ? String(m.nodeName || m.provider).split(' ')[0] : '';
          setSpeedHud({ tokPerSec: m.tokPerSec || 0, tokens: m.evalCount || 0, live: false, providerLabel: shortProvDone });
          if (d.cloud) { S.cloud = d.cloud; if (window.__renderCloudChrome) window.__renderCloudChrome(); }
          if (Array.isArray(d.sessions)) { S.sessions = d.sessions; renderTabs(); }
          if (d.browser) {
            S.browser = d.browser;
            document.getElementById('btnDrawerBrowser').classList.toggle('has-live', Boolean(d.browser.running));
            if (document.getElementById('drawerBrowser').classList.contains('open')) loadBrowserStatus();
          }
          if (d.workspaceDir) S.workspaceDir = d.workspaceDir;
          if (d.github) {
            S.github = d.github;
            if (document.getElementById('drawerGithub').classList.contains('open')) loadGithubStatus(false);
          }
          if (typeof d.undoCount === 'number') S.undoCount = d.undoCount;
          if (typeof d.memoryCount === 'number') S.memoryCount = d.memoryCount;
          if (d.contextUsage) S.contextUsage = d.contextUsage;
          assistantMsgRec.text = a.rawText;
          assistantMsgRec.thinking = a.rawThink;
          assistantMsgRec.metrics = m;
          renderChrome();
          const parts = [
            '<span class="sp-hi">⚡ ' + (Number(m.tokPerSec) || 0).toFixed(1) + ' ток/с</span>',
          ];
          if (m.nodeName && m.provider && m.provider !== 'ollama') {
            parts.push('<span style="color:var(--accent)">' + esc(m.nodeName) + (m.nodeModel ? ' · ' + esc(m.nodeModel) : '') + '</span>');
          }
          parts.push((m.evalCount || 0) + ' ток.', 'TTFT ' + (m.ttftMs || 0) + 'мс');
          if (m.failoverCount > 0) parts.push('↻ failover ×' + m.failoverCount);
          if (typeof m.kvCachePct === 'number') parts.push('KV-кэш ~' + m.kvCachePct + '%');
          a.stats.innerHTML = parts.join(' <span>·</span> ');
          if (S.doneSound && !voiceReply && typeof playJarvisTone === 'function') playJarvisTone('done');
          if (voiceReply && window.__jarvisOnTurnDone) window.__jarvisOnTurnDone(a.rawText);
        } else if (ev === 'error') {
          if (d.cloud) { S.cloud = d.cloud; if (window.__renderCloudChrome) window.__renderCloudChrome(); }
          const n = document.createElement('div');
          n.className = 'notice-row error'; n.textContent = '✗ ' + (d.message || 'Ошибка');
          a.notices.appendChild(n);
          if (voiceReply && window.__jarvisOnTurnError) window.__jarvisOnTurnError(d.message || 'Ошибка');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let sep;
        while ((sep = buf.indexOf('\\n\\n')) !== -1) {
          const rawEv = buf.slice(0, sep);
          buf = buf.slice(sep + 2);
          let ev = 'message', ds = '';
          for (const l of rawEv.split('\\n')) {
            if (l.startsWith('event:')) ev = l.slice(6).trim();
            else if (l.startsWith('data:')) ds += l.slice(5).trim();
          }
          if (ds) { try { onEv(ev, JSON.parse(ds)); } catch {} }
        }
      }
    } catch (err) {
      const n = document.createElement('div');
      n.className = 'notice-row error'; n.textContent = '✗ ' + err.message;
      a.notices.appendChild(n);
    } finally {
      stopPrepTimer();
      setStreaming(false);
      document.getElementById('composerStatus').textContent = '';
      document.getElementById('speedPill').classList.remove('live');
    }
  }

  msgInput.addEventListener('input', () => {
    msgInput.style.height = 'auto';
    msgInput.style.height = Math.min(180, msgInput.scrollHeight) + 'px';
    updateSendReady();
    updateInlinePopovers();
  });
  msgInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    } else if (e.key === 'Escape') {
      closeAllPopovers();
    }
  });
  document.getElementById('btnSend').addEventListener('click', () => sendMessage());

  // --- Permission Modal ---
  function openPermModal() {
    S.selectedPermMode = S.permissionMode || 'full-computer';
    document.getElementById('permDirInput').value = S.workspaceDir || '';
    document.querySelectorAll('#permCards .perm-card').forEach((c) => {
      c.classList.toggle('sel', c.dataset.mode === S.selectedPermMode);
    });
    document.getElementById('permModal').classList.add('show');
  }
  document.querySelectorAll('#permCards .perm-card').forEach((c) => {
    c.addEventListener('click', () => {
      S.selectedPermMode = c.dataset.mode;
      document.querySelectorAll('#permCards .perm-card').forEach((x) => x.classList.remove('sel'));
      c.classList.add('sel');
    });
  });
  document.getElementById('pmDesk').addEventListener('click', () => { if (S.systemPaths.desktop) document.getElementById('permDirInput').value = S.systemPaths.desktop; });
  document.getElementById('pmDocs').addEventListener('click', () => { if (S.systemPaths.documents) document.getElementById('permDirInput').value = S.systemPaths.documents; });
  document.getElementById('pmDown').addEventListener('click', () => { if (S.systemPaths.downloads) document.getElementById('permDirInput').value = S.systemPaths.downloads; });
  document.getElementById('btnSavePerm').addEventListener('click', async () => {
    try {
      await api('/api/permissions', {
        method: 'POST',
        body: { mode: S.selectedPermMode, workspaceDir: document.getElementById('permDirInput').value.trim() },
      });
      document.getElementById('permModal').classList.remove('show');
      await loadState(false);
    } catch (err) { alert('Ошибка: ' + err.message); }
  });
  document.getElementById('btnPermTop').addEventListener('click', openPermModal);
  document.getElementById('dlPerm').addEventListener('click', () => { closeDrawers(); openPermModal(); });

  // --- Runtime Approval Modal ---
  function openApprovalModal(req) {
    S.pendingApprovalId = req.requestId;
    document.getElementById('appTitle').textContent = req.dangerous ? '⚠ Опасная операция' : 'Подтвердите действие';
    document.getElementById('appSummary').textContent = req.summary || '';
    document.getElementById('appReason').textContent = req.reason || '';
    const ex = document.getElementById('appExtra');
    ex.innerHTML = '';
    if (req.command) {
      ex.innerHTML = '<div class="tool-out">$ ' + esc(req.command) + '</div>';
    } else if (req.diff?.lines?.length) {
      let h = '<div class="diff-box">';
      for (const l of req.diff.lines.slice(0, 24)) {
        const cls = l.type === '+' ? 'add' : l.type === '-' ? 'del' : 'ctx';
        h += '<div class="diff-line ' + cls + '">' + esc((l.type === '+' ? '+ ' : l.type === '-' ? '- ' : '  ') + (l.text || '')) + '</div>';
      }
      ex.innerHTML = h + '</div>';
    }
    document.getElementById('appAlways').style.display = req.dangerous ? 'none' : 'inline-flex';
    document.getElementById('approvalModal').classList.add('show');
  }
  async function replyApp(dec) {
    const id = S.pendingApprovalId;
    S.pendingApprovalId = null;
    document.getElementById('approvalModal').classList.remove('show');
    if (id) await api('/api/permission-reply', { method: 'POST', body: { requestId: id, decision: dec } }).catch(() => {});
  }
  document.getElementById('appYes').addEventListener('click', () => replyApp('allow'));
  document.getElementById('appAlways').addEventListener('click', () => replyApp('always'));
  document.getElementById('appDeny').addEventListener('click', () => replyApp('deny'));

  // --- Full Searchable Model Library Modal (LLMs + Abliterated + Uncensored Image Gen) ---
  function renderModelLibrary() {
    const catBar = document.getElementById('libCatBar');
    const list = document.getElementById('recModelsList');
    const igBar = document.getElementById('libIgBar');
    const customInp = document.getElementById('pullCustomInp');
    const countHint = document.getElementById('libCountHint');
    const q = (S.libQuery || '').trim().toLowerCase();

    const cats = (S.modelCategories && S.modelCategories.length)
      ? S.modelCategories
      : [
          { id: 'all', label: 'Все' },
          { id: 'abliterated', label: '🔓 Abliterated' },
          { id: 'coding', label: '💻 Код' },
          { id: 'chat', label: '💬 Чат' },
          { id: 'vision', label: '👁 Vision' },
          { id: 'reasoning', label: '🧠 Рассуждения' },
          { id: 'image-gen', label: '🎨 Генерация фото' },
        ];

    const catalog = S.modelCatalog && S.modelCatalog.length ? S.modelCatalog : S.recommendedModels;
    const igCatalog = S.imageGenCatalog || [];

    catBar.innerHTML = '';
    for (const c of cats) {
      let n = 0;
      if (c.id === 'all') n = catalog.length;
      else if (c.id === 'image-gen') n = igCatalog.length;
      else if (c.id === 'abliterated') n = catalog.filter((m) => m.abliterated || m.uncensored || m.category === 'abliterated').length;
      else if (c.id === 'vision') n = catalog.filter((m) => m.vision || m.category === 'vision' || (m.tags || []).includes('vision')).length;
      else n = catalog.filter((m) => m.category === c.id || (m.tags || []).includes(c.id)).length;

      const btn = document.createElement('button');
      btn.className = 'cat-pill' + (S.libCategory === c.id ? ' active' : '');
      btn.textContent = c.label + ' (' + n + ')';
      btn.addEventListener('click', () => {
        S.libCategory = c.id;
        if (c.id === 'image-gen' && !S.imageGen) loadImageGenStatus();
        renderModelLibrary();
      });
      catBar.appendChild(btn);
    }

    list.innerHTML = '';
    const isIgTab = S.libCategory === 'image-gen';
    igBar.style.display = isIgTab ? 'flex' : 'none';
    customInp.placeholder = isIgTab
      ? 'Прямая ссылка на .safetensors / .ckpt / .gguf (например, с HuggingFace)'
      : 'Свой тег Ollama или hf.co/... (напр.: huihui_ai/qwen3-abliterated:8b)';

    if (isIgTab) {
      const installedFiles = new Set((S.imageGen?.installedModels || []).map((m) => m.filename));
      const filtered = igCatalog.filter((m) => {
        if (!q) return true;
        const hay = (m.name + ' ' + m.filename + ' ' + m.arch + ' ' + m.desc + ' ' + (m.tags || []).join(' ')).toLowerCase();
        return hay.includes(q);
      });
      countHint.textContent = 'Показано моделей генерации фото: ' + filtered.length + ' из ' + igCatalog.length + ' · Скачано: ' + installedFiles.size;

      if (filtered.length === 0) {
        list.innerHTML = '<div style="padding:18px;text-align:center;color:var(--text-soft);font-size:12.5px">По запросу ничего не найдено</div>';
        return;
      }

      for (const m of filtered) {
        const isInst = installedFiles.has(m.filename);
        const card = document.createElement('div');
        card.className = 'lib-card';
        card.innerHTML =
          '<div style="flex:1;min-width:0">' +
            '<div class="lib-meta">' +
              '<span style="font-weight:700;font-size:13.5px">' + esc(m.name) + '</span>' +
              '<span class="pill blue">' + esc(String(m.arch || '').toUpperCase()) + '</span>' +
              '<span class="pill">' + esc(m.size) + '</span>' +
              '<span class="pill">' + esc(m.vram) + '</span>' +
              (m.uncensored ? '<span class="pill orange">🔓 Без цензуры</span>' : '') +
              (isInst ? '<span class="pill green">✓ Скачана</span>' : '') +
            '</div>' +
            '<div class="perm-d">' + esc(m.desc) + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:5px;flex-shrink:0">' +
            (isInst
              ? '<button class="btn btn-sm btn-primary" data-act="use">🎨 Открыть</button><button class="btn btn-sm btn-danger" data-act="del" title="Удалить файл">🗑</button>'
              : '<button class="btn btn-sm btn-primary" data-act="dl">⬇ Скачать</button>') +
          '</div>';
        const dlBtn = card.querySelector('[data-act="dl"]');
        if (dlBtn) dlBtn.addEventListener('click', () => downloadImageModel({ id: m.id }));
        const useBtn = card.querySelector('[data-act="use"]');
        if (useBtn) useBtn.addEventListener('click', () => {
          document.getElementById('pullModal').classList.remove('show');
          openImagineDrawer();
          setTimeout(() => { document.getElementById('igModelSelect').value = m.filename; }, 200);
        });
        const delBtn = card.querySelector('[data-act="del"]');
        if (delBtn) delBtn.addEventListener('click', () => deleteImageModel(m.filename));
        list.appendChild(card);
      }
      return;
    }

    // LLM / Abliterated / Coding / Vision / Reasoning tab
    const installedNames = new Set((S.models || []).map((m) => String(m.name || '').toLowerCase()));
    const filtered = catalog.filter((m) => {
      const isAbl = Boolean(m.abliterated || m.uncensored || m.category === 'abliterated');
      if (S.libCategory === 'abliterated' && !isAbl) return false;
      else if (S.libCategory === 'vision' && !(m.vision || m.category === 'vision' || (m.tags || []).includes('vision'))) return false;
      else if (S.libCategory !== 'all' && S.libCategory !== 'abliterated' && S.libCategory !== 'vision' && m.category !== S.libCategory && !(m.tags || []).includes(S.libCategory)) return false;
      if (!q) return true;
      const hay = (m.name + ' ' + (m.params || '') + ' ' + (m.desc || '') + ' ' + (m.tags || []).join(' ')).toLowerCase();
      return hay.includes(q);
    });

    countHint.textContent = 'Показано моделей: ' + filtered.length + ' из ' + catalog.length + ' · В Ollama установлено: ' + installedNames.size;

    if (filtered.length === 0) {
      list.innerHTML = '<div style="padding:18px;text-align:center;color:var(--text-soft);font-size:12.5px">Ничего не найдено. Вы можете ввести любой тег Ollama или <code>hf.co/...</code> в поле ниже и скачать напрямую!</div>';
      return;
    }

    for (const r of filtered) {
      const rn = String(r.name || '').toLowerCase();
      const isInst = installedNames.has(rn) || installedNames.has(rn + ':latest');
      const isAbl = Boolean(r.abliterated || r.uncensored);
      const card = document.createElement('div');
      card.className = 'lib-card';
      card.innerHTML =
        '<div style="flex:1;min-width:0">' +
          '<div class="lib-meta">' +
            '<span style="font-weight:700;font-size:13.5px;word-break:break-all">' + esc(r.name) + '</span>' +
            (r.params ? '<span class="pill blue">' + esc(r.params) + '</span>' : '') +
            (r.size ? '<span class="pill">' + esc(r.size) + '</span>' : '') +
            (r.vram ? '<span class="pill">' + esc(r.vram) + '</span>' : '') +
            (isAbl ? '<span class="pill orange">🔓 Abliterated</span>' : '') +
            (r.vision ? '<span class="pill green">👁 Фото</span>' : '') +
            (r.thinking ? '<span class="pill purple">🧠 Think</span>' : '') +
            (isInst ? '<span class="pill green">✓ Установлена</span>' : '') +
          '</div>' +
          '<div class="perm-d">' + esc(r.desc) + '</div>' +
        '</div>' +
        '<div style="flex-shrink:0">' +
          (isInst
            ? '<button class="btn btn-sm" data-act="use">Выбрать</button>'
            : '<button class="btn btn-sm btn-primary" data-act="pull">⬇ Скачать</button>') +
        '</div>';
      const pullBtn = card.querySelector('[data-act="pull"]');
      if (pullBtn) pullBtn.addEventListener('click', () => startPull(r.name));
      const useBtn = card.querySelector('[data-act="use"]');
      if (useBtn) useBtn.addEventListener('click', async () => {
        const match = S.models.find((x) => {
          const xn = String(x.name || '').toLowerCase();
          return xn === rn || xn === rn + ':latest';
        });
        if (match) {
          document.getElementById('pullModal').classList.remove('show');
          await switchModel({ model: match.name });
        }
      });
      list.appendChild(card);
    }
  }

  function openPullModal(initialCat = null) {
    if (typeof initialCat === 'string' && initialCat) S.libCategory = initialCat;
    document.getElementById('libSearchInp').value = S.libQuery || '';
    document.getElementById('pullModal').classList.add('show');
    renderModelLibrary();
    if (S.libCategory === 'image-gen' || !S.imageGen) loadImageGenStatus();
  }

  async function startPull(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    if (S.libCategory === 'image-gen' && /^https?:\\/\\//i.test(clean)) {
      await downloadImageModel({ url: clean });
      return;
    }
    const w = document.getElementById('pullProgWrap');
    const t = document.getElementById('pullProgTxt');
    const b = document.getElementById('pullProgBar');
    w.style.display = 'flex'; t.textContent = 'Загрузка ' + clean + '...'; b.style.width = '5%';
    try {
      await readSseStream('/api/pull', { model: clean }, (ev, d) => {
        if (ev === 'progress') {
          const pct = d.total > 0 ? Math.min(100, Math.round((d.completed / d.total) * 100)) : 20;
          b.style.width = pct + '%';
          t.textContent = (d.status || 'Загрузка') + (d.total > 0 ? ' — ' + pct + '%' : '');
        } else if (ev === 'done') {
          b.style.width = '100%';
          t.textContent = '✓ Модель ' + clean + ' готова к работе!';
        } else if (ev === 'error') {
          t.textContent = '✗ ' + d.message;
        }
      });
      await loadState(false);
      renderModelLibrary();
    } catch (err) { t.textContent = '✗ ' + err.message; }
  }

  document.getElementById('btnPullTop').addEventListener('click', () => openPullModal());
  document.getElementById('dlPull').addEventListener('click', () => { closeDrawers(); openPullModal(); });
  document.getElementById('closePull').addEventListener('click', () => document.getElementById('pullModal').classList.remove('show'));
  document.getElementById('closePullTop').addEventListener('click', () => document.getElementById('pullModal').classList.remove('show'));
  document.getElementById('btnPullCustom').addEventListener('click', () => startPull(document.getElementById('pullCustomInp').value));
  document.getElementById('libSearchInp').addEventListener('input', (e) => {
    S.libQuery = e.target.value;
    renderModelLibrary();
  });
  document.getElementById('libIgInstallVulkan').addEventListener('click', () => installImageEngine('vulkan', 'lib'));
  document.getElementById('libIgInstallCpu').addEventListener('click', () => installImageEngine('cpu', 'lib'));
  document.getElementById('libIgOpenStudio').addEventListener('click', () => {
    document.getElementById('pullModal').classList.remove('show');
    openImagineDrawer();
  });

  // --- Benchmark, Undo, Clear, Refresh ---
  async function runBenchmark() {
    closeDrawers();
    document.getElementById('benchModal').classList.add('show');
    document.getElementById('benchSub').textContent = 'Измеряем реальную скорость на вашем ПК...';
    document.getElementById('benchBody').innerHTML = '';
    try {
      const res = await api('/api/bench', { method: 'POST' });
      const b = res.bench;
      const mx = Math.max(1, b.console.tokPerSec, b.agentCold.tokPerSec, b.agentWarm.tokPerSec);
      const ratio = b.console.tokPerSec > 0 ? Math.round((b.agentWarm.tokPerSec / b.console.tokPerSec) * 100) : 100;
      const row = (lbl, m) =>
        '<div style="margin-bottom:10px">' +
          '<div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px"><span>' + lbl + '</span><b style="color:var(--success)">' + m.tokPerSec + ' ток/с · TTFT ' + m.ttftMs + 'мс</b></div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + Math.round((m.tokPerSec / mx) * 100) + '%;background:var(--success)"></div></div>' +
        '</div>';
      document.getElementById('benchSub').textContent = 'Модель: ' + res.model + ' · Скорость диалога: ' + ratio + '% от чистой консоли!';
      document.getElementById('benchBody').innerHTML =
        row('1. Чистая консоль (ollama run)', b.console) +
        row('2. OllamaCode (первый шаг)', b.agentCold) +
        row('3. OllamaCode (тёплый KV-кэш)', b.agentWarm);
    } catch (err) { document.getElementById('benchSub').textContent = '✗ ' + err.message; }
  }
  document.getElementById('dlBench').addEventListener('click', runBenchmark);
  document.getElementById('closeBench').addEventListener('click', () => document.getElementById('benchModal').classList.remove('show'));

  async function runUndo() {
    const r = await api('/api/undo', { method: 'POST' });
    await loadState(false);
    alert(r.message);
  }
  document.getElementById('btnUndoTop').addEventListener('click', runUndo);
  document.getElementById('dlUndoBtn').addEventListener('click', runUndo);

  async function clearCurrentSession() {
    await api('/api/clear', { method: 'POST' });
    S.activeMessages = [];
    renderAllMessages();
    setSpeedHud({ tokPerSec: 0, tokens: 0, live: false, reset: true });
  }
  document.getElementById('dlRefresh').addEventListener('click', async () => {
    await api('/api/refresh-models', { method: 'POST', body: { autoStart: true } });
    await loadState(false);
  });

  // --- Command Palette (🔍 / Ctrl+K) ---
  function openPalette() {
    const m = document.getElementById('paletteModal');
    const inp = document.getElementById('paletteInput');
    inp.value = '';
    m.classList.add('show');
    renderPalette('');
    setTimeout(() => inp.focus(), 20);
  }
  function renderPalette(q) {
    const list = document.getElementById('paletteList');
    const ql = q.trim().toLowerCase();
    list.innerHTML = '';
    const items = [];
    for (const c of SLASH_CMDS) items.push({ label: c.cmd + ' — ' + c.desc, sub: 'Команда', run: c.run });
    for (const s of S.sessions) items.push({ label: '✎ ' + s.title, sub: 'Сессия', run: () => selectSession(s.id) });
    for (const m of S.models.filter((x) => !x.isEmbedding)) {
      items.push({ label: m.name + (m.supportsVision ? ' (👁 Фото)' : ''), sub: 'Модель', run: () => switchModel({ model: m.name }) });
    }
    const hits = ql ? items.filter((i) => i.label.toLowerCase().includes(ql) || i.sub.toLowerCase().includes(ql)) : items;
    for (const h of hits.slice(0, 14)) {
      const b = document.createElement('button');
      b.className = 'pop-item';
      b.innerHTML = '<span>' + esc(h.label) + '</span><span class="pop-sub">' + esc(h.sub) + '</span>';
      b.addEventListener('click', () => { document.getElementById('paletteModal').classList.remove('show'); h.run(); });
      list.appendChild(b);
    }
  }
  document.getElementById('btnPalette').addEventListener('click', openPalette);
  document.getElementById('paletteInput').addEventListener('input', (e) => renderPalette(e.target.value));
  document.getElementById('paletteModal').addEventListener('click', (e) => {
    if (e.target === document.getElementById('paletteModal')) document.getElementById('paletteModal').classList.remove('show');
  });
  // --- J.A.R.V.I.S. Full-Duplex Voice Engine (Holographic HUD + Streaming TTS + Wake Word + Offline Whisper) ---
  const J = {
    hudOpen: false,
    active: false, // microphone session active
    state: 'idle', // 'idle' | 'standby' | 'listening' | 'thinking' | 'speaking'
    wakeArmed: false, // after hearing bare "Джарвис", waiting for the command
    recognition: null,
    audioCtx: null,
    analyser: null,
    micStream: null,
    freqData: null,
    rafId: null,
    orbPhase: 0,
    audioLevel: 0,
    ttsQueue: [],
    ttsBusy: false,
    ttsAudioEl: null,
    streamBuf: '',
    turnFinished: false,
    // Offline 16kHz PCM WAV recorder for whisper.cpp
    recNode: null,
    recChunks: [],
    recSampleRate: 16000,
    recActive: false,
    recSilentFrames: 0,
    recHadSpeech: false,
  };

  function getAudioCtx() {
    if (!J.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) J.audioCtx = new AC();
    }
    if (J.audioCtx && J.audioCtx.state === 'suspended') {
      J.audioCtx.resume().catch(() => {});
    }
    return J.audioCtx;
  }

  function playJarvisTone(kind = 'wake') {
    if (!S.voice.soundFx) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const playBeep = (freq, start, dur, vol = 0.08, type = 'sine') => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.0001, now + start);
        gain.gain.exponentialRampToValueAtTime(vol, now + start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur + 0.02);
      };
      if (kind === 'wake') {
        playBeep(523.25, 0.0, 0.14, 0.07, 'sine');
        playBeep(783.99, 0.09, 0.18, 0.08, 'sine');
        playBeep(1046.5, 0.18, 0.22, 0.05, 'triangle');
      } else if (kind === 'send') {
        playBeep(660, 0.0, 0.1, 0.06, 'sine');
        playBeep(880, 0.06, 0.12, 0.05, 'sine');
      } else if (kind === 'done') {
        playBeep(740, 0.0, 0.12, 0.05, 'sine');
      } else if (kind === 'stop') {
        playBeep(440, 0.0, 0.1, 0.06, 'sine');
        playBeep(310, 0.07, 0.14, 0.05, 'sine');
      }
    } catch {}
  }

  function cleanSpeechTextClient(raw) {
    if (!raw) return '';
    let t = String(raw);
    t = t.replace(/<(write_file|edit_file|read_file|list_files|search_files|create_folder|move_file|copy_file|delete_file|run_command|browser|github)\\b[^>]*>[\\s\\S]*?<\\/\\1>/gi, ' ');
    t = t.replace(/<(write_file|edit_file|read_file|list_files|search_files|create_folder|move_file|copy_file|delete_file|run_command|browser|github)\\b[^>]*\\/?>/gi, ' ');
    t = t.replace(/\`\`\`[\\s\\S]*?\`\`\`/g, ' Код выведен на экран. ');
    t = t.replace(/\\[([^\\]]+)\\]\\((https?:\\/\\/[^)]+)\\)/g, '$1');
    t = t.replace(/https?:\\/\\/\\S+/gi, 'ссылка');
    t = t.replace(/\`([^\`\\n]{1,60})\`/g, '$1');
    t = t.replace(/\`([^\`\\n]+)\`/g, 'фрагмент кода');
    t = t.replace(/^#{1,6}\\s+/gm, '');
    t = t.replace(/^>\\s?/gm, '');
    t = t.replace(/^\\s*[-*+•]\\s+/gm, '');
    t = t.replace(/^\\s*\\d+\\.\\s+/gm, '');
    t = t.replace(/\\*\\*([^*]+)\\*\\*/g, '$1');
    t = t.replace(/__([^_]+)__/g, '$1');
    t = t.replace(/\\*([^*\\n]+)\\*/g, '$1');
    t = t.replace(/~~([^~]+)~~/g, '$1');
    t = t.replace(/^\\|.*\\|$/gm, ' ');
    t = t.replace(/\\s*\\n+\\s*/g, '. ');
    t = t.replace(/\\s{2,}/g, ' ');
    t = t.replace(/\\.{2,}/g, '.');
    t = t.replace(/([!?])\\./g, '$1');
    return t.replace(/^[\\s.,;:]+/, '').trim();
  }

  function extractClientSentences(buffer, flush) {
    const src = String(buffer || '');
    if (!src.trim()) return { sentences: [], remainder: flush ? '' : src };
    const fences = (src.match(/\`\`\`/g) || []).length;
    if (fences % 2 === 1 && !flush) return { sentences: [], remainder: src };
    const sentences = [];
    let cursor = 0;
    const re = /([.!?]+(?:\\s+|$)|\\n{2,})/g;
    let m;
    while ((m = re.exec(src)) !== null) {
      const endIdx = m.index + m[0].length;
      const prev = m.index > 0 ? src[m.index - 1] : '';
      const next = endIdx < src.length ? src[endIdx] : '';
      if (m[0].startsWith('.') && /\\d/.test(prev) && /\\d/.test(next)) continue;
      const cleaned = cleanSpeechTextClient(src.slice(cursor, endIdx));
      if (cleaned.length >= 14 || (cleaned.length > 0 && /[!?\\n]/.test(m[0]))) {
        sentences.push(cleaned);
        cursor = endIdx;
      }
    }
    let remainder = src.slice(cursor);
    if (flush && remainder.trim()) {
      const tail = cleanSpeechTextClient(remainder);
      if (tail) sentences.push(tail);
      remainder = '';
    }
    return { sentences, remainder };
  }

  function matchClientWakeWord(transcript) {
    const raw = String(transcript || '').trim();
    if (!raw) return { matched: false, command: '' };
    const norm = raw.toLowerCase().replace(/ё/g, 'е');
    const words = (Array.isArray(S.voice.wakeWords) ? S.voice.wakeWords : ['джарвис', 'jarvis'])
      .map((w) => String(w || '').trim().toLowerCase().replace(/ё/g, 'е'))
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);
    for (const w of words) {
      const escW = w.replace(/[.*+?^$()|[\\]\\\\]/g, '\\\\$&');
      const re = new RegExp('(?:^|[\\\\s,.;:!?])(' + escW + ')(?=$|[\\\\s,.;:!?])', 'i');
      const m = re.exec(norm);
      if (m) {
        const idx = m.index + m[0].length;
        const cmd = raw.slice(idx).replace(/^[\\s,.:;!?-]+/, '').trim();
        return { matched: true, wakeWord: w, command: cmd };
      }
    }
    return { matched: false, command: '' };
  }

  function setJarvisState(st, transcript, sub) {
    J.state = st;
    const lbl = document.getElementById('jarvisStateLbl');
    const dot = document.getElementById('jarvisDot');
    const topBtn = document.getElementById('btnJarvisHud');
    const micBtn = document.getElementById('btnMicQuick');
    const talkBtn = document.getElementById('jarvisTalkBtn');

    const map = {
      idle: { txt: 'ГОТОВ К ДИАЛОГУ', cls: '', dot: '#38bdf8' },
      standby: { txt: 'ОЖИДАНИЕ: «' + (S.voice.assistantName || 'ДЖАРВИС').toUpperCase() + '»', cls: '', dot: '#38bdf8' },
      listening: { txt: 'СЛУШАЮ ВАС...', cls: 'listening', dot: '#22d3ee' },
      thinking: { txt: 'АНАЛИЗ И ВЫПОЛНЕНИЕ...', cls: 'thinking', dot: '#fbbf24' },
      speaking: { txt: (S.voice.assistantName || 'ДЖАРВИС').toUpperCase() + ' ГОВОРИТ', cls: 'speaking', dot: '#34d399' },
    };
    const info = map[st] || map.idle;
    lbl.textContent = info.txt;
    lbl.className = 'jarvis-state-lbl' + (info.cls ? ' ' + info.cls : '');
    dot.style.background = info.dot;
    dot.style.boxShadow = '0 0 12px ' + info.dot;
    if (typeof transcript === 'string') document.getElementById('jarvisTranscript').textContent = transcript;
    if (typeof sub === 'string') document.getElementById('jarvisSub').textContent = sub;

    const live = J.active || st === 'listening' || st === 'standby' || st === 'speaking';
    topBtn.classList.toggle('has-live', live);
    micBtn.classList.toggle('live', st === 'listening' || st === 'standby');
    talkBtn.textContent = st === 'listening'
      ? (S.voice.sttEngine === 'whisper' ? '✓ Отправить запись' : '🎙 Слушаю...')
      : st === 'speaking'
        ? '🎙 Перебить и сказать'
        : '🎙 Начать слушать';
  }

  function pickBestBrowserVoice() {
    if (!window.speechSynthesis) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    if (S.voice.voiceName) {
      const exact = voices.find((v) => v.name === S.voice.voiceName);
      if (exact) return exact;
    }
    const langPrefix = (S.voice.lang || 'ru-RU').split('-')[0].toLowerCase();
    const matching = voices.filter((v) => (v.lang || '').toLowerCase().startsWith(langPrefix));
    if (langPrefix === 'ru') {
      // Prefer natural male baritone Jarvis-like voices on Windows Edge / Chrome
      const preferred = ['dmitry', 'дмитрий', 'pavel', 'павел', 'yuri', 'юрий', 'maxim', 'google русский'];
      for (const p of preferred) {
        const hit = matching.find((v) => v.name.toLowerCase().includes(p));
        if (hit) return hit;
      }
    }
    return matching.find((v) => v.name.toLowerCase().includes('natural')) || matching[0] || voices[0];
  }

  function stopJarvisSpeech() {
    J.ttsQueue = [];
    J.ttsBusy = false;
    J.streamBuf = '';
    if (window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
    if (J.ttsAudioEl) {
      try { J.ttsAudioEl.pause(); J.ttsAudioEl.currentTime = 0; } catch {}
      J.ttsAudioEl = null;
    }
  }

  async function pumpJarvisTts() {
    if (J.ttsBusy) return;
    if (!J.ttsQueue.length) {
      if (J.turnFinished) {
        J.turnFinished = false;
        playJarvisTone('done');
        if (J.active && S.voice.autoListenAfterSpeak && S.voice.mode !== 'ptt') {
          startJarvisListening(S.voice.mode === 'wake' ? 'standby' : 'listening');
        } else {
          setJarvisState('idle', document.getElementById('jarvisTranscript').textContent, 'Нажмите на сферу или Пробел, чтобы ответить');
        }
      }
      return;
    }

    const sentence = J.ttsQueue.shift();
    if (!sentence) { pumpJarvisTts(); return; }
    J.ttsBusy = true;
    setJarvisState('speaking', sentence, 'Нажмите на сферу или Пробел, чтобы перебить');

    // Pause Web Speech STT while speaking to prevent echo loop (unless barge-in is click/space)
    if (J.recognition) {
      try { J.recognition.onend = null; J.recognition.stop(); } catch {}
      J.recognition = null;
    }

    const finishOne = () => {
      J.ttsBusy = false;
      pumpJarvisTts();
    };

    if (S.voice.ttsEngine === 'system' || !window.speechSynthesis) {
      try {
        const resp = await fetch('/api/voice/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-OllamaCode-Token': TOKEN },
          body: JSON.stringify({ text: sentence, voiceName: S.voice.voiceName, rate: S.voice.rate, lang: S.voice.lang }),
        });
        if (!resp.ok) throw new Error('System TTS HTTP ' + resp.status);
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.volume = S.voice.volume || 1.0;
        J.ttsAudioEl = audio;
        audio.onended = () => { URL.revokeObjectURL(url); J.ttsAudioEl = null; finishOne(); };
        audio.onerror = () => { URL.revokeObjectURL(url); J.ttsAudioEl = null; finishOne(); };
        await audio.play();
        return;
      } catch {
        // Fallback to browser TTS if system TTS failed
      }
    }

    if (!window.speechSynthesis) {
      finishOne();
      return;
    }

    try {
      const utt = new SpeechSynthesisUtterance(sentence);
      const voice = pickBestBrowserVoice();
      if (voice) utt.voice = voice;
      utt.lang = S.voice.lang || 'ru-RU';
      utt.rate = S.voice.rate || 1.06;
      utt.pitch = S.voice.pitch || 0.94;
      utt.volume = S.voice.volume || 1.0;
      utt.onend = finishOne;
      utt.onerror = finishOne;
      window.speechSynthesis.speak(utt);
    } catch {
      finishOne();
    }
  }

  function enqueueJarvisSpeech(sentence) {
    const clean = cleanSpeechTextClient(sentence);
    if (!clean) return;
    J.ttsQueue.push(clean);
    pumpJarvisTts();
  }

  window.__jarvisSpeakText = (txt) => {
    stopJarvisSpeech();
    J.turnFinished = false;
    const { sentences } = extractClientSentences(txt, true);
    if (!sentences.length) return;
    for (const s of sentences) J.ttsQueue.push(s);
    pumpJarvisTts();
  };

  window.__jarvisOnTurnStart = (userText) => {
    stopJarvisSpeech();
    J.streamBuf = '';
    J.turnFinished = false;
    setJarvisState('thinking', '«' + userText + '»', 'Обрабатываю запрос...');
  };

  window.__jarvisOnTool = (tag) => {
    setJarvisState('thinking', document.getElementById('jarvisTranscript').textContent, 'Выполняю инструмент: ' + tag + '...');
  };

  window.__jarvisStreamChunk = (chunk) => {
    J.streamBuf += chunk || '';
    const { sentences, remainder } = extractClientSentences(J.streamBuf, false);
    J.streamBuf = remainder;
    for (const s of sentences) enqueueJarvisSpeech(s);
  };

  window.__jarvisOnTurnDone = (fullText) => {
    const { sentences } = extractClientSentences(J.streamBuf, true);
    J.streamBuf = '';
    J.turnFinished = true;
    if (sentences.length) {
      for (const s of sentences) enqueueJarvisSpeech(s);
    } else if (!J.ttsBusy && !J.ttsQueue.length && fullText) {
      enqueueJarvisSpeech(fullText);
    } else {
      pumpJarvisTts();
    }
  };

  window.__jarvisOnTurnError = (errMsg) => {
    J.turnFinished = true;
    setJarvisState('idle', 'Ошибка: ' + errMsg, 'Нажмите на сферу, чтобы попробовать снова');
  };

  // --- Microphone Audio Analyser (for live 60fps Arc Reactor FFT wave) ---
  async function ensureMicAnalyser() {
    if (J.micStream && J.analyser) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
    try {
      const ctx = getAudioCtx();
      J.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const src = ctx.createMediaStreamSource(J.micStream);
      J.analyser = ctx.createAnalyser();
      J.analyser.fftSize = 128;
      src.connect(J.analyser);
      J.freqData = new Uint8Array(J.analyser.frequencyBinCount);
      return true;
    } catch {
      return false;
    }
  }

  function releaseMicAnalyser() {
    if (J.micStream) {
      J.micStream.getTracks().forEach((t) => t.stop());
      J.micStream = null;
    }
    J.analyser = null;
    J.freqData = null;
  }

  // --- Offline 16kHz PCM WAV encoder + Whisper STT Recorder ---
  function encodePcmWav16k(chunks, inputRate) {
    let totalLen = 0;
    for (const c of chunks) totalLen += c.length;
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const c of chunks) { merged.set(c, offset); offset += c.length; }
    const ratio = inputRate / 16000;
    const outLen = Math.max(1, Math.floor(merged.length / ratio));
    const buf = new ArrayBuffer(44 + outLen * 2);
    const view = new DataView(buf);
    const wrStr = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    wrStr(0, 'RIFF'); view.setUint32(4, 36 + outLen * 2, true); wrStr(8, 'WAVE');
    wrStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, 1, true); view.setUint32(24, 16000, true);
    view.setUint32(28, 32000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    wrStr(36, 'data'); view.setUint32(40, outLen * 2, true);
    for (let i = 0; i < outLen; i++) {
      const s = Math.max(-1, Math.min(1, merged[Math.floor(i * ratio)] || 0));
      view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return btoa(bin);
  }

  async function startWhisperRecording() {
    const ok = await ensureMicAnalyser();
    if (!ok) {
      setJarvisState('idle', 'Нет доступа к микрофону. Разрешите микрофон в браузере.', '');
      return;
    }
    const ctx = getAudioCtx();
    J.recChunks = [];
    J.recSampleRate = ctx.sampleRate || 48000;
    J.recActive = true;
    J.recSilentFrames = 0;
    J.recHadSpeech = false;
    const src = ctx.createMediaStreamSource(J.micStream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    proc.onaudioprocess = (ev) => {
      if (!J.recActive) return;
      const ch = ev.inputBuffer.getChannelData(0);
      J.recChunks.push(new Float32Array(ch));
      let peak = 0;
      for (let i = 0; i < ch.length; i++) { const a = Math.abs(ch[i]); if (a > peak) peak = a; }
      if (peak > 0.025) { J.recHadSpeech = true; J.recSilentFrames = 0; }
      else if (J.recHadSpeech) {
        J.recSilentFrames++;
        if (J.recSilentFrames > 14 && S.voice.mode !== 'ptt') {
          stopWhisperRecordingAndSend();
        }
      }
    };
    src.connect(proc);
    proc.connect(ctx.destination);
    J.recNode = { src, proc };
    setJarvisState('listening', 'Слушаю (оффлайн whisper.cpp)...', 'Говорите — пауза отправит запрос автоматически');
  }

  async function stopWhisperRecordingAndSend() {
    if (!J.recActive) return;
    J.recActive = false;
    if (J.recNode) {
      try { J.recNode.src.disconnect(); J.recNode.proc.disconnect(); } catch {}
      J.recNode = null;
    }
    if (!J.recChunks.length) return;
    setJarvisState('thinking', 'Распознаю речь локально (whisper.cpp)...', '');
    try {
      const wavBase64 = encodePcmWav16k(J.recChunks, J.recSampleRate);
      const res = await api('/api/voice/transcribe', {
        method: 'POST',
        body: { wavBase64, lang: S.voice.lang, modelId: S.voice.whisperModel },
      });
      const txt = (res.text || '').trim();
      if (txt) {
        handleRecognizedSpeech(txt);
      } else if (J.active && S.voice.mode !== 'ptt') {
        startJarvisListening('listening');
      } else {
        setJarvisState('idle', 'Речь не распознана. Попробуйте сказать громче.', '');
      }
    } catch (err) {
      setJarvisState('idle', 'Ошибка whisper.cpp: ' + err.message, 'Переключите STT на Web Speech API или установите модель в настройках');
    }
  }

  function handleRecognizedSpeech(finalText) {
    const txt = String(finalText || '').trim();
    if (!txt) return;

    if (S.voice.mode === 'wake' && !J.wakeArmed) {
      const hit = matchClientWakeWord(txt);
      if (!hit.matched) return; // ignore background talk without wake word
      playJarvisTone('wake');
      if (!hit.command) {
        // User said only "Джарвис!" -> acknowledge and listen for command
        J.wakeArmed = true;
        setJarvisState('listening', 'Да, ' + (S.voice.addressUser || 'слушаю') + '?', 'Назовите вашу команду...');
        enqueueJarvisSpeech(S.voice.addressUser ? ('Да, ' + S.voice.addressUser + '?') : 'Слушаю вас.');
        return;
      }
      J.wakeArmed = false;
      playJarvisTone('send');
      sendMessage(hit.command, { voiceMode: true });
      return;
    }

    J.wakeArmed = false;
    // Strip optional leading wake word even in continuous mode
    const maybeWake = matchClientWakeWord(txt);
    const commandText = maybeWake.matched && maybeWake.command ? maybeWake.command : txt;
    playJarvisTone('send');
    sendMessage(commandText, { voiceMode: true });
  }

  function startJarvisListening(targetState = null) {
    stopJarvisSpeech();
    J.active = true;
    const desired = targetState || (S.voice.mode === 'wake' && !J.wakeArmed ? 'standby' : 'listening');

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (S.voice.sttEngine === 'whisper' || !SpeechRec) {
      startWhisperRecording();
      return;
    }

    if (J.recognition) {
      try { J.recognition.onend = null; J.recognition.stop(); } catch {}
      J.recognition = null;
    }

    ensureMicAnalyser();
    const rec = new SpeechRec();
    rec.lang = S.voice.lang || 'ru-RU';
    rec.interimResults = true;
    rec.continuous = S.voice.mode === 'wake';
    rec.maxAlternatives = 1;
    J.recognition = rec;

    let gotFinal = false;

    rec.onstart = () => {
      setJarvisState(
        desired,
        desired === 'standby'
          ? 'Скажите «' + (S.voice.assistantName || 'Джарвис') + '» и вашу команду...'
          : 'Слушаю вас...',
        S.voice.mode === 'wake' ? 'Режим активации по кодовому слову' : 'Говорите естественно — пауза отправит запрос'
      );
    };

    rec.onresult = (ev) => {
      let interim = '';
      let finalStr = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const piece = res[0]?.transcript || '';
        if (res.isFinal) finalStr += piece + ' ';
        else interim += piece;
      }
      if (interim.trim()) {
        document.getElementById('jarvisTranscript').textContent = interim.trim();
        if (!J.hudOpen) document.getElementById('composerStatus').textContent = '🎙 ' + interim.trim().slice(0, 50);
      }
      if (finalStr.trim()) {
        gotFinal = true;
        if (!J.hudOpen) document.getElementById('composerStatus').textContent = '';
        if (S.voice.mode === 'wake' && !J.wakeArmed) {
          const hit = matchClientWakeWord(finalStr);
          if (!hit.matched) { gotFinal = false; return; }
        }
        try { rec.onend = null; rec.stop(); } catch {}
        J.recognition = null;
        handleRecognizedSpeech(finalStr.trim());
      }
    };

    rec.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        J.active = false;
        setJarvisState('idle', 'Доступ к микрофону запрещён браузером.', 'Разрешите доступ к микрофону и повторите');
      } else if (ev.error === 'no-speech' && J.active && S.voice.mode !== 'ptt') {
        // Silently restart listening on silence
      } else if (ev.error !== 'aborted') {
        document.getElementById('jarvisSub').textContent = 'Микрофон: ' + ev.error;
      }
    };

    rec.onend = () => {
      J.recognition = null;
      if (J.active && !gotFinal && !S.isStreaming && !J.ttsBusy && S.voice.mode !== 'ptt') {
        setTimeout(() => {
          if (J.active && !S.isStreaming && !J.ttsBusy) startJarvisListening(desired);
        }, 250);
      } else if (!gotFinal && !S.isStreaming && !J.ttsBusy) {
        setJarvisState('idle', document.getElementById('jarvisTranscript').textContent, 'Нажмите на сферу, чтобы говорить');
      }
    };

    try { rec.start(); } catch {}
  }

  function stopJarvisAll() {
    J.active = false;
    J.wakeArmed = false;
    stopJarvisSpeech();
    if (J.recognition) {
      try { J.recognition.onend = null; J.recognition.stop(); } catch {}
      J.recognition = null;
    }
    if (J.recActive) {
      J.recActive = false;
      if (J.recNode) { try { J.recNode.src.disconnect(); J.recNode.proc.disconnect(); } catch {} J.recNode = null; }
    }
    releaseMicAnalyser();
    document.getElementById('composerStatus').textContent = '';
    setJarvisState('idle', 'Микрофон выключен. Нажмите на сферу, чтобы снова позвать Джарвиса.', '');
  }

  // --- 60fps Holographic Arc Reactor Canvas Animation ---
  function drawJarvisOrb() {
    if (!J.hudOpen) { J.rafId = null; return; }
    const canvas = document.getElementById('jarvisCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height, cx = W / 2, cy = H / 2;
    ctx.clearRect(0, 0, W, H);

    // Measure live microphone or synthetic speaking amplitude
    let amp = 0;
    if (J.analyser && J.freqData && (J.state === 'listening' || J.state === 'standby')) {
      J.analyser.getByteFrequencyData(J.freqData);
      let sum = 0;
      for (let i = 0; i < J.freqData.length; i++) sum += J.freqData[i];
      amp = (sum / J.freqData.length) / 255;
    } else if (J.state === 'speaking') {
      amp = 0.25 + 0.22 * Math.abs(Math.sin(J.orbPhase * 4.5) * Math.cos(J.orbPhase * 2.1));
    } else if (J.state === 'thinking') {
      amp = 0.16 + 0.08 * Math.sin(J.orbPhase * 3.0);
    } else {
      amp = 0.04 + 0.02 * Math.sin(J.orbPhase * 1.4);
    }
    J.audioLevel += (amp - J.audioLevel) * 0.22;
    J.orbPhase += J.state === 'thinking' ? 0.045 : J.state === 'speaking' ? 0.032 : 0.018;

    const palette = {
      idle: { primary: '56,189,248', glow: '14,165,233' },
      standby: { primary: '56,189,248', glow: '14,165,233' },
      listening: { primary: '34,211,238', glow: '6,182,212' },
      thinking: { primary: '251,191,36', glow: '245,158,11' },
      speaking: { primary: '52,211,153', glow: '16,185,129' },
    }[J.state] || { primary: '56,189,248', glow: '14,165,233' };

    const baseR = 112 + J.audioLevel * 44;

    // Outer holographic bloom
    const grad = ctx.createRadialGradient(cx, cy, baseR * 0.15, cx, cy, baseR * 1.85);
    grad.addColorStop(0, 'rgba(' + palette.primary + ', 0.42)');
    grad.addColorStop(0.55, 'rgba(' + palette.glow + ', 0.16)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, baseR * 1.85, 0, Math.PI * 2); ctx.fill();

    // Outer segmented telemetry ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(J.orbPhase * 0.5);
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const bar = (J.freqData && J.state === 'listening') ? (J.freqData[i % J.freqData.length] / 255) * 34 : J.audioLevel * 22 * (0.5 + 0.5 * Math.sin(i * 0.9 + J.orbPhase * 5));
      ctx.strokeStyle = 'rgba(' + palette.primary + ', ' + (0.28 + Math.min(0.65, bar / 36)) + ')';
      ctx.lineWidth = i % 3 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (baseR + 30), Math.sin(a) * (baseR + 30));
      ctx.lineTo(Math.cos(a) * (baseR + 40 + bar), Math.sin(a) * (baseR + 40 + bar));
      ctx.stroke();
    }
    ctx.restore();

    // Counter-rotating arc reactor rings
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((rIdx % 2 === 0 ? 1 : -1) * J.orbPhase * (0.9 + rIdx * 0.45));
      const rad = baseR - rIdx * 22;
      ctx.strokeStyle = 'rgba(' + palette.primary + ', ' + (0.72 - rIdx * 0.15) + ')';
      ctx.lineWidth = 3 - rIdx * 0.5;
      for (let s = 0; s < 3; s++) {
        const start = s * ((Math.PI * 2) / 3) + 0.15;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(24, rad), start, start + 1.35);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Glowing inner core
    const core = ctx.createRadialGradient(cx, cy, 4, cx, cy, 48 + J.audioLevel * 18);
    core.addColorStop(0, 'rgba(255,255,255,0.95)');
    core.addColorStop(0.45, 'rgba(' + palette.primary + ',0.78)');
    core.addColorStop(1, 'rgba(' + palette.glow + ',0)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.arc(cx, cy, 48 + J.audioLevel * 18, 0, Math.PI * 2); ctx.fill();

    J.rafId = requestAnimationFrame(drawJarvisOrb);
  }

  function syncJarvisModeButtons() {
    document.querySelectorAll('#jarvisModeBar .jarvis-mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.jmode === S.voice.mode);
    });
    document.getElementById('jarvisBrandName').textContent = (S.voice.assistantName || 'J.A.R.V.I.S.').toUpperCase();
    document.getElementById('jarvisModelLbl').textContent = S.activeModel ? S.activeModel.name : '';
  }

  function openJarvisHud(autoStart = true) {
    closeDrawers();
    J.hudOpen = true;
    document.getElementById('jarvisOverlay').classList.add('open');
    syncJarvisModeButtons();
    if (!J.rafId) drawJarvisOrb();
    if (autoStart && !J.active) {
      playJarvisTone('wake');
      if (S.voice.mode !== 'ptt') startJarvisListening();
      else setJarvisState('idle', 'Нажмите на сферу или Пробел, чтобы задать вопрос.', 'Режим Push-to-Talk');
    }
  }

  function closeJarvisHud() {
    J.hudOpen = false;
    document.getElementById('jarvisOverlay').classList.remove('open');
    if (J.rafId) { cancelAnimationFrame(J.rafId); J.rafId = null; }
  }

  function onJarvisOrbAction() {
    if (J.state === 'speaking') {
      // Barge-In: interrupt Jarvis and immediately listen!
      playJarvisTone('wake');
      startJarvisListening('listening');
    } else if (J.state === 'listening' && S.voice.sttEngine === 'whisper' && J.recActive) {
      stopWhisperRecordingAndSend();
    } else if (J.state === 'listening') {
      stopJarvisAll();
      playJarvisTone('stop');
    } else {
      playJarvisTone('wake');
      startJarvisListening('listening');
    }
  }

  document.getElementById('btnJarvisHud').addEventListener('click', () => openJarvisHud(true));
  document.getElementById('dlJarvis').addEventListener('click', () => openJarvisHud(true));
  document.getElementById('jarvisCloseBtn').addEventListener('click', closeJarvisHud);
  document.getElementById('jarvisOrbWrap').addEventListener('click', onJarvisOrbAction);
  document.getElementById('jarvisTalkBtn').addEventListener('click', onJarvisOrbAction);
  document.getElementById('jarvisStopSpeakBtn').addEventListener('click', () => {
    stopJarvisSpeech();
    if (S.isStreaming) api('/api/abort', { method: 'POST' }).catch(() => {});
    setJarvisState('idle', 'Озвучивание остановлено.', 'Нажмите на сферу, чтобы продолжить');
  });
  document.getElementById('jarvisStopAllBtn').addEventListener('click', () => {
    playJarvisTone('stop');
    stopJarvisAll();
  });
  document.querySelectorAll('#jarvisModeBar .jarvis-mode-btn').forEach((b) => {
    b.addEventListener('click', async () => {
      S.voice.mode = b.dataset.jmode;
      syncJarvisModeButtons();
      await api('/api/voice/config', { method: 'POST', body: { mode: S.voice.mode } }).catch(() => {});
      if (J.active) {
        if (S.voice.mode === 'ptt') stopJarvisAll();
        else startJarvisListening();
      }
    });
  });

  // Quick mic button inside composer box (dictate directly from chat without opening fullscreen HUD)
  document.getElementById('btnMicQuick').addEventListener('click', () => {
    if (J.active || J.state === 'listening' || J.state === 'standby') {
      playJarvisTone('stop');
      stopJarvisAll();
    } else {
      playJarvisTone('wake');
      startJarvisListening('listening');
    }
  });

  // --- Voice Settings Drawer (#drawerVoice) ---
  function vcNotify(msg, isErr = false) {
    const b = document.getElementById('vcMsgBar');
    if (!msg) { b.style.display = 'none'; return; }
    b.style.display = 'block';
    b.style.color = isErr ? 'var(--danger)' : 'var(--success)';
    b.textContent = msg;
  }

  function populateVoiceSelect() {
    const sel = document.getElementById('vcVoiceSelect');
    sel.innerHTML = '<option value="">Авто (лучший мужской голос Джарвиса)</option>';
    const engine = document.getElementById('vcTtsEngine').value;
    if (engine === 'system') {
      const sysVoices = S.voiceStatus?.systemVoices || [];
      for (const v of sysVoices) {
        const opt = document.createElement('option');
        opt.value = v.name;
        opt.textContent = v.name + (v.lang ? ' (' + v.lang + ')' : '');
        if (v.name === S.voice.voiceName) opt.selected = true;
        sel.appendChild(opt);
      }
    } else if (window.speechSynthesis) {
      const voices = window.speechSynthesis.getVoices() || [];
      for (const v of voices) {
        const opt = document.createElement('option');
        opt.value = v.name;
        opt.textContent = v.name + ' (' + v.lang + ')';
        if (v.name === S.voice.voiceName) opt.selected = true;
        sel.appendChild(opt);
      }
    }
  }
  if (window.speechSynthesis) {
    window.speechSynthesis.onvoiceschanged = populateVoiceSelect;
  }

  async function loadVoiceStatus() {
    try {
      const res = await api('/api/voice/status');
      S.voiceStatus = res.voice;
      if (res.voice?.config) S.voice = { ...S.voice, ...res.voice.config };

      document.getElementById('vcMode').value = S.voice.mode || 'jarvis';
      document.getElementById('vcName').value = S.voice.assistantName || 'Джарвис';
      document.getElementById('vcAddress').value = S.voice.addressUser || '';
      document.getElementById('vcWakeWords').value = (S.voice.wakeWords || []).join(', ');
      document.getElementById('vcLang').value = S.voice.lang || 'ru-RU';
      document.getElementById('vcTtsEngine').value = S.voice.ttsEngine || 'browser';
      document.getElementById('vcSttEngine').value = S.voice.sttEngine || 'browser';
      document.getElementById('vcRate').value = String(S.voice.rate || 1.06);
      document.getElementById('vcRateVal').textContent = String(S.voice.rate || 1.06);
      document.getElementById('vcPitch').value = String(S.voice.pitch || 0.94);
      document.getElementById('vcPitchVal').textContent = String(S.voice.pitch || 0.94);
      document.getElementById('vcPersona').checked = S.voice.jarvisPersona !== false;
      document.getElementById('vcAutoListen').checked = S.voice.autoListenAfterSpeak !== false;
      document.getElementById('vcBargeIn').checked = S.voice.bargeIn !== false;
      document.getElementById('vcSoundFx').checked = S.voice.soundFx !== false;

      populateVoiceSelect();

      const wp = res.voice?.whisper || {};
      const pill = document.getElementById('vcWhisperPill');
      pill.className = 'pill ' + (wp.installed ? 'green' : '');
      pill.textContent = wp.installed ? '✓ Установлен' : 'Не установлен';

      const mSel = document.getElementById('vcWhisperModelSel');
      mSel.innerHTML = '';
      const installedIds = new Set((wp.installedModels || []).map((m) => m.id));
      for (const m of (wp.catalog || [])) {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = (installedIds.has(m.id) ? '✓ ' : '') + m.name + ' (' + m.sizeLabel + ')';
        if (m.id === S.voice.whisperModel) opt.selected = true;
        mSel.appendChild(opt);
      }
    } catch (err) {
      vcNotify('Ошибка загрузки настроек голоса: ' + err.message, true);
    }
  }

  function openVoiceSettingsDrawer() {
    closeJarvisHud();
    closeDrawers();
    document.getElementById('drawerVoice').classList.add('open');
    document.getElementById('drawerBackdrop').classList.add('show');
    loadVoiceStatus();
  }
  document.getElementById('jarvisOpenSettings').addEventListener('click', openVoiceSettingsDrawer);
  document.getElementById('vcTtsEngine').addEventListener('change', populateVoiceSelect);
  document.getElementById('vcRate').addEventListener('input', (e) => { document.getElementById('vcRateVal').textContent = e.target.value; });
  document.getElementById('vcPitch').addEventListener('input', (e) => { document.getElementById('vcPitchVal').textContent = e.target.value; });

  document.getElementById('vcTestBtn').addEventListener('click', () => {
    S.voice.ttsEngine = document.getElementById('vcTtsEngine').value;
    S.voice.voiceName = document.getElementById('vcVoiceSelect').value;
    S.voice.rate = Number(document.getElementById('vcRate').value) || 1.06;
    S.voice.pitch = Number(document.getElementById('vcPitch').value) || 0.94;
    S.voice.lang = document.getElementById('vcLang').value;
    const addr = document.getElementById('vcAddress').value.trim();
    const nm = document.getElementById('vcName').value.trim() || 'Джарвис';
    window.__jarvisSpeakText('Здравствуйте' + (addr ? ', ' + addr : '') + '. Все системы ' + nm + ' в норме и готовы к работе.');
  });

  document.getElementById('vcSaveBtn').addEventListener('click', async () => {
    const patch = {
      mode: document.getElementById('vcMode').value,
      assistantName: document.getElementById('vcName').value.trim() || 'Джарвис',
      addressUser: document.getElementById('vcAddress').value.trim(),
      wakeWords: document.getElementById('vcWakeWords').value.split(',').map((s) => s.trim()).filter(Boolean),
      lang: document.getElementById('vcLang').value,
      ttsEngine: document.getElementById('vcTtsEngine').value,
      sttEngine: document.getElementById('vcSttEngine').value,
      voiceName: document.getElementById('vcVoiceSelect').value,
      rate: Number(document.getElementById('vcRate').value) || 1.06,
      pitch: Number(document.getElementById('vcPitch').value) || 0.94,
      jarvisPersona: document.getElementById('vcPersona').checked,
      autoListenAfterSpeak: document.getElementById('vcAutoListen').checked,
      bargeIn: document.getElementById('vcBargeIn').checked,
      soundFx: document.getElementById('vcSoundFx').checked,
      whisperModel: document.getElementById('vcWhisperModelSel').value || 'ggml-tiny.bin',
    };
    try {
      const res = await api('/api/voice/config', { method: 'POST', body: patch });
      S.voice = { ...S.voice, ...res.config };
      syncJarvisModeButtons();
      vcNotify('✓ Настройки голоса Джарвиса сохранены!');
    } catch (err) {
      vcNotify('✗ ' + err.message, true);
    }
  });

  async function runWhisperSse(endpoint, body) {
    const wrap = document.getElementById('vcWhisperProgWrap');
    const txt = document.getElementById('vcWhisperProgTxt');
    const bar = document.getElementById('vcWhisperProgBar');
    wrap.style.display = 'flex';
    bar.style.width = '5%';
    txt.textContent = 'Подготовка...';
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-OllamaCode-Token': TOKEN },
        body: JSON.stringify(body || {}),
      });
      const reader = resp.body.getReader();
      const dec = new TextDecoder('utf-8');
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let sep;
        while ((sep = buf.indexOf('\\n\\n')) !== -1) {
          const raw = buf.slice(0, sep);
          buf = buf.slice(sep + 2);
          let ev = 'message', ds = '';
          for (const l of raw.split('\\n')) {
            if (l.startsWith('event:')) ev = l.slice(6).trim();
            else if (l.startsWith('data:')) ds += l.slice(5).trim();
          }
          if (!ds) continue;
          const d = JSON.parse(ds);
          if (ev === 'progress') {
            bar.style.width = (d.pct || 0) + '%';
            txt.textContent = d.message || '';
          } else if (ev === 'done') {
            bar.style.width = '100%';
            vcNotify('✓ Готово!');
            loadVoiceStatus();
          } else if (ev === 'error') {
            vcNotify('✗ ' + (d.message || 'Ошибка'), true);
          }
        }
      }
    } catch (err) {
      vcNotify('✗ ' + err.message, true);
    }
  }
  document.getElementById('vcInstallWhisperBtn').addEventListener('click', () => runWhisperSse('/api/voice/whisper/install', {}));
  document.getElementById('vcDlWhisperModelBtn').addEventListener('click', () => runWhisperSse('/api/voice/whisper/download', { modelId: document.getElementById('vcWhisperModelSel').value }));

  // =====================================================================
  // ULTIMATE FEATURES: Artifacts Sandbox, AI Studio, Model Arena, HW Monitor
  // =====================================================================

  // --- Session Search, Export, Context Compact, Generation Sliders & Done Sound ---
  document.getElementById('sessionSearchInp').addEventListener('input', (e) => {
    S.sessionSearch = e.target.value;
    renderTabs();
  });

  function exportActiveSession(format = 'md') {
    if (!S.activeSessionId) return;
    const url = '/api/sessions/export?sessionId=' + encodeURIComponent(S.activeSessionId) + '&format=' + encodeURIComponent(format) + '&token=' + encodeURIComponent(TOKEN);
    window.open(url, '_blank');
  }
  document.getElementById('dlExportMd').addEventListener('click', () => exportActiveSession('md'));
  document.getElementById('dlExportHtml').addEventListener('click', () => exportActiveSession('html'));

  async function compactContextNow() {
    try {
      const r = await api('/api/compact', { method: 'POST', body: { keepRecent: 6 } });
      if (r.contextUsage) S.contextUsage = r.contextUsage;
      renderChrome();
      document.getElementById('composerStatus').textContent = r.compacted
        ? '🗜 Контекст сжат: ~' + r.before + ' → ~' + r.after + ' ток.'
        : '🗜 Контекст уже компактный (~' + r.after + ' ток.)';
      setTimeout(() => { document.getElementById('composerStatus').textContent = ''; }, 3000);
    } catch (err) { alert(err.message); }
  }
  document.getElementById('btnCompactCtx').addEventListener('click', compactContextNow);

  document.getElementById('setDoneSound').addEventListener('change', (e) => {
    S.doneSound = Boolean(e.target.checked);
    localStorage.setItem('oc_done_sound', S.doneSound ? '1' : '0');
  });

  async function pushGenOptions(patch) {
    try {
      const r = await api('/api/model', { method: 'POST', body: patch });
      if (r.generationOptions) S.generationOptions = r.generationOptions;
      renderChrome();
    } catch {}
  }
  document.getElementById('setTempRange').addEventListener('input', (e) => {
    document.getElementById('lblTempVal').textContent = Number(e.target.value).toFixed(2);
  });
  document.getElementById('setTempRange').addEventListener('change', (e) => pushGenOptions({ temperature: Number(e.target.value) }));
  document.getElementById('setTopPRange').addEventListener('input', (e) => {
    document.getElementById('lblTopPVal').textContent = Number(e.target.value).toFixed(2);
  });
  document.getElementById('setTopPRange').addEventListener('change', (e) => pushGenOptions({ topP: Number(e.target.value) }));
  document.getElementById('setRepPenRange').addEventListener('input', (e) => {
    document.getElementById('lblRepPenVal').textContent = Number(e.target.value).toFixed(2);
  });
  document.getElementById('setRepPenRange').addEventListener('change', (e) => pushGenOptions({ repeatPenalty: Number(e.target.value) }));
  document.getElementById('btnResetGenOpts').addEventListener('click', () => {
    pushGenOptions({ temperature: null, topP: null, repeatPenalty: null, seed: null });
  });

  // --- Floating Scroll-to-Bottom Button ---
  const chatScrollEl = document.getElementById('chatScroll');
  const scrollBtn = document.getElementById('btnScrollBottom');
  chatScrollEl.addEventListener('scroll', () => {
    const dist = chatScrollEl.scrollHeight - chatScrollEl.scrollTop - chatScrollEl.clientHeight;
    scrollBtn.classList.toggle('show', dist > 220);
  });
  scrollBtn.addEventListener('click', () => {
    chatScrollEl.scrollTo({ top: chatScrollEl.scrollHeight, behavior: 'smooth' });
  });

  // --- Hero Quick-Action Pills ---
  document.querySelectorAll('#heroCards .hero-card').forEach((card) => {
    card.addEventListener('click', () => {
      if (card.dataset.heroPrompt) {
        sendMessage(card.dataset.heroPrompt);
        return;
      }
      const act = card.dataset.heroAction;
      if (act === 'mcp-pc-quick') togglePcFullMcp();
      else if (act === 'mcp') openMcpDrawer('presets');
      else if (act === 'arena') openArenaModal();
      else if (act === 'studio-memory') openStudioDrawer('personas');
      else if (act === 'monitor') openMonitorDrawer();
      else if (act === 'imagine') openImagineDrawer();
      else if (act === 'jarvis') openJarvisHud(true);
    });
  });

  // --- AI STUDIO DRAWER (Personas, Long-Term Memory, Quick Prompts) ---
  let activeStudioTab = 'personas';
  function setStudioTab(tab) {
    activeStudioTab = tab;
    document.querySelectorAll('.studio-tab[data-studio-tab]').forEach((b) => b.classList.toggle('active', b.dataset.studioTab === tab));
    document.getElementById('studioPanePersonas').classList.toggle('active', tab === 'personas');
    document.getElementById('studioPaneMemory').classList.toggle('active', tab === 'memory');
    document.getElementById('studioPanePrompts').classList.toggle('active', tab === 'prompts');
    if (tab === 'memory') loadMemories();
    else if (tab === 'personas') renderPersonasList();
    else if (tab === 'prompts') renderPromptsList();
  }
  document.querySelectorAll('.studio-tab[data-studio-tab]').forEach((b) => {
    b.addEventListener('click', () => setStudioTab(b.dataset.studioTab));
  });

  function openStudioDrawer(tab = 'personas') {
    const isOpen = document.getElementById('drawerStudio').classList.contains('open');
    closeDrawers();
    if (!isOpen || tab !== activeStudioTab) {
      document.getElementById('drawerStudio').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('show');
      document.getElementById('btnDrawerStudio').classList.add('active');
      setStudioTab(tab);
    }
  }
  document.getElementById('btnDrawerStudio').addEventListener('click', () => openStudioDrawer(activeStudioTab));
  document.getElementById('btnPersonaChip').addEventListener('click', () => openStudioDrawer('personas'));
  document.getElementById('dlStudio').addEventListener('click', () => { closeDrawers(); openStudioDrawer('personas'); });

  function renderPersonasList() {
    const list = document.getElementById('personasList');
    list.innerHTML = '';
    for (const p of (S.personas || [])) {
      const sel = p.id === S.activePersonaId;
      const card = document.createElement('div');
      card.className = 'persona-card' + (sel ? ' sel' : '');
      card.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px">' +
          '<strong style="font-size:13px">' + esc(p.emoji || '✨') + ' ' + esc(p.name) + '</strong>' +
          '<span style="display:inline-flex;align-items:center;gap:5px">' +
            '<span class="pill">' + (sel ? '✓ Активна' : ('T ' + (p.temperature ?? 0.2))) + '</span>' +
            (!p.builtin ? '<button class="sess-act del" data-del-per="' + esc(p.id) + '" title="Удалить персону">🗑</button>' : '') +
          '</span>' +
        '</div>' +
        (p.description ? '<div style="font-size:11.5px;color:var(--text-muted)">' + esc(p.description) + '</div>' : '');
      card.addEventListener('click', async (e) => {
        if (e.target.closest('[data-del-per]')) return;
        const r = await api('/api/personas/select', { method: 'POST', body: { id: p.id } });
        S.activePersonaId = r.activePersonaId;
        S.personas = r.personas;
        renderPersonasList();
        renderChrome();
      });
      const delBtn = card.querySelector('[data-del-per]');
      if (delBtn) {
        delBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const r = await api('/api/personas/' + encodeURIComponent(p.id), { method: 'DELETE' });
          S.activePersonaId = r.activePersonaId;
          S.personas = r.personas;
          renderPersonasList();
          renderChrome();
        });
      }
      list.appendChild(card);
    }
  }

  document.getElementById('perNewTemp').addEventListener('input', (e) => {
    document.getElementById('perNewTempVal').textContent = Number(e.target.value).toFixed(2);
  });
  document.getElementById('perSaveBtn').addEventListener('click', async () => {
    const name = document.getElementById('perNewName').value.trim();
    const emoji = document.getElementById('perNewEmoji').value.trim() || '✨';
    const promptTxt = document.getElementById('perNewPrompt').value.trim();
    const temperature = Number(document.getElementById('perNewTemp').value) || 0.35;
    if (!name) return alert('Укажите название персоны.');
    try {
      const r = await api('/api/personas', {
        method: 'POST',
        body: { name, emoji, prompt: promptTxt, description: promptTxt.slice(0, 90), temperature, activate: true },
      });
      S.personas = r.personas;
      S.activePersonaId = r.activePersonaId;
      document.getElementById('perNewName').value = '';
      document.getElementById('perNewPrompt').value = '';
      renderPersonasList();
      renderChrome();
    } catch (err) { alert(err.message); }
  });

  async function loadMemories(q = '') {
    try {
      const r = await api('/api/memory' + (q ? '?q=' + encodeURIComponent(q) : ''));
      S.memoryEnabled = r.enabled !== false;
      S.memories = r.items || [];
      if (!q) S.memoryCount = S.memories.length;
      document.getElementById('memEnabledChk').checked = S.memoryEnabled;
      renderMemoriesList();
      renderChrome();
    } catch {}
  }

  function renderMemoriesList() {
    const box = document.getElementById('memoryList');
    box.innerHTML = '';
    if (!S.memories.length) {
      box.innerHTML = '<div style="font-size:12px;color:var(--text-soft);padding:8px 2px">Память пока пуста. Добавьте факт выше или скажите ИИ в чате: «Запомни, что...».</div>';
      return;
    }
    for (const m of S.memories) {
      const row = document.createElement('div');
      row.className = 'mem-item';
      row.innerHTML =
        '<div style="flex:1;min-width:0">' +
          '<div>' + esc(m.text) + '</div>' +
          '<div style="font-size:10.5px;color:var(--text-soft);margin-top:2px">' + esc(m.category || 'general') + (m.source === 'ai' ? ' · запомнил ИИ' : '') + '</div>' +
        '</div>' +
        '<button class="sess-act del" title="Удалить из памяти">🗑</button>';
      row.querySelector('button').addEventListener('click', async () => {
        const r = await api('/api/memory/' + encodeURIComponent(m.id), { method: 'DELETE' });
        S.memories = r.items || [];
        S.memoryCount = r.memoryCount || 0;
        renderMemoriesList();
        renderChrome();
      });
      box.appendChild(row);
    }
  }

  document.getElementById('memEnabledChk').addEventListener('change', async (e) => {
    const r = await api('/api/memory/toggle', { method: 'POST', body: { enabled: e.target.checked } });
    S.memoryEnabled = r.enabled;
    renderChrome();
  });
  document.getElementById('memAddBtn').addEventListener('click', async () => {
    const inp = document.getElementById('memAddInput');
    const txt = inp.value.trim();
    if (!txt) return;
    try {
      const r = await api('/api/memory', { method: 'POST', body: { text: txt, category: 'profile' } });
      inp.value = '';
      S.memories = r.items || [];
      S.memoryCount = r.memoryCount || 0;
      renderMemoriesList();
      renderChrome();
    } catch (err) { alert(err.message); }
  });
  document.getElementById('memAddInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); document.getElementById('memAddBtn').click(); }
  });
  document.getElementById('memSearchInput').addEventListener('input', (e) => loadMemories(e.target.value));
  document.getElementById('memClearBtn').addEventListener('click', async () => {
    if (!confirm('Очистить всю долговременную память ИИ?')) return;
    await api('/api/memory/clear', { method: 'POST', body: {} });
    S.memories = [];
    S.memoryCount = 0;
    renderMemoriesList();
    renderChrome();
  });

  function renderPromptsList() {
    const box = document.getElementById('promptsList');
    box.innerHTML = '';
    for (const p of (S.prompts || [])) {
      const card = document.createElement('div');
      card.className = 'prompt-card';
      card.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px">' +
          '<strong style="font-size:12.5px">' + esc(p.title) + '</strong>' +
          '<span style="display:inline-flex;align-items:center;gap:4px">' +
            '<span class="pill">' + esc(p.category || 'Общее') + '</span>' +
            (!p.builtin ? '<button class="sess-act del" data-del-prm="' + esc(p.id) + '" title="Удалить">🗑</button>' : '') +
          '</span>' +
        '</div>' +
        '<div style="font-size:11.5px;color:var(--text-muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + esc(p.text) + '</div>';
      card.addEventListener('click', (e) => {
        if (e.target.closest('[data-del-prm]')) return;
        msgInput.value = p.text;
        msgInput.style.height = 'auto';
        msgInput.style.height = Math.min(180, msgInput.scrollHeight) + 'px';
        updateSendReady();
        closeDrawers();
        msgInput.focus();
      });
      const del = card.querySelector('[data-del-prm]');
      if (del) {
        del.addEventListener('click', async (e) => {
          e.stopPropagation();
          const r = await api('/api/prompts/' + encodeURIComponent(p.id), { method: 'DELETE' });
          S.prompts = r.prompts || [];
          renderPromptsList();
        });
      }
      box.appendChild(card);
    }
  }
  document.getElementById('prmSaveBtn').addEventListener('click', async () => {
    const title = document.getElementById('prmNewTitle').value.trim();
    const text = document.getElementById('prmNewText').value.trim();
    if (!title || !text) return alert('Укажите название и текст шаблона.');
    try {
      const r = await api('/api/prompts', { method: 'POST', body: { title, text, category: 'Мои' } });
      S.prompts = r.prompts || [];
      document.getElementById('prmNewTitle').value = '';
      document.getElementById('prmNewText').value = '';
      renderPromptsList();
    } catch (err) { alert(err.message); }
  });

  // --- HARDWARE MONITOR & VRAM MANAGER DRAWER ---
  let monitorTimer = null;
  window.__stopMonitorPoll = () => {
    if (monitorTimer) { clearInterval(monitorTimer); monitorTimer = null; }
  };

  function barLevelCls(pct) {
    return pct >= 85 ? 'hot' : pct >= 60 ? 'warn' : 'ok';
  }

  async function refreshMonitor() {
    try {
      const r = await api('/api/system/telemetry');
      const t = r.telemetry;
      if (!t) return;

      const cpuPct = t.cpu?.usagePct || 0;
      document.getElementById('monCpuPct').textContent = cpuPct + '%';
      const cb = document.getElementById('monCpuBar');
      cb.style.width = cpuPct + '%';
      cb.className = 'hw-fill ' + barLevelCls(cpuPct);
      document.getElementById('monCpuInfo').textContent = (t.cpu?.model || 'CPU') + ' · ' + (t.cpu?.cores || 0) + ' потоков · ' + (t.platform || '');

      const ramPct = t.ram?.pct || 0;
      document.getElementById('monRamPct').textContent = ramPct + '%';
      const rb = document.getElementById('monRamBar');
      rb.style.width = ramPct + '%';
      rb.className = 'hw-fill ' + barLevelCls(ramPct);
      document.getElementById('monRamInfo').textContent = (t.ram?.usedHuman || '') + ' / ' + (t.ram?.totalHuman || '');

      const gpuWrap = document.getElementById('monGpuWrap');
      gpuWrap.innerHTML = '';
      if (Array.isArray(t.gpus) && t.gpus.length > 0) {
        for (const g of t.gpus) {
          const card = document.createElement('div');
          card.className = 'hw-card';
          card.innerHTML =
            '<div class="hw-head"><span>🎮 ' + esc(g.name) + '</span><span>' + (g.tempC !== null ? g.tempC + '°C · ' : '') + g.utilPct + '%</span></div>' +
            '<div class="hw-bar"><div class="hw-fill ' + barLevelCls(g.vramPct) + '" style="width:' + g.vramPct + '%"></div></div>' +
            '<div class="hw-sub">VRAM: ' + g.vramUsedMb + ' / ' + g.vramTotalMb + ' МБ (' + g.vramPct + '%)' + (g.powerW !== null ? ' · ' + g.powerW + ' Вт' : '') + '</div>';
          gpuWrap.appendChild(card);
        }
      } else {
        gpuWrap.innerHTML =
          '<div class="hw-card"><div class="hw-head"><span>🎮 Видеокарта (GPU)</span><span class="pill">CPU / авто</span></div>' +
          '<div class="hw-sub">NVIDIA nvidia-smi не обнаружена — модели работают на встроенной GPU / CPU.</div></div>';
      }

      const runList = document.getElementById('monRunningList');
      const models = t.runningModels || [];
      document.getElementById('monRunningCnt').textContent = String(models.length);
      runList.innerHTML = '';
      if (models.length === 0) {
        runList.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Сейчас ни одна модель не держит память VRAM/RAM.</div>';
      } else {
        for (const m of models) {
          const row = document.createElement('div');
          row.className = 'hw-card';
          row.innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
              '<div style="min-width:0">' +
                '<div style="font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(m.name) + '</div>' +
                '<div class="hw-sub">Размер: ' + esc(m.sizeHuman) + ' · VRAM: ' + esc(m.sizeVramHuman) + ' (' + m.vramRatioPct + '% GPU)</div>' +
              '</div>' +
              '<button class="btn btn-sm btn-danger" data-unload="' + esc(m.name) + '">⏏ Выгрузить</button>' +
            '</div>';
          row.querySelector('[data-unload]').addEventListener('click', async (e) => {
            const btn = e.currentTarget;
            btn.disabled = true;
            btn.textContent = '...';
            await api('/api/ollama/unload', { method: 'POST', body: { model: m.name } }).catch(() => {});
            await refreshMonitor();
            await loadState(false);
          });
          runList.appendChild(row);
        }
      }
    } catch {}
  }

  function openMonitorDrawer() {
    const isOpen = document.getElementById('drawerMonitor').classList.contains('open');
    closeDrawers();
    if (!isOpen) {
      document.getElementById('drawerMonitor').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('show');
      document.getElementById('btnDrawerMonitor').classList.add('active');
      refreshMonitor();
      monitorTimer = setInterval(refreshMonitor, 2500);
    }
  }
  document.getElementById('btnDrawerMonitor').addEventListener('click', openMonitorDrawer);
  document.getElementById('dlMonitor').addEventListener('click', () => { closeDrawers(); openMonitorDrawer(); });
  document.getElementById('monRefreshBtn').addEventListener('click', refreshMonitor);

  // --- MODEL ARENA (Side-by-Side 2-Model Battle + Leaderboard) ---
  let arenaState = { running: false, modelA: '', modelB: '', prompt: '', textA: '', textB: '', speedA: 0, speedB: 0, winnerModel: '' };

  function renderArenaLeaderboard(stats) {
    const st = stats || S.arenaStats || { totalBattles: 0, leaderboard: [] };
    S.arenaStats = st;
    document.getElementById('arenaTotalBattles').textContent = String(st.totalBattles || 0);
    const box = document.getElementById('arenaLeaderboardBox');
    if (!st.leaderboard || st.leaderboard.length === 0) {
      box.innerHTML = '<div style="font-size:12px;color:var(--text-soft)">Пока нет завершённых битв. Запустите первую битву и выберите победителя!</div>';
      return;
    }
    let html = '<table class="arena-lb-table"><thead><tr><th>#</th><th>Модель</th><th>Побед</th><th>Винрейт</th><th>Скорость</th></tr></thead><tbody>';
    st.leaderboard.forEach((row, i) => {
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1);
      html += '<tr><td>' + medal + '</td><td><b>' + esc(row.model) + '</b></td><td>' + row.wins + ' / ' + row.battles + '</td><td>' + row.winRate + '%</td><td>' + (row.avgTokPerSec || 0) + ' ток/с</td></tr>';
    });
    html += '</tbody></table>';
    box.innerHTML = html;
  }

  function openArenaModal() {
    closeDrawers();
    const selA = document.getElementById('arenaModelA');
    const selB = document.getElementById('arenaModelB');
    const chatModels = (S.models || []).filter((m) => !m.isEmbedding);
    selA.innerHTML = '';
    selB.innerHTML = '';
    for (const m of chatModels) {
      const o1 = document.createElement('option'); o1.value = m.name; o1.textContent = m.name + (m.parameterSize ? ' (' + m.parameterSize + ')' : '');
      const o2 = o1.cloneNode(true);
      selA.appendChild(o1);
      selB.appendChild(o2);
    }
    if (chatModels.length >= 2) {
      selA.value = S.activeModel?.name || chatModels[0].name;
      const other = chatModels.find((m) => m.name !== selA.value) || chatModels[1];
      selB.value = other.name;
    } else if (chatModels.length === 1) {
      selA.value = chatModels[0].name;
      selB.value = chatModels[0].name;
    }
    document.getElementById('arenaHeadA').textContent = selA.value || 'Модель A';
    document.getElementById('arenaHeadB').textContent = selB.value || 'Модель B';
    renderArenaLeaderboard(S.arenaStats);
    document.getElementById('arenaModal').classList.add('show');
    setTimeout(() => document.getElementById('arenaPromptInp').focus(), 30);
  }
  document.getElementById('btnArenaTop').addEventListener('click', openArenaModal);
  document.getElementById('dlArena').addEventListener('click', openArenaModal);
  document.getElementById('closeArena').addEventListener('click', () => document.getElementById('arenaModal').classList.remove('show'));
  document.getElementById('arenaModal').addEventListener('click', (e) => {
    if (e.target === document.getElementById('arenaModal')) document.getElementById('arenaModal').classList.remove('show');
  });

  async function startArenaBattle() {
    if (arenaState.running) return;
    const modelA = document.getElementById('arenaModelA').value;
    const modelB = document.getElementById('arenaModelB').value;
    const promptTxt = document.getElementById('arenaPromptInp').value.trim();
    if (!modelA || !modelB) return alert('Установите хотя бы одну модель Ollama.');
    if (!promptTxt) return alert('Введите промпт для сравнения моделей.');

    arenaState = { running: true, modelA, modelB, prompt: promptTxt, textA: '', textB: '', speedA: 0, speedB: 0, winnerModel: '' };
    document.getElementById('arenaHeadA').textContent = modelA;
    document.getElementById('arenaHeadB').textContent = modelB;
    document.getElementById('arenaMetaA').textContent = 'Генерация...';
    document.getElementById('arenaMetaB').textContent = 'Генерация...';
    document.getElementById('arenaOutA').innerHTML = '<span style="color:var(--text-soft)">⚡ Думает...</span>';
    document.getElementById('arenaOutB').innerHTML = '<span style="color:var(--text-soft)">⚡ Думает...</span>';
    document.getElementById('arenaColA').classList.remove('winner');
    document.getElementById('arenaColB').classList.remove('winner');
    document.getElementById('arenaVoteBar').style.display = 'none';
    document.getElementById('arenaUseWinner').style.display = 'none';
    const runBtn = document.getElementById('arenaRunBtn');
    runBtn.disabled = true;
    runBtn.textContent = '⏳ Идёт битва...';

    try {
      await readSseStream('/api/arena/stream', { modelA, modelB, prompt: promptTxt }, (ev, d) => {
        if (ev === 'token_a') {
          arenaState.textA += d.chunk || '';
          document.getElementById('arenaOutA').innerHTML = renderMd(arenaState.textA);
        } else if (ev === 'token_b') {
          arenaState.textB += d.chunk || '';
          document.getElementById('arenaOutB').innerHTML = renderMd(arenaState.textB);
        } else if (ev === 'progress_a') {
          document.getElementById('arenaMetaA').textContent = (Number(d.tokPerSec) || 0).toFixed(1) + ' ток/с · ' + (d.tokens || 0) + ' ток.';
        } else if (ev === 'progress_b') {
          document.getElementById('arenaMetaB').textContent = (Number(d.tokPerSec) || 0).toFixed(1) + ' ток/с · ' + (d.tokens || 0) + ' ток.';
        } else if (ev === 'done_a') {
          arenaState.speedA = d.tokPerSec || 0;
          document.getElementById('arenaMetaA').textContent = '⚡ ' + (d.tokPerSec || 0).toFixed(1) + ' ток/с · TTFT ' + (d.ttftMs || 0) + 'мс';
        } else if (ev === 'done_b') {
          arenaState.speedB = d.tokPerSec || 0;
          document.getElementById('arenaMetaB').textContent = '⚡ ' + (d.tokPerSec || 0).toFixed(1) + ' ток/с · TTFT ' + (d.ttftMs || 0) + 'мс';
        } else if (ev === 'error_a') {
          document.getElementById('arenaOutA').innerHTML = '<div class="notice-row error">✗ ' + esc(d.message) + '</div>';
        } else if (ev === 'error_b') {
          document.getElementById('arenaOutB').innerHTML = '<div class="notice-row error">✗ ' + esc(d.message) + '</div>';
        } else if (ev === 'all_done') {
          document.getElementById('arenaVoteBar').style.display = 'flex';
        }
      });
    } catch (err) {
      alert('Ошибка Арены: ' + err.message);
    } finally {
      arenaState.running = false;
      runBtn.disabled = false;
      runBtn.textContent = '⚔️ Запустить битву';
    }
  }
  document.getElementById('arenaRunBtn').addEventListener('click', startArenaBattle);
  document.getElementById('arenaPromptInp').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); startArenaBattle(); }
  });

  async function voteArena(winner) {
    try {
      const r = await api('/api/arena/vote', {
        method: 'POST',
        body: {
          modelA: arenaState.modelA,
          modelB: arenaState.modelB,
          winner,
          prompt: arenaState.prompt,
          speedA: arenaState.speedA,
          speedB: arenaState.speedB,
        },
      });
      document.getElementById('arenaColA').classList.toggle('winner', winner === 'a');
      document.getElementById('arenaColB').classList.toggle('winner', winner === 'b');
      arenaState.winnerModel = winner === 'a' ? arenaState.modelA : winner === 'b' ? arenaState.modelB : '';
      const useBtn = document.getElementById('arenaUseWinner');
      useBtn.style.display = arenaState.winnerModel ? 'inline-flex' : 'none';
      if (arenaState.winnerModel) useBtn.textContent = '💬 Выбрать ' + arenaState.winnerModel;
      renderArenaLeaderboard(r.stats);
      document.getElementById('arenaLbDetails').open = true;
    } catch (err) { alert(err.message); }
  }
  document.getElementById('arenaVoteA').addEventListener('click', () => voteArena('a'));
  document.getElementById('arenaVoteB').addEventListener('click', () => voteArena('b'));
  document.getElementById('arenaVoteTie').addEventListener('click', () => voteArena('tie'));
  document.getElementById('arenaUseWinner').addEventListener('click', async () => {
    if (!arenaState.winnerModel) return;
    await switchModel({ model: arenaState.winnerModel });
    document.getElementById('arenaModal').classList.remove('show');
  });

  // --- LIVE ARTIFACT SANDBOX (HTML / SVG / Zero-Dependency Mermaid SVG Renderer) ---
  let activeArtifact = { code: '', lang: 'html', mobile: false };

  function renderMermaidToSvg(src) {
    const lines = String(src || '').split('\\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('%%'));
    if (lines.length === 0) return '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="120"><text x="20" y="60" fill="#e6edf3">Пустая диаграмма</text></svg>';

    // Sequence diagram support
    if (/^sequenceDiagram/i.test(lines[0])) {
      const actors = [];
      const addActor = (a) => { if (a && !actors.includes(a)) actors.push(a); };
      const msgs = [];
      for (let i = 1; i < lines.length; i++) {
        const pm = lines[i].match(/^participant\\s+(\\S+)(?:\\s+as\\s+(.+))?$/i);
        if (pm) { addActor(pm[1]); continue; }
        const mm = lines[i].match(/^(\\S+)\\s*-+>+\\s*(\\S+)\\s*:\\s*(.+)$/);
        if (mm) { addActor(mm[1]); addActor(mm[2]); msgs.push({ from: mm[1], to: mm[2], label: mm[3] }); }
      }
      const colW = 190, padX = 50, topY = 40, rowH = 48;
      const w = Math.max(420, actors.length * colW + padX * 2);
      const h = Math.max(200, topY + 60 + msgs.length * rowH + 40);
      let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="100%" style="background:#0f1117;font-family:Segoe UI,Inter,sans-serif">';
      svg += '<defs><marker id="arr" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto"><polygon points="0 0,10 3.5,0 7" fill="#7aa2f7"/></marker></defs>';
      const ax = {};
      actors.forEach((a, idx) => {
        const cx = padX + idx * colW + 70;
        ax[a] = cx;
        svg += '<line x1="' + cx + '" y1="' + (topY + 34) + '" x2="' + cx + '" y2="' + (h - 24) + '" stroke="#30363d" stroke-dasharray="5,5" stroke-width="1.5"/>';
        svg += '<rect x="' + (cx - 64) + '" y="' + topY + '" width="128" height="34" rx="8" fill="#1c2433" stroke="#7aa2f7" stroke-width="1.5"/>';
        svg += '<text x="' + cx + '" y="' + (topY + 21) + '" text-anchor="middle" fill="#eef4ff" font-size="13" font-weight="600">' + esc(a) + '</text>';
      });
      msgs.forEach((m, i) => {
        const y = topY + 72 + i * rowH;
        const x1 = ax[m.from], x2 = ax[m.to];
        svg += '<line x1="' + x1 + '" y1="' + y + '" x2="' + x2 + '" y2="' + y + '" stroke="#7aa2f7" stroke-width="2" marker-end="url(#arr)"/>';
        svg += '<text x="' + ((x1 + x2) / 2) + '" y="' + (y - 7) + '" text-anchor="middle" fill="#c9d1d9" font-size="12">' + esc(m.label) + '</text>';
      });
      svg += '</svg>';
      return svg;
    }

    // Flowchart / Graph TD / LR
    const isLR = /\\b(?:LR|RL)\\b/i.test(lines[0]);
    const nodes = new Map();
    const edges = [];
    const parseNode = (rawToken) => {
      const m = rawToken.trim().match(/^([A-Za-z0-9_-]+)(?:\\(\\((.+?)\\)\\)|\\[\\[(.+?)\\]\\]|\\[(.+?)\\]|\\((.+?)\\)|\\{(.+?)\\})?$/);
      if (!m) return null;
      const id = m[1];
      const label = m[2] || m[3] || m[4] || m[5] || m[6] || id;
      const shape = m[6] ? 'diamond' : (m[2] || m[5]) ? 'round' : 'rect';
      if (!nodes.has(id) || (label !== id && nodes.get(id).label === id)) {
        nodes.set(id, { id, label, shape, level: 0 });
      }
      return id;
    };
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i].replace(/;$/, '');
      if (/^(subgraph|end|style|classDef|class)\\b/i.test(l)) continue;
      const em = l.match(/^(.+?)\\s*(?:--+[>x]?|==+>?)\\s*(?:\\|([^|]+)\\|\\s*)?(.+)$/);
      if (em) {
        const a = parseNode(em[1]);
        const b = parseNode(em[3]);
        if (a && b) edges.push({ from: a, to: b, label: (em[2] || '').trim() });
      } else {
        parseNode(l);
      }
    }
    const ids = Array.from(nodes.keys());
    // Compute topological levels
    for (let pass = 0; pass < ids.length; pass++) {
      for (const e of edges) {
        const na = nodes.get(e.from), nb = nodes.get(e.to);
        if (na && nb && nb.level <= na.level && na.level < 12) nb.level = na.level + 1;
      }
    }
    const levels = new Map();
    for (const n of nodes.values()) {
      if (!levels.has(n.level)) levels.set(n.level, []);
      levels.get(n.level).push(n);
    }
    const boxW = 164, boxH = 44, gapX = 56, gapY = 64, pad = 44;
    let maxPerLevel = 1;
    for (const arr of levels.values()) maxPerLevel = Math.max(maxPerLevel, arr.length);
    const numLevels = Math.max(1, levels.size);
    const w = isLR ? (pad * 2 + numLevels * (boxW + gapX)) : Math.max(460, pad * 2 + maxPerLevel * (boxW + gapX));
    const h = isLR ? Math.max(300, pad * 2 + maxPerLevel * (boxH + gapY)) : (pad * 2 + numLevels * (boxH + gapY));

    const pos = new Map();
    const sortedLvls = Array.from(levels.keys()).sort((a, b) => a - b);
    sortedLvls.forEach((lvl, li) => {
      const arr = levels.get(lvl);
      arr.forEach((n, ni) => {
        if (isLR) {
          const x = pad + li * (boxW + gapX) + boxW / 2;
          const totalH = arr.length * boxH + (arr.length - 1) * gapY;
          const y = (h - totalH) / 2 + ni * (boxH + gapY) + boxH / 2;
          pos.set(n.id, { x, y });
        } else {
          const totalW = arr.length * boxW + (arr.length - 1) * gapX;
          const x = (w - totalW) / 2 + ni * (boxW + gapX) + boxW / 2;
          const y = pad + li * (boxH + gapY) + boxH / 2;
          pos.set(n.id, { x, y });
        }
      });
    });

    let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="100%" height="100%" style="background:#0f1117;font-family:Segoe UI,Inter,sans-serif">';
    svg += '<defs><marker id="marr" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto"><polygon points="0 0,10 3.5,0 7" fill="#7aa2f7"/></marker></defs>';
    for (const e of edges) {
      const p1 = pos.get(e.from), p2 = pos.get(e.to);
      if (!p1 || !p2) continue;
      const x1 = isLR ? p1.x + boxW / 2 : p1.x;
      const y1 = isLR ? p1.y : p1.y + boxH / 2;
      const x2 = isLR ? p2.x - boxW / 2 - 4 : p2.x;
      const y2 = isLR ? p2.y : p2.y - boxH / 2 - 4;
      svg += '<path d="M ' + x1 + ' ' + y1 + ' C ' + ((x1 + x2) / 2) + ' ' + y1 + ', ' + ((x1 + x2) / 2) + ' ' + y2 + ', ' + x2 + ' ' + y2 + '" fill="none" stroke="#7aa2f7" stroke-width="2" marker-end="url(#marr)"/>';
      if (e.label) {
        svg += '<text x="' + ((x1 + x2) / 2) + '" y="' + ((y1 + y2) / 2 - 6) + '" text-anchor="middle" fill="#a5e844" font-size="11.5">' + esc(e.label) + '</text>';
      }
    }
    for (const n of nodes.values()) {
      const p = pos.get(n.id);
      const rx = n.shape === 'round' ? 22 : 9;
      if (n.shape === 'diamond') {
        svg += '<polygon points="' + p.x + ',' + (p.y - boxH / 2 - 4) + ' ' + (p.x + boxW / 2) + ',' + p.y + ' ' + p.x + ',' + (p.y + boxH / 2 + 4) + ' ' + (p.x - boxW / 2) + ',' + p.y + '" fill="#1b263b" stroke="#34d399" stroke-width="1.8"/>';
      } else {
        svg += '<rect x="' + (p.x - boxW / 2) + '" y="' + (p.y - boxH / 2) + '" width="' + boxW + '" height="' + boxH + '" rx="' + rx + '" fill="#161b26" stroke="#7aa2f7" stroke-width="1.8"/>';
      }
      const txt = n.label.length > 22 ? n.label.slice(0, 21) + '…' : n.label;
      svg += '<text x="' + p.x + '" y="' + (p.y + 4) + '" text-anchor="middle" fill="#eef4ff" font-size="12.5" font-weight="600">' + esc(txt) + '</text>';
    }
    svg += '</svg>';
    return svg;
  }

  function buildArtifactSrcdoc(code, lang) {
    const l = String(lang || 'html').toLowerCase();
    if (l === 'svg') {
      return '<!doctype html><html><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0f1117">' + code + '</body></html>';
    }
    if (l === 'mermaid') {
      return '<!doctype html><html><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0f1117">' + renderMermaidToSvg(code) + '</body></html>';
    }
    if (/<!doctype|<html/i.test(code)) return code;
    return '<!doctype html><html><head><meta charset="utf-8"><style>body{margin:16px;font-family:Segoe UI,Inter,sans-serif;}</style></head><body>' + code + '</body></html>';
  }

  function paintArtifactFrame() {
    const frame = document.getElementById('artFrame');
    frame.srcdoc = buildArtifactSrcdoc(activeArtifact.code, activeArtifact.lang);
  }

  window.__openArtifactPreview = (code, lang = 'html') => {
    activeArtifact = { code: String(code || ''), lang: String(lang || 'html').toLowerCase(), mobile: false };
    document.getElementById('artLangPill').textContent = activeArtifact.lang;
    document.getElementById('artCodeEditor').value = activeArtifact.code;
    document.getElementById('artCodeEditor').classList.remove('show');
    document.getElementById('artFrame').classList.remove('mobile');
    document.getElementById('artToggleViewport').textContent = '📱 Мобильный';
    paintArtifactFrame();
    document.getElementById('artifactModal').classList.add('show');
  };

  document.getElementById('closeArtifact').addEventListener('click', () => {
    document.getElementById('artifactModal').classList.remove('show');
    document.getElementById('artFrame').srcdoc = '';
  });
  document.getElementById('artifactModal').addEventListener('click', (e) => {
    if (e.target === document.getElementById('artifactModal')) {
      document.getElementById('artifactModal').classList.remove('show');
      document.getElementById('artFrame').srcdoc = '';
    }
  });
  document.getElementById('artToggleCode').addEventListener('click', () => {
    document.getElementById('artCodeEditor').classList.toggle('show');
  });
  let artEditTimer = null;
  document.getElementById('artCodeEditor').addEventListener('input', (e) => {
    activeArtifact.code = e.target.value;
    if (artEditTimer) clearTimeout(artEditTimer);
    artEditTimer = setTimeout(paintArtifactFrame, 280);
  });
  document.getElementById('artToggleViewport').addEventListener('click', (e) => {
    activeArtifact.mobile = !activeArtifact.mobile;
    document.getElementById('artFrame').classList.toggle('mobile', activeArtifact.mobile);
    e.currentTarget.textContent = activeArtifact.mobile ? '🖥 Десктоп' : '📱 Мобильный';
  });
  document.getElementById('artReloadBtn').addEventListener('click', paintArtifactFrame);
  document.getElementById('artSaveDiskBtn').addEventListener('click', async () => {
    const ext = activeArtifact.lang === 'svg' ? 'svg' : activeArtifact.lang === 'mermaid' ? 'mmd' : 'html';
    const fname = prompt('Имя файла в рабочей папке:', 'artifact_' + Date.now().toString().slice(-4) + '.' + ext);
    if (!fname) return;
    try {
      const r = await api('/api/artifacts/save', { method: 'POST', body: { filename: fname, content: activeArtifact.code } });
      alert('✓ Сохранено: ' + r.displayPath);
    } catch (err) { alert(err.message); }
  });
  document.getElementById('artDownloadBtn').addEventListener('click', () => {
    const isSvg = activeArtifact.lang === 'svg';
    const isMmd = activeArtifact.lang === 'mermaid';
    const content = isMmd ? renderMermaidToSvg(activeArtifact.code) : activeArtifact.code;
    const ext = (isSvg || isMmd) ? 'svg' : 'html';
    const blob = new Blob([content], { type: (isSvg || isMmd) ? 'image/svg+xml' : 'text/html' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ollamacode_artifact.' + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  });

  // --- 1-CLICK MCP HUB (Full PC & Programs) ---
  let activeMcpTab = 'presets';
  function setMcpTab(tab) {
    activeMcpTab = tab;
    document.querySelectorAll('.studio-tab[data-mcp-tab]').forEach((b) => b.classList.toggle('active', b.dataset.mcpTab === tab));
    document.getElementById('mcpPanePresets').classList.toggle('active', tab === 'presets');
    document.getElementById('mcpPaneActive').classList.toggle('active', tab === 'active');
    document.getElementById('mcpPaneCustom').classList.toggle('active', tab === 'custom');
    if (tab === 'custom') runMcpDiscover(false);
  }
  document.querySelectorAll('.studio-tab[data-mcp-tab]').forEach((b) => {
    b.addEventListener('click', () => setMcpTab(b.dataset.mcpTab));
  });

  function renderMcpChrome() {
    const mcp = S.mcp || { servers: [], presets: [], connectedCount: 0, totalTools: 0 };
    const btn = document.getElementById('btnDrawerMcp');
    const lbl = document.getElementById('mcpTopLbl');
    const pcSrv = (mcp.servers || []).find((x) => x.id === 'pc-full');
    const pcOn = Boolean(pcSrv && pcSrv.connected);

    btn.classList.toggle('has-live', mcp.connectedCount > 0);
    if (mcp.connectedCount === 0) lbl.textContent = 'MCP';
    else if (pcOn && mcp.connectedCount === 1) lbl.textContent = 'MCP · ПК (' + mcp.totalTools + ')';
    else lbl.textContent = 'MCP · ' + mcp.connectedCount + ' (' + mcp.totalTools + ')';

    const heroPill = document.getElementById('heroPcMcpPill');
    const heroLbl = document.getElementById('heroPcMcpLbl');
    if (heroPill && heroLbl) {
      heroPill.classList.toggle('connected-pill', pcOn);
      heroLbl.textContent = pcOn ? 'Весь ПК подключён (' + (pcSrv.toolCount || 10) + ' инстр.)' : 'Подключить весь ПК (MCP)';
    }

    const banner = document.getElementById('mcpPcBanner');
    const pcBtn = document.getElementById('btnTogglePcFull');
    const pcSub = document.getElementById('mcpPcSub');
    if (banner && pcBtn) {
      banner.classList.toggle('on', pcOn);
      pcBtn.textContent = pcOn ? '✓ Подключён (Выкл)' : '⚡ Подключить';
      pcBtn.className = pcOn ? 'btn btn-sm' : 'btn btn-primary btn-sm';
      if (pcSub) {
        pcSub.textContent = pcOn
          ? 'Активно ' + (pcSrv.toolCount || 10) + ' системных MCP-инструментов — ИИ видит окна, процессы, программы, буфер, скриншоты'
          : 'Программы, окна, процессы, буфер, скриншот, громкость — 0 зависимостей';
      }
    }

    const fsSrv = (mcp.servers || []).find((x) => x.id === 'pc-fs-all');
    const fsBtn = document.getElementById('btnQuickFsAll');
    if (fsBtn) {
      const fsOn = Boolean(fsSrv && fsSrv.connected);
      fsBtn.textContent = fsOn ? '✓ Диски ПК подключены' : '💾 + Все диски ПК';
    }

    const cntEl = document.getElementById('mcpActiveCnt');
    if (cntEl) cntEl.textContent = String(mcp.connectedCount || 0);
  }
  window.__renderMcpChrome = renderMcpChrome;

  async function refreshMcpStatus() {
    try {
      const r = await api('/api/mcp/status');
      S.mcp = r.mcp || S.mcp;
      renderMcpUi();
    } catch {}
  }

  function renderMcpUi() {
    renderMcpChrome();
    const mcp = S.mcp || { servers: [], presets: [] };
    const srvById = new Map((mcp.servers || []).map((s) => [s.id, s]));

    // 1. Presets list
    const presetsEl = document.getElementById('mcpPresetsList');
    presetsEl.innerHTML = '';
    for (const p of mcp.presets || []) {
      const existing = srvById.get(p.id);
      const isOn = Boolean(existing && existing.connected);
      const card = document.createElement('div');
      card.className = 'mcp-card' + (isOn ? ' connected' : '');
      const badgeText = p.builtin ? '⚡ 0 мс · Встроенный' : (p.transport === 'http' ? '🌐 HTTP/SSE' : '📦 ' + p.command);
      card.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
          '<div style="font-size:13px;font-weight:600">' + esc(p.icon + ' ' + p.name) + '</div>' +
          '<button class="btn btn-sm ' + (isOn ? '' : 'btn-primary') + '" data-preset-btn>' + (isOn ? '✓ Выкл' : 'Подключить') + '</button>' +
        '</div>' +
        '<div style="font-size:11.5px;color:var(--text-muted);line-height:1.4">' + esc(p.description) + '</div>' +
        '<div style="display:flex;gap:5px;flex-wrap:wrap">' +
          '<span class="pill" style="font-size:10.5px">' + esc(badgeText) + '</span>' +
          (isOn ? '<span class="pill" style="font-size:10.5px;color:var(--success)">● ' + (existing.toolCount || 0) + ' инстр.</span>' : '') +
        '</div>';
      card.querySelector('[data-preset-btn]').addEventListener('click', async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try {
          if (isOn) {
            const r = await api('/api/mcp/disconnect', { method: 'POST', body: { id: p.id } });
            S.mcp = r.mcp;
            renderMcpUi();
          } else {
            const env = {};
            for (const reqKey of p.requiresEnv || []) {
              const label = reqKey === 'OBSIDIAN_VAULT_PATH'
                ? 'Укажите путь к папке вашего Obsidian Vault (можно оставить пустым для текущей папки):'
                : 'Введите значение для ' + reqKey + ':';
              const val = prompt(label, '');
              if (val === null) { b.disabled = false; return; }
              if (val.trim()) env[reqKey] = val.trim();
            }
            b.textContent = 'Подключение...';
            const r = await api('/api/mcp/preset', { method: 'POST', body: { presetId: p.id, env } });
            S.mcp = r.mcp;
            renderMcpUi();
          }
        } catch (err) {
          alert('Ошибка MCP (' + p.name + '): ' + err.message);
          await refreshMcpStatus();
        } finally {
          b.disabled = false;
        }
      });
      presetsEl.appendChild(card);
    }

    // 2. Active & Saved servers list with direct 1-click tool tester
    const listEl = document.getElementById('mcpServersList');
    listEl.innerHTML = '';
    const servers = mcp.servers || [];
    if (!servers.length) {
      listEl.innerHTML = '<div style="font-size:12px;color:var(--text-muted);text-align:center;padding:16px">Пока нет подключённых MCP-серверов.<br/>Нажмите <strong>«⚡ Подключить»</strong> на карточке «Весь компьютер» сверху!</div>';
    } else {
      for (const s of servers) {
        const card = document.createElement('div');
        card.className = 'mcp-card' + (s.connected ? ' connected' : (s.error ? ' error' : ''));
        const statusTxt = s.connected
          ? '<span style="color:var(--success)">● Подключён · ' + s.toolCount + ' инстр.</span>'
          : (s.error ? '<span style="color:var(--danger)">✕ ' + esc(s.error.slice(0, 70)) + '</span>' : '<span style="color:var(--text-soft)">○ Отключён</span>');
        card.innerHTML =
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px">' +
            '<div><div style="font-size:13px;font-weight:600">' + esc((s.icon || '🔌') + ' ' + s.name) + '</div>' +
            '<div style="font-size:11px;margin-top:1px">' + statusTxt + '</div></div>' +
            '<div style="display:flex;gap:4px">' +
              '<button class="btn btn-sm" data-mcp-toggle>' + (s.connected ? 'Выкл' : 'Вкл') + '</button>' +
              '<button class="btn btn-sm btn-danger" data-mcp-del title="Удалить">✕</button>' +
            '</div>' +
          '</div>';

        card.querySelector('[data-mcp-toggle]').addEventListener('click', async (e) => {
          e.currentTarget.disabled = true;
          try {
            const ep = s.connected ? '/api/mcp/disconnect' : '/api/mcp/connect';
            const r = await api(ep, { method: 'POST', body: { id: s.id } });
            S.mcp = r.mcp;
            renderMcpUi();
          } catch (err) {
            alert('Ошибка MCP: ' + err.message);
            await refreshMcpStatus();
          }
        });
        card.querySelector('[data-mcp-del]').addEventListener('click', async () => {
          const r = await api('/api/mcp/remove', { method: 'POST', body: { id: s.id } });
          S.mcp = r.mcp;
          renderMcpUi();
        });

        if (s.connected && s.tools && s.tools.length) {
          const det = document.createElement('details');
          det.style.marginTop = '4px';
          det.innerHTML = '<summary style="cursor:pointer;font-size:11.5px;color:var(--text-muted)">Инструменты (' + s.tools.length + ') — нажми ▶ Тест</summary>';
          const toolsWrap = document.createElement('div');
          toolsWrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin-top:6px';
          for (const t of s.tools) {
            const row = document.createElement('div');
            row.className = 'mcp-tool-row';
            row.innerHTML =
              '<div style="min-width:0"><strong style="font-family:monospace">' + esc(t.name) + '</strong>' +
              '<div style="font-size:10.5px;color:var(--text-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(t.description || '') + '</div></div>' +
              '<button class="btn btn-sm" style="padding:2px 7px;font-size:11px;flex-shrink:0" data-run-tool>▶ Тест</button>';
            row.querySelector('[data-run-tool]').addEventListener('click', async () => {
              const reqKeys = (t.inputSchema && Array.isArray(t.inputSchema.required)) ? t.inputSchema.required : [];
              const args = {};
              for (const k of reqKeys) {
                const v = prompt('Параметр "' + k + '" для ' + s.id + '/' + t.name + ':', '');
                if (v === null) return;
                args[k] = v;
              }
              const outBox = document.getElementById('mcpTestOutput');
              outBox.classList.add('show');
              outBox.textContent = '⏳ Вызов ' + s.id + '/' + t.name + '...';
              try {
                const r = await api('/api/mcp/call', { method: 'POST', body: { server: s.id, tool: t.name, args } });
                outBox.textContent = '✓ ' + s.id + '/' + t.name + ':\\n\\n' + (r.output || '(пусто)');
              } catch (err) {
                outBox.textContent = '✕ Ошибка: ' + err.message;
              }
            });
            toolsWrap.appendChild(row);
          }
          det.appendChild(toolsWrap);
          card.appendChild(det);
        }
        listEl.appendChild(card);
      }
    }
  }

  async function togglePcFullMcp() {
    const mcp = S.mcp || { servers: [] };
    const pcSrv = (mcp.servers || []).find((x) => x.id === 'pc-full');
    try {
      if (pcSrv && pcSrv.connected) {
        const r = await api('/api/mcp/disconnect', { method: 'POST', body: { id: 'pc-full' } });
        S.mcp = r.mcp;
      } else {
        const r = await api('/api/mcp/preset', { method: 'POST', body: { presetId: 'pc-full' } });
        S.mcp = r.mcp;
      }
      renderMcpUi();
    } catch (err) {
      alert('Ошибка подключения Весь ПК MCP: ' + err.message);
    }
  }

  async function runMcpDiscover(showEmptyNotice = true) {
    const el = document.getElementById('mcpDiscoveredList');
    el.innerHTML = '<div style="font-size:11.5px;color:var(--text-muted)">🔍 Поиск MCP-конфигов в Claude Desktop, Cursor, VS Code, Windsurf...</div>';
    try {
      const r = await api('/api/mcp/discover');
      const list = r.discovered || [];
      el.innerHTML = '';
      if (!list.length) {
        el.innerHTML = '<div style="font-size:11.5px;color:var(--text-soft)">' + (showEmptyNotice ? 'На этом ПК пока не найдено внешних MCP-конфигов (Claude Desktop / Cursor / VS Code). Вы можете добавить любой MCP ниже!' : 'Внешние MCP-конфиги не найдены.') + '</div>';
        return;
      }
      for (const item of list) {
        const row = document.createElement('div');
        row.className = 'mcp-tool-row';
        row.innerHTML =
          '<div style="min-width:0"><strong>' + esc(item.name) + '</strong> <span class="pill" style="font-size:10px">' + esc(item.source) + '</span>' +
          '<div style="font-size:10.5px;color:var(--text-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(item.transport === 'http' ? item.url : [item.command, ...(item.args || [])].join(' ')) + '</div></div>' +
          '<button class="btn btn-primary btn-sm" style="flex-shrink:0">Импорт</button>';
        row.querySelector('button').addEventListener('click', async (e) => {
          e.currentTarget.disabled = true;
          e.currentTarget.textContent = '...';
          try {
            const res = await api('/api/mcp/import', { method: 'POST', body: { server: item, connectNow: true } });
            S.mcp = res.mcp;
            renderMcpUi();
            setMcpTab('active');
          } catch (err) {
            alert('Ошибка импорта: ' + err.message);
          } finally {
            e.currentTarget.disabled = false;
            e.currentTarget.textContent = 'Импорт';
          }
        });
        el.appendChild(row);
      }
    } catch (err) {
      el.innerHTML = '<div style="font-size:11.5px;color:var(--danger)">' + esc(err.message) + '</div>';
    }
  }

  function openMcpDrawer(tab = 'presets') {
    const isOpen = document.getElementById('drawerMcp').classList.contains('open');
    closeDrawers();
    if (!isOpen || tab !== activeMcpTab) {
      document.getElementById('drawerMcp').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('show');
      document.getElementById('btnDrawerMcp').classList.add('active');
      setMcpTab(tab);
      refreshMcpStatus();
    }
  }

  document.getElementById('btnDrawerMcp').addEventListener('click', () => openMcpDrawer('presets'));
  document.getElementById('dlMcp').addEventListener('click', () => { closeDrawers(); openMcpDrawer('presets'); });
  document.getElementById('btnTogglePcFull').addEventListener('click', togglePcFullMcp);
  document.getElementById('btnQuickFsAll').addEventListener('click', async () => {
    const fsSrv = (S.mcp?.servers || []).find((x) => x.id === 'pc-fs-all');
    try {
      const r = fsSrv && fsSrv.connected
        ? await api('/api/mcp/disconnect', { method: 'POST', body: { id: 'pc-fs-all' } })
        : await api('/api/mcp/preset', { method: 'POST', body: { presetId: 'pc-fs-all' } });
      S.mcp = r.mcp;
      renderMcpUi();
    } catch (err) { alert(err.message); }
  });
  document.getElementById('btnQuickDiscover').addEventListener('click', () => setMcpTab('custom'));
  document.getElementById('mcpDiscoverBtn').addEventListener('click', () => runMcpDiscover(true));

  document.getElementById('mcpNewTransport').addEventListener('change', (e) => {
    const isHttp = e.target.value === 'http';
    document.getElementById('mcpStdioFields').style.display = isHttp ? 'none' : 'flex';
    document.getElementById('mcpHttpFields').style.display = isHttp ? 'flex' : 'none';
  });

  document.getElementById('mcpAddCustomBtn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const name = document.getElementById('mcpNewName').value.trim();
    const transport = document.getElementById('mcpNewTransport').value;
    const command = document.getElementById('mcpNewCmd').value.trim();
    const argsRaw = document.getElementById('mcpNewArgs').value.trim();
    const url = document.getElementById('mcpNewUrl').value.trim();
    if (!name) return alert('Укажите название MCP-сервера.');
    if (transport === 'stdio' && !command) return alert('Укажите команду запуска (например, npx, python или путь к .exe).');
    if (transport === 'http' && !url) return alert('Укажите URL сервера (например, http://127.0.0.1:8080/mcp).');
    btn.disabled = true;
    btn.textContent = 'Подключение...';
    try {
      const args = argsRaw ? argsRaw.match(/(?:[^\\s"]+|"[^"]*")+/g).map((s) => s.replace(/^"|"$/g, '')) : [];
      const r = await api('/api/mcp/add', {
        method: 'POST',
        body: { name, transport, command, args, url, connectNow: true, autoConnect: true },
      });
      S.mcp = r.mcp;
      document.getElementById('mcpNewName').value = '';
      document.getElementById('mcpNewCmd').value = '';
      document.getElementById('mcpNewArgs').value = '';
      document.getElementById('mcpNewUrl').value = '';
      renderMcpUi();
      setMcpTab('active');
      if (!r.ok && r.error) alert('Сервер сохранён, но не удалось подключиться сразу:\\n' + r.error);
    } catch (err) {
      alert('Ошибка: ' + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = '⚡ Подключить сервер';
    }
  });

  document.getElementById('mcpImportJsonBtn').addEventListener('click', async (e) => {
    const raw = document.getElementById('mcpJsonInput').value.trim();
    if (!raw) return alert('Вставьте JSON конфигурацию mcpServers.');
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const r = await api('/api/mcp/import', { method: 'POST', body: { rawJson: raw, connectNow: true } });
      S.mcp = r.mcp;
      document.getElementById('mcpJsonInput').value = '';
      renderMcpUi();
      setMcpTab('active');
      const failed = (r.imported || []).filter((x) => !x.ok);
      if (failed.length) {
        alert('Импортировано! Ошибки подключения:\\n' + failed.map((x) => x.id + ': ' + x.error).join('\\n'));
      }
    } catch (err) {
      alert('Ошибка JSON импорта: ' + err.message);
    } finally {
      btn.disabled = false;
    }
  });

  // ===================== UNINTERRUPTED TURBO CLOUD MESH CONTROLLER =====================
  let activeCloudTab = 'nodes';

  function setCloudTab(tab) {
    activeCloudTab = tab;
    document.querySelectorAll('[data-cloud-tab]').forEach((b) => b.classList.toggle('active', b.dataset.cloudTab === tab));
    document.getElementById('cloudPaneNodes').classList.toggle('active', tab === 'nodes');
    document.getElementById('cloudPaneApis').classList.toggle('active', tab === 'apis');
    document.getElementById('cloudPaneBoost').classList.toggle('active', tab === 'boost');
    document.getElementById('cloudPanePresets').classList.toggle('active', tab === 'presets');
    document.getElementById('cloudPaneLog').classList.toggle('active', tab === 'log');
    if (tab === 'boost') refreshLocalTurboStatus();
    if (tab === 'apis') refreshExternalApisStatus();
  }
  document.querySelectorAll('[data-cloud-tab]').forEach((b) => b.addEventListener('click', () => setCloudTab(b.dataset.cloudTab)));

  async function refreshCloudStatus() {
    try {
      const r = await api('/api/cloud/status');
      if (r.cloud) S.cloud = r.cloud;
      if (r.activeModel !== undefined) S.activeModel = r.activeModel;
      renderCloudUi();
      renderChrome();
    } catch {}
  }

  async function quickToggleCloudTurbo() {
    const isActive = Boolean(S.cloud && S.cloud.active);
    try {
      const r = isActive
        ? await api('/api/cloud/config', { method: 'POST', body: { mode: 'local_only' } })
        : await api('/api/cloud/quick-enable', { method: 'POST', body: {} });
      if (r.cloud) S.cloud = r.cloud;
      if (r.activeModel !== undefined) S.activeModel = r.activeModel;
      renderCloudUi();
      renderChrome();
      setSpeedHud({ tokPerSec: 0, tokens: 0, live: false });
    } catch (err) {
      alert('Ошибка переключения Турбо-кластера: ' + err.message);
    }
  }

  function renderCloudChrome() {
    const c = S.cloud || { mode: 'local_only', active: false, readyCount: 0, healthyCount: 0 };
    const topBtn = document.getElementById('btnDrawerCloud');
    const topLbl = document.getElementById('cloudTopLbl');
    if (topBtn && topLbl) {
      topBtn.classList.toggle('has-live', Boolean(c.active && c.readyCount > 0));
      if (!c.active) {
        topLbl.textContent = '⚡ Турбо';
      } else if (c.mode === 'local_first') {
        topLbl.textContent = '🛡️ Резерв (' + (c.healthyCount || c.readyCount) + ')';
      } else if (c.mode === 'cloud_only') {
        topLbl.textContent = '☁️ Облако (' + (c.healthyCount || c.readyCount) + ')';
      } else {
        topLbl.textContent = '⚡ Турбо (' + (c.healthyCount || c.readyCount) + ')';
      }
    }
    if (document.getElementById('drawerCloud').classList.contains('open')) {
      renderCloudUi();
    }
  }
  window.__renderCloudChrome = renderCloudChrome;

  let activeCloudCat = 'all';

  function renderCloudPresets() {
    const c = S.cloud || { nodes: [], presets: [] };
    const presetsList = document.getElementById('cloudPresetsList');
    const q = (document.getElementById('cloudPresetSearch')?.value || '').trim().toLowerCase();
    presetsList.innerHTML = '';
    const list = (c.presets || []).filter((p) => {
      if (activeCloudCat !== 'all' && p.category !== activeCloudCat) return false;
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.id || '').toLowerCase().includes(q) ||
        String(p.badge || '').toLowerCase().includes(q) ||
        String(p.freeLimits || '').toLowerCase().includes(q) ||
        String(p.defaultModel || '').toLowerCase().includes(q)
      );
    });
    if (list.length === 0) {
      presetsList.innerHTML = '<div style="font-size:12px;color:var(--text-soft);padding:10px;text-align:center">По запросу ничего не найдено.</div>';
      return;
    }
    for (const p of list) {
      const card = document.createElement('div');
      card.className = 'cloud-node-card';
      const alreadyCount = (c.nodes || []).filter((n) => n.presetId === p.id).length;
      card.innerHTML =
        '<div class="cloud-node-head">' +
          '<div>' +
            '<div style="font-size:12.5px;font-weight:700">' + esc(p.name) + (alreadyCount > 0 ? ' <span class="cloud-badge ok">добавлен ×' + alreadyCount + '</span>' : '') + '</div>' +
            '<div style="font-size:11px;color:var(--accent)">' + esc(p.badge) + ' · ' + esc(p.speedHint) + '</div>' +
          '</div>' +
          (p.signupUrl ? '<a class="btn btn-sm" href="' + esc(p.signupUrl) + '" target="_blank" rel="noopener noreferrer">🔑 Получить ключ</a>' : '') +
        '</div>' +
        '<div style="font-size:11px;color:var(--text-muted);line-height:1.4">' + esc(p.freeLimits) + '</div>' +
        ((p.id === 'custom_openai' || p.id === 'remote_ollama' || p.id === 'azure_openai' || p.id === 'lm_studio' || p.id === 'vllm_llamacpp')
          ? '<input class="input" data-p="baseUrl" value="' + esc(p.baseUrl) + '" placeholder="https://.../v1" style="font-size:11.5px;padding:5px 8px" />'
          : '') +
        (p.needsAccountId
          ? '<input class="input" data-p="accountId" placeholder="Cloudflare Account ID" style="font-size:11.5px;padding:5px 8px" />'
          : '') +
        '<div style="display:grid;grid-template-columns:1fr 1fr auto;gap:5px;align-items:center">' +
          '<input class="input" data-p="apiKey" type="password" placeholder="' + (p.requiresKey ? 'API-ключ (можно несколько через ,)' : 'Ключ не нужен (опционально)') + '" style="font-size:11.5px;padding:5px 8px" />' +
          '<input class="input" data-p="model" value="' + esc(p.defaultModel) + '" placeholder="Модель" style="font-size:11.5px;padding:5px 8px" />' +
          '<button class="btn btn-sm btn-primary" data-p="add">➕ Добавить</button>' +
        '</div>';

      card.querySelector('[data-p="add"]').addEventListener('click', async (ev) => {
        const btn = ev.currentTarget;
        const apiKey = card.querySelector('[data-p="apiKey"]').value.trim();
        const model = card.querySelector('[data-p="model"]').value.trim() || p.defaultModel;
        const baseEl = card.querySelector('[data-p="baseUrl"]');
        const accEl = card.querySelector('[data-p="accountId"]');
        btn.disabled = true;
        try {
          const r = await api('/api/cloud/node/save', {
            method: 'POST',
            body: {
              presetId: p.id,
              name: p.name,
              baseUrl: baseEl ? baseEl.value.trim() : p.baseUrl,
              accountId: accEl ? accEl.value.trim() : '',
              apiKey: apiKey || p.defaultApiKey || '',
              model,
              enabled: true,
            },
          });
          S.cloud = r.cloud;
          S.activeModel = r.activeModel;
          if (S.cloud.mode === 'local_only' && (!p.requiresKey || apiKey)) {
            const r2 = await api('/api/cloud/config', { method: 'POST', body: { mode: 'turbo_failover' } });
            S.cloud = r2.cloud;
            S.activeModel = r2.activeModel;
          }
          renderCloudUi();
          renderChrome();
          setCloudTab('nodes');
        } catch (err) {
          alert('Ошибка добавления: ' + err.message);
        } finally {
          btn.disabled = false;
        }
      });
      presetsList.appendChild(card);
    }
  }

  function renderCloudUi() {
    const c = S.cloud || { mode: 'local_only', strategy: 'fastest', active: false, readyCount: 0, healthyCount: 0, verifiedCount: 0, nodes: [], presets: [], events: [] };
    const topBtn = document.getElementById('btnDrawerCloud');
    const topLbl = document.getElementById('cloudTopLbl');
    if (topBtn && topLbl) {
      topBtn.classList.toggle('has-live', Boolean(c.active && c.readyCount > 0));
      topLbl.textContent = !c.active
        ? '⚡ Турбо'
        : c.mode === 'local_first'
          ? '🛡️ Резерв (' + (c.verifiedCount || c.healthyCount || c.readyCount) + ')'
          : c.mode === 'cloud_only'
            ? '☁️ Облако (' + (c.verifiedCount || c.healthyCount || c.readyCount) + ')'
            : '⚡ Турбо (' + (c.verifiedCount || c.healthyCount || c.readyCount) + ')';
    }

    const qBtn = document.getElementById('btnCloudQuickToggle');
    const heroTitle = document.getElementById('cloudHeroTitle');
    const heroSub = document.getElementById('cloudHeroSub');
    if (c.active) {
      qBtn.textContent = 'Отключить';
      qBtn.classList.remove('btn-primary');
      heroTitle.textContent = '🚀 Бесперебойный кластер АКТИВЕН';
      heroSub.textContent = 'Заведомо рабочих: ' + (c.verifiedCount || 0) + ' · готовых: ' + (c.healthyCount || 0) + '/' + (c.readyCount || 0) + ' · авто-переключение на живой сервер';
    } else {
      qBtn.textContent = '⚡ Включить';
      qBtn.classList.add('btn-primary');
      heroTitle.textContent = '🚀 Высокоскоростные бесплатные серверы';
      heroSub.textContent = 'Авто-Failover на заведомо рабочий сервер при падении/429 + резерв Ollama';
    }

    document.getElementById('cloudStatReady').textContent = 'Готово: ' + (c.healthyCount || 0) + '/' + (c.readyCount || 0);
    document.getElementById('cloudStatReady').className = 'cloud-badge ' + ((c.healthyCount || 0) > 0 ? 'ok' : 'warn');
    document.getElementById('cloudStatVerified').textContent = '✓ Заведомо рабочие: ' + (c.verifiedCount || 0);
    document.getElementById('cloudStatVerified').className = 'cloud-badge ' + ((c.verifiedCount || 0) > 0 ? 'ok' : '');
    document.getElementById('cloudStatSpeed').textContent = c.peakTokPerSec > 0 ? ('Пик: ' + c.peakTokPerSec + ' ток/с') : 'Пик: замер при чате';
    document.getElementById('cloudNodesCnt').textContent = String((c.nodes || []).length);
    document.getElementById('cloudPresetsCnt').textContent = String((c.presets || []).length || 30);

    document.querySelectorAll('[data-cloud-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.cloudMode === c.mode);
    });
    document.getElementById('cloudStrategySel').value = c.strategy || 'fastest';
    document.getElementById('cloudTtftInput').value = String(Math.round((c.firstTokenTimeoutMs || 14000) / 1000));
    document.getElementById('cloudPreferVerifiedChk').checked = c.preferVerifiedWorking !== false;
    document.getElementById('cloudAutoMonitorChk').checked = c.autoHealthMonitor !== false;
    document.getElementById('cloudFallbackLocalChk').checked = c.autoFallbackLocal !== false;
    document.getElementById('cloudMidResumeChk').checked = c.seamlessMidStreamResume !== false;

    // 1. Render Nodes Pool
    const nodesList = document.getElementById('cloudNodesList');
    nodesList.innerHTML = '';
    if (!c.nodes || c.nodes.length === 0) {
      nodesList.innerHTML = '<div style="font-size:12px;color:var(--text-soft);padding:10px;text-align:center">Узлов пока нет. Откройте вкладку «➕ Серверы».</div>';
    } else {
      c.nodes.forEach((node, idx) => {
        const h = node.health || {};
        const card = document.createElement('div');
        card.className = 'cloud-node-card' + (node.enabled ? '' : ' is-disabled');

        const statusMap = {
          healthy: h.verified ? '✓ Заведомо рабочий' : 'Готов (не проверен)',
          cooldown: 'Cooldown ' + (h.cooldownRemainingSec || 0) + 'с',
          degraded: 'Деградация',
          auth_error: 'Ошибка ключа',
          offline: 'Нет связи',
          needs_key: 'Нужен ключ',
        };
        const statusCls = h.status === 'healthy' ? 'ok' : (h.status === 'cooldown' || h.status === 'degraded' || h.status === 'needs_key') ? 'warn' : 'err';

        const modelOptions = (node.suggestedModels || [node.model]).map((m) =>
          '<option value="' + esc(m) + '"' + (m === node.model ? ' selected' : '') + '>' + esc(m) + '</option>'
        ).join('');

        const fbStr = Array.isArray(node.fallbackModels) ? node.fallbackModels.join(', ') : '';

        card.innerHTML =
          '<div class="cloud-node-head">' +
            '<div style="display:flex;align-items:center;gap:7px;min-width:0">' +
              '<span class="cloud-dot ' + esc(h.status || 'healthy') + '"></span>' +
              '<div style="min-width:0">' +
                '<div style="font-size:12.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' +
                  (node.isActiveWorking ? '★ ' : '') + esc(node.name) +
                '</div>' +
                '<div style="font-size:10.5px;color:var(--text-soft);font-family:var(--mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(node.baseUrl) + '</div>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:3px;flex-shrink:0">' +
              '<button class="btn btn-sm" data-act="up" title="Выше приоритет"' + (idx === 0 ? ' disabled' : '') + '>↑</button>' +
              '<button class="btn btn-sm" data-act="down" title="Ниже приоритет"' + (idx === c.nodes.length - 1 ? ' disabled' : '') + '>↓</button>' +
              '<button class="btn btn-sm" data-act="toggle" title="Включить / отключить">' + (node.enabled ? '✓' : '○') + '</button>' +
              '<button class="btn btn-sm" data-act="del" title="Удалить узел">🗑</button>' +
            '</div>' +
          '</div>' +
          '<div class="cloud-metrics-row">' +
            '<span class="cloud-badge ' + statusCls + '">' + esc(statusMap[h.status] || h.status || 'Готов') + '</span>' +
            (node.isActiveWorking ? '<span class="cloud-badge ok">★ Активный</span>' : '') +
            (h.avgTokPerSec > 0 ? '<span class="cloud-badge ok">⚡ ' + h.avgTokPerSec + ' т/с</span>' : (node.speedHint ? '<span class="cloud-badge">' + esc(node.speedHint) + '</span>' : '')) +
            (h.verifiedLatencyMs ? '<span class="cloud-badge">ping ' + h.verifiedLatencyMs + 'мс</span>' : (h.lastLatencyMs ? '<span class="cloud-badge">ping ' + h.lastLatencyMs + 'мс</span>' : '')) +
            ((h.successCount || h.failCount) ? '<span class="cloud-badge">✓' + (h.successCount || 0) + ' / ✗' + (h.failCount || 0) + '</span>' : '') +
          '</div>' +
          (h.lastError ? '<div style="font-size:11px;color:var(--danger);line-height:1.35">⚠ ' + esc(h.lastError) + '</div>' : '') +
          '<div style="display:grid;grid-template-columns:1fr auto;gap:5px;align-items:center">' +
            '<input class="input" data-field="model" list="dl_' + esc(node.id) + '" value="' + esc(node.model) + '" placeholder="Основная модель" style="font-size:11.5px;padding:5px 8px" />' +
            '<button class="btn btn-sm" data-act="models" title="Загрузить список живых моделей с сервера">↻ Модели</button>' +
            '<datalist id="dl_' + esc(node.id) + '">' + modelOptions + '</datalist>' +
          '</div>' +
          '<input class="input" data-field="fallbackModels" value="' + esc(fbStr) + '" placeholder="Запасные модели при 429/404 (через запятую)" style="font-size:11px;padding:4px 8px" />' +
          (node.needsAccountId
            ? '<input class="input" data-field="accountId" value="' + esc(node.accountId || '') + '" placeholder="Cloudflare Account ID" style="font-size:11.5px;padding:5px 8px" />'
            : '') +
          '<div style="display:grid;grid-template-columns:1fr auto auto;gap:5px;align-items:center">' +
            '<input class="input" data-field="apiKey" type="password" value="" placeholder="' + esc(node.hasKey ? ('Ключ сохранён: ' + node.maskedKey + ' (можно несколько через ,)') : (node.requiresKey ? 'Вставьте бесплатный API-ключ (или несколько через ,)' : 'API-ключ не требуется')) + '" style="font-size:11.5px;padding:5px 8px" />' +
            '<button class="btn btn-sm btn-primary" data-act="save">Сохранить</button>' +
            '<button class="btn btn-sm" data-act="probe" title="Проверить сервер">⚡ Тест</button>' +
          '</div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:10.5px;color:var(--text-soft)">' +
            '<span>' + esc(node.freeLimits || '') + '</span>' +
            (node.signupUrl ? '<a href="' + esc(node.signupUrl) + '" target="_blank" rel="noopener noreferrer" style="color:var(--accent);white-space:nowrap;text-decoration:none">🔑 Ключ ↗</a>' : '') +
          '</div>';

        card.querySelector('[data-act="up"]').addEventListener('click', async () => {
          const r = await api('/api/cloud/node/reorder', { method: 'POST', body: { id: node.id, direction: 'up' } });
          S.cloud = r.cloud; renderCloudUi();
        });
        card.querySelector('[data-act="down"]').addEventListener('click', async () => {
          const r = await api('/api/cloud/node/reorder', { method: 'POST', body: { id: node.id, direction: 'down' } });
          S.cloud = r.cloud; renderCloudUi();
        });
        card.querySelector('[data-act="toggle"]').addEventListener('click', async () => {
          const r = await api('/api/cloud/node/save', { method: 'POST', body: { id: node.id, enabled: !node.enabled } });
          S.cloud = r.cloud; S.activeModel = r.activeModel; renderCloudUi(); renderChrome();
        });
        card.querySelector('[data-act="del"]').addEventListener('click', async () => {
          const r = await api('/api/cloud/node/delete', { method: 'POST', body: { id: node.id } });
          S.cloud = r.cloud; S.activeModel = r.activeModel; renderCloudUi(); renderChrome();
        });
        card.querySelector('[data-act="save"]').addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          btn.disabled = true;
          try {
            const patch = {
              id: node.id,
              model: card.querySelector('[data-field="model"]').value.trim() || node.model,
              fallbackModels: card.querySelector('[data-field="fallbackModels"]').value.trim(),
            };
            const keyVal = card.querySelector('[data-field="apiKey"]').value.trim();
            if (keyVal) patch.apiKey = keyVal;
            const accEl = card.querySelector('[data-field="accountId"]');
            if (accEl) patch.accountId = accEl.value.trim();
            const r = await api('/api/cloud/node/save', { method: 'POST', body: patch });
            S.cloud = r.cloud; S.activeModel = r.activeModel;
            renderCloudUi(); renderChrome();
          } catch (err) {
            alert(err.message);
          } finally {
            btn.disabled = false;
          }
        });
        card.querySelector('[data-act="probe"]').addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          btn.disabled = true; btn.textContent = '...';
          try {
            const r = await api('/api/cloud/probe', { method: 'POST', body: { id: node.id } });
            S.cloud = r.cloud; renderCloudUi();
          } catch (err) {
            alert(err.message);
          } finally {
            btn.disabled = false; btn.textContent = '⚡ Тест';
          }
        });
        card.querySelector('[data-act="models"]').addEventListener('click', async (ev) => {
          const btn = ev.currentTarget;
          btn.disabled = true; btn.textContent = '...';
          try {
            const keyVal = card.querySelector('[data-field="apiKey"]').value.trim();
            const accEl = card.querySelector('[data-field="accountId"]');
            const r = await api('/api/cloud/models', {
              method: 'POST',
              body: { nodeId: node.id, apiKey: keyVal || undefined, accountId: accEl ? accEl.value.trim() : undefined },
            });
            if (r.models && r.models.length > 0) {
              const dl = card.querySelector('datalist');
              if (dl) dl.innerHTML = r.models.map((m) => '<option value="' + esc(m) + '"></option>').join('');
              alert('Найдено моделей: ' + r.models.length + (r.ok ? ' (пинг ' + r.latencyMs + ' мс)' : ' (из каталога)') + '. Нажмите на поле модели, чтобы выбрать.');
            } else if (r.error) {
              alert('Не удалось загрузить модели: ' + r.error);
            }
          } finally {
            btn.disabled = false; btn.textContent = '↻ Модели';
          }
        });

        nodesList.appendChild(card);
      });
    }

    // 2. Render Presets Catalog (with category filter + search)
    renderCloudPresets();

    // 3. Render Failover Log
    const logList = document.getElementById('cloudLogList');
    logList.innerHTML = '';
    const evs = c.events || [];
    if (evs.length === 0) {
      logList.innerHTML = '<div style="font-size:12px;color:var(--text-soft);padding:10px;text-align:center">Событий переключения пока нет — всё работает стабильно.</div>';
    } else {
      for (const ev of evs) {
        const row = document.createElement('div');
        row.className = 'cloud-log-item';
        const timeStr = ev.ts ? new Date(ev.ts).toLocaleTimeString('ru-RU') : '';
        row.innerHTML =
          '<div style="display:flex;justify-content:space-between;color:var(--text-soft);font-size:10.5px">' +
            '<span>' + esc(String(ev.type || 'info').toUpperCase()) + '</span>' +
            '<span>' + esc(timeStr) + '</span>' +
          '</div>' +
          '<div style="color:var(--text)">' + esc(ev.message || '') + '</div>';
        logList.appendChild(row);
      }
    }
  }

  function openCloudDrawer(tab = 'nodes') {
    const isOpen = document.getElementById('drawerCloud').classList.contains('open');
    closeDrawers();
    if (!isOpen || tab !== activeCloudTab) {
      document.getElementById('drawerCloud').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('show');
      document.getElementById('btnDrawerCloud').classList.add('active');
      setCloudTab(tab);
      refreshCloudStatus();
    }
  }

  document.getElementById('btnDrawerCloud').addEventListener('click', () => openCloudDrawer('nodes'));
  document.getElementById('btnDrawerThirdPartyApi').addEventListener('click', () => openCloudDrawer('apis'));
  document.getElementById('dlCloud').addEventListener('click', () => { closeDrawers(); openCloudDrawer('nodes'); });
  document.getElementById('btnCloudQuickToggle').addEventListener('click', quickToggleCloudTurbo);

  document.querySelectorAll('[data-cloud-mode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const r = await api('/api/cloud/config', { method: 'POST', body: { mode: btn.dataset.cloudMode } });
        S.cloud = r.cloud; S.activeModel = r.activeModel;
        renderCloudUi(); renderChrome(); setSpeedHud({ tokPerSec: 0, tokens: 0, live: false });
      } catch (err) { alert(err.message); }
    });
  });

  async function saveCloudRoutingOpts() {
    try {
      const r = await api('/api/cloud/config', {
        method: 'POST',
        body: {
          strategy: document.getElementById('cloudStrategySel').value,
          firstTokenTimeoutMs: Math.max(4, Math.min(60, Number(document.getElementById('cloudTtftInput').value) || 14)) * 1000,
          preferVerifiedWorking: document.getElementById('cloudPreferVerifiedChk').checked,
          autoHealthMonitor: document.getElementById('cloudAutoMonitorChk').checked,
          autoFallbackLocal: document.getElementById('cloudFallbackLocalChk').checked,
          seamlessMidStreamResume: document.getElementById('cloudMidResumeChk').checked,
        },
      });
      S.cloud = r.cloud; renderCloudUi();
    } catch (err) { alert(err.message); }
  }
  document.getElementById('cloudStrategySel').addEventListener('change', saveCloudRoutingOpts);
  document.getElementById('cloudTtftInput').addEventListener('change', saveCloudRoutingOpts);
  document.getElementById('cloudPreferVerifiedChk').addEventListener('change', saveCloudRoutingOpts);
  document.getElementById('cloudAutoMonitorChk').addEventListener('change', saveCloudRoutingOpts);
  document.getElementById('cloudFallbackLocalChk').addEventListener('change', saveCloudRoutingOpts);
  document.getElementById('cloudMidResumeChk').addEventListener('change', saveCloudRoutingOpts);

  document.querySelectorAll('[data-cloud-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCloudCat = btn.dataset.cloudCat || 'all';
      document.querySelectorAll('[data-cloud-cat]').forEach((b) => b.classList.toggle('btn-primary', b === btn));
      renderCloudPresets();
    });
  });
  document.getElementById('cloudPresetSearch').addEventListener('input', renderCloudPresets);

  document.getElementById('btnCloudFindWorking').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true; btn.textContent = 'Поиск...';
    try {
      const r = await api('/api/cloud/find-working', { method: 'POST', body: {} });
      if (r.cloud) S.cloud = r.cloud;
      if (r.activeModel !== undefined) S.activeModel = r.activeModel;
      renderCloudUi(); renderChrome();
    } catch (err) {
      alert(err.message);
    } finally {
      btn.disabled = false; btn.textContent = '🎯 Найти рабочий';
    }
  });

  document.getElementById('btnCloudProbeAll').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true; btn.textContent = 'Проверка...';
    try {
      const r = await api('/api/cloud/probe', { method: 'POST', body: {} });
      S.cloud = r.cloud; renderCloudUi();
    } catch (err) {
      alert(err.message);
    } finally {
      btn.disabled = false; btn.textContent = '⚡ Проверить все';
    }
  });

  document.getElementById('btnCloudResetAll').addEventListener('click', async () => {
    try {
      const r = await api('/api/cloud/node/reset', { method: 'POST', body: {} });
      S.cloud = r.cloud; renderCloudUi();
    } catch (err) { alert(err.message); }
  });

  // ===================== LOCAL AI TURBO ACCELERATOR CONTROLLER =====================
  function showTurboMsg(text, isErr = false) {
    const box = document.getElementById('turboActionMsg');
    if (!box) return;
    box.style.display = text ? 'block' : 'none';
    box.style.color = isErr ? 'var(--danger)' : 'var(--text)';
    box.textContent = text || '';
  }

  async function refreshLocalTurboStatus() {
    try {
      const r = await api('/api/turbo/status');
      if (r.turbo) {
        S.localTurbo = r.turbo;
        renderLocalTurboUi();
      }
    } catch {}
  }

  function renderLocalTurboUi() {
    const t = S.localTurbo;
    if (!t) return;
    const hw = t.hardware || {};
    const cfg = t.config || {};
    const fit = t.ramFit || {};
    const st = t.stats || {};

    document.getElementById('turboEnabledChk').checked = Boolean(cfg.enabled);
    document.getElementById('turboModeSel').value = cfg.acceleratorMode || 'hybrid_offload';
    document.getElementById('turboThreadsInp').value = String(cfg.numThread || hw.recommendedThreads || 4);
    document.getElementById('turboCtxInp').value = String(cfg.maxLocalCtx || 2048);
    document.getElementById('turboKvSel').value = cfg.kvCacheType || 'q4_0';
    document.getElementById('turboBatchSel').value = String(cfg.numBatch || 256);
    document.getElementById('turboVulkanChk').checked = Boolean(cfg.enableVulkan);
    document.getElementById('turboUnloadChk').checked = cfg.unloadBeforeLoad !== false;
    document.getElementById('turboPrivacyChk').checked = cfg.privacyMasking !== false;
    document.getElementById('turboOffloadHelpersChk').checked = cfg.offloadHelpers !== false;

    const hwBox = document.getElementById('turboHwSummary');
    hwBox.innerHTML =
      '<b>CPU:</b> ' + esc(hw.cpuModel || '?') + ' (' + (hw.physicalCores || '?') + ' физ. ядер / ' + (hw.logicalCores || '?') + ' пот.)<br>' +
      '<b>GPU:</b> ' + esc(hw.gpuName || 'CPU') + ' · <b>RAM:</b> свободно ' + (hw.freeRamGb || 0) + ' / ' + (hw.totalRamGb || 0) + ' GB<br>' +
      '<b>Профиль:</b> ' + esc(hw.ramTierLabel || '');

    const fitBox = document.getElementById('turboRamFitBox');
    const fitColor = fit.status === 'flies' ? 'var(--success)' : fit.status === 'tight' ? 'var(--warning)' : 'var(--danger)';
    fitBox.innerHTML =
      '<div style="font-weight:700;color:' + fitColor + '">' + esc(fit.statusLabel || '') + '</div>' +
      '<div style="color:var(--text-muted);margin-top:2px">' +
        'Вес: ~' + (fit.weightsGb || 0) + ' GB + KV/буф: ' + ((fit.kvCacheGb || 0) + (fit.computeBufferGb || 0)).toFixed(2) + ' GB' +
        ' · Прогноз: <b>~' + (fit.estimatedTokSec || 0) + ' ток/с</b>' +
        (fit.savedRamGb > 0 ? (' · Экономия RAM: <b>-' + fit.savedRamGb + ' GB</b>') : '') +
      '</div>' +
      '<div style="color:var(--text-soft);margin-top:3px">' + esc(fit.advice || '') + '</div>';

    const statsRow = document.getElementById('turboStatsRow');
    statsRow.innerHTML =
      '<span class="cloud-badge ' + (cfg.enabled ? 'ok' : '') + '">' + (cfg.enabled ? '⚡ Разгон АКТИВЕН' : 'Разгон выкл') + '</span>' +
      '<span class="cloud-badge">Ходов: ' + (st.acceleratedTurns || 0) + '</span>' +
      (st.compressionsCount > 0 ? '<span class="cloud-badge ok">Сжато: ' + st.compressionsCount + '× (-' + (st.tokensSavedTotal || 0) + ' ток.)</span>' : '') +
      (st.lastBenchmark ? '<span class="cloud-badge ok">Бенч: ' + st.lastBenchmark.genTokPerSec + ' т/с</span>' : '');

    // Render 8GB / 10B recommended models
    const recEl = document.getElementById('turboRecModelsList');
    recEl.innerHTML = '';
    for (const m of (t.recommendedModels || [])) {
      const row = document.createElement('div');
      row.className = 'cloud-node-card';
      row.style.gap = '4px';
      row.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px">' +
          '<div style="min-width:0">' +
            '<div style="font-size:12px;font-weight:700">' + esc(m.name) + '</div>' +
            '<div style="font-size:10.5px;color:var(--text-soft)">' + esc(m.badge) + ' · ' + esc(m.expectedTokSec7430u) + '</div>' +
          '</div>' +
          '<button class="btn btn-sm btn-primary" data-pull-id="' + esc(m.id) + '" style="white-space:nowrap">⬇️ Скачать</button>' +
        '</div>' +
        '<div style="font-size:10.5px;color:var(--text-muted)">' + esc(m.note) + '</div>';
      row.querySelector('[data-pull-id]').addEventListener('click', () => {
        closeDrawers();
        openPullModal();
        startPull(m.id);
      });
      recEl.appendChild(row);
    }

    // Render distributed GPU guides (Kaggle/Colab T4, llama.cpp RPC, MTP)
    const gEl = document.getElementById('turboGuidesList');
    gEl.innerHTML = '';
    for (const g of (t.distributedGuides || [])) {
      const card = document.createElement('details');
      card.className = 'cloud-node-card';
      card.innerHTML =
        '<summary style="cursor:pointer;font-size:11.5px;font-weight:700;list-style:none">' +
          esc(g.title) + ' <span class="cloud-badge ok" style="margin-left:4px">' + esc(g.speedup) + '</span>' +
        '</summary>' +
        '<div style="font-size:11px;color:var(--text-muted);margin-top:5px;line-height:1.45">' + esc(g.summary) + '</div>' +
        '<div style="font-size:10.5px;font-family:var(--mono);background:var(--surface-2);padding:6px 8px;border-radius:6px;margin-top:5px;white-space:pre-wrap;line-height:1.4">' +
          esc((g.steps || []).join('\\n')) +
        '</div>';
      gEl.appendChild(card);
    }
  }
  window.__renderLocalTurboUi = renderLocalTurboUi;

  async function saveLocalTurboConfig() {
    try {
      const r = await api('/api/turbo/config', {
        method: 'POST',
        body: {
          enabled: document.getElementById('turboEnabledChk').checked,
          acceleratorMode: document.getElementById('turboModeSel').value,
          usePhysicalCoresOnly: false,
          numThread: Number(document.getElementById('turboThreadsInp').value) || 4,
          maxLocalCtx: Number(document.getElementById('turboCtxInp').value) || 2048,
          kvCacheType: document.getElementById('turboKvSel').value,
          numBatch: Number(document.getElementById('turboBatchSel').value) || 256,
          enableVulkan: document.getElementById('turboVulkanChk').checked,
          unloadBeforeLoad: document.getElementById('turboUnloadChk').checked,
          privacyMasking: document.getElementById('turboPrivacyChk').checked,
          offloadHelpers: document.getElementById('turboOffloadHelpersChk').checked,
        },
      });
      if (r.turbo) { S.localTurbo = r.turbo; renderLocalTurboUi(); }
    } catch (err) { showTurboMsg('✗ ' + err.message, true); }
  }
  ['turboEnabledChk', 'turboModeSel', 'turboThreadsInp', 'turboCtxInp', 'turboKvSel', 'turboBatchSel', 'turboVulkanChk', 'turboUnloadChk', 'turboPrivacyChk', 'turboOffloadHelpersChk']
    .forEach((id) => document.getElementById(id).addEventListener('change', saveLocalTurboConfig));

  async function applyTurboPreset(preset, label) {
    try {
      const r = await api('/api/turbo/apply-preset', { method: 'POST', body: { preset } });
      if (r.turbo) { S.localTurbo = r.turbo; renderLocalTurboUi(); }
      showTurboMsg('✓ Применён профиль: ' + label + '!');
    } catch (err) { showTurboMsg('✗ ' + err.message, true); }
  }
  document.getElementById('btnTurboPreset8gb').addEventListener('click', () => applyTurboPreset('8gb_10b_extreme', '🔥 Экстрим 8GB RAM + 10B (физ. ядра + q4_0 KV + облачное сжатие)'));
  document.getElementById('btnTurboPresetDraft').addEventListener('click', () => applyTurboPreset('draft_refine_10b', '🚀 Спекулятивный черновик облака → проверка локальной моделью'));
  document.getElementById('btnTurboPresetLocal').addEventListener('click', () => applyTurboPreset('privacy_local', '🔒 Только локальный тюнинг (100% оффлайн)'));

  function renderTurboDiagnosis(diag) {
    const box = document.getElementById('turboDiagBox');
    if (!box || !diag) return;
    box.style.display = 'flex';
    const findings = diag.findings || [];
    const headerColor = diag.health === 'critical' ? 'var(--danger)' : diag.health === 'warn' ? '#eab308' : 'var(--accent)';
    const headerTxt = diag.health === 'critical'
      ? '🔴 Найдены критичные тормоза RAM/Swap'
      : diag.health === 'warn'
        ? '🟡 Есть резервы ускорения'
        : '🟢 Ollama работает в оптимальном Turbo-режиме!';
    const loadedTxt = (diag.runningModels || []).length
      ? (diag.runningModels || []).map((m) => m.name + ' (' + m.sizeGb + ' GB, VRAM: ' + m.vramGb + ' GB, ctx=' + (m.contextLength || '?') + ')').join(', ')
      : 'сейчас нет загруженных моделей в RAM';
    box.innerHTML =
      '<div class="cloud-node-card" style="border-color:' + headerColor + '">' +
        '<div style="font-size:11.5px;font-weight:700;color:' + headerColor + '">' + headerTxt + '</div>' +
        '<div style="font-size:10.5px;color:var(--text-muted);margin-top:3px">В RAM: ' + esc(loadedTxt) + ' · Свободно RAM: ' + (diag.hardware?.freeRamGb ?? '?') + ' / ' + (diag.hardware?.totalRamGb ?? '?') + ' GB</div>' +
        findings.map((f) =>
          '<div style="margin-top:5px;padding-top:5px;border-top:1px solid var(--border);font-size:10.5px;line-height:1.4">' +
            '<div style="font-weight:700">' + (f.severity === 'critical' ? '⛔ ' : f.severity === 'warn' ? '⚠️ ' : '💡 ') + esc(f.title) + '</div>' +
            '<div style="color:var(--text-muted)">' + esc(f.detail) + '</div>' +
          '</div>'
        ).join('') +
      '</div>';
  }

  document.getElementById('btnTurboFullBoost').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    showTurboMsg('⚡ Активирую ВСЕ ускорения: физ. ядра + compact tag + q4_0 KV + Flash Attention + NUM_PARALLEL=1 + AboveNormal CPU + перезапуск Ollama...');
    try {
      const r = await api('/api/turbo/full-boost', { method: 'POST', body: { persistToOs: true, restartOllama: true } });
      if (r.turbo) { S.localTurbo = r.turbo; renderLocalTurboUi(); }
      if (r.diagnosis) renderTurboDiagnosis(r.diagnosis);
      const rs = r.restart || {};
      const statusLine = rs.online
        ? '✅ ВСЕ ускорения активны! Ollama перезапущена и готова.'
        : '✓ Настройки применены (протокол: ' + (r.activeProtocol || 'tag') + ', ctx=' + (r.numCtx || '?') + ').';
      showTurboMsg(statusLine + '\\nСкрипт на будущее: ' + (r.applied?.batPath || ''));
    } catch (err) { showTurboMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btnTurboDiagnose').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      const r = await api('/api/turbo/diagnose', { method: 'GET' });
      if (r.turbo) { S.localTurbo = r.turbo; renderLocalTurboUi(); }
      if (r.diagnosis) renderTurboDiagnosis(r.diagnosis);
    } catch (err) { showTurboMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btnTurboApplyEnv').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    showTurboMsg('⚙️ Применяю переменные Ollama (Flash Attention + q4_0 KV + NUM_PARALLEL=1) и перезапускаю Ollama...');
    try {
      const r = await api('/api/turbo/apply-env', { method: 'POST', body: { persistToOs: true, restartOllama: true } });
      if (r.turbo) { S.localTurbo = r.turbo; renderLocalTurboUi(); }
      const ap = r.applied || {};
      const rs = r.restart || {};
      const lines = Object.entries(ap.env || {}).map(([k, v]) => k + '=' + v).join('\\n');
      const restartNote = rs.online
        ? '✅ Ollama перезапущена с Turbo-переменными и уже онлайн!'
        : (rs.restarted ? '⚠️ Ollama перезапущена (проверьте статус через пару секунд).' : (ap.restartHint || ''));
      showTurboMsg('✓ Переменные Ollama применены!\\n' + lines + '\\n\\n' + restartNote + '\\n\\nСкрипты:\\n• ' + (ap.batPath || '') + '\\n• ' + (ap.shPath || ''));
    } catch (err) { showTurboMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btnTurboCreateModelfile').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true; btn.textContent = 'Создание...';
    try {
      const r = await api('/api/turbo/create-modelfile', { method: 'POST', body: {} });
      if (r.models) { S.models = r.models; renderChrome(); }
      if (r.turbo) { S.localTurbo = r.turbo; renderLocalTurboUi(); }
      showTurboMsg('✓ Создана ускоренная модель: ' + (r.created?.model || ':turbo-8gb') + '!\\nВыберите её в списке моделей сверху.');
    } catch (err) { showTurboMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; btn.textContent = '🧬 Создать :turbo-8gb'; }
  });

  document.getElementById('btnTurboUnload').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      const r = await api('/api/turbo/unload-models', { method: 'POST', body: {} });
      if (r.turbo) { S.localTurbo = r.turbo; renderLocalTurboUi(); }
      showTurboMsg('🧹 Выгружено моделей: ' + (r.count || 0) + '. Свободно RAM: ' + (r.freeRamGb || '?') + ' GB.');
    } catch (err) { showTurboMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btnTurboBench').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true; btn.textContent = 'Замер...';
    showTurboMsg('📊 Идёт замер скорости локальной модели...');
    try {
      const r = await api('/api/turbo/benchmark', { method: 'POST', body: {} });
      if (r.turbo) { S.localTurbo = r.turbo; renderLocalTurboUi(); }
      const b = r.benchmark || {};
      showTurboMsg(
        '📊 Результат замера (' + (b.model || '') + '):\\n' +
        '• Генерация: ' + (b.genTokPerSec || 0) + ' ток/с\\n' +
        '• Prompt Eval: ' + (b.promptEvalTokPerSec || 0) + ' ток/с\\n' +
        '• Первый токен (TTFT): ' + (b.ttftMs || 0) + ' мс\\n' +
        '• Потоки / ctx / batch: ' + (b.appliedOptions?.num_thread || '?') + ' / ' + (b.appliedOptions?.num_ctx || '?') + ' / ' + (b.appliedOptions?.num_batch || '?') + '\\n' +
        '• RAM до → после: ' + (b.freeBeforeGb || '?') + ' → ' + (b.freeAfterGb || '?') + ' GB'
      );
    } catch (err) { showTurboMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; btn.textContent = '📊 Замер скорости'; }
  });

  // ===================== UNIVERSAL THIRD-PARTY API HUB CONTROLLER (v1.9.0) =====================
  function setApiSubPanel(sub) {
    document.getElementById('btnApiSubAi').classList.toggle('btn-primary', sub === 'ai');
    document.getElementById('btnApiSubRest').classList.toggle('btn-primary', sub === 'rest');
    document.getElementById('apiSubPanelAi').style.display = sub === 'ai' ? 'flex' : 'none';
    document.getElementById('apiSubPanelRest').style.display = sub === 'rest' ? 'flex' : 'none';
  }
  document.getElementById('btnApiSubAi').addEventListener('click', () => setApiSubPanel('ai'));
  document.getElementById('btnApiSubRest').addEventListener('click', () => { setApiSubPanel('rest'); refreshExternalApisStatus(); });

  function showExtAiMsg(text, isErr = false) {
    const el = document.getElementById('extAiMsg');
    if (!el) return;
    el.style.display = 'block';
    el.style.color = isErr ? 'var(--danger)' : 'var(--text)';
    el.textContent = text;
  }

  function showExtRestMsg(text, isErr = false) {
    const el = document.getElementById('extRestMsg');
    if (!el) return;
    el.style.display = 'block';
    el.style.color = isErr ? 'var(--danger)' : 'var(--text)';
    el.textContent = text;
  }

  function collectExtAiForm() {
    const authType = document.getElementById('extAiAuthSel').value;
    const authParam = document.getElementById('extAiAuthParamInp').value.trim();
    const rawExtra = document.getElementById('extAiExtraBodyInp').value.trim();
    let extraBody = null;
    if (rawExtra) {
      try { extraBody = JSON.parse(rawExtra); }
      catch { throw new Error('Некорректный JSON в поле доп. параметров тела.'); }
    }
    return {
      presetId: document.getElementById('extAiUrlInp').dataset.presetId || 'custom_openai',
      name: document.getElementById('extAiNameInp').value.trim() || 'Сторонний AI API',
      apiProtocol: document.getElementById('extAiProtoSel').value,
      authType,
      authHeaderName: authType === 'custom_header' ? authParam : '',
      authQueryParam: authType === 'query' ? authParam : '',
      apiVersion: document.getElementById('extAiApiVerInp').value.trim(),
      baseUrl: document.getElementById('extAiUrlInp').value.trim(),
      apiKey: document.getElementById('extAiKeyInp').value.trim(),
      model: document.getElementById('extAiModelInp').value.trim() || 'default',
      fallbackModels: document.getElementById('extAiFallbackInp').value.trim(),
      extraHeaders: document.getElementById('extAiHeadersInp').value.trim(),
      extraBody,
      supportsTools: document.getElementById('extAiToolsChk').checked,
      supportsVision: document.getElementById('extAiVisionChk').checked,
      supportsThinking: document.getElementById('extAiThinkChk').checked,
      enabled: true,
      priority: 5,
    };
  }

  function fillExtAiForm(p) {
    if (!p) return;
    document.getElementById('extAiNameInp').value = p.name || '';
    document.getElementById('extAiProtoSel').value = p.apiProtocol || 'openai';
    document.getElementById('extAiAuthSel').value = p.authType || 'auto';
    document.getElementById('extAiAuthParamInp').value = p.authHeaderName || p.authQueryParam || '';
    document.getElementById('extAiApiVerInp').value = p.apiVersion || '';
    const urlEl = document.getElementById('extAiUrlInp');
    urlEl.value = p.baseUrl || '';
    urlEl.dataset.presetId = p.presetId || p.id || 'custom_openai';
    if (p.apiKey !== undefined && p.apiKey !== '') document.getElementById('extAiKeyInp').value = p.apiKey;
    document.getElementById('extAiModelInp').value = p.model || p.defaultModel || '';
    document.getElementById('extAiFallbackInp').value = Array.isArray(p.defaultFallbackModels) ? p.defaultFallbackModels.join(', ') : '';
    if (p.extraHeaders && typeof p.extraHeaders === 'object') {
      document.getElementById('extAiHeadersInp').value = Object.entries(p.extraHeaders).map(([k, v]) => k + ': ' + v).join('\\n');
    }
    if (typeof p.supportsTools === 'boolean') document.getElementById('extAiToolsChk').checked = p.supportsTools;
    if (typeof p.supportsVision === 'boolean') document.getElementById('extAiVisionChk').checked = p.supportsVision;
    if (typeof p.supportsThinking === 'boolean') document.getElementById('extAiThinkChk').checked = p.supportsThinking;
  }

  document.querySelectorAll('[data-ai-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.aiTpl;
      const preset = (S.cloud?.presets || []).find((x) => x.id === id);
      if (preset) {
        fillExtAiForm(preset);
        showExtAiMsg('✓ Выбран шаблон: ' + preset.name + ' (' + (preset.apiProtocol || 'openai') + '). Вставьте API-ключ и нажмите «Подключить AI API».');
      }
    });
  });

  document.getElementById('btnExtAiParseSnippet').addEventListener('click', async () => {
    const raw = document.getElementById('extAiSnippetInp').value.trim();
    if (!raw) { showExtAiMsg('Вставьте cURL, URL или API-ключ выше.', true); return; }
    try {
      const r = await api('/api/cloud/parse-snippet', { method: 'POST', body: { input: raw } });
      fillExtAiForm(r.parsed);
      showExtAiMsg('✨ Распознано (' + r.parsed.detectedFrom + '): ' + r.parsed.name + ' · протокол ' + r.parsed.apiProtocol + ' · URL ' + r.parsed.baseUrl);
    } catch (err) { showExtAiMsg('✗ ' + err.message, true); }
  });

  document.getElementById('btnExtAiFetchModels').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      const f = collectExtAiForm();
      const r = await api('/api/cloud/models', { method: 'POST', body: f });
      const sel = document.getElementById('extAiModelPick');
      const list = Array.isArray(r.models) ? r.models : [];
      if (list.length > 0) {
        sel.innerHTML = list.map((m) => '<option value="' + esc(m) + '">' + esc(m) + '</option>').join('');
        sel.style.display = 'block';
        if (!document.getElementById('extAiModelInp').value.trim() || document.getElementById('extAiModelInp').value.trim() === 'default') {
          document.getElementById('extAiModelInp').value = list[0];
        }
        showExtAiMsg('✓ Загружено моделей: ' + list.length + (r.latencyMs ? ' (' + r.latencyMs + ' мс)' : '') + '. Выберите из списка ниже.');
      } else {
        showExtAiMsg('⚠️ Сервер ответил, но список моделей пуст — введите ID модели вручную.' + (r.error ? '\\n' + r.error : ''), true);
      }
    } catch (err) { showExtAiMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('extAiModelPick').addEventListener('change', (ev) => {
    if (ev.target.value) document.getElementById('extAiModelInp').value = ev.target.value;
  });

  document.getElementById('btnExtAiTest').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    showExtAiMsg('🧪 Проверяю соединение со сторонним AI API...');
    try {
      const f = collectExtAiForm();
      const r = await api('/api/cloud/models', { method: 'POST', body: f });
      if (r.ok) {
        showExtAiMsg('✅ Соединение успешно! Задержка: ' + (r.latencyMs || '?') + ' мс · Моделей: ' + (r.models?.length || 0));
      } else {
        showExtAiMsg('⚠️ Ответ сервера: ' + (r.error || 'Не удалось получить /models (возможно, шлюз поддерживает только POST чат — попробуйте сохранить и написать в чат).'), true);
      }
    } catch (err) { showExtAiMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btnExtAiSave').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      const f = collectExtAiForm();
      const r = await api('/api/cloud/node/save', { method: 'POST', body: f });
      if (r.cloud) S.cloud = r.cloud;
      if (document.getElementById('extAiActivateChk').checked && S.cloud?.mode === 'local_only') {
        const cfgR = await api('/api/cloud/config', { method: 'POST', body: { mode: 'turbo_failover' } });
        if (cfgR.cloud) S.cloud = cfgR.cloud;
        if (cfgR.activeModel !== undefined) S.activeModel = cfgR.activeModel;
      }
      renderCloudUi();
      renderChrome();
      showExtAiMsg('✅ Сторонний AI API «' + (r.node?.name || f.name) + '» подключён! [' + (r.node?.apiProtocol || f.apiProtocol) + '] · Модель: ' + (r.node?.model || f.model));
    } catch (err) { showExtAiMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btnExtAiExport').addEventListener('click', async () => {
    try {
      const r = await api('/api/cloud/export', { method: 'POST', body: { includeKeys: false } });
      const txt = JSON.stringify(r.exported, null, 2);
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(txt).catch(() => {});
      document.getElementById('extAiSnippetInp').value = txt;
      showExtAiMsg('📤 Конфиг экспортирован в поле выше и скопирован в буфер (ключи скрыты для безопасности).');
    } catch (err) { showExtAiMsg('✗ ' + err.message, true); }
  });

  document.getElementById('btnExtAiImport').addEventListener('click', async () => {
    const raw = document.getElementById('extAiSnippetInp').value.trim();
    if (!raw) { showExtAiMsg('Вставьте JSON со списком серверов в поле сверху и нажмите «Импорт JSON».', true); return; }
    try {
      const r = await api('/api/cloud/import', { method: 'POST', body: { json: raw } });
      if (r.cloud) S.cloud = r.cloud;
      renderCloudUi();
      renderChrome();
      showExtAiMsg('📥 Импортировано сторонних AI API: ' + (r.imported || 0));
    } catch (err) { showExtAiMsg('✗ ' + err.message, true); }
  });

  // --- External REST / HTTP APIs for Agent ---
  async function refreshExternalApisStatus() {
    try {
      const r = await api('/api/external-apis/status');
      if (r.externalApis) {
        S.externalApis = r.externalApis;
        renderExternalApisUi();
      }
    } catch {}
  }

  function fillExtRestForm(a) {
    if (!a) return;
    document.getElementById('extRestNameInp').value = a.name || '';
    document.getElementById('extRestIdInp').value = a.id && a.id !== 'custom_rest' ? a.id : '';
    document.getElementById('extRestUrlInp').value = a.baseUrl || '';
    document.getElementById('extRestDescInp').value = a.description || '';
    document.getElementById('extRestAuthSel').value = a.authType || 'none';
    document.getElementById('extRestAuthNameInp').value = a.authHeaderName || a.authQueryParam || '';
    document.getElementById('extRestKeyInp').value = a.apiKeyMasked || '';
    document.getElementById('extRestHeadersInp').value = a.headers
      ? Object.entries(a.headers).map(([k, v]) => k + ': ' + v).join('\\n')
      : '';
    if (Array.isArray(a.endpoints) && a.endpoints[0]) {
      document.getElementById('extRestTestMethod').value = a.endpoints[0].method || 'GET';
      document.getElementById('extRestTestPath').value = a.endpoints[0].path || '';
    }
  }

  function collectExtRestForm() {
    const authType = document.getElementById('extRestAuthSel').value;
    const authName = document.getElementById('extRestAuthNameInp').value.trim();
    return {
      id: document.getElementById('extRestIdInp').value.trim() || undefined,
      name: document.getElementById('extRestNameInp').value.trim(),
      baseUrl: document.getElementById('extRestUrlInp').value.trim(),
      description: document.getElementById('extRestDescInp').value.trim(),
      authType,
      authHeaderName: authType === 'header' ? (authName || 'X-API-Key') : '',
      authQueryParam: authType === 'query' ? (authName || 'api_key') : '',
      apiKey: document.getElementById('extRestKeyInp').value.trim(),
      headers: document.getElementById('extRestHeadersInp').value.trim(),
      enabled: true,
    };
  }

  function renderExternalApisUi() {
    const st = S.externalApis || { apis: [], templates: [], enabledCount: 0 };
    const cntEl = document.getElementById('extRestCnt');
    if (cntEl) cntEl.textContent = String((st.apis || []).length);
    const topLbl = document.getElementById('extApiTopLbl');
    if (topLbl) topLbl.textContent = st.enabledCount > 0 ? 'API (' + st.enabledCount + ')' : 'API';

    // Template chips
    const bar = document.getElementById('extRestTemplatesBar');
    if (bar && bar.childElementCount === 0 && Array.isArray(st.templates)) {
      for (const tpl of st.templates) {
        const b = document.createElement('button');
        b.className = 'btn btn-sm';
        b.textContent = (tpl.icon || '🔌') + ' ' + tpl.name.split(' ')[0];
        b.title = tpl.name + ' — ' + tpl.description;
        b.addEventListener('click', () => {
          fillExtRestForm(tpl);
          showExtRestMsg('✓ Шаблон «' + tpl.name + '» загружен. Укажите URL/токен и сохраните.');
        });
        bar.appendChild(b);
      }
    }

    // Saved external REST APIs list
    const list = document.getElementById('extRestList');
    if (!list) return;
    list.innerHTML = '';
    if (!st.apis || st.apis.length === 0) {
      list.innerHTML = '<div style="font-size:11px;color:var(--text-soft);padding:8px;text-align:center">Пока нет подключённых REST API. Выберите шаблон сверху (например CoinGecko или Telegram) и сохраните.</div>';
      return;
    }
    for (const a of st.apis) {
      const card = document.createElement('div');
      card.className = 'cloud-node-card';
      card.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px">' +
          '<div style="min-width:0">' +
            '<div style="font-size:12px;font-weight:700">' + esc(a.name) + ' <span class="cloud-badge">' + esc(a.id) + '</span> ' +
              (a.enabled ? '<span class="cloud-badge ok">ВКЛ</span>' : '<span class="cloud-badge">ВЫКЛ</span>') +
            '</div>' +
            '<div style="font-size:10.5px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(a.baseUrl) + ' · auth: ' + esc(a.authType) + (a.hasKey ? ' 🔑' : '') + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:4px">' +
            '<button class="btn btn-sm" data-ra="edit" title="Редактировать">✏️</button>' +
            '<button class="btn btn-sm" data-ra="toggle" title="Вкл/Выкл">' + (a.enabled ? '⏸' : '▶') + '</button>' +
            '<button class="btn btn-sm" data-ra="del" title="Удалить">🗑</button>' +
          '</div>' +
        '</div>' +
        (a.description ? '<div style="font-size:10.5px;color:var(--text-soft)">' + esc(a.description) + '</div>' : '');

      card.querySelector('[data-ra="edit"]').addEventListener('click', () => fillExtRestForm(a));
      card.querySelector('[data-ra="toggle"]').addEventListener('click', async () => {
        const r = await api('/api/external-apis/save', { method: 'POST', body: { id: a.id, enabled: !a.enabled } });
        if (r.externalApis) { S.externalApis = r.externalApis; renderExternalApisUi(); }
      });
      card.querySelector('[data-ra="del"]').addEventListener('click', async () => {
        const r = await api('/api/external-apis/delete', { method: 'POST', body: { id: a.id } });
        if (r.externalApis) { S.externalApis = r.externalApis; renderExternalApisUi(); }
      });
      list.appendChild(card);
    }
  }
  window.__renderExternalApisUi = renderExternalApisUi;

  document.getElementById('btnExtRestParseCurl').addEventListener('click', async () => {
    const raw = document.getElementById('extRestCurlInp').value.trim();
    if (!raw) return;
    try {
      const r = await api('/api/external-apis/parse-curl', { method: 'POST', body: { curl: raw } });
      const p = r.parsed;
      fillExtRestForm({
        name: p.name,
        baseUrl: p.baseUrl,
        authType: p.authType,
        authHeaderName: p.authHeaderName,
        authQueryParam: p.authQueryParam,
        headers: p.headers,
      });
      if (p.apiKey) document.getElementById('extRestKeyInp').value = p.apiKey;
      document.getElementById('extRestTestMethod').value = p.method || 'GET';
      document.getElementById('extRestTestPath').value = p.path || '';
      if (p.body) document.getElementById('extRestTestBody').value = p.body;
      showExtRestMsg('✨ Распознан cURL: ' + p.method + ' ' + p.baseUrl + p.path);
    } catch (err) { showExtRestMsg('✗ ' + err.message, true); }
  });

  document.getElementById('btnExtRestSave').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      const payload = collectExtRestForm();
      const r = await api('/api/external-apis/save', { method: 'POST', body: payload });
      if (r.externalApis) { S.externalApis = r.externalApis; renderExternalApisUi(); }
      showExtRestMsg('✅ Сохранён сторонний API «' + r.api.name + '» (id: ' + r.api.id + '). Агент теперь может вызывать его в чате!');
    } catch (err) { showExtRestMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btnExtRestClear').addEventListener('click', () => {
    ['extRestCurlInp', 'extRestNameInp', 'extRestIdInp', 'extRestUrlInp', 'extRestDescInp', 'extRestAuthNameInp', 'extRestKeyInp', 'extRestHeadersInp', 'extRestTestPath', 'extRestTestBody']
      .forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.getElementById('extRestAuthSel').value = 'none';
  });

  document.getElementById('btnExtRestTest').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    showExtRestMsg('🧪 Отправляю тестовый запрос...');
    try {
      const draft = collectExtRestForm();
      const method = document.getElementById('extRestTestMethod').value;
      const reqPath = document.getElementById('extRestTestPath').value.trim();
      const bodyRaw = document.getElementById('extRestTestBody').value.trim();
      const r = await api('/api/external-apis/test', {
        method: 'POST',
        body: { draft, method, path: reqPath, body: bodyRaw || undefined },
      });
      const res = r.result || {};
      const bodyPreview = res.json ? JSON.stringify(res.json, null, 2) : (res.text || '(пустой ответ)');
      showExtRestMsg(
        (res.ok ? '✅' : '⚠️') + ' HTTP ' + res.statusCode + ' (' + res.latencyMs + ' мс) ' + res.requestMethod + ' ' + res.displayUrl + '\\n\\n' + bodyPreview.slice(0, 2200),
        !res.ok
      );
    } catch (err) { showExtRestMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  // ===================== 3-TIER RESOURCE ALLOCATOR CONTROLLER (VRAM / RAM / SSD, v1.10.0) =====================
  let _resPlanTimer = null;

  function showResMsg(text, isErr = false) {
    const el = document.getElementById('resMsg');
    if (!el) return;
    el.style.display = 'block';
    el.style.color = isErr ? 'var(--danger)' : 'var(--text)';
    el.textContent = text;
  }

  function collectResourcesForm() {
    return {
      enabled: true,
      vramBudgetPct: Number(document.getElementById('resVramSlider').value),
      vramReserveMb: Number(document.getElementById('resVramReserveInp').value) || 512,
      mainGpu: Number(document.getElementById('resMainGpuSel').value) || 0,
      gpuLayersMode: document.getElementById('resGpuLayersModeSel').value || 'auto',
      manualGpuLayers: Number(document.getElementById('resManualLayersInp').value) || 0,
      enableVulkan: document.getElementById('resVulkanChk').checked,
      ramBudgetPct: Number(document.getElementById('resRamSlider').value),
      osRamReserveGb: Number(document.getElementById('resOsReserveInp').value) || 2.0,
      numBatch: Number(document.getElementById('resBatchSel').value) || 256,
      numThread: Number(document.getElementById('resThreadInp').value) || 4,
      useMlock: document.getElementById('resMlockChk').checked,
      ssdBudgetGb: Number(document.getElementById('resSsdSlider').value) || 8,
      ssdCacheDir: document.getElementById('resSsdDirInp').value.trim(),
      ssdModelsDir: document.getElementById('resSsdModelsDirInp').value.trim(),
      useMmap: document.getElementById('resMmapChk').checked,
      ssdContextOffload: document.getElementById('resSsdCtxChk').checked,
      kvCacheType: document.getElementById('resKvSel').value || 'q4_0',
      numParallel: Number(document.getElementById('resParallelSel').value) || 1,
      targetNumCtx: Number(document.getElementById('resCtxSlider').value) || 4096,
    };
  }

  function applyPlanToResourcesPreview(plan, st = null) {
    if (!plan) return;
    const t = plan.tiers;
    const ctx = plan.context;
    const perf = plan.performance;

    document.getElementById('resModelTitle').textContent =
      (plan.model?.name || 'Модель') + ' (' + (plan.model?.weightsGb || 0) + ' ГБ · ' + (plan.model?.totalLayers || 32) + ' слоёв)';
    document.getElementById('resSpeedBadge').textContent = '~' + (perf?.estimatedTokPerSec || 0) + ' ток/с';
    document.getElementById('resModeSummary').textContent = perf?.modeSummary || '';

    document.getElementById('resBarVram').style.width = (t.vram.layerPct || 0) + '%';
    document.getElementById('resBarRam').style.width = (t.ram.layerPct || 0) + '%';
    document.getElementById('resBarSsd').style.width = (t.ssd.layerPct || 0) + '%';

    document.getElementById('resStatVram').textContent = t.vram.layers + ' сл. (' + t.vram.usedGb + ' / ' + t.vram.budgetGb + ' ГБ)';
    document.getElementById('resStatRam').textContent = t.ram.layers + ' сл. (' + t.ram.usedGb + ' / ' + t.ram.budgetGb + ' ГБ)';
    document.getElementById('resStatSsd').textContent = t.ssd.layers + ' сл. (' + t.ssd.weightsSpillGb + ' ГБ mmap)';

    document.getElementById('resActiveCtxLbl').textContent = Number(ctx.targetNumCtx).toLocaleString('ru-RU') + ' ток.';
    document.getElementById('resCtxGainLbl').textContent =
      'Макс. безопасно: ' + Number(ctx.maxSafeNumCtx).toLocaleString('ru-RU') + ' (×' + ctx.activeContextMultiplier + ' к стоку)';
    document.getElementById('resEffCtxLbl').textContent = Number(ctx.effectiveContextTokens).toLocaleString('ru-RU') + ' ток.';
    document.getElementById('resKvSizeLbl').textContent = 'KV-кэш: ' + ctx.kvCacheGb + ' ГБ (' + ctx.kvCacheType + ')';

    document.getElementById('resCtxSliderVal').textContent = Number(ctx.targetNumCtx).toLocaleString('ru-RU') + ' ток.';
    document.getElementById('resVramVal').textContent = t.vram.budgetPct + '% (' + t.vram.budgetGb + ' ГБ)';
    document.getElementById('resVramSub').textContent =
      t.vram.label + ' · доступно ' + t.vram.availableGb + ' ГБ' + (t.vram.isUnified ? ' (общая память)' : '');
    document.getElementById('resRamVal').textContent = t.ram.budgetPct + '% (' + t.ram.budgetGb + ' ГБ)';
    document.getElementById('resRamSub').textContent =
      'Всего ' + t.ram.totalGb + ' ГБ · свободно ' + t.ram.freeGb + ' ГБ · резерв ОС ' + t.ram.osReserveGb + ' ГБ';
    document.getElementById('resSsdVal').textContent = t.ssd.budgetGb + ' ГБ';
    document.getElementById('resSsdSub').textContent =
      t.ssd.label + ' (' + t.ssd.kind + ') · свободно ' + t.ssd.freeGb + ' ГБ · ~' + t.ssd.readMbSec + ' МБ/с';

    const topLbl = document.getElementById('resTopLbl');
    if (topLbl) {
      const k = Math.round((ctx.targetNumCtx || 4096) / 1024);
      topLbl.textContent = (st?.enabled ? 'Память · ' + k + 'K' : 'Память');
    }

    const manRange = document.getElementById('resManualLayersInp');
    if (manRange && plan.model?.totalLayers) manRange.max = String(plan.model.totalLayers);

    const adv = document.getElementById('resAdviceBox');
    const lines = [];
    for (const w of (plan.warnings || [])) lines.push('⚠️ ' + w);
    for (const tip of (plan.tips || [])) lines.push('💡 ' + tip);
    if (lines.length > 0) {
      adv.style.display = 'block';
      adv.textContent = lines.join('\\n');
    } else {
      adv.style.display = 'none';
    }
  }

  function renderResourcesUi() {
    const st = S.resources;
    if (!st || !st.config) return;
    const c = st.config;

    document.getElementById('resVramSlider').value = String(c.vramBudgetPct ?? 85);
    document.getElementById('resVramReserveInp').value = String(c.vramReserveMb ?? 512);
    document.getElementById('resGpuLayersModeSel').value = c.gpuLayersMode || 'auto';
    document.getElementById('resManualLayersInp').value = String(c.manualGpuLayers ?? 32);
    document.getElementById('resManualLayersVal').textContent = String(c.manualGpuLayers ?? 32);
    document.getElementById('resManualLayersWrap').style.display = c.gpuLayersMode === 'manual' ? 'flex' : 'none';
    document.getElementById('resVulkanChk').checked = Boolean(c.enableVulkan);

    document.getElementById('resRamSlider').value = String(c.ramBudgetPct ?? 75);
    document.getElementById('resOsReserveInp').value = String(c.osRamReserveGb ?? 2.0);
    document.getElementById('resBatchSel').value = String(c.numBatch ?? 256);
    document.getElementById('resThreadInp').value = String(c.numThread ?? 4);
    document.getElementById('resMlockChk').checked = Boolean(c.useMlock);

    document.getElementById('resSsdSlider').value = String(c.ssdBudgetGb ?? 8);
    document.getElementById('resSsdDirInp').value = c.ssdCacheDir || '';
    document.getElementById('resSsdModelsDirInp').value = c.ssdModelsDir || '';
    document.getElementById('resMmapChk').checked = c.useMmap !== false;
    document.getElementById('resSsdCtxChk').checked = c.ssdContextOffload !== false;

    document.getElementById('resKvSel').value = c.kvCacheType || 'q4_0';
    document.getElementById('resParallelSel').value = String(c.numParallel ?? 1);
    document.getElementById('resCtxSlider').value = String(c.targetNumCtx ?? 4096);

    // Populate GPUs
    const gpuSel = document.getElementById('resMainGpuSel');
    const gpus = Array.isArray(st.gpus) && st.gpus.length > 0
      ? st.gpus
      : [{ index: 0, name: st.hardware?.gpuName || 'CPU / Авто', vramTotalMb: Math.round((st.hardware?.vramGb || 0) * 1024) }];
    gpuSel.innerHTML = gpus
      .map((g, i) => '<option value="' + i + '">' + esc(g.name) + (g.vramTotalMb ? ' (' + (g.vramTotalMb / 1024).toFixed(1) + ' ГБ)' : '') + '</option>')
      .join('');
    gpuSel.value = String(c.mainGpu || 0);

    // Populate SSD Drives
    const drvSel = document.getElementById('resDriveSel');
    const drives = Array.isArray(st.drives) ? st.drives : [];
    drvSel.innerHTML = drives
      .map((d) => '<option value="' + esc(d.mount) + '">' + esc(d.label) + ' · ' + esc(d.kind) + ' (' + d.freeGb + ' ГБ свободно)</option>')
      .join('');

    // Active preset highlight
    document.querySelectorAll('[data-res-preset]').forEach((b) => {
      b.classList.toggle('btn-primary', b.dataset.resPreset === c.presetId && st.enabled);
    });

    // SSD Context stats
    const disk = st.ssdContext?.disk || {};
    const sess = st.ssdContext?.session || {};
    document.getElementById('resSsdStats').textContent =
      'Архив SSD: ' + (sess.chunks || 0) + ' фрагм. в чате · всего ' + (disk.totalChunks || 0) + ' (' + (disk.totalTokens || 0) + ' ток., ' + (disk.usedMb || 0) + ' МБ)';

    applyPlanToResourcesPreview(st.plan, st);
  }
  window.__renderResourcesUi = renderResourcesUi;

  async function refreshResourcesStatus() {
    try {
      const r = await api('/api/resources/status');
      if (r.resources) {
        S.resources = r.resources;
        renderResourcesUi();
      }
    } catch {}
  }

  function scheduleResourcesPreview() {
    clearTimeout(_resPlanTimer);
    _resPlanTimer = setTimeout(async () => {
      try {
        const draft = collectResourcesForm();
        const r = await api('/api/resources/plan', { method: 'POST', body: { config: draft } });
        if (r.plan) applyPlanToResourcesPreview(r.plan, S.resources);
      } catch {}
    }, 90);
  }

  function openResourcesDrawer() {
    const isOpen = document.getElementById('drawerResources').classList.contains('open');
    closeDrawers();
    if (!isOpen) {
      document.getElementById('drawerResources').classList.add('open');
      document.getElementById('drawerBackdrop').classList.add('show');
      document.getElementById('btnDrawerResources').classList.add('active');
      refreshResourcesStatus();
    }
  }

  document.getElementById('btnDrawerResources').addEventListener('click', openResourcesDrawer);
  document.getElementById('dlResources').addEventListener('click', () => { closeDrawers(); openResourcesDrawer(); });
  document.getElementById('monOpenResourcesBtn').addEventListener('click', () => { closeDrawers(); openResourcesDrawer(); });
  document.getElementById('resRefreshBtn').addEventListener('click', refreshResourcesStatus);

  [
    'resVramSlider', 'resVramReserveInp', 'resMainGpuSel', 'resGpuLayersModeSel', 'resManualLayersInp', 'resVulkanChk',
    'resRamSlider', 'resOsReserveInp', 'resBatchSel', 'resThreadInp', 'resMlockChk',
    'resSsdSlider', 'resMmapChk', 'resSsdCtxChk', 'resKvSel', 'resParallelSel', 'resCtxSlider',
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      if (id === 'resManualLayersInp') {
        document.getElementById('resManualLayersVal').textContent = el.value;
      }
      if (id === 'resGpuLayersModeSel') {
        document.getElementById('resManualLayersWrap').style.display = el.value === 'manual' ? 'flex' : 'none';
      }
      scheduleResourcesPreview();
    });
    el.addEventListener('change', scheduleResourcesPreview);
  });

  document.getElementById('resDriveSel').addEventListener('change', (ev) => {
    const m = ev.target.value;
    if (!m) return;
    const sep = m.includes('\\\\') ? '\\\\' : '/';
    const clean = m.endsWith(sep) ? m : m + sep;
    document.getElementById('resSsdDirInp').value = clean + 'OllamaCodeCache';
    scheduleResourcesPreview();
  });

  document.getElementById('btnResMaxSafeCtx').addEventListener('click', async () => {
    try {
      const draft = collectResourcesForm();
      const r = await api('/api/resources/plan', { method: 'POST', body: { config: draft } });
      if (r.plan?.context?.maxSafeNumCtx) {
        document.getElementById('resCtxSlider').value = String(r.plan.context.maxSafeNumCtx);
        scheduleResourcesPreview();
        showResMsg('✨ Выставлен максимальный безопасный контекст: ' + r.plan.context.maxSafeNumCtx.toLocaleString('ru-RU') + ' токенов!');
      }
    } catch (err) { showResMsg('✗ ' + err.message, true); }
  });

  document.querySelectorAll('[data-res-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pid = btn.dataset.resPreset;
      try {
        const r = await api('/api/resources/preset', { method: 'POST', body: { presetId: pid } });
        if (r.resources) { S.resources = r.resources; renderResourcesUi(); }
        if (r.contextUsage) { S.contextUsage = r.contextUsage; renderChrome(); }
        showResMsg('✅ Применён пресет «' + btn.textContent.trim() + '» · Контекст: ' + (r.numCtx || '?') + ' ток.');
      } catch (err) { showResMsg('✗ ' + err.message, true); }
    });
  });

  document.getElementById('btnResSave').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    try {
      const payload = collectResourcesForm();
      const r = await api('/api/resources/config', { method: 'POST', body: payload });
      if (r.resources) { S.resources = r.resources; renderResourcesUi(); }
      if (r.contextUsage) { S.contextUsage = r.contextUsage; renderChrome(); }
      showResMsg(
        '✅ Распределение сохранено!\\n' +
        '• Режим: ' + (r.resources?.plan?.performance?.modeSummary || '') + '\\n' +
        '• Активный num_ctx: ' + (r.numCtx || payload.targetNumCtx) + ' ток. (+SSD архив до ' + (r.resources?.plan?.context?.effectiveContextTokens || 0) + ' ток.)'
      );
    } catch (err) { showResMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btnResApplyRestart').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    showResMsg('🚀 Применяю VRAM / RAM / SSD переменные и перезапускаю Ollama...');
    try {
      const payload = collectResourcesForm();
      const r = await api('/api/resources/apply', {
        method: 'POST',
        body: { config: payload, persistToOs: true, restartOllama: true },
      });
      if (r.resources) { S.resources = r.resources; renderResourcesUi(); }
      if (r.contextUsage) { S.contextUsage = r.contextUsage; renderChrome(); }
      const envKeys = Object.entries(r.applied?.env || {}).map(([k, v]) => k + '=' + v).join(', ');
      showResMsg(
        '✅ Параметры применены в Ollama!' + (r.restart?.online ? ' (сервер перезапущен и онлайн)' : '') + '\\n' +
        '• Контекст: ' + (r.numCtx || payload.targetNumCtx) + ' ток.\\n' +
        '• Env: ' + envKeys
      );
    } catch (err) { showResMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btnResSsdBench').addEventListener('click', async (ev) => {
    const btn = ev.currentTarget;
    btn.disabled = true;
    showResMsg('⏱️ Замеряю реальную скорость чтения/записи SSD...');
    try {
      const r = await api('/api/resources/ssd-benchmark', { method: 'POST', body: { sizeMb: 16 } });
      if (r.resources) { S.resources = r.resources; renderResourcesUi(); }
      const b = r.benchmark || {};
      showResMsg(
        '💿 Скорость диска (' + (b.tier || 'SSD') + '):\\n' +
        '• Чтение: ' + b.readMbSec + ' МБ/с · Запись: ' + b.writeMbSec + ' МБ/с\\n' +
        '• Прогноз скорости модели обновлён с учётом реальной скорости SSD.'
      );
    } catch (err) { showResMsg('✗ ' + err.message, true); }
    finally { btn.disabled = false; }
  });

  document.getElementById('btnResSsdClear').addEventListener('click', async () => {
    try {
      const r = await api('/api/resources/ssd-clear', { method: 'POST', body: {} });
      if (r.resources) { S.resources = r.resources; renderResourcesUi(); }
      showResMsg('🧹 SSD-архив контекста очищен (удалено файлов: ' + (r.cleared?.removed || 0) + ').');
    } catch (err) { showResMsg('✗ ' + err.message, true); }
  });

  // Global keyboard shortcuts (Ctrl+K palette, Alt+V Jarvis HUD, Space inside Jarvis HUD)
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
    if (e.altKey && e.key.toLowerCase() === 'v') {
      e.preventDefault();
      if (J.hudOpen) closeJarvisHud(); else openJarvisHud(true);
    }
    if (J.hudOpen && e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
      e.preventDefault();
      onJarvisOrbAction();
    }
    if (e.key === 'Escape') {
      if (J.hudOpen) closeJarvisHud();
      document.getElementById('paletteModal').classList.remove('show');
      document.getElementById('arenaModal').classList.remove('show');
      document.getElementById('artifactModal').classList.remove('show');
      closeAllPopovers();
      closeDrawers();
    }
  });

  // Boot!
  loadState(true);
})();
</script>
</body>
</html>`;
}
