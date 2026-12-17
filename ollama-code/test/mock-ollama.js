import http from 'node:http';

export function createMockOllamaServer(options = {}) {
  const state = {
    requests: [],
    warmups: [],
    lastPrefixKey: null,
    lastPrefixLen: 0,
    rejectThink: Boolean(options.rejectThink),
    rejectToolsForModels: new Set(options.rejectToolsForModels || []),
    customChatHandler: options.customChatHandler || null,
    models: options.models || [
      {
        name: 'nomic-embed-text:latest',
        size: 274302450,
        details: { parameter_size: '137M', quantization_level: 'F16', family: 'nomic-bert' },
        capabilities: ['embedding'],
        contextLength: 2048,
      },
      {
        name: 'deepseek-r1:32b',
        size: 19851337809,
        details: { parameter_size: '32.8B', quantization_level: 'Q4_K_M', family: 'qwen2' },
        capabilities: ['completion', 'thinking'],
        contextLength: 32768,
      },
      {
        name: 'llama3.2:3b',
        size: 2019393189,
        details: { parameter_size: '3.2B', quantization_level: 'Q4_K_M', family: 'llama' },
        capabilities: ['completion', 'tools'],
        contextLength: 131072,
      },
      {
        name: 'qwen3:8b',
        size: 5225388164,
        details: { parameter_size: '8.2B', quantization_level: 'Q4_K_M', family: 'qwen3' },
        capabilities: ['completion', 'tools', 'thinking'],
        contextLength: 40960,
      },
      {
        name: 'qwen2.5-coder:7b',
        size: 4683087332,
        details: { parameter_size: '7.6B', quantization_level: 'Q4_K_M', family: 'qwen2' },
        capabilities: ['completion', 'tools'],
        contextLength: 32768,
      },
    ],
    loadedModels: options.loadedModels || ['qwen2.5-coder:7b'],
  };

  function readBody(req) {
    return new Promise((resolve) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        try {
          resolve(raw ? JSON.parse(raw) : {});
        } catch {
          resolve({});
        }
      });
    });
  }

  function computePromptEvalCount(messages) {
    const serialized = (messages || []).map((m) => `${m.role}:${m.content || ''}`);
    const fullText = serialized.join('\n');
    const totalEstTokens = Math.max(10, Math.ceil(fullText.length / 3.2));

    let sharedPrefix = '';
    if (state.lastPrefixKey) {
      const minLen = Math.min(state.lastPrefixKey.length, fullText.length);
      let i = 0;
      while (i < minLen && state.lastPrefixKey[i] === fullText[i]) i++;
      sharedPrefix = fullText.slice(0, i);
    }

    // Check if prefix matched at least 60% of previous context -> simulate llama.cpp KV cache hit!
    let evalCount = totalEstTokens;
    if (state.lastPrefixKey && sharedPrefix.length >= Math.floor(state.lastPrefixKey.length * 0.9)) {
      const deltaChars = Math.max(12, fullText.length - sharedPrefix.length);
      evalCount = Math.max(8, Math.ceil(deltaChars / 3.2));
    }

    state.lastPrefixKey = fullText;
    return evalCount;
  }

  const server = http.createServer(async (req, res) => {
    const url = req.url || '/';

    if (req.method === 'GET' && url === '/api/tags') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          models: state.models.map((m) => ({
            name: m.name,
            model: m.name,
            size: m.size,
            details: m.details,
            modified_at: '2026-10-01T10:00:00Z',
          })),
        })
      );
      return;
    }

    if (req.method === 'GET' && url === '/api/ps') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          models: state.loadedModels.map((name) => {
            const m = state.models.find((x) => x.name === name);
            return {
              name,
              model: name,
              size: m?.size || 4000000000,
              size_vram: m?.size || 4000000000,
              expires_at: '2026-12-10T23:59:00Z',
            };
          }),
        })
      );
      return;
    }

    if (req.method === 'POST' && url === '/api/show') {
      const body = await readBody(req);
      const m = state.models.find((x) => x.name === body.model);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          capabilities: m?.capabilities || ['completion'],
          template: m?.capabilities?.includes('tools') ? '{{- if .Tools }}tools{{- end }}' : '{{ .Prompt }}',
          model_info: {
            'general.context_length': m?.contextLength || 8192,
          },
        })
      );
      return;
    }

    if (req.method === 'POST' && url === '/api/pull') {
      const body = await readBody(req);
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      const steps = [
        { status: 'pulling manifest' },
        { status: 'downloading layer', total: 1000, completed: 400 },
        { status: 'downloading layer', total: 1000, completed: 1000 },
        { status: 'success' },
      ];
      for (const s of steps) {
        res.write(`${JSON.stringify(s)}\n`);
      }
      if (body.model && !state.models.some((x) => x.name === body.model)) {
        state.models.push({
          name: body.model,
          size: 2100000000,
          details: { parameter_size: '3.2B', quantization_level: 'Q4_K_M', family: 'qwen2' },
          capabilities: ['completion', 'tools'],
          contextLength: 32768,
        });
      }
      res.end();
      return;
    }

    if (req.method === 'POST' && url === '/api/chat') {
      const body = await readBody(req);
      state.requests.push(body);

      if (state.rejectThink && typeof body.think === 'boolean') {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'json: unknown field "think"' }));
        return;
      }

      if (Array.isArray(body.tools) && body.tools.length > 0 && state.rejectToolsForModels.has(body.model)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `${body.model} does not support tools` }));
        return;
      }

      // Warm-up or Unload call
      if (!Array.isArray(body.messages) || body.messages.length === 0) {
        if (body.keep_alive === 0 || body.keep_alive === '0') {
          state.loadedModels = state.loadedModels.filter((x) => x !== body.model);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ model: body.model, done: true, done_reason: 'unload' }));
          return;
        }
        state.warmups.push({ model: body.model, num_ctx: body.options?.num_ctx, keep_alive: body.keep_alive });
        if (!state.loadedModels.includes(body.model)) {
          state.loadedModels.push(body.model);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ model: body.model, done: true, done_reason: 'load' }));
        return;
      }

      const promptEvalCount = computePromptEvalCount(body.messages);
      let replySpec;

      if (state.customChatHandler) {
        replySpec = await state.customChatHandler(body, state);
      } else {
        replySpec = defaultMockChatBehavior(body);
      }

      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });

      if (replySpec.thinking) {
        const thinkChunks = replySpec.thinking.match(/.{1,6}/gs) || [replySpec.thinking];
        for (const chunk of thinkChunks) {
          res.write(`${JSON.stringify({ model: body.model, message: { role: 'assistant', content: '', thinking: chunk }, done: false })}\n`);
        }
      }

      if (replySpec.content) {
        // Chunk into small 4-char pieces (deliberately splits Cyrillic & XML tags!)
        const chunks = replySpec.content.match(/.{1,4}/gs) || [replySpec.content];
        for (const chunk of chunks) {
          res.write(`${JSON.stringify({ model: body.model, message: { role: 'assistant', content: chunk }, done: false })}\n`);
        }
      }

      if (Array.isArray(replySpec.tool_calls) && replySpec.tool_calls.length > 0) {
        res.write(
          `${JSON.stringify({
            model: body.model,
            message: { role: 'assistant', content: '', tool_calls: replySpec.tool_calls },
            done: false,
          })}\n`
        );
      }

      const evalCount = Math.max(8, Math.ceil(((replySpec.content || '').length + (replySpec.thinking || '').length) / 3.5));
      res.write(
        `${JSON.stringify({
          model: body.model,
          done: true,
          done_reason: 'stop',
          load_duration: 2_000_000,
          prompt_eval_count: promptEvalCount,
          prompt_eval_duration: promptEvalCount * 1_500_000,
          eval_count: evalCount,
          eval_duration: evalCount * 14_000_000, // ~71.4 tok/s
        })}\n`
      );
      res.end();
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  function defaultMockChatBehavior(body) {
    const msgs = body.messages || [];
    const lastEntry = msgs[msgs.length - 1] || {};
    const lastMsg = lastEntry.content || '';
    const isNative = Array.isArray(body.tools) && body.tools.length > 0;

    if (lastEntry.role === 'tool') {
      if (lastEntry.tool_name === 'write_file') {
        return { content: 'Файл успешно создан! Могу что-нибудь ещё поправить?' };
      }
      if (lastEntry.tool_name === 'create_folder') {
        return { content: 'Папка успешно создана!' };
      }
      if (lastEntry.tool_name === 'edit_file') {
        return { content: 'Готово! Изменение внесено в файл.' };
      }
      if (lastEntry.tool_name === 'read_file') {
        return {
          content: 'Вижу содержимое файла, обновляю приветствие.',
          tool_calls: [
            {
              id: 'tc_edit',
              function: {
                name: 'edit_file',
                arguments: {
                  path: 'hello.js',
                  old_text: 'console.log("Hello");',
                  new_text: 'console.log("Привет, мир!");',
                },
              },
            },
          ],
        };
      }
    }

    if (lastMsg.startsWith('[Результат write_file]')) {
      return { content: 'Файл успешно создан! Могу что-нибудь ещё поправить?' };
    }
    if (lastMsg.startsWith('[Результат create_folder]')) {
      return { content: 'Папка успешно создана!' };
    }
    if (lastMsg.startsWith('[Результат edit_file]')) {
      return { content: 'Готово! Изменение внесено в файл.' };
    }
    if (lastMsg.startsWith('[Результат read_file]')) {
      return {
        content:
          'Вижу содержимое файла, обновляю приветствие.\n' +
          '<edit path="hello.js">\n<old>\nconsole.log("Hello");\n</old>\n<new>\nconsole.log("Привет, мир!");\n</new>\n</edit>',
      };
    }

    if (/создай.*папк/i.test(lastMsg)) {
      if (isNative) {
        return {
          content: 'Создаю папку.',
          tool_calls: [
            { id: 'tc_mkdir', function: { name: 'create_folder', arguments: { path: 'test-folder' } } },
          ],
        };
      }
      return { content: 'Создаю папку.\n<mkdir path="test-folder" />' };
    }

    if (/создай.*hello\.js/i.test(lastMsg)) {
      if (isNative) {
        return {
          content: 'Создаю файл hello.js.',
          tool_calls: [
            {
              id: 'tc_write',
              function: {
                name: 'write_file',
                arguments: { path: 'hello.js', content: 'console.log("Hello");' },
              },
            },
          ],
        };
      }
      return {
        content:
          'Создаю файл hello.js.\n' +
          '<write path="hello.js">\nconsole.log("Hello");\n</write>',
      };
    }

    if (/измени.*hello\.js/i.test(lastMsg)) {
      if (isNative) {
        return {
          content: 'Читаю hello.js.',
          tool_calls: [
            { id: 'tc_read', function: { name: 'read_file', arguments: { path: 'hello.js' } } },
          ],
        };
      }
      return {
        content: 'Читаю hello.js.\n<read path="hello.js" />',
      };
    }

    return {
      content: 'function sum(arr) {\n  return arr.reduce((a, b) => a + b, 0);\n}',
    };
  }

  return {
    state,
    start() {
      return new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          resolve(`http://127.0.0.1:${addr.port}`);
        });
      });
    },
    stop() {
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}
