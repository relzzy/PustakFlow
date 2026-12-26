/**
 * Original synthetic Kannada and Hindi fixtures exercising combining marks,
 * matras, ottaksharas, viramas, nuktas, ZWJ/ZWNJ, and danda sentence boundaries.
 * Zero copyrighted or personal text.
 */

export const kannadaPassage = [
  'ಜಲಚಕ್ರದ ಮೂಲ ಹಂತಗಳು',
  '',
  'ಸೂರ್ಯನ ಬಿಸಿಲಿನಿಂದ ಸಮುದ್ರ ಮತ್ತು ಕೆರೆಗಳ ನೀರು ಆವಿಯಾಗಿ ಮೇಲಕ್ಕೆ ಏರುತ್ತದೆ. ಈ ಆವಿಯು ತಂಪಾದ ಗಾಳಿಯನ್ನು ಸೇರಿದಾಗ ಸಾಂದ್ರೀಕರಣ ನಡೆದು ಮೋಡಗಳು ರೂಪುಗೊಳ್ಳುತ್ತವೆ.',
  '',
  'ಮಳೆಹನಿಗಳು ಭಾರವಾದಾಗ ಅವು ಭೂಮಿಗೆ ಮಳೆಯಾಗಿ ಬೀಳುತ್ತವೆ. ಕಲ್ಲು\u200Cಬಂಡೆಗಳ ನಡುವೆ ಹರಿಯುವ ನೀರು ನದಿ\u200Dಸೇತುವೆಯ ಕೆಳಗೆ ಸಾಗಿ ಮತ್ತೆ ಸಾಗರವನ್ನು ಸೇರುತ್ತದೆ.',
  '',
  'ಉಷ್ಣತೆಯ ಪ್ರಮಾಣ, ಗಾಳಿಯ ತೇವಾಂಶಃ ಮತ್ತು ಭೂಮಿಯ ಇಳಿಜಾರು ಈ ಪ್ರಕ್ರಿಯೆಯ ವೇಗವನ್ನು ನಿರ್ಧರಿಸುತ್ತವೆ.',
].join('\n');

export const hindiPassage = [
  'प्रकाश और पौधों की वृद्धि',
  '',
  'पौधे सूर्य के प्रकाश, जल और हवा की सहायता से अपना भोजन तैयार करते हैं। पत्तियों में मौजूद हरा वर्णक ऊर्जा को अवशोषित करता है।',
  '',
  'मिट्टी की नमी, जड़ों की गहराई और मौसम का बदलाव वृद्धि को प्रभावित करते हैं। सूखे मौसम में फ़सलों और पेड़\u200Cपौधों को नियमित सिंचाई की ज़रूरत होती है॥',
  '',
  'इस प्रक्रिया में नन्हीं\u200Dसी बूँदें भी पत्तियों को ठंडा रखने में मदद करती हैं।',
].join('\n');

/**
 * Repeats a Kannada grapheme cluster unit with ottakshara + vowel sign + anusvara
 * to cross both 900-char (`paragraphChoices`) and 3,200-char (`passageFor`) limits
 * without any ASCII space.
 */
export const kannadaClusterUnit = 'ಪ್ರಕ್ರಿಯೆ'; // contains virama + ottakshara + matras
// Prefix by 1 code unit so both UTF-16 offset 900 and 3,200 land strictly inside a grapheme cluster.
export const longSpacelessKannada = 'ಅ' + kannadaClusterUnit.repeat(480); // > 4,300 UTF-16 code units

/**
 * Repeats a Hindi cluster unit with virama + conjunct + matra + chandrabindu/anusvara
 * to cross both 900-char and 3,200-char limits without any ASCII space.
 */
export const hindiClusterUnit = 'प्रक्रियाएँ'; // contains virama + matras + chandrabindu
// Prefix by 4 code units so both UTF-16 offset 900 and 3,200 land strictly inside a grapheme cluster.
export const longSpacelessHindi = 'जलवा' + hindiClusterUnit.repeat(380); // > 4,100 UTF-16 code units

/** Synthetic Indic string using ZWJ/ZWNJ right around chunk boundaries. */
export const indicWithJoinersUnit = 'ಸೂರ್ಯ\u200Dಪ್ರಕಾಶ\u200Cಬಿಂದು';
export const longSpacelessKannadaWithJoiners = indicWithJoinersUnit.repeat(240);
