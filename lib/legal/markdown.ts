/**
 * A small, safe reader for policy text (L1). Pure. It turns the plain format the approved policies are stored in
 * into blocks that React renders as text: no HTML is ever passed through, so policy text cannot inject markup.
 *
 * Supported: "# ", "## ", "### " headings; paragraphs (blank-line separated; single line breaks kept); "- " or "* "
 * bulleted lists; "1. " numbered lists (which keep their first number); simple tables ("| a | b |" rows, the first
 * row a header, then a "| --- | --- |" row); **bold** inside text. Anything else is kept as plain text.
 */
export type Inline = { text: string; bold: boolean };
export type Block =
  | { kind: 'heading'; level: 2 | 3 | 4; id: string; text: string }
  | { kind: 'paragraph'; lines: Inline[][] }
  | { kind: 'list'; ordered: boolean; start: number; items: Inline[][] }
  | { kind: 'table'; header: Inline[][]; rows: Inline[][][] };

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
const TABLE_RULE = /^\|(\s*:?-{3,}:?\s*\|)+$/;

/** Splits "a **b** c" into plain and bold runs. An unmatched ** is kept as text. */
export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  const parts = text.split('**');
  if (parts.length % 2 === 0) return [{ text, bold: false }];
  parts.forEach((part, i) => {
    if (part) out.push({ text: part, bold: i % 2 === 1 });
  });
  return out;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60) || 'section';

export function parsePolicy(source: string): Block[] {
  const blocks: Block[] = [];
  const ids = new Map<string, number>();
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let para: string[] = [];
  let list: { ordered: boolean; start: number; items: string[] } | null = null;
  let table: string[][] | null = null;
  const flushPara = () => {
    if (para.length) blocks.push({ kind: 'paragraph', lines: para.map(inline) });
    para = [];
  };
  const flushList = () => {
    if (list)
      blocks.push({
        kind: 'list',
        ordered: list.ordered,
        start: list.start,
        items: list.items.map(inline),
      });
    list = null;
  };
  const flushTable = () => {
    if (table) {
      const [header = [], ...rows] = table;
      blocks.push({
        kind: 'table',
        header: header.map(inline),
        rows: rows.map((r) => header.map((_, i) => inline(r[i] ?? ''))),
      });
    }
    table = null;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.trimStart().startsWith('|') && line.endsWith('|')) {
      // A table row. The first row of a table is its header; "| --- |" rule rows carry no text and are skipped.
      flushPara();
      flushList();
      if (TABLE_RULE.test(line.trim())) continue;
      (table ??= []).push(cells(line));
      continue;
    }
    flushTable();
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
    const numbered = /^\s*(\d+)[.)]\s+(.+)$/.exec(line);
    if (heading) {
      flushPara();
      flushList();
      const text = heading[2]!.trim();
      const base = slugify(text);
      const n = (ids.get(base) ?? 0) + 1;
      ids.set(base, n);
      blocks.push({
        kind: 'heading',
        level: (heading[1]!.length + 1) as 2 | 3 | 4,
        id: n > 1 ? `${base}-${n}` : base,
        text,
      });
    } else if (bullet || numbered) {
      flushPara();
      const ordered = !!numbered;
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, start: numbered ? Number(numbered[1]) : 1, items: [] };
      }
      list.items.push((bullet ? bullet[1] : numbered![2])!.trim());
    } else if (line.trim() === '') {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  flushTable();
  return blocks;
}
