import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

import {
  OllamaClient,
  calculateOptimalNumCtx,
  discoverOllama,
  normalizeOllamaHost,
  parseParameterCountB,
} from '../src/ollama.js';
import {
  PERMISSION_MODES,
  PermissionManager,
  expandPath,
  getSystemPaths,
  isDangerousCommand,
} from '../src/permissions.js';
import {
  ToolExecutor,
  UndoManager,
  applySmartEdit,
  computeCompactDiff,
  expandAtFileMentions,
} from '../src/tools.js';
import {
  StreamingToolParser,
  buildSystemPrompt,
  chooseProtocol,
  detectActionIntent,
  extractFallbackToolCalls,
  isCasualConversationInput,
  normalizeNativeToolCalls,
  selectRelevantNativeTools,
} from '../src/protocol.js';
import { BrowserController, buildSearchUrl, normalizeUrl } from '../src/browser.js';
import { ContextManager, estimateTokens } from '../src/context.js';
import { AgentEngine, StreamLoopDetector, detectTextRepetitionLoop } from '../src/agent.js';
import {
  buildAttachmentPayload,
  getImageDimensions,
  processAttachmentBuffer,
} from '../src/attachments.js';
import { buildWebUiHtml } from '../src/web-ui.js';
import { getLocalLanAddresses, isAllowedHostHeader, startWebServer } from '../src/web-server.js';
import { parseCliArgs } from '../src/cli.js';
import { stripPeAuthenticode } from '../scripts/build-targets.mjs';
import { AppStorage, exportSessionContent } from '../src/storage.js';
import { SystemTelemetry, detectGpuVendor, isIntegratedGpuName, mergeDetectedGpus } from '../src/telemetry.js';
import { MCP_PRESETS, McpManager, discoverExternalMcpConfigs } from '../src/mcp.js';
import {
  CLOUD_MODES,
  CLOUD_STRATEGIES,
  CloudMeshManager,
  FREE_PROVIDER_PRESETS,
  classifyProviderError,
  convertOllamaMessagesToOpenAi,
  maskApiKey,
  parseKeyPool,
  parseRetryAfterMs,
} from '../src/cloud-mesh.js';
import {
  IMAGE_GEN_MODELS,
  MODEL_CATEGORIES,
  MODEL_LIBRARY,
  shouldShowContextMemoryWarning,
} from '../src/models-catalog.js';
import {
  GitHubManager,
  parseGitHubRepoRef,
  parseGitStatusPorcelain,
} from '../src/github.js';
import {
  WHISPER_MODELS,
  VoiceManager,
  buildJarvisVoicePromptHint,
  extractSpokenSentences,
  matchWakeWord,
  prepareSpeechText,
  selectWhisperReleaseAsset,
} from '../src/voice.js';
import {
  ImageGenManager,
  buildHardwareRecommendation,
  buildSdCliArgs,
  diagnoseSdError,
  estimateResourceUsage,
  extractZipBufferToDir,
  selectSdReleaseAsset,
  stripAnsiAndControl,
} from '../src/image-gen.js';
import {
  StreamingMarkdownRenderer,
  THEMES,
  getTheme,
  renderContextGauge,
  setTheme,
  stripAnsi,
} from '../src/ui.js';
import { createMockOllamaServer } from './mock-ollama.js';

async function makeTempDir(prefix = 'ollamacode-test-') {
  return await fsp.mkdtemp(path.join(os.tmpdir(), prefix));
}

describe('Ollama discovery, 3B-10B ranking & streaming client', () => {
  it('normalizes OLLAMA_HOST values cleanly', () => {
    assert.equal(normalizeOllamaHost('127.0.0.1:11434'), 'http://127.0.0.1:11434');
    assert.equal(normalizeOllamaHost('0.0.0.0:11434'), 'http://127.0.0.1:11434');
    assert.equal(normalizeOllamaHost('http://192.168.1.50:11434/'), 'http://192.168.1.50:11434');
    assert.equal(normalizeOllamaHost('localhost'), 'http://localhost:11434');
  });

  it('parses parameter counts accurately', () => {
    assert.equal(parseParameterCountB('7.6B'), 7.6);
    assert.equal(parseParameterCountB('3.2B'), 3.2);
    assert.equal(parseParameterCountB('670M'), 0.67);
    assert.ok(parseParameterCountB('', 4.5 * 1024 ** 3) > 5);
  });

  it('discovers mock Ollama, excludes embedding models, ranks 3B-10B loaded coding model #1', async () => {
    const mock = createMockOllamaServer();
    const baseUrl = await mock.start();
    try {
      const disc = await discoverOllama({ explicitHost: baseUrl });
      assert.equal(disc.connected, true);
      assert.equal(disc.models.length, 5);
      // #1 must be qwen2.5-coder:7b (in VRAM + 3B-10B + coding model)
      assert.equal(disc.recommendedModel.name, 'qwen2.5-coder:7b');
      assert.equal(disc.recommendedModel.isLoaded, true);
      assert.equal(disc.recommendedModel.isOptimalSize, true);
      assert.equal(disc.recommendedModel.isCodingModel, true);

      // Embedding model must be flagged and excluded from chatModels
      const embed = disc.models.find((m) => m.name === 'nomic-embed-text:latest');
      assert.equal(embed.isEmbedding, true);
      assert.ok(!disc.chatModels.some((m) => m.name === 'nomic-embed-text:latest'));

      // Smart num_ctx for 3B-10B stays fast (4096-8192, never 131072!)
      const ctx7b = calculateOptimalNumCtx(disc.recommendedModel);
      assert.ok(ctx7b >= 4096 && ctx7b <= 8192);

      // Warmup + keep_alive check
      const warm = await disc.client.warmupModel('qwen2.5-coder:7b', ctx7b, '30m');
      assert.equal(warm.ok, true);
      assert.equal(mock.state.warmups.length, 1);
      assert.equal(mock.state.warmups[0].num_ctx, ctx7b);
      assert.equal(mock.state.warmups[0].keep_alive, '30m');

      // Pull model streaming progress
      const events = [];
      const pullRes = await disc.client.pullModel('qwen2.5-coder:3b', {
        onProgress: (ev) => events.push(ev.status),
      });
      assert.equal(pullRes.ok, true);
      assert.ok(events.includes('success'));

      // Built-in speed benchmark
      const bench = await disc.client.runSpeedBenchmark({
        model: 'qwen2.5-coder:7b',
        numCtx: ctx7b,
        systemPrompt: buildSystemPrompt({ protocol: 'tag', mode: 'agent', workspaceDir: '/tmp/app' }),
      });
      assert.ok(bench.console.tokPerSec > 0);
      assert.ok(bench.agentWarm.tokPerSec > 0);
      // Warm KV cache prompt_eval_count should be smaller than cold turn!
      assert.ok(bench.agentWarm.promptEvalCount < bench.agentCold.promptEvalCount);

      disc.client.destroy();
    } finally {
      await mock.stop();
    }
  });

  it('auto-falls back cleanly when older Ollama rejects think parameter', async () => {
    const mock = createMockOllamaServer({ rejectThink: true });
    const baseUrl = await mock.start();
    const client = new OllamaClient(baseUrl);
    try {
      const res = await client.chatStream({
        model: 'qwen3:8b',
        messages: [{ role: 'user', content: 'привет' }],
        think: false,
        options: { num_ctx: 4096 },
      });
      assert.ok(res.content.length > 0);
      assert.equal(client.supportsThinkParam, false);
    } finally {
      client.destroy();
      await mock.stop();
    }
  });
});

