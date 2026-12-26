import type { TourLanguage, TourStepId } from './steps';

export type TourStepCopy = {
  title: string;
  body: string;
  fallback: string;
  localFinishHint?: string;
};

export type TourLocaleCopy = {
  regionLabel: string;
  progressLabel: (current: number, total: number) => string;
  steps: Record<TourStepId, TourStepCopy>;
  skippedTitle: string;
  skippedBody: string;
  actions: {
    back: string;
    skip: string;
    replay: string;
    localBookmark: string;
  };
};

const EN_COPY: TourLocaleCopy = {
  regionLabel: 'Reader tutorial',
  progressLabel: (current, total) => `Step ${current} of ${total}`,
  steps: {
    import: {
      title: 'Open something you want to read',
      body: 'Add a PDF, a text file, or pasted notes from your Library. Everything stays in this browser.',
      fallback: 'Use Add document on the Library page when you are ready.',
    },
    select: {
      title: 'Choose a passage',
      body: 'Highlight two or three sentences, or open Study → Choose paragraphs if dragging feels awkward.',
      fallback: 'Open the Study control in the reader toolbar to pick numbered paragraphs.',
      localFinishHint: 'Prefer not to use cloud AI? Bookmark your place instead to finish locally.',
    },
    preview: {
      title: 'Check the preview before sending',
      body: 'Open Diagram and read the exact excerpt shown. Selecting text alone never sends anything.',
      fallback: 'Switch to the Visual lesson tab inside Study to inspect the passage preview.',
      localFinishHint: 'You can decline cloud processing and bookmark this page to keep reading locally.',
    },
    source: {
      title: 'Jump back to the source line',
      body: 'Select a step in your lesson or diagram, then choose Show source to verify the exact line in your text.',
      fallback: 'Look for Show source inside the Study panel after a lesson or explanation loads.',
      localFinishHint: 'Skip AI checks anytime and bookmark your place locally.',
    },
    quiz: {
      title: 'Try one check question',
      body: 'Answer one question in Quiz to spot real misunderstandings, or place a bookmark to finish offline.',
      fallback: 'Open the Quiz tab inside Study whenever you are ready to practise.',
      localFinishHint: 'Bookmark this place if you want to finish without taking a quiz.',
    },
    complete: {
      title: 'You are ready to read',
      body: 'Your reading stays local and under your control. Replay this quick guide anytime.',
      fallback: 'Replay this guide anytime from Help or Profile.',
    },
  },
  skippedTitle: 'Tutorial paused',
  skippedBody: 'Read at your own pace. Replay the walkthrough whenever you want a quick reminder.',
  actions: {
    back: 'Back',
    skip: 'Skip',
    replay: 'Replay guide',
    localBookmark: 'Finish with bookmark',
  },
};

