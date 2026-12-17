import {
  NATIVE_TOOLS,
  StreamingToolParser,
  buildSystemPrompt,
  chooseProtocol,
  detectActionIntent,
  extractFallbackToolCalls,
  isCasualConversationInput,
  normalizeNativeToolCalls,
  selectRelevantNativeTools,
} from './protocol.js';
import {
  buildAttachmentPayload,
  detectInlineFilesInMessage,
} from './attachments.js';
import { buildJarvisVoicePromptHint } from './voice.js';

/**
 * Detect pathological text repetition loops common in small local 3B-10B LLMs:
 * 1) Character spam ("????????????..." or "aaaaaaaaaaaa...")
 * 2) Single-word stutter ("да да да да да да да")
 * 3) Repeating phrase / block suffix ("Я помогу вам. Я помогу вам. Я помогу вам. Я помогу вам.")
 * 4) Repeating identical non-trivial lines (or 2-line pairs) in prose, code, or <think> blocks
 *
 * Designed to avoid false positives on normal code indentation, markdown dividers, or closing braces.
 */
export function detectTextRepetitionLoop(rawText) {
  if (!rawText || typeof rawText !== 'string' || rawText.length < 64) return null;

  // Analyze only the trailing window so runtime stays O(1) even on long outputs
  const tail = rawText.length > 2400 ? rawText.slice(-2400) : rawText;

  // 1. Character repetition spam (ignore short markdown dividers like ---- or ====)
  const charMatch = tail.match(/(\S)\1{39,}$/);
  if (charMatch) {
    const ch = charMatch[1];
    const isDecorative = /[-=*_#~.]/.test(ch);
    if (!isDecorative || charMatch[0].length >= 80) {
      return {
        kind: 'char',
        reason: `повтор символа «${ch}» (${charMatch[0].length}× подряд)`,
        pattern: ch.repeat(Math.min(12, charMatch[0].length)),
      };
    }
  }

  // 2. Repeated single word/token stutter (7+ times in a row at tail)
  const wordMatch = tail.match(/([\p{L}\p{N}_]{2,32})(?:[\s,.;:!?/-]+\1){6,}[\s,.;:!?/-]*$/iu);
  if (wordMatch) {
    return {
      kind: 'word',
      reason: `зацикливание слова «${wordMatch[1]}»`,
      pattern: wordMatch[1],
    };
  }

  // 3. Exact suffix phrase/block repetition (period L = 10..220 chars)
  const trimmedTail = tail.replace(/[ \t]+$/, '');
  const tLen = trimmedTail.length;
  const maxPeriod = Math.min(220, Math.floor(tLen / 3));
  for (let period = 10; period <= maxPeriod; period++) {
    const unit = trimmedTail.slice(tLen - period);
    // Require meaningful content (at least 3 letters/digits) so blank/punctuation blocks don't trigger
    const alnum = unit.match(/[\p{L}\p{N}]/gu);
    if (!alnum || alnum.length < 3) continue;

    let reps = 1;
    let pos = tLen - period * 2;
    while (pos >= 0 && trimmedTail.slice(pos, pos + period) === unit) {
      reps++;
      pos -= period;
      if (reps >= 6) break;
    }

    const neededReps = period < 25 ? 4 : 3;
    const minTotalChars = period < 25 ? 48 : 80;
    if (reps >= neededReps && reps * period >= minTotalChars) {
      const preview = unit.replace(/\s+/g, ' ').trim().slice(0, 60);
      return {
        kind: 'phrase',
        reason: `повтор фрагмента «${preview}» (${reps}× подряд)`,
        pattern: preview,
        period,
        reps,
      };
    }
  }

  // 4. Repeating identical non-trivial lines (or alternating 2-line loop) in the last 12 lines
  const lines = tail
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 12 && /[\p{L}\p{N}]{3,}/u.test(l));

  if (lines.length >= 4) {
    const recent = lines.slice(-10);
    const lastLine = recent[recent.length - 1];
    let sameCount = 0;
    for (const l of recent) {
      if (l === lastLine) sameCount++;
    }
    if (sameCount >= 4) {
      return {
        kind: 'line',
        reason: `повтор строки «${lastLine.slice(0, 60)}» (${sameCount}×)`,
        pattern: lastLine.slice(0, 60),
      };
    }

    // 2-line alternating loop (A, B, A, B, A, B)
    if (recent.length >= 6) {
      const n = recent.length;
      if (
        recent[n - 1] === recent[n - 3] &&
        recent[n - 3] === recent[n - 5] &&
        recent[n - 2] === recent[n - 4] &&
        recent[n - 4] === recent[n - 6]
      ) {
        return {
          kind: 'line_pair',
          reason: `повтор пары строк «${recent[n - 2].slice(0, 50)}»`,
          pattern: recent[n - 2].slice(0, 50),
        };
      }
    }
  }

  return null;
}