describe('PermissionManager & filesystem safety', () => {
  it('enforces all 4 permission modes and dangerous command checks', async () => {
    const tmp = await makeTempDir();
    const outsidePath = path.join(os.tmpdir(), 'outside-ollamacode-check.txt');
    try {
      const pm = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.WORKSPACE_AUTO });

      // Workspace-auto: read/write/edit inside workspace allowed, delete/run & outside ask
      assert.equal(pm.evaluate('read', { targetPath: 'a.js' }).decision, 'allow');
      assert.equal(pm.evaluate('write', { targetPath: 'a.js' }).decision, 'allow');
      assert.equal(pm.evaluate('edit', { targetPath: 'a.js' }).decision, 'allow');
      assert.equal(pm.evaluate('delete', { targetPath: 'a.js' }).decision, 'ask');
      assert.equal(pm.evaluate('run', { command: 'npm test' }).decision, 'ask');
      assert.equal(pm.evaluate('write', { targetPath: outsidePath }).decision, 'ask');

      // Session grant works
      pm.grantSessionPermission('run', true);
      assert.equal(pm.evaluate('run', { command: 'npm test' }).decision, 'allow');
      // Dangerous command ALWAYS asks even with session grant or full-computer!
      assert.equal(isDangerousCommand('rm -rf /'), true);
      assert.equal(pm.evaluate('run', { command: 'rm -rf /' }).decision, 'ask');

      // Ask-each: read allowed, write asks
      pm.setMode(PERMISSION_MODES.ASK_EACH);
      assert.equal(pm.evaluate('read', { targetPath: 'a.js' }).decision, 'allow');
      assert.equal(pm.evaluate('write', { targetPath: 'a.js' }).decision, 'ask');

      // Full-computer: outside writes, mkdir/move/copy and normal commands allowed; catastrophic still asks
      pm.setMode(PERMISSION_MODES.FULL_COMPUTER);
      assert.equal(pm.evaluate('write', { targetPath: outsidePath }).decision, 'allow');
      assert.equal(pm.evaluate('mkdir', { targetPath: outsidePath }).decision, 'allow');
      assert.equal(pm.evaluate('move', { targetPath: outsidePath, secondaryPath: path.join(tmp, 'moved.txt') }).decision, 'allow');
      assert.equal(pm.evaluate('copy', { targetPath: outsidePath, secondaryPath: path.join(tmp, 'copied.txt') }).decision, 'allow');
      assert.equal(pm.evaluate('run', { command: 'node -v' }).decision, 'allow');
      assert.equal(pm.evaluate('run', { command: 'format C:' }).decision, 'ask');

      // Read-only: denies all writes/edits/deletes/mkdir/move/copy/commands
      pm.setMode(PERMISSION_MODES.READ_ONLY);
      assert.equal(pm.evaluate('read', { targetPath: 'a.js' }).decision, 'allow');
      assert.equal(pm.evaluate('write', { targetPath: 'a.js' }).decision, 'deny');
      assert.equal(pm.evaluate('mkdir', { targetPath: 'dir1' }).decision, 'deny');
      assert.equal(pm.evaluate('edit', { targetPath: 'a.js' }).decision, 'deny');
      assert.equal(pm.evaluate('run', { command: 'echo hi' }).decision, 'deny');

      // Path expansion (~, %ENVVAR%, quotes) & system paths
      process.env.OLLAMACODE_TEST_DIR = tmp;
      assert.equal(expandPath('"%OLLAMACODE_TEST_DIR%/sub"'), `${tmp}/sub`);
      assert.ok(expandPath('~/Desktop').startsWith(os.homedir()));
      delete process.env.OLLAMACODE_TEST_DIR;

      const sysPaths = getSystemPaths(tmp);
      assert.equal(sysPaths.workspace, tmp);
      assert.ok(sysPaths.desktop.includes('Desktop'));
      assert.ok(sysPaths.documents.includes('Documents'));

      // Smart Russian & English OS shortcut path resolution
      assert.equal(pm.resolveTargetPath('Рабочий стол/тест'), path.resolve(sysPaths.desktop, 'тест'));
      assert.equal(pm.resolveTargetPath('Desktop/note.txt'), path.resolve(sysPaths.desktop, 'note.txt'));
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

describe('Tools, smart 3B-10B edits, diffs, @file & UndoManager', () => {
  it('supports create, numbered read, exact/fuzzy/line-range edit, grep, ls, run, and full undo', async () => {
    const tmp = await makeTempDir();
    try {
      const pm = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.WORKSPACE_AUTO });
      const undo = new UndoManager();
      const tools = new ToolExecutor({ permissions: pm, undoManager: undo });

      // 1. write_file (nested dir creation)
      const wRes = await tools.execute('write_file', {
        path: 'src/math.js',
        content: 'export function add(a, b) {\n  return a + b;\n}\n',
      });
      assert.equal(wRes.ok, true);
      assert.equal(fs.existsSync(path.join(tmp, 'src/math.js')), true);

      // 2. read_file (with line numbers)
      const rRes = await tools.execute('read_file', { path: 'src/math.js' });
      assert.equal(rRes.ok, true);
      assert.match(rRes.output, /1\|export function add/);

      // 3. edit_file with fuzzy indentation (classic 3B-8B 4-space vs 2-space slip!)
      const eFuzzy = await tools.execute('edit_file', {
        path: 'src/math.js',
        old_text: 'export function add(a, b) {\n    return a + b;\n}', // 4 spaces instead of 2!
        new_text: 'export function add(a, b) {\n  return Number(a) + Number(b);\n}',
      });
      assert.equal(eFuzzy.ok, true);
      assert.equal(eFuzzy.strategy, 'fuzzy-indent');
      const afterFuzzy = await fsp.readFile(path.join(tmp, 'src/math.js'), 'utf8');
      assert.ok(afterFuzzy.includes('  return Number(a) + Number(b);'));

      // 4. edit_file with line-range
      const eLine = await tools.execute('edit_file', {
        path: 'src/math.js',
        start_line: 1,
        end_line: 1,
        new_text: 'export function sum(a, b) {',
      });
      assert.equal(eLine.ok, true);
      assert.equal(eLine.strategy, 'line-range');

      // 5. search_files & list_files
      const sRes = await tools.execute('search_files', { query: 'Number\\(a\\)' });
      assert.equal(sRes.ok, true);
      assert.match(sRes.output, /src\/math\.js:2:/);

      const lRes = await tools.execute('list_files', { path: '.' });
      assert.equal(lRes.ok, true);
      assert.match(lRes.output, /src\/math\.js/);

      // 6. @file mention expansion
      const exp = expandAtFileMentions('проверь @src/math.js пожалуйста', pm);
      assert.deepEqual(exp.attached, ['src/math.js']);
      assert.match(exp.text, /1\|export function sum/);

      // 7. run_command
      const runRes = await tools.execute('run_command', { command: 'node -e "console.log(2+2)"' });
      assert.equal(runRes.ok, true);
      assert.match(runRes.output, /4/);

      // 8. delete_file + undo restores deleted file, then undo reverts edits & creation!
      const delRes = await tools.execute('delete_file', { path: 'src/math.js' });
      assert.equal(delRes.ok, true);
      assert.equal(fs.existsSync(path.join(tmp, 'src/math.js')), false);

      const u1 = await undo.undoLast(); // restore deleted
      assert.equal(u1.ok, true);
      assert.equal(fs.existsSync(path.join(tmp, 'src/math.js')), true);

      await undo.undoLast(); // revert line-range edit
      await undo.undoLast(); // revert fuzzy edit
      const restoredOrig = await fsp.readFile(path.join(tmp, 'src/math.js'), 'utf8');
      assert.equal(restoredOrig, 'export function add(a, b) {\n  return a + b;\n}\n');

      await undo.undoLast(); // remove originally created file
      assert.equal(fs.existsSync(path.join(tmp, 'src/math.js')), false);
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('supports create_folder, move_file, copy_file, edit append, filename search, recursive delete & undo', async () => {
    const tmp = await makeTempDir();
    try {
      const pm = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.FULL_COMPUTER });
      const undo = new UndoManager();
      const tools = new ToolExecutor({ permissions: pm, undoManager: undo });

      // 1. create_folder (nested)
      const mkRes = await tools.execute('create_folder', { path: 'docs/notes' });
      assert.equal(mkRes.ok, true);
      assert.equal(fs.existsSync(path.join(tmp, 'docs/notes')), true);
      assert.ok(mkRes.fullPath.endsWith(path.join('docs', 'notes')));

      // 2. write_file + append via edit_file
      const wRes = await tools.execute('write_file', { path: 'docs/notes/todo.txt', content: 'Строка 1' });
      assert.equal(wRes.ok, true);
      const aRes = await tools.execute('edit_file', { path: 'docs/notes/todo.txt', append: true, new_text: 'Строка 2' });
      assert.equal(aRes.ok, true);
      assert.equal(aRes.strategy, 'append');
      assert.equal(await fsp.readFile(path.join(tmp, 'docs/notes/todo.txt'), 'utf8'), 'Строка 1\nСтрока 2');

      // 3. copy_file & move_file + filename search
      const cpRes = await tools.execute('copy_file', { from: 'docs/notes/todo.txt', to: 'docs/todo-copy.txt' });
      assert.equal(cpRes.ok, true);
      assert.equal(fs.existsSync(path.join(tmp, 'docs/todo-copy.txt')), true);

      const mvRes = await tools.execute('move_file', { from: 'docs/todo-copy.txt', to: 'docs/todo-renamed.txt' });
      assert.equal(mvRes.ok, true);
      assert.equal(fs.existsSync(path.join(tmp, 'docs/todo-copy.txt')), false);
      assert.equal(fs.existsSync(path.join(tmp, 'docs/todo-renamed.txt')), true);

      const nameSearch = await tools.execute('search_files', { query: 'todo-renamed' });
      assert.equal(nameSearch.ok, true);
      assert.match(nameSearch.output, /todo-renamed\.txt \[имя совпало\]/);

      // Undo move & copy
      const uMove = await undo.undoLast();
      assert.equal(uMove.ok, true);
      assert.equal(fs.existsSync(path.join(tmp, 'docs/todo-copy.txt')), true);
      const uCopy = await undo.undoLast();
      assert.equal(uCopy.ok, true);
      assert.equal(fs.existsSync(path.join(tmp, 'docs/todo-copy.txt')), false);

      // 4. Recursive delete_file on non-empty directory
      const delDir = await tools.execute('delete_file', { path: 'docs' });
      assert.equal(delDir.ok, true);
      assert.equal(fs.existsSync(path.join(tmp, 'docs')), false);
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('preserves CRLF line endings on Windows-style files', () => {
    const winFile = 'line1\r\nline2\r\nline3\r\n';
    const res = applySmartEdit(winFile, { old_text: 'line2', new_text: 'LINE_TWO' });
    assert.equal(res.ok, true);
    assert.equal(res.updated, 'line1\r\nLINE_TWO\r\nline3\r\n');
    const diff = computeCompactDiff(winFile, res.updated);
    assert.equal(diff.added, 1);
    assert.equal(diff.removed, 1);
  });
});

describe('StreamingToolParser (zero-lag & 1-char chunk stress test)', () => {
  it('streams normal prose immediately and parses all tag types across 1-char chunks', () => {
    const emittedText = [];
    const calls = [];
    const parser = new StreamingToolParser({
      enabled: true,
      onText: (t) => emittedText.push(t),
      onToolCall: (c) => calls.push(c),
    });

    const sample =
      'Привет! Проверю <div>HTML</div> и x < 5 и Array<string>.\n' +
      '<ls path="src" depth="2" />\n' +
      '<read path="app.js" start="1" end="50"></read>\n' +
      '<write path="demo.js">\nconst msg = "Привет <мир>";\nconsole.log(msg);\n</write>\n' +
      '<edit path="demo.js">\n<old>\nconsole.log(msg);\n</old>\n<new>\nconsole.info(msg);\n</new>\n</edit>\n' +
      '<grep query="msg" path="." />\n' +
      '<run>node demo.js</run>\n' +
      '<delete path="tmp.txt" />\n' +
      '<mkdir path="new_dir" />\n' +
      '<move from="a.txt" to="b.txt" />\n' +
      '<copy from="b.txt" to="c.txt" />\n' +
      '<tool name="read_file">{"path":"package.json"}</tool>\n' +
      '<tool_call>{"name":"create_folder","arguments":{"path":"qwen_dir"}}</tool_call>\n' +
      'Готово!';

    // Feed 1 character at a time!
    for (const ch of sample) {
      parser.push(ch);
    }
    parser.flush();

    const joinedText = emittedText.join('');
    assert.ok(joinedText.includes('Привет! Проверю <div>HTML</div> и x < 5 и Array<string>.'));
    assert.ok(joinedText.includes('Готово!'));
    assert.ok(!joinedText.includes('<write'));
    assert.ok(!joinedText.includes('</edit>'));
    assert.ok(!joinedText.includes('<tool_call>'));

    assert.equal(calls.length, 12);
    assert.deepEqual(calls[0], { name: 'list_files', arguments: { path: 'src', depth: 2 } });
    assert.deepEqual(calls[1], { name: 'read_file', arguments: { path: 'app.js', start_line: 1, end_line: 50 } });
    assert.equal(calls[2].name, 'write_file');
    assert.equal(calls[2].arguments.path, 'demo.js');
    assert.equal(calls[2].arguments.content, 'const msg = "Привет <мир>";\nconsole.log(msg);');
    assert.equal(calls[3].name, 'edit_file');
    assert.equal(calls[3].arguments.old_text, 'console.log(msg);');
    assert.equal(calls[3].arguments.new_text, 'console.info(msg);');
    assert.deepEqual(calls[4], { name: 'search_files', arguments: { query: 'msg', path: '.' } });
    assert.deepEqual(calls[5], { name: 'run_command', arguments: { command: 'node demo.js' } });
    assert.deepEqual(calls[6], { name: 'delete_file', arguments: { path: 'tmp.txt' } });
    assert.deepEqual(calls[7], { name: 'create_folder', arguments: { path: 'new_dir' } });
    assert.deepEqual(calls[8], { name: 'move_file', arguments: { from: 'a.txt', to: 'b.txt' } });
    assert.deepEqual(calls[9], { name: 'copy_file', arguments: { from: 'b.txt', to: 'c.txt' } });
    assert.deepEqual(calls[10], { name: 'read_file', arguments: { path: 'package.json' } });
    assert.deepEqual(calls[11], { name: 'create_folder', arguments: { path: 'qwen_dir' } });
  });

  it('keeps system prompt compact, prefers native tools when supported, extracts JSON fallbacks & detects action intent', () => {
    const tagPrompt = buildSystemPrompt({ protocol: 'tag', mode: 'agent', workspaceDir: '/app' });
    const nativePrompt = buildSystemPrompt({ protocol: 'native', mode: 'agent', workspaceDir: '/app' });
    const chatPrompt = buildSystemPrompt({ protocol: 'none', mode: 'chat', workspaceDir: '/app' });
    assert.ok(estimateTokens(tagPrompt) < 340, `Tag prompt too big: ${estimateTokens(tagPrompt)}`);
    assert.ok(estimateTokens(nativePrompt) < 260, `Native prompt too big: ${estimateTokens(nativePrompt)}`);
    assert.ok(estimateTokens(chatPrompt) < 60);

    // Native tools default for tool-capable models in agent mode; tag for non-tool models or fast mode
    assert.equal(chooseProtocol({ requested: 'auto', mode: 'agent', model: { paramsB: 7.6, supportsTools: true } }), 'native');
    assert.equal(chooseProtocol({ requested: 'auto', mode: 'agent', model: { paramsB: 7.6, supportsTools: false } }), 'tag');
    assert.equal(chooseProtocol({ requested: 'auto', mode: 'fast', model: { paramsB: 7.6, supportsTools: true } }), 'tag');
    assert.equal(chooseProtocol({ requested: 'tag', mode: 'agent', model: { paramsB: 7.6, supportsTools: true } }), 'tag');

    // Fallback JSON tool-call extraction (fenced, bare, flat JSON & alias args)
    const fromFence = extractFallbackToolCalls('Хорошо:\n```json\n{"name":"write_file","arguments":{"file_path":"note.txt","text":"Привет"}}\n```');
    assert.equal(fromFence[0].name, 'write_file');
    assert.equal(fromFence[0].arguments.path, 'note.txt');
    assert.equal(fromFence[0].arguments.content, 'Привет');
    const fromBare = extractFallbackToolCalls('{"name":"mkdir","arguments":{"path":"demo"}}');
    assert.deepEqual(fromBare, [{ name: 'create_folder', arguments: { path: 'demo' } }]);
    const fromFlat = extractFallbackToolCalls('{"tool":"create_folder","folder":"flat_dir"}');
    assert.equal(fromFlat[0].name, 'create_folder');
    assert.equal(fromFlat[0].arguments.path, 'flat_dir');

    // Action intent detection
    assert.equal(detectActionIntent('создай папку тест'), true);
    assert.equal(detectActionIntent('создай текстовый файл привет.txt на рабочем столе'), true);
    assert.equal(detectActionIntent('удали папку old'), true);
    assert.equal(detectActionIntent('запусти node -v'), true);
    assert.equal(detectActionIntent('что такое замыкания в JavaScript?'), false);
    assert.equal(detectActionIntent('привет, как дела?'), false);
  });
});

describe('ContextManager KV-cache stability & compaction', () => {
  it('stays strictly append-only until >75% num_ctx, then compacts cleanly', () => {
    const ctx = new ContextManager({ systemPrompt: 'STATIC_SYS', numCtx: 2048 });
    ctx.appendUser('Привет');
    ctx.appendAssistant('Здравствуйте!');
    const snap1 = ctx.buildMessages().map((m) => m.content);
    ctx.appendUser('Создай файл');
    const snap2 = ctx.buildMessages().map((m) => m.content);
    // Exact byte-identical prefix!
    assert.deepEqual(snap2.slice(0, snap1.length), snap1);
    assert.equal(ctx.maybeAutoCompact().compacted, false);

    // Fill >75% of 2048 tokens
    for (let i = 0; i < 10; i++) {
      ctx.appendUser(`Длинный вывод файла #${i}: ${'const x = 12345;\n'.repeat(40)}`);
      ctx.appendAssistant(`Понял шаг ${i}`);
    }
    const comp = ctx.maybeAutoCompact();
    assert.equal(comp.compacted, true);
    assert.ok(comp.after < comp.before);
    assert.equal(ctx.buildMessages()[0].content, 'STATIC_SYS');
  });
});

describe('AgentEngine end-to-end workflows (Tag, Native fallback, Permissions, Anti-loop)', () => {
  it('executes create + read + edit with high KV-cache reuse and fixed num_ctx', async () => {
    const tmp = await makeTempDir();
    const mock = createMockOllamaServer();
    const baseUrl = await mock.start();
    const client = new OllamaClient(baseUrl);

    try {
      const models = await client.listModels();
      const model = models.find((m) => m.name === 'qwen2.5-coder:7b');
      const pm = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.WORKSPACE_AUTO });
      const undo = new UndoManager();
      const tools = new ToolExecutor({ permissions: pm, undoManager: undo });
      const context = new ContextManager({ numCtx: 4096 });
      const agent = new AgentEngine({
        client,
        permissions: pm,
        tools,
        context,
        model,
        mode: 'agent',
        numCtx: 4096,
      });

      // Turn 1: create hello.js
      let streamed1 = '';
      const r1 = await agent.runTurn('создай файл hello.js', {
        onText: (t) => { streamed1 += t; },
      });
      assert.equal(r1.toolExecutions, 1);
      assert.ok(streamed1.includes('Создаю файл hello.js'));
      assert.equal(await fsp.readFile(path.join(tmp, 'hello.js'), 'utf8'), 'console.log("Hello");');

      // Turn 2: read + edit hello.js
      const r2 = await agent.runTurn('измени hello.js на русское приветствие');
      assert.equal(r2.toolExecutions, 2); // read_file + edit_file
      assert.equal(await fsp.readFile(path.join(tmp, 'hello.js'), 'utf8'), 'console.log("Привет, мир!");');

      // Verify KV-cache prefix reuse on follow-up steps and fixed num_ctx on every request!
      assert.ok(r2.metrics.kvCachePct !== null && r2.metrics.kvCachePct >= 50, `Expected KV cache hit, got ${r2.metrics.kvCachePct}`);
      for (const req of mock.state.requests) {
        assert.equal(req.options.num_ctx, 4096);
      }
    } finally {
      client.destroy();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('auto-switches from native tools to Tag protocol if model rejects tools (HTTP 400)', async () => {
    const tmp = await makeTempDir();
    const mock = createMockOllamaServer({ rejectToolsForModels: ['qwen2.5-coder:7b'] });
    const baseUrl = await mock.start();
    const client = new OllamaClient(baseUrl);

    try {
      const models = await client.listModels();
      const model = models.find((m) => m.name === 'qwen2.5-coder:7b');
      const pm = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.WORKSPACE_AUTO });
      const tools = new ToolExecutor({ permissions: pm });
      const context = new ContextManager({ numCtx: 4096 });
      const agent = new AgentEngine({
        client,
        permissions: pm,
        tools,
        context,
        model,
        requestedProtocol: 'native',
        numCtx: 4096,
      });

      const notices = [];
      const res = await agent.runTurn('создай файл hello.js', {
        onNotice: (m) => notices.push(m),
      });
      assert.equal(res.toolExecutions, 1);
      assert.equal(agent.activeProtocol, 'tag');
      assert.ok(notices.some((n) => n.includes('Tag-протокол')));
      assert.equal(fs.existsSync(path.join(tmp, 'hello.js')), true);
    } finally {
      client.destroy();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('handles native tool_calls, ask-each denials, and anti-loop guard', async () => {
    const tmp = await makeTempDir();
    let callCount = 0;
    const mock = createMockOllamaServer({
      customChatHandler: (body) => {
        callCount++;
        const last = body.messages[body.messages.length - 1];
        if (last.role === 'tool' && last.content.includes('отклонил')) {
          return { content: 'Хорошо, файл создавать не буду.' };
        }
        if (callCount === 1) {
          // Native tool call with stringified JSON arguments (common in 7B-8B models)
          return {
            tool_calls: [
              {
                id: 'tc_1',
                function: {
                  name: 'write_file',
                  arguments: JSON.stringify({ path: 'blocked.txt', content: 'secret' }),
                },
              },
            ],
          };
        }
        return { content: 'Завершено.' };
      },
    });
    const baseUrl = await mock.start();
    const client = new OllamaClient(baseUrl);

    try {
      const models = await client.listModels();
      const model = models.find((m) => m.name === 'qwen3:8b');
      const pm = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.ASK_EACH });
      const tools = new ToolExecutor({ permissions: pm });
      const context = new ContextManager({ numCtx: 4096 });
      const agent = new AgentEngine({
        client,
        permissions: pm,
        tools,
        context,
        model,
        requestedProtocol: 'native',
        numCtx: 4096,
      });

      let asked = false;
      let finalText = '';
      await agent.runTurn('создай blocked.txt', {
        onText: (t) => { finalText += t; },
        onPermissionRequest: async ({ preview }) => {
          asked = true;
          assert.equal(preview.displayPath, 'blocked.txt');
          return 'deny';
        },
      });
      assert.equal(asked, true);
      assert.equal(fs.existsSync(path.join(tmp, 'blocked.txt')), false);
      assert.ok(finalText.includes('не буду'));
    } finally {
      client.destroy();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('stops infinite repeated tool-call loops from small 3B models', async () => {
    const tmp = await makeTempDir();
    let step = 0;
    const mock = createMockOllamaServer({
      customChatHandler: (body) => {
        step++;
        const last = body.messages[body.messages.length - 1]?.content || '';
        if (last.includes('уже выполнялся')) {
          return { content: 'Понял, папка пуста.' };
        }
        // Small 3B model keeps repeating identical <ls path="." /> call
        return { content: '<ls path="." />' };
      },
    });
    const baseUrl = await mock.start();
    const client = new OllamaClient(baseUrl);

    try {
      const models = await client.listModels();
      const model = models.find((m) => m.name === 'llama3.2:3b');
      const pm = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.WORKSPACE_AUTO });
      const tools = new ToolExecutor({ permissions: pm });
      const context = new ContextManager({ numCtx: 4096 });
      const agent = new AgentEngine({ client, permissions: pm, tools, context, model, numCtx: 4096 });

      const notices = [];
      let text = '';
      const res = await agent.runTurn('покажи файлы', {
        onNotice: (n) => notices.push(n),
        onText: (t) => { text += t; },
      });

      assert.equal(res.toolExecutions, 1); // Executed once, blocked on repeat!
      assert.ok(notices.some((n) => n.includes('Защита от зацикливания')));
      assert.ok(text.includes('папка пуста'));
    } finally {
      client.destroy();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('catches idle text-only "Готово!" replies via Anti-Idle Guard and forces real disk creation', async () => {
    const tmp = await makeTempDir();
    let step = 0;
    const mock = createMockOllamaServer({
      customChatHandler: (body) => {
        step++;
        const last = body.messages[body.messages.length - 1];
        if (step === 1) {
          // Model lies / idles without calling any tool!
          return { content: 'Готово! Я создал папку test-folder и файл note.txt.' };
        }
        if (step === 2 && last.content.includes('НИЧЕГО не создано')) {
          // After Anti-Idle Guard nudge, model executes real tools!
          return {
            tool_calls: [
              { id: 'tc_dir', function: { name: 'create_folder', arguments: { path: 'test-folder' } } },
              { id: 'tc_file', function: { name: 'write_file', arguments: { path: 'test-folder/note.txt', content: 'Реальный файл!' } } },
            ],
          };
        }
        return { content: 'Теперь папка test-folder и файл test-folder/note.txt реально созданы на диске.' };
      },
    });
    const baseUrl = await mock.start();
    const client = new OllamaClient(baseUrl);

    try {
      const models = await client.listModels();
      const model = models.find((m) => m.name === 'qwen2.5-coder:7b');
      const pm = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.FULL_COMPUTER });
      const tools = new ToolExecutor({ permissions: pm });
      const context = new ContextManager({ numCtx: 4096 });
      const agent = new AgentEngine({ client, permissions: pm, tools, context, model, numCtx: 4096 });

      const notices = [];
      const res = await agent.runTurn('создай папку test-folder и текстовый файл note.txt', {
        onNotice: (n) => notices.push(n),
      });

      assert.equal(res.toolExecutions, 2);
      assert.ok(notices.some((n) => n.includes('без реального действия')));
      assert.equal(fs.existsSync(path.join(tmp, 'test-folder')), true);
      assert.equal(await fsp.readFile(path.join(tmp, 'test-folder', 'note.txt'), 'utf8'), 'Реальный файл!');
    } finally {
      client.destroy();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

describe('UI themes, context gauge & zero-lag StreamingMarkdownRenderer', () => {
  it('switches themes cleanly and renders context gauge', () => {
    assert.equal(setTheme('emerald'), true);
    assert.equal(getTheme().name, 'emerald');
    assert.equal(setTheme('amber'), true);
    assert.equal(getTheme().name, 'amber');
    assert.equal(setTheme('nonexistent'), false);
    assert.equal(setTheme('opencode'), true);
    assert.ok(Object.keys(THEMES).length >= 3);

    const g = stripAnsi(renderContextGauge(50, 10));
    assert.ok(g.includes('█████░░░░░'));
    assert.ok(g.includes('50%'));
  });

  it('streams markdown prose immediately and formats headings, lists, inline code, bold & fenced code across 1-char chunks', () => {
    const chunks = [];
    const md = new StreamingMarkdownRenderer({
      enabled: true,
      write: (s) => chunks.push(s),
    });

    const sample = [
      '## План работы',
      '- Создаём `app.js` с **быстрым** запуском',
      '```js',
      'const x = 42; // ответ',
      'function greet(name) { return "Привет " + name; }',
      '```',
      'Готово!',
    ].join('\n');

    for (const ch of sample) {
      md.push(ch);
    }
    md.flush();

    const plain = stripAnsi(chunks.join(''));
    assert.ok(plain.includes('План работы'));
    assert.ok(plain.includes('• Создаём app.js с быстрым запуском'));
    assert.ok(plain.includes('╭─ js '));
    assert.ok(plain.includes('│ const x = 42; // ответ'));
    assert.ok(plain.includes('│ function greet(name) { return "Привет " + name; }'));
    assert.ok(plain.includes('╰─'));
    assert.ok(plain.includes('Готово!'));
  });
});

/**
 * Helper to create a valid minimal ZIP archive buffer in memory (for DOCX / ZIP tests).
 */
function buildTestZip(files) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const { name, content } of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
    const compBuf = zlib.deflateRawSync(rawBuf);

    const lh = Buffer.alloc(30 + nameBuf.length);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(8, 8); // Deflate
    lh.writeUInt32LE(compBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(lh, 30);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt32LE(compBuf.length, 20);
    cd.writeUInt32LE(rawBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);

    localParts.push(lh, compBuf);
    cdParts.push(cd);
    offset += lh.length + compBuf.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

function buildMinimalPng(width = 320, height = 240) {
  const buf = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8;
  buf[25] = 2;
  return buf;
}

describe('Universal attachments (images, DOCX, PDF, ZIP, text, binaries) & live token speed', () => {
  it('parses PNG dimensions, extracts DOCX/PDF/ZIP/text content, and identifies binary files', async () => {
    // 1. PNG image
    const pngBuf = buildMinimalPng(640, 480);
    const dims = getImageDimensions(pngBuf);
    assert.equal(dims.width, 640);
    assert.equal(dims.height, 480);
    assert.equal(dims.format, 'PNG');

    const imgAtt = await processAttachmentBuffer({ name: 'screen.png', buffer: pngBuf, mimeType: 'image/png', persistUpload: false });
    assert.equal(imgAtt.kind, 'image');
    assert.equal(imgAtt.width, 640);
    assert.equal(imgAtt.height, 480);
    assert.equal(imgAtt.base64, pngBuf.toString('base64'));

    // 2. Real DOCX (ZIP + word/document.xml)
    const docxBuf = buildTestZip([
      {
        name: 'word/document.xml',
        content: '<w:document><w:body><w:p><w:r><w:t>Привет из Word!</w:t></w:r></w:p><w:p><w:r><w:t>Вторая строка.</w:t></w:r></w:p></w:body></w:document>',
      },
    ]);
    const docxAtt = await processAttachmentBuffer({ name: 'report.docx', buffer: docxBuf, persistUpload: false });
    assert.equal(docxAtt.kind, 'document');
    assert.ok(docxAtt.extractedText.includes('Привет из Word!'));
    assert.ok(docxAtt.extractedText.includes('Вторая строка.'));

    // 3. Minimal PDF with FlateDecode stream
    const pdfStream = zlib.deflateSync(Buffer.from('BT (Hello PDF World) Tj ET', 'latin1'));
    const pdfBuf = Buffer.concat([
      Buffer.from('%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n2 0 obj << /Filter /FlateDecode >>\nstream\n', 'latin1'),
      pdfStream,
      Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1'),
    ]);
    const pdfAtt = await processAttachmentBuffer({ name: 'manual.pdf', buffer: pdfBuf, persistUpload: false });
    assert.equal(pdfAtt.kind, 'document');
    assert.equal(pdfAtt.pageCount, 1);
    assert.ok(pdfAtt.extractedText.includes('Hello PDF World'));

    // 4. Arbitrary binary file (SQLite header)
    const sqliteBuf = Buffer.concat([Buffer.from('SQLite format 3\0', 'ascii'), Buffer.alloc(64)]);
    const binAtt = await processAttachmentBuffer({ name: 'data.sqlite', buffer: sqliteBuf, persistUpload: false });
    assert.equal(binAtt.kind, 'binary');
    assert.equal(binAtt.format, 'SQLite база данных');

    // Payload builder collects Ollama images[] and text metadata
    const payload = buildAttachmentPayload([imgAtt, docxAtt, binAtt], { supportsVision: true });
    assert.equal(payload.images.length, 1);
    assert.ok(payload.promptAppendix.includes('Привет из Word!'));
    assert.ok(payload.promptAppendix.includes('SQLite база данных'));
  });

  it('emits live onProgress token speed updates and forwards multimodal images[] to Vision models', async () => {
    const tmp = await makeTempDir();
    let capturedUserMsg = null;
    const mock = createMockOllamaServer({
      models: [
        {
          name: 'gemma3:4b',
          size: 3300000000,
          details: { parameter_size: '4.3B', quantization_level: 'Q4_K_M', family: 'gemma3' },
          capabilities: ['completion', 'vision'],
          contextLength: 32768,
        },
      ],
      loadedModels: ['gemma3:4b'],
      customChatHandler: (body) => {
        capturedUserMsg = body.messages.find((m) => m.role === 'user');
        return { content: 'На картинке вижу тестовый PNG 640x480 — всё отлично распознано!' };
      },
    });
    const baseUrl = await mock.start();
    const client = new OllamaClient(baseUrl);

    try {
      const models = await client.listModels();
      const visionModel = models.find((m) => m.name === 'gemma3:4b');
      assert.equal(visionModel.supportsVision, true);

      const pm = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.FULL_COMPUTER });
      const tools = new ToolExecutor({ permissions: pm });
      const context = new ContextManager({ numCtx: 4096 });
      const agent = new AgentEngine({ client, permissions: pm, tools, context, model: visionModel, numCtx: 4096 });

      const pngAtt = await processAttachmentBuffer({ name: 'pic.png', buffer: buildMinimalPng(640, 480), persistUpload: false });
      const progressEvents = [];
      const res = await agent.runTurn('Что на этом фото?', {
        attachments: [pngAtt],
        onProgress: (p) => progressEvents.push(p),
      });

      assert.ok(progressEvents.length >= 2, `Expected live progress events, got ${progressEvents.length}`);
      assert.ok(progressEvents.some((p) => p.tokens > 0));
      assert.equal(progressEvents[progressEvents.length - 1].phase, 'done');
      assert.ok(res.metrics.tokPerSec > 0);
      assert.ok(Array.isArray(capturedUserMsg.images) && capturedUserMsg.images.length === 1);
      assert.equal(capturedUserMsg.images[0], pngAtt.base64);
    } finally {
      client.destroy();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

describe('Visual Desktop Web UI & SSE Backend (startWebServer)', () => {
  it('serves valid HTML/JS, enforces session token, uploads files, streams live tok/s over SSE & creates real folders', async () => {
    const html = buildWebUiHtml({ sessionToken: 'tok123', version: '1.0.0' });
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch, 'Web UI HTML must include inline script');
    // Validate JS syntax cleanly
    new Function(scriptMatch[1]);

    const tmp = await makeTempDir();
    const mock = createMockOllamaServer();
    const mockUrl = await mock.start();
    const web = await startWebServer({
      workspaceDir: tmp,
      explicitHost: mockUrl,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      port: 0,
      storageDir: path.join(tmp, '.oc-store'),
    });

    try {
      // 1. HTML page served on GET /
      const rootRes = await fetch(`${web.url}/`);
      assert.equal(rootRes.status, 200);
      const rootText = await rootRes.text();
      assert.ok(rootText.includes('OllamaCode'));

      // 2. API requires X-OllamaCode-Token
      const unauth = await fetch(`${web.url}/api/state`);
      assert.equal(unauth.status, 401);

      const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };
      const stRes = await fetch(`${web.url}/api/state`, { headers });
      assert.equal(stRes.status, 200);
      const state = await stRes.json();
      assert.equal(state.connected, true);
      assert.equal(state.activeModel.name, 'qwen2.5-coder:7b');

      // 3. Upload a PNG image & a text file via /api/upload
      const upImg = await fetch(`${web.url}/api/upload`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: 'demo.png',
          mimeType: 'image/png',
          dataBase64: buildMinimalPng(120, 80).toString('base64'),
        }),
      });
      assert.equal(upImg.status, 200);
      const imgData = await upImg.json();
      assert.equal(imgData.attachment.kind, 'image');
      assert.equal(imgData.attachment.width, 120);

      // 4. Stream /api/chat over SSE: creates real folder + emits live progress events!
      const chatRes = await fetch(`${web.url}/api/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: 'создай папку test-folder',
          attachmentIds: [imgData.attachment.id],
        }),
      });
      assert.equal(chatRes.status, 200);
      const sseText = await chatRes.text();
      assert.ok(sseText.includes('event: progress'));
      assert.ok(sseText.includes('event: tool_result'));
      assert.ok(sseText.includes('event: done'));
      assert.equal(fs.existsSync(path.join(tmp, 'test-folder')), true);

      // 5. Multi-session tabs (create, switch, close) & Visual File Explorer + attach-path
      const newSessRes = await fetch(`${web.url}/api/sessions`, { method: 'POST', headers, body: '{}' });
      const newSessJson = await newSessRes.json();
      assert.equal(newSessJson.ok, true);
      assert.equal(newSessJson.sessions.length, 2);
      assert.equal(newSessJson.activeMessages.length, 0);

      // Switch back to first session and confirm messages persisted
      const firstId = newSessJson.sessions[0].id;
      const selRes = await fetch(`${web.url}/api/sessions/select`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ sessionId: firstId }),
      });
      const selJson = await selRes.json();
      assert.ok(selJson.activeMessages.length >= 2);

      // Visual file explorer sees test-folder + a real file we write
      await fsp.writeFile(path.join(tmp, 'sample.txt'), 'Контекст из файла!', 'utf8');
      const filesRes = await fetch(`${web.url}/api/files?path=${encodeURIComponent(tmp)}`, { headers });
      const filesJson = await filesRes.json();
      assert.equal(filesJson.ok, true);
      assert.ok(filesJson.entries.some((e) => e.name === 'test-folder' && e.isDir));
      assert.ok(filesJson.entries.some((e) => e.name === 'sample.txt' && !e.isDir));

      const attPathRes = await fetch(`${web.url}/api/attach-path`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ path: path.join(tmp, 'sample.txt') }),
      });
      const attPathJson = await attPathRes.json();
      assert.equal(attPathJson.ok, true);
      assert.equal(attPathJson.attachment.name, 'sample.txt');

      // 6. Undo works via /api/undo
      const undoRes = await fetch(`${web.url}/api/undo`, { method: 'POST', headers });
      const undoJson = await undoRes.json();
      assert.equal(undoJson.ok, true);
      assert.equal(fs.existsSync(path.join(tmp, 'test-folder')), false);
    } finally {
      await web.close();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

/**
 * Tiny zero-dep RFC 6455 Mock Chrome DevTools Protocol (CDP) server so automated tests exercise
 * real WebSocket JSON-RPC, Page.navigate, Runtime.evaluate, Input.dispatchMouseEvent, Input.insertText,
 * Page.captureScreenshot, and tab management on every OS (Linux & Windows CI) without flakiness.
 */
function createMockCdpServer(pngBuf) {
  let currentUrl = 'about:blank';
  let currentTitle = 'Blank';
  let typedText = '';
  const cdpLog = [];
  let tabs = [{ id: 'tab-1', type: 'page', title: 'Blank', url: 'about:blank' }];
  let nextTabSeq = 2;
  const openSockets = new Set();

  function sendWsText(socket, text) {
    const payload = Buffer.from(text, 'utf8');
    let head;
    if (payload.length < 126) {
      head = Buffer.from([0x81, payload.length]);
    } else if (payload.length < 65536) {
      head = Buffer.alloc(4);
      head[0] = 0x81;
      head[1] = 126;
      head.writeUInt16BE(payload.length, 2);
    } else {
      head = Buffer.alloc(10);
      head[0] = 0x81;
      head[1] = 127;
      head.writeBigUInt64BE(BigInt(payload.length), 2);
    }
    socket.write(Buffer.concat([head, payload]));
  }

  let port = 0;
  const server = http.createServer((req, res) => {
    const u = new URL(req.url || '/', 'http://127.0.0.1');
    if (u.pathname === '/json/list') {
      const payload = tabs.map((t) => ({
        ...t,
        webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/${t.id}`,
      }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(payload));
      return;
    }
    if (u.pathname.startsWith('/json/new')) {
      const targetUrl = decodeURIComponent((u.search || '').replace(/^\?/, '')) || 'about:blank';
      const id = `tab-${nextTabSeq++}`;
      const nt = { id, type: 'page', title: targetUrl, url: targetUrl };
      tabs.push(nt);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ...nt, webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/${id}` }));
      return;
    }
    if (u.pathname.startsWith('/json/close/')) {
      const id = u.pathname.slice('/json/close/'.length);
      tabs = tabs.filter((t) => t.id !== id);
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('Target is closing');
      return;
    }
    res.writeHead(404);
    res.end();
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const accept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );
    openSockets.add(socket);
    socket.on('close', () => openSockets.delete(socket));

    let buf = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      while (buf.length >= 2) {
        const opcode = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f;
        let off = 2;
        if (len === 126) {
          if (buf.length < 4) return;
          len = buf.readUInt16BE(2);
          off = 4;
        } else if (len === 127) {
          if (buf.length < 10) return;
          len = Number(buf.readBigUInt64BE(2));
          off = 10;
        }
        const mLen = masked ? 4 : 0;
        if (buf.length < off + mLen + len) return;
        let payload = Buffer.from(buf.subarray(off + mLen, off + mLen + len));
        if (masked) {
          const mask = buf.subarray(off, off + 4);
          for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
        }
        buf = buf.subarray(off + mLen + len);
        if (opcode === 0x8) {
          socket.end();
          return;
        }
        if (opcode !== 0x1) continue;

        const msg = JSON.parse(payload.toString('utf8'));
        cdpLog.push({ method: msg.method, params: msg.params });

        let result = {};
        if (msg.method === 'Page.navigate') {
          currentUrl = msg.params.url;
          currentTitle = `Страница: ${currentUrl}`;
          if (tabs[0]) {
            tabs[0].url = currentUrl;
            tabs[0].title = currentTitle;
          }
          result = { frameId: 'f1' };
          sendWsText(socket, JSON.stringify({ id: msg.id, result }));
          sendWsText(socket, JSON.stringify({ method: 'Page.loadEventFired', params: { timestamp: Date.now() / 1000 } }));
          continue;
        }
        if (msg.method === 'Input.insertText') {
          typedText += msg.params.text || '';
        } else if (msg.method === 'Page.captureScreenshot') {
          result = { data: pngBuf.toString('base64') };
        } else if (msg.method === 'Network.getCookies') {
          result = { cookies: [{ name: 'sid', value: 'demo123', domain: 'example.com' }] };
        } else if (msg.method === 'Runtime.evaluate') {
          const expr = String(msg.params.expression || '');
          if (expr.includes('data-oc-id') && expr.includes('scrollPct')) {
            result = {
              result: {
                value: {
                  url: currentUrl,
                  title: currentTitle,
                  scrollY: 0,
                  scrollHeight: 1600,
                  viewportHeight: 860,
                  scrollPct: 0,
                  elements: [
                    { ref: 1, tag: 'input', type: 'text', label: 'Поиск', placeholder: 'Поиск...', value: typedText, inViewport: true },
                    { ref: 2, tag: 'button', type: '', label: 'Найти', inViewport: true },
                    { ref: 3, tag: 'a', type: '', label: 'Новости', href: 'https://example.com/news', inViewport: true },
                  ],
                  text: `Добро пожаловать на ${currentUrl}. Введено: ${typedText}`,
                },
              },
            };
          } else if (expr.includes('scrollIntoView')) {
            result = { result: { value: { found: true, x: 320, y: 240, tag: 'button', desc: 'button "Найти"' } } };
          } else if (expr.includes('document.title')) {
            result = { result: { value: currentTitle } };
          } else {
            result = { result: { value: { ok: true, typedText } } };
          }
        }
        sendWsText(socket, JSON.stringify({ id: msg.id, result }));
      }
    });
  });

  return {
    cdpLog,
    getTypedText: () => typedText,
    async start() {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      port = server.address().port;
      return port;
    },
    async stop() {
      for (const s of openSockets) s.destroy();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

describe('Full Browser Control (CDP WebSocket, HTTP Fallback, Protocol & Web API)', () => {
  it('parses <browser> tags, normalizes browser aliases, detects web action intents & enforces browser permissions', async () => {
    // 1. StreamingToolParser parses self-closing, block eval, and unclosed browser tags across 1-char chunks
    const calls = [];
    const p = new StreamingToolParser({ onToolCall: (c) => calls.push(c) });
    const stream =
      'Открываю сайт: <browser action="open" url="https://example.com" /> ' +
      '<browser action="eval">return document.title;</browser> ' +
      '<browser action="search" query="курс доллара">';
    for (const ch of stream) p.push(ch);
    p.flush();

    assert.equal(calls.length, 3);
    assert.equal(calls[0].name, 'browser');
    assert.equal(calls[0].arguments.action, 'open');
    assert.equal(calls[0].arguments.url, 'https://example.com');
    assert.equal(calls[1].arguments.action, 'eval');
    assert.equal(calls[1].arguments.code, 'return document.title;');
    assert.equal(calls[2].arguments.action, 'search');
    assert.equal(calls[2].arguments.query, 'курс доллара');

    // 2. Alias normalization for small models inventing open_url / web_search / browser_click
    const norm = normalizeNativeToolCalls([
      { function: { name: 'open_url', arguments: { site: 'youtube.com' } } },
      { function: { name: 'web_search', arguments: { q: 'новости' } } },
      { function: { name: 'browser_click', arguments: { element: '[5]' } } },
    ]);
    assert.equal(norm[0].name, 'browser');
    assert.equal(norm[0].arguments.action, 'open');
    assert.equal(norm[0].arguments.url, 'youtube.com');
    assert.equal(norm[1].name, 'browser');
    assert.equal(norm[1].arguments.action, 'search');
    assert.equal(norm[1].arguments.query, 'новости');
    assert.equal(norm[2].name, 'browser');
    assert.equal(norm[2].arguments.action, 'click');
    assert.equal(norm[2].arguments.ref, 5);

    // 3. URL & search helpers + intent detection
    assert.equal(normalizeUrl('github.com'), 'https://github.com');
    assert.ok(buildSearchUrl('музыка', 'youtube').includes('youtube.com/results'));
    assert.equal(detectActionIntent('зайди на youtube.com и найди музыку'), true);
    assert.equal(detectActionIntent('погугли курс доллара сегодня'), true);
    assert.equal(detectActionIntent('что такое замыкание в js?'), false);

    // 4. Permission modes for browser_read vs browser_act
    const tmp = await makeTempDir();
    try {
      const pm = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.FULL_COMPUTER });
      assert.equal(pm.evaluate('browser_read').decision, 'allow');
      assert.equal(pm.evaluate('browser_act').decision, 'allow');

      pm.setMode(PERMISSION_MODES.READ_ONLY);
      assert.equal(pm.evaluate('browser_read').decision, 'allow');
      assert.equal(pm.evaluate('browser_act').decision, 'deny');

      pm.setMode(PERMISSION_MODES.WORKSPACE_AUTO);
      assert.equal(pm.evaluate('browser_read').decision, 'allow');
      assert.equal(pm.evaluate('browser_act').decision, 'ask');
      pm.grantSessionPermission('browser_act', true);
      assert.equal(pm.evaluate('browser_act').decision, 'allow');
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('controls a browser end-to-end over real CDP WebSocket (open, click, Cyrillic type, eval, screenshot, tabs, cookies)', async () => {
    const tmp = await makeTempDir();
    const pngBuf = buildMinimalPng(320, 200);
    const mockCdp = createMockCdpServer(pngBuf);
    const cdpPort = await mockCdp.start();

    const br = new BrowserController({
      cdpPort,
      shotsDir: path.join(tmp, 'shots'),
      downloadsDir: path.join(tmp, 'downloads'),
    });

    try {
      // 1. Open site -> receives numbered snapshot
      const openRes = await br.execute('open', { url: 'example.com' });
      assert.equal(openRes.ok, true);
      assert.equal(openRes.url, 'https://example.com');
      assert.ok(openRes.output.includes('[1] input[text]'));
      assert.ok(openRes.output.includes('[2] button "Найти"'));

      // 2. Type Russian Cyrillic text via real Input.insertText + submit Enter
      const typeRes = await br.execute('type', { ref: 1, value: 'Привет мир', submit: true });
      assert.equal(typeRes.ok, true);
      assert.equal(mockCdp.getTypedText(), 'Привет мир');
      assert.ok(mockCdp.cdpLog.some((c) => c.method === 'Input.insertText' && c.params.text === 'Привет мир'));

      // 3. Click element [2] via real Input.dispatchMouseEvent
      const clickRes = await br.execute('click', { ref: 2 });
      assert.equal(clickRes.ok, true);
      assert.ok(mockCdp.cdpLog.some((c) => c.method === 'Input.dispatchMouseEvent' && c.params.type === 'mousePressed'));

      // 4. Execute arbitrary JavaScript
      const evalRes = await br.execute('eval', { code: 'document.title' });
      assert.equal(evalRes.ok, true);
      assert.ok(evalRes.output.includes('Страница: https://example.com'));

      // 5. Capture real PNG screenshot to disk
      const shotRes = await br.execute('screenshot', {});
      assert.equal(shotRes.ok, true);
      assert.ok(shotRes.screenshotId);
      assert.equal(fs.existsSync(shotRes.path), true);
      assert.equal((await fsp.readFile(shotRes.path)).equals(pngBuf), true);

      // 6. Manage tabs (new_tab, tabs, switch_tab, close_tab) & cookies
      const nt = await br.execute('new_tab', { url: 'https://github.com' });
      assert.equal(nt.ok, true);
      const list = await br.execute('tabs', {});
      assert.equal(list.tabs.length, 2);
      const sw = await br.execute('switch_tab', { tab: 0 });
      assert.equal(sw.ok, true);
      const cl = await br.execute('close_tab', { tab: 1 });
      assert.equal(cl.ok, true);
      const ck = await br.execute('cookies', {});
      assert.equal(ck.ok, true);
      assert.ok(ck.output.includes('sid=demo123'));
    } finally {
      await br.close();
      await mockCdp.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('gracefully falls back to HTTP mode when no browser binary exists (open, follow link, back, download)', async () => {
    const tmp = await makeTempDir();
    const site = http.createServer((req, res) => {
      if (req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<html><head><title>Главная</title></head><body><h1>Привет!</h1><a href="/page2">Вторая страница</a></body></html>');
      } else if (req.url === '/page2') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<html><head><title>Страница 2</title></head><body><p>Успешно перешли по ссылке!</p></body></html>');
      } else if (req.url === '/file.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Содержимое скачанного файла');
      } else {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise((r) => site.listen(0, '127.0.0.1', r));
    const sitePort = site.address().port;

    const br = new BrowserController({
      browserPath: path.join(tmp, 'non-existent-browser-bin'),
      downloadsDir: path.join(tmp, 'dl'),
    });
    // Force HTTP fallback deterministically regardless of host-installed Chrome
    br.ensureReady = async () => {
      br.mode = 'http-fallback';
      return 'http-fallback';
    };

    try {
      const r1 = await br.execute('open', { url: `http://127.0.0.1:${sitePort}/` });
      assert.equal(r1.ok, true);
      assert.equal(r1.title, 'Главная');
      assert.ok(r1.output.includes('Вторая страница'));

      const r2 = await br.execute('click', { ref: 1 });
      assert.equal(r2.ok, true);
      assert.equal(r2.title, 'Страница 2');
      assert.ok(r2.output.includes('Успешно перешли по ссылке!'));

      const rBack = await br.execute('back', {});
      assert.equal(rBack.ok, true);
      assert.equal(rBack.title, 'Главная');

      const rDl = await br.execute('download', { url: `http://127.0.0.1:${sitePort}/file.txt` });
      assert.equal(rDl.ok, true);
      assert.equal(await fsp.readFile(rDl.path, 'utf8'), 'Содержимое скачанного файла');
    } finally {
      await br.close();
      await new Promise((r) => site.close(r));
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('exposes /api/browser/* endpoints, serves live screenshots, attaches screenshots & runs browser tool in SSE chat', async () => {
    const tmp = await makeTempDir();
    const pngBuf = buildMinimalPng(240, 160);
    const mockCdp = createMockCdpServer(pngBuf);
    const cdpPort = await mockCdp.start();

    const br = new BrowserController({ cdpPort, shotsDir: path.join(tmp, 'shots') });
    let chatTurn = 0;
    const mock = createMockOllamaServer({
      customChatHandler: () => {
        chatTurn++;
        if (chatTurn === 1) {
          return {
            content: '',
            tool_calls: [{ function: { name: 'browser', arguments: { action: 'screenshot' } } }],
          };
        }
        return { content: 'Скриншот сайта готов!' };
      },
    });
    const mockUrl = await mock.start();
    const web = await startWebServer({
      workspaceDir: tmp,
      explicitHost: mockUrl,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      port: 0,
      browser: br,
      storageDir: path.join(tmp, '.oc-store'),
    });

    try {
      const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };

      // 1. Direct drawer action: open website + auto-screenshot
      const actRes = await fetch(`${web.url}/api/browser/action`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'open', url: 'https://example.com' }),
      });
      const actJson = await actRes.json();
      assert.equal(actJson.ok, true);
      assert.equal(actJson.browser.running, true);
      assert.ok(actJson.browser.lastScreenshot?.imageUrl);

      // 2. Fetch live screenshot image via /api/browser/shot/:id?token=...
      const imgRes = await fetch(`${web.url}${actJson.browser.lastScreenshot.imageUrl}`);
      assert.equal(imgRes.status, 200);
      assert.equal(imgRes.headers.get('content-type'), 'image/png');
      assert.equal(Buffer.from(await imgRes.arrayBuffer()).equals(pngBuf), true);

      // 3. Attach live browser screenshot into chat composer
      const attRes = await fetch(`${web.url}/api/browser/attach-shot`, {
        method: 'POST',
        headers,
        body: '{}',
      });
      const attJson = await attRes.json();
      assert.equal(attJson.ok, true);
      assert.equal(attJson.attachment.kind, 'image');
      assert.equal(attJson.attachment.width, 240);

      // 4. AI executes browser screenshot via SSE /api/chat and returns screenshotUrl in tool_result!
      const chatRes = await fetch(`${web.url}/api/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ message: 'сделай скриншот сайта' }),
      });
      const sse = await chatRes.text();
      assert.ok(sse.includes('event: tool_result'));
      assert.ok(sse.includes('/api/browser/shot/'));
      const streamedText = sse
        .split('\n\n')
        .filter((blk) => blk.startsWith('event: text'))
        .map((blk) => {
          const d = blk.split('\n').find((l) => l.startsWith('data:'));
          return d ? JSON.parse(d.slice(5)).chunk || '' : '';
        })
        .join('');
      assert.ok(streamedText.includes('Скриншот сайта готов!'), `Got streamedText: ${streamedText}`);
    } finally {
      await web.close();
      await mock.stop();
      await mockCdp.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// Helper: build a real minimal ZIP buffer (method 0 stored + method 8 deflate) for testing extractZipBufferToDir
function makeTestZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const rawBuf = Buffer.from(e.data || '');
    const compMethod = e.deflate ? 8 : 0;
    const compBuf = e.deflate ? zlib.deflateRawSync(rawBuf) : rawBuf;

    // Local file header (30 bytes + name)
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(compMethod, 8);
    lh.writeUInt32LE(0, 14);
    lh.writeUInt32LE(compBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    localParts.push(lh, nameBuf, compBuf);

    // Central directory header (46 bytes + name)
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(compMethod, 10);
    ch.writeUInt32LE(0, 16);
    ch.writeUInt32LE(compBuf.length, 20);
    ch.writeUInt32LE(rawBuf.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt32LE(offset, 42);
    centralParts.push(ch, nameBuf);

    offset += lh.length + nameBuf.length + compBuf.length;
  }

  const cdBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

describe('Model Library (Abliterated), Local Image Gen, Context Warning & Emerald Theme', () => {
  it('provides a large verified model catalog with abliterated LLMs, uncensored image-gen models, and accurate 7B context memory warning', () => {
    assert.ok(MODEL_LIBRARY.length >= 40, `Expected >=40 models, got ${MODEL_LIBRARY.length}`);
    assert.ok(MODEL_CATEGORIES.some((c) => c.id === 'abliterated'));
    assert.ok(MODEL_CATEGORIES.some((c) => c.id === 'image-gen'));

    const abliterated = MODEL_LIBRARY.filter((m) => m.abliterated);
    assert.ok(abliterated.length >= 20, `Expected >=20 abliterated/uncensored models, got ${abliterated.length}`);
    assert.ok(abliterated.some((m) => m.name.includes('huihui_ai/qwen3.5-abliterated')));
    assert.ok(abliterated.some((m) => m.name.includes('huihui_ai/qwen2.5-coder-abliterate')));
    assert.ok(abliterated.some((m) => m.name.includes('dolphin')));

    // Unique model names
    const uniqueNames = new Set(MODEL_LIBRARY.map((m) => m.name));
    assert.equal(uniqueNames.size, MODEL_LIBRARY.length);

    // Uncensored image generation checkpoints
    assert.ok(IMAGE_GEN_MODELS.length >= 8);
    const unfilteredImg = IMAGE_GEN_MODELS.filter((m) => m.uncensored);
    assert.ok(unfilteredImg.length >= 6);
    for (const m of IMAGE_GEN_MODELS) {
      assert.ok(m.url.startsWith('https://huggingface.co/'), `Invalid URL: ${m.url}`);
      assert.ok(m.filename.endsWith('.safetensors'));
    }

    // Exact context warning rules for 7b+ models at 8192 / 16384
    assert.equal(shouldShowContextMemoryWarning({ name: 'qwen2.5-coder:7b', parameterCountB: 7 }, 8192), true);
    assert.equal(shouldShowContextMemoryWarning({ name: 'qwen2.5-coder:7b', parameterCountB: 7 }, 16384), true);
    assert.equal(shouldShowContextMemoryWarning({ name: 'qwen2.5-coder:7b', parameterCountB: 7 }, 4096), false);
    assert.equal(shouldShowContextMemoryWarning({ name: 'qwen2.5-coder:7b', parameterCountB: 7 }, 6144), false);
    assert.equal(shouldShowContextMemoryWarning({ name: 'qwen2.5-coder:3b', parameterCountB: 3 }, 8192), false);
    assert.equal(shouldShowContextMemoryWarning({ name: 'qwen2.5-coder:3b', parameterCountB: 3 }, 16384), false);
    assert.equal(shouldShowContextMemoryWarning({ name: 'huihui_ai/qwen2.5-coder-abliterate:7b' }, 8192), true);
    assert.equal(shouldShowContextMemoryWarning({ name: 'dolphin-llama3:8b' }, 16384), true);
    assert.equal(shouldShowContextMemoryWarning(null, 16384), false);
  });

  it('extracts ZIP archives safely (stored + deflate + Zip-Slip guard) and selects platform stable-diffusion.cpp releases', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-zip-test-'));
    try {
      const zipBuf = makeTestZipBuffer([
        { name: 'bin/sd-cli.txt', data: 'stored-payload', deflate: false },
        { name: 'readme.md', data: 'compressed-hello-'.repeat(40), deflate: true },
        { name: '../zip-slip-evil.txt', data: 'blocked', deflate: false },
      ]);
      const extracted = await extractZipBufferToDir(zipBuf, tmp);
      assert.equal(extracted.length, 2);
      assert.equal(await fsp.readFile(path.join(tmp, 'bin', 'sd-cli.txt'), 'utf8'), 'stored-payload');
      assert.equal(await fsp.readFile(path.join(tmp, 'readme.md'), 'utf8'), 'compressed-hello-'.repeat(40));
      assert.equal(fs.existsSync(path.join(path.dirname(tmp), 'zip-slip-evil.txt')), false);

      // Platform asset selector (matches real leejet/stable-diffusion.cpp release naming)
      const assets = [
        { name: 'cudart-sd-bin-win-cu12-x64.zip', browser_download_url: 'https://example/cudart.zip', size: 537e6 },
        { name: 'sd-master-9e2415c-bin-win-vulkan-x64.zip', browser_download_url: 'https://example/win-vulkan.zip', size: 31e6 },
        { name: 'sd-master-9e2415c-bin-win-cpu-x64.zip', browser_download_url: 'https://example/win-cpu.zip', size: 19e6 },
        { name: 'sd-master-9e2415c-bin-win-cuda12-x64.zip', browser_download_url: 'https://example/win-cuda.zip', size: 421e6 },
        { name: 'sd-master-9e2415c-bin-Linux-Ubuntu-24.04-x86_64-vulkan.zip', browser_download_url: 'https://example/lin-vulkan.zip', size: 43e6 },
        { name: 'sd-master-9e2415c-bin-Linux-Ubuntu-24.04-x86_64.zip', browser_download_url: 'https://example/lin-cpu.zip', size: 33e6 },
        { name: 'sd-master-9e2415c-bin-Darwin-macOS-15.7.4-arm64.zip', browser_download_url: 'https://example/mac-arm64.zip', size: 46e6 },
      ];
      assert.equal(selectSdReleaseAsset(assets, { platform: 'win32', arch: 'x64', variant: 'vulkan' })?.name, 'sd-master-9e2415c-bin-win-vulkan-x64.zip');
      assert.equal(selectSdReleaseAsset(assets, { platform: 'win32', arch: 'x64', variant: 'cpu' })?.name, 'sd-master-9e2415c-bin-win-cpu-x64.zip');
      assert.equal(selectSdReleaseAsset(assets, { platform: 'win32', arch: 'x64', variant: 'cuda' })?.name, 'sd-master-9e2415c-bin-win-cuda12-x64.zip');
      assert.equal(selectSdReleaseAsset(assets, { platform: 'linux', arch: 'x64', variant: 'vulkan' })?.name, 'sd-master-9e2415c-bin-Linux-Ubuntu-24.04-x86_64-vulkan.zip');
      assert.equal(selectSdReleaseAsset(assets, { platform: 'linux', arch: 'x64', variant: 'cpu' })?.name, 'sd-master-9e2415c-bin-Linux-Ubuntu-24.04-x86_64.zip');
      assert.equal(selectSdReleaseAsset(assets, { platform: 'darwin', arch: 'arm64', variant: 'vulkan' })?.name, 'sd-master-9e2415c-bin-Darwin-macOS-15.7.4-arm64.zip');
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('downloads local image checkpoints via streaming HTTP, generates PNG via local API backend, and deletes models', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-ig-test-'));
    const fakeCheckpoint = Buffer.alloc(4096, 0x42);
    const samplePng = Buffer.from(
      '89504e470d0a1a0a0000000d494844520000000200000002080600000072b60d240000000b49444154789c636000020000050001e226059b0000000049454e44ae426082',
      'hex'
    );

    const mockServer = http.createServer((req, res) => {
      if (req.url === '/test-model.safetensors') {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(fakeCheckpoint.length),
        });
        res.end(fakeCheckpoint);
        return;
      }
      if (req.url === '/sdapi/v1/sd-models') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify([{ title: 'test-model.safetensors' }]));
        return;
      }
      if (req.url === '/sdapi/v1/txt2img' && req.method === 'POST') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ images: [samplePng.toString('base64')] }));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
    const port = mockServer.address().port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const ig = new ImageGenManager({ baseDir: tmp, a1111Url: baseUrl });
      const progressEvents = [];
      const dl = await ig.downloadModel({
        url: `${baseUrl}/test-model.safetensors`,
        filename: 'test-model.safetensors',
        onProgress: (p) => progressEvents.push(p),
      });
      assert.equal(dl.ok, true);
      assert.equal(dl.filename, 'test-model.safetensors');
      assert.equal(dl.sizeBytes, fakeCheckpoint.length);
      assert.ok(progressEvents.length >= 1);

      const models = await ig.listInstalledModels();
      assert.equal(models.length, 1);
      assert.equal(models[0].filename, 'test-model.safetensors');

      // Generate image via local Forge/A1111 fallback inside generateImage()
      const gen = await ig.generateImage({
        prompt: 'emerald neon cyberpunk cat',
        width: 512,
        height: 512,
        steps: 8,
      });
      assert.equal(gen.ok, true);
      assert.ok(fs.existsSync(gen.path));
      assert.equal((await fsp.readFile(gen.path)).equals(samplePng), true);

      const gallery = await ig.listGeneratedImages();
      assert.equal(gallery.length, 1);
      assert.equal(gallery[0].id, gen.id);
      assert.equal(gallery[0].prompt, 'emerald neon cyberpunk cat');

      // Delete downloaded checkpoint
      const del = await ig.deleteModel('test-model.safetensors');
      assert.equal(del.ok, true);
      assert.equal((await ig.listInstalledModels()).length, 0);
    } finally {
      await new Promise((resolve) => mockServer.close(resolve));
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('serves Emerald theme + themed left-menu SVG icons, exact 7B context warning, Model Library & /api/imagegen/* routes in Web UI', async () => {
    const html = buildWebUiHtml({ sessionToken: 'tok123', version: '1.0.0' });

    // 1. Emerald theme + left-menu SVG icon recoloring CSS & UI controls
    assert.ok(html.includes('[data-theme="emerald"]'));
    assert.ok(html.includes('--menu-icon: #34d399'));
    assert.ok(html.includes('class="menu-ico"'));
    assert.ok(html.includes('data-theme-pick="emerald"'));
    assert.ok(html.includes('Изумрудная'));

    // 2. Exact yellow context warning text in both drawer and composer footer
    const expectedWarn = '⚠️ Большой контекст может вызвать нехватку памяти на этом ПК';
    assert.ok(html.includes(`id="ctxWarnDrawer">${expectedWarn}</div>`));
    assert.ok(html.includes(`id="ctxWarnBottom">${expectedWarn}</div>`));

    // 3. Searchable Model Library, Image Studio & Support Author (DonationAlerts) UI controls + valid JS
    assert.ok(html.includes('id="libSearchInp"'));
    assert.ok(html.includes('id="libCatBar"'));
    assert.ok(html.includes('id="drawerImagine"'));
    assert.ok(html.includes('id="btnDonateTop"'));
    assert.ok(html.includes('id="dlDonate"'));
    assert.ok(html.includes('https://www.donationalerts.com/r/torgovec_ah'));
    assert.ok(html.includes("cmd: '/donate'"));
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch, 'Expected <script> block in HTML');
    assert.doesNotThrow(() => new Function(scriptMatch[1]));

    // 4. Live web-server endpoints (/api/state, /api/model contextMemoryWarning, /api/imagegen/status)
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-web-feat-'));
    const mock = createMockOllamaServer();
    const mockUrl = await mock.start();
    const web = await startWebServer({
      workspaceDir: tmp,
      explicitHost: mockUrl,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      port: 0,
      storageDir: path.join(tmp, '.oc-store'),
    });

    try {
      const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };
      const stRes = await fetch(`${web.url}/api/state`, { headers });
      const st = await stRes.json();
      assert.ok(Array.isArray(st.modelCatalog) && st.modelCatalog.length >= 40);
      assert.ok(Array.isArray(st.imageGenCatalog) && st.imageGenCatalog.length >= 8);
      assert.ok(Array.isArray(st.modelCategories) && st.modelCategories.length >= 6);

      // Switch 7b model context to 8192 -> warning true; 16384 -> true; 4096 -> false
      const m8k = await (await fetch(`${web.url}/api/model`, {
        method: 'POST', headers, body: JSON.stringify({ model: 'qwen2.5-coder:7b', numCtx: 8192 }),
      })).json();
      assert.equal(m8k.contextMemoryWarning, true);

      const m16k = await (await fetch(`${web.url}/api/model`, {
        method: 'POST', headers, body: JSON.stringify({ model: 'qwen2.5-coder:7b', numCtx: 16384 }),
      })).json();
      assert.equal(m16k.contextMemoryWarning, true);

      const m4k = await (await fetch(`${web.url}/api/model`, {
        method: 'POST', headers, body: JSON.stringify({ model: 'qwen2.5-coder:7b', numCtx: 4096 }),
      })).json();
      assert.equal(m4k.contextMemoryWarning, false);

      // Image gen status API
      const igRes = await fetch(`${web.url}/api/imagegen/status`, { headers });
      const igJson = await igRes.json();
      assert.equal(igJson.ok, true);
      assert.ok(igJson.imageGen);
      assert.ok(Array.isArray(igJson.imageGen.catalog) && igJson.imageGen.catalog.length >= 8);
      assert.ok(Array.isArray(igJson.imageGen.installedModels));
      assert.ok(Array.isArray(igJson.imageGen.gallery));
    } finally {
      await web.close();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// ============================================================================
// SUITE 13: GitHub Repository Connection & Full Project Control
// ============================================================================
function runGitRaw(args, cwd) {
  return new Promise((resolve, reject) => {
    execFile('git', args, { cwd, windowsHide: true }, (err, stdout, stderr) => {
      if (err) reject(new Error(`${err.message}: ${stderr}`));
      else resolve(stdout);
    });
  });
}

function createMockGitHubApiServer(bareCloneUrl) {
  const state = {
    repos: [
      {
        full_name: 'demo/app',
        name: 'app',
        owner: { login: 'demo' },
        private: true,
        description: 'Demo project',
        default_branch: 'main',
        clone_url: bareCloneUrl,
        html_url: 'https://github.com/demo/app',
        language: 'JavaScript',
        stargazers_count: 12,
        open_issues_count: 1,
        updated_at: '2026-12-01T00:00:00Z',
      },
    ],
    issues: [
      {
        number: 1,
        title: 'Initial setup task',
        state: 'open',
        user: { login: 'demo' },
        labels: [{ name: 'enhancement' }],
        comments: 0,
        html_url: 'https://github.com/demo/app/issues/1',
        created_at: '2026-12-01T00:00:00Z',
      },
    ],
    prs: [
      {
        number: 10,
        title: 'Add feature X',
        state: 'open',
        draft: false,
        user: { login: 'demo' },
        head: { ref: 'feat/x' },
        base: { ref: 'main' },
        html_url: 'https://github.com/demo/app/pull/10',
        created_at: '2026-12-02T00:00:00Z',
      },
    ],
    runs: [
      {
        id: 5001,
        name: 'Build & Test',
        display_title: 'feat: verify CI',
        head_branch: 'main',
        status: 'completed',
        conclusion: 'success',
        html_url: 'https://github.com/demo/app/actions/runs/5001',
        created_at: '2026-12-03T00:00:00Z',
      },
    ],
  };

  const server = http.createServer(async (req, res) => {
    const auth = req.headers.authorization || '';
    const send = (code, data) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    const readBody = () => new Promise((resolve) => {
      let s = '';
      req.on('data', (c) => (s += c));
      req.on('end', () => {
        try { resolve(s ? JSON.parse(s) : {}); } catch { resolve({}); }
      });
    });

    if (auth && !auth.includes('ghp_test_secret_token_123')) {
      return send(401, { message: 'Bad credentials' });
    }
    const url = new URL(req.url, 'http://127.0.0.1');
    const p = url.pathname;

    if (req.method === 'GET' && p === '/user') {
      if (!auth) return send(401, { message: 'Requires authentication' });
      return send(200, { login: 'demo', name: 'Demo Dev', html_url: 'https://github.com/demo', avatar_url: '' });
    }
    if (req.method === 'GET' && p === '/user/repos') {
      return send(200, state.repos);
    }
    if (req.method === 'POST' && p === '/user/repos') {
      const b = await readBody();
      const created = {
        full_name: `demo/${b.name}`,
        name: b.name,
        owner: { login: 'demo' },
        private: Boolean(b.private),
        description: b.description || '',
        default_branch: 'main',
        clone_url: bareCloneUrl,
        html_url: `https://github.com/demo/${b.name}`,
        language: 'JavaScript',
        stargazers_count: 0,
        open_issues_count: 0,
        updated_at: '2026-12-10T00:00:00Z',
      };
      state.repos.unshift(created);
      return send(201, created);
    }
    if (req.method === 'GET' && p === '/repos/demo/app/issues') {
      return send(200, state.issues.filter((i) => i.state === 'open'));
    }
    if (req.method === 'POST' && p === '/repos/demo/app/issues') {
      const b = await readBody();
      const created = {
        number: state.issues.length + 1,
        title: b.title,
        state: 'open',
        user: { login: 'demo' },
        labels: [],
        comments: 0,
        html_url: `https://github.com/demo/app/issues/${state.issues.length + 1}`,
        created_at: '2026-12-10T00:00:00Z',
      };
      state.issues.push(created);
      return send(201, created);
    }
    if (req.method === 'PATCH' && p.startsWith('/repos/demo/app/issues/')) {
      const num = Number(p.split('/').pop());
      const b = await readBody();
      const found = state.issues.find((i) => i.number === num);
      if (!found) return send(404, { message: 'Not Found' });
      found.state = b.state || 'closed';
      return send(200, found);
    }
    if (req.method === 'GET' && p === '/repos/demo/app/pulls') {
      return send(200, state.prs.filter((pr) => pr.state === 'open'));
    }
    if (req.method === 'POST' && p === '/repos/demo/app/pulls') {
      const b = await readBody();
      const created = {
        number: 10 + state.prs.length,
        title: b.title,
        state: 'open',
        draft: false,
        user: { login: 'demo' },
        head: { ref: b.head },
        base: { ref: b.base },
        html_url: `https://github.com/demo/app/pull/${10 + state.prs.length}`,
        created_at: '2026-12-10T00:00:00Z',
      };
      state.prs.push(created);
      return send(201, created);
    }
    if (req.method === 'PUT' && p.endsWith('/merge')) {
      const parts = p.split('/');
      const num = Number(parts[parts.length - 2]);
      const found = state.prs.find((pr) => pr.number === num);
      if (found) found.state = 'closed';
      return send(200, { merged: true, sha: 'abc1234', message: 'Pull Request successfully merged' });
    }
    if (req.method === 'GET' && p === '/repos/demo/app/actions/runs') {
      return send(200, { workflow_runs: state.runs });
    }
    return send(404, { message: `Unhandled mock GitHub path: ${req.method} ${p}` });
  });

  return {
    state,
    async start() {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      return `http://127.0.0.1:${server.address().port}`;
    },
    async stop() {
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

describe('GitHub Repository Connection & Full Project Control', () => {
  it('parses GitHub repo refs, porcelain git status, <github> tags, action intents & permissions', () => {
    // 1. parseGitHubRepoRef
    assert.deepEqual(
      parseGitHubRepoRef('octocat/hello-world'),
      {
        owner: 'octocat',
        repo: 'hello-world',
        fullName: 'octocat/hello-world',
        cloneUrl: 'https://github.com/octocat/hello-world.git',
        htmlUrl: 'https://github.com/octocat/hello-world',
      }
    );
    assert.equal(parseGitHubRepoRef('https://github.com/my-org/my-repo.git').fullName, 'my-org/my-repo');
    assert.equal(parseGitHubRepoRef('git@github.com:my-org/my-repo.git').fullName, 'my-org/my-repo');
    assert.equal(parseGitHubRepoRef('https://github.com/my-org/my-repo/tree/dev').fullName, 'my-org/my-repo');
    assert.equal(parseGitHubRepoRef('not a valid repo!'), null);

    // 2. parseGitStatusPorcelain (git status --porcelain=v1 -b)
    const parsed = parseGitStatusPorcelain([
      '## feat/github...origin/feat/github [ahead 2, behind 1]',
      'M  src/app.js',
      '?? new-file.txt',
    ].join('\n'));
    assert.equal(parsed.branch, 'feat/github');
    assert.equal(parsed.ahead, 2);
    assert.equal(parsed.behind, 1);
    assert.equal(parsed.files.length, 2);
    assert.equal(parsed.files[0].path, 'src/app.js');
    assert.equal(parsed.files[1].untracked, true);

    // 3. <github> tool tag parsing & intent detection
    const calls = [];
    const parser = new StreamingToolParser({ onToolCall: (c) => calls.push(c) });
    const stream = '<github action="status" /> <github action="commit" message="feat: sync" push="true" />';
    for (const ch of stream) parser.push(ch);
    parser.flush();
    assert.equal(calls.length, 2);
    assert.equal(calls[0].name, 'github');
    assert.equal(calls[0].arguments.action, 'status');
    assert.equal(calls[1].arguments.action, 'commit');
    assert.equal(calls[1].arguments.message, 'feat: sync');

    assert.equal(detectActionIntent('подключи репозиторий github и сделай push'), true);
    assert.equal(detectActionIntent('проверь git status и создай pull request'), true);

    // 4. PermissionManager enforces read-only vs allow for github_read / github_act
    const pmRo = new PermissionManager({ workspaceDir: process.cwd(), mode: PERMISSION_MODES.READ_ONLY });
    assert.equal(pmRo.evaluate('github_read', 'status').decision, 'allow');
    assert.equal(pmRo.evaluate('github_act', 'push').decision, 'deny');

    const pmAuto = new PermissionManager({ workspaceDir: process.cwd(), mode: PERMISSION_MODES.WORKSPACE_AUTO });
    assert.equal(pmAuto.evaluate('github_read', 'status').decision, 'allow');
    assert.equal(pmAuto.evaluate('github_act', 'push').decision, 'allow');
  });

  it('connects repo via real local git + mock GitHub API without leaking token, controls branches/commits/push/PRs/Issues/Actions & Web API', async () => {
    const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-gh-test-'));
    const bareDir = path.join(tmpRoot, 'remote.git');
    const seedDir = path.join(tmpRoot, 'seed');
    const projectsDir = path.join(tmpRoot, 'projects');
    const configFile = path.join(tmpRoot, 'github.json');

    // Create a real local bare git repository with an initial commit on 'main'
    await fsp.mkdir(bareDir, { recursive: true });
    await fsp.mkdir(seedDir, { recursive: true });
    await runGitRaw(['init', '--bare', bareDir], tmpRoot);
    await runGitRaw(['symbolic-ref', 'HEAD', 'refs/heads/main'], bareDir);
    await runGitRaw(['init', '-b', 'main'], seedDir);
    await runGitRaw(['config', 'user.email', 'demo@example.com'], seedDir);
    await runGitRaw(['config', 'user.name', 'Demo Dev'], seedDir);
    await fsp.writeFile(path.join(seedDir, 'README.md'), '# Demo Project\n', 'utf8');
    await runGitRaw(['add', 'README.md'], seedDir);
    await runGitRaw(['commit', '-m', 'init: seed repo'], seedDir);
    await runGitRaw(['remote', 'add', 'origin', bareDir], seedDir);
    await runGitRaw(['push', '-u', 'origin', 'main'], seedDir);

    const ghApi = createMockGitHubApiServer(bareDir);
    const apiBase = await ghApi.start();
    const mockOllama = createMockOllamaServer();
    const mockOllamaUrl = await mockOllama.start();

    const ghMgr = new GitHubManager({
      configPath: configFile,
      projectsDir,
      apiBaseUrl: apiBase,
    });

    const web = await startWebServer({
      workspaceDir: tmpRoot,
      explicitHost: mockOllamaUrl,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      port: 0,
      github: ghMgr,
      storageDir: path.join(tmpRoot, '.oc-store'),
    });

    try {
      const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };

      // 1. Web UI contains GitHub drawer, topbar button, left menu item, /github command & valid JS
      const html = buildWebUiHtml({ sessionToken: 't', version: '1.0.0' });
      assert.ok(html.includes('id="btnDrawerGithub"'));
      assert.ok(html.includes('id="dlGithub"'));
      assert.ok(html.includes('id="drawerGithub"'));
      assert.ok(html.includes("cmd: '/github'"));
      const m = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.doesNotThrow(() => new Function(m[1]));

      // 2. Authenticate with PAT via /api/github/auth
      const authRes = await (await fetch(`${web.url}/api/github/auth`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ token: 'ghp_test_secret_token_123' }),
      })).json();
      assert.equal(authRes.ok, true);
      assert.equal(authRes.user.login, 'demo');

      // 3. List repos via /api/github/repos
      const reposRes = await (await fetch(`${web.url}/api/github/repos`, { headers })).json();
      assert.equal(reposRes.ok, true);
      assert.equal(reposRes.repos[0].fullName, 'demo/app');

      // 4. Connect (real git clone of bareDir) via /api/github/connect and verify workspace switched + token NOT in .git/config
      const connRes = await (await fetch(`${web.url}/api/github/connect`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ repo: 'demo/app', cloneUrl: bareDir, switchWorkspace: true }),
      })).json();
      assert.equal(connRes.ok, true);
      assert.equal(connRes.project.fullName, 'demo/app');
      assert.ok(fs.existsSync(path.join(connRes.project.localPath, 'README.md')));

      const gitConfigText = await fsp.readFile(path.join(connRes.project.localPath, '.git', 'config'), 'utf8');
      assert.equal(gitConfigText.includes('ghp_test_secret_token_123'), false, 'Token MUST NEVER be saved in .git/config');

      // Set local git user for commits in the freshly cloned workspace
      await runGitRaw(['config', 'user.email', 'demo@example.com'], connRes.project.localPath);
      await runGitRaw(['config', 'user.name', 'Demo Dev'], connRes.project.localPath);

      // 5. Create branch, write file, inspect diff, commit & push via /api/github/git
      const brRes = await (await fetch(`${web.url}/api/github/git`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'create_branch', branch: 'feat/control' }),
      })).json();
      assert.equal(brRes.ok, true);
      assert.equal(brRes.github.activeRepo.branch, 'feat/control');

      await fsp.writeFile(path.join(connRes.project.localPath, 'app.js'), 'console.log("controlled");\n', 'utf8');
      const diffRes = await (await fetch(`${web.url}/api/github/git`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'diff' }),
      })).json();
      assert.equal(diffRes.ok, true);

      const commitRes = await (await fetch(`${web.url}/api/github/git`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'commit', message: 'feat: add app.js', push: true }),
      })).json();
      assert.equal(commitRes.ok, true);
      assert.equal(commitRes.github.activeRepo.files.length, 0);

      // Verify push actually landed in bare remote
      const remoteHeads = await runGitRaw(['for-each-ref', '--format=%(refname:short)', 'refs/heads'], bareDir);
      assert.ok(remoteHeads.includes('feat/control'), `Expected pushed branch in bare remote, got: ${remoteHeads}`);

      // 6. GitHub Issues, PRs & Actions via /api/github/details, /issue, /pr
      const detBefore = await (await fetch(`${web.url}/api/github/details?repo=demo/app`, { headers })).json();
      assert.equal(detBefore.ok, true);
      assert.equal(detBefore.issues.length, 1);
      assert.equal(detBefore.prs.length, 1);
      assert.equal(detBefore.runs.length, 1);

      const newIssue = await (await fetch(`${web.url}/api/github/issue`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'create', repo: 'demo/app', title: 'Fix bug #2', body: 'Details' }),
      })).json();
      assert.equal(newIssue.ok, true);
      assert.equal(newIssue.issue.number, 2);

      const closeIssue = await (await fetch(`${web.url}/api/github/issue`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'close', repo: 'demo/app', number: 2 }),
      })).json();
      assert.equal(closeIssue.ok, true);

      const newPr = await (await fetch(`${web.url}/api/github/pr`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'create', repo: 'demo/app', title: 'Merge control', head: 'feat/control', base: 'main' }),
      })).json();
      assert.equal(newPr.ok, true);

      const mergedPr = await (await fetch(`${web.url}/api/github/pr`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'merge', repo: 'demo/app', number: newPr.pr.number }),
      })).json();
      assert.equal(mergedPr.ok, true);

      // 7. ToolExecutor github tool end-to-end
      const perms = new PermissionManager({ workspaceDir: connRes.project.localPath, mode: PERMISSION_MODES.FULL_COMPUTER });
      const exec = new ToolExecutor({ permissions: perms, undo: new UndoManager(), github: ghMgr });
      const stTool = await exec.execute('github', { action: 'status' });
      assert.equal(stTool.ok, true);
      assert.ok(stTool.output.includes('feat/control'));
      const actTool = await exec.execute('github', { action: 'actions', repo: 'demo/app' });
      assert.equal(actTool.ok, true);
      assert.ok(actTool.output.includes('Build & Test'));

      // 8. GET /api/state includes github summary
      const stateRes = await (await fetch(`${web.url}/api/state`, { headers })).json();
      assert.equal(stateRes.github.authenticated, true);
      assert.equal(stateRes.github.isGitRepo, true);
      assert.equal(stateRes.github.branch, 'feat/control');

      // 9. Logout clears token
      const outRes = await (await fetch(`${web.url}/api/github/logout`, { method: 'POST', headers, body: '{}' })).json();
      assert.equal(outRes.ok, true);
      assert.equal(outRes.github.authenticated, false);
    } finally {
      await web.close();
      await mockOllama.stop();
      await ghApi.stop();
      await fsp.rm(tmpRoot, { recursive: true, force: true });
    }
  });
});

