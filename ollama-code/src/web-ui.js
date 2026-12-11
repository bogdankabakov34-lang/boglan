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
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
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
    --success: #16a34a;
    --success-bg: rgba(22, 163, 74, 0.12);
    --warning: #ca8a04;
    --warning-bg: rgba(202, 138, 4, 0.12);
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
  .btn-primary { background: var(--send-ready-bg); color: var(--send-ready-fg); border-color: transparent; font-weight: 600; }
  .btn-primary:hover { filter: brightness(0.92); background: var(--send-ready-bg); }
  .btn-danger { background: var(--danger-bg); color: var(--danger); border-color: rgba(248,113,113,0.4); }
  .btn-success { background: var(--success-bg); color: var(--success); border-color: rgba(74,222,128,0.4); }
  .btn-sm { padding: 4px 8px; font-size: 11.5px; border-radius: 7px; }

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
</style>
</head>
<body>
<div class="shell">
  <!-- TOP TITLE & TABS BAR (OpenCode Desktop style) -->
  <header class="topbar">
    <div class="tb-left">
      <button class="tb-icon" id="btnDrawerLeft" title="Меню и сессии (≡)">
        <svg viewBox="0 0 24 24"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>
      </button>
      <button class="tb-icon" id="btnDrawerFiles" title="Файлы и папки компьютера (⊞)">
        <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/><path d="M17.5 14v7M14 17.5h7"/></svg>
      </button>
      <button class="tb-icon" id="btnDrawerBrowser" title="Управление браузером и сайтами (🌐)">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>
      </button>
      <button class="tb-icon" id="btnPalette" title="Быстрый поиск и команды (Ctrl+K)">
        <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.5" y2="16.5"/></svg>
      </button>

      <div class="tabs" id="tabsBar"></div>

      <button class="tb-icon" id="btnNewTab" title="Новая сессия (+)">
        <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      </button>
    </div>

    <div class="tb-right">
      <!-- LIVE REAL-TIME TOKEN SPEED HUD -->
      <div class="speed-pill" id="speedPill" title="Скорость генерации в реальном времени (ток/с)">
        <span class="speed-dot"></span>
        <span class="speed-num" id="hudSpeed">0.0 ток/с</span>
        <svg class="spark" viewBox="0 0 42 15" preserveAspectRatio="none">
          <polyline id="hudSpark" fill="none" stroke="var(--success)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="0,13 42,13"/>
        </svg>
        <span class="sp-tok" id="hudTokens">0 ток.</span>
      </div>

      <button class="tb-pill-btn" id="btnUndoTop" style="display:none" title="Откатить последнее изменение файла">
        <span>↩</span><span class="lbl" id="undoTopLbl">Откат</span>
      </button>

      <button class="tb-pill-btn" id="btnPermTop" title="Настроить уровень доступа к компьютеру">
        <span id="permTopDot" style="color:var(--success)">●</span>
        <span class="lbl" id="permTopLbl">Полный доступ</span>
      </button>

      <button class="tb-icon" id="btnThemeTop" title="Переключить тему (Тёмная / Светлая)">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
      </button>

      <button class="pull-circle" id="btnPullTop" title="Скачать модели Ollama (включая Vision для фото)">
        <svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="17"/><polyline points="7 12 12 17 17 12"/></svg>
      </button>
    </div>
  </header>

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
            <button class="send-sq" id="btnSend" title="Отправить (Enter)">
              <svg id="sendIcon" viewBox="0 0 24 24"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="6 11 12 5 18 11"/></svg>
            </button>
          </div>
        </div>

        <!-- Bottom Meta Line (Model Dropdown on Left, Workspace Path on Right — Exact OpenCode Desktop!) -->
        <div class="composer-footer">
          <button class="model-trigger" id="btnModelTrigger" title="Сменить модель Ollama и настройки">
            <span class="model-badge-sq" id="modelSq">M</span>
            <span id="modelNameFoot">Поиск моделей...</span>
            <span style="font-size:10px;opacity:.7">⌄</span>
          </button>
          <button class="path-trigger" id="btnPathTrigger" title="Нажмите, чтобы сменить рабочую папку или открыть проводник">...</button>
        </div>
      </div>
    </div>
  </main>
