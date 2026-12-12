#!/usr/bin/env node
/**
 * Multi-platform standalone binary & package builder for OllamaCode.
 * Zero external runtime dependencies — build-time tools (esbuild + postject) are installed
 * into an isolated temp directory and cleaned up automatically.
 *
 * Supported targets (--target <name>, comma-separated or "all"):
 *   - win-x64      Windows 10/11 64-bit (PE32+ AMD64) -> release/ollamacode-win-x64.exe + release/ollamacode.exe
 *   - win-x86      Windows 10 x32 & Windows 11 x32/WOW64 (PE32 i386) -> release/ollamacode-win-x86.exe
 *   - linux-x64    Linux 64-bit x86_64 (ELF64) -> release/ollamacode-linux-x64
 *   - linux-arm64  Linux 64-bit ARM64 / aarch64 (ELF64) -> release/ollamacode-linux-arm64
 *   - linux-deb    Debian / Ubuntu / Mint .deb installer -> release/ollamacode_<ver>_amd64.deb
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
const FUSE_BASE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

const PKG = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, 'package.json'), 'utf8'));
const VERSION = PKG.version || '1.5.0';

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, { stdio: 'inherit', ...opts });
}

function runNpm(args, opts = {}) {
  const isWin = process.platform === 'win32';
  return execFileSync(isWin ? 'npm.cmd' : 'npm', args, {
    stdio: 'inherit',
    shell: isWin,
    ...opts,
  });
}

function runNpmCapture(args, opts = {}) {
  const isWin = process.platform === 'win32';
  return execFileSync(isWin ? 'npm.cmd' : 'npm', args, {
    encoding: 'utf8',
    shell: isWin,
    ...opts,
  });
}

/**
 * Strip existing Windows Authenticode signature from EITHER PE32 (32-bit x86, magic 0x10b)
 * OR PE32+ (64-bit x64, magic 0x20b).
 */
export function stripPeAuthenticode(inputBuf) {
  const buf = Buffer.from(inputBuf);
  assert.equal(buf.subarray(0, 2).toString('ascii'), 'MZ', 'Invalid MZ header');
  const peOff = buf.readUInt32LE(0x3c);
  assert.equal(buf.subarray(peOff, peOff + 4).toString('ascii'), 'PE\0\0', 'Invalid PE header');
  const optOff = peOff + 24;
  const optMagic = buf.readUInt16LE(optOff);
  const isPe32Plus = optMagic === 0x20b;
  const isPe32 = optMagic === 0x10b;
  assert.ok(isPe32Plus || isPe32, `Unexpected PE optional header magic: 0x${optMagic.toString(16)}`);

  // DataDirectory starts at optOff + 112 for PE32+, optOff + 96 for PE32.
  // Security / Certificate Table is DataDirectory[4] (offset +32 from DataDirectory start).
  const dataDirOff = optOff + (isPe32Plus ? 112 : 96);
  const certDirOff = dataDirOff + 4 * 8;
  const secOffset = buf.readUInt32LE(certDirOff);
  const secSize = buf.readUInt32LE(certDirOff + 4);

  // Zero PE Optional Header CheckSum & Certificate Table directory entry
  buf.writeUInt32LE(0, optOff + 64);
  buf.writeUInt32LE(0, certDirOff);
  buf.writeUInt32LE(0, certDirOff + 4);

  if (secOffset > 0 && secOffset + secSize === buf.length) {
    return buf.subarray(0, secOffset);
  }
  return buf;
}

/**
 * Verify a Windows PE32 (ia32 / x86) or PE32+ (x64) binary has valid headers,
 * cleared Authenticode directory, flipped NODE_SEA_FUSE (:1), and exact embedded NODE_SEA_BLOB.
 */