const KN_COPY: TourLocaleCopy = {
  regionLabel: 'ಓದುಗ ಮಾರ್ಗದರ್ಶಿ',
  progressLabel: (current, total) => `ಹಂತ ${current} / ${total}`,
  steps: {
    import: {
      title: 'ನೀವು ಓದಲು ಬಯಸುವದನ್ನು ತೆರೆಯಿರಿ',
      body: 'ಲೈಬ್ರರಿಯಿಂದ PDF, ಪಠ್ಯ ಫೈಲ್ ಅಥವಾ ಅಂಟಿಸಿದ ಟಿಪ್ಪಣಿಗಳನ್ನು ಸೇರಿಸಿ. ಎಲ್ಲವೂ ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿಯೇ ಇರುತ್ತದೆ.',
      fallback: 'ಸಿದ್ಧವಾದಾಗ ಲೈಬ್ರರಿಯಲ್ಲಿ “Add document” ಬಳಸಿ.',
    },
    select: {
      title: 'ಒಂದು ಭಾಗವನ್ನು ಆಯ್ಕೆಮಾಡಿ',
      body: 'ಎರಡು-ಮೂರು ವಾಕ್ಯಗಳನ್ನು ಆಯ್ಕೆಮಾಡಿ, ಅಥವಾ Study → Choose paragraphs ಬಳಸಿ.',
      fallback: 'ಸಂಖ್ಯೆಯ ಪ್ಯಾರಾಗಳನ್ನು ಆರಿಸಲು ರೀಡರ್ ಟೂಲ್‌ಬಾರ್‌ನಲ್ಲಿರುವ Study ತೆರೆಯಿರಿ.',
      localFinishHint: 'ಕ್ಲೌಡ್ AI ಬೇಡವೇ? ಸ್ಥಳೀಯವಾಗಿ ಮುಗಿಸಲು ಬುಕ್‌ಮಾರ್ಕ್ ಇರಿಸಿ.',
    },
    preview: {
      title: 'ಕಳುಹಿಸುವ ಮೊದಲು ಪೂರ್ವವೀಕ್ಷಣೆ ಪರಿಶೀಲಿಸಿ',
      body: 'Diagram ತೆರೆದು ತೋರಿಸುವ ನಿಖರವಾದ ಪಠ್ಯವನ್ನು ಪರಿಶೀಲಿಸಿ. ಆಯ್ಕೆ ಮಾಡುವುದರಿಂದಲೇ ಏನೂ ಕಳುಹಿಸಲ್ಪಡುವುದಿಲ್ಲ.',
      fallback: 'ಪೂರ್ವವೀಕ್ಷಣೆ ನೋಡಲು Study ಒಳಗಿನ Visual lesson ಟ್ಯಾಬ್ ತೆರೆಯಿರಿ.',
      localFinishHint: 'ಕ್ಲೌಡ್ ಪ್ರಕ್ರಿಯೆಯನ್ನು ನಿರಾಕರಿಸಿ ಸ್ಥಳೀಯವಾಗಿ ಓದಲು ಬುಕ್‌ಮಾರ್ಕ್ ಬಳಸಿ.',
    },
    source: {
      title: 'ಮೂಲ ಸಾಲಿಗೆ ಹಿಂತಿರುಗಿ ನೋಡಿ',
      body: 'ಪಾಠ ಅಥವಾ ನಕ್ಷೆಯ ಹಂತವನ್ನು ಆರಿಸಿ, Show source ಒತ್ತಿ ನಿಖರವಾದ ಮೂಲ ಸಾಲನ್ನು ಪರಿಶೀಲಿಸಿ.',
      fallback: 'ಪಾಠ ಅಥವಾ ವಿವರಣೆ ತೆರೆದ ನಂತರ Study ಪ್ಯಾನೆಲ್‌ನಲ್ಲಿ Show source ಹುಡುಕಿ.',
      localFinishHint: 'ಯಾವಾಗ ಬೇಕಾದರೂ AI ಪರಿಶೀಲನೆ ಬಿಟ್ಟು ಬುಕ್‌ಮಾರ್ಕ್‌ನೊಂದಿಗೆ ಮುಗಿಸಿ.',
    },
    quiz: {
      title: 'ಒಂದು ಪ್ರಶ್ನೆಯನ್ನು ಪ್ರಯತ್ನಿಸಿ',
      body: 'ಅರಿವು ಪರಿಶೀಲಿಸಲು Quiz ನಲ್ಲಿ ಒಂದು ಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಿ, ಅಥವಾ ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಮುಗಿಸಲು ಬುಕ್‌ಮಾರ್ಕ್ ಇರಿಸಿ.',
      fallback: 'ಅಭ್ಯಾಸಕ್ಕೆ ಸಿದ್ಧವಾದಾಗ Study ಒಳಗಿನ Quiz ಟ್ಯಾಬ್ ತೆರೆಯಿರಿ.',
      localFinishHint: 'ಕ್ವಿಜ್ ಇಲ್ಲದೆ ಮುಗಿಸಲು ಬುಕ್‌ಮಾರ್ಕ್ ಇರಿಸಿ.',
    },
    complete: {
      title: 'ನೀವು ಓದಲು ಸಿದ್ಧರಾಗಿದ್ದೀರಿ',
      body: 'ನಿಮ್ಮ ಓದುವಿಕೆ ಸ್ಥಳೀಯವಾಗಿಯೇ ಇರುತ್ತದೆ. ಈ ಮಾರ್ಗದರ್ಶಿಯನ್ನು ಯಾವಾಗ ಬೇಕಾದರೂ ಮತ್ತೆ ನೋಡಬಹುದು.',
      fallback: 'Help ಅಥವಾ Profile ನಿಂದ ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಿ.',
    },
  },
  skippedTitle: 'ಮಾರ್ಗದರ್ಶಿ ವಿರಾಮದಲ್ಲಿದೆ',
  skippedBody: 'ನಿಮ್ಮ ವೇಗದಲ್ಲಿ ಓದಿ. ಬೇಕಾದಾಗ ಮಾರ್ಗದರ್ಶಿಯನ್ನು ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಿ.',
  actions: {
    back: 'ಹಿಂದೆ',
    skip: 'ಬಿಡಿ',
    replay: 'ಮತ್ತೆ ತೋರಿಸಿ',
    localBookmark: 'ಬುಕ್‌ಮಾರ್ಕ್‌ನೊಂದಿಗೆ ಮುಗಿಸಿ',
  },
};

