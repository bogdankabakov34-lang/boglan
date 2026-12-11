import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';

export const IMAGE_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp',
]);

export const OLLAMA_NATIVE_IMAGE_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif',
]);

const OFFICE_ZIP_EXTENSIONS = new Set([
  '.docx', '.xlsx', '.pptx', '.odt', '.ods', '.odp', '.epub', '.zip',
]);

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.csv', '.tsv', '.json', '.jsonl', '.xml', '.yaml', '.yml',
  '.toml', '.ini', '.cfg', '.conf', '.env', '.log', '.sql', '.html', '.htm', '.css', '.scss',
  '.less', '.svg', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.vue', '.svelte', '.py',
  '.rb', '.php', '.java', '.kt', '.go', '.rs', '.c', '.h', '.cpp', '.hpp', '.cs', '.swift',
  '.sh', '.bash', '.zsh', '.bat', '.cmd', '.ps1', '.dockerfile', '.gitignore', '.rtf',
]);

const MAX_TEXT_EXTRACT_CHARS = 14000;
const UPLOAD_DIR = path.join(os.tmpdir(), 'ollamacode-uploads');

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  if (bytes < 1024 ** 3) return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
  return `${(bytes / (1024 ** 3)).toFixed(2)} ГБ`;
}

/**
 * Inspect PNG / JPEG / GIF / BMP / WebP dimensions directly from buffer headers (zero deps).
 */
export function getImageDimensions(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A, IHDR width/height at offsets 16 & 20
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf.length >= 24) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), format: 'PNG' };
  }

  // GIF: GIF87a / GIF89a
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf.length >= 10) {
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8), format: 'GIF' };
  }

  // BMP: BM
  if (buf[0] === 0x42 && buf[1] === 0x4d && buf.length >= 26) {
    return { width: Math.abs(buf.readInt32LE(18)), height: Math.abs(buf.readInt32LE(22)), format: 'BMP' };
  }

  // WebP: RIFF....WEBP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP' && buf.length >= 30) {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8X') {
      const w = 1 + buf.readUIntLE(24, 3);
      const h = 1 + buf.readUIntLE(27, 3);
      return { width: w, height: h, format: 'WEBP' };
    }
    if (chunk === 'VP8 ' && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff, format: 'WEBP' };
    }
    if (chunk === 'VP8L' && buf[20] === 0x2f) {
      const bits = buf.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, format: 'WEBP' };
    }
    return { width: 0, height: 0, format: 'WEBP' };
  }

  // JPEG: FF D8
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = buf[offset + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) break;
      const len = buf.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xc3) {
        return {
          height: buf.readUInt16BE(offset + 5),
          width: buf.readUInt16BE(offset + 7),
          format: 'JPEG',
        };
      }
      if (len < 2) break;
      offset += 2 + len;
    }
    return { width: 0, height: 0, format: 'JPEG' };
  }

  return null;
}

/**
 * Identify common binary formats by magic bytes.
 */
export function detectMagicFormat(buf, ext = '') {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return ext ? ext.slice(1).toUpperCase() : 'FILE';
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) return 'PDF';
  if (buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05)) return 'ZIP/Office';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'PNG';
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'JPEG';
  if (buf.toString('ascii', 0, 3) === 'GIF') return 'GIF';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.length >= 12) {
    const sub = buf.toString('ascii', 8, 12);
    if (sub === 'WEBP') return 'WEBP';
    if (sub === 'WAVE') return 'WAV аудио';
    if (sub === 'AVI ') return 'AVI видео';
  }
  if (buf.toString('ascii', 0, 3) === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return 'MP3 аудио';
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') return 'MP4/MOV видео';
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'MKV/WebM видео';
  if (buf.toString('ascii', 0, 15) === 'SQLite format 3') return 'SQLite база данных';
  if (buf.toString('ascii', 0, 4) === 'Rar!') return 'RAR архив';
  if (buf[0] === 0x37 && buf[1] === 0x7a && buf[2] === 0xbc && buf[3] === 0xaf) return '7-Zip архив';
  if (buf[0] === 0x1f && buf[1] === 0x8b) return 'GZIP архив';
  if (buf[0] === 0x4d && buf[1] === 0x5a) return 'Windows EXE/DLL';
  if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) return 'Linux ELF';
  return ext ? ext.slice(1).toUpperCase() : 'Бинарный файл';
}

