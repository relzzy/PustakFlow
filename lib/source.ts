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