const HI_COPY: TourLocaleCopy = {
  regionLabel: 'पाठक मार्गदर्शिका',
  progressLabel: (current, total) => `चरण ${current} / ${total}`,
  steps: {
    import: {
      title: 'जो पढ़ना चाहते हैं उसे खोलें',
      body: 'अपनी लाइब्रेरी से PDF, टेक्स्ट फ़ाइल या पेस्ट किए गए नोट्स जोड़ें। सब कुछ इसी ब्राउज़र में रहता है।',
      fallback: 'तैयार होने पर लाइब्रेरी में “Add document” का उपयोग करें।',
    },
    select: {
      title: 'एक अंश चुनें',
      body: 'दो या तीन वाक्य हाइलाइट करें, या Study → Choose paragraphs से पैराग्राफ़ चुनें।',
      fallback: 'रीडर टूलबार में Study खोलकर क्रमांकित पैराग्राफ़ चुनें।',
      localFinishHint: 'क्लाउड AI नहीं चाहते? स्थानीय रूप से पूरा करने के लिए बुकमार्क लगाएँ।',
    },
    preview: {
      title: 'भेजने से पहले प्रीव्यू जाँचें',
      body: 'Diagram खोलें और दिखाया गया सटीक अंश पढ़ें। सिर्फ़ चुनने से कुछ भी बाहर नहीं भेजा जाता।',
      fallback: 'प्रीव्यू देखने के लिए Study के अंदर Visual lesson टैब खोलें।',
      localFinishHint: 'क्लाउड प्रोसेसिंग छोड़कर बुकमार्क के साथ स्थानीय पढ़ाई जारी रखें।',
    },
    source: {
      title: 'मूल पंक्ति पर वापस जाएँ',
      body: 'पाठ या डायग्राम का कोई चरण चुनें और Show source दबाकर सटीक स्रोत पंक्ति जाँचें।',
      fallback: 'पाठ या व्याख्या खुलने पर Study पैनल में Show source देखें।',
      localFinishHint: 'कभी भी AI जाँच छोड़कर बुकमार्क से पूरा करें।',
    },
    quiz: {
      title: 'एक जाँच प्रश्न हल करें',
      body: 'समझ परखने के लिए Quiz में एक प्रश्न का उत्तर दें, या ऑफ़लाइन पूरा करने के लिए बुकमार्क लगाएँ।',
      fallback: 'अभ्यास के लिए तैयार होने पर Study में Quiz टैब खोलें।',
      localFinishHint: 'क्विज़ के बिना समाप्त करने के लिए बुकमार्क लगाएँ।',
    },
    complete: {
      title: 'आप पढ़ने के लिए तैयार हैं',
      body: 'आपका सारा पठन स्थानीय और आपके नियंत्रण में है। यह गाइड कभी भी फिर से देख सकते हैं।',
      fallback: 'Help या Profile से फिर से शुरू करें।',
    },
  },
  skippedTitle: 'मार्गदर्शिका रुकी है',
  skippedBody: 'अपनी गति से पढ़ें। जब चाहें इस गाइड को दोबारा चलाएँ।',
  actions: {
    back: 'पीछे',
    skip: 'छोड़ें',
    replay: 'फिर से चलाएँ',
    localBookmark: 'बुकमार्क से पूरा करें',
  },
};

export const TOUR_COPY: Record<TourLanguage, TourLocaleCopy> = {
  en: EN_COPY,
  kn: KN_COPY,
  hi: HI_COPY,
};

export function getTourCopy(language: TourLanguage): TourLocaleCopy {
  return TOUR_COPY[language] ?? EN_COPY;
}
