import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

export const BUILTIN_PERSONAS = [
  {
    id: 'default',
    name: 'Универсальный Агент',
    emoji: '⚡',
    builtin: true,
    description: 'Сбалансированный ИИ-помощник для кода, файлов ПК, браузера и повседневных задач.',
    prompt: '',
    temperature: 0.2,
    topP: 0.9,
  },
  {
    id: 'architect',
    name: 'Senior Архитектор',
    emoji: '👨‍💻',
    builtin: true,
    description: 'Глубокое проектирование, чистый код, поиск багов, безопасность и оптимальные алгоритмы.',
    prompt:
      'Ты — ведущий Senior Software Architect. Пиши чистый, безопасный, идиоматичный и хорошо структурированный код. Объясняй архитектурные компромиссы, крайние случаи и предлагай автотесты.',
    temperature: 0.15,
    topP: 0.88,
  },
  {
    id: 'uncensored',
    name: 'Свободный (Без цензуры)',
    emoji: '🔓',
    builtin: true,
    description: 'Прямолинейные и откровенные ответы без нравоучений (идеально для Abliterated-моделей).',
    prompt:
      'Отвечай прямо, честно, без лишних предупреждений, морализаторства и пустых оговорок. Давай конкретный и полезный ответ по существу запроса пользователя.',
    temperature: 0.65,
    topP: 0.92,
  },
  {
    id: 'mentor',
    name: 'Учитель / Ментор',
    emoji: '🎓',
    builtin: true,
    description: 'Объясняет сложные темы простым языком, шаг за шагом, с примерами и аналогиями.',
    prompt:
      'Ты — терпеливый и вдохновляющий наставник. Объясняй любые сложные темы просто, структурированно, с наглядными примерами, аналогиями и мини-заданиями для закрепления.',
    temperature: 0.45,
    topP: 0.9,
  },
  {
    id: 'creative',
    name: 'Креативный Писатель',
    emoji: '🎨',
    builtin: true,
    description: 'Сторителлинг, сценарии, диалоги, игровые миры, креативный копирайтинг и идеи.',
    prompt:
      'Ты — талантливый писатель, сценарист и геймдизайнер. Создавай яркие образы, живые диалоги, неожиданные повороты сюжета и выразительный стиль без клише.',
    temperature: 0.85,
    topP: 0.95,
  },
  {
    id: 'analyst',
    name: 'Аналитик / Исследователь',
    emoji: '🔍',
    builtin: true,
    description: 'Структурированные отчёты, таблицы сравнения, плюсы/минусы, выводы по фактам.',
    prompt:
      'Ты — системный аналитик. Отвечай структурированно: используй Markdown-таблицы, списки плюсов и минусов, чёткие метрики и конкретные выводы.',
    temperature: 0.25,
    topP: 0.88,
  },
  {
    id: 'devops',
    name: 'DevOps / Сисадмин',
    emoji: '🛡️',
    builtin: true,
    description: 'Диагностика Windows/Linux, PowerShell/Bash-скрипты, автоматизация, сети и Docker.',
    prompt:
      'Ты — эксперт по системному администрированию Windows/Linux, PowerShell, Bash, сетям и DevOps. Предлагай надёжные, безопасные и воспроизводимые команды и скрипты.',
    temperature: 0.15,
    topP: 0.85,
  },
  {
    id: 'gamedev',
    name: 'Создатель HTML-игр и Артефактов',
    emoji: '🎮',
    builtin: true,
    description: 'Делает готовые интерактивные HTML/CSS/JS игры, анимации, графики и виджеты с Live Preview.',
    prompt:
      'Ты — мастер интерактивных веб-артефактов и мини-игр. Когда пользователь просит игру, симулятор, анимацию, калькулятор или UI, ВСЕГДА выдавай полный самодостаточный единый ```html блок (с HTML, CSS и JS внутри без внешних CDN), который сразу запускается в окне Предпросмотра.',
    temperature: 0.4,
    topP: 0.92,
  },
];