/**
 * Stateful low-overhead streaming loop detector checked incrementally during token streaming.
 */
export class StreamLoopDetector {
  constructor({ maxWindow = 2600, checkEveryChars = 18 } = {}) {
    this.maxWindow = maxWindow;
    this.checkEveryChars = checkEveryChars;
    this.buffer = '';
    this.sinceCheck = 0;
    this.detected = null;
  }

  push(chunk) {
    if (!chunk || this.detected) return this.detected;
    this.buffer += chunk;
    if (this.buffer.length > this.maxWindow * 1.5) {
      this.buffer = this.buffer.slice(-this.maxWindow);
    }
    this.sinceCheck += chunk.length;
    if (this.sinceCheck >= this.checkEveryChars || chunk.includes('\n')) {
      this.sinceCheck = 0;
      const hit = detectTextRepetitionLoop(this.buffer);
      if (hit) this.detected = hit;
    }
    return this.detected;
  }

  reset() {
    this.buffer = '';
    this.sinceCheck = 0;
    this.detected = null;
  }
}

export class AgentEngine {
  constructor({
    client,
    permissions,
    tools,
    context,
    model = null,
    mode = 'agent', // 'agent' | 'fast' | 'chat'
    requestedProtocol = 'auto', // 'auto' | 'tag' | 'native'
    think = false,
    numCtx = 8192,
    maxSteps = 14,
    autoResetOnLoop = true,
    storage = null,
    persona = null,
    generationOptions = null,
    lowRam = false,
  }) {
    this.client = client;
    this.permissions = permissions;
    this.tools = tools;
    this.context = context;
    this.model = model;
    this.mode = mode;
    this.requestedProtocol = requestedProtocol;
    this.think = think;
    this.numCtx = numCtx;
    this.maxSteps = maxSteps;
    this.autoResetOnLoop = autoResetOnLoop !== false;
    this.storage = storage;
    this.persona = persona || (storage ? storage.getActivePersona() : null);
    this.lowRam = Boolean(lowRam);
    this.generationOptions = {
      temperature: null, // null = inherit persona / mode default
      topP: null,
      repeatPenalty: null,
      seed: null,
      ...(generationOptions || {}),
    };
    this.activeProtocol = chooseProtocol({ requested: requestedProtocol, mode, model, lowRam: this.lowRam });
    this._syncSystemPrompt();
  }

  setLowRam(flag) {
    this.lowRam = Boolean(flag);
    this._syncSystemPrompt();
  }

  _syncSystemPrompt() {
    this.activeProtocol = chooseProtocol({
      requested: this.requestedProtocol,
      mode: this.mode,
      model: this.model,
      lowRam: this.lowRam,
    });
    const memoryBlock = this.storage ? this.storage.buildMemoryPromptBlock() : '';
    const mcpBlock = this.tools?.mcp ? this.tools.mcp.buildPromptBlock() : '';
    const externalApiBlock = this.tools?.externalApis ? this.tools.externalApis.buildPromptBlock() : '';
    const prompt = buildSystemPrompt({
      protocol: this.activeProtocol,
      mode: this.mode,
      workspaceDir: this.permissions.workspaceDir,
      systemPaths: this.permissions.getSystemPaths(),
      personaPrompt: this.persona?.prompt || '',
      memoryBlock,
      mcpBlock,
      externalApiBlock,
    });
    this.context.setSystemPrompt(prompt);
    this.context.setNumCtx(this.numCtx);
  }