</div>

<!-- DRAWER BACKDROP -->
<div class="drawer-backdrop" id="drawerBackdrop"></div>

<!-- LEFT DRAWER (≡ Sessions, Settings, Speed Benchmark, Undo) -->
<aside class="drawer left" id="drawerLeft">
  <div class="drawer-head">
    <span>OllamaCode <span style="color:var(--text-soft);font-weight:400;font-size:12px">v<span id="verSpan"></span></span></span>
    <button class="tb-icon" id="closeLeft">✕</button>
  </div>
  <div class="drawer-body">
    <button class="btn btn-primary" id="dlNewSession">+ Новая сессия</button>

    <div class="section-lbl"><span>Сессии</span></div>
    <div id="drawerSessionList" style="display:flex;flex-direction:column;gap:3px"></div>

    <div class="pop-div"></div>
    <div class="section-lbl"><span>Управление и скорость</span></div>
    <button class="btn" id="dlBench">⚡ Тест скорости модели (Консоль vs Агент)</button>
    <button class="btn" id="dlBrowser">🌐 Управление браузером</button>
    <button class="btn" id="dlPull">↓ Скачать модель Ollama / Vision</button>
    <button class="btn" id="dlPerm">🛡 Права доступа к компьютеру</button>
    <button class="btn" id="dlRefresh">↻ Переподключиться к Ollama</button>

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
    <label style="font-size:12.5px;color:var(--text-muted);display:flex;align-items:center;gap:7px;cursor:pointer">
      <input type="checkbox" id="setThink" /> Включить размышления (для qwen3 / deepseek-r1)
    </label>

    <div class="pop-div"></div>
    <div class="section-lbl">
      <span>История правок (Undo)</span>
      <button class="btn btn-sm" id="dlUndoBtn" disabled>↩ Откатить</button>
    </div>
    <div id="drawerUndoList" style="font-size:12px;color:var(--text-muted);display:flex;flex-direction:column;gap:4px"></div>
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

