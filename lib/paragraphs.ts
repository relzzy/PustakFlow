import { maxInput, type StudySource, type Fragment } from './explanation';

// A manual alternative to dragging selection handles. Offsets always refer to
// the original text, even when a long paragraph needs several buttons.
export function paragraphChoices(source: Pick<StudySource, 'notes' | 'version'>) {
  const choices: Fragment[] = [];
  const text = source.notes ?? source.version?.text ?? '';
  function add(start: number, end: number, id?: string) {
    while (start < end) {
      let until = Math.min(start + 900, end);
      if (until < end) {
        const space = text.lastIndexOf(' ', until);
        if (space > start + 450) until = space;
        else if (/[\uD800-\uDBFF]/.test(text[until - 1])) until--;
      }
      const piece = text.slice(start, until);
      if (piece.trim()) choices.push({ id: id ?? 's' + start + '-b0', start, text: piece });
      start = until;
    }
  }
  if (source.version) {
    for (const b of source.version.blocks) add(b.start, b.end, b.id);
  } else {
    for (const match of text.matchAll(/[^\r\n]+/g)) add(match.index, match.index + match[0].length);
  }
  return choices;
}

export function selectedParts(choices: Fragment[], picked: Set<number>) {
  const parts: Fragment[] = [];
  let length = 0;
  for (const i of [...picked].sort((a, b) => a - b)) {
    const part = choices[i];
    if (!part) continue;
    length += part.text.length;
    if (length > maxInput) return { error: 'Choose up to 3,200 characters.', parts, length };
    const previous = parts.at(-1);
    if (previous?.id === part.id) {
      if (previous.start + previous.text.length !== part.start)
        return { error: 'Choose adjacent sections within the same paragraph.', parts, length };
      previous.text += part.text;
    } else parts.push({ ...part });
    if (parts.length > 24) return { error: 'Choose up to 24 text blocks.', parts, length };
  }
  return { parts, length };
}
