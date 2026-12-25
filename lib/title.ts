export function deriveTitle(line: string) {
  const parts = Array.from(
    new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(line.slice(0, 512)),
    (part) => part.segment,
  );
  return line.length > 512 || parts.length > 64
    ? parts.slice(0, 63).join('').trimEnd() + '…'
    : line;
}
