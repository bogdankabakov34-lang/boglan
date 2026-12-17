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
  constructor({ systemPrompt = '', numCtx = 8192, ssdTier = null, sessionId = 'default' } = {}) {
    this.systemPrompt = systemPrompt;
    this.numCtx = numCtx;
    this.ssdTier = ssdTier || null;
    this.sessionId = sessionId || 'default';
    this.history = []; // excludes system message
    this.compactions = 0;
    this.lastKnownPromptTokens = 0;
  }

  setSsdTier(ssdTier, sessionId = null) {
    this.ssdTier = ssdTier || null;
    if (sessionId) this.sessionId = sessionId;
  }

  setSessionId(sessionId) {
    if (sessionId) this.sessionId = String(sessionId);
  }

  setSystemPrompt(prompt) {
    this.systemPrompt = prompt;
  }

  setNumCtx(numCtx) {
    this.numCtx = Math.max(1024, Math.min(131072, Math.round(numCtx)));
  }

  clear() {
    this.history = [];
    this.compactions = 0;
    this.lastKnownPromptTokens = 0;
    if (this.ssdTier && typeof this.ssdTier.clearSession === 'function') {
      this.ssdTier.clearSession(this.sessionId);
    }
  }

  /**
   * Export lightweight serializable history for disk persistence (strips raw base64 images to keep file lean).
   */
  exportHistory() {
    return this.history.slice(-80).map((m) => {
      const copy = { role: m.role, content: typeof m.content === 'string' ? m.content : '' };
      if (m.tool_name) copy.tool_name = m.tool_name;
      if (m.tool_call_id) copy.tool_call_id = m.tool_call_id;
      if (Array.isArray(m.tool_calls) && m.tool_calls.length > 0) copy.tool_calls = m.tool_calls;
      return copy;
    });
  }

  /**
   * Restore serialized history from disk.
   */
  importHistory(items) {
    if (!Array.isArray(items)) return;
    this.history = items
      .filter((m) => m && typeof m.role === 'string')
      .slice(-80)
      .map((m) => {
        const copy = { role: m.role, content: typeof m.content === 'string' ? m.content : '' };
        if (m.tool_name) copy.tool_name = m.tool_name;
        if (m.tool_call_id) copy.tool_call_id = m.tool_call_id;
        if (Array.isArray(m.tool_calls) && m.tool_calls.length > 0) copy.tool_calls = m.tool_calls;
        return copy;
      });
  }

  /**
   * Truncate history right before the N-th user message (0-based, excluding synthetic [Результат ...] turns).
   * Enables clean message editing and assistant response regeneration!
   */
  truncateBeforeUserTurn(userTurnIndex) {
    if (userTurnIndex <= 0) {
      this.history = [];
      return;
    }
    let seen = 0;
    for (let i = 0; i < this.history.length; i++) {
      const m = this.history[i];
      const isRealUser = m.role === 'user' && !(m.content || '').startsWith('[Результат ') && !(m.content || '').startsWith('[Сводка ');
      if (isRealUser) {
        if (seen === userTurnIndex) {
          this.history = this.history.slice(0, i);
          return;
        }
        seen++;
      }
    }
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
    const ssdStats = this.ssdTier && typeof this.ssdTier.getSessionStats === 'function'
      ? this.ssdTier.getSessionStats(this.sessionId)
      : null;
    return {
      estimated,
      numCtx: this.numCtx,
      pct,
      turns: this.history.length,
      compactions: this.compactions,
      ssdArchivedChunks: ssdStats?.chunks || 0,
      ssdArchivedTokens: ssdStats?.tokens || 0,
      effectiveTokens: estimated + (ssdStats?.tokens || 0),
    };
  }

  /**
   * Retrieve relevant evicted chunks from the SSD Context Offload Tier (<2 ms)
   * so long coding/chat sessions keep effective 64K-256K+ context without bloating active num_ctx.
   */
  recallFromSsd(query, { topK = 3, maxChars = 1500 } = {}) {
    if (!this.ssdTier || !this.ssdTier.enabled || !query) return '';
    const hits = this.ssdTier.recall(this.sessionId, query, { topK, maxChars });
    if (!hits || hits.length === 0) return '';
    const lines = hits.map((h, i) => `(${i + 1}) [${h.role}${h.toolName ? `/${h.toolName}` : ''}]: ${h.text}`);
    return `[Из SSD-архива предыдущего контекста — для точности ответа]\n${lines.join('\n---\n')}`;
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

    // Archive evicted messages onto SSD before compacting so zero long-range context is lost!
    let ssdArchived = 0;
    if (this.ssdTier && this.ssdTier.enabled && typeof this.ssdTier.archiveMessages === 'function') {
      const arch = this.ssdTier.archiveMessages(this.sessionId, oldSlice);
      ssdArchived = arch?.archived || 0;
    }

    const recapHeader = ssdArchived > 0
      ? `[Сводка предыдущей части диалога · ${ssdArchived} фрагм. выгружено в SSD-архив контекста]`
      : '[Сводка предыдущей части диалога]';
    const recap = `${recapHeader}\n${summaryLines.slice(-18).join('\n')}`;
    this.history = [{ role: 'user', content: recap }, ...recentSlice];
    this.compactions++;
    const after = this.getEstimatedTokens();
    return { compacted: true, before, after, ssdArchived };
  }
}
