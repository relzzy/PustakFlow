import type { SmritiPassage, SmritiVerifiedCitation } from '../smriti-contract';
import { buildStudyBlockHref } from '../study-plan';

export type Intent =
  | 'today'
  | 'next'
  | 'tomorrow'
  | 'week'
  | 'weak'
  | 'exam'
  | 'platform'
  | 'search';

export function questionIntent(input: string): Intent {
  const query = input
    .trim()
    .toLowerCase()
    .replace(/[?.!]+$/, '');
  if (
    /^(?:find|search|explain|define|summari[sz]e)\b|\b(?:in|from) (?:my |the )?(?:notes|book|pdf|text)\b/.test(
      query,
    )
  )
    return 'search';
  if (
    /\b(?:live chat|group chat|course chat|study rooms?|rooms?|talk to people|similar track|peers?|community)\b/.test(
      query,
    ) ||
    /\b(?:feature status|platform status|which features|what features|what(?:'s| is) (?:on|off|enabled|disabled)|feature flags?|env vars?|what can you do|smriti tools|school cohorts?|progress sync|whole[- ]document|exam ready)\b/.test(
      query,
    ) ||
    /\b(?:dark|night|light|paper)\s+(?:mode|theme)\b|\b(?:sans|serif)\s+font\b|\b(?:bigger|larger|smaller|increase|decrease)\s+(?:text|font)\b/.test(
      query,
    ) ||
    /^(?:open|go to|take me to|navigate to|visit)\s+(?:the\s+)?(?:rooms?|live chat|group chat|library|today|study plan|plan|profile|settings|account|sign in|login)\b/.test(
      query,
    ) ||
    /\b(?:switch|change|set|use)\s+(?:my\s+)?(?:language|theme|font|display name|name)\b|\b(?:switch|change|set)\s+(?:to\s+)?(?:hindi|kannada|english)\b|\bcall me\s+[a-z]/i.test(
      query,
    ) ||
    /\b(?:set|change|update|make)\s+(?:my\s+)?(?:daily\s+)?(?:study\s+)?(?:hours?|exam date)\b|\b(?:turn on|turn off|enable|disable|activate|deactivate)\s+(?:the\s+)?(?:live chat|group chat|rooms?|progress sync|sync|school cohort|school pilot|emergency sprint|exam tomorrow|dark mode|night mode|light mode|paper mode)\b/.test(
      query,
    )
  )
    return 'platform';
  if (
    /\b(?:weak(?:est|nesses)? (?:topics?|areas?|concepts?)|struggling with|should i revise)\b|कमज़ोर|ದುರ್ಬಲ/.test(
      query,
    )
  )
    return 'weak';
  if (
    /\b(?:when is my exam|exam date|days (?:left|until|to my exam))\b|परीक्षा कब|ಪರೀಕ್ಷೆ ಯಾವಾಗ/.test(
      query,
    )
  )
    return 'exam';
  if (
    /\b(?:my |study |today.s |tomorrow.s |weekly )(?:schedule|plan)\b|\b(?:what|when|how long|how much|how many)\b.*\b(?:study|read next|planned|scheduled|study time|tasks|blocks|minutes left)\b|^(?:plan|schedule|today|next|tomorrow|this week|what.s next|what next|what.s on (?:today|tomorrow))$|पढ़ना|पढ़ूँ|पढ़ूं|योजना|ಓದಲಿ|ಯೋಜನೆ/.test(
      query,
    )
  ) {
    if (/tomorrow|कल|ನಾಳೆ/.test(query)) return 'tomorrow';
    if (/week|सप्ताह|ವಾರ/.test(query)) return 'week';
    if (/\bnext\b|आगे|ಮುಂದೆ/.test(query)) return 'next';
    return 'today';
  }
  return 'search';
}

export type Source = { id: string; title: string; page?: number; revision: string };
export type Match = Source & { offset: number; text: string; score: number };

const common = new Set(
  'a about an and are as at be by can could did do does explain for from give how i in is it me my of on or please that the them this to tell help find search describe understand show summarise summarize what when where which who why with would you your है क्या कैसे और का की में को से है क्या हैं ಏನು ಹೇಗೆ'.split(
    ' ',
  ),
);

function terms(text: string) {
  return (
    text
      .normalize('NFC')
      .toLowerCase()
      .match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? []
  );
}

// Keep offsets in the original UTF-16 text. Only normalize the comparison tokens.
export function rankText(source: Source, text: string, question: string, best: Match[] = []) {
  const keywords = new Set(terms(question).filter((word) => !common.has(word)));
  if (!keywords.size) return best;
  const phrase = [...keywords].join(' ');
  let offset = 0;
  while (offset < text.length) {
    const limit = Math.min(offset + 1100, text.length);
    let end = limit;
    if (limit < text.length) {
      const window = text.slice(offset, limit);
      const cut = Math.max(
        window.lastIndexOf('\n'),
        window.lastIndexOf('. '),
        window.lastIndexOf('।'),
      );
      const space = window.lastIndexOf(' ');
      if (cut > 540) end = offset + cut + 1;
      else if (space > 540) end = offset + space + 1;
      else if (/[\uD800-\uDBFF]/u.test(text[end - 1])) end--;
    }
    const raw = text.slice(offset, end);
    const words = terms(raw);
    const matched = words.filter((word) => keywords.has(word));
    if (matched.length) {
      const distinct = new Set(matched).size;
      const score =
        distinct * 10 + Math.min(5, matched.length) + (words.join(' ').includes(phrase) ? 6 : 0);
      best.push({ ...source, text: raw, offset, score });
      best.sort((a, b) => b.score - a.score);
      best.length = Math.min(4, best.length);
    }
    offset = end;
  }
  return best;
}

export function approvedPassage(hit: Match): SmritiPassage {
  // Opaque provider-facing identifiers. Real titles, account IDs and storage keys stay local.
  return {
    docId: 'excerpt',
    revision: 'source-1',
    page: hit.page,
    text: hit.text,
    parts: [{ index: 0, text: hit.text, start: 0, end: hit.text.length }],
  };
}

export function citationsMatch(passage: SmritiPassage, citations: SmritiVerifiedCitation[]) {
  return (
    citations.length > 0 &&
    citations.every(
      (c) =>
        c.revision === passage.revision &&
        c.page === passage.page &&
        c.partIndex === 0 &&
        c.start >= 0 &&
        c.end <= passage.text.length &&
        c.end > c.start &&
        c.quote === passage.text.slice(c.start, c.end),
    )
  );
}

export function sourceHref(hit: Match, quote?: SmritiVerifiedCitation) {
  const page = hit.page;
  return buildStudyBlockHref(
    hit.id,
    page
      ? { kind: 'pdf-pages', startPage: page, endPage: page, revision: hit.revision }
      : {
          kind: 'text-range',
          startOffset: hit.offset + (quote?.start ?? 0),
          endOffset: hit.offset + (quote?.end ?? hit.text.length),
          startParagraph: 0,
          endParagraph: 0,
          revision: hit.revision,
        },
  ).replace('from=plan', 'from=smriti');
}