// ============================================================================
// SUITE 14: J.A.R.V.I.S. Voice Mode (Wake Word, Streaming TTS, Persona & Web API)
// ============================================================================
describe('J.A.R.V.I.S. Voice Mode (Wake Word, Streaming TTS, Persona & Web API)', () => {
  it('cleans markdown/code for speech, streams sentences incrementally, matches Jarvis wake words & selects Whisper assets', () => {
    // 1. prepareSpeechText cleans markdown, tool tags, URLs, and fenced code blocks
    const raw = '**Готово**, сэр! [Документация](https://example.com) открыта. <github action="status" />\n```js\nconsole.log(123);\n```';
    const cleaned = prepareSpeechText(raw);
    assert.ok(cleaned.includes('Готово, сэр!'));
    assert.ok(cleaned.includes('Документация открыта.'));
    assert.ok(cleaned.includes('Код выведен на экран.'));
    assert.equal(cleaned.includes('console.log'), false);
    assert.equal(cleaned.includes('<github'), false);

    // 2. extractSpokenSentences splits complete sentences without breaking decimals or open code fences
    const s1 = extractSpokenSentences('Версия 1.2 готова. Проверяю статус репозитория', { flush: false });
    assert.equal(s1.sentences.length, 1);
    assert.equal(s1.sentences[0], 'Версия 1.2 готова.');
    assert.ok(s1.remainder.includes('Проверяю'));

    const sFence = extractSpokenSentences('Вот код:\n```js\nconst a = 1. ', { flush: false });
    assert.equal(sFence.sentences.length, 0);

    const sFlush = extractSpokenSentences('Финальный хвост без точки', { flush: true });
    assert.equal(sFlush.sentences.length, 1);
    assert.equal(sFlush.remainder, '');

    // 3. matchWakeWord detects Russian/English Jarvis triggers and extracts command
    const w1 = matchWakeWord('Эй Джарвис, проверь статус гитхаба');
    assert.equal(w1.matched, true);
    assert.equal(w1.command, 'проверь статус гитхаба');

    const w2 = matchWakeWord('Джарвис');
    assert.equal(w2.matched, true);
    assert.equal(w2.command, '');

    const w3 = matchWakeWord('Hey Jarvis, open browser');
    assert.equal(w3.matched, true);
    assert.equal(w3.command, 'open browser');

    const w4 = matchWakeWord('просто обычный разговор в комнате');
    assert.equal(w4.matched, false);

    // 4. selectWhisperReleaseAsset & WHISPER_MODELS catalog & persona prompt hint
    assert.ok(WHISPER_MODELS.length >= 3);
    const winAsset = selectWhisperReleaseAsset(
      [
        { name: 'whisper-bin-x64.zip', browser_download_url: 'https://example.com/win.zip' },
        { name: 'whisper-linux-x64.zip', browser_download_url: 'https://example.com/lin.zip' },
      ],
      { platform: 'win32', arch: 'x64' }
    );
    assert.equal(winAsset.name, 'whisper-bin-x64.zip');

    const hint = buildJarvisVoicePromptHint({ assistantName: 'Джарвис', addressUser: 'сэр' });
    assert.ok(hint.includes('Голосовой режим Джарвис'));
    assert.ok(hint.includes('сэр'));
  });

  it('persists voice settings, exposes /api/voice/* endpoints, injects voiceMode hint on SSE chat & renders Jarvis HUD in Web UI', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-voice-test-'));
    const voiceMgr = new VoiceManager({ baseDir: tmp });
    const mock = createMockOllamaServer();
    const mockUrl = await mock.start();
    const web = await startWebServer({
      workspaceDir: tmp,
      explicitHost: mockUrl,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      port: 0,
      voice: voiceMgr,
      storageDir: path.join(tmp, '.oc-store'),
    });

    try {
      const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };

      // 1. Web UI contains full Jarvis HUD, canvas reactor, quick mic, voice settings drawer & valid JS
      const html = buildWebUiHtml({ sessionToken: 't', version: '1.0.0' });
      assert.ok(html.includes('id="jarvisOverlay"'));
      assert.ok(html.includes('id="jarvisCanvas"'));
      assert.ok(html.includes('id="btnJarvisHud"'));
      assert.ok(html.includes('id="btnMicQuick"'));
      assert.ok(html.includes('id="dlJarvis"'));
      assert.ok(html.includes('id="drawerVoice"'));
      assert.ok(html.includes("cmd: '/jarvis'"));
      assert.ok(html.includes("cmd: '/voice'"));
      const m = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.doesNotThrow(() => new Function(m[1]));

      // 2. GET /api/state and GET /api/voice/status
      const st = await (await fetch(`${web.url}/api/state`, { headers })).json();
      assert.equal(st.voice.assistantName, 'Джарвис');

      const vs = await (await fetch(`${web.url}/api/voice/status`, { headers })).json();
      assert.equal(vs.ok, true);
      assert.ok(vs.voice.systemTts);
      assert.ok(Array.isArray(vs.voice.whisper.catalog) && vs.voice.whisper.catalog.length >= 3);

      // 3. POST /api/voice/config persists to voice.json
      const saved = await (await fetch(`${web.url}/api/voice/config`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode: 'wake', assistantName: 'Джарвис', addressUser: 'босс', rate: 1.12 }),
      })).json();
      assert.equal(saved.ok, true);
      assert.equal(saved.config.mode, 'wake');
      assert.equal(saved.config.addressUser, 'босс');
      assert.ok(fs.existsSync(path.join(tmp, 'voice.json')));

      // Reload fresh VoiceManager from disk to confirm persistence
      const reloaded = new VoiceManager({ baseDir: tmp });
      assert.equal(reloaded.config.mode, 'wake');
      assert.equal(reloaded.config.addressUser, 'босс');

      // 4. POST /api/chat with voiceMode: true injects Jarvis persona hint in user message without mutating system prompt
      const chatRes = await fetch(`${web.url}/api/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sessionId: st.activeSessionId,
          message: 'Проверь все системы',
          voiceMode: true,
        }),
      });
      assert.equal(chatRes.status, 200);
      const sseText = await chatRes.text();
      assert.ok(sseText.includes('event: done'));

      const chatReqs = mock.state.requests.filter((r) => Array.isArray(r?.messages) && r.messages.length > 0);
      const lastReq = chatReqs[chatReqs.length - 1];
      const userMsg = lastReq?.messages?.find((msg) => msg.role === 'user');
      assert.ok(userMsg && userMsg.content.includes('Голосовой режим Джарвис'));
      assert.ok(userMsg.content.includes('босс'));
    } finally {
      await web.close();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// ============================================================================
// SUITE 15: Anti-Repetition Auto-Reset & Generated Image Deletion
// ============================================================================
describe('Anti-Repetition Auto-Reset for Small LLMs & Generated Image Deletion', () => {
  it('detects char/word/phrase/line repetition loops accurately without false positives on normal code', () => {
    // 1. Char spam
    const cHit = detectTextRepetitionLoop('Обычный текст в начале ' + 'а'.repeat(45));
    assert.ok(cHit && cHit.kind === 'char');

    // 2. Word stutter
    const wHit = detectTextRepetitionLoop('Начало ответа: ' + 'привет '.repeat(9));
    assert.ok(wHit && wHit.kind === 'word');

    // 3. Phrase loop
    const pHit = detectTextRepetitionLoop('Я помогу вам решить эту задачу. '.repeat(4));
    assert.ok(pHit && pHit.kind === 'phrase');

    // 4. Identical non-trivial lines
    const lHit = detectTextRepetitionLoop('const totalValue = calculateSum(items);\n'.repeat(5));
    assert.ok(lHit && (lHit.kind === 'line' || lHit.kind === 'phrase'));

    // 5. No false positives on normal code, markdown dividers, or closing braces
    const normalCode = [
      '----------------------------------------',
      'function fib(n) {',
      '  if (n <= 1) return n;',
      '  let a = 0, b = 1;',
      '  for (let i = 2; i <= n; i++) {',
      '    const next = a + b;',
      '    a = b;',
      '    b = next;',
      '  }',
      '  return b;',
      '}',
      '        ',
      '}}}}}}}}',
    ].join('\n');
    assert.equal(detectTextRepetitionLoop(normalCode), null);

    // 6. StreamLoopDetector triggers incrementally across small chunks
    const det = new StreamLoopDetector();
    const chunks = 'Проверяю файл проекта. '.repeat(6).match(/.{1,7}/g);
    let found = null;
    for (const ch of chunks) {
      found = det.push(ch);
      if (found) break;
    }
    assert.ok(found, 'StreamLoopDetector should catch looping stream incrementally');
  });

  it('auto-resets looping AI responses with escalated repeat_penalty, clears context on 2nd loop & emits SSE loop_reset', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-loop-reset-'));
    let chatCallNum = 0;
    const seenPenalties = [];
    const seenHistoryCounts = [];

    const mock = createMockOllamaServer({
      customChatHandler: (body) => {
        chatCallNum++;
        seenPenalties.push(body.options?.repeat_penalty);
        seenHistoryCounts.push(body.messages.length);
        if (chatCallNum <= 2) {
          // Simulate a small 3B model stuck repeating the same phrase twice in a row
          return { content: 'Я сейчас проверю этот файл для вас. '.repeat(12) };
        }
        return { content: 'Чистый ответ после автосброса: всё готово!' };
      },
    });
    const mockUrl = await mock.start();
    const web = await startWebServer({
      workspaceDir: tmp,
      explicitHost: mockUrl,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      port: 0,
      storageDir: path.join(tmp, '.oc-store'),
    });

    try {
      const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };
      const st = await (await fetch(`${web.url}/api/state`, { headers })).json();
      assert.equal(st.autoResetOnLoop, true);

      const chatRes = await fetch(`${web.url}/api/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sessionId: st.activeSessionId,
          message: 'Объясни, что такое замыкание в JS',
        }),
      });
      assert.equal(chatRes.status, 200);
      const sseText = await chatRes.text();

      assert.ok(sseText.includes('event: loop_reset'), 'SSE must emit loop_reset event on text repetition');
      assert.ok(sseText.includes('"loopResets":2'), 'Expected 2 automatic loop resets before clean reply');
      assert.equal(chatCallNum, 3);
      assert.ok(seenPenalties[0] < seenPenalties[1], `Penalty should rise after 1st loop: ${seenPenalties}`);
      assert.ok(seenPenalties[1] < seenPenalties[2], `Penalty should rise further after 2nd loop: ${seenPenalties}`);

      // Verify state saved ONLY the clean restarted text (not the looping garbage)
      const stAfter = await (await fetch(`${web.url}/api/state`, { headers })).json();
      const lastMsg = stAfter.activeMessages[stAfter.activeMessages.length - 1];
      assert.equal(lastMsg.role, 'assistant');
      assert.equal(lastMsg.text.includes('Чистый ответ после автосброса: всё готово!'), true);
      assert.equal(lastMsg.text.includes('Я сейчас проверю этот файл'), false);

      // Verify toggling autoResetOnLoop via POST /api/model
      const toggled = await (await fetch(`${web.url}/api/model`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ autoResetOnLoop: false }),
      })).json();
      assert.equal(toggled.autoResetOnLoop, false);
    } finally {
      await web.close();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('deletes individual generated images, blocks path traversal, clears gallery & exposes UI delete controls', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-img-del-'));
    const imgGen = new ImageGenManager({ baseDir: tmp });
    await fsp.mkdir(imgGen.outDir, { recursive: true });

    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    );
    for (const id of ['img-one', 'img-two', 'img-three']) {
      await fsp.writeFile(path.join(imgGen.outDir, `${id}.png`), tinyPng);
      await fsp.writeFile(path.join(imgGen.outDir, `${id}.json`), JSON.stringify({ id, prompt: `prompt ${id}`, ts: Date.now() }));
    }

    // 1. Path traversal guard
    await assert.rejects(() => imgGen.deleteGeneratedImage('../secret'), /Некорректный идентификатор/);

    const mock = createMockOllamaServer();
    const mockUrl = await mock.start();
    const web = await startWebServer({
      workspaceDir: tmp,
      explicitHost: mockUrl,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      port: 0,
      imageGen: imgGen,
      storageDir: path.join(tmp, '.oc-store'),
    });

    try {
      const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };

      // 2. Web UI includes delete buttons, clear gallery, lightbox delete, loop-reset toggle & valid JS
      const html = buildWebUiHtml({ sessionToken: 't', version: '1.0.0' });
      assert.ok(html.includes('id="setAutoResetLoop"'));
      assert.ok(html.includes('id="igClearBtn"'));
      assert.ok(html.includes('id="lightboxDelBtn"'));
      assert.ok(html.includes('data-ig-act="delete"'));
      assert.ok(html.includes("ev === 'loop_reset'"));
      const m = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.doesNotThrow(() => new Function(m[1]));

      // 3. Delete one image via POST /api/imagegen/delete-image
      const del1 = await (await fetch(`${web.url}/api/imagegen/delete-image`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: 'img-one' }),
      })).json();
      assert.equal(del1.ok, true);
      assert.equal(del1.deleted, true);
      assert.equal(del1.imageGen.gallery.length, 2);
      assert.equal(fs.existsSync(path.join(imgGen.outDir, 'img-one.png')), false);
      assert.equal(fs.existsSync(path.join(imgGen.outDir, 'img-one.json')), false);

      // 4. Delete second image via DELETE /api/imagegen/file/:id
      const del2 = await (await fetch(`${web.url}/api/imagegen/file/img-two`, {
        method: 'DELETE',
        headers,
      })).json();
      assert.equal(del2.ok, true);
      assert.equal(del2.imageGen.gallery.length, 1);
      assert.equal(fs.existsSync(path.join(imgGen.outDir, 'img-two.png')), false);

      // 5. Clear remaining gallery via POST /api/imagegen/delete-image { all: true }
      const clr = await (await fetch(`${web.url}/api/imagegen/delete-image`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ all: true }),
      })).json();
      assert.equal(clr.ok, true);
      assert.equal(clr.deletedCount, 1);
      assert.equal(clr.imageGen.gallery.length, 0);
      assert.equal(fs.existsSync(path.join(imgGen.outDir, 'img-three.png')), false);
    } finally {
      await web.close();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// ============================================================================
// 16. STORAGE: PERSISTENT SESSIONS, MEMORY TOOL, PERSONAS, PROMPTS & EXPORT
// ============================================================================
describe('16. AppStorage, Long-Term Memory Tool, Personas, Prompts & Export', () => {
  it('persists memories, custom personas, quick prompts, arena leaderboard & exports MD/HTML/JSON', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'ollamacode-storage-'));
    try {
      const s1 = new AppStorage({ baseDir: tmp });
      const m1 = s1.addMemory({ text: 'Предпочитаю Python и FastAPI', category: 'stack' });
      assert.equal(m1.duplicate, false);
      const mDup = s1.addMemory({ text: 'предпочитаю python и fastapi', category: 'stack' });
      assert.equal(mDup.duplicate, true);
      assert.equal(s1.listMemories().length, 1);
      assert.ok(s1.buildMemoryPromptBlock().includes('Предпочитаю Python и FastAPI'));

      const customPer = s1.saveCustomPersona({
        name: 'Rust Гуру',
        emoji: '🦀',
        prompt: 'Пиши идиоматичный безопасный Rust.',
        temperature: 0.25,
      });
      s1.selectPersona(customPer.id);

      const customPrm = s1.addPrompt({ title: 'Оптимизация', text: 'Ускорь этот код в 5 раз' });
      s1.recordArenaVote({ modelA: 'qwen3:8b', modelB: 'llama3.2:3b', winner: 'a', speedA: 52.4, speedB: 78.1 });

      // Reload from disk in a brand-new AppStorage instance
      const s2 = new AppStorage({ baseDir: tmp });
      assert.equal(s2.listMemories().length, 1);
      assert.equal(s2.getActivePersona().name, 'Rust Гуру');
      assert.ok(s2.listPrompts().some((p) => p.id === customPrm.id));
      const lb = s2.getArenaStats();
      assert.equal(lb.totalBattles, 1);
      assert.equal(lb.leaderboard[0].model, 'qwen3:8b');
      assert.equal(lb.leaderboard[0].wins, 1);

      // Export session in MD, HTML and JSON
      const fakeSess = {
        id: 's_demo',
        title: 'Тестовый чат',
        createdAt: '2026-12-10T10:00:00Z',
        messages: [
          { role: 'user', text: 'Привет, мир!' },
          { role: 'assistant', text: 'Здравствуйте! Готов помочь.', thinking: 'Думаю...' },
        ],
      };
      const expMd = exportSessionContent(fakeSess, 'md');
      assert.equal(expMd.ext, 'md');
      assert.ok(expMd.content.includes('# Тестовый чат'));
      assert.ok(expMd.content.includes('Привет, мир!'));

      const expHtml = exportSessionContent(fakeSess, 'html');
      assert.equal(expHtml.ext, 'html');
      assert.ok(expHtml.content.includes('<!doctype html>'));
      assert.ok(expHtml.content.includes('Размышления модели'));

      const expJson = exportSessionContent(fakeSess, 'json');
      assert.equal(expJson.ext, 'json');
      assert.equal(JSON.parse(expJson.content).messages.length, 2);

      // Cleanup custom items
      assert.equal(s2.deleteMemory(m1.item.id), true);
      assert.equal(s2.deleteCustomPersona(customPer.id), true);
      assert.equal(s2.deletePrompt(customPrm.id), true);
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('executes the memory tool via tag parser & ToolExecutor and detects memory intent', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'ollamacode-memtool-'));
    try {
      assert.equal(detectActionIntent('Запомни, что я люблю TypeScript'), true);
      assert.equal(detectActionIntent('что ты помнишь обо мне?'), true);

      const calls = [];
      const parser = new StreamingToolParser({ onToolCall: (c) => calls.push(c) });
      parser.push('Хорошо! <memory action="save" category="prefs">Люблю тёмную тему и Rust</memory>');
      parser.flush();
      assert.equal(calls.length, 1);
      assert.equal(calls[0].name, 'memory');
      assert.equal(calls[0].arguments.action, 'save');
      assert.equal(calls[0].arguments.text, 'Люблю тёмную тему и Rust');

      const store = new AppStorage({ baseDir: tmp });
      const perms = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.FULL_COMPUTER });
      const executor = new ToolExecutor({ permissions: perms, storage: store });

      const saveRes = await executor.execute('memory', calls[0].arguments);
      assert.equal(saveRes.ok, true);
      assert.equal(saveRes.memoryChanged, true);

      const searchRes = await executor.execute('memory', { action: 'search', query: 'Rust' });
      assert.equal(searchRes.ok, true);
      assert.ok(searchRes.output.includes('Люблю тёмную тему и Rust'));

      const sysPrompt = buildSystemPrompt({
        protocol: 'native',
        mode: 'agent',
        workspaceDir: tmp,
        personaPrompt: 'Ты Senior Архитектор',
        memoryBlock: store.buildMemoryPromptBlock(),
      });
      assert.ok(sysPrompt.includes('Ты Senior Архитектор'));
      assert.ok(sysPrompt.includes('Люблю тёмную тему и Rust'));
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// ============================================================================
// 17. HARDWARE TELEMETRY, VRAM UNLOAD, PERSISTENT WEB SESSIONS & STUDIO API
// ============================================================================
describe('17. Hardware Telemetry, VRAM Unload, Persistent Sessions & Studio Web API', () => {
  it('collects CPU/RAM/Ollama VRAM telemetry, unloads model, persists sessions & serves Studio/Artifact endpoints', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'ollamacode-ult-web-'));
    const storageDir = path.join(tmp, 'app-data');
    const workspaceDir = path.join(tmp, 'work');
    await fsp.mkdir(workspaceDir, { recursive: true });

    const mock = createMockOllamaServer();
    const baseUrl = await mock.start();
    const web1 = await startWebServer({
      workspaceDir,
      explicitHost: baseUrl,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      port: 0,
      storageDir,
    });
    let web1Closed = false;

    try {
      const headers = { 'X-OllamaCode-Token': web1.sessionToken, 'Content-Type': 'application/json' };

      // 1. Hardware telemetry + running Ollama models + unload from VRAM
      const tel1 = await (await fetch(`${web1.url}/api/system/telemetry`, { headers })).json();
      assert.equal(tel1.ok, true);
      assert.ok(tel1.telemetry.cpu.cores >= 1);
      assert.ok(tel1.telemetry.ram.totalBytes > 0);
      assert.ok(tel1.telemetry.runningModels.some((m) => m.name === 'qwen2.5-coder:7b'));

      const unload = await (await fetch(`${web1.url}/api/ollama/unload`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: 'qwen2.5-coder:7b' }),
      })).json();
      assert.equal(unload.ok, true);

      const tel2 = await (await fetch(`${web1.url}/api/system/telemetry`, { headers })).json();
      assert.equal(tel2.telemetry.runningModels.some((m) => m.name === 'qwen2.5-coder:7b'), false);

      // 2. Long-term memory, personas & quick prompts CRUD over HTTP
      const memAdd = await (await fetch(`${web1.url}/api/memory`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: 'Мой проект называется OllamaCode', category: 'project' }),
      })).json();
      assert.equal(memAdd.ok, true);
      assert.equal(memAdd.memoryCount, 1);

      const perSel = await (await fetch(`${web1.url}/api/personas/select`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: 'architect' }),
      })).json();
      assert.equal(perSel.ok, true);
      assert.equal(perSel.activePersonaId, 'architect');

      const prmAdd = await (await fetch(`${web1.url}/api/prompts`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Тест шаблон', text: 'Проверь код' }),
      })).json();
      assert.equal(prmAdd.ok, true);

      // 3. Save live artifact directly to workspace disk
      const artSave = await (await fetch(`${web1.url}/api/artifacts/save`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ filename: '../escape/demo-game.html', content: '<h1>Neon Game</h1>' }),
      })).json();
      assert.equal(artSave.ok, true);
      // Must strip path traversal and write inside workspaceDir
      assert.equal(fs.existsSync(path.join(workspaceDir, 'demo-game.html')), true);

      // 4. Create, rename, duplicate, export & compact sessions
      const sNew = await (await fetch(`${web1.url}/api/sessions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'Важная работа' }),
      })).json();
      assert.equal(sNew.ok, true);

      const dup = await (await fetch(`${web1.url}/api/sessions/duplicate`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ sessionId: sNew.activeSessionId }),
      })).json();
      assert.equal(dup.ok, true);
      assert.ok(dup.session.title.includes('(копия)'));

      const expRes = await fetch(
        `${web1.url}/api/sessions/export?sessionId=${encodeURIComponent(dup.activeSessionId)}&format=md&token=${web1.sessionToken}`
      );
      assert.equal(expRes.status, 200);
      assert.ok((await expRes.text()).includes('# Важная работа (копия)'));

      const cmp = await (await fetch(`${web1.url}/api/compact`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ keepRecent: 4 }),
      })).json();
      assert.equal(cmp.ok, true);

      // 5. Generation options (temperature / topP / repeatPenalty)
      const genSet = await (await fetch(`${web1.url}/api/model`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ temperature: 0.75, topP: 0.95, repeatPenalty: 1.15 }),
      })).json();
      assert.equal(genSet.ok, true);
      assert.equal(genSet.generationOptions.temperature, 0.75);
      assert.equal(genSet.generationOptions.repeatPenalty, 1.15);

      await web1.close();
      web1Closed = true;

      // 6. Restart Web Server with same storageDir -> sessions, memory & persona MUST survive!
      const web2 = await startWebServer({
        workspaceDir,
        explicitHost: baseUrl,
        permMode: PERMISSION_MODES.FULL_COMPUTER,
        port: 0,
        storageDir,
      });
      try {
        const st2 = await (await fetch(`${web2.url}/api/state`, {
          headers: { 'X-OllamaCode-Token': web2.sessionToken },
        })).json();
        assert.ok(st2.sessions.some((s) => s.title === 'Важная работа'));
        assert.ok(st2.sessions.some((s) => s.title.includes('(копия)')));
        assert.equal(st2.memoryCount, 1);
        assert.equal(st2.activePersonaId, 'architect');
      } finally {
        await web2.close();
      }
    } finally {
      if (!web1Closed) await web1.close();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// ============================================================================
// 18. MODEL ARENA (PARALLEL 2-MODEL BATTLE) & FULL WEB UI v1.2.0 AUDIT
// ============================================================================
describe('18. Model Arena Parallel SSE Battle & Web UI v1.2.0 Integrity Audit', () => {
  it('streams 2 local models in parallel on Model Arena, records leaderboard votes, and verifies complete Web UI integrity', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'ollamacode-arena-'));
    const mock = createMockOllamaServer({
      customChatHandler: (body) => ({
        content: `Ответ от модели ${body.model}: битва прошла успешно!`,
        tokDelayMs: 1,
      }),
    });
    const baseUrl = await mock.start();
    const web = await startWebServer({
      workspaceDir: tmp,
      explicitHost: baseUrl,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      port: 0,
      storageDir: path.join(tmp, 'store'),
    });

    try {
      const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };

      // 1. Stream parallel 2-model battle via POST /api/arena/stream
      const resp = await fetch(`${web.url}/api/arena/stream`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          modelA: 'qwen2.5-coder:7b',
          modelB: 'llama3.2:3b',
          prompt: 'Напиши приветствие',
        }),
      });
      assert.equal(resp.status, 200);
      const sseText = await resp.text();
      assert.ok(sseText.includes('event: done_a'));
      assert.ok(sseText.includes('event: done_b'));
      assert.ok(sseText.includes('event: all_done'));
      assert.ok(sseText.includes('qwen2.5-coder:7b'));
      assert.ok(sseText.includes('llama3.2:3b'));

      // 2. Vote for winner & check leaderboard
      const vote = await (await fetch(`${web.url}/api/arena/vote`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          modelA: 'qwen2.5-coder:7b',
          modelB: 'llama3.2:3b',
          winner: 'a',
          prompt: 'Напиши приветствие',
          speedA: 64.2,
          speedB: 82.0,
        }),
      })).json();
      assert.equal(vote.ok, true);
      assert.equal(vote.stats.totalBattles, 1);
      assert.equal(vote.stats.leaderboard[0].model, 'qwen2.5-coder:7b');
      assert.equal(vote.stats.leaderboard[0].wins, 1);

      // 3. Full Web UI v1.2.0 Integrity Audit (valid JS + ZERO missing getElementById IDs + all new features present)
      const html = buildWebUiHtml({ sessionToken: 'tok', version: '1.2.0' });
      assert.ok(html.includes('data-theme="cyber"') || html.includes('[data-theme="cyber"]'));
      assert.ok(html.includes('id="drawerStudio"'));
      assert.ok(html.includes('id="drawerMonitor"'));
      assert.ok(html.includes('id="arenaModal"'));
      assert.ok(html.includes('id="artifactModal"'));
      assert.ok(html.includes('id="btnScrollBottom"'));
      assert.ok(html.includes('renderMermaidToSvg'));
      assert.ok(html.includes('highlightCode'));

      const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(scriptMatch, 'Inline script tag missing');
      assert.doesNotThrow(() => new Function(scriptMatch[1]));

      const bodyPart = html.slice(0, html.indexOf('<script>'));
      const htmlIds = new Set([...bodyPart.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
      const jsRefs = [...scriptMatch[1].matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]);
      const missingIds = [...new Set(jsRefs.filter((id) => !htmlIds.has(id)))];
      assert.deepEqual(missingIds, [], `Missing HTML element IDs referenced in JS: ${missingIds.join(', ')}`);
    } finally {
      await web.close();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// ---------------------------------------------------------------------------
// 19. MCP Hub: Builtin Full PC, Disks, Obsidian, Real Stdio/HTTP MCP & Agent
// ---------------------------------------------------------------------------
describe('19. MCP Hub (Full PC, Disks, Obsidian, Stdio/HTTP JSON-RPC 2.0 & Agent Loop)', () => {
  it('runs builtin pc-full, pc-fs-all & obsidian MCP presets with 0 dependencies and persists mcp.json', async () => {
    const tmp = await makeTempDir('oc-mcp1-');
    const cfgPath = path.join(tmp, 'mcp.json');
    const vaultDir = path.join(tmp, 'vault');
    await fsp.mkdir(vaultDir, { recursive: true });
    await fsp.writeFile(path.join(tmp, 'sample_target.txt'), 'hello-mcp-world', 'utf8');

    const mcp = new McpManager({ configPath: cfgPath, workspaceDir: tmp });
    try {
      assert.ok(MCP_PRESETS.length >= 8);
      assert.equal(mcp.buildPromptBlock(), '', 'Disconnected MCP must add 0 tokens to system prompt');

      // 1-click Full PC preset
      const pc = await mcp.connectPreset('pc-full');
      assert.equal(pc.connected, true);
      assert.ok(pc.toolCount >= 9);
      const sysInfo = await mcp.callTool('pc-full', 'pc_system_info', {});
      assert.equal(sysInfo.ok, true);
      assert.match(sysInfo.text, /ОС:|OS:/i);
      assert.match(sysInfo.text, /RAM:/i);

      const procs = await mcp.callTool('pc-full', 'pc_processes', { limit: 5 });
      assert.equal(procs.ok, true);
      assert.ok(procs.text.length > 10);

      // 1-click All Disks preset
      const fsAll = await mcp.connectPreset('pc-fs-all');
      assert.equal(fsAll.connected, true);
      const found = await mcp.callTool('pc-fs-all', 'fs_find_files', { dir: tmp, pattern: 'sample_target', maxResults: 5 });
      assert.equal(found.ok, true);
      assert.ok(found.text.includes('sample_target.txt'));
      const stat = await mcp.callTool('pc-fs-all', 'fs_stat_info', { path: path.join(tmp, 'sample_target.txt') });
      assert.equal(stat.ok, true);
      assert.match(stat.text, /SHA-256:|SHA256:/i);

      // 1-click Obsidian Vault preset
      const obs = await mcp.connectPreset('obsidian', { OBSIDIAN_VAULT_PATH: vaultDir });
      assert.equal(obs.connected, true);
      const w = await mcp.callTool('obsidian', 'obsidian_write_note', {
        note: 'Daily/2026-note.md',
        content: '# Заметка MCP\nСекретное слово: Орион42',
      });
      assert.equal(w.ok, true);
      const sr = await mcp.callTool('obsidian', 'obsidian_search', { query: 'Орион42' });
      assert.equal(sr.ok, true);
      assert.ok(sr.text.includes('2026-note.md'));
      const rd = await mcp.callTool('obsidian', 'obsidian_read_note', { note: 'Daily/2026-note.md' });
      assert.equal(rd.ok, true);
      assert.ok(rd.text.includes('Орион42'));

      // Prompt block now lists connected servers cleanly
      const block = mcp.buildPromptBlock();
      assert.ok(block.includes('pc-full'));
      assert.ok(block.includes('obsidian'));

      // Read-only classification & permissions
      assert.equal(mcp.isToolReadOnly('pc-full', 'pc_system_info'), true);
      assert.equal(mcp.isToolReadOnly('pc-full', 'pc_launch_app'), false);

      const permAsk = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.ASK_EACH });
      assert.equal(permAsk.evaluate('mcp_read', {}).decision, 'allow');
      assert.equal(permAsk.evaluate('mcp_act', {}).decision, 'ask');
      const permRo = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.READ_ONLY });
      assert.equal(permRo.evaluate('mcp_act', {}).decision, 'deny');

      // Reload persisted config
      const mcp2 = new McpManager({ configPath: cfgPath, workspaceDir: tmp });
      assert.equal(mcp2.getStatus().servers.length, 3);
      mcp2.closeAll();
    } finally {
      mcp.closeAll();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('connects to real external stdio JSON-RPC 2.0 MCP server, real HTTP MCP server, imports mcpServers JSON & runs via AgentEngine', async () => {
    const tmp = await makeTempDir('oc-mcp2-');
    const cfgPath = path.join(tmp, 'mcp.json');

    // 1. Write a real cross-platform stdio JSON-RPC 2.0 mock MCP server
    const stdioServerScript = path.join(tmp, 'mock-stdio-mcp.mjs');
    await fsp.writeFile(
      stdioServerScript,
      `
import readline from 'node:readline';
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const s = line.trim();
  if (!s) return;
  let msg;
  try { msg = JSON.parse(s); } catch { return; }
  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: { protocolVersion: '2024-11-05', serverInfo: { name: 'mock-stdio-app', version: '1.0' }, capabilities: { tools: {} } },
    }) + '\\n');
  } else if (msg.method === 'tools/list') {
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: {
        tools: [{ name: 'app_ping', description: 'Ping custom desktop app', inputSchema: { type: 'object', properties: { msg: { type: 'string' } } } }],
      },
    }) + '\\n');
  } else if (msg.method === 'tools/call') {
    const text = 'PONG:' + String(msg.params?.arguments?.msg || 'ok');
    process.stdout.write(JSON.stringify({
      jsonrpc: '2.0',
      id: msg.id,
      result: { content: [{ type: 'text', text }] },
    }) + '\\n');
  }
});
`,
      'utf8'
    );

    // 2. Start a real HTTP Streamable MCP server
    const httpMcp = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const msg = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        let result = {};
        if (msg.method === 'initialize') {
          result = { protocolVersion: '2024-11-05', serverInfo: { name: 'mock-http-mcp' }, capabilities: { tools: {} } };
        } else if (msg.method === 'tools/list') {
          result = {
            tools: [{ name: 'calc_double', description: 'Double a number', inputSchema: { type: 'object', properties: { n: { type: 'number' } } } }],
          };
        } else if (msg.method === 'tools/call') {
          const doubled = Number(msg.params?.arguments?.n || 0) * 2;
          result = { content: [{ type: 'text', text: `DOUBLE=${doubled}` }] };
        }
        res.writeHead(200, { 'Content-Type': 'application/json', 'Mcp-Session-Id': 'sess-test-1' });
        res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }));
      });
    });
    await new Promise((resolve) => httpMcp.listen(0, '127.0.0.1', resolve));
    const httpPort = httpMcp.address().port;

    let agentTurnStep = 0;
    const capturedRequests = [];
    const mockOllama = createMockOllamaServer({
      customChatHandler: (body) => {
        capturedRequests.push(body);
        agentTurnStep += 1;
        if (agentTurnStep === 1) {
          return { content: '<mcp server="remote-calc" tool="calc_double">{"n":33}</mcp>', tokDelayMs: 1 };
        }
        return { content: 'Готово! Удвоенное значение: 66.', tokDelayMs: 1 };
      },
    });
    const mcp = new McpManager({ configPath: cfgPath, workspaceDir: tmp });
    let client = null;
    try {
      const mockBaseUrl = await mockOllama.start();
      // Import both servers via Claude Desktop / Cursor JSON format
      const imported = mcp.importFromJson(
        JSON.stringify({
          mcpServers: {
            'desktop-app': { command: process.execPath, args: [stdioServerScript] },
            'remote-calc': { url: `http://127.0.0.1:${httpPort}/mcp` },
          },
        })
      );
      assert.equal(imported.length, 2);

      // Connect and call stdio server
      const s1 = await mcp.connect('desktop-app');
      assert.equal(s1.connected, true);
      assert.equal(s1.tools[0].name, 'app_ping');
      const r1 = await mcp.callTool('desktop-app', 'app_ping', { msg: 'ПриветMCP' });
      assert.equal(r1.ok, true);
      assert.equal(r1.text, 'PONG:ПриветMCP');

      // Connect and call HTTP server
      const s2 = await mcp.connect('remote-calc');
      assert.equal(s2.connected, true);
      const r2 = await mcp.callTool('remote-calc', 'calc_double', { n: 21 });
      assert.equal(r2.ok, true);
      assert.equal(r2.text, 'DOUBLE=42');

      // Parse <mcp> tag cleanly across StreamingToolParser
      const parsedCalls = [];
      const parser = new StreamingToolParser({ onToolCall: (c) => parsedCalls.push(c) });
      parser.push('<mcp server="desktop-app" tool="app_ping">{"msg":"tag-test"}</mcp>');
      parser.flush();
      assert.equal(parsedCalls.length, 1);
      assert.equal(parsedCalls[0].name, 'mcp');
      assert.equal(parsedCalls[0].arguments.server, 'desktop-app');
      assert.equal(parsedCalls[0].arguments.tool, 'app_ping');
      assert.equal(parsedCalls[0].arguments.args.msg, 'tag-test');

      // Full AgentEngine end-to-end turn calling <mcp> tool
      client = new OllamaClient(mockBaseUrl);
      const permissions = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.FULL_COMPUTER });
      const tools = new ToolExecutor({ permissions, undoManager: new UndoManager(), mcp });
      const context = new ContextManager({ numCtx: 8192 });
      const agent = new AgentEngine({
        client,
        tools,
        permissions,
        context,
        model: { name: 'qwen2.5-coder:7b', capabilities: ['completion'] },
        protocol: 'tag',
        mode: 'agent',
      });
      let streamedText = '';
      const res = await agent.runTurn('Удвой 33 через MCP', {
        onText: (c) => {
          streamedText += c;
        },
      });
      assert.equal(res.toolExecutions, 1);
      assert.ok(streamedText.includes('66'), `Expected streamed text to include 66, got: ${streamedText}`);
      // Verify agent injected MCP tool prompt block
      const sysMsg = capturedRequests[0].messages[0].content;
      assert.ok(sysMsg.includes('desktop-app') && sysMsg.includes('remote-calc'));

      // Verify Windows-path prompt token budget stays within strict bounds when MCP is disconnected
      const winPath = 'C:\\Users\\runneradmin\\AppData\\Local\\Temp\\ollamacode-test';
      const winTagPrompt = buildSystemPrompt({ workspaceDir: winPath, protocol: 'tag', permissionMode: PERMISSION_MODES.FULL_COMPUTER, mode: 'agent' });
      const winNatPrompt = buildSystemPrompt({ workspaceDir: winPath, protocol: 'native', permissionMode: PERMISSION_MODES.FULL_COMPUTER, mode: 'agent' });
      assert.ok(estimateTokens(winTagPrompt) < 340, `Windows tag prompt too large: ${estimateTokens(winTagPrompt)}`);
      assert.ok(estimateTokens(winNatPrompt) < 260, `Windows native prompt too large: ${estimateTokens(winNatPrompt)}`);
    } finally {
      if (client) client.destroy();
      mcp.closeAll();
      await new Promise((resolve) => httpMcp.close(resolve));
      await mockOllama.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// ---------------------------------------------------------------------------
// 20. MCP Web API (/api/mcp/*) & Minimalist Web UI v1.3.0 Complete Audit
// ---------------------------------------------------------------------------
describe('20. MCP Hub Web API (/api/mcp/*) & Minimalist Web UI v1.3.0 Audit', () => {
  it('exposes all /api/mcp/* routes, connects Full PC in 1 click, runs tools via API & SSE chat, and passes minimalist UI audit', async () => {
    const tmp = await makeTempDir('oc-mcp3-');
    let chatCallStep = 0;
    const mock = createMockOllamaServer({
      customChatHandler: () => {
        chatCallStep += 1;
        if (chatCallStep === 1) {
          return { content: '<mcp server="pc-full" tool="pc_system_info">{}</mcp>', tokDelayMs: 1 };
        }
        return { content: 'Информация о ПК получена через Full PC MCP!', tokDelayMs: 1 };
      },
    });
    const baseUrl = await mock.start();
    const web = await startWebServer({
      explicitHost: baseUrl,
      workspaceDir: tmp,
      storageDir: path.join(tmp, 'store'),
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      version: '1.3.0',
      port: 0,
    });

    try {
      const headers = { 'x-ollamacode-token': web.sessionToken, 'Content-Type': 'application/json' };

      // 1. Initial status
      const st0 = await (await fetch(`${web.url}/api/mcp/status`, { headers })).json();
      assert.equal(st0.ok, true);
      assert.equal(st0.mcp.connectedCount, 0);
      assert.ok(st0.mcp.presets.some((p) => p.id === 'pc-full'));

      // 2. Discover external configs endpoint works cleanly
      const disc = await (await fetch(`${web.url}/api/mcp/discover`, { headers })).json();
      assert.equal(disc.ok, true);
      assert.ok(Array.isArray(disc.discovered));
      assert.ok(Array.isArray(discoverExternalMcpConfigs()));

      // 3. 1-Click connect Full PC MCP preset
      const pcRes = await (
        await fetch(`${web.url}/api/mcp/preset`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ presetId: 'pc-full' }),
        })
      ).json();
      assert.equal(pcRes.ok, true);
      assert.equal(pcRes.server.connected, true);
      assert.equal(pcRes.mcp.connectedCount, 1);

      // 4. Direct UI tool test runner (/api/mcp/call)
      const callRes = await (
        await fetch(`${web.url}/api/mcp/call`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ server: 'pc-full', tool: 'pc_system_info', args: {} }),
        })
      ).json();
      assert.equal(callRes.ok, true);
      assert.match(callRes.output, /CPU:|RAM:/);

      // 5. SSE chat invokes <mcp> tool seamlessly
      const chatResp = await fetch(`${web.url}/api/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: 'Проверь мой ПК через MCP' }),
      });
      const sseText = await chatResp.text();
      assert.ok(sseText.includes('event: tool_start'));
      assert.ok(sseText.includes('event: tool_result'));
      assert.ok(sseText.includes('event: done'));
      const joinedTokens = [...sseText.matchAll(/event: text\ndata: ([^\n]+)/g)]
        .map((m) => JSON.parse(m[1]).chunk || '')
        .join('');
      assert.ok(joinedTokens.includes('Full PC MCP'), `Expected SSE text to contain Full PC MCP, got: ${joinedTokens}`);

      // 6. Disconnect & Remove
      const offRes = await (
        await fetch(`${web.url}/api/mcp/disconnect`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ id: 'pc-full' }),
        })
      ).json();
      assert.equal(offRes.ok, true);
      assert.equal(offRes.mcp.connectedCount, 0);

      const rmRes = await (
        await fetch(`${web.url}/api/mcp/remove`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ id: 'pc-full' }),
        })
      ).json();
      assert.equal(rmRes.ok, true);
      assert.equal(rmRes.mcp.servers.length, 0);

      // 7. Minimalist Web UI v1.3.0 & MCP Drawer Integrity Audit
      const html = await (await fetch(`${web.url}/`)).text();
      assert.ok(html.includes('id="btnDrawerMcp"'));
      assert.ok(html.includes('id="btnToolsHub"'));
      assert.ok(html.includes('id="toolsHubPop"'));
      assert.ok(html.includes('id="drawerMcp"'));
      assert.ok(html.includes('id="btnTogglePcFull"'));
      assert.ok(html.includes('id="heroPcMcpPill"'));
      assert.ok(html.includes('id="mcpPresetsList"'));
      assert.ok(html.includes('id="mcpServersList"'));
      assert.ok(html.includes('id="mcpJsonInput"'));
      assert.ok(html.includes('id="mcpAddCustomBtn"'));

      const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(scriptMatch);
      assert.doesNotThrow(() => new Function(scriptMatch[1]));
      const bodyPart = html.slice(0, html.indexOf('<script>'));
      const htmlIds = new Set([...bodyPart.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
      const jsRefs = [...scriptMatch[1].matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]);
      const missingIds = [...new Set(jsRefs.filter((id) => !htmlIds.has(id)))];
      assert.deepEqual(missingIds, [], `Missing HTML element IDs referenced in JS: ${missingIds.join(', ')}`);
    } finally {
      await web.close();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// =========================================================================
// Suite 21: v1.4.0 Image Generation Crash Fixes, Multi-GPU Hardware & Resource Sliders
// =========================================================================
describe('Suite 21: v1.4.0 ImageGen Hardware Detection, Resource Sliders & Crash Auto-Recovery', () => {
  it('strips ANSI control garbage and diagnoses Vulkan0 OOM & 0xC0000409 driver crashes cleanly', () => {
    const dirty = '\x1b[s\x1b[K |#####| 191/686 - 1018.42it/s\r\n_reserve_n_impl: failed to allocate Vulkan0 buffer of size 1168954372';
    const cleaned = stripAnsiAndControl(dirty);
    assert.ok(!cleaned.includes('\x1b'), 'Must remove ESC sequences');
    assert.ok(!cleaned.includes('|#####|'), 'Must remove ASCII progress bar noise');
    assert.ok(cleaned.includes('failed to allocate Vulkan0 buffer'));

    const diagOom = diagnoseSdError(1, dirty, { backend: 'vulkan', hasCpuFallback: true });
    assert.equal(diagOom.category, 'vram_oom');
    assert.equal(diagOom.retryableWithLowVram, true);
    assert.equal(diagOom.retryableWithCpu, true);
    assert.match(diagOom.shortTitle, /VRAM.*1\.09 ГБ/i);

    const diagCrash = diagnoseSdError(3221226505, 'loading 686/1131 tensors', { backend: 'vulkan', hasCpuFallback: false });
    assert.equal(diagCrash.category, 'driver_crash');
    assert.equal(diagCrash.retryableWithLowVram, true);
    assert.equal(diagCrash.retryableWithCpu, true);
    assert.match(diagCrash.shortTitle, /0xC0000409/);
    assert.match(diagCrash.message, /CUDA 12|CPU/);
  });

  it('detects multi-GPU vendors, distinguishes iGPU vs dGPU, and computes hardware profiles & CLI flags', () => {
    assert.equal(detectGpuVendor('NVIDIA GeForce RTX 3060'), 'nvidia');
    assert.equal(detectGpuVendor('AMD Radeon RX 6600 XT'), 'amd');
    assert.equal(detectGpuVendor('Intel(R) UHD Graphics 770'), 'intel');
    assert.equal(isIntegratedGpuName('Intel(R) UHD Graphics 770'), true);
    assert.equal(isIntegratedGpuName('AMD Radeon(TM) Graphics'), true);
    assert.equal(isIntegratedGpuName('NVIDIA GeForce RTX 4070'), false);

    const merged = mergeDetectedGpus(
      [{ index: 0, name: 'NVIDIA GeForce RTX 3060', vendor: 'nvidia', integrated: false, vramTotalMb: 12288, vramUsedMb: 1024 }],
      [
        { index: 0, name: 'Intel(R) UHD Graphics 770', vendor: 'intel', integrated: true, vramTotalMb: 1024, vramUsedMb: 0 },
        { index: 1, name: 'NVIDIA GeForce RTX 3060', vendor: 'nvidia', integrated: false, vramTotalMb: 4095, vramUsedMb: 0 },
      ]
    );
    assert.equal(merged.length, 2, 'Must deduplicate identical NVIDIA GPU while keeping Intel iGPU');
    assert.equal(merged[0].vramTotalMb, 12288, 'Must keep accurate 12GB VRAM from nvidia-smi');

    const rec4 = buildHardwareRecommendation({
      cpu: { model: 'Ryzen 5 5600', cores: 12 },
      ram: { totalBytes: 16 * 1024 ** 3, freeBytes: 10 * 1024 ** 3 },
      gpus: [{ index: 0, name: 'NVIDIA GeForce GTX 1650', vendor: 'nvidia', integrated: false, vramTotalMb: 4096 }],
    });
    assert.equal(rec4.recommendedBackend, 'cuda12');
    assert.equal(rec4.recommendedSettings.offloadToCpu, true);
    assert.equal(rec4.recommendedSettings.diffusionFa, true);
    assert.equal(rec4.recommendedSettings.quantType, 'q8_0');

    const rec12 = buildHardwareRecommendation({
      cpu: { model: 'Core i7-13700K', cores: 24 },
      ram: { totalBytes: 32 * 1024 ** 3, freeBytes: 24 * 1024 ** 3 },
      gpus: merged,
    });
    assert.equal(rec12.primaryGpu.name, 'NVIDIA GeForce RTX 3060');
    assert.equal(rec12.recommendedSettings.offloadToCpu, false);
    assert.equal(rec12.recommendedSettings.vramLimitPct, 85);

    const recCpu = buildHardwareRecommendation({
      cpu: { model: 'Intel Core i5', cores: 8 },
      ram: { totalBytes: 8 * 1024 ** 3, freeBytes: 4 * 1024 ** 3 },
      gpus: [],
    });
    assert.equal(recCpu.recommendedBackend, 'cpu');
    assert.equal(recCpu.recommendedSettings.vramLimitPct, 0);

    const planHigh = buildSdCliArgs({
      modelPath: 'model.safetensors',
      outPath: 'out.png',
      prompt: 'cat',
      width: 512,
      height: 512,
      steps: 20,
      settings: { vramLimitPct: 85, cpuThreads: 6, diffusionFa: true, vaeTiling: true, quantType: 'f16', sampler: 'dpm++2m' },
      hw: rec12,
      backend: 'vulkan',
      forceSafeMode: false,
    });
    assert.ok(planHigh.args.includes('--diffusion-fa'));
    assert.ok(planHigh.args.includes('--vae-tiling'));
    assert.ok(planHigh.args.includes('-t') && planHigh.args[planHigh.args.indexOf('-t') + 1] === '6');
    assert.ok(planHigh.args.includes('--sampling-method') && planHigh.args[planHigh.args.indexOf('--sampling-method') + 1] === 'dpm++2m');
    assert.ok(!planHigh.args.includes('--offload-to-cpu'));

    const planSafe = buildSdCliArgs({
      modelPath: 'model.safetensors',
      outPath: 'out.png',
      prompt: 'cat',
      width: 512,
      height: 512,
      steps: 20,
      settings: { vramLimitPct: 85, cpuThreads: 6 },
      hw: rec4,
      backend: 'vulkan',
      forceSafeMode: true,
    });
    assert.ok(planSafe.args.includes('--offload-to-cpu'));
    assert.ok(planSafe.args.includes('--clip-on-cpu'));
    assert.ok(planSafe.args.includes('--vae-on-cpu'));
    assert.ok(planSafe.args.includes('--type') && planSafe.args[planSafe.args.indexOf('--type') + 1] === 'q8_0');

    const est = estimateResourceUsage({
      width: 1024,
      height: 1024,
      modelArch: 'sdxl',
      settings: { vramLimitPct: 95, offloadToCpu: false, quantType: 'f16', diffusionFa: false },
      hw: rec4,
    });
    assert.ok(est.estimatedVramGb > 4, 'SDXL FP16 without offload must exceed 4GB estimate');
    assert.ok(Boolean(est.warning), 'Must warn user when estimate exceeds card VRAM');
  });

  it('auto-recovers from Vulkan0 OOM via safe-mode retry AND falls back to CPU engine on 0xC0000409 crash', async () => {
    const tmp = await makeTempDir('ollamacode-ig-recover-');
    try {
      const binDir = path.join(tmp, 'sd-bin');
      const modelsDir = path.join(tmp, 'image-models');
      const outDir = path.join(tmp, 'generated-images');
      await fsp.mkdir(path.join(binDir, 'vulkan'), { recursive: true });
      await fsp.mkdir(path.join(binDir, 'cpu'), { recursive: true });
      await fsp.mkdir(modelsDir, { recursive: true });
      await fsp.writeFile(path.join(modelsDir, 'test_sd15.safetensors'), 'fake-model');

      const binName = process.platform === 'win32' ? 'sd-cli.exe' : 'sd-cli';
      const fakePng = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      );

      const vkBin = path.join(binDir, 'vulkan', binName);
      const cpuBin = path.join(binDir, 'cpu', binName);
      await fsp.writeFile(vkBin, 'stub');
      await fsp.writeFile(cpuBin, 'stub');

      const mgr = new ImageGenManager({ baseDir: tmp, binDir, modelsDir, outDir });
      const found = mgr.findInstalledSdBinaries();
      assert.equal(found.vulkan, vkBin);
      assert.equal(found.cpu, cpuBin);

      mgr.saveSettings({
        backend: 'vulkan',
        vramLimitPct: 90,
        offloadToCpu: false,
        clipOnCpu: false,
        vaeOnCpu: false,
        quantType: 'f16',
        autoFallbackOnError: true,
        unloadOllamaBeforeGen: true,
      });
      assert.ok(fs.existsSync(mgr.configPath), 'Settings must persist to imagegen-config.json');

      let unloadCalled = 0;
      const callsA = [];
      mgr._runSdCliOnce = async ({ cliArgs, outPath, backend }) => {
        callsA.push({ backend, cliArgs });
        if (callsA.length === 1) {
          return { ok: false, exitCode: 1, rawStderr: '_reserve_n_impl: failed to allocate Vulkan0 buffer of size 1168954372' };
        }
        assert.ok(cliArgs.includes('--offload-to-cpu'), 'Retry must enable --offload-to-cpu');
        assert.ok(cliArgs.includes('--diffusion-fa'), 'Retry must enable --diffusion-fa');
        assert.ok(cliArgs.includes('--type') && cliArgs.includes('q8_0'), 'Retry must quantize to q8_0');
        await fsp.writeFile(outPath, fakePng);
        return { ok: true };
      };

      const resA = await mgr.generateImage({
        prompt: 'cyberpunk owl',
        modelFile: 'test_sd15.safetensors',
        width: 512,
        height: 512,
        steps: 10,
        onBeforeGpuGen: async () => { unloadCalled++; },
      });
      assert.equal(resA.ok, true);
      assert.equal(unloadCalled, 1, 'Must call onBeforeGpuGen to unload Ollama LLM from VRAM');
      assert.equal(callsA.length, 2);
      assert.match(resA.backendUsed, /vulkan.*эконом/i);
      assert.ok(fs.existsSync(resA.path));

      const callsB = [];
      mgr._runSdCliOnce = async ({ sdBin, outPath, backend }) => {
        callsB.push({ backend, sdBin });
        if (backend !== 'cpu') {
          return { ok: false, exitCode: 3221226505, rawStderr: 'loading 686/1131 tensors' };
        }
        assert.equal(sdBin, cpuBin, 'CPU fallback must execute sd-bin/cpu binary');
        await fsp.writeFile(outPath, fakePng);
        return { ok: true };
      };

      const resB = await mgr.generateImage({
        prompt: 'mountain sunset',
        modelFile: 'test_sd15.safetensors',
        width: 512,
        height: 512,
        steps: 10,
      });
      assert.equal(resB.ok, true);
      assert.equal(callsB.length, 3, 'Should try vulkan normal -> vulkan safe -> cpu fallback');
      assert.match(resB.backendUsed, /cpu/i);
      assert.ok(fs.existsSync(resB.path));
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('exposes /api/imagegen/hardware, /api/imagegen/settings, /api/imagegen/auto-config & passes Web UI v1.4.0 audit', async () => {
    const tmp = await makeTempDir('ollamacode-ig-api-');
    const mock = createMockOllamaServer();
    const baseUrl = await mock.start();
    const web = await startWebServer({
      explicitHost: baseUrl,
      workspaceDir: tmp,
      storageDir: path.join(tmp, 'store'),
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      version: '1.4.0',
      port: 0,
    });
    const headers = { 'Content-Type': 'application/json', 'x-ollamacode-token': web.sessionToken };

    try {
      const hwRes = await (await fetch(`${web.url}/api/imagegen/hardware`, { headers })).json();
      assert.equal(hwRes.ok, true);
      assert.ok(hwRes.hardware.cpuCores >= 1);
      assert.ok(hwRes.hardware.ramTotalGb > 0);
      assert.ok(Array.isArray(hwRes.hardware.gpus));
      assert.ok(typeof hwRes.hardware.recommendedBackend === 'string');

      const setRes = await (
        await fetch(`${web.url}/api/imagegen/settings`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            backend: 'cuda12',
            vramLimitPct: 40,
            cpuThreads: 2,
            ramLimitPct: 60,
            quantType: 'q8_0',
            sampler: 'dpm++2m',
            unloadOllamaBeforeGen: true,
            autoFallbackOnError: true,
          }),
        })
      ).json();
      assert.equal(setRes.ok, true);
      assert.equal(setRes.settings.backend, 'cuda12');
      assert.equal(setRes.settings.vramLimitPct, 40);
      assert.equal(setRes.settings.cpuThreads, 2);
      assert.equal(setRes.settings.quantType, 'q8_0');
      assert.equal(setRes.settings.sampler, 'dpm++2m');
      assert.ok(setRes.imageGen.hardware);
      assert.ok(setRes.imageGen.estimate);

      const autoRes = await (
        await fetch(`${web.url}/api/imagegen/auto-config`, { method: 'POST', headers, body: '{}' })
      ).json();
      assert.equal(autoRes.ok, true);
      assert.equal(autoRes.settings.backend, 'auto');
      assert.equal(autoRes.settings.diffusionFa, true);

      const html = await (await fetch(`${web.url}/`)).text();
      for (const reqId of [
        'igPaneGen',
        'igPaneConfig',
        'igHwCard',
        'igAutoTuneBtn',
        'igBackendSelect',
        'igGpuSelect',
        'igVramSlider',
        'igCpuSlider',
        'igRamSlider',
        'igQuantSelect',
        'igSamplerSelect',
        'igEstBox',
        'igFlagFa',
        'igFlagTiling',
        'igFlagUnloadOllama',
        'igFlagAutoFallback',
        'igErrorHelper',
        'igFixLowVramBtn',
        'igFixCpuBtn',
        'igSaveConfigBtn',
      ]) {
        assert.ok(html.includes(`id="${reqId}"`), `Missing v1.4.0 UI element: ${reqId}`);
      }

      const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(scriptMatch);
      assert.doesNotThrow(() => new Function(scriptMatch[1]));
      const bodyPart = html.slice(0, html.indexOf('<script>'));
      const htmlIds = new Set([...bodyPart.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
      const jsRefs = [...scriptMatch[1].matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]);
      const missingIds = [...new Set(jsRefs.filter((id) => !htmlIds.has(id)))];
      assert.deepEqual(missingIds, [], `Missing HTML element IDs referenced in JS: ${missingIds.join(', ')}`);
    } finally {
      await web.close();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// =========================================================================
// Suite 22: v1.5.0 Multi-Platform Adaptation (Win x64, Win10/11 x32, Linux, Android APK)
// =========================================================================
describe('Suite 22: v1.5.0 Multi-Platform (Win x64, Win10/11 x32, Linux x64/ARM64, Android APK & LAN)', () => {
  it('enforces LAN host allowlist safely and exposes /api/ping & /api/lan/info for Android APK discovery', async () => {
    assert.equal(isAllowedHostHeader('127.0.0.1:3456', false), true);
    assert.equal(isAllowedHostHeader('localhost:3456', false), true);
    assert.equal(isAllowedHostHeader('192.168.1.42:3456', false), false);
    assert.equal(isAllowedHostHeader('evil.example.com', false), false);

    assert.equal(isAllowedHostHeader('192.168.1.42:3456', true), true);
    assert.equal(isAllowedHostHeader('10.0.0.12:3456', true), true);
    assert.equal(isAllowedHostHeader('172.20.10.2:3456', true), true);
    assert.equal(isAllowedHostHeader('my-pc.local:3456', true), true);
    assert.equal(isAllowedHostHeader('evil.example.com', true), false);

    const parsedArgs = parseCliArgs(['--lan', '--bind', '0.0.0.0', '--port', '4123']);
    assert.equal(parsedArgs.lan, true);
    assert.equal(parsedArgs.bind, '0.0.0.0');
    assert.equal(parsedArgs.port, 4123);

    const tmp = await makeTempDir('ollamacode-lan-');
    const mock = createMockOllamaServer();
    const baseUrl = await mock.start();
    const web = await startWebServer({
      explicitHost: baseUrl,
      workspaceDir: tmp,
      storageDir: path.join(tmp, 'store'),
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      version: '1.5.0',
      lan: true,
      port: 0,
    });

    try {
      assert.equal(web.lanEnabled, true);
      assert.ok(Array.isArray(getLocalLanAddresses()));

      const pingRes = await fetch(`${web.url}/api/ping`);
      assert.equal(pingRes.status, 200);
      const ping = await pingRes.json();
      assert.equal(ping.ok, true);
      assert.equal(ping.app, 'ollamacode');
      assert.equal(ping.version, '1.5.0');
      assert.equal(ping.lan, true);
      assert.equal(ping.sessionToken, undefined);

      const lanRes = await (
        await fetch(`${web.url}/api/lan/info`, {
          headers: { 'x-ollamacode-token': web.sessionToken },
        })
      ).json();
      assert.equal(lanRes.ok, true);
      assert.equal(lanRes.lanEnabled, true);
      assert.equal(lanRes.platform, process.platform);
      assert.equal(lanRes.arch, process.arch);

      const html = await (await fetch(`${web.url}/`)).text();
      assert.ok(html.includes('viewport-fit=cover'));
      assert.ok(html.includes('@media (max-width: 768px)'));
    } finally {
      await web.close();
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('selects correct assets for Windows x64, Windows 10 x32 (pure ia32), Windows 11 x32 (WOW64), Linux x64 & Linux ARM64', () => {
    const sdAssets = [
      { name: 'sd-master-bin-win-vulkan-x64.zip', browser_download_url: 'https://example/win-vk-x64.zip' },
      { name: 'sd-master-bin-win-cuda12-x64.zip', browser_download_url: 'https://example/win-cu12-x64.zip' },
      { name: 'sd-master-bin-Linux-Ubuntu-24.04-x86_64.zip', browser_download_url: 'https://example/lin-x64.zip' },
      { name: 'sd-master-bin-Linux-Ubuntu-24.04-arm64.zip', browser_download_url: 'https://example/lin-arm64.zip' },
    ];
    assert.equal(selectSdReleaseAsset(sdAssets, { platform: 'win32', arch: 'x64', variant: 'vulkan' })?.name, 'sd-master-bin-win-vulkan-x64.zip');
    assert.equal(selectSdReleaseAsset(sdAssets, { platform: 'win32', arch: 'ia32', isWow64: true, variant: 'cuda12' })?.name, 'sd-master-bin-win-cuda12-x64.zip');
    assert.equal(selectSdReleaseAsset(sdAssets, { platform: 'win32', arch: 'ia32', isWow64: false, variant: 'vulkan' }), null);
    assert.equal(selectSdReleaseAsset(sdAssets, { platform: 'linux', arch: 'x64', variant: 'cpu' })?.name, 'sd-master-bin-Linux-Ubuntu-24.04-x86_64.zip');
    assert.equal(selectSdReleaseAsset(sdAssets, { platform: 'linux', arch: 'arm64', variant: 'cpu' })?.name, 'sd-master-bin-Linux-Ubuntu-24.04-arm64.zip');

    const whisperAssets = [
      { name: 'whisper-bin-x64.zip', browser_download_url: 'https://example/w-x64.zip' },
      { name: 'whisper-bin-Win32.zip', browser_download_url: 'https://example/w-win32.zip' },
      { name: 'whisper-bin-linux-x64.zip', browser_download_url: 'https://example/w-lin64.zip' },
      { name: 'whisper-bin-linux-arm64.zip', browser_download_url: 'https://example/w-linarm.zip' },
    ];
    assert.equal(selectWhisperReleaseAsset(whisperAssets, { platform: 'win32', arch: 'x64' })?.name, 'whisper-bin-x64.zip');
    assert.equal(selectWhisperReleaseAsset(whisperAssets, { platform: 'win32', arch: 'ia32', isWow64: false })?.name, 'whisper-bin-Win32.zip');
    assert.equal(selectWhisperReleaseAsset(whisperAssets, { platform: 'win32', arch: 'ia32', isWow64: true })?.name, 'whisper-bin-x64.zip');
    assert.equal(selectWhisperReleaseAsset(whisperAssets, { platform: 'linux', arch: 'arm64' })?.name, 'whisper-bin-linux-arm64.zip');
  });

  it('strips Authenticode from both PE32 (32-bit x86) and PE32+ (64-bit x64) headers and validates Android APK project files', () => {
    const makePe = (is64) => {
      const peOff = 0x80;
      const optOff = peOff + 24;
      const certDirOff = optOff + (is64 ? 112 : 96) + 4 * 8;
      const bodyLen = 0x200;
      const sigLen = 0x40;
      const buf = Buffer.alloc(bodyLen + sigLen);
      buf.write('MZ', 0, 'ascii');
      buf.writeUInt32LE(peOff, 0x3c);
      buf.write('PE\0\0', peOff, 'ascii');
      buf.writeUInt16LE(is64 ? 0x8664 : 0x014c, peOff + 4);
      buf.writeUInt16LE(is64 ? 0x20b : 0x10b, optOff);
      buf.writeUInt32LE(0x12345678, optOff + 64);
      buf.writeUInt32LE(bodyLen, certDirOff);
      buf.writeUInt32LE(sigLen, certDirOff + 4);
      return { buf, bodyLen, certDirOff, optOff };
    };

    for (const is64 of [false, true]) {
      const { buf, bodyLen, certDirOff, optOff } = makePe(is64);
      const stripped = stripPeAuthenticode(buf);
      assert.equal(stripped.length, bodyLen, `PE${is64 ? '32+' : '32'} trailing Authenticode must be stripped`);
      assert.equal(stripped.readUInt32LE(optOff + 64), 0, 'Checksum must be zeroed');
      assert.equal(stripped.readUInt32LE(certDirOff), 0, 'Cert offset must be zeroed');
      assert.equal(stripped.readUInt32LE(certDirOff + 4), 0, 'Cert size must be zeroed');
    }

    const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const manifestPath = path.join(projectRoot, 'android', 'AndroidManifest.xml');
    const javaPath = path.join(projectRoot, 'android', 'src', 'com', 'ollamacode', 'app', 'MainActivity.java');
    const mobileHtmlPath = path.join(projectRoot, 'android', 'assets', 'index.html');
    const buildApkPath = path.join(projectRoot, 'scripts', 'build-apk.sh');

    assert.ok(fs.existsSync(manifestPath));
    assert.ok(fs.existsSync(javaPath));
    assert.ok(fs.existsSync(mobileHtmlPath));
    assert.ok(fs.existsSync(buildApkPath));

    const manifest = fs.readFileSync(manifestPath, 'utf8');
    assert.ok(manifest.includes('package="com.ollamacode.app"'));
    assert.ok(manifest.includes('android:usesCleartextTraffic="true"'));

    const javaSrc = fs.readFileSync(javaPath, 'utf8');
    assert.ok(javaSrc.includes('OllamaCodeAndroid'));
    assert.ok(javaSrc.includes('scanLanAsync'));
    assert.ok(javaSrc.includes('httpStreamChatAsync'));

    const mobHtml = fs.readFileSync(mobileHtmlPath, 'utf8');
    const scriptMatch = mobHtml.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch);
    assert.doesNotThrow(() => new Function(scriptMatch[1]));
    const bodyPart = mobHtml.slice(0, mobHtml.indexOf('<script>'));
    const htmlIds = new Set([...bodyPart.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    const jsRefs = [...scriptMatch[1].matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]);
    const missingIds = [...new Set(jsRefs.filter((id) => !htmlIds.has(id)))];
    assert.deepEqual(missingIds, [], `Missing Android HTML IDs: ${missingIds.join(', ')}`);
  });
});

describe('23. Uninterrupted Free High-Speed Cloud Failover Mesh (v1.6.0)', () => {
  it('validates presets, key masking, multi-key pool parsing, Retry-After, error classification & OpenAI multimodal conversion', () => {
    assert.ok(FREE_PROVIDER_PRESETS.length >= 10);
    assert.ok(FREE_PROVIDER_PRESETS.some((p) => p.id === 'groq'));
    assert.ok(FREE_PROVIDER_PRESETS.some((p) => p.id === 'gemini'));
    assert.ok(FREE_PROVIDER_PRESETS.some((p) => p.id === 'nvidia_nim'));
    assert.ok(FREE_PROVIDER_PRESETS.some((p) => p.id === 'openrouter'));
    assert.ok(FREE_PROVIDER_PRESETS.some((p) => p.id === 'pollinations_free' && !p.requiresKey));

    assert.equal(maskApiKey('gsk_1234567890abcdef'), 'gsk_…cdef');
    assert.equal(maskApiKey('keyA, keyB\nkeyC'), '•••• (+2 ключей)');
    assert.deepEqual(parseKeyPool(' k1 , k2 \n k1 ; k3 '), ['k1', 'k2', 'k3']);
    assert.equal(parseRetryAfterMs('25'), 25000);

    const c429 = classifyProviderError({ statusCode: 429, message: 'Rate limit exceeded', retryAfter: '12' }, 1);
    assert.equal(c429.kind, 'rate_limit');
    assert.equal(c429.cooldownMs, 12000);
    assert.equal(c429.retryable, true);

    const cTtft = classifyProviderError({ code: 'TTFT_TIMEOUT', message: 'timeout' }, 1);
    assert.equal(cTtft.kind, 'timeout');
    assert.equal(cTtft.retryable, true);

    const cAbort = classifyProviderError({ name: 'AbortError', message: 'aborted' }, 1);
    assert.equal(cAbort.kind, 'abort');
    assert.equal(cAbort.retryable, false);

    const converted = convertOllamaMessagesToOpenAi([
      { role: 'user', content: 'Look at this', images: ['AAAA'] },
      { role: 'assistant', content: '', tool_calls: [{ id: 'tc1', function: { name: 'read_file', arguments: { path: 'a.js' } } }] },
      { role: 'tool', content: 'ok' },
    ]);
    assert.ok(Array.isArray(converted[0].content));
    assert.equal(converted[0].content[1].type, 'image_url');
    assert.equal(converted[1].tool_calls[0].function.name, 'read_file');
    assert.equal(converted[2].tool_call_id, 'tc1');

    const cliParsed = parseCliArgs(['--turbo', '--lan', '--port', '4123']);
    assert.equal(cliParsed.turbo, true);
    assert.equal(cliParsed.lan, true);
    assert.equal(cliParsed.port, 4123);
  });

  it('automatically fails over across 429 rate-limit, multi-key rotation, TTFT stall timeout, mid-stream drop & local Ollama fallback', async () => {
    const tmp = await makeTempDir();
    let stalledReqRef = null;
    const hitLog = [];

    // Mock OpenAI-compatible cluster server simulating 5 real-world failure modes + healthy fast node
    const mockCloud = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const auth = req.headers.authorization || '';
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
        hitLog.push({ url: req.url, auth, model: body.model });

        if (req.url === '/node-429/models') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ data: [{ id: 'fast-m1' }] }));
          return;
        }
        // Multi-key node: key1 gets 429, key2 succeeds!
        if (req.url === '/node-multikey/chat/completions') {
          if (auth === 'Bearer key_bad_429') {
            res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '10' });
            res.end(JSON.stringify({ error: { message: 'Too many requests' } }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Успех через второй ключ!' } }] })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }
        // Always 429 node
        if (req.url === '/node-429/chat/completions') {
          res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '20' });
          res.end(JSON.stringify({ error: { message: 'Quota exceeded' } }));
          return;
        }
        // TTFT Stall node: hangs without sending any token
        if (req.url === '/node-stall/chat/completions') {
          stalledReqRef = res;
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          return;
        }
        // Mid-stream drop node: emits 20 chars then destroys socket abruptly!
        if (req.url === '/node-drop/chat/completions') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Первая часть ответа, ' } }] })}\n\n`);
          setTimeout(() => { try { res.socket?.destroy(); } catch {} }, 25);
          return;
        }
        // Healthy ultra-fast backup node
        if (req.url === '/node-fast/chat/completions') {
          const isResume = (body.messages || []).some((m) => String(m.content || '').includes('Продолжи предыдущий ответ'));
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { reasoning_content: 'Думаю быстро' } }] })}\n\n`);
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: isResume ? 'и бесшовное продолжение!' : 'Привет с турбо-сервера!' } }] })}\n\n`);
          res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 15, completion_tokens: 12 } })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }
        res.writeHead(500);
        res.end('server error');
      });
    });

    await new Promise((r) => mockCloud.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${mockCloud.address().port}`;
    const mockOllama = createMockOllamaServer();
    const ollamaUrl = await mockOllama.start();
    const localClient = new OllamaClient(ollamaUrl);

    try {
      const cfgPath = path.join(tmp, 'cloud-mesh.json');
      const mesh = new CloudMeshManager({ configPath: cfgPath });
      mesh.updateConfig({
        mode: CLOUD_MODES.TURBO_FAILOVER,
        strategy: CLOUD_STRATEGIES.PRIORITY,
        firstTokenTimeoutMs: 3000,
        nodes: [
          { id: 'n1', presetId: 'custom_openai', name: 'Node-429', baseUrl: `${base}/node-429`, apiKey: 'k1', model: 'm1', enabled: true, priority: 10 },
          { id: 'n2', presetId: 'custom_openai', name: 'Node-Stall', baseUrl: `${base}/node-stall`, apiKey: 'k2', model: 'm2', enabled: true, priority: 20 },
          { id: 'n3', presetId: 'custom_openai', name: 'Node-Fast', baseUrl: `${base}/node-fast`, apiKey: 'k3', model: 'm3', enabled: true, priority: 30 },
        ],
      });

      // 1. 429 -> TTFT stall watchdog -> Healthy fast node!
      const failovers = [];
      let streamed = '';
      let thought = '';
      const r1 = await mesh.chatStream({
        localClient,
        localConnected: true,
        localModelName: 'qwen2.5-coder:7b',
        model: 'qwen2.5-coder:7b',
        messages: [{ role: 'user', content: 'Тест бесперебойности' }],
        onToken: (c) => { streamed += c; },
        onThinking: (t) => { thought += t; },
        onFailover: (ev) => failovers.push(ev),
      });

      assert.equal(r1.content, 'Привет с турбо-сервера!');
      assert.equal(streamed, 'Привет с турбо-сервера!');
      assert.equal(thought, 'Думаю быстро');
      assert.equal(r1.metrics.nodeId, 'n3');
      assert.equal(r1.metrics.failoverCount, 2);
      assert.equal(failovers.length, 2);

      // Circuit breaker MUST have put n1 and n2 on cooldown, so next request hits n3 directly (0 failovers!)
      const stAfter = mesh.getStatus();
      assert.equal(stAfter.nodes.find((n) => n.id === 'n1').health.status, 'cooldown');
      assert.equal(stAfter.nodes.find((n) => n.id === 'n2').health.status, 'cooldown');
      assert.equal(stAfter.nodes.find((n) => n.id === 'n3').health.status, 'healthy');

      const rDirect = await mesh.chatStream({
        localClient,
        localConnected: true,
        localModelName: 'qwen2.5-coder:7b',
        model: 'qwen2.5-coder:7b',
        messages: [{ role: 'user', content: 'Второй запрос' }],
      });
      assert.equal(rDirect.metrics.nodeId, 'n3');
      assert.equal(rDirect.metrics.failoverCount, 0);

      // 2. Multi-key rotation inside a single node (key1 429 -> key2 200!)
      mesh.updateConfig({
        nodes: [
          { id: 'nmk', presetId: 'custom_openai', name: 'MultiKey', baseUrl: `${base}/node-multikey`, apiKey: 'key_bad_429, key_good_200', model: 'mk', enabled: true, priority: 10 },
        ],
      });
      const rMk = await mesh.chatStream({
        model: 'mk',
        messages: [{ role: 'user', content: 'Ротация ключей' }],
      });
      assert.equal(rMk.content, 'Успех через второй ключ!');
      assert.equal(rMk.metrics.failoverCount, 1);

      // 3. Mid-stream drop -> seamless continuation on backup node!
      mesh.updateConfig({
        seamlessMidStreamResume: true,
        nodes: [
          { id: 'ndrop', presetId: 'custom_openai', name: 'Node-Drop', baseUrl: `${base}/node-drop`, apiKey: 'kd', model: 'md', enabled: true, priority: 10 },
          { id: 'nfast', presetId: 'custom_openai', name: 'Node-Fast', baseUrl: `${base}/node-fast`, apiKey: 'kf', model: 'mf', enabled: true, priority: 20 },
        ],
      });
      let midText = '';
      const rMid = await mesh.chatStream({
        model: 'md',
        messages: [{ role: 'user', content: 'Дай длинный ответ' }],
        onToken: (c) => { midText += c; },
      });
      assert.equal(rMid.content, 'Первая часть ответа, и бесшовное продолжение!');
      assert.equal(midText, 'Первая часть ответа, и бесшовное продолжение!');
      assert.equal(rMid.metrics.failoverCount, 1);

      // 4. All cloud nodes 429 -> automatic seamless fallback to Local Ollama!
      mesh.updateConfig({
        autoFallbackLocal: true,
        nodes: [
          { id: 'nonly429', presetId: 'custom_openai', name: 'Node-429', baseUrl: `${base}/node-429`, apiKey: 'k1', model: 'm1', enabled: true, priority: 10 },
        ],
      });
      const rLocal = await mesh.chatStream({
        localClient,
        localConnected: true,
        localModelName: 'qwen2.5-coder:7b',
        model: 'qwen2.5-coder:7b',
        messages: [{ role: 'user', content: 'Привет, ответь локально' }],
      });
      assert.equal(rLocal.metrics.provider, 'ollama');
      assert.equal(rLocal.metrics.failoverCount, 1);
      assert.ok(rLocal.content.length > 0);
    } finally {
      if (stalledReqRef) { try { stalledReqRef.destroy(); } catch {} }
      localClient.destroy();
      await mockOllama.stop();
      if (typeof mockCloud.closeAllConnections === 'function') mockCloud.closeAllConnections();
      await new Promise((r) => mockCloud.close(r));
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('serves /api/cloud/* and full SSE /api/chat without local Ollama + uninterrupted cloud_auto image failover', async () => {
    const tmp = await makeTempDir();
    // Tiny valid 1x1 PNG buffer padded >300 bytes for realistic validation
    const fakePng = Buffer.concat([
      Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de', 'hex'),
      Buffer.alloc(320, 0x42),
    ]);

    let hordePollCount = 0;
    const mockExt = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        if (req.url === '/llm/models') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ data: [{ id: 'turbo-free-120b' }] }));
          return;
        }
        if (req.url === '/llm/chat/completions') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Работает без локальной Ollama!' } }] })}\n\n`);
          res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { completion_tokens: 10 } })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }
        // Simulate Pollinations 429 -> ImageGenManager MUST automatically fail over to AI Horde!
        if (req.url.startsWith('/pollinations/')) {
          res.writeHead(429, { 'Content-Type': 'text/plain' });
          res.end('rate limited');
          return;
        }
        if (req.url === '/horde/generate/async') {
          res.writeHead(202, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ id: 'job-horde-42' }));
          return;
        }
        if (req.url === '/horde/generate/check/job-horde-42') {
          hordePollCount++;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ done: hordePollCount >= 2, wait_time: 1, queue_position: 0, faulted: false }));
          return;
        }
        if (req.url === '/horde/generate/status/job-horde-42') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ generations: [{ img: fakePng.toString('base64'), model: 'FLUX-Community' }] }));
          return;
        }
        res.writeHead(404);
        res.end();
      });
    });

    await new Promise((r) => mockExt.listen(0, '127.0.0.1', r));
    const extBase = `http://127.0.0.1:${mockExt.address().port}`;

    const imgMgr = new ImageGenManager({
      baseDir: path.join(tmp, 'img-store'),
      cloudImageEndpoints: {
        pollinationsKeylessBase: `${extBase}/pollinations`,
        pollinationsUnifiedBase: `${extBase}/pollinations`,
        aihordeBase: `${extBase}/horde`,
      },
    });

    // Point explicitHost to a closed port so local Ollama is definitively offline!
    const web = await startWebServer({
      workspaceDir: tmp,
      explicitHost: 'http://127.0.0.1:1',
      port: 0,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      storageDir: path.join(tmp, 'web-store'),
      imageGen: imgMgr,
    });

    try {
      const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };

      // 1. Add custom fast cloud node via REST API & enable cloud_only
      const saved = await (await fetch(`${web.url}/api/cloud/node/save`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          presetId: 'custom_openai',
          name: 'Mock-Groq',
          baseUrl: `${extBase}/llm`,
          apiKey: 'gsk_secret_1234567890',
          model: 'turbo-free-120b',
          enabled: true,
          priority: 1,
        }),
      })).json();
      assert.equal(saved.ok, true);
      assert.equal(saved.node.maskedKey, 'gsk_…7890');
      assert.ok(!JSON.stringify(saved).includes('gsk_secret_1234567890'), 'Raw API key must never leak in status JSON');

      const cfgRes = await (await fetch(`${web.url}/api/cloud/config`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode: 'cloud_only', strategy: 'priority' }),
      })).json();
      assert.equal(cfgRes.ok, true);
      assert.equal(cfgRes.canServe, true);

      // 2. Probe node & fetch live models
      const probeRes = await (await fetch(`${web.url}/api/cloud/probe`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: saved.node.id }),
      })).json();
      assert.equal(probeRes.ok, true);
      assert.equal(probeRes.results[0].ok, true);
      assert.deepEqual(probeRes.results[0].models, ['turbo-free-120b']);

      // 3. Stream /api/chat completely WITHOUT local Ollama running!
      const chatResp = await fetch(`${web.url}/api/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ message: 'Привет из облака!' }),
      });
      assert.equal(chatResp.status, 200);
      const sseText = await chatResp.text();
      assert.ok(sseText.includes('Работает без локальной Ollama!'), `Expected streamed cloud text in SSE: ${sseText.slice(0, 300)}`);
      assert.ok(sseText.includes('event: done'));

      // 4. Test uninterrupted cloud_auto Image Generation failover (Pollinations 429 -> AI Horde success!)
      const imgOut = await imgMgr.generateImage({
        prompt: 'cyberpunk cat neon city',
        width: 512,
        height: 512,
        steps: 15,
        settingsOverride: { backend: 'cloud_auto' },
      });
      assert.equal(imgOut.backendUsed, 'cloud:aihorde');
      assert.ok(fs.existsSync(imgOut.path));

      // 4b. Verify ROUND_ROBIN quota balancing rotates across healthy nodes
      const rrMesh = new CloudMeshManager({ configPath: path.join(tmp, 'rr.json') });
      rrMesh.updateConfig({
        mode: CLOUD_MODES.CLOUD_ONLY,
        strategy: CLOUD_STRATEGIES.ROUND_ROBIN,
        nodes: [
          { id: 'a', presetId: 'custom_openai', name: 'A', baseUrl: `${extBase}/llm`, model: 'mA', enabled: true, priority: 10 },
          { id: 'b', presetId: 'custom_openai', name: 'B', baseUrl: `${extBase}/llm`, model: 'mB', enabled: true, priority: 20 },
        ],
      });
      const plan1 = rrMesh.selectExecutionPlan();
      const plan2 = rrMesh.selectExecutionPlan();
      assert.equal(plan1[0].id, 'a');
      assert.equal(plan2[0].id, 'b');

      // 5. Verify Web UI HTML has Cloud Mesh drawer, valid JS syntax & zero missing IDs
      const html = buildWebUiHtml({ sessionToken: 't', version: '1.7.0' });
      assert.ok(html.includes('id="btnDrawerCloud"'));
      assert.ok(html.includes('id="drawerCloud"'));
      assert.ok(html.includes('value="cloud_auto"'));
      const m = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(m);
      assert.doesNotThrow(() => new Function(m[1]));
      const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((x) => x[1]));
      const refs = [...m[1].matchAll(/getElementById\('([^']+)'\)/g)].map((x) => x[1]);
      const missing = [...new Set(refs.filter((id) => !ids.has(id)))];
      assert.deepEqual(missing, []);
    } finally {
      await web.close();
      if (typeof mockExt.closeAllConnections === 'function') mockExt.closeAllConnections();
      await new Promise((r) => mockExt.close(r));
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// ============================================================================
// 24. Expanded 24-Server Cluster & Verified-Working Active Failover (v1.7.0)
// ============================================================================
describe('24. Expanded 24-Server Cluster & Verified-Working Active Failover (v1.7.0)', () => {
  it('ships 24 curated OpenAI-compatible servers & pre-loads all 3 zero-key servers out of the box', async () => {
    assert.ok(FREE_PROVIDER_PRESETS.length >= 24, `Expected >=24 presets, got ${FREE_PROVIDER_PRESETS.length}`);
    const ids = new Set(FREE_PROVIDER_PRESETS.map((p) => p.id));
    for (const reqId of [
      'groq', 'gemini', 'nvidia_nim', 'openrouter', 'zai_glm', 'cohere', 'cloudflare',
      'ollama_cloud', 'anyapi', 'meganova', 'fireworks', 'alibaba_qwen', 'pollinations_key',
      'ovhcloud_free', 'pollinations_free', 'aihorde_free',
      'cerebras', 'sambanova', 'siliconflow', 'huggingface', 'mistral', 'deepseek', 'together', 'custom_openai',
    ]) {
      assert.ok(ids.has(reqId), `Missing expected server preset: ${reqId}`);
    }
    const tmp = await makeTempDir();
    try {
      const mesh = new CloudMeshManager({ configPath: path.join(tmp, 'fresh.json') });
      const defaultPresetIds = mesh.config.nodes.map((n) => n.presetId);
      assert.ok(defaultPresetIds.includes('ovhcloud_free'), 'OVHcloud EU keyless should be pre-loaded');
      assert.ok(defaultPresetIds.includes('pollinations_free'), 'Pollinations keyless should be pre-loaded');
      assert.ok(defaultPresetIds.includes('aihorde_free'), 'AI Horde keyless should be pre-loaded');
      const ovhNode = mesh.config.nodes.find((n) => n.presetId === 'ovhcloud_free');
      assert.ok(ovhNode.fallbackModels.length >= 2, 'OVHcloud keyless should include fallbackModels for quota multiplication');
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('on failure runs parallel rescue probe, skips dead standbys & switches straight to a verified known-working server', async () => {
    const tmp = await makeTempDir();
    const chatHits = [];
    const modelHits = [];

    const mockCluster = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        if (req.url.endsWith('/models')) {
          modelHits.push(req.url);
          if (req.url === '/dead-502/models') {
            res.writeHead(502, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: { message: 'Bad Gateway' } }));
            return;
          }
          if (req.url === '/dead-401/models') {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: { message: 'Invalid API key' } }));
            return;
          }
          if (req.url === '/alive-verified/models') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ data: [{ id: 'verified-fast-model' }] }));
            return;
          }
          res.writeHead(503);
          res.end('down');
          return;
        }

        const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
        chatHits.push({ url: req.url, model: body.model });

        if (req.url === '/primary-down/chat/completions') {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'Service Unavailable' } }));
          return;
        }
        if (req.url === '/dead-502/chat/completions' || req.url === '/dead-401/chat/completions') {
          res.writeHead(502);
          res.end('should have been skipped by rescue probe!');
          return;
        }
        if (req.url === '/alive-verified/chat/completions') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Ответ с заведомо рабочего сервера!' } }] })}\n\n`);
          res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], usage: { completion_tokens: 14 } })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }
        res.writeHead(404);
        res.end();
      });
    });

    await new Promise((r) => mockCluster.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${mockCluster.address().port}`;

    try {
      const mesh = new CloudMeshManager({ configPath: path.join(tmp, 'rescue.json') });
      mesh.updateConfig({
        mode: CLOUD_MODES.CLOUD_ONLY,
        strategy: CLOUD_STRATEGIES.PRIORITY,
        preferVerifiedWorking: true,
        rescueProbeOnFailure: true,
        rescueProbeTimeoutMs: 2000,
        nodes: [
          { id: 'n_primary', presetId: 'custom_openai', name: 'Primary-503', baseUrl: `${base}/primary-down`, model: 'm0', enabled: true, priority: 10 },
          { id: 'n_dead502', presetId: 'custom_openai', name: 'Dead-502', baseUrl: `${base}/dead-502`, model: 'm1', enabled: true, priority: 20 },
          { id: 'n_dead401', presetId: 'custom_openai', name: 'Dead-401', baseUrl: `${base}/dead-401`, model: 'm2', enabled: true, priority: 30 },
          { id: 'n_alive', presetId: 'custom_openai', name: 'Alive-Verified', baseUrl: `${base}/alive-verified`, model: 'verified-fast-model', enabled: true, priority: 40 },
        ],
      });

      const failoverEvents = [];
      const r1 = await mesh.chatStream({
        model: 'm0',
        messages: [{ role: 'user', content: 'Проверь автопереключение' }],
        onFailover: (ev) => failoverEvents.push(ev),
      });

      assert.equal(r1.content, 'Ответ с заведомо рабочего сервера!');
      assert.equal(r1.metrics.nodeId, 'n_alive');
      assert.equal(r1.metrics.verified, true);
      assert.equal(r1.metrics.failoverCount, 1, 'Must jump straight to alive server in 1 hop after parallel rescue probe');
      assert.equal(failoverEvents.length, 1);
      assert.equal(failoverEvents[0].verified, true);
      assert.equal(failoverEvents[0].skippedDead.length, 2, 'Both dead standby servers must be skipped before chat');
      // Crucially: dead standby nodes must NEVER have been hit on /chat/completions!
      assert.equal(chatHits.some((h) => h.url.includes('/dead-')), false, 'Dead standbys must not receive chat requests');
      assert.ok(modelHits.includes('/alive-verified/models'));

      // Sticky known-working node promotion: even if primary cooldown is reset, verified n_alive stays #1!
      mesh.resetHealth('n_primary');
      assert.equal(mesh.activeWorkingNodeId, 'n_alive');
      assert.equal(mesh.isNodeVerified('n_alive'), true);
      assert.equal(mesh.isNodeVerified('n_primary'), false);

      const r2 = await mesh.chatStream({
        model: 'm0',
        messages: [{ role: 'user', content: 'Следующий вопрос сразу на проверенный' }],
      });
      assert.equal(r2.metrics.nodeId, 'n_alive', 'Verified known-working server must stay preferred ahead of unverified primary');
      assert.equal(r2.metrics.failoverCount, 0);
    } finally {
      if (typeof mockCluster.closeAllConnections === 'function') mockCluster.closeAllConnections();
      await new Promise((r) => mockCluster.close(r));
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('handles multi-model 429 fallback, /api/cloud/find-working & verified-first Cloudflare FLUX cloud_auto image failover', async () => {
    const tmp = await makeTempDir();
    const fakePng = Buffer.concat([
      Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de', 'hex'),
      Buffer.alloc(320, 0x77),
    ]);
    const imgHits = [];

    const mockSrv = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        if (req.url === '/dead/models') {
          res.writeHead(503);
          res.end('down');
          return;
        }
        if (req.url === '/mm/models') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ data: [{ id: 'model-primary' }, { id: 'model-backup' }] }));
          return;
        }
        if (req.url === '/mm/chat/completions') {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (body.model === 'model-primary') {
            res.writeHead(429, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: { message: 'Model quota reached' } }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Успех на запасной модели!' } }] })}\n\n`);
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        }
        // Image endpoints: Pollinations fails with 429, Cloudflare Workers AI succeeds!
        if (req.url.startsWith('/pol/')) {
          imgHits.push('pollinations');
          res.writeHead(429);
          res.end('429');
          return;
        }
        if (req.url.startsWith('/cf/acc123/ai/run/')) {
          imgHits.push('cloudflare');
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, result: { image: fakePng.toString('base64') } }));
          return;
        }
        res.writeHead(404);
        res.end();
      });
    });

    await new Promise((r) => mockSrv.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${mockSrv.address().port}`;

    const web = await startWebServer({
      workspaceDir: tmp,
      explicitHost: 'http://127.0.0.1:1',
      port: 0,
      permMode: PERMISSION_MODES.FULL_COMPUTER,
      storageDir: path.join(tmp, 'ws'),
    });

    try {
      // 1. Multi-model fallback within same provider on HTTP 429
      const mmMesh = new CloudMeshManager({ configPath: path.join(tmp, 'mm.json') });
      mmMesh.updateConfig({
        mode: CLOUD_MODES.CLOUD_ONLY,
        nodes: [
          {
            id: 'n_mm',
            presetId: 'custom_openai',
            name: 'MultiModel-Node',
            baseUrl: `${base}/mm`,
            model: 'model-primary',
            fallbackModels: ['model-backup'],
            enabled: true,
            priority: 10,
          },
        ],
      });
      const rMm = await mmMesh.chatStream({
        model: 'model-primary',
        messages: [{ role: 'user', content: 'Тест запасной модели' }],
      });
      assert.equal(rMm.content, 'Успех на запасной модели!');
      assert.equal(rMm.metrics.nodeModel, 'model-backup');
      assert.equal(rMm.metrics.failoverCount, 1);

      // 2. /api/cloud/find-working finds and pins the live verified server across dead nodes
      const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };
      await fetch(`${web.url}/api/cloud/config`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode: 'cloud_only',
          nodes: [
            { id: 'd1', presetId: 'custom_openai', name: 'Dead-One', baseUrl: `${base}/dead`, model: 'x', enabled: true, priority: 10 },
            { id: 'w1', presetId: 'custom_openai', name: 'Live-Verified', baseUrl: `${base}/mm`, model: 'model-backup', enabled: true, priority: 20 },
          ],
        }),
      });
      const fw = await (await fetch(`${web.url}/api/cloud/find-working`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ timeoutMs: 2500 }),
      })).json();
      assert.equal(fw.ok, true);
      assert.equal(fw.best.id, 'w1');
      assert.equal(fw.verifiedCount, 1);
      assert.equal(fw.cloud.activeWorkingNodeId, 'w1');
      assert.equal(fw.cloud.nodes.find((n) => n.id === 'w1').isActiveWorking, true);

      // 3. Cloudflare FLUX image generation + verified-first cloud_auto health memory
      const imgMgr = new ImageGenManager({
        baseDir: path.join(tmp, 'img2'),
        cloudImageEndpoints: {
          pollinationsKeylessBase: `${base}/pol`,
          pollinationsUnifiedBase: `${base}/pol`,
          cloudflareBase: `${base}/cf`,
          aihordeBase: `${base}/horde`,
        },
      });
      // First generation with Pollinations failing and Cloudflare succeeding
      imgMgr._markCloudImgFailure('pollinations', new Error('429'), 60000);
      const out1 = await imgMgr.generateImage({
        prompt: 'sunset mountains minimal art',
        width: 512,
        height: 512,
        steps: 12,
        settingsOverride: {
          backend: 'cloud_auto',
          cloudflareAccountId: 'acc123',
          cloudflareApiToken: 'cf_tok_test',
        },
      });
      assert.equal(out1.backendUsed, 'cloud:cloudflare');
      assert.equal(imgHits.includes('pollinations'), false, 'Cooling Pollinations must be skipped in favor of working Cloudflare');
      assert.equal(imgMgr.getCloudImageHealthSummary().cloudflare_img.verified, true);

      // 4. Verify Desktop Web UI & Android APK HTML both include new v1.7.0 controls & compile cleanly
      const webHtml = buildWebUiHtml({ sessionToken: 't', version: '1.7.0' });
      assert.ok(webHtml.includes('id="btnCloudFindWorking"'));
      assert.ok(webHtml.includes('id="cloudPresetSearch"'));
      assert.ok(webHtml.includes('value="cloudflare_img"'));
      const andHtml = fs.readFileSync(path.join(process.cwd(), 'android', 'assets', 'index.html'), 'utf8');
      assert.ok(andHtml.includes('id="btnMobProbeCloud"'));
      assert.ok(andHtml.includes('ovhcloud_free'));
      assert.ok(andHtml.includes('zai_glm'));
      const am = andHtml.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(am);
      assert.doesNotThrow(() => new Function(am[1]));
    } finally {
      await web.close();
      if (typeof mockSrv.closeAllConnections === 'function') mockSrv.closeAllConnections();
      await new Promise((r) => mockSrv.close(r));
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// =====================================================================
// SUITE 25: v1.8.0 Local AI Turbo Accelerator (8GB RAM / 10B Booster) & 30-Server Catalog
// =====================================================================
describe('25. Local AI Turbo Accelerator (R5 7430U / 8GB / 10B) & 30-Server Pool', () => {
  it('ships 30 curated providers including BlockRun/Kilo keyless + OpenTyphoon/DreamPrompting/Vaaya/Requesty', async () => {
    const {
      FREE_PROVIDER_PRESETS,
      CloudMeshManager,
      resolveOpenAiEndpoint,
    } = await import('../src/cloud-mesh.js');
    assert.ok(FREE_PROVIDER_PRESETS.length >= 30, `Expected >=30 presets, got ${FREE_PROVIDER_PRESETS.length}`);
    const ids = new Set(FREE_PROVIDER_PRESETS.map((p) => p.id));
    for (const id of ['blockrun_free', 'kilo_gateway', 'opentyphoon', 'dreamprompting', 'vaaya', 'requesty', 'groq', 'gemini', 'nvidia_nim']) {
      assert.ok(ids.has(id), `Missing preset: ${id}`);
    }
    assert.equal(
      resolveOpenAiEndpoint('https://api.kilo.ai/api/gateway', '/chat/completions'),
      'https://api.kilo.ai/api/gateway/chat/completions'
    );
    assert.equal(
      resolveOpenAiEndpoint('https://blockrun.ai/api/v1', '/chat/completions'),
      'https://blockrun.ai/api/v1/chat/completions'
    );
    const gemini = FREE_PROVIDER_PRESETS.find((p) => p.id === 'gemini');
    assert.equal(gemini.defaultModel, 'gemini-3.6-flash');

    const tmp = await makeTempDir('oc-v180-mesh-');
    try {
      const mesh = new CloudMeshManager({ configPath: path.join(tmp, 'mesh.json') });
      const st = mesh.getStatus();
      assert.equal(st.nodes.length, 5);
      assert.equal(st.nodes[0].presetId, 'blockrun_free');
      assert.equal(st.nodes[1].presetId, 'kilo_gateway');
      assert.equal(st.readyCount, 5);
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('profiles Ryzen 5 7430U + 8GB RAM accurately, computes Anti-SWAP RAM fit, redacts secrets, and creates launcher scripts', async () => {
    const {
      detectHardwareProfile,
      estimateRamFit,
      maskSensitiveText,
      LocalTurboEngine,
    } = await import('../src/local-turbo.js');

    const r5Host = {
      platform: 'win32',
      arch: 'x64',
      cpuModel: 'AMD Ryzen 5 7430U with Radeon Graphics',
      logicalCores: 12,
      totalRamBytes: 8 * (1024 ** 3),
      freeRamBytes: 4.9 * (1024 ** 3),
    };
    const hw = detectHardwareProfile(r5Host);
    assert.equal(hw.physicalCores, 6);
    assert.equal(hw.recommendedThreads, 6);
    assert.equal(hw.isAmdApu, true);
    assert.equal(hw.supportsVulkanIgupHint, true);
    assert.equal(hw.ramTier, 'ultra_low_ram');
    assert.equal(hw.recommendedKvCache, 'q4_0');
    assert.equal(hw.recommendedNumCtx, 2048);
    assert.equal(hw.recommendedNumBatch, 256);

    // Heavy 6.6 GB Q4 12B model MUST trigger swap_risk on 8 GB Windows
    const heavyFit = estimateRamFit({
      hw,
      modelName: 'mistral-nemo:12b-q4_K_M',
      modelSizeBytes: Math.round(6.6 * (1024 ** 3)),
      numCtx: 4096,
      kvCacheType: 'f16',
      numParallel: 4,
    });
    assert.equal(heavyFit.status, 'swap_risk');

    // Optimized 4.3 GB IQ3_XXS/Q2_K 12B model with q4_0 KV + num_parallel=1 + ctx=2048 fits without swap!
    const fastFit = estimateRamFit({
      hw,
      modelName: 'mistral-nemo:12b-instruct-2407-q2_K',
      modelSizeBytes: Math.round(4.3 * (1024 ** 3)),
      numCtx: 2048,
      kvCacheType: 'q4_0',
      numParallel: 1,
      numBatch: 256,
    });
    assert.notEqual(fastFit.status, 'swap_risk');
    assert.ok(fastFit.savedRamGb >= 1.5, `Expected >=1.5 GB KV savings, got ${fastFit.savedRamGb}`);

    // Privacy secret masking before cloud offload
    const masked = maskSensitiveText('Key sk-secret1234567890abcdef and ghp_AbCdEfGhIjKlMnOpQrStUvWxYz and password=MySecretPass99');
    assert.equal(masked.includes('sk-secret1234567890abcdef'), false);
    assert.equal(masked.includes('ghp_AbCdEfGhIjKlMnOpQrStUvWxYz'), false);
    assert.equal(masked.includes('MySecretPass99'), false);
    assert.ok(masked.includes('[REDACTED_KEY]'));

    const tmp = await makeTempDir('oc-v180-turbo-');
    try {
      const turbo = new LocalTurboEngine({ configPath: path.join(tmp, 'turbo.json'), hwOverride: r5Host });
      assert.equal(turbo.isEnabled(), true, 'Auto-enables on <=8GB RAM hosts');
      turbo.applyPreset('8gb_10b_extreme');
      turbo.updateConfig({ enableVulkan: true });

      const opts = turbo.getOptimalOllamaOptions({ num_ctx: 8192 }, { modelName: 'mistral-nemo:12b-q2_K' });
      assert.equal(opts.num_thread, 6);
      assert.equal(opts.num_ctx, 2048);
      assert.equal(opts.num_batch, 256);
      assert.equal(opts.use_mmap, true);
      assert.equal(opts.use_mlock, false);
      assert.equal(opts.low_vram, true);

      const envRes = turbo.applyOllamaEnvVars({ persistToOs: false, scriptDir: tmp });
      assert.equal(envRes.ok, true);
      assert.equal(envRes.env.OLLAMA_FLASH_ATTENTION, '1');
      assert.equal(envRes.env.OLLAMA_KV_CACHE_TYPE, 'q4_0');
      assert.equal(envRes.env.OLLAMA_NUM_PARALLEL, '1');
      assert.equal(envRes.env.OLLAMA_VULKAN, '1');
      const batText = await fsp.readFile(envRes.batPath, 'utf8');
      assert.ok(batText.includes('set OLLAMA_KV_CACHE_TYPE=q4_0'));
      assert.ok(batText.includes('set OLLAMA_VULKAN=1'));
      assert.ok(fs.existsSync(envRes.shPath));
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('accelerates local 10B via Cloud Context Compression, Draft-Refine, Auto-Burst, Pre-Unload & REST API', async () => {
    const { CloudMeshManager, CLOUD_MODES, ResilientClientRouter } = await import('../src/cloud-mesh.js');
    const { LocalTurboEngine, TURBO_ACCELERATOR_MODES } = await import('../src/local-turbo.js');

    const tmp = await makeTempDir('oc-v180-e2e-');
    let cloudCalls = 0;
    let lastCloudPrompt = '';

    // Mock ultra-fast cloud server (simulating BlockRun / Kilo / Groq)
    const mockCloud = http.createServer((req, res) => {
      if (req.url.endsWith('/models')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: [{ id: 'fast-cloud' }] }));
        return;
      }
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        cloudCalls++;
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        lastCloudPrompt = JSON.stringify(body.messages || []);
        const isCompress = /компрессор контекста/i.test(lastCloudPrompt);
        const text = isCompress
          ? 'Сводка: проект app.js, рефакторинг завершён, исправлен баг с памятью.'
          : 'Быстрый черновик решения от облачного сервера.';
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
      });
    });
    await new Promise((r) => mockCloud.listen(0, '127.0.0.1', r));
    const cloudBase = `http://127.0.0.1:${mockCloud.address().port}/v1`;

    // Mock local Ollama client recording tuned options, compressed messages & unloads
    const unloadedModels = [];
    const localCalls = [];
    const fakeLocalClient = {
      async listRunningModels() {
        return [{ name: 'old-heavy-model:8b' }];
      },
      async unloadModel(name) {
        unloadedModels.push(name);
        return { ok: true };
      },
      async chatStream(p) {
        localCalls.push(p);
        if (p.onToken) p.onToken('Финальный ответ локальной 10B модели!');
        return {
          content: 'Финальный ответ локальной 10B модели!',
          thinking: '',
          toolCalls: [],
          metrics: { tokPerSec: 12.5, promptTokPerSec: 48.0, evalCount: 24, ttftMs: 420 },
        };
      },
      destroy() {},
    };

    const r5Host = {
      platform: 'win32',
      arch: 'x64',
      cpuModel: 'AMD Ryzen 5 7430U with Radeon Graphics',
      logicalCores: 12,
      totalRamBytes: 8 * (1024 ** 3),
      freeRamBytes: 4.8 * (1024 ** 3),
    };

    const mesh = new CloudMeshManager({ configPath: path.join(tmp, 'mesh.json') });
    mesh.updateConfig({
      mode: CLOUD_MODES.LOCAL_ONLY, // Local model active, cloud acts as TURBO ACCELERATOR!
      nodes: [
        { id: 'c1', presetId: 'custom_openai', name: 'MockFastCloud', baseUrl: cloudBase, model: 'fast-cloud', enabled: true, priority: 10 },
      ],
    });
    const turbo = new LocalTurboEngine({ configPath: path.join(tmp, 'turbo.json'), hwOverride: r5Host });
    turbo.applyPreset('8gb_10b_extreme');
    turbo.updateConfig({ compressThresholdTokens: 500 });

    const router = new ResilientClientRouter({
      cloudMesh: mesh,
      localTurbo: turbo,
      getLocalClient: () => fakeLocalClient,
      getLocalConnected: () => true,
      getLocalModelName: () => 'mistral-nemo:12b-q2_K',
      getLocalModelSize: () => Math.round(4.5 * (1024 ** 3)),
    });

    const notices = [];
    router.setTurnFailoverHandler((ev) => notices.push(ev));

    // Build a huge 8,000+ char history containing a secret key that must be masked before compression
    const longHistory = [
      { role: 'system', content: 'Ты локальный AI кодер.' },
      { role: 'user', content: 'Вот большой лог проекта app.js с ключом sk-live1234567890abcdef123456: ' + 'строка лога данных '.repeat(220) },
      { role: 'assistant', content: 'Проанализировал файл app.js: ' + 'подробный разбор модуля '.repeat(180) },
      { role: 'user', content: 'Теперь кратко исправь баг.' },
    ];

    try {
      // 1. HYBRID_OFFLOAD -> Cloud compresses long history (<1s), unloads old model, runs tuned local 10B
      const r1 = await router.chatStream({
        model: 'mistral-nemo:12b-q2_K',
        messages: longHistory,
        options: { num_ctx: 8192 },
      });
      assert.equal(r1.content, 'Финальный ответ локальной 10B модели!');
      assert.equal(cloudCalls, 1);
      assert.equal(lastCloudPrompt.includes('sk-live1234567890abcdef123456'), false, 'Secret must be redacted before cloud compression');
      assert.deepEqual(unloadedModels, ['old-heavy-model:8b']);
      assert.equal(localCalls[0].options.num_thread, 6);
      assert.equal(localCalls[0].options.num_ctx, 2048);
      assert.equal(localCalls[0].options.num_batch, 256);
      assert.ok(r1.metrics.localTurbo.compressedTokensSaved > 400);
      assert.ok(notices.some((n) => n.action === 'cloud_compress'));

      // 2. DRAFT_REFINE -> Cloud streams draft, local 10B receives draft and refines
      turbo.updateConfig({ acceleratorMode: TURBO_ACCELERATOR_MODES.DRAFT_REFINE });
      const r2 = await router.chatStream({
        model: 'mistral-nemo:12b-q2_K',
        messages: [{ role: 'user', content: 'Как ускорить цикл в JS?' }],
        options: { num_ctx: 4096 },
      });
      assert.equal(r2.metrics.localTurbo.draftAssisted, true);
      assert.ok(JSON.stringify(localCalls[1].messages).includes('Быстрый черновик решения'));

      // 3. AUTO_BURST -> Monster prompt bursts to cloud directly
      turbo.updateConfig({ acceleratorMode: TURBO_ACCELERATOR_MODES.AUTO_BURST, burstThresholdTokens: 500 });
      const r3 = await router.chatStream({
        model: 'mistral-nemo:12b-q2_K',
        messages: longHistory,
        options: { num_ctx: 4096 },
      });
      assert.equal(r3.metrics.localTurboAction, 'auto_burst');
      assert.equal(turbo.stats.autoBurstsCount, 1);

      // 4. Web Server /api/turbo/* REST endpoints + Web UI / Android HTML verification
      const web = await startWebServer({
        workspaceDir: tmp,
        explicitHost: 'http://127.0.0.1:1',
        permMode: PERMISSION_MODES.FULL_COMPUTER,
        port: 0,
        localTurbo: turbo,
        storageDir: path.join(tmp, 'ws'),
      });
      try {
        const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };
        const stRes = await (await fetch(`${web.url}/api/turbo/status`, { headers })).json();
        assert.equal(stRes.ok, true);
        assert.equal(stRes.turbo.hardware.physicalCores, 6);
        assert.ok(stRes.turbo.recommendedModels.length >= 6);
        assert.ok(stRes.turbo.distributedGuides.length >= 3);

        const preRes = await (await fetch(`${web.url}/api/turbo/apply-preset`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ preset: '8gb_10b_extreme' }),
        })).json();
        assert.equal(preRes.ok, true);
        assert.equal(preRes.turbo.config.kvCacheType, 'q4_0');

        const envApi = await (await fetch(`${web.url}/api/turbo/apply-env`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ persistToOs: false }),
        })).json();
        assert.equal(envApi.ok, true);
        assert.equal(envApi.applied.env.OLLAMA_FLASH_ATTENTION, '1');
      } finally {
        await web.close();
      }

      // 5. Verify Web UI & Android HTML syntax + all new v1.8.0 DOM IDs
      const webHtml = buildWebUiHtml({ sessionToken: 't', version: '1.8.0' });
      for (const id of ['cloudPaneBoost', 'btnTurboPreset8gb', 'btnTurboApplyEnv', 'btnTurboBench', 'btnTurboCreateModelfile', 'turboVulkanChk', 'turboRecModelsList']) {
        assert.ok(webHtml.includes(`id="${id}"`), `Missing Web UI DOM ID: ${id}`);
      }
      const wm = webHtml.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(wm);
      assert.doesNotThrow(() => new Function(wm[1]));

      const andHtml = fs.readFileSync(path.join(process.cwd(), 'android', 'assets', 'index.html'), 'utf8');
      assert.ok(andHtml.includes('blockrun_free'));
      assert.ok(andHtml.includes('kilo_gateway'));
      assert.ok(andHtml.includes('opentyphoon'));
      const am = andHtml.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(am);
      assert.doesNotThrow(() => new Function(am[1]));
    } finally {
      if (typeof mockCloud.closeAllConnections === 'function') mockCloud.closeAllConnections();
      await new Promise((r) => mockCloud.close(r));
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// ============================================================================
// SUITE 26: v1.8.1 Instant First-Token, Dynamic Tool Subset, Zero-Reload & Live Diagnostics
// ============================================================================
describe('v1.8.1 Instant First-Token, Dynamic Tool Subset, Zero-Reload & Live Diagnostics', () => {
  it('detects casual greetings, chooses compact tag protocol on lowRam, skips 1850-tok NATIVE_TOOLS on привет., dynamically subsets heavy tools, compacts low-RAM tool outputs, deduplicates full warmup options & exposes /api/turbo/diagnose + /full-boost', async () => {
    // 1. Casual greeting detector
    assert.equal(isCasualConversationInput('привет.'), true);
    assert.equal(isCasualConversationInput('Привет! Как дела?'), true);
    assert.equal(isCasualConversationInput('hello!'), true);
    assert.equal(isCasualConversationInput('спасибо'), true);
    assert.equal(isCasualConversationInput('создай файл app.js'), false);
    assert.equal(isCasualConversationInput('открой youtube.com'), false);
    assert.equal(isCasualConversationInput('почини баг в src/agent.js'), false);

    // 2. Low-RAM auto protocol chooses compact ~294-token 'tag' instead of ~1850-token 'native'
    const qwen7b = { name: 'huihui_ai/qwen2.5-coder-abliterate:7b', parameterCountB: 7, supportsTools: true, isCloudVirtual: false };
    assert.equal(chooseProtocol({ requested: 'auto', mode: 'agent', model: qwen7b, lowRam: true }), 'tag');
    assert.equal(chooseProtocol({ requested: 'auto', mode: 'agent', model: qwen7b, lowRam: false }), 'native');
    assert.equal(chooseProtocol({ requested: 'native', mode: 'agent', model: qwen7b, lowRam: true }), 'native');

    // 2b. Dynamic intent-based NATIVE_TOOLS subset (zero tools deleted — just trims unused heavy schemas!)
    const fileTools = selectRelevantNativeTools('создай файл app.js');
    assert.equal(fileTools.length, 10, 'File turn should keep 10 core tools and skip 4 unused heavy schemas (~918 tokens saved)');
    const webTools = selectRelevantNativeTools('открой сайт https://example.com и сделай скриншот');
    assert.ok(webTools.some((t) => t.function.name === 'browser'));
    assert.ok(!webTools.some((t) => t.function.name === 'github'));
    const gitTools = selectRelevantNativeTools('покажи git status и сделай коммит в github');
    assert.ok(gitTools.some((t) => t.function.name === 'github'));
    const cloudTools = selectRelevantNativeTools('создай файл app.js', undefined, { isCloudVirtual: true });
    assert.equal(cloudTools.length, 15, 'Cloud models keep all 15 tools (including http_api)');

    // 3. AgentEngine KV-Cache-Aware Casual Fast-Path:
    //    - Fresh "привет." sends ZERO tools + tiny ~30-token system prompt + num_predict=384
    //    - Follow-up coding request restores filtered tools + full agent prompt
    //    - Subsequent casual "спасибо" after tool history PRESERVES cached agent system prompt for 100% KV-cache hit!
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-fastpath-'));
    try {
      const captured = [];
      let callNum = 0;
      const fakeClient = {
        async chatStream(params) {
          callNum++;
          captured.push({
            tools: params.tools,
            sysLen: (params.messages?.[0]?.content || '').length,
            sys: params.messages?.[0]?.content || '',
            numPredict: params.options?.num_predict,
          });
          if (callNum === 2) {
            return {
              content: '',
              thinking: '',
              toolCalls: [{ id: 'tc1', name: 'write_file', args: { path: 'demo.js', content: 'console.log(1);\n' } }],
              metrics: { evalCount: 12, tokPerSec: 12, ttftMs: 120 },
            };
          }
          params.onToken?.('Готово!');
          return {
            content: 'Готово!',
            thinking: '',
            toolCalls: [],
            metrics: { evalCount: 5, tokPerSec: 12, ttftMs: 120 },
          };
        },
      };
      const perms = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.FULL_COMPUTER });
      const tools = new ToolExecutor({ permissions: perms, undo: new UndoManager() });
      const ctx = new ContextManager({ numCtx: 2048 });

      const agent = new AgentEngine({
        client: fakeClient,
        permissions: perms,
        tools,
        context: ctx,
        model: qwen7b,
        mode: 'agent',
        requestedProtocol: 'auto',
        numCtx: 2048,
        lowRam: false,
      });
      assert.equal(agent.activeProtocol, 'native');

      await agent.runTurn('привет.', { onText: () => {} });
      assert.equal(captured[0].tools, undefined, 'Casual greeting must NOT attach 14 NATIVE_TOOLS schemas');
      assert.ok(captured[0].sysLen < 220, `Expected ultra-compact chat prompt (<220 chars), got ${captured[0].sysLen}`);
      assert.equal(captured[0].numPredict, 384);

      // Follow-up real coding request restores core tools & full agent prompt
      await agent.runTurn('создай файл demo.js с console.log(1)', { onText: () => {} });
      assert.ok(Array.isArray(captured[1].tools) && captured[1].tools.length === 10, 'Coding turn gets 10 core tools');
      assert.ok(captured[1].sysLen > 300, 'Action turn must include full agent system prompt');

      // Mid-agent casual "спасибо" keeps cached agent system prompt prefix (100% KV-cache hit!)
      const beforeThx = captured.length;
      await agent.runTurn('спасибо', { onText: () => {} });
      assert.equal(captured[beforeThx].tools, undefined);
      assert.equal(captured[beforeThx].sys, captured[1].sys, 'Mid-agent casual turn must preserve system prompt prefix for KV-cache reuse');

      // 4. OllamaClient.warmupModel accepts full Turbo options object & caches by serialized signature
      const warmupPayloads = [];
      const mockSrv = http.createServer((req, res) => {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          warmupPayloads.push(JSON.parse(body));
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ done: true }));
        });
      });
      await new Promise((r) => mockSrv.listen(0, '127.0.0.1', r));
      const port = mockSrv.address().port;
      try {
        const oc = new OllamaClient(`http://127.0.0.1:${port}`);
        const turboOpts = { num_ctx: 2048, num_thread: 6, num_batch: 256, use_mmap: true, use_mlock: false, low_vram: true };
        const w1 = await oc.warmupModel(qwen7b.name, turboOpts, '3m');
        assert.equal(w1.ok, true);
        assert.equal(w1.cached, false);
        assert.deepEqual(warmupPayloads[0].options, turboOpts);
        assert.equal(warmupPayloads[0].keep_alive, '3m');

        const w2 = await oc.warmupModel(qwen7b.name, { ...turboOpts }, '3m');
        assert.equal(w2.cached, true);
        assert.equal(warmupPayloads.length, 1);

        const w3 = await oc.warmupModel(qwen7b.name, { ...turboOpts, num_ctx: 4096 }, '3m');
        assert.equal(w3.cached, false);
        assert.equal(warmupPayloads.length, 2);
        oc.destroy();
      } finally {
        await new Promise((r) => mockSrv.close(r));
      }

      // 5. LocalTurboEngine: draft skips greetings, offline tool compaction shrinks bloat, live diagnostics catches issues, Windows .bat uses AboveNormal
      const { LocalTurboEngine } = await import('../src/local-turbo.js');
      let cloudCalls = 0;
      const turbo = new LocalTurboEngine({
        configPath: path.join(tmp, 'local-turbo.json'),
        hwOverride: {
          cpuModel: 'AMD Ryzen 5 7430U',
          logicalCores: 12,
          physicalCores: 6,
          totalRamBytes: 8 * 1024 ** 3,
          freeRamBytes: Math.round(0.9 * 1024 ** 3),
          gpuVendor: 'amd_igpu',
        },
      });
      const fakeMesh = {
        config: { mode: 'turbo_failover' },
        getEnabledNodes: () => [{ id: 'n1', enabled: true }],
        async chatStream() {
          cloudCalls++;
          return { content: 'draft' };
        },
      };
      const skipped = await turbo.generateCloudDraft([{ role: 'user', content: 'привет.' }], { cloudMesh: fakeMesh });
      assert.equal(skipped, null);
      assert.equal(cloudCalls, 0);

      // Offline low-RAM tool output compaction
      const bigToolOut = 'A'.repeat(4500);
      const compactRes = turbo.compactMessagesForLowRam(
        [
          { role: 'system', content: 'sys' },
          { role: 'tool', content: bigToolOut },
          { role: 'assistant', content: 'ok' },
          { role: 'user', content: 'next' },
        ],
        1600
      );
      assert.ok(compactRes.savedTokens > 700, `Expected >700 saved tokens, got ${compactRes.savedTokens}`);
      assert.ok(compactRes.messages[1].content.includes('сжато'));

      // Live diagnostics catches multi-model bloat + SSD swap + AMD Vulkan tip + oversized ctx
      const fakeOllama = {
        async listRunningModels() {
          return [
            { name: 'qwen2.5-coder:7b', size: 4.7 * 1024 ** 3, size_vram: 0, context_length: 4096 },
            { name: 'llama3.2:3b', size: 2.0 * 1024 ** 3, size_vram: 0, context_length: 4096 },
          ];
        },
      };
      const diag = await turbo.diagnoseLiveOllama(fakeOllama, { name: 'qwen2.5-coder:7b', size: 4.7 * 1024 ** 3 });
      assert.equal(diag.health, 'critical');
      assert.ok(diag.findings.some((f) => f.code === 'multi_models_loaded'));
      assert.ok(diag.findings.some((f) => f.code === 'active_ssd_swap'));
      assert.ok(diag.findings.some((f) => f.code === 'amd_vulkan_available'));
      assert.ok(diag.findings.some((f) => f.code === 'oversized_ctx'));

      // Windows launcher script uses AboveNormal priority & kills ollama app.exe
      const appliedEnv = turbo.applyOllamaEnvVars({ persistToOs: false, scriptDir: tmp });
      assert.equal(appliedEnv.env.OLLAMA_LOAD_TIMEOUT, '5m');
      assert.equal(appliedEnv.env.OLLAMA_SCHED_SPREAD, '0');
      const batTxt = fs.readFileSync(appliedEnv.batPath, 'utf8');
      assert.ok(batTxt.includes('/ABOVENORMAL'));
      assert.ok(batTxt.includes('ollama app.exe'));

      // 6. Web Server GET /api/turbo/diagnose & POST /api/turbo/full-boost
      const web = await startWebServer({
        workspaceDir: tmp,
        explicitHost: 'http://127.0.0.1:1',
        permMode: PERMISSION_MODES.FULL_COMPUTER,
        port: 0,
        localTurbo: turbo,
        storageDir: path.join(tmp, 'ws'),
      });
      try {
        const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };
        const dRes = await (await fetch(`${web.url}/api/turbo/diagnose`, { headers })).json();
        assert.equal(dRes.ok, true);
        assert.ok(Array.isArray(dRes.diagnosis.findings));

        const fbRes = await (await fetch(`${web.url}/api/turbo/full-boost`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ persistToOs: false, restartOllama: false }),
        })).json();
        assert.equal(fbRes.ok, true);
        assert.equal(fbRes.applied.env.OLLAMA_FLASH_ATTENTION, '1');
        assert.equal(fbRes.turbo.config.enableVulkan, true, 'full-boost auto-enables Vulkan on AMD iGPU');
      } finally {
        await web.close();
      }

      // 7. Web UI JS compiles cleanly with live prepTimer, 1-click Full Boost & Diagnose buttons
      const html = buildWebUiHtml({ sessionToken: 't', version: '1.8.1' });
      for (const id of ['btnTurboFullBoost', 'btnTurboDiagnose', 'turboDiagBox', 'btnTurboApplyEnv']) {
        assert.ok(html.includes(`id="${id}"`), `Missing v1.8.1 DOM ID: ${id}`);
      }
      assert.ok(html.includes('Оптимизировать и перезапустить Ollama'));
      assert.ok(html.includes('restartOllama: true'));
      const m = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(m);
      assert.doesNotThrow(() => new Function(m[1]));
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// =========================================================================
// 27. v1.9.0 Universal Third-Party API Hub (5 AI Protocols + External REST)
// =========================================================================
describe('27. v1.9.0 Universal Third-Party API Hub (AI Protocols, Custom Auth, cURL & External REST)', () => {
  it('ships 45 AI presets across 5 protocols, detects API keys/cURL/URLs & supports JSON export/import', async () => {
    const cm = await import('../src/cloud-mesh.js');
    assert.ok(cm.FREE_PROVIDER_PRESETS.length >= 45, `Expected >=45 presets, got ${cm.FREE_PROVIDER_PRESETS.length}`);
    for (const id of [
      'openai_official', 'anthropic_claude', 'deepseek_official', 'xai_grok',
      'mistral_official', 'perplexity_api', 'gemini_native_api', 'azure_openai',
      'proxyapi_ru', 'vsegpt_ru', 'bothub_ru', 'aitunnel_ru',
      'remote_ollama', 'lm_studio', 'vllm_llamacpp',
    ]) {
      assert.ok(cm.FREE_PROVIDER_PRESETS.some((p) => p.id === id), `Missing third-party preset: ${id}`);
    }

    // Smart API key auto-detection
    const ant = cm.parseAiApiSnippet('sk-ant-api03-secret-test-key-1234567890');
    assert.equal(ant.apiProtocol, 'anthropic');
    assert.equal(ant.authType, 'x-api-key');
    assert.ok(ant.baseUrl.includes('api.anthropic.com'));

    const gem = cm.parseAiApiSnippet('AIzaSyD-TestGeminiKey1234567890');
    assert.equal(gem.apiProtocol, 'gemini_native');
    assert.equal(gem.authType, 'custom_header');
    assert.equal(gem.authHeaderName, 'x-goog-api-key');

    const oai = cm.parseAiApiSnippet('sk-proj-TestOpenAIKey1234567890');
    assert.equal(oai.apiProtocol, 'openai');
    assert.ok(oai.baseUrl.includes('api.openai.com'));

    // Smart cURL parsing for Anthropic & OpenAI gateways
    const curlParsed = cm.parseAiApiSnippet(
      `curl https://api.proxyapi.ru/openai/v1/chat/completions -H "Authorization: Bearer sk-px-999" -H "X-Org: team42" -d '{"model":"gpt-4.1-mini","messages":[{"role":"user","content":"hi"}]}'`
    );
    assert.equal(curlParsed.detectedFrom, 'curl');
    assert.equal(curlParsed.apiProtocol, 'openai');
    assert.equal(curlParsed.apiKey, 'sk-px-999');
    assert.equal(curlParsed.model, 'gpt-4.1-mini');
    assert.equal(curlParsed.extraHeaders['X-Org'], 'team42');

    // JSON export (redacted) & import round-trip
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-api-export-'));
    try {
      const mgr = new cm.CloudMeshManager({ storageDir: tmp });
      mgr.saveNode({
        name: 'My Claude API',
        presetId: 'anthropic_claude',
        apiProtocol: 'anthropic',
        authType: 'x-api-key',
        baseUrl: 'https://api.anthropic.com/v1',
        apiKey: 'sk-ant-super-secret-value',
        model: 'claude-sonnet-4-5',
        extraHeaders: { 'X-Team': 'alpha' },
        extraBody: { top_k: 40 },
      });
      const exported = mgr.exportNodesJson({ includeKeys: false });
      const claudeEntry = exported.nodes.find((n) => n.name === 'My Claude API');
      assert.ok(claudeEntry);
      assert.equal(claudeEntry.apiProtocol, 'anthropic');
      assert.ok(!claudeEntry.apiKey, 'includeKeys=false must omit/redact API keys');
      assert.equal(claudeEntry.extraHeaders['X-Team'], 'alpha');
      assert.equal(claudeEntry.extraBody.top_k, 40);

      const mgr2 = new cm.CloudMeshManager({ storageDir: path.join(tmp, 'imp') });
      const imp = mgr2.importNodesJson(JSON.stringify(exported));
      assert.ok(imp.imported >= 1);
      const importedClaude = mgr2.config.nodes.find((n) => n.name === 'My Claude API');
      assert.ok(importedClaude);
      assert.equal(importedClaude.apiProtocol, 'anthropic');
      assert.equal(importedClaude.extraBody.top_k, 40);
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('streams chat & lists models across all 5 AI protocols (OpenAI+custom auth/headers/body, Anthropic, Gemini Native, Remote Ollama, Azure)', async () => {
    const cm = await import('../src/cloud-mesh.js');
    const seen = [];

    const mockServer = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const parsed = body ? JSON.parse(body) : null;
        seen.push({ method: req.method, url: req.url, headers: req.headers, body: parsed });

        // 1. Custom OpenAI endpoint with custom header + extraBody
        if (req.url === '/oai/v1/models') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ data: [{ id: 'custom-gpt-5' }] }));
        }
        if (req.url === '/oai/v1/chat/completions') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'OAI-OK' } }] })}\n\n`);
          res.write('data: [DONE]\n\n');
          return res.end();
        }

        // 2. Anthropic Native /v1/messages + /v1/models
        if (req.url === '/ant/v1/models') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ data: [{ id: 'claude-sonnet-4-5' }] }));
        }
        if (req.url === '/ant/v1/messages') {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'CLAUDE-OK' } })}\n\n`);
          res.write(`event: content_block_start\ndata: ${JSON.stringify({ type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'tu_1', name: 'read_file' } })}\n\n`);
          res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"path":"a.txt"}' } })}\n\n`);
          res.write(`event: message_delta\ndata: ${JSON.stringify({ type: 'message_delta', usage: { output_tokens: 11 } })}\n\n`);
          return res.end();
        }

        // 3. Google Gemini Native
        if (req.url.startsWith('/gem/v1beta/models?')) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ models: [{ name: 'models/gemini-2.5-pro' }] }));
        }
        if (req.url.startsWith('/gem/v1beta/models/gemini-2.5-pro:streamGenerateContent')) {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'GEMINI-OK' }, { functionCall: { name: 'list_dir', args: { path: '.' } } }] } }], usageMetadata: { candidatesTokenCount: 7 } })}\n\n`);
          return res.end();
        }

        // 4. Remote Ollama (/api/tags + /api/chat)
        if (req.url === '/oll/api/tags') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ models: [{ name: 'qwen3-coder:30b' }] }));
        }
        if (req.url === '/oll/api/chat') {
          res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
          res.write(`${JSON.stringify({ message: { role: 'assistant', content: 'OLLAMA-REMOTE-OK' }, done: false })}\n`);
          res.write(`${JSON.stringify({ message: { role: 'assistant', content: '' }, done: true, eval_count: 9 })}\n`);
          return res.end();
        }

        // 5. Azure OpenAI
        if (req.url.startsWith('/az/openai/deployments/gpt41/chat/completions?api-version=2024-10-21')) {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' });
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'AZURE-OK' } }] })}\n\n`);
          res.write('data: [DONE]\n\n');
          return res.end();
        }

        res.writeHead(404);
        res.end('Not found: ' + req.url);
      });
    });

    await new Promise((r) => mockServer.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${mockServer.address().port}`;
    try {
      // 1. OpenAI with custom_header auth + extraHeaders + extraBody
      const oaiModels = await cm.fetchOpenAiModels({
        baseUrl: `${base}/oai/v1`,
        apiKey: 'secret-custom',
        apiProtocol: 'openai',
        authType: 'custom_header',
        authHeaderName: 'X-Custom-Token',
        extraHeaders: { 'X-App': 'OllamaCodeTest' },
      });
      assert.deepEqual(oaiModels.models, ['custom-gpt-5']);
      const oaiRes = await cm.universalAiChatStream({
        apiProtocol: 'openai',
        authType: 'custom_header',
        authHeaderName: 'X-Custom-Token',
        baseUrl: `${base}/oai/v1`,
        apiKey: 'secret-custom',
        model: 'custom-gpt-5',
        extraHeaders: { 'X-App': 'OllamaCodeTest' },
        extraBody: { custom_flag: true },
        messages: [{ role: 'user', content: 'hi' }],
      });
      assert.equal(oaiRes.content, 'OAI-OK');
      const oaiReq = seen.find((s) => s.url === '/oai/v1/chat/completions');
      assert.equal(oaiReq.headers['x-custom-token'], 'secret-custom');
      assert.equal(oaiReq.headers['x-app'], 'OllamaCodeTest');
      assert.equal(oaiReq.body.custom_flag, true);

      // 2. Anthropic Native + tool_use parsing
      const antModels = await cm.fetchOpenAiModels({
        baseUrl: `${base}/ant/v1`,
        apiKey: 'sk-ant-test',
        apiProtocol: 'anthropic',
        authType: 'x-api-key',
      });
      assert.deepEqual(antModels.models, ['claude-sonnet-4-5']);
      const antRes = await cm.universalAiChatStream({
        apiProtocol: 'anthropic',
        authType: 'x-api-key',
        baseUrl: `${base}/ant/v1`,
        apiKey: 'sk-ant-test',
        model: 'claude-sonnet-4-5',
        messages: [{ role: 'system', content: 'Be helpful.' }, { role: 'user', content: 'read a.txt' }],
      });
      assert.equal(antRes.content, 'CLAUDE-OK');
      assert.equal(antRes.toolCalls.length, 1);
      assert.equal(antRes.toolCalls[0].function.name, 'read_file');
      assert.equal(antRes.toolCalls[0].function.arguments.path, 'a.txt');
      const antReq = seen.find((s) => s.url === '/ant/v1/messages');
      assert.equal(antReq.headers['x-api-key'], 'sk-ant-test');
      assert.equal(antReq.headers['anthropic-version'], '2023-06-01');
      assert.equal(antReq.body.system, 'Be helpful.');

      // 3. Gemini Native + query auth + functionCall
      const gemModels = await cm.fetchOpenAiModels({
        baseUrl: `${base}/gem/v1beta`,
        apiKey: 'AIza-test',
        apiProtocol: 'gemini_native',
        authType: 'query',
      });
      assert.deepEqual(gemModels.models, ['gemini-2.5-pro']);
      const gemRes = await cm.universalAiChatStream({
        apiProtocol: 'gemini_native',
        authType: 'query',
        baseUrl: `${base}/gem/v1beta`,
        apiKey: 'AIza-test',
        model: 'gemini-2.5-pro',
        messages: [{ role: 'user', content: 'list' }],
      });
      assert.equal(gemRes.content, 'GEMINI-OK');
      assert.equal(gemRes.toolCalls.length, 1);
      assert.equal(gemRes.toolCalls[0].function.name, 'list_dir');
      assert.ok(seen.some((s) => s.url.includes('key=AIza-test')));

      // 4. Remote Ollama (/api/tags + /api/chat)
      const ollModels = await cm.fetchOpenAiModels({
        baseUrl: `${base}/oll`,
        apiProtocol: 'ollama_remote',
      });
      assert.deepEqual(ollModels.models, ['qwen3-coder:30b']);
      const ollRes = await cm.universalAiChatStream({
        apiProtocol: 'ollama_remote',
        baseUrl: `${base}/oll`,
        model: 'qwen3-coder:30b',
        messages: [{ role: 'user', content: 'hi' }],
      });
      assert.equal(ollRes.content, 'OLLAMA-REMOTE-OK');

      // 5. Azure OpenAI (api-key header + api-version query)
      const azRes = await cm.universalAiChatStream({
        apiProtocol: 'azure_openai',
        authType: 'api-key',
        apiVersion: '2024-10-21',
        baseUrl: `${base}/az/openai/deployments/gpt41`,
        apiKey: 'azure-secret-key',
        model: 'gpt41',
        messages: [{ role: 'user', content: 'hi azure' }],
      });
      assert.equal(azRes.content, 'AZURE-OK');
      const azReq = seen.find((s) => s.url.includes('/az/openai/deployments/gpt41'));
      assert.equal(azReq.headers['api-key'], 'azure-secret-key');
    } finally {
      mockServer.close();
    }
  });

  it('manages external REST APIs, parses cURL, enforces http_api permissions, executes tool & exposes Web Server + UI v1.9.0 routes', async () => {
    const ext = await import('../src/external-apis.js');
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-ext-rest-'));

    // Mock external REST backend
    const restHits = [];
    const restSrv = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        restHits.push({ method: req.method, url: req.url, headers: req.headers, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, method: req.method, url: req.url, echo: body ? JSON.parse(body) : null }));
      });
    });
    await new Promise((r) => restSrv.listen(0, '127.0.0.1', r));
    const restBase = `http://127.0.0.1:${restSrv.address().port}`;

    try {
      // 1. cURL parser
      const c = ext.parseCurlCommand(
        `curl -X POST "${restBase}/v1/items?tag=new" -H "Authorization: Bearer tok-secret-77" -H "X-Custom: yes" -d '{"title":"hello"}'`
      );
      assert.equal(c.method, 'POST');
      assert.equal(c.authType, 'bearer');
      assert.equal(c.apiKey, 'tok-secret-77');
      assert.equal(c.headers['X-Custom'], 'yes');
      assert.ok(c.path.includes('/v1/items'));

      // 2. ExternalApiManager + prompt block gating
      const mgr = new ext.ExternalApiManager({ storageDir: tmp });
      assert.equal(mgr.buildPromptBlock(), '', 'Zero prompt tokens when no external REST APIs are configured');

      const saved = mgr.saveApi({
        id: 'crm_api',
        name: 'My CRM',
        baseUrl: restBase,
        authType: 'bearer',
        apiKey: 'crm-secret-key-9999',
        description: 'Demo CRM REST API',
        headers: { 'X-Client': 'OllamaCode' },
      });
      assert.equal(saved.hasKey, true);
      assert.ok(saved.apiKeyMasked.includes('••'));
      assert.ok(mgr.buildPromptBlock().includes('crm_api'));

      // 3. ToolExecutor http_api permission levels + live execution
      const perms = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.FULL_COMPUTER });
      const tools = new ToolExecutor({ permissions: perms, undo: new UndoManager(), externalApis: mgr });
      assert.equal(tools.getPermissionAction('http_api', { action: 'list' }), 'browser_read');
      assert.equal(tools.getPermissionAction('http_api', { api_id: 'crm_api', method: 'GET', path: '/users' }), 'browser_read');
      assert.equal(tools.getPermissionAction('http_api', { api_id: 'crm_api', method: 'POST', path: '/users' }), 'browser_act');

      const listOut = await tools.execute('http_api', { action: 'list' });
      assert.ok(listOut.ok && listOut.output.includes('crm_api'));

      const postOut = await tools.execute('http_api', {
        api_id: 'crm_api',
        method: 'POST',
        path: '/orders',
        query: { dry: '1' },
        body: { amount: 42 },
      });
      assert.equal(postOut.ok, true);
      assert.ok(postOut.output.includes('HTTP 200'));
      assert.ok(postOut.output.includes('"amount": 42'));
      assert.equal(restHits[0].headers.authorization, 'Bearer crm-secret-key-9999');
      assert.equal(restHits[0].headers['x-client'], 'OllamaCode');
      assert.ok(restHits[0].url.includes('/orders?dry=1'));

      // Dynamic tool gating includes http_api on API prompts & keeps coding prompts at 10 tools
      const apiTools = selectRelevantNativeTools('отправь POST запрос через http_api в telegram webhook');
      assert.ok(apiTools.some((t) => t.function.name === 'http_api'));

      // 4. Web Server REST routes for third-party AI + external REST APIs
      const web = await startWebServer({
        workspaceDir: tmp,
        explicitHost: 'http://127.0.0.1:1',
        permMode: PERMISSION_MODES.FULL_COMPUTER,
        port: 0,
        storageDir: path.join(tmp, 'ws'),
      });
      try {
        const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };

        const parsedRes = await (await fetch(`${web.url}/api/cloud/parse-snippet`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ input: 'sk-ant-api03-testkey1234567890' }),
        })).json();
        assert.equal(parsedRes.ok, true);
        assert.equal(parsedRes.parsed.apiProtocol, 'anthropic');

        const expRes = await (await fetch(`${web.url}/api/cloud/export`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ includeKeys: false }),
        })).json();
        assert.equal(expRes.ok, true);
        assert.ok(Array.isArray(expRes.exported.nodes));

        const curlRes = await (await fetch(`${web.url}/api/external-apis/parse-curl`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ curl: `curl -X GET "${restBase}/ping" -H "X-API-Key: k123"` }),
        })).json();
        assert.equal(curlRes.ok, true);
        assert.equal(curlRes.parsed.authType, 'header');

        const saveRes = await (await fetch(`${web.url}/api/external-apis/save`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'WebHook Test', baseUrl: restBase, authType: 'none' }),
        })).json();
        assert.equal(saveRes.ok, true);
        assert.equal(saveRes.externalApis.enabledCount, 1);

        const testRes = await (await fetch(`${web.url}/api/external-apis/test`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ id: saveRes.api.id, method: 'GET', path: '/health' }),
        })).json();
        assert.equal(testRes.ok, true);
        assert.equal(testRes.result.statusCode, 200);

        const delRes = await (await fetch(`${web.url}/api/external-apis/delete`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ id: saveRes.api.id }),
        })).json();
        assert.equal(delRes.ok, true);
        assert.equal(delRes.externalApis.enabledCount, 0);
      } finally {
        await web.close();
      }

      // 5. Web UI v1.9.0 DOM + JS compile check
      const html = buildWebUiHtml({ sessionToken: 't', version: '1.9.0' });
      for (const id of [
        'btnDrawerThirdPartyApi', 'cloudPaneApis', 'apiSubPanelAi', 'apiSubPanelRest',
        'extAiProtoSel', 'extAiAuthSel', 'btnExtAiParseSnippet', 'btnExtAiSave',
        'btnExtRestParseCurl', 'btnExtRestSave', 'btnExtRestTest',
      ]) {
        assert.ok(html.includes(`id="${id}"`), `Missing v1.9.0 DOM ID: ${id}`);
      }
      const m = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(m);
      assert.doesNotThrow(() => new Function(m[1]));
    } finally {
      restSrv.close();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});

