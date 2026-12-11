#!/usr/bin/env node
/**
 * Cross-platform Windows x64 standalone .exe builder for OllamaCode.
 * Uses Node.js Single Executable Application (SEA) + esbuild + postject.
 * Works on Windows (uses local node.exe) and Linux/macOS (fetches matching node-win-x64).
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const ENTRY_FILE = path.join(PROJECT_ROOT, 'bin', 'ollamacode.js');
const OUTPUT_DIR = path.join(PROJECT_ROOT, 'release');
const OUTPUT_EXE = path.join(OUTPUT_DIR, 'ollamacode.exe');
const FUSE_BASE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, {
    stdio: 'inherit',
    ...opts,
  });
}

function runNpm(args, opts = {}) {
  const isWin = process.platform === 'win32';
  return execFileSync(isWin ? 'npm.cmd' : 'npm', args, {
    stdio: 'inherit',
    shell: isWin,
    ...opts,
  });
}

function stripPeAuthenticode(inputBuf) {
  const buf = Buffer.from(inputBuf);
  assert.equal(buf.subarray(0, 2).toString('ascii'), 'MZ', 'Invalid MZ header');
  const peOff = buf.readUInt32LE(0x3c);
  assert.equal(buf.subarray(peOff, peOff + 4).toString('ascii'), 'PE\0\0', 'Invalid PE header');
  const optOff = peOff + 24;
  const optMagic = buf.readUInt16LE(optOff);
  assert.equal(optMagic, 0x20b, 'Expected PE32+ (64-bit x64) binary');

  const secOffset = buf.readUInt32LE(optOff + 144);
  const secSize = buf.readUInt32LE(optOff + 148);

  // Zero PE Optional Header CheckSum & Certificate Table directory entry
  buf.writeUInt32LE(0, optOff + 64);
  buf.writeUInt32LE(0, optOff + 144);
  buf.writeUInt32LE(0, optOff + 148);

  if (secOffset > 0 && secOffset + secSize === buf.length) {
    return buf.subarray(0, secOffset);
  }
  return buf;
}

function verifyWindowsSeaPe(exePath, expectedBlob) {
  const exe = fs.readFileSync(exePath);
  assert.equal(exe.subarray(0, 2).toString('ascii'), 'MZ', 'Missing MZ magic');
  const peOff = exe.readUInt32LE(0x3c);
  assert.equal(exe.subarray(peOff, peOff + 4).toString('ascii'), 'PE\0\0', 'Missing PE signature');
  assert.equal(exe.readUInt16LE(peOff + 4), 0x8664, 'Expected AMD64 machine type');

  const optOff = peOff + 24;
  assert.equal(exe.readUInt16LE(optOff), 0x20b, 'Expected PE32+ optional header');
  assert.equal(exe.readUInt32LE(optOff + 144), 0, 'Old Authenticode security dir must be cleared');
  assert.equal(exe.readUInt32LE(optOff + 148), 0, 'Old Authenticode size must be 0');

  assert.equal(exe.indexOf(Buffer.from(`${FUSE_BASE}:0`)), -1, 'Unflipped SEA fuse still present');
  assert.ok(exe.indexOf(Buffer.from(`${FUSE_BASE}:1`)) > 0, 'Flipped SEA fuse (:1) missing');

  const numSections = exe.readUInt16LE(peOff + 6);
  const optSize = exe.readUInt16LE(peOff + 20);
  const rsrcDirRva = exe.readUInt32LE(optOff + 112 + 2 * 8);

  let rsrcSec = null;
  for (let i = 0; i < numSections; i++) {
    const off = optOff + optSize + i * 40;
    const vSize = exe.readUInt32LE(off + 8);
    const vAddr = exe.readUInt32LE(off + 12);
    const rawSize = exe.readUInt32LE(off + 16);
    const rawPtr = exe.readUInt32LE(off + 20);
    if (rsrcDirRva >= vAddr && rsrcDirRva < vAddr + Math.max(vSize, rawSize)) {
      rsrcSec = { vAddr, rawPtr, rawSize, vSize };
    }
  }
  assert.ok(rsrcSec, 'PE .rsrc section not found');
  const rsrcBase = rsrcSec.rawPtr + (rsrcDirRva - rsrcSec.vAddr);

  const readDir = (offset) => {
    const namedCount = exe.readUInt16LE(offset + 12);
    const idCount = exe.readUInt16LE(offset + 14);
    const entries = [];
    for (let i = 0; i < namedCount + idCount; i++) {
      const eOff = offset + 16 + i * 8;
      const nameOrId = exe.readUInt32LE(eOff);
      const dataOrSub = exe.readUInt32LE(eOff + 4);
      let label = nameOrId;
      if (nameOrId & 0x80000000) {
        const strOff = rsrcBase + (nameOrId & 0x7fffffff);
        const len = exe.readUInt16LE(strOff);
        label = exe.subarray(strOff + 2, strOff + 2 + len * 2).toString('utf16le');
      }
      entries.push({
        label,
        isDir: Boolean(dataOrSub & 0x80000000),
        target: rsrcBase + (dataOrSub & 0x7fffffff),
      });
    }
    return entries;
  };

  const rcdata = readDir(rsrcBase).find((e) => e.label === 10 && e.isDir);
  assert.ok(rcdata, 'RT_RCDATA (10) resource directory missing');
  const seaEntry = readDir(rcdata.target).find((e) => e.label === 'NODE_SEA_BLOB' && e.isDir);
  assert.ok(seaEntry, 'NODE_SEA_BLOB resource missing');
  const leaf = readDir(seaEntry.target)[0];
  assert.ok(leaf && !leaf.isDir, 'NODE_SEA_BLOB data leaf missing');

  const dataRva = exe.readUInt32LE(leaf.target);
  const dataSize = exe.readUInt32LE(leaf.target + 4);
  const dataFileOff = rsrcSec.rawPtr + (dataRva - rsrcSec.vAddr);
  const embedded = exe.subarray(dataFileOff, dataFileOff + dataSize);

  assert.equal(dataSize, expectedBlob.length, 'Embedded SEA blob size mismatch');
  assert.equal(Buffer.compare(embedded, expectedBlob), 0, 'Embedded SEA blob content mismatch');

  const sha256 = crypto.createHash('sha256').update(exe).digest('hex');
  return { bytes: exe.length, sha256 };
}

async function main() {
  const nodeVersion = process.versions.node;
  const major = Number(nodeVersion.split('.')[0]);
  if (major < 20) {
    throw new Error(`Требуется Node.js 20+ для сборки SEA .exe (текущая версия: ${nodeVersion})`);
  }

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ollamacode-build-exe-'));
  console.log(`[1/6] Временная директория сборки: ${tmpDir}`);

  let esbuildMod = null;
  try {
    // Install build-only tools (esbuild + postject) inside tmpDir so repo stays zero-dependency
    console.log('[2/6] Подготовка esbuild и postject...');
    await fsp.writeFile(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'tmp-builder', private: true }));
    runNpm(['install', '--no-audit', '--no-fund', '--silent', 'esbuild', 'postject'], { cwd: tmpDir });

    esbuildMod = await import(pathToFileURL(path.join(tmpDir, 'node_modules', 'esbuild', 'lib', 'main.js')).href);
    const postjectMod = await import(pathToFileURL(path.join(tmpDir, 'node_modules', 'postject', 'dist', 'api.js')).href);

    // Bundle ESM sources into a single CJS file
    const bundlePath = path.join(tmpDir, 'ollamacode.cjs');
    console.log('[3/6] Сборка единого бандла (esbuild)...');
    await esbuildMod.build({
      entryPoints: [ENTRY_FILE],
      bundle: true,
      platform: 'node',
      target: `node${major}`,
      format: 'cjs',
      outfile: bundlePath,
    });
    if (typeof esbuildMod.stop === 'function') {
      await esbuildMod.stop();
    }

    // Generate Node.js Single Executable Application (SEA) preparation blob
    const blobPath = path.join(tmpDir, 'sea-prep.blob');
    const seaConfigPath = path.join(tmpDir, 'sea-config.json');
    await fsp.writeFile(
      seaConfigPath,
      JSON.stringify(
        {
          main: bundlePath,
          output: blobPath,
          disableExperimentalSEAWarning: true,
          useSnapshot: false,
          useCodeCache: false,
        },
        null,
        2
      )
    );
    console.log(`[4/6] Генерация SEA blob (Node.js v${nodeVersion})...`);
    run(process.execPath, ['--experimental-sea-config', seaConfigPath], { cwd: tmpDir });

    // Obtain exact matching Windows x64 node.exe
    let winNodePath;
    if (process.platform === 'win32' && process.arch === 'x64') {
      winNodePath = process.execPath;
      console.log(`[5/6] Используется локальный Windows x64 Node.js: ${winNodePath}`);
    } else {
      console.log(`[5/6] Загрузка официального Windows x64 Node.js v${nodeVersion} (node-win-x64@${nodeVersion})...`);
      const tgzName = execFileSync(
        'npm',
        ['pack', '--silent', `node-win-x64@${nodeVersion}`],
        { cwd: tmpDir, encoding: 'utf8' }
      ).trim().split(/\r?\n/).pop();
      const extractDir = path.join(tmpDir, 'win-node');
      await fsp.mkdir(extractDir, { recursive: true });
      run('tar', ['-xzf', path.join(tmpDir, tgzName), '-C', extractDir]);
      winNodePath = path.join(extractDir, 'package', 'bin', 'node.exe');
    }

    await fsp.mkdir(OUTPUT_DIR, { recursive: true });
    await fsp.rm(OUTPUT_EXE, { force: true });
    const rawWinNode = await fsp.readFile(winNodePath);
    const cleanWinNode = stripPeAuthenticode(rawWinNode);
    await fsp.writeFile(OUTPUT_EXE, cleanWinNode);

    const expectedBlob = await fsp.readFile(blobPath);
    console.log('[6/6] Инъекция NODE_SEA_BLOB в ollamacode.exe (postject)...');
    await postjectMod.inject(OUTPUT_EXE, 'NODE_SEA_BLOB', expectedBlob, {
      sentinelFuse: FUSE_BASE,
      overwrite: true,
    });

    const verified = verifyWindowsSeaPe(OUTPUT_EXE, expectedBlob);
    console.log('');
    console.log(`✓ Готово: ${OUTPUT_EXE}`);
    console.log(`  Архитектура: Windows x64 (PE32+ / Node.js v${nodeVersion} SEA)`);
    console.log(`  Размер:      ${(verified.bytes / (1024 * 1024)).toFixed(2)} МБ (${verified.bytes} байт)`);
    console.log(`  SHA-256:     ${verified.sha256}`);
  } finally {
    if (esbuildMod && typeof esbuildMod.stop === 'function') {
      try { await esbuildMod.stop(); } catch { /* ignore */ }
    }
    try {
      await fsp.rm(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
    } catch {
      // Ignore Windows transient EBUSY on temp dir cleanup
    }
  }
}

main().catch((err) => {
  console.error(`Ошибка сборки .exe: ${err?.stack || err?.message || err}`);
  process.exit(1);
});
