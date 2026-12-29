import 'server-only';
import { type Fragment } from '../explanation';
import { resolveLessonResponse, type VerifiedLesson } from '../lesson';
import { maxTranslateChars } from '../voice';
import { Problem } from './sarvam';
import { translateText } from './translate';

import { type LessonLanguage } from '../lesson';

type Target = Exclude<LessonLanguage, 'en'>;

const TARGET_SCRIPT: Record<Target, RegExp> = {
  hi: /\p{Script=Devanagari}/u,
  bn: /\p{Script=Bengali}/u,
  ta: /\p{Script=Tamil}/u,
  te: /\p{Script=Telugu}/u,
  kn: /\p{Script=Kannada}/u,
  ml: /\p{Script=Malayalam}/u,
  mr: /\p{Script=Devanagari}/u,
  gu: /\p{Script=Gujarati}/u,
  pa: /\p{Script=Gurmukhi}/u,
  od: /\p{Script=Oriya}/u,
};

// Explicit allowlist. Evidence, expressions and graph identifiers never pass through Translate.
function mapDisplayText(lesson: VerifiedLesson, text: (value: string) => string): VerifiedLesson {
  const { table, diagram } = lesson;
  return {
    title: text(lesson.title),
    summary: text(lesson.summary),
    sections: lesson.sections.map((s) => ({
      ...s,
      heading: text(s.heading),
      explanation: text(s.explanation),
    })),
    terms: lesson.terms.map((t) => ({ ...t, term: text(t.term), definition: text(t.definition) })),
    table: table && {
      ...table,
      caption: text(table.caption),
      headers: table.headers.map(text),
      rows: table.rows.map((row) => row.map(text)),
    },
    equations: lesson.equations.map((e) => ({
      ...e,
      label: text(e.label),
      explanation: text(e.explanation),
    })),
    diagram: {
      kind: diagram.kind,
      nodes: diagram.nodes.map((n) => ({ ...n, label: text(n.label), summary: text(n.summary) })),
      edges: diagram.edges.map((e) => ({ ...e, label: e.label && text(e.label) })),
    },
  };
}

function translationError() {
  return new Problem('Could not verify the lesson translation. Try again or choose English.', 502);
}

// Number each line so missing or reordered fields can never shift a label to another node.
function* batches(fields: Set<string>) {
  let batch: { field: string; line: string }[] = [];
  let length = 0;
  for (const field of fields) {
    const text = field.replace(/\s+/gu, ' ').trim();
    let line = '[' + (batch.length + 1) + '] ' + text;
    if (length + line.length > maxTranslateChars) {
      yield batch;
      batch = [];
      length = 0;
      line = '[1] ' + text;
    }
    batch.push({ field, line });
    length += line.length + 1;
  }
  if (batch.length) yield batch;
}

export async function translateLesson(
  lesson: VerifiedLesson,
  parts: Fragment[],
  target: Target,
  signal: AbortSignal,
) {
  const fields = new Set<string>();
  mapDisplayText(lesson, (value) => {
    if (/\p{L}/u.test(value)) fields.add(value);
    return value;
  });
  const translated = new Map<string, string>();
  for (const batch of batches(fields)) {
    const input = batch.map(({ line }) => line).join('\n');
    const output = await translateText(input, 'en', target, signal);
    signal.throwIfAborted();
    const lines = output.split(/\r?\n/).filter((line) => line.trim());
    if (lines.length !== batch.length) throw translationError();
    for (const [index, line] of lines.entries()) {
      const match = /^\s*\[(\d+)\]\s*(.+?)\s*$/u.exec(line);
      if (!match || match[1] !== String(index + 1) || !match[2].trim()) throw translationError();
      translated.set(batch[index].field, match[2].trim());
    }
  }
  const localized = mapDisplayText(lesson, (value) => translated.get(value) ?? value);
  const script = TARGET_SCRIPT[target];
  if (
    !script.test(localized.summary) ||
    !localized.diagram.nodes.some((n) => script.test(n.summary))
  )
    throw translationError();
  const checked = resolveLessonResponse(parts, { lesson: localized });
  if (!checked.ok) throw translationError();
  return checked.value;
}