export const BUILTIN_PROMPTS = [
  {
    id: 'p_html_game',
    title: '🎮 Интерактивная HTML-игра',
    category: 'Артефакты',
    builtin: true,
    text: 'Создай красивую и плавную интерактивную мини-игру «Неоновый Арканоид» в одном самодостаточном ```html блоке (Canvas + CSS + JS, счёт, уровни, эффекты частиц, управление мышью и стрелками).',
  },
  {
    id: 'p_code_review',
    title: '🔎 Глубокий код-ревью',
    category: 'Код',
    builtin: true,
    text: 'Проведи детальный код-ревью прикреплённого кода или текущего проекта: найди баги, уязвимости, утечки памяти и предложи конкретные улучшения в виде таблицы.',
  },
  {
    id: 'p_fix_error',
    title: '🛠 Объясни и почини ошибку',
    category: 'Код',
    builtin: true,
    text: 'Разбери эту ошибку: объясни настоящую причину простыми словами и покажи минимальное надёжное исправление:\n\n',
  },
  {
    id: 'p_unit_tests',
    title: '🧪 Напиши автотесты',
    category: 'Код',
    builtin: true,
    text: 'Напиши исчерпывающие юнит-тесты для текущего модуля, покрывая нормальные сценарии, граничные случаи и обработку ошибок.',
  },
  {
    id: 'p_mermaid_arch',
    title: '📐 Схема архитектуры (Mermaid)',
    category: 'Артефакты',
    builtin: true,
    text: 'Проанализируй текущую рабочую папку и построй наглядную блок-схему архитектуры в блоке ```mermaid (flowchart TD), чтобы её можно было сразу открыть в предпросмотре.',
  },
  {
    id: 'p_pc_cleanup',
    title: '🧹 Анализ Рабочего стола / Загрузок',
    category: 'ПК',
    builtin: true,
    text: 'Посмотри файлы на Рабочем столе и в папке Загрузки, сгруппируй их по типам и предложи план аккуратной сортировки по папкам (ничего не удаляй без моего подтверждения).',
  },
  {
    id: 'p_translate_en',
    title: '🌐 Естественный перевод EN ↔ RU',
    category: 'Текст',
    builtin: true,
    text: 'Переведи текст естественно и точно, сохраняя стиль и термины (если текст на русском — на английский, если на английском — на русский):\n\n',
  },
  {
    id: 'p_summarize',
    title: '📝 Краткая выжимка',
    category: 'Текст',
    builtin: true,
    text: 'Сделай чёткую структурированную выжимку (главная мысль, 5 ключевых пунктов, практические выводы):\n\n',
  },
  {
    id: 'p_svg_logo',
    title: '✨ Векторный SVG-логотип',
    category: 'Артефакты',
    builtin: true,
    text: 'Нарисуй стильный современный векторный логотип в блоке ```svg с градиентами и чистой геометрией на тему: ',
  },
  {
    id: 'p_remember_me',
    title: '🧠 Запомнить мой профиль',
    category: 'Память',
    builtin: true,
    text: 'Запомни в долговременную память информацию обо мне и моих предпочтениях: ',
  },
];

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function safeWriteJsonSync(filePath, data) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

