import type { Block, Version, Page } from './repository';

// UTF-16 indices match DOM Range. The sentinel maps the exclusive end.
export function normalize(value: string) {
  let search = '';
  const mapping: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (/\s/.test(c)) {
      if (!search || search.endsWith(' ')) continue;
      search += ' ';
    } else search += c;
    mapping.push(i);
  }
  let end = value.length;
  if (search.endsWith(' ')) {
    search = search.slice(0, -1);
    end = mapping.pop()!;
  }
  mapping.push(end);
  return { search, mapping };
}
export function locate(text: string, quote: string) {
  const { search, mapping } = normalize(text);
  const match = normalize(quote).search;
  const start = search.indexOf(match);
  if (!match || start < 0) return;
  return {
    start: mapping[start],
    end: mapping[start + match.length],
    unique: search.lastIndexOf(match) === start,
  };
}
export function version(text: string, page: number, revision: string, provided?: Block[]): Version {
  const blocks = provided ?? [];
  if (!provided) {
    for (const part of text.matchAll(/[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g)) {
      if (!part[0].trim()) continue;
      blocks.push({
        id: 'p' + page + '-b' + part.index,
        start: part.index,
        end: part.index + part[0].length,
      });
    }
  }
  const { search, mapping } = normalize(text);
  return { text, revision, blocks, search, mapping: Uint32Array.from(mapping) };
}
export function current(page: Page) {
  return page.correction ?? page.ocr ?? page.local;
}
export type Citation = {
  quote: string;
  start: number;
  end: number;
  page?: number;
  revision: string;
};

// PDF.js inserts line breaks between positioned text runs, while Reading mode
// reflows them. Only use positional matching when the entire page agrees.
export function mapTextRange(from: string, to: string, start: number, end: number) {
  if (start < 0 || end <= start || end > from.length) return;
  const quote = from.slice(start, end);
  if (!quote.trim()) return;
  if (from === to) return { start, end };
  const compact = (s: string) => s.replace(/\s/g, '');
  if (compact(from) !== compact(to)) {
    const match = locate(to, quote);
    return match?.unique ? { start: match.start, end: match.end } : undefined;
  }
  const left = compact(from.slice(0, start)).length;
  const right = left + compact(quote).length;
  let seen = 0;
  let first = 0;
  for (let i = 0; i < to.length; i++) {
    if (/\s/.test(to[i])) continue;
    if (seen === left) first = i;
    if (++seen === right) return { start: first, end: i + 1 };
  }
}
