import path from 'node:path';

/**
 * Ultra-compact native Ollama tool definitions (~260 tokens total vs 3,000+ in standard agents).
 * Used when protocol === 'native'.
 */
export const NATIVE_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read text file with line numbers',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          start_line: { type: 'integer' },
          end_line: { type: 'integer' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create or overwrite file',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          content: { type: 'string' },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Replace old_text with new_text (or start_line..end_line)',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          old_text: { type: 'string' },
          new_text: { type: 'string' },
          start_line: { type: 'integer' },
          end_line: { type: 'integer' },
        },
        required: ['path', 'new_text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_file',
      description: 'Delete file',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string' } },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: 'List files in folder',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          depth: { type: 'integer' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_files',
      description: 'Search text/regex in files',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          path: { type: 'string' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Run shell command',
      parameters: {
        type: 'object',
        properties: { command: { type: 'string' } },
        required: ['command'],
      },
    },
  },
];

/**
 * Build a 100% STATIC, ultra-compact system prompt so Ollama's KV cache
 * reuses the prefix across every turn without re-evaluating prompt tokens.
 *
 * Token budgets:
 * - chat mode:   ~35 tokens (identical to `ollama run`)
 * - native mode: ~125 tokens + ~260 tool tokens
 * - tag mode:    ~180 tokens total (zero Modelfile .Tools boilerplate!)
 */
export function buildSystemPrompt({ protocol = 'tag', mode = 'agent', workspaceDir = '' } = {}) {
  const folderName = path.basename(workspaceDir || process.cwd()) || '.';

  if (mode === 'chat') {
    return 'Ты — быстрый и точный AI-помощник программиста. Отвечай кратко, по делу и на языке пользователя.';
  }

  if (protocol === 'native') {
    return [
      `Ты — быстрый AI-кодер в проекте "${folderName}". Отвечай кратко на языке пользователя.`,
      'Используй инструменты только когда нужно читать, создавать, редактировать, удалять файлы или запускать команды.',
      'На обычные вопросы отвечай сразу текстом без инструментов.',
      'Перед edit_file сначала прочитай файл (read_file), если не знаешь его содержимое. Не выдумывай результаты инструментов.',
    ].join('\n');
  }

  // Ultra-fast Tag Protocol (~180 tokens, zero JSON escaping bugs for 3B-10B models!)
  return [
    `Ты — быстрый AI-кодер в проекте "${folderName}". Отвечай кратко на языке пользователя.`,
    'Для работы с файлами и командами выводи теги напрямую (без ```):',
    '<ls path="." />',
    '<read path="файл" start="1" end="150" />',
    '<grep query="текст" path="." />',
    '<write path="файл">',
    'содержимое файла',
    '</write>',
    '<edit path="файл">',
    '<old>',
    'старый фрагмент',
    '</old>',
    '<new>',
    'новый фрагмент',
    '</new>',
    '</edit>',
    '<delete path="файл" />',
    '<run>команда</run>',
    'Правила: на обычные вопросы отвечай сразу текстом без тегов; перед <edit> читай файл через <read>; после тега остановись и жди результат.',
  ].join('\n');
}

/**
 * Decide the optimal tool protocol for a model & mode.
 * For 3B-10B models, Tag Protocol avoids Ollama's heavy Modelfile .Tools boilerplate
 * and JSON escaping errors, giving console-level TTFT & higher accuracy on small models.
 */
export function chooseProtocol({ requested = 'auto', mode = 'agent', model = null } = {}) {
  if (mode === 'chat') return 'none';
  if (requested === 'tag' || requested === 'native') return requested;
  if (mode === 'fast') return 'tag';

  // In 'auto' + 'agent': use 'tag' for <=5B or non-tool models; 'tag' is also default
  // fast path for 3B-10B unless model explicitly has strong native tools & >=7B.
  // Actually, tag protocol works universally and matches console speed best on 3B-10B;
  // use native ONLY when model supports tools AND paramsB >= 10.5 (or user picked /protocol native).
  if (model && model.supportsTools && model.paramsB > 10.5) {
    return 'native';
  }
  return 'tag';
}

const EMPTY_TAGS = new Set(['read', 'ls', 'grep', 'delete']);
const BLOCK_TAGS = new Set(['write', 'edit', 'run', 'tool']);
const ALL_TAGS = [...EMPTY_TAGS, ...BLOCK_TAGS];