export function verifyWindowsSeaPe(exePath, expectedBlob, expectedArch = 'x64') {
  const exe = fs.readFileSync(exePath);
  assert.equal(exe.subarray(0, 2).toString('ascii'), 'MZ', 'Missing MZ magic');
  const peOff = exe.readUInt32LE(0x3c);
  assert.equal(exe.subarray(peOff, peOff + 4).toString('ascii'), 'PE\0\0', 'Missing PE signature');

  const is32 = expectedArch === 'x86' || expectedArch === 'ia32';
  const expectedMachine = is32 ? 0x014c : 0x8664;
  const expectedMagic = is32 ? 0x010b : 0x020b;
  assert.equal(
    exe.readUInt16LE(peOff + 4),
    expectedMachine,
    `Expected ${is32 ? 'i386 (0x014c)' : 'AMD64 (0x8664)'} machine type`
  );

  const optOff = peOff + 24;
  assert.equal(exe.readUInt16LE(optOff), expectedMagic, `Expected ${is32 ? 'PE32 (0x10b)' : 'PE32+ (0x20b)'} optional header`);

  const dataDirOff = optOff + (is32 ? 96 : 112);
  const certDirOff = dataDirOff + 4 * 8;
  assert.equal(exe.readUInt32LE(certDirOff), 0, 'Old Authenticode security dir must be cleared');
  assert.equal(exe.readUInt32LE(certDirOff + 4), 0, 'Old Authenticode size must be 0');

  assert.equal(exe.indexOf(Buffer.from(`${FUSE_BASE}:0`)), -1, 'Unflipped SEA fuse still present');
  assert.ok(exe.indexOf(Buffer.from(`${FUSE_BASE}:1`)) > 0, 'Flipped SEA fuse (:1) missing');

  const numSections = exe.readUInt16LE(peOff + 6);
  const optSize = exe.readUInt16LE(peOff + 20);
  const rsrcDirRva = exe.readUInt32LE(dataDirOff + 2 * 8);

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

/**
 * Verify a Linux ELF64 (x86_64 or aarch64) SEA binary.
 */
export function verifyLinuxSeaElf(binPath, expectedBlob, expectedArch = 'x64') {
  const buf = fs.readFileSync(binPath);
  assert.equal(buf[0], 0x7f, 'Missing ELF magic byte 0');
  assert.equal(buf.subarray(1, 4).toString('ascii'), 'ELF', 'Missing ELF magic');
  assert.equal(buf[4], 2, 'Expected ELF64 class');
  const eMachine = buf.readUInt16LE(18);
  const wantMachine = expectedArch === 'arm64' ? 0xb7 : 0x3e;
  assert.equal(eMachine, wantMachine, `Expected ELF e_machine 0x${wantMachine.toString(16)}, got 0x${eMachine.toString(16)}`);

  assert.equal(buf.indexOf(Buffer.from(`${FUSE_BASE}:0`)), -1, 'Unflipped SEA fuse still present in ELF');
  assert.ok(buf.indexOf(Buffer.from(`${FUSE_BASE}:1`)) > 0, 'Flipped SEA fuse (:1) missing in ELF');
  assert.ok(buf.indexOf(expectedBlob.subarray(0, Math.min(64, expectedBlob.length))) > 0, 'Embedded SEA blob header missing in ELF');

  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  return { bytes: buf.length, sha256 };
}

/**
 * Convert a 64-bit Node.js SEA blob (sizeof(size_t) == 8) to 32-bit format (sizeof(size_t) == 4)
 * when cross-compiling win-x86 from a 64-bit Linux/macOS host.
 * Format: [magic:u32][flags:u32][execArgvExt:u8][pathLen:size_t][path][codeLen:size_t][code]
 */
export function convertSeaBlob64To32(blob64) {
  assert.ok(blob64.length > 25, 'SEA blob too small');
  const header = blob64.subarray(0, 9); // magic(4) + flags(4) + execArgvExtension(1)
  const pathLen = Number(blob64.readBigUInt64LE(9));
  const pathStart = 17;
  const pathBytes = blob64.subarray(pathStart, pathStart + pathLen);
  const codeLenOff = pathStart + pathLen;
  const codeLen = Number(blob64.readBigUInt64LE(codeLenOff));
  const codeStart = codeLenOff + 8;
  const codeBytes = blob64.subarray(codeStart, codeStart + codeLen);
  const tail = blob64.subarray(codeStart + codeLen);

  const pLen32 = Buffer.alloc(4);
  pLen32.writeUInt32LE(pathLen, 0);
  const cLen32 = Buffer.alloc(4);
  cLen32.writeUInt32LE(codeLen, 0);
  return Buffer.concat([header, pLen32, pathBytes, cLen32, codeBytes, tail]);
}

async function fetchNpmNodeBinary(pkgName, nodeVersion, tmpDir, expectedBinRel) {
  const pkgSpec = `${pkgName}@${nodeVersion}`;
  console.log(`  Загрузка официального Node.js (${pkgSpec})...`);
  const tgzName = runNpmCapture(['pack', pkgSpec, '--silent'], { cwd: tmpDir })
    .trim()
    .split(/\r?\n/)
    .pop()
    .trim();
  const extractDir = path.join(tmpDir, `extract-${pkgName}`);
  await fsp.mkdir(extractDir, { recursive: true });
  run('tar', ['-xzf', path.join(tmpDir, tgzName), '-C', extractDir]);

  const candidates = [
    path.join(extractDir, 'package', 'bin', expectedBinRel),
    path.join(extractDir, 'package', expectedBinRel),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error(`Не найден бинарник ${expectedBinRel} внутри ${pkgSpec}`);
}

async function buildDebPackage(linuxX64BinPath, tmpDir) {
  const debRoot = path.join(tmpDir, 'deb-pkg');
  const binDir = path.join(debRoot, 'usr', 'bin');
  const appDir = path.join(debRoot, 'usr', 'share', 'applications');
  const iconDir = path.join(debRoot, 'usr', 'share', 'icons', 'hicolor', 'scalable', 'apps');
  const debianDir = path.join(debRoot, 'DEBIAN');

  await fsp.mkdir(binDir, { recursive: true });
  await fsp.mkdir(appDir, { recursive: true });
  await fsp.mkdir(iconDir, { recursive: true });
  await fsp.mkdir(debianDir, { recursive: true });

  const targetBin = path.join(binDir, 'ollamacode');
  await fsp.copyFile(linuxX64BinPath, targetBin);
  await fsp.chmod(targetBin, 0o755);

  const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="#161616"/>
  <rect x="8" y="8" width="112" height="112" rx="22" fill="none" stroke="#7aa2f7" stroke-width="4"/>
  <path d="M40 44 L22 64 L40 84 M88 44 L106 64 L88 84 M72 36 L56 92" stroke="#7aa2f7" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>\n`;
  await fsp.writeFile(path.join(iconDir, 'ollamacode.svg'), svgIcon, 'utf8');

  const desktopEntry = `[Desktop Entry]
Type=Application
Name=OllamaCode
Comment=Локальный AI-агент и кодер для Ollama (3B-10B)
Exec=/usr/bin/ollamacode --web
Icon=ollamacode
Terminal=false
Categories=Development;Utility;
StartupNotify=true
`;
  await fsp.writeFile(path.join(appDir, 'ollamacode.desktop'), desktopEntry, 'utf8');

  const sizeKb = Math.ceil(fs.statSync(targetBin).size / 1024);
  const control = `Package: ollamacode
Version: ${VERSION}
Section: devel
Priority: optional
Architecture: amd64
Installed-Size: ${sizeKb}
Maintainer: OllamaCode <noreply@github.com>
Description: Local AI desktop agent & coder for Ollama 3B-10B models
 Self-contained desktop AI assistant with OpenCode-inspired UI,
 local image generation studio, MCP Hub, GitHub & browser control.
`;
  await fsp.writeFile(path.join(debianDir, 'control'), control, 'utf8');

  const outDeb = path.join(OUTPUT_DIR, `ollamacode_${VERSION}_amd64.deb`);
  run('dpkg-deb', ['--root-owner-group', '--build', debRoot, outDeb]);
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(outDeb)).digest('hex');
  return { path: outDeb, bytes: fs.statSync(outDeb).size, sha256 };
}

function parseTargets(argv) {
  let raw = 'win-x64';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--target' && argv[i + 1]) {
      raw = argv[i + 1];
      i++;
    } else if (argv[i].startsWith('--target=')) {
      raw = argv[i].slice('--target='.length);
    }
  }
  if (raw === 'all') {
    return ['win-x64', 'win-x86', 'linux-x64', 'linux-arm64', 'linux-deb'];
  }
  if (raw === 'windows') {
    return ['win-x64', 'win-x86'];
  }
  if (raw === 'linux') {
    return ['linux-x64', 'linux-arm64', 'linux-deb'];
  }
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

async function main() {
  const targets = parseTargets(process.argv.slice(2));
  const validTargets = new Set(['win-x64', 'win-x86', 'linux-x64', 'linux-arm64', 'linux-deb']);
  for (const t of targets) {
    if (!validTargets.has(t)) {
      throw new Error(`Неизвестная цель сборки: ${t}. Доступны: ${[...validTargets].join(', ')}`);
    }
  }

  const nodeVersion = process.versions.node;
  const major = Number(nodeVersion.split('.')[0]);
  if (major < 20) {
    throw new Error(`Требуется Node.js 20+ для сборки SEA (текущая: ${nodeVersion})`);
  }

  const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ollamacode-build-'));
  console.log(`[1/5] Сборка OllamaCode v${VERSION} для целей: ${targets.join(', ')}`);
  console.log(`      Временная директория: ${tmpDir}`);

  let esbuildMod = null;
  try {
    console.log('[2/5] Подготовка esbuild и postject...');
    await fsp.writeFile(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'tmp-builder', private: true }));
    runNpm(['install', '--no-audit', '--no-fund', '--silent', 'esbuild', 'postject'], { cwd: tmpDir });

    esbuildMod = await import(pathToFileURL(path.join(tmpDir, 'node_modules', 'esbuild', 'lib', 'main.js')).href);
    const postjectMod = await import(pathToFileURL(path.join(tmpDir, 'node_modules', 'postject', 'dist', 'api.js')).href);

    const bundlePath = path.join(tmpDir, 'ollamacode.cjs');
    console.log('[3/5] Сборка единого бандла (esbuild)...');
    await esbuildMod.build({
      entryPoints: [ENTRY_FILE],
      bundle: true,
      platform: 'node',
      target: `node${major}`,
      format: 'cjs',
      outfile: bundlePath,
    });
    if (typeof esbuildMod.stop === 'function') await esbuildMod.stop();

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
    console.log(`[4/5] Генерация кроссплатформенного SEA blob (Node.js v${nodeVersion})...`);
    run(process.execPath, ['--experimental-sea-config', seaConfigPath], { cwd: tmpDir });
    const seaBlob = await fsp.readFile(blobPath);

    await fsp.mkdir(OUTPUT_DIR, { recursive: true });
    console.log('[5/5] Сборка и верификация целевых артефактов...');

    const results = [];
    const needLinuxX64 = targets.includes('linux-x64') || targets.includes('linux-deb');

    for (const target of targets) {
      if (target === 'win-x64') {
        const baseBin =
          process.platform === 'win32' && process.arch === 'x64'
            ? process.execPath
            : await fetchNpmNodeBinary('node-win-x64', nodeVersion, tmpDir, 'node.exe');
        const cleaned = stripPeAuthenticode(await fsp.readFile(baseBin));
        const outFile = path.join(OUTPUT_DIR, 'ollamacode-win-x64.exe');
        await fsp.writeFile(outFile, cleaned);
        await postjectMod.inject(outFile, 'NODE_SEA_BLOB', seaBlob, { sentinelFuse: FUSE_BASE, overwrite: true });
        const info = verifyWindowsSeaPe(outFile, seaBlob, 'x64');
        // Keep legacy release/ollamacode.exe in sync for backward compatibility
        const legacyOut = path.join(OUTPUT_DIR, 'ollamacode.exe');
        await fsp.copyFile(outFile, legacyOut);
        results.push({ target, file: outFile, extra: legacyOut, arch: 'Windows 10/11 x64 (PE32+)', ...info });
      }

      if (target === 'win-x86') {
        const baseBin =
          process.platform === 'win32' && process.arch === 'ia32'
            ? process.execPath
            : await fetchNpmNodeBinary('node-win-x86', nodeVersion, tmpDir, 'node.exe');

        // 32-bit Windows Node.js uses 4-byte size_t in SEA blobs!
        // On Windows (x64 WOW64 or ia32), run the 32-bit node.exe itself to generate an exact native 32-bit SEA blob.
        // On 64-bit Linux/macOS cross-builds, convert the 64-bit SEA blob to 32-bit size_t layout.
        let seaBlob32;
        if (process.platform === 'win32') {
          const blob32Path = path.join(tmpDir, 'sea-prep-x86.blob');
          const cfg32Path = path.join(tmpDir, 'sea-config-x86.json');
          await fsp.writeFile(
            cfg32Path,
            JSON.stringify(
              {
                main: bundlePath,
                output: blob32Path,
                disableExperimentalSEAWarning: true,
                useSnapshot: false,
                useCodeCache: false,
              },
              null,
              2
            )
          );
          console.log('  Генерация нативного 32-битного SEA blob через 32-bit node.exe (WOW64)...');
          run(baseBin, ['--experimental-sea-config', cfg32Path], { cwd: tmpDir });
          seaBlob32 = await fsp.readFile(blob32Path);
        } else {
          console.log('  Конвертация SEA blob в 32-битный формат (size_t = 32-bit)...');
          seaBlob32 = convertSeaBlob64To32(seaBlob);
        }

        const cleaned = stripPeAuthenticode(await fsp.readFile(baseBin));
        const outFile = path.join(OUTPUT_DIR, 'ollamacode-win-x86.exe');
        await fsp.writeFile(outFile, cleaned);
        await postjectMod.inject(outFile, 'NODE_SEA_BLOB', seaBlob32, { sentinelFuse: FUSE_BASE, overwrite: true });
        const info = verifyWindowsSeaPe(outFile, seaBlob32, 'x86');
        results.push({ target, file: outFile, arch: 'Windows 10 x32 / Windows 11 x32 WOW64 (PE32 i386)', ...info });
      }

      if (target === 'linux-x64' || (target === 'linux-deb' && !fs.existsSync(path.join(OUTPUT_DIR, 'ollamacode-linux-x64')) && needLinuxX64)) {
        const outFile = path.join(OUTPUT_DIR, 'ollamacode-linux-x64');
        if (!results.some((r) => r.target === 'linux-x64')) {
          const baseBin =
            process.platform === 'linux' && process.arch === 'x64'
              ? process.execPath
              : await fetchNpmNodeBinary('node-linux-x64', nodeVersion, tmpDir, 'node');
          await fsp.copyFile(baseBin, outFile);
          await fsp.chmod(outFile, 0o755);
          await postjectMod.inject(outFile, 'NODE_SEA_BLOB', seaBlob, { sentinelFuse: FUSE_BASE, overwrite: true });
          await fsp.chmod(outFile, 0o755);
          const info = verifyLinuxSeaElf(outFile, seaBlob, 'x64');
          results.push({ target: 'linux-x64', file: outFile, arch: 'Linux x64 (ELF64 x86_64)', ...info });
        }
      }

      if (target === 'linux-arm64') {
        const baseBin =
          process.platform === 'linux' && process.arch === 'arm64'
            ? process.execPath
            : await fetchNpmNodeBinary('node-linux-arm64', nodeVersion, tmpDir, 'node');
        const outFile = path.join(OUTPUT_DIR, 'ollamacode-linux-arm64');
        await fsp.copyFile(baseBin, outFile);
        await fsp.chmod(outFile, 0o755);
        await postjectMod.inject(outFile, 'NODE_SEA_BLOB', seaBlob, { sentinelFuse: FUSE_BASE, overwrite: true });
        await fsp.chmod(outFile, 0o755);
        const info = verifyLinuxSeaElf(outFile, seaBlob, 'arm64');
        results.push({ target, file: outFile, arch: 'Linux ARM64 (ELF64 AArch64)', ...info });
      }

      if (target === 'linux-deb') {
        const linuxBin = path.join(OUTPUT_DIR, 'ollamacode-linux-x64');
        const deb = await buildDebPackage(linuxBin, tmpDir);
        results.push({ target, file: deb.path, arch: 'Debian/Ubuntu amd64 (.deb)', bytes: deb.bytes, sha256: deb.sha256 });
      }
    }

    console.log('\n✓ Сборка успешно завершена:');
    for (const r of results) {
      console.log(`  • [${r.target}] ${path.basename(r.file)} — ${(r.bytes / (1024 * 1024)).toFixed(2)} МБ (${r.arch})`);
      console.log(`    SHA-256: ${r.sha256}`);
    }
  } finally {
    await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirect) {
  main().catch((err) => {
    console.error('✗ Ошибка сборки:', err?.stack || err?.message || err);
    process.exit(1);
  });
}
