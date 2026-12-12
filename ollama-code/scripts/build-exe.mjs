#!/usr/bin/env node
/**
 * Backward-compatible Windows x64 standalone .exe builder wrapper.
 * Delegates to scripts/build-targets.mjs --target win-x64.
 */
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const targetScript = path.join(__dirname, 'build-targets.mjs');
const extraArgs = process.argv.slice(2);
const args = extraArgs.length > 0 ? [targetScript, ...extraArgs] : [targetScript, '--target', 'win-x64'];

execFileSync(process.execPath, args, { stdio: 'inherit' });
