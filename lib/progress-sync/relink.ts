import { validateProgress } from './validate';
import type { ProgressEvent, RelinkInput, RelinkPlan, RelinkRejection } from './types';

export function planRelink(events: ProgressEvent[], input: RelinkInput): RelinkPlan {
  const validEvents: ProgressEvent[] = [];
  const invalidEvents: Array<{ index: number; errors: string[] }> = [];

  events.forEach((event, index) => {
    const checked = validateProgress(event);
    if (checked.ok) validEvents.push(checked.events[0]);
    else invalidEvents.push({ index, errors: checked.errors });
  });

  const available = new Set(input.availableRefs ?? []);
  const referenced = new Set<string>();
  for (const event of validEvents) {
    referenced.add(event.documentRef);
    if (event.relinkOf) referenced.add(event.relinkOf);
  }

  const missingRefs = [...referenced].filter((ref) => !available.has(ref)).sort();
  const missingSet = new Set(missingRefs);
  const explicitLinks = input.explicitLinks ?? {};
  const acceptedLinks: Record<string, string> = {};
  const rejectedLinks: RelinkRejection[] = [];

  for (const from of Object.keys(explicitLinks).sort()) {
    const to = explicitLinks[from];
    if (from === to) {
      rejectedLinks.push({ from, to, reason: 'self_link' });
      continue;
    }
    if (!missingSet.has(from)) {
      rejectedLinks.push({ from, to, reason: 'source_not_missing' });
      continue;
    }
    if (missingSet.has(to)) {
      rejectedLinks.push({ from, to, reason: 'target_missing' });
      continue;
    }
    if (!available.has(to)) {
      rejectedLinks.push({ from, to, reason: 'target_not_available' });
      continue;
    }
    acceptedLinks[from] = to;
  }

  const unresolvedRefs = missingRefs.filter((ref) => !acceptedLinks[ref]);
  const rewritten = validEvents.map((event) => {
    const documentRef = acceptedLinks[event.documentRef] ?? event.documentRef;
    const next: ProgressEvent = { ...event, documentRef };
    return next;
  });

  return {
    missingRefs,
    acceptedLinks,
    rejectedLinks,
    unresolvedRefs,
    events: rewritten,
    invalidEvents,
  };
}