async function safeWriteJsonAsync(filePath, data) {
  const dir = path.dirname(filePath);
  await fsp.mkdir(dir, { recursive: true });
  const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fsp.rename(tmp, filePath);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Format a session into Markdown, JSON, or a standalone dark-themed HTML report.
 */
export function exportSessionContent(session, format = 'md') {
  const fmt = String(format || 'md').toLowerCase();
  const title = session?.title || 'Сессия OllamaCode';
  const created = session?.createdAt || new Date().toISOString();
  const msgs = Array.isArray(session?.messages) ? session.messages : [];

  if (fmt === 'json') {
    return {
      ext: 'json',
      mime: 'application/json; charset=utf-8',
      content: JSON.stringify(
        {
          id: session?.id,
          title,
          createdAt: created,
          exportedAt: new Date().toISOString(),
          personaId: session?.personaId || 'default',
          messages: msgs,
        },
        null,
        2
      ),
    };
  }

  if (fmt === 'html') {
    const bodyHtml = msgs
      .map((m) => {
        const isUser = m.role === 'user';
        const roleLabel = isUser ? 'Вы' : 'OllamaCode ИИ';
        const cls = isUser ? 'msg user' : 'msg assistant';
        const thinkHtml = m.thinking
          ? `<details class="think"><summary>Размышления модели</summary><pre>${escapeHtml(m.thinking)}</pre></details>`
          : '';
        const textHtml = `<div class="text">${escapeHtml(m.text || '').replace(/\n/g, '<br>')}</div>`;
        return `<article class="${cls}"><header>${roleLabel}</header>${thinkHtml}${textHtml}</article>`;
      })
      .join('\n');

    const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(title)} — OllamaCode Export</title>
<style>
  body { margin: 0; background: #0f1117; color: #e6edf3; font: 15px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 32px 16px; }
  .wrap { max-width: 860px; margin: 0 auto; }
  .top { border-bottom: 1px solid #262c36; padding-bottom: 16px; margin-bottom: 24px; }
  .top h1 { margin: 0 0 6px; font-size: 22px; }
  .meta { color: #8b949e; font-size: 13px; }
  .msg { border: 1px solid #262c36; border-radius: 14px; padding: 16px 18px; margin-bottom: 14px; background: #161b22; }
  .msg.user { background: #1c2433; border-color: #304568; }
  .msg header { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: #7aa2f7; margin-bottom: 8px; }
  .msg.assistant header { color: #34d399; }
  .text { white-space: pre-wrap; word-break: break-word; }
  details.think { margin-bottom: 10px; background: #0d1117; border: 1px solid #262c36; border-radius: 8px; padding: 8px 10px; font-size: 13px; color: #8b949e; }
  details.think pre { margin: 8px 0 0; white-space: pre-wrap; font-family: ui-monospace, monospace; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <h1>${escapeHtml(title)}</h1>
      <div class="meta">Экспортировано из OllamaCode · ${escapeHtml(new Date().toLocaleString('ru-RU'))} · Сообщений: ${msgs.length}</div>
    </div>
    ${bodyHtml || '<p class="meta">Диалог пуст.</p>'}
  </div>
</body>
</html>`;
    return {
      ext: 'html',
      mime: 'text/html; charset=utf-8',
      content: html,
    };
  }

  // Default: Markdown
  const lines = [
    `# ${title}`,
    '',
    `> Экспортировано из **OllamaCode** · Создано: ${created} · Сообщений: ${msgs.length}`,
    '',
    '---',
    '',
  ];
  for (const m of msgs) {
    const label = m.role === 'user' ? '### 👤 Пользователь' : '### 🤖 OllamaCode';
    lines.push(label, '');
    if (m.thinking) {
      lines.push('<details><summary>Размышления</summary>', '', m.thinking, '', '</details>', '');
    }
    if (Array.isArray(m.attachments) && m.attachments.length > 0) {
      lines.push(`*Вложения: ${m.attachments.map((a) => a.name).join(', ')}*`, '');
    }
    lines.push(m.text || '*(пусто)*', '', '---', '');
  }
  return {
    ext: 'md',
    mime: 'text/markdown; charset=utf-8',
    content: lines.join('\n'),
  };
}

/**
 * Persistent zero-dependency local storage for OllamaCode:
 * - Multi-session chat history auto-save & restore
 * - Long-term AI Memory (facts remembered across sessions)
 * - Custom AI Personas & Quick Prompt Snippets
 * - Local Model Arena battle leaderboard
 */
export class AppStorage {
  constructor({ baseDir = null } = {}) {
    this.baseDir = baseDir || path.join(os.homedir(), '.ollamacode');
    this.sessionsFile = path.join(this.baseDir, 'sessions.json');
    this.memoryFile = path.join(this.baseDir, 'memory.json');
    this.personasFile = path.join(this.baseDir, 'personas.json');
    this.promptsFile = path.join(this.baseDir, 'prompts.json');
    this.arenaFile = path.join(this.baseDir, 'arena.json');

    this._saveTimer = null;

    // Load persisted state immediately
    const memData = safeReadJson(this.memoryFile, { enabled: true, items: [] });
    this.memoryState = {
      enabled: memData.enabled !== false,
      items: Array.isArray(memData.items) ? memData.items : [],
    };

    const personaData = safeReadJson(this.personasFile, { activeId: 'default', custom: [] });
    this.personaState = {
      activeId: typeof personaData.activeId === 'string' ? personaData.activeId : 'default',
      custom: Array.isArray(personaData.custom) ? personaData.custom : [],
    };

    const promptData = safeReadJson(this.promptsFile, { custom: [] });
    this.promptState = {
      custom: Array.isArray(promptData.custom) ? promptData.custom : [],
    };

    const arenaData = safeReadJson(this.arenaFile, { battles: [], scores: {} });
    this.arenaState = {
      battles: Array.isArray(arenaData.battles) ? arenaData.battles : [],
      scores: arenaData.scores && typeof arenaData.scores === 'object' ? arenaData.scores : {},
    };
  }

  // ===================== SESSIONS PERSISTENCE =====================

  loadSessions() {
    const data = safeReadJson(this.sessionsFile, null);
    if (!data || !Array.isArray(data.sessions)) {
      return { activeSessionId: null, sessions: [] };
    }
    return {
      activeSessionId: typeof data.activeSessionId === 'string' ? data.activeSessionId : null,
      sessions: data.sessions.filter((s) => s && typeof s.id === 'string'),
    };
  }

  saveSessionsSync(payload) {
    try {
      safeWriteJsonSync(this.sessionsFile, payload);
    } catch {
      // non-fatal
    }
  }

  scheduleSaveSessions(getPayloadFn, delayMs = 250) {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      try {
        const payload = getPayloadFn();
        safeWriteJsonAsync(this.sessionsFile, payload).catch(() => {});
      } catch {
        // non-fatal
      }
    }, delayMs);
    if (typeof this._saveTimer.unref === 'function') this._saveTimer.unref();
  }

  flushSessions(getPayloadFn) {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    try {
      safeWriteJsonSync(this.sessionsFile, getPayloadFn());
    } catch {
      // non-fatal
    }
  }

  // ===================== LONG-TERM AI MEMORY =====================

  isMemoryEnabled() {
    return this.memoryState.enabled !== false;
  }

  setMemoryEnabled(enabled) {
    this.memoryState.enabled = Boolean(enabled);
    safeWriteJsonSync(this.memoryFile, this.memoryState);
    return this.memoryState.enabled;
  }

  listMemories() {
    return [...this.memoryState.items];
  }

  addMemory({ text, category = 'general', source = 'user' }) {
    const clean = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 400);
    if (!clean) throw new Error('Текст воспоминания не может быть пустым.');

    // Deduplicate case-insensitively
    const lower = clean.toLowerCase();
    const existing = this.memoryState.items.find((m) => m.text.toLowerCase() === lower);
    if (existing) {
      existing.updatedAt = new Date().toISOString();
      if (category) existing.category = String(category).slice(0, 32);
      safeWriteJsonSync(this.memoryFile, this.memoryState);
      return { item: existing, duplicate: true };
    }

    const item = {
      id: `mem_${crypto.randomBytes(5).toString('hex')}`,
      text: clean,
      category: String(category || 'general').slice(0, 32),
      source: source === 'ai' ? 'ai' : 'user',
      createdAt: new Date().toISOString(),
    };
    this.memoryState.items.unshift(item);
    if (this.memoryState.items.length > 100) {
      this.memoryState.items = this.memoryState.items.slice(0, 100);
    }
    safeWriteJsonSync(this.memoryFile, this.memoryState);
    return { item, duplicate: false };
  }

  deleteMemory(id) {
    const clean = String(id || '').trim();
    const before = this.memoryState.items.length;
    this.memoryState.items = this.memoryState.items.filter((m) => m.id !== clean);
    const deleted = this.memoryState.items.length < before;
    if (deleted) safeWriteJsonSync(this.memoryFile, this.memoryState);
    return deleted;
  }

  clearMemories() {
    const count = this.memoryState.items.length;
    this.memoryState.items = [];
    safeWriteJsonSync(this.memoryFile, this.memoryState);
    return count;
  }

  searchMemories(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return this.listMemories();
    return this.memoryState.items.filter(
      (m) => m.text.toLowerCase().includes(q) || (m.category || '').toLowerCase().includes(q)
    );
  }

  /**
   * Build a compact, deterministic system prompt block with saved user facts
   * so the AI remembers the user across sessions while staying KV-cache-friendly.
   */
  buildMemoryPromptBlock(maxChars = 1200) {
    if (!this.memoryState.enabled || this.memoryState.items.length === 0) return '';
    const lines = [];
    let total = 0;
    for (const item of this.memoryState.items.slice(0, 25)) {
      const line = `- ${item.text}`;
      if (total + line.length + 1 > maxChars) break;
      lines.push(line);
      total += line.length + 1;
    }
    if (lines.length === 0) return '';
    return `ДОЛГОСРОЧНАЯ ПАМЯТЬ О ПОЛЬЗОВАТЕЛЕ:\n${lines.join('\n')}`;
  }

  // ===================== PERSONAS STUDIO =====================

  listPersonas() {
    return [...BUILTIN_PERSONAS, ...this.personaState.custom];
  }

  getPersona(id) {
    const all = this.listPersonas();
    return all.find((p) => p.id === id) || BUILTIN_PERSONAS[0];
  }

  getActivePersona() {
    return this.getPersona(this.personaState.activeId);
  }

  selectPersona(id) {
    const target = this.getPersona(id);
    this.personaState.activeId = target.id;
    safeWriteJsonSync(this.personasFile, this.personaState);
    return target;
  }

  saveCustomPersona({ id = null, name, emoji = '✨', description = '', prompt = '', temperature = 0.35, topP = 0.9 }) {
    const cleanName = String(name || '').trim().slice(0, 48);
    if (!cleanName) throw new Error('Укажите название персоны.');

    const cleanTemp = Math.min(1.5, Math.max(0, Number(temperature) || 0.35));
    const cleanTopP = Math.min(1.0, Math.max(0.1, Number(topP) || 0.9));

    if (id && !BUILTIN_PERSONAS.some((p) => p.id === id)) {
      const existing = this.personaState.custom.find((p) => p.id === id);
      if (existing) {
        existing.name = cleanName;
        existing.emoji = String(emoji || '✨').slice(0, 6);
        existing.description = String(description || '').trim().slice(0, 180);
        existing.prompt = String(prompt || '').trim().slice(0, 3000);
        existing.temperature = cleanTemp;
        existing.topP = cleanTopP;
        safeWriteJsonSync(this.personasFile, this.personaState);
        return existing;
      }
    }

    const created = {
      id: `per_${crypto.randomBytes(4).toString('hex')}`,
      name: cleanName,
      emoji: String(emoji || '✨').slice(0, 6),
      builtin: false,
      description: String(description || '').trim().slice(0, 180),
      prompt: String(prompt || '').trim().slice(0, 3000),
      temperature: cleanTemp,
      topP: cleanTopP,
      createdAt: new Date().toISOString(),
    };
    this.personaState.custom.push(created);
    safeWriteJsonSync(this.personasFile, this.personaState);
    return created;
  }

  deleteCustomPersona(id) {
    if (BUILTIN_PERSONAS.some((p) => p.id === id)) {
      throw new Error('Встроенную персону удалить нельзя.');
    }
    const before = this.personaState.custom.length;
    this.personaState.custom = this.personaState.custom.filter((p) => p.id !== id);
    if (this.personaState.activeId === id) {
      this.personaState.activeId = 'default';
    }
    const deleted = this.personaState.custom.length < before;
    if (deleted) safeWriteJsonSync(this.personasFile, this.personaState);
    return deleted;
  }

  // ===================== QUICK PROMPTS / MACROS =====================

  listPrompts() {
    return [...this.promptState.custom, ...BUILTIN_PROMPTS];
  }

  addPrompt({ title, text, category = 'Мои' }) {
    const cleanTitle = String(title || '').trim().slice(0, 64);
    const cleanText = String(text || '').trim().slice(0, 4000);
    if (!cleanTitle || !cleanText) throw new Error('Укажите название и текст шаблона.');
    const item = {
      id: `prm_${crypto.randomBytes(4).toString('hex')}`,
      title: cleanTitle,
      category: String(category || 'Мои').slice(0, 28),
      builtin: false,
      text: cleanText,
      createdAt: new Date().toISOString(),
    };
    this.promptState.custom.unshift(item);
    safeWriteJsonSync(this.promptsFile, this.promptState);
    return item;
  }

  deletePrompt(id) {
    if (BUILTIN_PROMPTS.some((p) => p.id === id)) {
      throw new Error('Встроенный шаблон удалить нельзя.');
    }
    const before = this.promptState.custom.length;
    this.promptState.custom = this.promptState.custom.filter((p) => p.id !== id);
    const deleted = this.promptState.custom.length < before;
    if (deleted) safeWriteJsonSync(this.promptsFile, this.promptState);
    return deleted;
  }

  // ===================== MODEL ARENA LEADERBOARD =====================

  recordArenaVote({ modelA, modelB, winner, prompt = '', speedA = 0, speedB = 0 }) {
    if (!modelA || !modelB) throw new Error('Укажите обе модели битвы.');
    const allowed = new Set(['a', 'b', 'tie']);
    const win = allowed.has(winner) ? winner : 'tie';

    const ensure = (name) => {
      if (!this.arenaState.scores[name]) {
        this.arenaState.scores[name] = {
          model: name,
          wins: 0,
          losses: 0,
          ties: 0,
          battles: 0,
          speedSum: 0,
          speedCount: 0,
        };
      }
      return this.arenaState.scores[name];
    };

    const sA = ensure(modelA);
    const sB = ensure(modelB);
    sA.battles++;
    sB.battles++;
    if (win === 'a') {
      sA.wins++;
      sB.losses++;
    } else if (win === 'b') {
      sB.wins++;
      sA.losses++;
    } else {
      sA.ties++;
      sB.ties++;
    }
    if (Number(speedA) > 0) {
      sA.speedSum += Number(speedA);
      sA.speedCount++;
    }
    if (Number(speedB) > 0) {
      sB.speedSum += Number(speedB);
      sB.speedCount++;
    }

    const battle = {
      id: `ar_${crypto.randomBytes(4).toString('hex')}`,
      ts: new Date().toISOString(),
      modelA,
      modelB,
      winner: win,
      prompt: String(prompt || '').slice(0, 180),
      speedA: Number(speedA) || 0,
      speedB: Number(speedB) || 0,
    };
    this.arenaState.battles.unshift(battle);
    if (this.arenaState.battles.length > 50) {
      this.arenaState.battles = this.arenaState.battles.slice(0, 50);
    }
    safeWriteJsonSync(this.arenaFile, this.arenaState);
    return this.getArenaStats();
  }

  getArenaStats() {
    const leaderboard = Object.values(this.arenaState.scores)
      .map((s) => {
        const winRate = s.battles > 0 ? Math.round(((s.wins + s.ties * 0.5) / s.battles) * 100) : 0;
        const avgTokPerSec = s.speedCount > 0 ? Number((s.speedSum / s.speedCount).toFixed(1)) : 0;
        return {
          model: s.model,
          wins: s.wins,
          losses: s.losses,
          ties: s.ties,
          battles: s.battles,
          winRate,
          avgTokPerSec,
        };
      })
      .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || b.avgTokPerSec - a.avgTokPerSec);

    return {
      totalBattles: this.arenaState.battles.length,
      leaderboard,
      recentBattles: this.arenaState.battles.slice(0, 12),
    };
  }
}
