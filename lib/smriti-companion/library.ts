import { content, pageNumbers, readPage, type Entry } from '../repository';
import { current } from '../source';
import { rankText, type Match } from './search';

async function readText(id: string, scope: string) {
  const data = await content(id, scope);
  return typeof data === 'string' ? data : (await data?.text())?.trim();
}

export async function passageStillCurrent(hit: Match, scope: string) {
  const page = hit.page ? await readPage(hit.id, hit.page, scope) : undefined;
  const version = page ? current(page) : undefined;
  if (hit.page && version?.revision !== hit.revision) return false;
  const text = hit.page ? version?.text : await readText(hit.id, scope);
  return text?.slice(hit.offset, hit.offset + hit.text.length) === hit.text;
}

// Search only documents already available in this account. Never start OCR or a network request.
export async function searchLibrary(
  entries: Entry[],
  scope: string,
  query: string,
  signal: AbortSignal,
) {
  const matches: Match[] = [];
  let incomplete = false;
  for (const { id, kind, title, count } of entries) {
    signal.throwIfAborted();
    try {
      if (kind === 'PDF') {
        const numbers = await pageNumbers(id, scope);
        if (!numbers.length || numbers.length < (count ?? 0)) incomplete = true;
        for (let i = 0; i < numbers.length; i += 8) {
          signal.throwIfAborted();
          const pages = await Promise.all(
            numbers.slice(i, i + 8).map((n) => readPage(id, n, scope)),
          );
          for (const page of pages) {
            if (!page || !current(page).text.trim()) {
              incomplete = true;
              continue;
            }
            const { text, revision } = current(page);
            rankText({ id, title, revision, page: page.number }, text, query, matches);
          }
        }
      } else {
        const text = await readText(id, scope);
        if (!text) {
          incomplete = true;
          continue;
        }
        rankText({ id, title, revision: 'notes-1' }, text, query, matches);
      }
    } catch (error) {
      if (signal.aborted) throw error;
      incomplete = true;
    }
  }
  signal.throwIfAborted();
  return { matches, incomplete };
}
