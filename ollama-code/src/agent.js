import {
  NATIVE_TOOLS,
  StreamingToolParser,
  buildSystemPrompt,
  chooseProtocol,
  normalizeNativeToolCalls,
} from './protocol.js';
import { expandAtFileMentions } from './tools.js';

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
    maxSteps = 8,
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
    this.activeProtocol = chooseProtocol({ requested: requestedProtocol, mode, model });
    this._syncSystemPrompt();
  }

  _syncSystemPrompt() {
    this.activeProtocol = chooseProtocol({
      requested: this.requestedProtocol,
      mode: this.mode,
      model: this.model,
    });
    const prompt = buildSystemPrompt({
      protocol: this.activeProtocol,
      mode: this.mode,
      workspaceDir: this.permissions.workspaceDir,
    });
    this.context.setSystemPrompt(prompt);
    this.context.setNumCtx(this.numCtx);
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

  refreshWorkspacePrompt() {
    this._syncSystemPrompt();
  }

  getActiveToolsForRequest() {
    if (this.mode === 'chat') return undefined;
    if (this.activeProtocol === 'native') return NATIVE_TOOLS;
    return undefined;
  }

  /**
   * Execute one full user turn (including multi-step tool execution if needed).
   */
  async runTurn(userInput, callbacks = {}) {
    const {
      signal = null,
      onFirstToken = () => {},
      onText = () => {},
      onThinking = () => {},
      onToolStart = () => {},
      onPermissionRequest = async () => 'deny',
      onToolResult = () => {},
      onNotice = () => {},
      onStepStart = () => {},
      onCompacted = () => {},
    } = callbacks;

    if (!this.model?.name) {
      throw new Error('Модель Ollama не выбрана. Используйте /model.');
    }

    // Expand @file references right into the message (saves an entire roundtrip!)
    const expanded = expandAtFileMentions(userInput, this.permissions);
    if (expanded.attached.length > 0) {
      onNotice(`Прикреплено к запросу: ${expanded.attached.join(', ')}`);
    }

    // Compact ONLY when >75% full to preserve Ollama KV cache across normal turns
    const compactRes = this.context.maybeAutoCompact();
    if (compactRes.compacted) {
      onCompacted(compactRes);
    }

    this.context.appendUser(expanded.text);

    const lastCallSignatures = new Set();
    let totalEvalCount = 0;
    let totalEvalMs = 0;
    let firstTtftMs = null;
    let lastMetrics = null;
    let stepsRun = 0;
    let toolExecutions = 0;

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

      const parser = new StreamingToolParser({
        enabled: this.mode !== 'chat',
        onText: (chunk) => {
          markFirst();
          onText(chunk);
        },
        onToolStart: (info) => {
          markFirst();
          onToolStart(info);
        },
      });

      const messages = this.context.buildMessages();
      const estPromptTokens = this.context.getEstimatedTokens();
      const toolsParam = this.getActiveToolsForRequest();
      const thinkParam = this.model.supportsThinking ? this.think : undefined;

      let res;
      try {
        res = await this.client.chatStream({
          model: this.model.name,
          messages,
          tools: toolsParam,
          options: {
            num_ctx: this.numCtx,
            temperature: this.mode === 'chat' ? 0.6 : 0.25,
            top_p: 0.9,
            repeat_penalty: 1.05,
          },
          think: thinkParam,
          keepAlive: '30m',
          signal,
          onThinking: (chunk) => {
            markFirst();
            onThinking(chunk);
          },
          onToken: (chunk) => {
            parser.push(chunk);
          },
        });
      } catch (err) {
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
          step--; // retry this step immediately with tag protocol
          continue;
        }
        throw err;
      }

      parser.flush();
      lastMetrics = res.metrics;
      if (firstTtftMs === null) firstTtftMs = res.metrics.ttftMs;
      totalEvalCount += res.metrics.evalCount || 0;
      totalEvalMs += res.metrics.evalMs || 0;

      // Combine native tool calls and parsed inline tag tool calls
      const nativeCalls = normalizeNativeToolCalls(res.toolCalls);
      const allCalls = [...nativeCalls, ...parser.toolCalls];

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
        }
        break;
      }

      // Execute each requested tool call with permission checks
      let repeatedLoopDetected = false;
      for (const call of allCalls) {
        const sig = `${call.name}:${JSON.stringify(call.arguments)}`;
        if (lastCallSignatures.has(sig)) {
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
          command: preview.command,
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
          // permEval.decision === 'ask'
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
        onToolResult({ call, preview, result: execResult });

        this.context.appendToolResult({
          protocol: nativeCalls.length > 0 ? 'native' : 'tag',
          toolName: call.name,
          toolCallId: call.id,
          output: execResult.output,
        });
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
      metrics: {
        ttftMs: firstTtftMs ?? lastMetrics?.ttftMs ?? 0,
        loadMs: lastMetrics?.loadMs ?? 0,
        evalCount: totalEvalCount,
        tokPerSec: avgTokPerSec,
        promptEvalCount: lastMetrics?.promptEvalCount ?? 0,
        kvCachePct: lastMetrics?.kvCachePct ?? null,
      },
      contextUsage: this.context.getUsageStats(),
    };
  }
}