  setPersona(persona) {
    this.persona = persona || null;
    this._syncSystemPrompt();
  }

  setGenerationOptions(patch = {}) {
    if ('temperature' in patch) {
      this.generationOptions.temperature =
        patch.temperature === null || patch.temperature === '' ? null : Math.min(1.5, Math.max(0, Number(patch.temperature)));
    }
    if ('topP' in patch) {
      this.generationOptions.topP =
        patch.topP === null || patch.topP === '' ? null : Math.min(1.0, Math.max(0.1, Number(patch.topP)));
    }
    if ('repeatPenalty' in patch) {
      this.generationOptions.repeatPenalty =
        patch.repeatPenalty === null || patch.repeatPenalty === ''
          ? null
          : Math.min(1.6, Math.max(1.0, Number(patch.repeatPenalty)));
    }
    if ('seed' in patch) {
      this.generationOptions.seed =
        patch.seed === null || patch.seed === '' ? null : Math.round(Number(patch.seed));
    }
  }

  setModel(model, newNumCtx = null) {
    this.model = model;
    if (newNumCtx) this.numCtx = newNumCtx;
    this._syncSystemPrompt();
  }

  setMode(mode) {
    this.mode = mode;
    this._syncSystemPrompt();
  }

  setProtocol(requestedProtocol) {
    this.requestedProtocol = requestedProtocol;
    this._syncSystemPrompt();
  }

  setNumCtx(numCtx) {
    this.numCtx = Math.max(2048, Math.round(numCtx));
    this.context.setNumCtx(this.numCtx);
  }

  setThink(enabled) {
    this.think = Boolean(enabled);
  }

  setAutoResetOnLoop(enabled) {
    this.autoResetOnLoop = Boolean(enabled);
  }

  refreshWorkspacePrompt() {
    this._syncSystemPrompt();
  }

  getActiveToolsForRequest() {
    if (this.mode === 'chat') return undefined;
    if (this.activeProtocol === 'native') return NATIVE_TOOLS;
    return undefined;
  }

