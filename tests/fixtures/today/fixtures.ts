import type { ConceptMastery, Entry } from '@/lib/repository';
import type { StudyBlock } from '@/lib/study-plan';

export const longKannadaTitle =
  'ಕರ್ನಾಟಕ ಇತಿಹಾಸ ಮತ್ತು ಸಂಸ್ಕೃತಿಯ ಸಮಗ್ರ ಅಧ್ಯಯನ ಕೈಪಿಡಿ — ಪ್ರಾಚೀನ ಶಾಸನಗಳು, ವಾಸ್ತುಶಿಲ್ಪ ಮತ್ತು ಸಾಹಿತ್ಯ ಪರಂಪರೆ';

export const longHindiTitle =
  'आधुनिक भौतिकी एवं ऊष्मागतिकी की विस्तृत अध्ययन पुस्तिका — समीकरण, प्रयोग और अभ्यास प्रश्न संग्रह';

export const longEnglishTitle =
  'Introduction to Statistical Inference and Experimental Design for Undergraduate Researchers — Extended Edition';

export const pdfWithProgress: Entry = {
  id: 'doc-pdf-1',
  hash: 'hash-pdf-1',
  title: 'Thermodynamics Primer',
  kind: 'PDF',
  created: 1_700_000_100_000,
  count: 40,
  excerpt: 'Heat flows spontaneously from a hotter body to a colder body until thermal equilibrium is reached.',
  position: { page: 12, offset: 0.4, mode: 'Reading', zoom: 1 },
};

export const pdfNoPosition: Entry = {
  id: 'doc-pdf-2',
  hash: 'hash-pdf-2',
  title: longKannadaTitle,
  kind: 'PDF',
  created: 1_700_000_300_000,
  count: 128,
  excerpt: 'ಶಾಸನಗಳ ಅಧ್ಯಯನವು ಪ್ರಾಚೀನ ಕಾಲದ ಸಾಮಾಜಿಕ, ರಾಜಕೀಯ ಮತ್ತು ಆರ್ಥಿಕ ವ್ಯವಸ್ಥೆಯನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಲು ನೆರವಾಗುತ್ತದೆ.',
};

export const notesEntry: Entry = {
  id: 'doc-notes-1',
  hash: 'hash-notes-1',
  title: longHindiTitle,
  kind: 'Notes',
  created: 1_700_000_200_000,
  excerpt: 'ऊष्मागतिकी के द्वितीय नियम के अनुसार स्वतः ऊष्मा प्रवाह केवल उच्च ताप से निम्न ताप की ओर होता है।',
  position: { offset: 420, mode: 'Reading' },
};

export const txtEntry: Entry = {
  id: 'doc-txt-1',
  hash: 'hash-txt-1',
  title: 'Field Observations',
  kind: 'TXT',
  created: 1_700_000_050_000,
  excerpt: 'Recorded daily measurements across three sites.',
  temporary: true,
};

export const validMastery: ConceptMastery[] = [
  {
    docId: 'doc-pdf-1',
    concept: 'Entropy production',
    hits: 1,
    misses: 4,
    lastSeen: 1_700_000_500_000,
    adaptNote: {
      simpleExplanation: 'Irreversible steps create extra disorder.',
      analogy: 'Cream mixing into coffee does not unmix on its own.',
      takeaway: 'Spontaneous processes increase total entropy.',
      quote: 'Heat flows spontaneously from a hotter body to a colder body',
      blockId: 'p12-b0',
      page: 12,
      revision: 'rev-1',
    },
  },
  {
    docId: 'doc-pdf-1',
    concept: 'Zeroth law',
    hits: 4,
    misses: 1,
    lastSeen: 1_700_000_400_000,
  },
  {
    docId: 'doc-notes-1',
    concept: 'ऊष्मा संतुलन',
    hits: 0,
    misses: 2,
    lastSeen: 1_700_000_450_000,
  },
  {
    docId: 'doc-pdf-2',
    concept: 'Zero attempt topic',
    hits: 0,
    misses: 0,
    lastSeen: 1_700_000_460_000,
  },
  {
    docId: 'doc-removed-999',
    concept: 'Stale deleted concept',
    hits: 0,
    misses: 5,
    lastSeen: 1_700_000_999_000,
  },
];

export const orderedBlocks: StudyBlock[] = [
  {
    id: 'b-custom-first',
    dayIndex: 0,
    date: '2026-12-26',
    label: 'Custom first: Revise Entropy',
    docId: 'doc-pdf-1',
    docTitle: 'Thermodynamics Primer',
    kind: 'review',
    minutes: 30,
    detail: 'Revisit missed quiz questions first.',
    priority: 'high',
  },
  {
    id: 'b-break',
    dayIndex: 0,
    date: '2026-12-26',
    label: 'Short break',
    kind: 'break',
    minutes: 10,
    detail: 'Rest your eyes away from the screen.',
    priority: 'normal',
  },
  {
    id: 'b-kannada',
    dayIndex: 0,
    date: '2026-12-26',
    label: `ಓದು: ${longKannadaTitle}`,
    docId: 'doc-pdf-2',
    docTitle: longKannadaTitle,
    kind: 'reading',
    minutes: 45,
    detail: 'Continue reading chapter 2 notes.',
    priority: 'normal',
  },
  {
    id: 'b-deleted-doc',
    dayIndex: 0,
    date: '2026-12-26',
    label: 'Archived recap',
    docId: 'doc-removed-999',
    docTitle: 'Removed book',
    kind: 'recall',
    minutes: 20,
    detail: 'Block references a document no longer in library.',
    priority: 'normal',
  },
];

export function buildLargeLibrary(size: number): Entry[] {
  return Array.from({ length: size }, (_, index) => ({
    id: `bulk-${index}`,
    hash: `bulk-hash-${index}`,
    title:
      index % 3 === 0
        ? `${longKannadaTitle} #${index + 1}`
        : index % 3 === 1
          ? `${longHindiTitle} #${index + 1}`
          : `${longEnglishTitle} #${index + 1}`,
    kind: index % 3 === 0 ? 'PDF' : index % 3 === 1 ? 'Notes' : 'TXT',
    created: 1_700_000_000_000 + index * 1000,
    ...(index % 3 === 0
      ? { count: 100, position: { page: (index % 100) + 1, offset: 0.25, mode: 'Reading' as const } }
      : {}),
  }));
}

export function buildManyBlocks(count: number, docId: string): StudyBlock[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `many-b-${index}`,
    dayIndex: 0,
    date: '2026-12-26',
    label: `Block #${index + 1}`,
    docId: index % 4 === 3 ? undefined : docId,
    kind: index % 4 === 3 ? 'break' : index % 2 === 0 ? 'review' : 'reading',
    minutes: index % 4 === 3 ? 10 : 30,
    detail: `Ordered block number ${index + 1}`,
    priority: index === 0 ? 'high' : 'normal',
  }));
}