// =========================================================================
// 28. v1.10.0 3-Tier Resource Allocator (VRAM / RAM / SSD) & Context Expander
// =========================================================================
describe('28. v1.10.0 3-Tier Resource Allocator (VRAM / RAM / SSD) & Context Expander', () => {
  it('computes accurate VRAM/RAM/SSD layer splits, q4_0 context expansion, AMD Vulkan unified guard & manual num_gpu', async () => {
    const ra = await import('../src/resource-allocator.js');
    const { detectHardwareProfile } = await import('../src/local-turbo.js');

    const nvmeDrive = [{ mount: 'C:\\', label: 'Диск C:', kind: 'NVMe SSD', totalGb: 512, freeGb: 180, estReadMbSec: 3400 }];

    // 1. 8 GB NVIDIA RTX + 16 GB RAM + 7B Q4 (~4.2 GB): 100% fits in VRAM!
    const hwGpu = detectHardwareProfile({
      platform: 'win32',
      cpuModel: 'AMD Ryzen 5 5600X',
      logicalCores: 12,
      physicalCores: 6,
      totalRamBytes: 16 * 1024 ** 3,
      freeRamBytes: 11 * 1024 ** 3,
      gpuName: 'NVIDIA GeForce RTX 4060',
      gpuVendor: 'nvidia',
      vramGb: 8,
    });
    const planQ4 = ra.computeAllocationPlan({
      hw: hwGpu,
      gpus: [{ index: 0, name: 'NVIDIA GeForce RTX 4060', vendor: 'nvidia', integrated: false, vramTotalMb: 8192 }],
      drives: nvmeDrive,
      config: { vramBudgetPct: 85, ramBudgetPct: 75, kvCacheType: 'q4_0', numParallel: 1, targetNumCtx: 16384, ssdBudgetGb: 10 },
      modelName: 'qwen2.5-coder:7b',
      modelSizeBytes: Math.round(4.2 * 1024 ** 3),
    });
    assert.equal(planQ4.tiers.vram.layers, 32);
    assert.equal(planQ4.tiers.ssd.layers, 0);
    assert.equal(planQ4.ollamaOptions.num_gpu, 999);
    assert.equal(planQ4.ollamaEnv.OLLAMA_KV_CACHE_TYPE, 'q4_0');
    assert.equal(planQ4.ollamaEnv.OLLAMA_FLASH_ATTENTION, '1');
    assert.ok(planQ4.context.effectiveContextTokens > 100000, 'SSD context tier expands effective context beyond 100K tokens');

    const planF16 = ra.computeAllocationPlan({
      hw: hwGpu,
      gpus: [{ index: 0, name: 'NVIDIA GeForce RTX 4060', vendor: 'nvidia', integrated: false, vramTotalMb: 8192 }],
      drives: nvmeDrive,
      config: { vramBudgetPct: 85, ramBudgetPct: 75, kvCacheType: 'f16', numParallel: 1, targetNumCtx: 16384, ssdBudgetGb: 10 },
      modelName: 'qwen2.5-coder:7b',
      modelSizeBytes: Math.round(4.2 * 1024 ** 3),
    });
    assert.ok(
      planQ4.context.kvCacheGb < planF16.context.kvCacheGb * 0.35,
      `q4_0 KV cache (${planQ4.context.kvCacheGb} GB) must be >3x smaller than f16 (${planF16.context.kvCacheGb} GB)`
    );

    // 2. Hybrid 4 GB VRAM + 16 GB RAM + 12B model (7.2 GB) -> exact partial GPU layer split + RAM!
    const planHybrid = ra.computeAllocationPlan({
      hw: hwGpu,
      gpus: [{ index: 0, name: 'NVIDIA GTX 1650', vendor: 'nvidia', integrated: false, vramTotalMb: 4096 }],
      drives: nvmeDrive,
      config: { vramBudgetPct: 85, ramBudgetPct: 75, kvCacheType: 'q4_0', targetNumCtx: 8192 },
      modelName: 'mistral-nemo:12b',
      modelSizeBytes: Math.round(7.2 * 1024 ** 3),
    });
    assert.ok(planHybrid.tiers.vram.layers > 0 && planHybrid.tiers.vram.layers < 40);
    assert.ok(planHybrid.tiers.ram.layers > 0);
    assert.equal(planHybrid.tiers.ssd.layers, 0);
    assert.equal(planHybrid.ollamaOptions.num_gpu, planHybrid.tiers.vram.layers);

    // 3. Manual GPU layers override
    const planManual = ra.computeAllocationPlan({
      hw: hwGpu,
      gpus: [{ index: 0, name: 'NVIDIA RTX 4060', vendor: 'nvidia', integrated: false, vramTotalMb: 8192 }],
      drives: nvmeDrive,
      config: { vramBudgetPct: 85, gpuLayersMode: 'manual', manualGpuLayers: 18, kvCacheType: 'q4_0', targetNumCtx: 8192 },
      modelName: 'qwen2.5-coder:7b',
      modelSizeBytes: Math.round(4.2 * 1024 ** 3),
    });
    assert.equal(planManual.tiers.vram.layers, 18);
    assert.equal(planManual.ollamaOptions.num_gpu, 18);

    // 4. 8 GB RAM Ryzen 5 7430U + Giant 27B model (14 GB) -> 3-tier overflow to SSD mmap (no mlock freeze!)
    const hw8gb = detectHardwareProfile({
      platform: 'win32',
      cpuModel: 'AMD Ryzen 5 7430U with Radeon Graphics',
      logicalCores: 12,
      physicalCores: 6,
      totalRamBytes: 8 * 1024 ** 3,
      freeRamBytes: 4.5 * 1024 ** 3,
    });
    const planGiant = ra.computeAllocationPlan({
      hw: hw8gb,
      gpus: [],
      drives: nvmeDrive,
      config: { enableVulkan: true, vramBudgetPct: 80, ramBudgetPct: 85, useMmap: true, useMlock: true, kvCacheType: 'q4_0', targetNumCtx: 4096 },
      modelName: 'gemma3:27b-q3_K_M',
      modelSizeBytes: Math.round(14 * 1024 ** 3),
    });
    assert.ok(planGiant.tiers.ssd.layers > 0 && planGiant.tiers.ssd.weightsSpillGb > 5);
    assert.equal(planGiant.ollamaOptions.use_mmap, true);
    assert.equal(planGiant.ollamaOptions.use_mlock, false, 'Must automatically disable mlock when model spills to SSD');
    assert.equal(planGiant.ollamaEnv.OLLAMA_VULKAN, '1');
    assert.ok(planGiant.tiers.vram.isUnified, 'AMD APU Vulkan must track unified memory so VRAM+RAM is not double-counted');
    assert.ok(planGiant.tiers.vram.budgetGb + planGiant.tiers.ram.budgetGb <= hw8gb.totalRamGb);
  });

  it('archives evicted turns to SsdContextTier on compaction & recalls them inside AgentEngine without breaking KV prefix', async () => {
    const { SsdContextTier } = await import('../src/resource-allocator.js');
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-ssd-ctx-'));
    try {
      const ssdTier = new SsdContextTier({ baseDir: path.join(tmp, 'ctx-tier'), maxBudgetGb: 1 });
      const ctx = new ContextManager({ numCtx: 2048, ssdTier, sessionId: 'sess_long' });

      // Populate early turns referencing a specific secret module name, then push newer turns so compaction evicts them
      ctx.appendUser('Проверь файл src/quantum_hyper_router.ts — там порт 9443 и алгоритм HyperWave.');
      ctx.appendAssistant('Я проверил src/quantum_hyper_router.ts: сервер слушает порт 9443 и использует протокол HyperWave v2.');
      for (let i = 0; i < 8; i++) {
        ctx.appendUser(`Обычный промежуточный вопрос номер ${i} про оформление кнопок интерфейса.`);
        ctx.appendAssistant(`Ответ по кнопкам интерфейса номер ${i}: цвета и отступы настроены.`);
      }

      const comp = ctx.compact(4);
      assert.equal(comp.compacted, true);
      assert.ok(comp.ssdArchived >= 2, `Expected evicted turns archived to SSD, got ${comp.ssdArchived}`);

      const stats = ctx.getUsageStats();
      assert.ok(stats.ssdArchivedChunks >= 2);
      assert.ok(stats.ssdArchivedTokens > 20);
      assert.ok(stats.effectiveTokens > stats.estimated);

      // AgentEngine automatically recalls relevant SSD chunk on follow-up question, keeping system prompt static
      const captured = [];
      const fakeClient = {
        async chatStream(params) {
          captured.push(params.messages);
          params.onToken?.('Порт 9443.');
          return { content: 'Порт 9443.', thinking: '', toolCalls: [], metrics: { evalCount: 4, tokPerSec: 20, ttftMs: 50 } };
        },
      };
      const perms = new PermissionManager({ workspaceDir: tmp, mode: PERMISSION_MODES.FULL_COMPUTER });
      const tools = new ToolExecutor({ permissions: perms, undo: new UndoManager() });
      const agent = new AgentEngine({
        client: fakeClient,
        permissions: perms,
        tools,
        context: ctx,
        model: { name: 'qwen2.5-coder:7b', paramsB: 7, supportsTools: true },
        mode: 'agent',
        requestedProtocol: 'tag',
        numCtx: 2048,
      });

      await agent.runTurn('Какой порт был в quantum_hyper_router.ts и что за алгоритм HyperWave?', { onText: () => {} });
      const lastUserMsg = captured[0][captured[0].length - 1];
      assert.ok(lastUserMsg.content.includes('[Из SSD-архива предыдущего контекста'), 'Should inject recalled SSD archive snippet');
      assert.ok(lastUserMsg.content.includes('9443'), 'Recalled SSD snippet must restore evicted port 9443 fact');
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });

  it('integrates with LocalTurboEngine, runs SSD speed benchmark, serves /api/resources/* routes & passes Web UI v1.10.0 audit', async () => {
    const { ResourceAllocator } = await import('../src/resource-allocator.js');
    const { LocalTurboEngine } = await import('../src/local-turbo.js');
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'oc-res-web-'));
    try {
      const alloc = new ResourceAllocator({
        storageDir: tmp,
        hwOverride: {
          platform: 'win32',
          cpuModel: 'AMD Ryzen 5 7430U with Radeon Graphics',
          logicalCores: 12,
          physicalCores: 6,
          totalRamBytes: 16 * 1024 ** 3,
          freeRamBytes: 10 * 1024 ** 3,
          gpuName: 'NVIDIA RTX 4060',
          gpuVendor: 'nvidia',
          vramGb: 8,
        },
        gpusOverride: [{ index: 0, name: 'NVIDIA RTX 4060', vendor: 'nvidia', integrated: false, vramTotalMb: 8192 }],
      });
      const turbo = new LocalTurboEngine({ configPath: path.join(tmp, 'turbo.json'), resourceAllocator: alloc });

      // When enabled, LocalTurboEngine delegates Ollama options & env to ResourceAllocator
      alloc.updateConfig({ enabled: true, targetNumCtx: 16384, kvCacheType: 'q4_0', gpuLayersMode: 'manual', manualGpuLayers: 24 });
      const opts = turbo.getOptimalOllamaOptions({}, { modelName: 'qwen2.5-coder:7b', modelSizeBytes: Math.round(4.2 * 1024 ** 3) });
      assert.equal(opts.num_ctx, 16384);
      assert.equal(opts.num_gpu, 24);
      assert.equal(opts.use_mmap, true);
      assert.equal(turbo.getRecommendedEnv().OLLAMA_KV_CACHE_TYPE, 'q4_0');
      assert.ok(Number(turbo.getRecommendedEnv().OLLAMA_GPU_OVERHEAD) > 0);

      // Web Server /api/resources/* full route verification
      const web = await startWebServer({
        workspaceDir: tmp,
        explicitHost: 'http://127.0.0.1:1',
        permMode: PERMISSION_MODES.FULL_COMPUTER,
        port: 0,
        localTurbo: turbo,
        resourceAllocator: alloc,
        storageDir: path.join(tmp, 'ws'),
      });
      try {
        const headers = { 'X-OllamaCode-Token': web.sessionToken, 'Content-Type': 'application/json' };

        const stRes = await (await fetch(`${web.url}/api/resources/status`, { headers })).json();
        assert.equal(stRes.ok, true);
        assert.equal(stRes.resources.presets.length, 5);
        assert.ok(stRes.resources.plan.tiers.vram.availableGb === 8);

        const planRes = await (await fetch(`${web.url}/api/resources/plan`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ config: { targetNumCtx: 32768, kvCacheType: 'q4_0', vramBudgetPct: 90 } }),
        })).json();
        assert.equal(planRes.ok, true);
        assert.equal(planRes.plan.context.targetNumCtx, 32768);

        const presetRes = await (await fetch(`${web.url}/api/resources/preset`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ presetId: 'max_context' }),
        })).json();
        assert.equal(presetRes.ok, true);
        assert.equal(presetRes.resources.config.presetId, 'max_context');
        assert.ok(presetRes.resources.config.targetNumCtx >= 16384);

        const benchRes = await (await fetch(`${web.url}/api/resources/ssd-benchmark`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ sizeMb: 4 }),
        })).json();
        assert.equal(benchRes.ok, true);
        assert.ok(benchRes.benchmark.readMbSec > 0 && benchRes.benchmark.writeMbSec > 0);

        const applyRes = await (await fetch(`${web.url}/api/resources/apply`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ persistToOs: false, restartOllama: false }),
        })).json();
        assert.equal(applyRes.ok, true);
        assert.equal(applyRes.applied.env.OLLAMA_FLASH_ATTENTION, '1');

        const clearRes = await (await fetch(`${web.url}/api/resources/ssd-clear`, {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        })).json();
        assert.equal(clearRes.ok, true);
      } finally {
        await web.close();
      }

      // Web UI v1.10.0 DOM + JS compile check
      const html = buildWebUiHtml({ sessionToken: 't', version: '1.10.0' });
      for (const id of [
        'btnDrawerResources', 'drawerResources', 'resTierBar', 'resCtxSlider', 'btnResMaxSafeCtx',
        'resVramSlider', 'resRamSlider', 'resSsdSlider', 'resKvSel', 'btnResSsdBench', 'btnResSave', 'btnResApplyRestart',
      ]) {
        assert.ok(html.includes(`id="${id}"`), `Missing v1.10.0 DOM ID: ${id}`);
      }
      const m = html.match(/<script>([\s\S]*?)<\/script>/);
      assert.ok(m);
      assert.doesNotThrow(() => new Function(m[1]));
    } finally {
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});












