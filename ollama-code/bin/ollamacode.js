#!/usr/bin/env node
import readline from 'node:readline';
import { runCli } from '../src/cli.js';

if (process.stdout.isTTY) {
  process.stdout.write('\x1b]0;OllamaCode — локальный AI-кодер\x07');
}

runCli(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code ?? 0;
  })
  .catch(async (err) => {
    console.error(`Критическая ошибка OllamaCode: ${err?.message || err}`);
    if (process.platform === 'win32' && process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      await new Promise((resolve) => rl.question('\nНажмите Enter для выхода...', () => { rl.close(); resolve(); }));
    }
    process.exitCode = 1;
  });
