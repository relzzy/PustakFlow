import type { TourCheckpoint, TourLanguage } from './steps';
import { INITIAL_TOUR_CHECKPOINT } from './steps';

export const deskSteps = ['smriti', 'today', 'plan', 'profile', 'rooms', 'library', 'add'] as const;
export type DeskStep = (typeof deskSteps)[number];
export function guideCheckpoint(step: DeskStep): TourCheckpoint {
  return { ...INITIAL_TOUR_CHECKPOINT, step: 'desk-' + step };
}
export function deskStep(checkpoint: TourCheckpoint | null): DeskStep | undefined {
  if (!checkpoint) return 'smriti';
  if (checkpoint.status !== 'active' || checkpoint.version !== INITIAL_TOUR_CHECKPOINT.version)
    return;
  return deskSteps.find((step) => checkpoint.step === 'desk-' + step);
}
export function nextDeskCheckpoint(step: DeskStep): TourCheckpoint {
  const next = deskSteps[deskSteps.indexOf(step) + 1];
  return next ? guideCheckpoint(next) : { ...INITIAL_TOUR_CHECKPOINT };
}

// A restored tab or browser Back can leave the page that contains a step.
export function availableStep(step: DeskStep, path: string): DeskStep {
  if (step === 'rooms' && path !== '/profile') return 'profile';
  if (step === 'add' && path !== '/') return 'library';
  return step;
}
type Dialogue = Record<
  DeskStep | 'select',
  readonly [title: string, line: string, action: string]
