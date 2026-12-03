import { Document, Packer, Paragraph, TextRun, HeadingLevel } from 'docx';

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function htmlToPlainText(html: string): string {
  const withBreaks = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h1|h2|h3|h4|li)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(withBreaks)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface ParsedRun {
  text: string;
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
}

function parseInlineRuns(fragment: string): ParsedRun[] {
  const runs: ParsedRun[] = [];
  const tokenRegex = /(<\/?(?:strong|b|em|i|u|br)\b[^>]*>)|([^<]+)/gi;
  let bold = false;
  let italics = false;
  let underline = false;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(fragment)) !== null) {
    const tag = match[1];
    const text = match[2];
    if (tag) {
      const lower = tag.toLowerCase();
      if (lower.startsWith('<strong') || lower.startsWith('<b')) bold = true;
      else if (lower.startsWith('</strong') || lower.startsWith('</b')) bold = false;
      else if (lower.startsWith('<em') || lower.startsWith('<i')) italics = true;
      else if (lower.startsWith('</em') || lower.startsWith('</i')) italics = false;
      else if (lower.startsWith('<u')) underline = true;
      else if (lower.startsWith('</u')) underline = false;
      else if (lower.startsWith('<br')) runs.push({ text: '\n' });
    } else if (text) {
      const decoded = decodeEntities(text);
      if (decoded) {
        runs.push({ text: decoded, bold, italics, underline });
      }
    }
  }
  return runs;
}

export async function htmlToDocxBuffer(title: string, html: string): Promise<Buffer> {
  const blockRegex = /<(h1|h2|h3|p|div|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  const paragraphs: Paragraph[] = [
    new Paragraph({
      text: title,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 240 },
    }),
  ];

  let match: RegExpExecArray | null;
  let matchedAny = false;

  while ((match = blockRegex.exec(html)) !== null) {
    matchedAny = true;
    const tag = match[1].toLowerCase();
    const inner = match[2];
    const runs = parseInlineRuns(inner);
    if (runs.length === 0) continue;

    const textRuns = runs.map(
      (r) =>
        new TextRun({
          text: r.text,
          bold: r.bold,
          italics: r.italics,
          underline: r.underline ? {} : undefined,
        })
    );

    const heading =
      tag === 'h1'
        ? HeadingLevel.HEADING_1
        : tag === 'h2'
        ? HeadingLevel.HEADING_2
        : tag === 'h3'
        ? HeadingLevel.HEADING_3
        : undefined;

    paragraphs.push(
      new Paragraph({
        heading,
        children: textRuns,
        spacing: { after: 160 },
      })
    );
  }

  if (!matchedAny) {
    const plain = htmlToPlainText(html);
    for (const line of plain.split(/\n{2,}/)) {
      paragraphs.push(new Paragraph({ text: line, spacing: { after: 160 } }));
    }
  }

  const doc = new Document({
    sections: [{ children: paragraphs }],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}