<!-- PULL MODELS MODAL (↓ button) -->
<div class="modal-bg" id="pullModal">
  <div class="modal">
    <h2>Скачать локальную модель Ollama</h2>
    <p>Модели 3B–8B работают быстро даже на обычном ПК. Модели со значком «👁 Фото» понимают изображения и скриншоты.</p>
    <div id="recModelsList" style="display:flex;flex-direction:column;gap:7px"></div>
    <div style="display:flex;gap:7px">
      <input class="input" id="pullCustomInp" placeholder="Другая модель (напр.: gemma3:4b, qwen2.5-coder:7b)" />
      <button class="btn btn-primary" id="btnPullCustom">Скачать</button>
    </div>
    <div id="pullProgWrap" style="display:none;flex-direction:column;gap:5px">
      <div style="font-size:12px;color:var(--text-muted)" id="pullProgTxt">Загрузка...</div>
      <div class="progress-track"><div class="progress-fill" id="pullProgBar"></div></div>
    </div>
    <div style="display:flex;justify-content:flex-end">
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
<div class="modal-bg lightbox" id="lightboxModal">
  <img id="lightboxImg" src="" alt="" />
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
    activeModel: null,
    permissionMode: 'full-computer',
    permissionConfirmed: false,
    workspaceDir: '',
    systemPaths: {},
    protocol: 'auto',
    numCtx: 8192,
    think: false,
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

  // --- Theme ---
  const applyTheme = (t) => {
    document.documentElement.setAttribute('data-theme', t);
    localStorage.setItem('oc_theme_v2', t);
  };
  applyTheme(localStorage.getItem('oc_theme_v2') || 'dark');
  document.getElementById('btnThemeTop').addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });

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

  function renderMd(raw) {
    if (!raw) return '';
    const blocks = [];
    let text = String(raw).replace(/\\r\\n/g, '\\n');
    text = text.replace(/\`\`\`([a-zA-Z0-9_+-]*)\\n([\\s\\S]*?)(?:\`\`\`|$)/g, (_, lang, code) => {
      const i = blocks.length;
      const id = 'c_' + Math.random().toString(36).slice(2, 9);
      blocks.push(
        '<div class="code-block">' +
          '<div class="code-head"><span>' + esc((lang || 'text').trim()) + '</span>' +
          '<button class="code-copy" data-copy="' + id + '">Копировать</button></div>' +
          '<pre id="' + id + '">' + esc(code.replace(/\\n$/, '')) + '</pre>' +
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
        .replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*])\\*([^*\\n]+)\\*(?!\\*)/g, '$1<em>$2</em>');

    for (const line of lines) {
      const bm = line.match(/^\\x00B(\\d+)\\x00$/);
      if (bm) { closeL(); out.push(blocks[Number(bm[1])]); continue; }
      if (!line.trim()) { closeL(); continue; }
      const hm = line.match(/^(#{1,3})\\s+(.*)$/);
      if (hm) { closeL(); out.push('<h' + hm[1].length + '>' + inl(hm[2]) + '</h' + hm[1].length + '>'); continue; }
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

  document.addEventListener('click', (e) => {
    const cp = e.target.closest('.code-copy');
    if (cp) {
      const pre = document.getElementById(cp.dataset.copy);
      if (pre) {
        navigator.clipboard?.writeText(pre.textContent || '').then(() => {
          cp.textContent = '✓ Скопировано';
          setTimeout(() => { cp.textContent = 'Копировать'; }, 1300);
        }).catch(() => {});
      }
    }
  });

  // --- Live Speed HUD ---
  function setSpeedHud({ tokPerSec = 0, tokens = 0, live = false, reset = false }) {
    const pill = document.getElementById('speedPill');
    pill.classList.toggle('live', live);
    pill.classList.toggle('offline', !S.connected);
    document.getElementById('hudSpeed').textContent = (Number(tokPerSec) || 0).toFixed(1) + ' ток/с';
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
    ['slashPop', 'atPop', 'plusPop', 'modelPop'].forEach((id) => document.getElementById(id).classList.remove('show'));
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.popover') && !e.target.closest('#btnPlus') && !e.target.closest('#btnModelTrigger')) {
      closeAllPopovers();
    }
  });

  const closeDrawers = () => {
    document.getElementById('drawerLeft').classList.remove('open');
    document.getElementById('drawerFiles').classList.remove('open');
    document.getElementById('drawerBrowser').classList.remove('open');
    document.getElementById('drawerBackdrop').classList.remove('show');
    document.getElementById('btnDrawerLeft').classList.remove('active');
    document.getElementById('btnDrawerFiles').classList.remove('active');
    document.getElementById('btnDrawerBrowser').classList.remove('active');
  };
  document.getElementById('drawerBackdrop').addEventListener('click', closeDrawers);
  document.getElementById('closeLeft').addEventListener('click', closeDrawers);
  document.getElementById('closeFiles').addEventListener('click', closeDrawers);
  document.getElementById('closeBrowser').addEventListener('click', closeDrawers);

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

    // Drawer session list
    const dList = document.getElementById('drawerSessionList');
    dList.innerHTML = '';
    for (const s of S.sessions) {
      const row = document.createElement('button');
      row.className = 'pop-item' + (s.id === S.activeSessionId ? ' sel' : '');
      row.innerHTML = '<span>✎ ' + esc(s.title) + '</span><span class="pop-sub">' + (s.messageCount || 0) + ' сообщ.</span>';
      row.addEventListener('click', () => { selectSession(s.id); closeDrawers(); });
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
    S.activeModel = s.activeModel;
    S.permissionMode = s.permissionMode;
    S.permissionConfirmed = s.permissionConfirmed;
    S.workspaceDir = s.workspaceDir;
    S.systemPaths = s.systemPaths || {};
    S.protocol = s.protocol || 'auto';
    S.numCtx = s.numCtx || 8192;
    S.think = Boolean(s.think);
    S.undoCount = s.undoCount || 0;
    S.undoHistory = s.undoHistory || [];
    S.sessions = s.sessions || [];
    S.activeSessionId = s.activeSessionId;
    S.activeMessages = s.activeMessages || [];
    S.browser = s.browser || { running: false };

    renderChrome();
    renderTabs();
    renderAllMessages();
    updateVisionBar();
    setSpeedHud({ tokPerSec: 0, tokens: 0, live: false });

    if (checkPerm && !S.permissionConfirmed) {
      openPermModal();
    }
  }

  function renderChrome() {
    document.getElementById('btnDrawerBrowser').classList.toggle('has-live', Boolean(S.browser?.running));
    // Bottom-left model badge
    const mName = !S.connected
      ? 'Ollama не запущена'
      : S.activeModel
        ? S.activeModel.name
        : 'Выбрать модель';
    document.getElementById('modelNameFoot').textContent = mName;
    document.getElementById('modelSq').textContent = S.activeModel ? S.activeModel.name[0].toUpperCase() : '!';

    // Bottom-right clickable workspace path
    document.getElementById('btnPathTrigger').textContent = S.workspaceDir || '';
    document.getElementById('btnPathTrigger').title = S.workspaceDir || '';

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
    const cs = document.getElementById('setCtx');
    if ([...cs.options].some((o) => Number(o.value) === S.numCtx)) cs.value = String(S.numCtx);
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
    dlBtn.innerHTML = '<span>↓ Скачать новую модель / Vision</span><span class="pop-sub">Ollama</span>';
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
      }, patch),
    });
    document.getElementById('composerStatus').textContent = '';
    await loadState(false);
  }
  document.getElementById('setProto').addEventListener('change', () => switchModel());
  document.getElementById('setCtx').addEventListener('change', () => switchModel());
  document.getElementById('setThink').addEventListener('change', () => switchModel());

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
  function openLightbox(src) {
    document.getElementById('lightboxImg').src = src;
    document.getElementById('lightboxModal').classList.add('show');
  }
  document.getElementById('lightboxModal').addEventListener('click', () => document.getElementById('lightboxModal').classList.remove('show'));

  // --- Messages Rendering (for both live streaming & tab switching!) ---
  function scrollBottom() {
    const sc = document.getElementById('chatScroll');
    sc.scrollTop = sc.scrollHeight;
  }

  function buildToolCardEl(call, preview, result) {
    const icons = {
      create_folder: '📁', write_file: '📄', edit_file: '✏️', move_file: '➜',
      copy_file: '❐', delete_file: '🗑', read_file: '📖', list_files: '📂',
      search_files: '🔎', run_command: '💻', browser: '🌐',
    };
    const names = {
      create_folder: 'Папка создана', write_file: 'Файл записан', edit_file: 'Файл изменён',
      move_file: 'Перемещено', copy_file: 'Скопировано', delete_file: 'Удалено',
      read_file: 'Прочитан файл', list_files: 'Список файлов', search_files: 'Поиск', run_command: 'Команда ПК',
      browser: 'Браузер',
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
    const brSub = result.browserAction || call.arguments?.action || '';
    const icon = isBr ? (brActionIcons[brSub] || '🌐') : (icons[call.name] || '🛠');
    const title = isBr ? (preview?.summary || result.displayPath || 'Браузер') : (names[call.name] || call.name);
    const badge = isBr ? ('browser:' + (brSub || 'act')) : call.name;
    const p = isBr
      ? (result.browserUrl || preview?.url || result.fullPath || '')
      : (result.fullPath || preview?.targetPath || preview?.displayPath || '');
    const out = call.name === 'run_command' ? (result.output || '') : String(result.output || '').split('\\n')[0];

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

  function renderUserMessageEl(m) {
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
    wrap.innerHTML = '<div class="msg-body">' + attHtml + (m.text ? esc(m.text) : '<span style="color:var(--text-muted)">(прикреплённые файлы)</span>') + '</div>';
    wrap.querySelectorAll('[data-lb]').forEach((el) => el.addEventListener('click', () => openLightbox(el.dataset.lb)));
    return wrap;
  }

  function createAssistantMessageEl(modelName) {
    const wrap = document.createElement('div');
    wrap.className = 'msg assistant';
    wrap.innerHTML =
      '<div class="msg-meta"><span style="color:var(--accent)">◆</span> <span>' + esc(modelName || 'OllamaCode') + '</span></div>' +
      '<div class="msg-body">' +
        '<details class="think-box" style="display:none"><summary>Размышления модели</summary><pre class="t-pre"></pre></details>' +
        '<div class="md"></div>' +
        '<div class="tool-list"></div>' +
        '<div class="n-list"></div>' +
        '<div class="msg-stats"></div>' +
      '</div>';
    return {
      wrap,
      thinkBox: wrap.querySelector('.think-box'),
      thinkPre: wrap.querySelector('.t-pre'),
      md: wrap.querySelector('.md'),
      tools: wrap.querySelector('.tool-list'),
      notices: wrap.querySelector('.n-list'),
      stats: wrap.querySelector('.msg-stats'),
      rawText: '',
      rawThink: '',
    };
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

    for (const m of S.activeMessages) {
      if (m.role === 'user') {
        inner.appendChild(renderUserMessageEl(m));
      } else {
        const a = createAssistantMessageEl(m.model);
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
    { cmd: '/new', desc: 'Новая сессия чата', run: () => createNewSession() },
    { cmd: '/browser', desc: 'Открыть панель управления браузером (🌐)', run: () => openBrowserDrawer() },
    { cmd: '/files', desc: 'Открыть проводник файлов ПК', run: () => openFileExplorer(S.workspaceDir) },
    { cmd: '/attach', desc: 'Прикрепить фото или любые файлы', run: () => fileInput.click() },
    { cmd: '/model', desc: 'Выбрать модель Ollama', run: () => openModelPopover() },
    { cmd: '/pull', desc: 'Скачать новую модель / Vision', run: () => openPullModal() },
    { cmd: '/perm', desc: 'Настроить доступ к компьютеру', run: () => openPermModal() },
    { cmd: '/bench', desc: 'Запустить тест скорости модели', run: () => runBenchmark() },
    { cmd: '/undo', desc: 'Откатить последнее изменение', run: () => runUndo() },
    { cmd: '/clear', desc: 'Очистить текущую сессию', run: () => clearCurrentSession() },
    { cmd: '/theme', desc: 'Переключить Тёмную / Светлую тему', run: () => document.getElementById('btnThemeTop').click() },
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

  async function sendMessage(overrideText = null) {
    if (S.isStreaming) {
      await api('/api/abort', { method: 'POST' }).catch(() => {});
      return;
    }
    closeAllPopovers();
    const raw = (overrideText !== null ? overrideText : msgInput.value).trim();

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
    inner.appendChild(renderUserMessageEl({ text: raw, attachments: atts }));
    const a = createAssistantMessageEl(S.activeModel?.name || 'OllamaCode');
    a.stats.innerHTML = '<span class="sp-hi">⚡ Подготовка...</span>';
    inner.appendChild(a.wrap);
    scrollBottom();

    setStreaming(true);
    setSpeedHud({ tokPerSec: 0, tokens: 0, live: true, reset: true });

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
          setSpeedHud({ tokPerSec: d.tokPerSec, tokens: d.tokens, live: d.phase !== 'done' });
          a.stats.innerHTML =
            '<span class="sp-hi">⚡ ' + (Number(d.tokPerSec) || 0).toFixed(1) + ' ток/с</span>' +
            ' <span>·</span> ' + (d.tokens || 0) + ' ток.' +
            ' <span>·</span> ' + ((d.elapsedMs || 0) / 1000).toFixed(1) + 'с' +
            (d.ttftMs ? ' <span>·</span> TTFT ' + d.ttftMs + 'мс' : '');
        } else if (ev === 'thinking') {
          a.thinkBox.style.display = 'block';
          a.rawThink += d.chunk || '';
          a.thinkPre.textContent = a.rawThink;
          scrollBottom();
        } else if (ev === 'text') {
          a.rawText += d.chunk || '';
          schedMd();
        } else if (ev === 'tool_start') {
          document.getElementById('composerStatus').textContent = 'Выполняю ' + (d.tag || 'действие') + '...';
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
        } else if (ev === 'permission_request') {
          openApprovalModal(d);
        } else if (ev === 'done') {
          paintMd();
          const m = d.metrics || {};
          setSpeedHud({ tokPerSec: m.tokPerSec || 0, tokens: m.evalCount || 0, live: false });
          if (Array.isArray(d.sessions)) { S.sessions = d.sessions; renderTabs(); }
          if (d.browser) {
            S.browser = d.browser;
            document.getElementById('btnDrawerBrowser').classList.toggle('has-live', Boolean(d.browser.running));
            if (document.getElementById('drawerBrowser').classList.contains('open')) loadBrowserStatus();
          }
          if (typeof d.undoCount === 'number') { S.undoCount = d.undoCount; renderChrome(); }
          const parts = [
            '<span class="sp-hi">⚡ ' + (Number(m.tokPerSec) || 0).toFixed(1) + ' ток/с</span>',
            (m.evalCount || 0) + ' ток.',
            'TTFT ' + (m.ttftMs || 0) + 'мс',
          ];
          if (typeof m.kvCachePct === 'number') parts.push('KV-кэш ~' + m.kvCachePct + '%');
          a.stats.innerHTML = parts.join(' <span>·</span> ');
        } else if (ev === 'error') {
          const n = document.createElement('div');
          n.className = 'notice-row error'; n.textContent = '✗ ' + (d.message || 'Ошибка');
          a.notices.appendChild(n);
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

  // --- Pull Model Modal ---
  function openPullModal() {
    const list = document.getElementById('recModelsList');
    list.innerHTML = '';
    for (const r of S.recommendedModels) {
      const row = document.createElement('div');
      row.className = 'perm-card';
      row.style.cursor = 'default';
      row.innerHTML =
        '<div style="flex:1">' +
          '<div class="perm-t">' + esc(r.name) + ' <span class="pill blue">' + esc(r.params) + '</span> <span class="pill">' + esc(r.vram) + '</span>' + (r.vision ? ' <span class="pill green">👁 Фото</span>' : '') + '</div>' +
          '<div class="perm-d">' + esc(r.desc) + '</div>' +
        '</div>' +
        '<button class="btn btn-sm btn-primary">Скачать</button>';
      row.querySelector('button').addEventListener('click', () => startPull(r.name));
      list.appendChild(row);
    }
    document.getElementById('pullModal').classList.add('show');
  }
  async function startPull(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    const w = document.getElementById('pullProgWrap');
    const t = document.getElementById('pullProgTxt');
    const b = document.getElementById('pullProgBar');
    w.style.display = 'flex'; t.textContent = 'Загрузка ' + clean + '...'; b.style.width = '5%';
    try {
      const resp = await fetch('/api/pull', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-OllamaCode-Token': TOKEN },
        body: JSON.stringify({ model: clean }),
      });
      const r = resp.body.getReader();
      const dec = new TextDecoder('utf-8');
      let buf = '';
      while (true) {
        const { done, value } = await r.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let sep;
        while ((sep = buf.indexOf('\\n\\n')) !== -1) {
          const chunk = buf.slice(0, sep); buf = buf.slice(sep + 2);
          let ev = 'message', ds = '';
          for (const l of chunk.split('\\n')) {
            if (l.startsWith('event:')) ev = l.slice(6).trim();
            else if (l.startsWith('data:')) ds += l.slice(5).trim();
          }
          if (!ds) continue;
          const d = JSON.parse(ds);
          if (ev === 'progress') {
            const pct = d.total > 0 ? Math.min(100, Math.round((d.completed / d.total) * 100)) : 20;
            b.style.width = pct + '%'; t.textContent = (d.status || 'Загрузка') + (d.total > 0 ? ' — ' + pct + '%' : '');
          } else if (ev === 'done') {
            b.style.width = '100%'; t.textContent = '✓ Модель ' + clean + ' готова к работе!';
            await loadState(false);
          } else if (ev === 'error') {
            t.textContent = '✗ ' + d.message;
          }
        }
      }
    } catch (err) { t.textContent = '✗ ' + err.message; }
  }
  document.getElementById('btnPullTop').addEventListener('click', openPullModal);
  document.getElementById('dlPull').addEventListener('click', () => { closeDrawers(); openPullModal(); });
  document.getElementById('closePull').addEventListener('click', () => document.getElementById('pullModal').classList.remove('show'));
  document.getElementById('btnPullCustom').addEventListener('click', () => startPull(document.getElementById('pullCustomInp').value));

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
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
    if (e.key === 'Escape') {
      document.getElementById('paletteModal').classList.remove('show');
      closeAllPopovers();
    }
  });

  // Boot!
  loadState(true);
})();
</script>
</body>
</html>`;
}