> & { skip: string; wait: string };
export const dialogue: Record<TourLanguage, Dialogue> = {
  en: {
    smriti: [
      'Hi, I’m Smriti!',
      'Ask me about your documents, even as a guest. Sign in and I can help you choose what to study next.',
      'Tap the highlighted face',
    ],
    today: [
      'One step at a time',
      'Today shows your next reading task and any review cards due. Pick up right where you left off.',
      'Open Today',
    ],
    plan: [
      'Make time for reading',
      'Choose your books, daily study time and exam date. I’ll use that same schedule when you ask what’s next.',
      'Open Study plan',
    ],
    profile: [
      'Make it yours',
      'Set your name, language and learning path here. You can also replay this tour from your profile.',
      'Open Profile',
    ],
    rooms: [
      'Learn together',
      'Rooms are group chats for people on similar tracks. Eligible members can share questions, images and PDFs. Let’s see how access works.',
      'Explore Rooms',
    ],
    library: [
      'Your own bookshelf',
      'This is where your books and notes live. Open any document to read, diagram, explain, or quiz yourself.',
      'Open Library',
    ],
    add: [
      'Let’s read!',
      'Open a PDF, a text file or paste your notes. Once you’re reading, I’ll show you how to turn a passage into a diagram.',
      'Choose Add document',
    ],
    select: [
      'Pick a passage',
      'Choose a paragraph, then preview it. You can ask for a diagram, check the source, or test yourself with a quiz.',
      'Tap Select',
    ],
    skip: 'Skip tour',
    wait: 'Finding the next step…',
  },
  hi: {
    smriti: [
      'नमस्ते, मैं स्मृति हूँ!',
      'बिना साइन इन किए भी अपने दस्तावेज़ों के बारे में पूछें। साइन इन करें तो मैं आगे क्या पढ़ना है, यह तय करने में भी मदद कर सकती हूँ।',
      'शुरू करने के लिए मेरे चेहरे पर टैप करें',
    ],
    today: [
      'आज से शुरुआत करें',
      'यहाँ आज की पढ़ाई और दोहराने वाले कार्ड देखें। जहाँ छोड़ा था वहीं से शुरू करें।',
      'Today खोलें',
    ],
    plan: [
      'पढ़ाई का समय तय करें',
      'अपनी किताबें, रोज़ का समय और परीक्षा की तारीख चुनें। मैं इसी योजना के हिसाब से आपकी मदद करूँगी।',
      'Study plan खोलें',
    ],
    profile: [
      'अपनी पसंद चुनें',
      'यहाँ नाम, भाषा और पढ़ाई का विषय चुनें। इसी जगह से यह टूर दोबारा शुरू कर सकते हैं।',
      'Profile खोलें',
    ],
    rooms: [
      'साथ मिलकर सीखें',
      'Rooms में समान विषय पढ़ने वाले लोग चर्चा कर सकते हैं। पात्र सदस्य सवाल, चित्र और PDF साझा कर सकते हैं।',
      'Rooms देखें',
    ],
    library: [
      'आपकी लाइब्रेरी',
      'यहाँ आपकी किताबें और नोट्स रहते हैं। किसी भी दस्तावेज़ को खोलकर पढ़ें, आरेख बनाएँ या क्विज़ हल करें।',
      'Library खोलें',
    ],
    add: [
      'आइए पढ़ें!',
      'PDF या टेक्स्ट फ़ाइल खोलें या नोट्स पेस्ट करें। फिर मैं आपको एक अंश से आरेख बनाना दिखाऊँगी।',
      'Add document चुनें',
    ],
    select: [
      'एक अंश चुनें',
      'अनुच्छेद चुनकर पहले उसे देख लें। फिर आरेख बनवाएँ, स्रोत जाँचें या क्विज़ हल करें।',
      'Select चुनें',
    ],
    skip: 'टूर छोड़ें',
    wait: 'अगला कदम ढूँढ रही हूँ…',
  },
  kn: {
    smriti: [
      'ನಮಸ್ಕಾರ, ನಾನು ಸ್ಮೃತಿ!',
      'ಸೈನ್ ಇನ್ ಮಾಡದೆಯೂ ನಿಮ್ಮ ದಾಖಲೆಗಳ ಬಗ್ಗೆ ಕೇಳಿ. ಸೈನ್ ಇನ್ ಮಾಡಿದರೆ ಮುಂದೆ ಏನು ಓದಬೇಕೆಂದು ನಿರ್ಧರಿಸಲು ಸಹಾಯ ಮಾಡುತ್ತೇನೆ.',
      'ಆರಂಭಿಸಲು ನನ್ನ ಮುಖವನ್ನು ಒತ್ತಿ',
    ],
    today: [
      'ಇಂದಿನಿಂದ ಆರಂಭಿಸೋಣ',
      'ಇಂದಿನ ಓದು ಮತ್ತು ಪುನರಾವರ್ತನೆಯ ಕಾರ್ಡ್‌ಗಳನ್ನು ಇಲ್ಲಿ ನೋಡಿ. ನಿಲ್ಲಿಸಿದ ಸ್ಥಳದಿಂದ ಮುಂದುವರಿಸಿ.',
      'Today ತೆರೆಯಿರಿ',
    ],
    plan: [
      'ಓದಿಗೆ ಸಮಯ ನಿಗದಿಪಡಿಸಿ',
      'ಪುಸ್ತಕಗಳು, ದಿನದ ಓದಿನ ಸಮಯ ಮತ್ತು ಪರೀಕ್ಷೆಯ ದಿನಾಂಕವನ್ನು ಆಯ್ಕೆಮಾಡಿ. ನಾನು ಇದೇ ಯೋಜನೆಯನ್ನು ಬಳಸುತ್ತೇನೆ.',
      'Study plan ತೆರೆಯಿರಿ',
    ],
    profile: [
      'ನಿಮ್ಮ ಆಯ್ಕೆಗಳು',
      'ಹೆಸರು, ಭಾಷೆ ಮತ್ತು ಕಲಿಕೆಯ ಮಾರ್ಗ ಆಯ್ಕೆಮಾಡಿ. ಈ ಪರಿಚಯವನ್ನು ಇಲ್ಲಿಂದ ಮತ್ತೆ ನೋಡಬಹುದು.',
      'Profile ತೆರೆಯಿರಿ',
    ],
    rooms: [
      'ಒಟ್ಟಿಗೆ ಕಲಿಯೋಣ',
      'Rooms ನಲ್ಲಿ ಒಂದೇ ವಿಷಯ ಕಲಿಯುವವರು ಚರ್ಚಿಸಬಹುದು. ಅರ್ಹ ಸದಸ್ಯರು ಪ್ರಶ್ನೆಗಳು, ಚಿತ್ರಗಳು ಮತ್ತು PDF ಹಂಚಿಕೊಳ್ಳಬಹುದು.',
      'Rooms ನೋಡಿ',
    ],
    library: [
      'ನಿಮ್ಮ ಗ್ರಂಥಾಲಯ',
      'ನಿಮ್ಮ ಪುಸ್ತಕಗಳು ಮತ್ತು ಟಿಪ್ಪಣಿಗಳು ಇಲ್ಲಿವೆ. ಓದಲು, ರೇಖಾಚಿತ್ರ ರಚಿಸಲು ಅಥವಾ ರಸಪ್ರಶ್ನೆಗೆ ಯಾವುದೇ ದಾಖಲೆ ತೆರೆಯಿರಿ.',
      'Library ತೆರೆಯಿರಿ',
    ],
    add: [
      'ಓದೋಣ ಬನ್ನಿ!',
      'PDF ಅಥವಾ ಪಠ್ಯ ಕಡತ ತೆರೆಯಿರಿ ಅಥವಾ ಟಿಪ್ಪಣಿಗಳನ್ನು ಅಂಟಿಸಿ. ನಂತರ ಪಠ್ಯದಿಂದ ರೇಖಾಚಿತ್ರ ರಚಿಸುವುದು ಹೇಗೆಂದು ತೋರಿಸುತ್ತೇನೆ.',
      'Add document ಆಯ್ಕೆಮಾಡಿ',
    ],
    select: [
      'ಒಂದು ಭಾಗ ಆಯ್ಕೆಮಾಡಿ',
      'ಪ್ಯಾರಾ ಆರಿಸಿ ಮೊದಲು ಪರಿಶೀಲಿಸಿ. ನಂತರ ಚಿತ್ರ ರಚಿಸಿ, ಮೂಲ ನೋಡಿ ಅಥವಾ ರಸಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಿ.',
      'Select ಒತ್ತಿ',
    ],
    skip: 'ಪರಿಚಯ ಬಿಡಿ',
    wait: 'ಮುಂದಿನ ಹಂತ ಹುಡುಕುತ್ತಿದ್ದೇನೆ…',
  },
};