/**
 * Parse XML-like attributes: key="value", key='value', or key=value.
 */
export function parseTagAttributes(raw) {
  const attrs = {};
  const re = /([a-zA-Z_][a-zA-Z0-9_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? '';
    attrs[key] = val;
  }
  return attrs;
}

function stripOuterSingleNewlines(text) {
  let s = text;
  if (s.startsWith('\r\n')) s = s.slice(2);
  else if (s.startsWith('\n')) s = s.slice(1);
  if (s.endsWith('\r\n')) s = s.slice(0, -2);
  else if (s.endsWith('\n')) s = s.slice(0, -1);
  return s;
}

/**
 * Convert a parsed tag into a normalized tool call object: { name, arguments }.
 */
function buildToolCallFromTag(tagName, attrs, body = '') {
  switch (tagName) {
    case 'ls':
      return {
        name: 'list_files',
        arguments: {
          path: attrs.path || attrs.dir || '.',
          ...(attrs.depth ? { depth: Number(attrs.depth) } : {}),
        },
      };
    case 'read':
      return {
        name: 'read_file',
        arguments: {
          path: attrs.path || attrs.file || body.trim(),
          ...(attrs.start || attrs.start_line ? { start_line: Number(attrs.start || attrs.start_line) } : {}),
          ...(attrs.end || attrs.end_line ? { end_line: Number(attrs.end || attrs.end_line) } : {}),
        },
      };
    case 'grep':
      return {
        name: 'search_files',
        arguments: {
          query: attrs.query || attrs.pattern || body.trim(),
          path: attrs.path || attrs.dir || '.',
        },
      };
    case 'delete':
      return {
        name: 'delete_file',
        arguments: {
          path: attrs.path || attrs.file || body.trim(),
        },
      };
    case 'write':
      return {
        name: 'write_file',
        arguments: {
          path: attrs.path || attrs.file || '',
          content: stripOuterSingleNewlines(body),
        },
      };
    case 'run':
      return {
        name: 'run_command',
        arguments: {
          command: attrs.command || body.trim(),
        },
      };
    case 'edit': {
      const oldMatch = body.match(/<old>([\s\S]*?)<\/old>/i);
      const newMatch = body.match(/<new>([\s\S]*?)<\/new>/i);
      const args = {
        path: attrs.path || attrs.file || '',
      };
      if (oldMatch) {
        args.old_text = stripOuterSingleNewlines(oldMatch[1]);
        args.new_text = newMatch ? stripOuterSingleNewlines(newMatch[1]) : '';
      } else if (attrs.start || attrs.start_line) {
        args.start_line = Number(attrs.start || attrs.start_line);
        if (attrs.end || attrs.end_line) args.end_line = Number(attrs.end || attrs.end_line);
        args.new_text = stripOuterSingleNewlines(body);
      } else if (newMatch) {
        args.new_text = stripOuterSingleNewlines(newMatch[1]);
      } else {
        args.new_text = stripOuterSingleNewlines(body);
      }
      if (attrs.replace_all === 'true') args.replace_all = true;
      return { name: 'edit_file', arguments: args };
    }
    case 'tool': {
      const targetName = attrs.name || '';
      let parsedArgs = {};
      const trimmed = body.trim();
      if (trimmed) {
        try {
          parsedArgs = JSON.parse(trimmed);
        } catch {
          // Try extracting JSON object if wrapped slightly
          const objMatch = trimmed.match(/\{[\s\S]*\}/);
          if (objMatch) {
            try {
              parsedArgs = JSON.parse(objMatch[0]);
            } catch {
              parsedArgs = { raw: trimmed };
            }
          }
        }
      }
      return {
        name: normalizeToolAlias(targetName || parsedArgs.name || ''),
        arguments: parsedArgs.arguments || parsedArgs,
      };
    }
    default:
      return null;
  }
}

export function normalizeToolAlias(name) {
  const n = String(name || '').trim().toLowerCase();
  const aliases = {
    read: 'read_file',
    read_file: 'read_file',
    write: 'write_file',
    write_file: 'write_file',
    create_file: 'write_file',
    edit: 'edit_file',
    edit_file: 'edit_file',
    replace_file: 'edit_file',
    delete: 'delete_file',
    delete_file: 'delete_file',
    remove_file: 'delete_file',
    ls: 'list_files',
    list: 'list_files',
    list_files: 'list_files',
    grep: 'search_files',
    search: 'search_files',
    search_files: 'search_files',
    run: 'run_command',
    bash: 'run_command',
    shell: 'run_command',
    exec: 'run_command',
    run_command: 'run_command',
  };
  return aliases[n] || n;
}

/**
 * Normalize native Ollama tool_calls (handling stringified JSON arguments from 3B-8B models).
 */
export function normalizeNativeToolCalls(nativeCalls = []) {
  const normalized = [];
  for (const tc of nativeCalls) {
    const fn = tc?.function || tc;
    if (!fn?.name) continue;
    let args = fn.arguments ?? {};
    if (typeof args === 'string') {
      try {
        args = JSON.parse(args);
      } catch {
        args = {};
      }
    }
    normalized.push({
      id: tc.id || undefined,
      name: normalizeToolAlias(fn.name),
      arguments: args && typeof args === 'object' ? args : {},
    });
  }
  return normalized;
}

/**
 * Zero-lag incremental streaming parser for inline tool tags.
 *
 * Normal prose tokens pass straight through to `onText()` on every chunk with
 * zero artificial buffering. Only a `<` that matches a known tool tag prefix
 * holds up to ~8 characters of lookahead.
 */
export class StreamingToolParser {
  constructor({ enabled = true, onText = () => {}, onToolStart = () => {}, onToolCall = () => {} } = {}) {
    this.enabled = enabled;
    this.onText = onText;
    this.onToolStart = onToolStart;
    this.onToolCall = onToolCall;

    this.state = 'TEXT'; // 'TEXT' | 'OPEN_TAG' | 'BODY' | 'MAYBE_CLOSE_EMPTY'
    this.buf = '';
    this.currentTag = null;
    this.currentAttrsRaw = '';
    this.currentAttrs = null;
    this.currentBody = '';
    this.toolCalls = [];
    this.truncatedTag = null;
  }

  push(chunk) {
    if (!chunk) return;
    if (!this.enabled) {
      this.onText(chunk);
      return;
    }
    this.buf += chunk;
    this._drain(false);
  }

  flush() {
    if (!this.enabled) return;
    this._drain(true);

    if (this.state === 'TEXT' && this.buf) {
      this.onText(this.buf);
      this.buf = '';
    } else if (this.state === 'OPEN_TAG' && this.buf) {
      this.onText(`<${this.currentTag}${this.buf}`);
      this.buf = '';
      this.state = 'TEXT';
    } else if (this.state === 'MAYBE_CLOSE_EMPTY') {
      this._emitTagCall(this.currentTag, this.currentAttrs, '');
      const rest = this.buf;
      this.buf = '';
      this.state = 'TEXT';
      if (rest) this.onText(rest);
    } else if (this.state === 'BODY') {
      // Unclosed block tag at end of stream (likely hit token limit)
      this.truncatedTag = {
        tag: this.currentTag,
        attrs: this.currentAttrs,
      };
      this.buf = '';
      this.currentBody = '';
      this.state = 'TEXT';
    }
  }

  _emitTagCall(tagName, attrs, body) {
    const call = buildToolCallFromTag(tagName, attrs, body);
    if (call && call.name) {
      this.toolCalls.push(call);
      this.onToolCall(call);
    }
  }

  _drain(eof) {
    let progress = true;
    while (progress && this.buf.length > 0) {
      progress = false;

      if (this.state === 'TEXT') {
        const lt = this.buf.indexOf('<');
        if (lt === -1) {
          this.onText(this.buf);
          this.buf = '';
          break;
        }
        if (lt > 0) {
          this.onText(this.buf.slice(0, lt));
          this.buf = this.buf.slice(lt);
          progress = true;
          continue;
        }

        // buf starts with '<'
        const afterLt = this.buf.slice(1).toLowerCase();
        // Find if any known tag fully matches with a valid delimiter
        let matchedTag = null;
        let couldStillMatch = false;

        for (const tag of ALL_TAGS) {
          if (afterLt.startsWith(tag)) {
            if (afterLt.length === tag.length) {
              couldStillMatch = true;
            } else {
              const nextCh = afterLt[tag.length];
              if (nextCh === ' ' || nextCh === '>' || nextCh === '/' || nextCh === '\n' || nextCh === '\r' || nextCh === '\t') {
                matchedTag = tag;
                break;
              }
            }
          } else if (tag.startsWith(afterLt)) {
            couldStillMatch = true;
          }
        }

        if (matchedTag) {
          this.currentTag = matchedTag;
          this.buf = this.buf.slice(1 + matchedTag.length);
          this.currentAttrsRaw = '';
          this.state = 'OPEN_TAG';
          progress = true;
          continue;
        }

        if (couldStillMatch && !eof) {
          // Wait for more characters (at most ~7 bytes lookahead)
          break;
        }

        // Not a known tool tag (e.g. <div>, a < b, Array<string>) — emit '<' immediately!
        this.onText('<');
        this.buf = this.buf.slice(1);
        progress = true;
        continue;
      }

      if (this.state === 'OPEN_TAG') {
        // Scan for unquoted '>'
        let inQuote = null;
        let closeIdx = -1;
        for (let i = 0; i < this.buf.length; i++) {
          const ch = this.buf[i];
          if (inQuote) {
            if (ch === inQuote) inQuote = null;
          } else {
            if (ch === '"' || ch === "'") inQuote = ch;
            else if (ch === '>') {
              closeIdx = i;
              break;
            }
          }
        }

        if (closeIdx === -1) {
          if (this.buf.length > 1024) {
            // Bogus runaway '<tag ...' without closing '>'
            this.onText(`<${this.currentTag}${this.buf}`);
            this.buf = '';
            this.state = 'TEXT';
            progress = true;
          }
          break;
        }

        const header = this.buf.slice(0, closeIdx);
        this.buf = this.buf.slice(closeIdx + 1);

        const trimmedHeader = header.trim();
        const isSelfClosing = trimmedHeader.endsWith('/');
        const attrsStr = isSelfClosing ? trimmedHeader.slice(0, -1) : header;
        const attrs = parseTagAttributes(attrsStr);

        if (isSelfClosing) {
          this.onToolStart({ tag: this.currentTag, attrs });
          this._emitTagCall(this.currentTag, attrs, '');
          this.state = 'TEXT';
          progress = true;
          continue;
        }

        if (EMPTY_TAGS.has(this.currentTag)) {
          this.onToolStart({ tag: this.currentTag, attrs });
          this.currentAttrs = attrs;
          this.state = 'MAYBE_CLOSE_EMPTY';
          progress = true;
          continue;
        }

        // Block tag: write, edit, run, tool
        this.onToolStart({ tag: this.currentTag, attrs });
        this.currentAttrs = attrs;
        this.currentBody = '';
        this.state = 'BODY';
        progress = true;
        continue;
      }

      if (this.state === 'MAYBE_CLOSE_EMPTY') {
        // Some 3B models write <read path="a.js"></read> instead of <read path="a.js" />
        const closeToken = `</${this.currentTag}>`;
        const trimmedStart = this.buf.trimStart();
        const leadingWsLen = this.buf.length - trimmedStart.length;

        if (trimmedStart.toLowerCase().startsWith(closeToken)) {
          this.buf = this.buf.slice(leadingWsLen + closeToken.length);
          this._emitTagCall(this.currentTag, this.currentAttrs, '');
          this.state = 'TEXT';
          progress = true;
          continue;
        }

        if (!eof && (trimmedStart.length === 0 || closeToken.startsWith(trimmedStart.toLowerCase()))) {
          // Wait briefly in case closing tag is split across chunks
          if (leadingWsLen < 16) break;
        }

        // Not followed by </tag>; finalize the empty tag now and keep remaining buf as TEXT!
        this._emitTagCall(this.currentTag, this.currentAttrs, '');
        this.state = 'TEXT';
        progress = true;
        continue;
      }

      if (this.state === 'BODY') {
        this.currentBody += this.buf;
        this.buf = '';

        const closeRe = new RegExp(`</${this.currentTag}\\s*>`, 'i');
        const m = closeRe.exec(this.currentBody);
        if (m) {
          const bodyContent = this.currentBody.slice(0, m.index);
          const remainder = this.currentBody.slice(m.index + m[0].length);
          this.currentBody = '';
          this._emitTagCall(this.currentTag, this.currentAttrs, bodyContent);
          this.buf = remainder;
          this.state = 'TEXT';
          progress = true;
          continue;
        }
        break;
      }
    }
  }
}
