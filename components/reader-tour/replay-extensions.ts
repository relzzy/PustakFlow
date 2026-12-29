import { normalizeLocale, type InterfaceLocale } from '@/lib/interface-copy';

export type TourReplayExtensionItem = {
  id: 'due-review' | 'optional-room-preview';
  title: string;
  body: string;
  optionalNote: string;
};

export type TourReplayExtensionsCopy = {
  heading: string;
  localOnlySummary: string;
  items: readonly [TourReplayExtensionItem, TourReplayExtensionItem];
};

const EN_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'When you come back',
  localOnlySummary: 'Cloud sign-in, AI requests, and Rooms are optional. Local reading and saved review work offline.',
  items: [
    {
      id: 'due-review',
      title: 'Check due review offline',
      body: 'Open Today when a saved recall card is due. Try answering before revealing the solution, jump back to the source line if unsure, and see your next due date.',
      optionalNote: 'Saved locally — no automatic paid AI calls during review.',
    },
    {
      id: 'optional-room-preview',
      title: 'Preview a room (optional)',
      body: 'If you want peer discussion later, open Rooms to preview eligible spaces and read their rules with a private alias before deciding whether to join.',
      optionalNote: 'Completely optional — your private books, excerpts, and scores stay separate.',
    },
  ],
};

const KN_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'ನೀವು ಮರಳಿ ಬಂದಾಗ',
  localOnlySummary: 'ಕ್ಲೌಡ್ ಸೈನ್ ಇನ್, AI ವಿನಂತಿಗಳು ಮತ್ತು ಕೋಣೆಗಳು ಐಚ್ಛಿಕವಾಗಿವೆ. ಸ್ಥಳೀಯ ಓದು ಮತ್ತು ಉಳಿಸಿದ ಪುನರಾವರ್ತನೆ ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತವೆ.',
  items: [
    {
      id: 'due-review',
      title: 'ಬಾಕಿ ಪುನರಾವರ್ತನೆಯನ್ನು ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಪರಿಶೀಲಿಸಿ',
      body: 'ಉಳಿಸಿದ ನೆನಪು ಕಾರ್ಡ್ ಬಾಕಿಯಿರುವಾಗ ಇಂದು ತೆರೆಯಿರಿ. ಉತ್ತರವನ್ನು ತೋರಿಸುವ ಮೊದಲು ಪ್ರಯತ್ನಿಸಿ, ಸಂದೇಹವಿದ್ದರೆ ಮೂಲ ಸಾಲಿಗೆ ಹಿಂತಿರುಗಿ ಮತ್ತು ಮುಂದಿನ ದಿನಾಂಕ ನೋಡಿ.',
      optionalNote: 'ಸ್ಥಳೀಯವಾಗಿ ಉಳಿಸಲಾಗಿದೆ — ಪುನರಾವರ್ತನೆ ವೇಳೆ ಸ್ವಯಂಚಾಲಿತ ಪಾವತಿ AI ಕರೆಗಳಿಲ್ಲ.',
    },
    {
      id: 'optional-room-preview',
      title: 'ಕೋಣೆಯನ್ನು ಮುನ್ನೋಡಿ (ಐಚ್ಛಿಕ)',
      body: 'ನಂತರ ಸಹಪಾಠಿಗಳ ಚರ್ಚೆ ಬೇಕಾದರೆ ಕೋಣೆಗಳನ್ನು ತೆರೆದು ಅರ್ಹ ಸ್ಥಳಗಳು ಮತ್ತು ನಿಯಮಗಳನ್ನು ಖಾಸಗಿ ಅಡ್ಡಹೆಸರಿನೊಂದಿಗೆ ಪರಿಶೀಲಿಸಿ.',
      optionalNote: 'ಸಂಪೂರ್ಣ ಐಚ್ಛಿಕ — ನಿಮ್ಮ ಖಾಸಗಿ ಪುಸ್ತಕಗಳು, ಭಾಗಗಳು ಮತ್ತು ಅಂಕಗಳು ಪ್ರತ್ಯೇಕವಾಗಿರುತ್ತವೆ.',
    },
  ],
};

const HI_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'जब आप वापस लौटें',
  localOnlySummary: 'क्लाउड साइन-इन, AI अनुरोध और रूम्स वैकल्पिक हैं। स्थानीय पठन और सहेजा गया दोहराव ऑफ़लाइन चलता है।',
  items: [
    {
      id: 'due-review',
      title: 'बाकी दोहराव ऑफ़लाइन जाँचें',
      body: 'जब कोई सहेजा हुआ दोहराव कार्ड बाकी हो तो आज खोलें। उत्तर देखने से पहले खुद प्रयास करें, ज़रूरत पड़ने पर स्रोत पंक्ति पर लौटें और अगली तिथि देखें।',
      optionalNote: 'स्थानीय रूप से सहेजा गया — दोहराव के दौरान कोई स्वतः AI कॉल नहीं।',
    },
    {
      id: 'optional-room-preview',
      title: 'रूम देखें (वैकल्पिक)',
      body: 'यदि आप बाद में साथियों के साथ चर्चा चाहें, तो रूम्स खोलकर निजी उपनाम के साथ उपयुक्त स्थान और उनके नियम पहले देखें।',
      optionalNote: 'पूरी तरह वैकल्पिक — आपकी निजी किताबें, अंश और स्कोर अलग रहते हैं।',
    },
  ],
};

export const TOUR_REPLAY_EXTENSIONS: Partial<Record<InterfaceLocale, TourReplayExtensionsCopy>> &
  Record<'en' | 'kn' | 'hi', TourReplayExtensionsCopy> = {
  en: EN_REPLAY_EXTENSIONS,
  kn: KN_REPLAY_EXTENSIONS,
  hi: HI_REPLAY_EXTENSIONS,
};

export function getTourReplayExtensions(language?: string | null): TourReplayExtensionsCopy {
  return TOUR_REPLAY_EXTENSIONS[normalizeLocale(language)] ?? EN_REPLAY_EXTENSIONS;
}

export function buildLocalOnlyReplayNote(language?: string | null): string {
  return getTourReplayExtensions(language).localOnlySummary;
}