function isProbablyUtf8Text(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0) return true;
  const sampleLen = Math.min(buf.length, 4096);
  let controlCount = 0;
  for (let i = 0; i < sampleLen; i++) {
    const b = buf[i];
    if (b === 0) return false;
    if (b < 9 || (b > 13 && b < 32)) controlCount++;
  }
  return controlCount / sampleLen < 0.08;
}

/**
 * Pure-Node ZIP Central Directory reader (supports method 0 Stored & method 8 Deflate via node:zlib).
 * Zero external dependencies — works inside single-file Node.js SEA ollamacode.exe!
 */
export function readZipEntries(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 22) return null;

  // Locate End of Central Directory (EOCD) signature 0x06054b50 searching backwards
  const searchStart = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= searchStart; i--) {
    if (buf[i] === 0x50 && buf[i + 1] === 0x4b && buf[i + 2] === 0x05 && buf[i + 3] === 0x06) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return null;

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  if (cdOffset + cdSize > buf.length) return null;

  const entries = [];
  let cursor = cdOffset;
  const maxEntries = Math.min(totalEntries, 500);

  for (let i = 0; i < maxEntries && cursor + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(cursor) !== 0x02014b50) break;
    const method = buf.readUInt16LE(cursor + 10);
    const compSize = buf.readUInt32LE(cursor + 20);
    const uncompSize = buf.readUInt32LE(cursor + 24);
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const localHeaderOffset = buf.readUInt32LE(cursor + 42);
    const name = buf.toString('utf8', cursor + 46, cursor + 46 + nameLen);

    entries.push({
      name,
      method,
      compSize,
      uncompSize,
      localHeaderOffset,
      readData() {
        if (localHeaderOffset + 30 > buf.length) return null;
        if (buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) return null;
        const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
        const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
        const dataEnd = dataStart + compSize;
        if (dataEnd > buf.length) return null;
        const slice = buf.subarray(dataStart, dataEnd);
        if (method === 0) return Buffer.from(slice);
        if (method === 8) {
          try {
            return zlib.inflateRawSync(slice);
          } catch {
            return null;
          }
        }
        return null;
      },
    });

    cursor += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function extractTextFromDocx(entries) {
  const docEntry = entries.find((e) => e.name === 'word/document.xml');
  if (!docEntry) return '';
  const data = docEntry.readData();
  if (!data) return '';
  const xml = data.toString('utf8');
  return decodeXmlEntities(
    xml
      .replace(/<w:tab\b[^>]*\/>/g, '\t')
      .replace(/<w:br\b[^>]*\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<\/w:tr>/g, '\n')
      .replace(/<\/w:tc>/g, '\t')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractTextFromXlsx(entries) {
  // Read shared strings table if present
  const sharedStrings = [];
  const ssEntry = entries.find((e) => e.name === 'xl/sharedStrings.xml');
  if (ssEntry) {
    const ssData = ssEntry.readData();
    if (ssData) {
      const xml = ssData.toString('utf8');
      const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
      let m;
      while ((m = siRe.exec(xml)) !== null) {
        const text = decodeXmlEntities(m[1].replace(/<[^>]+>/g, ''));
        sharedStrings.push(text);
      }
    }
  }

  const sheets = entries
    .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const out = [];
  for (const sheet of sheets.slice(0, 5)) {
    const sData = sheet.readData();
    if (!sData) continue;
    const xml = sData.toString('utf8');
    out.push(`--- Лист: ${path.basename(sheet.name, '.xml')} ---`);
    const rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
    let rm;
    let rowCount = 0;
    while ((rm = rowRe.exec(xml)) !== null && rowCount < 150) {
      const cells = [];
      const cellRe = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
      let cm;
      while ((cm = cellRe.exec(rm[1])) !== null) {
        const attrs = cm[1];
        const body = cm[2];
        const typeMatch = attrs.match(/\bt="([^"]+)"/);
        const cellType = typeMatch ? typeMatch[1] : '';
        const vMatch = body.match(/<v>([\s\S]*?)<\/v>/);
        const isMatch = body.match(/<is>([\s\S]*?)<\/is>/);
        let val = '';
        if (cellType === 's' && vMatch) {
          val = sharedStrings[Number(vMatch[1])] ?? '';
        } else if (cellType === 'inlineStr' && isMatch) {
          val = decodeXmlEntities(isMatch[1].replace(/<[^>]+>/g, ''));
        } else if (vMatch) {
          val = decodeXmlEntities(vMatch[1]);
        }
        cells.push(val.replace(/\s+/g, ' ').trim());
      }
      if (cells.some(Boolean)) {
        out.push(cells.join(' | '));
        rowCount++;
      }
    }
  }
  return out.join('\n').trim();
}

function extractTextFromPptx(entries) {
  const slides = entries
    .filter((e) => /^ppt\/slides\/slide\d+\.xml$/i.test(e.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const out = [];
  for (let i = 0; i < slides.length && i < 40; i++) {
    const data = slides[i].readData();
    if (!data) continue;
    const xml = data.toString('utf8');
    const text = decodeXmlEntities(
      xml
        .replace(/<\/a:p>/g, '\n')
        .replace(/<a:br\b[^>]*\/>/g, '\n')
        .replace(/<[^>]+>/g, '')
    )
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (text) {
      out.push(`--- Слайд ${i + 1} ---\n${text}`);
    }
  }
  return out.join('\n\n').trim();
}

function extractTextFromOdf(entries) {
  const contentEntry = entries.find((e) => e.name === 'content.xml');
  if (!contentEntry) return '';
  const data = contentEntry.readData();
  if (!data) return '';
  return decodeXmlEntities(
    data
      .toString('utf8')
      .replace(/<\/text:p>/g, '\n')
      .replace(/<\/table:table-row>/g, '\n')
      .replace(/<\/table:table-cell>/g, '\t')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractSummaryFromZip(entries) {
  const lines = [`Архив ZIP (${entries.length} файлов/папок):`];
  for (const e of entries.slice(0, 60)) {
    lines.push(`  - ${e.name}${e.name.endsWith('/') ? '' : ` (${formatFileSize(e.uncompSize)})`}`);
  }
  if (entries.length > 60) {
    lines.push(`  ... ещё ${entries.length - 60} элементов`);
  }
  // Preview up to 2 small text files inside the archive
  let previews = 0;
  for (const e of entries) {
    if (previews >= 2) break;
    if (e.name.endsWith('/') || e.uncompSize === 0 || e.uncompSize > 32768) continue;
    const ext = path.extname(e.name).toLowerCase();
    if (!TEXT_EXTENSIONS.has(ext)) continue;
    const data = e.readData();
    if (data && isProbablyUtf8Text(data)) {
      lines.push(`\n--- Содержимое ${e.name} ---\n${data.toString('utf8').slice(0, 2500)}`);
      previews++;
    }
  }
  return lines.join('\n');
}

/**
 * Lightweight zero-dependency PDF text & metadata extractor.
 */
export function extractTextFromPdf(buf) {
  const latin = buf.toString('latin1');
  const pageMatches = latin.match(/\/Type\s*\/Page\b(?!s)/g);
  const pageCount = pageMatches ? pageMatches.length : 0;

  const decodePdfLiteral = (s) =>
    s
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\')
      .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));

  const extractFromContentStream = (streamStr) => {
    const chunks = [];
    // Match (...) Tj and [...] TJ blocks
    const tjRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|\[([\s\S]*?)\]\s*TJ/g;
    let m;
    while ((m = tjRe.exec(streamStr)) !== null) {
      if (m[1] !== undefined) {
        chunks.push(decodePdfLiteral(m[1]));
      } else if (m[2] !== undefined) {
        const inner = [];
        const partRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
        let pm;
        while ((pm = partRe.exec(m[2])) !== null) {
          inner.push(decodePdfLiteral(pm[1]));
        }
        if (inner.length) chunks.push(inner.join(''));
      }
    }
    return chunks.join(' ').replace(/\s+/g, ' ').trim();
  };

  const textParts = [];
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let sm;
  let streamsChecked = 0;

  while ((sm = streamRe.exec(latin)) !== null && streamsChecked < 120) {
    streamsChecked++;
    const rawSlice = Buffer.from(sm[1], 'latin1');
    let decodedStr = null;
    try {
      decodedStr = zlib.inflateSync(rawSlice).toString('latin1');
    } catch {
      try {
        decodedStr = zlib.inflateRawSync(rawSlice).toString('latin1');
      } catch {
        // Uncompressed stream
        if (sm[1].includes('Tj') || sm[1].includes('TJ')) {
          decodedStr = sm[1];
        }
      }
    }
    if (decodedStr && (decodedStr.includes('Tj') || decodedStr.includes('TJ'))) {
      const extracted = extractFromContentStream(decodedStr);
      if (extracted.length > 2) textParts.push(extracted);
    }
    if (textParts.join('\n').length > MAX_TEXT_EXTRACT_CHARS) break;
  }

  const combined = textParts.join('\n').trim();
  return { pageCount, text: combined };
}

function capExtractedText(text, maxChars = MAX_TEXT_EXTRACT_CHARS) {
  if (!text) return '';
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (clean.length <= maxChars) return clean;
  const head = clean.slice(0, Math.floor(maxChars * 0.72));
  const tail = clean.slice(-Math.floor(maxChars * 0.22));
  return `${head}\n\n... [файл сокращён: пропущено ${clean.length - maxChars} символов для экономии контекста] ...\n\n${tail}`;
}

function sanitizeFilename(name) {
  return path.basename(String(name || 'file')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 120) || 'file';
}

/**
 * Process a file from a Buffer (used by Web UI uploads) OR from disk (used by CLI / @file / drag-drop).
 * Returns a rich normalized attachment object ready for Ollama (images[] + formatted prompt context).
 */
export async function processAttachmentBuffer({
  name,
  buffer,
  mimeType = '',
  diskPath = null,
  persistUpload = true,
}) {
  const safeName = sanitizeFilename(name || (diskPath ? path.basename(diskPath) : 'file'));
  const ext = path.extname(safeName).toLowerCase();
  const size = buffer.length;
  const id = crypto.randomBytes(6).toString('hex');

  // Persist uploaded files to a real path on disk so OS tools/scripts can also inspect/copy/convert them!
  let savedPath = diskPath ? path.resolve(diskPath) : null;
  if (!savedPath && persistUpload) {
    await fsp.mkdir(UPLOAD_DIR, { recursive: true });
    savedPath = path.join(UPLOAD_DIR, `${id}-${safeName}`);
    await fsp.writeFile(savedPath, buffer);
  }

  // 1. IMAGE
  const imgDims = getImageDimensions(buffer);
  const isImage =
    IMAGE_EXTENSIONS.has(ext) ||
    /^image\//i.test(mimeType) ||
    Boolean(imgDims);

  if (isImage) {
    const resolvedFormat = imgDims?.format || (ext ? ext.slice(1).toUpperCase() : 'IMAGE');
    const resolvedMime =
      mimeType && /^image\//i.test(mimeType)
        ? mimeType
        : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.webp'
            ? 'image/webp'
            : ext === '.gif'
              ? 'image/gif'
              : ext === '.bmp'
                ? 'image/bmp'
                : 'image/png';

    const base64 = buffer.toString('base64');
    const ollamaCompatible = OLLAMA_NATIVE_IMAGE_EXTS.has(ext) || /^(PNG|JPEG|GIF|WEBP)$/i.test(resolvedFormat);

    return {
      id,
      kind: 'image',
      name: safeName,
      ext: ext || `.${resolvedFormat.toLowerCase()}`,
      mimeType: resolvedMime,
      size,
      sizeHuman: formatFileSize(size),
      width: imgDims?.width || 0,
      height: imgDims?.height || 0,
      format: resolvedFormat,
      diskPath: savedPath,
      base64,
      ollamaCompatible,
      summary:
        imgDims?.width && imgDims?.height
          ? `${resolvedFormat} ${imgDims.width}×${imgDims.height} (${formatFileSize(size)})`
          : `${resolvedFormat} (${formatFileSize(size)})`,
      extractedText: '',
    };
  }

  // 2. OFFICE DOCUMENTS & ZIP ARCHIVES (.docx, .xlsx, .pptx, .odt, .zip)
  if (OFFICE_ZIP_EXTENSIONS.has(ext) || (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03)) {
    const entries = readZipEntries(buffer);
    if (entries) {
      let extracted = '';
      let formatLabel = ext ? ext.slice(1).toUpperCase() : 'ZIP';
      if (ext === '.docx') {
        extracted = extractTextFromDocx(entries);
        formatLabel = 'Word (DOCX)';
      } else if (ext === '.xlsx') {
        extracted = extractTextFromXlsx(entries);
        formatLabel = 'Excel (XLSX)';
      } else if (ext === '.pptx') {
        extracted = extractTextFromPptx(entries);
        formatLabel = 'PowerPoint (PPTX)';
      } else if (ext === '.odt' || ext === '.ods' || ext === '.odp') {
        extracted = extractTextFromOdf(entries);
        formatLabel = `OpenDocument (${ext.slice(1).toUpperCase()})`;
      } else {
        extracted = extractSummaryFromZip(entries);
        formatLabel = 'ZIP архив';
      }

      return {
        id,
        kind: 'document',
        name: safeName,
        ext,
        mimeType: mimeType || 'application/octet-stream',
        size,
        sizeHuman: formatFileSize(size),
        format: formatLabel,
        diskPath: savedPath,
        summary: `${formatLabel} · ${formatFileSize(size)}${extracted ? ` · текст извлечён` : ''}`,
        extractedText: capExtractedText(extracted),
      };
    }
  }

  // 3. PDF DOCUMENT
  if (ext === '.pdf' || (buffer.length >= 4 && buffer.toString('ascii', 0, 4) === '%PDF')) {
    const { pageCount, text } = extractTextFromPdf(buffer);
    const capped = capExtractedText(text);
    return {
      id,
      kind: 'document',
      name: safeName,
      ext: '.pdf',
      mimeType: 'application/pdf',
      size,
      sizeHuman: formatFileSize(size),
      format: 'PDF',
      pageCount,
      diskPath: savedPath,
      summary: `PDF${pageCount ? ` (${pageCount} стр.)` : ''} · ${formatFileSize(size)}${capped ? ' · текст извлечён' : ' · скан/графика'}`,
      extractedText: capped,
    };
  }

  // 4. TEXT / CODE / DATA FILES (or auto-detected UTF-8 text!)
  if (TEXT_EXTENSIONS.has(ext) || /^text\//i.test(mimeType) || isProbablyUtf8Text(buffer)) {
    let text = buffer.toString('utf8').replace(/^\uFEFF/, '');
    if (ext === '.rtf') {
      // Strip basic RTF control sequences cleanly
      text = text
        .replace(/\\par[d]?/g, '\n')
        .replace(/\\'[0-9a-fA-F]{2}/g, '')
        .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
        .replace(/[{}]/g, '')
        .trim();
    }
    const lineCount = text === '' ? 0 : text.replace(/\r\n/g, '\n').split('\n').length;
    return {
      id,
      kind: 'text',
      name: safeName,
      ext,
      mimeType: mimeType || 'text/plain',
      size,
      sizeHuman: formatFileSize(size),
      format: ext ? ext.slice(1).toUpperCase() : 'TEXT',
      lineCount,
      diskPath: savedPath,
      summary: `${ext ? ext.slice(1).toUpperCase() : 'Текст'} · ${lineCount} строк · ${formatFileSize(size)}`,
      extractedText: capExtractedText(text),
    };
  }

  // 5. ANY OTHER BINARY FILE (audio, video, archives, databases, executables, etc.)
  const magic = detectMagicFormat(buffer, ext);
  return {
    id,
    kind: 'binary',
    name: safeName,
    ext,
    mimeType: mimeType || 'application/octet-stream',
    size,
    sizeHuman: formatFileSize(size),
    format: magic,
    diskPath: savedPath,
    summary: `${magic} · ${formatFileSize(size)}`,
    extractedText: '',
  };
}

/**
 * Load & process any file directly from disk.
 */
export async function processDiskFile(filePath) {
  const absPath = path.resolve(filePath);
  const st = await fsp.stat(absPath);
  if (st.isDirectory()) {
    throw new Error(`Указанный путь является папкой, а не файлом: ${absPath}`);
  }
  if (st.size > 60 * 1024 * 1024) {
    throw new Error(`Файл слишком большой (${formatFileSize(st.size)} > 60 МБ): ${absPath}`);
  }
  const buffer = await fsp.readFile(absPath);
  return await processAttachmentBuffer({
    name: path.basename(absPath),
    buffer,
    diskPath: absPath,
    persistUpload: false,
  });
}

/**
 * Format processed attachments into:
 * - `images`: array of base64 strings for Ollama's multimodal `message.images`
 * - `promptAppendix`: crisp text block with file contents / metadata / real disk paths
 */
export function buildAttachmentPayload(attachments = [], { supportsVision = false } = {}) {
  if (!Array.isArray(attachments) || attachments.length === 0) {
    return { images: [], promptAppendix: '', imageCount: 0, fileCount: 0 };
  }

  const images = [];
  const blocks = [];

  for (const att of attachments) {
    if (!att) continue;
    if (att.kind === 'image') {
      if (att.base64 && att.ollamaCompatible !== false) {
        images.push(att.base64);
      }
      const meta = [
        `[Прикреплённое изображение: ${att.name}]`,
        `Формат: ${att.format}${att.width && att.height ? `, ${att.width}×${att.height}px` : ''}, размер: ${att.sizeHuman}`,
        att.diskPath ? `Путь на диске: ${att.diskPath}` : '',
        !supportsVision
          ? '(Примечание: текущая модель не поддерживает визуальный анализ изображений — доступна только информация о файле и путь на диске.)'
          : '',
      ]
        .filter(Boolean)
        .join('\n');
      blocks.push(meta);
    } else if (att.kind === 'text' || att.kind === 'document') {
      const header = [
        `[Прикреплённый файл: ${att.name} (${att.summary})]`,
        att.diskPath ? `Путь на диске: ${att.diskPath}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      if (att.extractedText) {
        blocks.push(`${header}\nСодержимое:\n${att.extractedText}`);
      } else {
        blocks.push(
          `${header}\n(Извлечь текст напрямую не удалось — файл доступен по пути на диске для анализа инструментами.)`
        );
      }
    } else {
      blocks.push(
        [
          `[Прикреплённый файл: ${att.name}]`,
          `Тип: ${att.format}, размер: ${att.sizeHuman}`,
          att.diskPath ? `Путь на диске: ${att.diskPath}` : '',
          'Файл сохранён на диске — ты можешь переместить, переименовать, проинспектировать или обработать его через инструменты (run_command / move_file / copy_file).',
        ]
          .filter(Boolean)
          .join('\n')
      );
    }
  }

  return {
    images,
    promptAppendix: blocks.length > 0 ? `\n\n${blocks.join('\n\n')}` : '',
    imageCount: images.length,
    fileCount: attachments.length,
  };
}

/**
 * Detect dragged-and-dropped file paths or @file references inside a terminal input message
 * (including images, PDFs, DOCX, ZIP, binaries — not just text!).
 */
export async function detectInlineFilesInMessage(userText, permissions) {
  if (!userText || typeof userText !== 'string') return [];
  const candidates = new Set();

  // 1. @path/to/file or @"path with spaces"
  const atRe = /(?:^|\s)@(?:"([^"]+)"|'([^']+)'|([A-Za-z0-9_.\-/\\:~%]+))/g;
  let m;
  while ((m = atRe.exec(userText)) !== null) {
    const raw = (m[1] || m[2] || m[3] || '').replace(/[.,;:!?)]+$/, '');
    if (raw) candidates.add(raw);
  }

  // 2. Quoted or bare absolute paths dragged onto Windows/Linux/macOS terminal (e.g. "C:\Users\...\img.png" or /tmp/doc.pdf)
  const quotedPathRe = /"([A-Za-z]:\\[^"]+|\/[^"]+)"|'([A-Za-z]:\\[^']+|\/[^']+)'/g;
  while ((m = quotedPathRe.exec(userText)) !== null) {
    const raw = m[1] || m[2];
    if (raw) candidates.add(raw);
  }

  const processed = [];
  const seenAbs = new Set();

  for (const raw of candidates) {
    try {
      const abs = permissions.resolveTargetPath(raw);
      if (seenAbs.has(abs)) continue;
      if (!fs.existsSync(abs)) continue;
      const st = fs.statSync(abs);
      if (!st.isFile()) continue;
      const att = await processDiskFile(abs);
      seenAbs.add(abs);
      processed.push(att);
      if (processed.length >= 6) break;
    } catch {
      // ignore invalid candidates
    }
  }

  return processed;
}
