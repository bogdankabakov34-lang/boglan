import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createMockOllamaServer } from './mock-ollama.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, '../bin/ollamacode.js');

describe('E2E spawned CLI interactive flow', () => {
  it('asks permissions immediately, discovers Ollama models, creates/edits/diffs/undoes files, runs /bench and exits cleanly', async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'ollamacode-e2e-'));
    const mock = createMockOllamaServer();
    const baseUrl = await mock.start();

    try {
      const scriptedInput = [
        '1', // Grant permission: [1] Полный доступ к файлам и системе ПК
        '', // Confirm #1 auto-recommended model (qwen2.5-coder:7b)
        'создай папку test-folder',
        'создай файл hello.js',
        'измени hello.js',
        '/diff',
        '/bench',
        '/undo',
        '/status',
        '/exit',
      ].join('\n') + '\n';

      const result = await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [BIN_PATH, '--dir', tmp, '--host', baseUrl], {
          env: { ...process.env, NO_COLOR: '1' },
          stdio: ['pipe', 'pipe', 'pipe'],
        });

        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
        child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
        child.on('error', reject);
        child.on('close', (code) => resolve({ code, stdout, stderr }));

        child.stdin.write(scriptedInput);
        child.stdin.end();
      });

      assert.equal(result.code, 0, `CLI exited with ${result.code}. stderr:\n${result.stderr}\nstdout:\n${result.stdout}`);
      assert.equal(result.stderr.trim(), '');

      // 1. Permission dialog appeared immediately before model list
      const permIdx = result.stdout.indexOf('ЗАПРОС РАЗРЕШЕНИЯ НА ПОДКЛЮЧЕНИЕ К ПК');
      const modelsIdx = result.stdout.indexOf('НАЙДЕНО МОДЕЛЕЙ OLLAMA');
      assert.ok(permIdx !== -1, 'Permission dialog missing');
      assert.ok(modelsIdx !== -1, 'Models auto-discovery panel missing');
      assert.ok(permIdx < modelsIdx, 'Permission dialog must appear before model selection');

      // 2. Auto-discovered 3B-10B coding model selected & warmed
      assert.ok(result.stdout.includes('qwen2.5-coder:7b'));
      assert.ok(result.stdout.includes('Готов к работе: qwen2.5-coder:7b'));

      // 3. Created folder, created and edited hello.js, then /undo reverted edit back to original!
      assert.ok(result.stdout.includes('Папка создана: test-folder'));
      assert.equal(fs.existsSync(path.join(tmp, 'test-folder')), true);
      assert.ok(result.stdout.includes('Файл создан: hello.js'));
      assert.ok(result.stdout.includes('Файл изменён: hello.js'));
      assert.ok(result.stdout.includes('БЕНЧМАРК СКОРОСТИ: КОНСОЛЬ vs OLLAMACODE'));
      assert.ok(result.stdout.includes('Восстановлен файл:'));

      const finalFile = await fsp.readFile(path.join(tmp, 'hello.js'), 'utf8');
      assert.equal(finalFile, 'console.log("Hello");');
    } finally {
      await mock.stop();
      await fsp.rm(tmp, { recursive: true, force: true });
    }
  });
});
