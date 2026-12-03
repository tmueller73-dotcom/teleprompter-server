import path from 'path';
import mammoth from 'mammoth';
import { marked } from 'marked';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return '<p></p>';
  const blocks = normalized.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const lines = block
        .split('\n')
        .map((line) => escapeHtml(line.trim()))
        .filter(Boolean);
      if (lines.length === 0) return '';
      return `<p>${lines.join('<br>')}</p>`;
    })
    .filter(Boolean)
    .join('\n');
}

/**
 * Lightweight, dependency-free RTF to HTML converter.
 * Handles \par / \line breaks, basic \b \i \ul formatting, hex \'xx, and Unicode \uN.
 */
export function rtfToHtml(rtf: string): string {
  // Remove header groups like fonttbl, colortbl, stylesheet, info
  let cleaned = rtf.replace(
    /\{\\(?:fonttbl|colortbl|stylesheet|info|pict|\*\\[a-z]+)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/gi,
    ''
  );

  let out = '';
  let bold = false;
  let italic = false;
  let underline = false;

  const openTags = () => {
    let s = '';
    if (bold) s += '<strong>';
    if (italic) s += '<em>';
    if (underline) s += '<u>';
    return s;
  };
  const closeTags = () => {
    let s = '';
    if (underline) s += '</u>';
    if (italic) s += '</em>';
    if (bold) s += '</strong>';
    return s;
  };

  let i = 0;
  let currentPara = '';
  const paragraphs: string[] = [];

  const flushPara = () => {
    const trimmed = currentPara.trim();
    if (trimmed) {
      paragraphs.push(`<p>${trimmed}</p>`);
    }
    currentPara = '';
  };

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (ch === '{' || ch === '}') {
      i++;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      i++;
      continue;
    }
    if (ch === '\\') {
      const next = cleaned[i + 1];
      if (!next) break;

      // Escaped literal characters
      if (next === '\\' || next === '{' || next === '}') {
        currentPara += escapeHtml(next);
        i += 2;
        continue;
      }
      if (next === '~') {
        currentPara += '&nbsp;';
        i += 2;
        continue;
      }
      if (next === '\'') {
        const hex = cleaned.slice(i + 2, i + 4);
        const code = parseInt(hex, 16);
        if (!Number.isNaN(code)) {
          currentPara += escapeHtml(String.fromCharCode(code));
        }
        i += 4;
        continue;
      }

      // Control word
      const match = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(cleaned.slice(i));
      if (match) {
        const word = match[1];
        const param = match[2];
        i += match[0].length;

        if (word === 'par' || word === 'line') {
          currentPara += closeTags();
          flushPara();
          currentPara += openTags();
        } else if (word === 'tab') {
          currentPara += ' ';
        } else if (word === 'b') {
          currentPara += closeTags();
          bold = param !== '0';
          currentPara += openTags();
        } else if (word === 'i') {
          currentPara += closeTags();
          italic = param !== '0';
          currentPara += openTags();
        } else if (word === 'ul') {
          currentPara += closeTags();
          underline = param !== '0';
          currentPara += openTags();
        } else if (word === 'ulnone') {
          currentPara += closeTags();
          underline = false;
          currentPara += openTags();
        } else if (word === 'u' && param) {
          let code = parseInt(param, 10);
          if (code < 0) code += 65536;
          currentPara += escapeHtml(String.fromCharCode(code));
          // Skip replacement char if present
          if (cleaned[i] === '?') i++;
        }
        continue;
      }

      i += 2;
      continue;
    }

    currentPara += escapeHtml(ch);
    i++;
  }

  currentPara += closeTags();
  flushPara();

  out = paragraphs.join('\n');
  return out || '<p></p>';
}

export interface ImportResult {
  title: string;
  contentHtml: string;
}

export async function importScriptBuffer(
  buffer: Buffer,
  originalFilename: string
): Promise<ImportResult> {
  const ext = path.extname(originalFilename).toLowerCase();
  const title = path.basename(originalFilename, ext) || 'Imported Script';

  if (ext === '.txt') {
    const text = buffer.toString('utf-8');
    return { title, contentHtml: plainTextToHtml(text) };
  }

  if (ext === '.md' || ext === '.markdown') {
    const md = buffer.toString('utf-8');
    const html = await marked.parse(md);
    return { title, contentHtml: html };
  }

  if (ext === '.docx') {
    const result = await mammoth.convertToHtml({ buffer });
    return { title, contentHtml: result.value || '<p></p>' };
  }

  if (ext === '.rtf') {
    const rtf = buffer.toString('latin1');
    return { title, contentHtml: rtfToHtml(rtf) };
  }

  if (ext === '.pdf') {
    // pdf-parse has a quirk where importing root tries to read a test PDF if not using lib/pdf-parse.js
    const pdfParseModule = await import('pdf-parse/lib/pdf-parse.js');
    const pdfParse = pdfParseModule.default ?? pdfParseModule;
    const parsed = await pdfParse(buffer);
    return { title, contentHtml: plainTextToHtml(parsed.text || '') };
  }

  throw new Error(
    `Unsupported file format "${ext}". Supported formats: .txt, .md, .docx, .pdf, .rtf`
  );
}