  /**
   * Execute one full user turn (including multi-step tool execution, anti-idle verification,
   * and automatic text-loop detection & reset for small 3B-10B models).
   */
  async runTurn(userInput, callbacks = {}) {
    const {
      attachments = [],
      voiceMode = false,
      voiceConfig = null,
      signal = null,
      onFirstToken = () => {},
      onText = () => {},
      onThinking = () => {},
      onProgress = () => {},
      onToolStart = () => {},
      onPermissionRequest = async () => 'deny',
      onToolResult = () => {},
      onNotice = () => {},
      onStepStart = () => {},
      onCompacted = () => {},
      onLoopReset = () => {},
    } = callbacks;

    if (!this.model?.name) {
      throw new Error('Модель Ollama не выбрана. Используйте /model.');
    }

    const expectsAction = this.mode !== 'chat' && detectActionIntent(userInput);
    const isCasualTurn =
      this.mode !== 'chat' &&
      this.requestedProtocol !== 'native' &&
      !expectsAction &&
      isCasualConversationInput(userInput);

    // Combine explicitly uploaded/attached files with any inline @file or dragged paths in text
    const inlineFiles = await detectInlineFilesInMessage(userInput, this.permissions);
    const seenPaths = new Set(attachments.map((a) => a?.diskPath).filter(Boolean));
    const allAttachments = [...attachments];
    for (const f of inlineFiles) {
      if (!f.diskPath || !seenPaths.has(f.diskPath)) {
        allAttachments.push(f);
        if (f.diskPath) seenPaths.add(f.diskPath);
      }
    }

    const payload = buildAttachmentPayload(allAttachments, {
      supportsVision: Boolean(this.model.supportsVision),
    });

    if (inlineFiles.length > 0) {
      onNotice(`Прикреплено к запросу: ${inlineFiles.map((f) => `${f.name} (${f.summary})`).join(', ')}`);
    }

    const shouldSendImages =
      payload.images.length > 0 &&
      (this.model.supportsVision || !Array.isArray(this.model.capabilities) || this.model.capabilities.length === 0);

    if (payload.images.length > 0 && !this.model.supportsVision) {
      onNotice(
        `Модель ${this.model.name} не отмечена как Vision (для анализа фото выберите gemma3:4b, qwen2.5vl:3b или llava). Путь и метаданные изображения всё равно переданы.`
      );
    }

    const voiceHint = voiceMode && voiceConfig?.jarvisPersona !== false
      ? buildJarvisVoicePromptHint(voiceConfig)
      : '';
    const finalUserText = `${(userInput || '').trim() || (allAttachments.length > 0 ? 'Проанализируй прикреплённые файлы.' : '')}${payload.promptAppendix}${voiceHint}`;

    // Compact ONLY when >75% full to preserve Ollama KV cache across normal turns
    const compactRes = this.context.maybeAutoCompact();
    if (compactRes.compacted) {
      onCompacted(compactRes);
    }

    // Recall relevant long-range turns from SSD Context Offload Tier (<2 ms) without breaking KV prefix
    let ssdRecallBlock = '';
    if (!isCasualTurn && typeof this.context.recallFromSsd === 'function') {
      ssdRecallBlock = this.context.recallFromSsd(userInput, {
        topK: 3,
        maxChars: this.lowRam ? 900 : 1600,
      });
    }
    const enrichedUserText = ssdRecallBlock ? `${finalUserText}\n\n${ssdRecallBlock}` : finalUserText;
    this.context.appendUser(enrichedUserText, shouldSendImages ? payload.images : null);

    const lastCallSignatures = new Set();
    let totalEvalCount = 0;
    let totalEvalMs = 0;
    let firstTtftMs = null;
    let lastMetrics = null;
    let stepsRun = 0;
    let toolExecutions = 0;
    let retriedForIdle = false;
    let loopResets = 0;
    const maxLoopResets = 2;

    for (let step = 1; step <= this.maxSteps; step++) {
      if (signal?.aborted) {
        const err = new Error('Генерация прервана пользователем');
        err.name = 'AbortError';
        throw err;
      }

      stepsRun = step;
      onStepStart(step);

      let emittedFirst = false;
      const markFirst = () => {
        if (!emittedFirst) {
          emittedFirst = true;
          onFirstToken(step);
        }
      };

      const stepAbort = new AbortController();
      const onExternalAbort = () => stepAbort.abort();
      if (signal) {
        if (signal.aborted) stepAbort.abort();
        else signal.addEventListener('abort', onExternalAbort, { once: true });
      }

      const textLoopDetector = new StreamLoopDetector();
      const thinkLoopDetector = new StreamLoopDetector();
      let loopHit = null;

      const parser = new StreamingToolParser({
        enabled: this.mode !== 'chat',
        onText: (chunk) => {
          if (loopHit) return;
          markFirst();
          onText(chunk);
        },
        onToolStart: (info) => {
          if (loopHit) return;
          markFirst();
          onToolStart(info);
        },
      });

      const useCasualFastPath = isCasualTurn && step === 1 && allAttachments.length === 0;
      const hasPriorToolHistory = this.context.history.some(
        (m) =>
          m.role === 'tool' ||
          (Array.isArray(m.tool_calls) && m.tool_calls.length > 0) ||
          (m.role === 'assistant' &&
            typeof m.content === 'string' &&
            /<(?:write_file|edit_file|read_file|run_command|browser|github|mcp|memory|http_api|create_folder)\b/.test(m.content))
      );
      const rawMessages = this.context.buildMessages();
      // KV-Cache-Aware Casual Fast-Path:
      // - On fresh/conversational history: use 30-token chat system prompt (~35 tokens total = 58x faster!).
      // - On mid-agent history with cached tool context: keep messages[0] unchanged to preserve ~100% KV-cache reuse!
      const messages =
        useCasualFastPath && !hasPriorToolHistory && rawMessages[0]?.role === 'system'
          ? [
              {
                role: 'system',
                content: buildSystemPrompt({
                  protocol: 'none',
                  mode: 'chat',
                  personaPrompt: this.persona?.prompt || '',
                }),
              },
              ...rawMessages.slice(1),
            ]
          : rawMessages;
      const estPromptTokens = this.context.getEstimatedTokens();
      const rawTools = useCasualFastPath ? undefined : this.getActiveToolsForRequest();
      const toolsParam = rawTools
        ? selectRelevantNativeTools(userInput, rawTools, {
            history: this.context.history,
            isCloudVirtual: Boolean(this.model?.isCloudVirtual),
          })
        : undefined;
      const forceNoThink = loopResets >= 2;
      const thinkParam = this.model.supportsThinking ? (forceNoThink ? false : this.think) : undefined;

      // Escalate anti-repetition sampling automatically after any detected text loop
      const basePenalty =
        this.generationOptions?.repeatPenalty !== null && this.generationOptions?.repeatPenalty !== undefined
          ? this.generationOptions.repeatPenalty
          : 1.05;
      const repeatPenalty =
        loopResets === 0 ? basePenalty : loopResets === 1 ? Math.max(1.22, basePenalty + 0.12) : Math.max(1.32, basePenalty + 0.22);
      const repeatLastN = loopResets === 0 ? 64 : loopResets === 1 ? 256 : 384;
      const defaultTemp =
        this.generationOptions?.temperature !== null && this.generationOptions?.temperature !== undefined
          ? this.generationOptions.temperature
          : this.persona && this.persona.id !== 'default' && Number.isFinite(this.persona.temperature)
            ? this.persona.temperature
            : this.mode === 'chat'
              ? 0.6
              : 0.2;
      const stepTemp = loopResets === 0 ? defaultTemp : Math.min(1.0, defaultTemp + loopResets * 0.15);
      const stepTopP =
        this.generationOptions?.topP !== null && this.generationOptions?.topP !== undefined
          ? this.generationOptions.topP
          : Number.isFinite(this.persona?.topP)
            ? this.persona.topP
            : 0.9;
      const streamOpts = {
        num_ctx: this.numCtx,
        temperature: stepTemp,
        top_p: stepTopP,
        repeat_penalty: repeatPenalty,
        repeat_last_n: repeatLastN,
      };
      if (useCasualFastPath && !this.model?.isCloudVirtual) {
        streamOpts.num_predict = 384;
      }
      if (this.generationOptions?.seed !== null && this.generationOptions?.seed !== undefined && Number.isFinite(this.generationOptions.seed)) {
        streamOpts.seed = this.generationOptions.seed;
      }

      let res;
      try {
        res = await this.client.chatStream({
          model: this.model.name,
          messages,
          tools: toolsParam,
          options: streamOpts,
          think: thinkParam,
          keepAlive: '30m',
          signal: stepAbort.signal,
          onThinking: (chunk) => {
            if (loopHit) return;
            if (this.autoResetOnLoop) {
              const hit = thinkLoopDetector.push(chunk);
              if (hit) {
                loopHit = { ...hit, source: 'thinking' };
                stepAbort.abort();
                return;
              }
            }
            markFirst();
            onThinking(chunk);
          },
          onToken: (chunk) => {
            if (loopHit) return;
            if (this.autoResetOnLoop) {
              const hit = textLoopDetector.push(chunk);
              if (hit) {
                loopHit = { ...hit, source: 'text' };
                stepAbort.abort();
                return;
              }
            }
            parser.push(chunk);
          },
          onProgress: (prog) => {
            if (!loopHit) onProgress(prog);
          },
        });
      } catch (err) {
        if (signal) signal.removeEventListener('abort', onExternalAbort);

        // Handle automatic text-loop abort & reset cleanly (never treat it as a fatal user AbortError!)
        if (loopHit && !signal?.aborted) {
          if (loopResets < maxLoopResets) {
            loopResets++;
            const nextPenalty = loopResets === 1 ? 1.22 : 1.32;
            let contextReset = false;

            if (loopResets === 1) {
              // Attempt 1: compact older conversation history to flush stale repetition cues
              if (this.context.history.length > 4) {
                this.context.compact(4);
              }
            } else {
              // Attempt 2: full context reset keeping ONLY the current user request
              this.context.clear();
              this.context.appendUser(finalUserText, shouldSendImages ? payload.images : null);
              contextReset = true;
            }

            const noticeMsg = contextReset
              ? `↻ Зацикливание ИИ (${loopHit.reason}) — выполнен полный автосброс контекста и перезапуск ответа (${loopResets}/${maxLoopResets}, repeat_penalty=${nextPenalty})...`
              : `↻ Зацикливание ИИ (${loopHit.reason}) — автоматический сброс ответа и перезапуск (${loopResets}/${maxLoopResets}, repeat_penalty=${nextPenalty})...`;

            onLoopReset({
              attempt: loopResets,
              maxAttempts: maxLoopResets,
              kind: loopHit.kind,
              source: loopHit.source,
              reason: loopHit.reason,
              pattern: loopHit.pattern,
              contextReset,
              repeatPenalty: nextPenalty,
              message: noticeMsg,
            });
            onNotice(noticeMsg);

            step--;
            continue;
          }

          onNotice(
            `⚠ Генерация остановлена из-за повторного зацикливания модели (${loopHit.reason}) после ${maxLoopResets} автосбросов. Попробуйте очистить чат (/clear) или сменить модель (/model).`
          );
          break;
        }

        // Automatic fallback: if model rejects images, strip images from last user message and retry cleanly
        if (
          err.statusCode === 400 &&
          /image|vision|multimodal|projector/i.test(err.message || '')
        ) {
          this.model.supportsVision = false;
          for (const m of this.context.history) {
            if (m.images) delete m.images;
          }
          onNotice(
            `Модель ${this.model.name} не поддерживает изображения — продолжаю с метаданными и путём к файлу. Для фото выберите vision-модель (gemma3:4b, qwen2.5vl:3b, llava).`
          );
          step--;
          continue;
        }
        // Automatic fallback: if model rejects native tools, switch to fast Tag Protocol seamlessly!
        if (
          toolsParam &&
          err.statusCode === 400 &&
          /does not support tools|tool/i.test(err.message || '')
        ) {
          this.model.supportsTools = false;
          this.requestedProtocol = 'tag';
          this._syncSystemPrompt();
          onNotice(
            `Модель ${this.model.name} не поддерживает native tools — автоматически переключено на быстрый Tag-протокол.`
          );
          step--;
          continue;
        }
        throw err;
      } finally {
        if (signal) signal.removeEventListener('abort', onExternalAbort);
      }

      // Also catch case where loop was detected on the very last chunk before stream finished naturally
      if (loopHit && !signal?.aborted) {
        if (loopResets < maxLoopResets) {
          loopResets++;
          const nextPenalty = loopResets === 1 ? 1.22 : 1.32;
          let contextReset = false;
          if (loopResets === 1) {
            if (this.context.history.length > 4) this.context.compact(4);
          } else {
            this.context.clear();
            this.context.appendUser(finalUserText, shouldSendImages ? payload.images : null);
            contextReset = true;
          }
          const noticeMsg = contextReset
            ? `↻ Зацикливание ИИ (${loopHit.reason}) — выполнен полный автосброс контекста и перезапуск ответа (${loopResets}/${maxLoopResets}, repeat_penalty=${nextPenalty})...`
            : `↻ Зацикливание ИИ (${loopHit.reason}) — автоматический сброс ответа и перезапуск (${loopResets}/${maxLoopResets}, repeat_penalty=${nextPenalty})...`;
          onLoopReset({
            attempt: loopResets,
            maxAttempts: maxLoopResets,
            kind: loopHit.kind,
            source: loopHit.source,
            reason: loopHit.reason,
            pattern: loopHit.pattern,
            contextReset,
            repeatPenalty: nextPenalty,
            message: noticeMsg,
          });
          onNotice(noticeMsg);
          step--;
          continue;
        }
        onNotice(
          `⚠ Генерация остановлена из-за повторного зацикливания модели (${loopHit.reason}) после ${maxLoopResets} автосбросов.`
        );
        break;
      }

      parser.flush();
      lastMetrics = res.metrics;
      if (firstTtftMs === null) firstTtftMs = res.metrics.ttftMs;
      totalEvalCount += res.metrics.evalCount || 0;
      totalEvalMs += res.metrics.evalMs || 0;

      // Combine native tool calls, parsed XML/tool_call tags, and fallback JSON tool calls
      const nativeCalls = normalizeNativeToolCalls(res.toolCalls);
      let allCalls = [...nativeCalls, ...parser.toolCalls];
      if (allCalls.length === 0 && this.mode !== 'chat') {
        const fallbackCalls = extractFallbackToolCalls(res.content);
        if (fallbackCalls.length > 0) {
          allCalls = fallbackCalls;
        }
      }

      this.context.appendAssistant(
        res.content,
        nativeCalls.length > 0 ? res.toolCalls : null
      );

      // Estimate KV-cache efficiency
      let kvCachePct = null;
      if (step > 1 || this.context.history.length > 2) {
        const pe = res.metrics.promptEvalCount || 0;
        if (pe > 0 && estPromptTokens > 0 && pe < estPromptTokens) {
          kvCachePct = Math.max(0, Math.min(99, Math.round(((estPromptTokens - pe) / estPromptTokens) * 100)));
        }
      }
      lastMetrics.kvCachePct = kvCachePct;

      if (allCalls.length === 0) {
        if (parser.truncatedTag) {
          onNotice(
            `Внимание: тег <${parser.truncatedTag.tag}> не был завершён (возможно, модель остановилась раньше конца). Попросите продолжить.`
          );
          break;
        }

        // ANTI-IDLE GUARD: Catch small models pretending "Готово, создал!" or "У меня нет интернета" without calling any tool!
        if (expectsAction && toolExecutions === 0 && !retriedForIdle && step < this.maxSteps) {
          retriedForIdle = true;
          onNotice('Модель ответила текстом без реального действия — требую вызов инструмента...');
          const nudge =
            this.activeProtocol === 'native'
              ? 'ОШИБКА: Ты не вызвал ни одного инструмента — на ПК и в браузере НИЧЕГО не создано и не выполнено! У тебя ЕСТЬ полный доступ к ПК и реальному браузеру (инструмент browser). Прямо сейчас вызови нужный инструмент (browser, create_folder, write_file, edit_file, delete_file, move_file, copy_file, list_files, run_command) для выполнения запроса.'
              : 'ОШИБКА: Ты не вывел ни одного тега — на ПК и в браузере НИЧЕГО не создано и не выполнено! У тебя ЕСТЬ полный доступ к ПК и браузеру. Прямо сейчас выведи только рабочий тег без ``` (например: <browser action="open" url="https://..." /> или <browser action="search" query="..." /> или <mkdir path="папка" /> или <write path="файл.txt">\nтекст\n</write>).';
          this.context.appendUser(nudge);
          continue;
        }

        if (expectsAction && toolExecutions === 0 && retriedForIdle) {
          onNotice(
            'Внимание: модель не вызвала ни одного инструмента — действие не выполнено. Попробуйте /protocol tag или другую модель через /model.'
          );
        }
        break;
      }

      // Execute each requested tool call with permission checks
      let repeatedLoopDetected = false;
      const REPEATABLE_BROWSER_ACTIONS = new Set(['scroll', 'wait', 'snapshot', 'back', 'forward', 'reload', 'press', 'click']);
      for (const call of allCalls) {
        const isRepeatableBrowser =
          call.name === 'browser' && REPEATABLE_BROWSER_ACTIONS.has(String(call.arguments?.action || '').toLowerCase());
        const sig = `${call.name}:${JSON.stringify(call.arguments)}`;
        if (!isRepeatableBrowser && lastCallSignatures.has(sig)) {
          repeatedLoopDetected = true;
          const loopMsg = `Инструмент ${call.name} с этими же аргументами уже выполнялся на этом шаге. Подведи итог для пользователя или выбери другое действие.`;
          this.context.appendToolResult({
            protocol: nativeCalls.length > 0 ? 'native' : 'tag',
            toolName: call.name,
            toolCallId: call.id,
            output: loopMsg,
          });
          onNotice(`Защита от зацикливания: повторный вызов ${call.name} остановлен.`);
          continue;
        }
        lastCallSignatures.add(sig);

        const preview = await this.tools.preview(call.name, call.arguments);
        const permEval = this.permissions.evaluate(preview.action, {
          targetPath: preview.targetPath,
          secondaryPath: preview.secondaryPath,
          command: preview.command,
          url: preview.url,
        });

        let permitted = false;
        let wasAuto = false;

        if (permEval.decision === 'allow') {
          permitted = true;
          wasAuto = true;
        } else if (permEval.decision === 'deny') {
          permitted = false;
          this.permissions.recordAudit({
            action: preview.action,
            target: preview.displayPath,
            allowed: false,
            auto: true,
            note: permEval.reason,
          });
          const deniedRes = {
            ok: false,
            denied: true,
            displayPath: preview.displayPath,
            output: `Операция запрещена: ${permEval.reason}`,
          };
          onToolResult({ call, preview, result: deniedRes });
          this.context.appendToolResult({
            protocol: nativeCalls.length > 0 ? 'native' : 'tag',
            toolName: call.name,
            toolCallId: call.id,
            output: deniedRes.output,
          });
          continue;
        } else {
          const decision = await onPermissionRequest({ call, preview, permEval });
          if (decision === 'always') {
            permitted = true;
            if (!permEval.dangerous) {
              this.permissions.grantSessionPermission(preview.action, permEval.insideWorkspace);
            }
          } else if (decision === 'allow') {
            permitted = true;
          } else {
            permitted = false;
          }
        }

        if (!permitted) {
          this.permissions.recordAudit({
            action: preview.action,
            target: preview.displayPath,
            allowed: false,
            auto: false,
            note: 'Отклонено пользователем',
          });
          const rejectedRes = {
            ok: false,
            denied: true,
            displayPath: preview.displayPath,
            output: 'Пользователь отклонил выполнение этой операции.',
          };
          onToolResult({ call, preview, result: rejectedRes });
          this.context.appendToolResult({
            protocol: nativeCalls.length > 0 ? 'native' : 'tag',
            toolName: call.name,
            toolCallId: call.id,
            output: rejectedRes.output,
          });
          continue;
        }

        this.permissions.recordAudit({
          action: preview.action,
          target: preview.displayPath,
          allowed: true,
          auto: wasAuto,
          note: preview.summary,
        });

        const execResult = await this.tools.execute(call.name, call.arguments, { signal });
        toolExecutions++;
        if (execResult?.memoryChanged) {
          this._syncSystemPrompt();
        }
        onToolResult({ call, preview, result: execResult });

        this.context.appendToolResult({
          protocol: nativeCalls.length > 0 ? 'native' : 'tag',
          toolName: call.name,
          toolCallId: call.id,
          output: execResult.output,
        });

        // If a Vision-capable model took a browser screenshot, attach the visual PNG so it can literally SEE the webpage!
        if (call.name === 'browser' && execResult.ok && execResult.imageBase64 && this.model?.supportsVision) {
          this.context.appendUser(
            `[Скриншот страницы браузера ${execResult.browserUrl || ''} для визуального анализа]`,
            [execResult.imageBase64]
          );
        }
      }

      if (repeatedLoopDetected && step >= this.maxSteps - 1) {
        break;
      }

      if (step === this.maxSteps) {
        onNotice(`Достигнут лимит шагов агента (${this.maxSteps}). Введите «продолжай», если работа не завершена.`);
      }
    }

    const avgTokPerSec =
      totalEvalCount > 0 && totalEvalMs > 0
        ? Number((totalEvalCount / (totalEvalMs / 1000)).toFixed(1))
        : lastMetrics?.tokPerSec || 0;

    return {
      stepsRun,
      toolExecutions,
      loopResets,
      metrics: {
        ttftMs: firstTtftMs ?? lastMetrics?.ttftMs ?? 0,
        loadMs: lastMetrics?.loadMs ?? 0,
        evalCount: totalEvalCount,
        tokPerSec: avgTokPerSec,
        promptEvalCount: lastMetrics?.promptEvalCount ?? 0,
        kvCachePct: lastMetrics?.kvCachePct ?? null,
        provider: lastMetrics?.provider || 'ollama',
        nodeId: lastMetrics?.nodeId || 'local_ollama',
        nodeName: lastMetrics?.nodeName || '',
        nodeModel: lastMetrics?.nodeModel || '',
        failoverCount: lastMetrics?.failoverCount || 0,
      },
      contextUsage: this.context.getUsageStats(),
    };
  }
}
