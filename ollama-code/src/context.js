/**
 * Estimate token count for Russian/English/code text (conservative for 3B-10B safety).
 */
export function estimateTokens(text) {
  if (!text) return 0;
  const s = String(text);
  // Cyrillic characters typically encode to ~1.5-2 bytes/token (roughly ~2.6 chars/token),
  // ASCII/code averages ~3.7 chars/token.
  let cyrillic = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 0x0400 && code <= 0x04ff) cyrillic++;
  }
  const other = s.length - cyrillic;
  return Math.ceil(cyrillic / 2.4 + other / 3.6) + 4;
}

export function estimateMessagesTokens(messages) {
  let total = 0;
  for (const m of messages) {
    total += 6; // role & formatting overhead
    if (m.content) total += estimateTokens(m.content);
    if (Array.isArray(m.images) && m.images.length > 0) {
      total += m.images.length * 256;
    }
    if (Array.isArray(m.tool_calls)) {
      total += estimateTokens(JSON.stringify(m.tool_calls));
    }
  }
  return total;
}

/**
 * KV-cache-friendly append-only conversation history manager.
 *
 * CRITICAL FOR CONSOLE SPEED:
 * Ollama / llama.cpp reuses the KV cache ONLY when the prefix of `messages`
 * stays byte-identical between turns. Therefore, we strictly APPEND messages
 * and ONLY compact in a single batch when total context passes 75% of `numCtx`.
 */
export class ContextManager {
  constructor({ systemPrompt = '', numCtx = 8192 } = {}) {
    this.systemPrompt = systemPrompt;
    this.numCtx = numCtx;
    this.history = []; // excludes system message
    this.compactions = 0;
    this.lastKnownPromptTokens = 0;
  }

  setSystemPrompt(prompt) {
    this.systemPrompt = prompt;
  }

  setNumCtx(numCtx) {
    this.numCtx = Math.max(2048, Math.round(numCtx));
  }

  clear() {
    this.history = [];
    this.compactions = 0;
    this.lastKnownPromptTokens = 0;
  }

  appendUser(content, images = null) {
    const msg = { role: 'user', content };
    if (Array.isArray(images) && images.length > 0) {
      msg.images = images;
    }
    this.history.push(msg);
  }

  appendAssistant(content, toolCalls = null) {
    const msg = { role: 'assistant', content: content || '' };
    if (Array.isArray(toolCalls) && toolCalls.length > 0) {
      msg.tool_calls = toolCalls;
    }
    this.history.push(msg);
  }

  appendToolResult({ protocol, toolName, output, toolCallId = undefined }) {
    if (protocol === 'native') {
      const msg = { role: 'tool', content: output };
      if (toolName) msg.tool_name = toolName;
      if (toolCallId) msg.tool_call_id = toolCallId;
      this.history.push(msg);
    } else {
      // Tag protocol sends ultra-compact tool output as a user turn so ANY 3B-10B
      // chat template handles it cleanly without special tool-role glitches.
      this.history.push({
        role: 'user',
        content: `[Результат ${toolName}]\n${output}`,
      });
    }
  }

  /**
   * Build the full messages array sent to Ollama /api/chat.
   * Prefix stays 100% static across turns -> maximum KV-cache reuse!
   */
  buildMessages() {
    const msgs = [];
    if (this.systemPrompt) {
      msgs.push({ role: 'system', content: this.systemPrompt });
    }
    for (const m of this.history) {
      msgs.push(m);
    }
    return msgs;
  }

  getEstimatedTokens() {
    return estimateMessagesTokens(this.buildMessages());
  }

  getUsageStats() {
    const estimated = this.getEstimatedTokens();
    const pct = Math.min(100, Math.round((estimated / this.numCtx) * 100));
    return {
      estimated,
      numCtx: this.numCtx,
      pct,
      turns: this.history.length,
      compactions: this.compactions,
    };
  }

  /**
   * Automatically compact ONLY when context crosses 75% of numCtx,
   * preserving KV cache on all normal turns.
   */
  maybeAutoCompact() {
    const est = this.getEstimatedTokens();
    if (est < this.numCtx * 0.75) {
      return { compacted: false, before: est, after: est };
    }
    return this.compact();
  }

  /**
   * Collapse older turns & large tool dumps into one compact summary message,
   * keeping the latest turns verbatim.
   */
  compact(keepRecent = 6) {
    const before = this.getEstimatedTokens();
    if (this.history.length <= keepRecent) {
      // Truncate overly long old tool outputs in place if still huge
      let changed = false;
      for (let i = 0; i < Math.max(0, this.history.length - 2); i++) {
        const m = this.history[i];
        if (m.content && m.content.length > 1600) {
          m.content = `${m.content.slice(0, 700)}\n... [сжато для ускорения] ...\n${m.content.slice(-300)}`;
          changed = true;
        }
      }
      const after = this.getEstimatedTokens();
      if (changed) this.compactions++;
      return { compacted: changed, before, after };
    }

    const oldSlice = this.history.slice(0, this.history.length - keepRecent);
    let recentSlice = this.history.slice(this.history.length - keepRecent);

    // Don't start recentSlice with an orphan 'tool' message
    while (recentSlice.length > 0 && recentSlice[0].role === 'tool') {
      oldSlice.push(recentSlice.shift());
    }

    const summaryLines = [];
    for (const m of oldSlice) {
      if (m.role === 'user') {
        const clean = (m.content || '').trim();
        if (clean.startsWith('[Результат ')) {
          const firstLine = clean.split('\n')[0];
          const secondLine = (clean.split('\n')[1] || '').slice(0, 120);
          summaryLines.push(`- ${firstLine} ${secondLine}`);
        } else {
          summaryLines.push(`- Пользователь: ${clean.replace(/\s+/g, ' ').slice(0, 160)}`);
        }
      } else if (m.role === 'assistant') {
        const text = (m.content || '').replace(/<(write|edit)[\s\S]*?<\/\1>/gi, '[правка файла]').trim();
        if (text) {
          summaryLines.push(`- Ассистент: ${text.replace(/\s+/g, ' ').slice(0, 160)}`);
        }
      } else if (m.role === 'tool') {
        const firstLine = (m.content || '').split('\n')[0].slice(0, 140);
        summaryLines.push(`- Инструмент (${m.tool_name || 'tool'}): ${firstLine}`);
      }
    }

    const recap = `[Сводка предыдущей части диалога]\n${summaryLines.slice(-18).join('\n')}`;
    this.history = [{ role: 'user', content: recap }, ...recentSlice];
    this.compactions++;
    const after = this.getEstimatedTokens();
    return { compacted: true, before, after };
  }
}
