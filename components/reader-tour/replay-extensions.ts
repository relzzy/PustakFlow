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

const BN_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'আপনি যখন ফিরে আসবেন',
  localOnlySummary:
    'ক্লাউড সাইন-ইন, AI অনুরোধ এবং রুম ঐচ্ছিক। স্থানীয় পড়া ও সংরক্ষিত রিভিশন অফলাইনে কাজ করে।',
  items: [
    {
      id: 'due-review',
      title: 'বাকি রিভিশন অফলাইনে দেখুন',
      body: 'কোনো সংরক্ষিত রিভিশন কার্ড বাকি থাকলে আজ খুলুন। উত্তর দেখার আগে নিজে চেষ্টা করুন, সন্দেহ থাকলে মূল লাইনে ফিরে যান এবং পরের তারিখ দেখুন।',
      optionalNote: 'স্থানীয়ভাবে সংরক্ষিত — রিভিশনের সময় কোনো স্বয়ংক্রিয় পেইড AI কল হয় না।',
    },
    {
      id: 'optional-room-preview',
      title: 'একটি রুম ঘুরে দেখুন (ঐচ্ছিক)',
      body: 'পরে সহপাঠীদের সাথে আলোচনা চাইলে রুম খুলে ব্যক্তিগত ছদ্মনামে যোগ্য স্থান ও নিয়মাবলি আগে দেখে নিন।',
      optionalNote: 'সম্পূর্ণ ঐচ্ছিক — আপনার ব্যক্তিগত বই, অংশ এবং স্কোর আলাদা থাকে।',
    },
  ],
};

const TA_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'நீங்கள் திரும்பி வரும்போது',
  localOnlySummary:
    'கிளவுட் உள்நுழைவு, AI கோரிக்கைகள் மற்றும் அறைகள் விருப்பத்திற்குரியவை. உள்ளூர் வாசிப்பும் சேமித்த மீளாய்வும் ஆஃப்லைனில் இயங்கும்.',
  items: [
    {
      id: 'due-review',
      title: 'நிலுவையிலுள்ள மீளாய்வை ஆஃப்லைனில் சரிபார்க்கவும்',
      body: 'சேமித்த நினைவு அட்டை நிலுவையிலிருக்கும்போது இன்று திறக்கவும். விடையைக் காணும் முன் முயற்சிக்கவும், சந்தேகம் இருந்தால் மூல வரிக்குச் செல்லவும், அடுத்த தேதியைப் பார்க்கவும்.',
      optionalNote: 'உள்ளூரில் சேமிக்கப்பட்டது — மீளாய்வின்போது தானியங்கி கட்டண AI அழைப்புகள் இல்லை.',
    },
    {
      id: 'optional-room-preview',
      title: 'ஓர் அறையை முன்னோட்டமிடுங்கள் (விருப்பத்திற்குரியது)',
      body: 'பின்னர் சக மாணவர்களுடன் உரையாட விரும்பினால், அறைகளைத் திறந்து தனிப்பட்ட புனைபெயருடன் தகுதியான இடங்களையும் விதிகளையும் பார்த்துவிட்டு இணையலாம்.',
      optionalNote: 'முழுவதும் விருப்பத்திற்குரியது — உங்கள் தனிப்பட்ட புத்தகங்கள், பகுதிகள் மற்றும் மதிப்பெண்கள் தனித்தனியாகவே இருக்கும்.',
    },
  ],
};

const TE_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'మీరు తిరిగి వచ్చినప్పుడు',
  localOnlySummary:
    'క్లౌడ్ సైన్-ఇన్, AI అభ్యర్థనలు మరియు గదులు ఐచ్ఛికం. స్థానిక పఠనం మరియు సేవ్ చేసిన పునశ్చరణ ఆఫ్‌లైన్‌లో పనిచేస్తాయి.',
  items: [
    {
      id: 'due-review',
      title: 'పెండింగ్ పునశ్చరణను ఆఫ్‌లైన్‌లో చూడండి',
      body: 'సేవ్ చేసిన రీకాల్ కార్డ్ పెండింగ్‌లో ఉన్నప్పుడు ఈరోజు తెరవండి. సమాధానం చూడకముందే ప్రయత్నించండి, సందేహం ఉంటే మూల వాక్యానికి వెళ్ళి, తదుపరి తేదీని చూడండి.',
      optionalNote: 'స్థానికంగా సేవ్ చేయబడింది — పునశ్చరణ సమయంలో ఆటోమేటిక్ చెల్లింపు AI కాల్స్ ఉండవు.',
    },
    {
      id: 'optional-room-preview',
      title: 'ఒక గదిని ప్రివ్యూ చేయండి (ఐచ్ఛికం)',
      body: 'తరువాత సహ విద్యార్థులతో చర్చించాలనుకుంటే, గదులను తెరిచి ప్రైవేట్ మారుపేరుతో అర్హత ఉన్న స్థలాలు మరియు నియమాలను ముందే పరిశీలించండి.',
      optionalNote: 'పూర్తిగా ఐచ్ఛికం — మీ వ్యక్తిగత పుస్తకాలు, భాగాలు మరియు స్కోర్లు వేరుగా ఉంటాయి.',
    },
  ],
};

const ML_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'നിങ്ങൾ തിരികെ വരുമ്പോൾ',
  localOnlySummary:
    'ക്ലൗഡ് സൈൻ-ഇൻ, AI അഭ്യർത്ഥനകൾ, റൂമുകൾ എന്നിവ ഐച്ഛികമാണ്. പ്രാദേശിക വായനയും സേവ് ചെയ്ത റിവ്യൂവും ഓഫ്‌ലൈനായി പ്രവർത്തിക്കും.',
  items: [
    {
      id: 'due-review',
      title: 'ബാക്കിയുള്ള റിവ്യൂ ഓഫ്‌ലൈനായി പരിശോധിക്കുക',
      body: 'സേവ് ചെയ്ത ഓർമ്മപ്പെടുത്തൽ കാർഡ് ബാക്കിയുള്ളപ്പോൾ ഇന്ന് തുറക്കുക. ഉത്തരം കാണുന്നതിന് മുമ്പ് ശ്രമിക്കുക, സംശയമുണ്ടെങ്കിൽ മൂല വരിയിലേക്ക് മടങ്ങുക, അടുത്ത തീയതി കാണുക.',
      optionalNote: 'പ്രാദേശികമായി സേവ് ചെയ്തത് — റിവ്യൂ സമയത്ത് ഓട്ടോമാറ്റിക് പണമടച്ച AI കോളുകൾ ഇല്ല.',
    },
    {
      id: 'optional-room-preview',
      title: 'ഒരു റൂം പ്രിവ്യൂ ചെയ്യുക (ഐച്ഛികം)',
      body: 'പിന്നീട് സഹപാഠികളുമായി ചർച്ച വേണമെങ്കിൽ, റൂമുകൾ തുറന്ന് സ്വകാര്യ തൂലികാനാമത്തിൽ യോഗ്യമായ ഇടങ്ങളും നിയമങ്ങളും ആദ്യം കാണാം.',
      optionalNote: 'പൂർണ്ണമായും ഐച്ഛികം — നിങ്ങളുടെ സ്വകാര്യ പുസ്തകങ്ങളും ഭാഗങ്ങളും സ്കോറുകളും വേറിട്ട് നിൽക്കും.',
    },
  ],
};

const MR_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'तुम्ही परत याल तेव्हा',
  localOnlySummary:
    'क्लाउड साइन-इन, AI विनंत्या आणि रूम्स ऐच्छिक आहेत. स्थानिक वाचन आणि जतन केलेली उजळणी ऑफलाइन चालते.',
  items: [
    {
      id: 'due-review',
      title: 'बाकी उजळणी ऑफलाइन तपासा',
      body: 'जतन केलेले उजळणी कार्ड बाकी असल्यास आज उघडा. उत्तर पाहण्यापूर्वी स्वतः प्रयत्न करा, शंका असल्यास मूळ ओळीवर जा आणि पुढची तारीख पहा.',
      optionalNote: 'स्थानिकरीत्या जतन केलेले — उजळणीदरम्यान कोणतेही स्वयंचलित सशुल्क AI कॉल होत नाहीत.',
    },
    {
      id: 'optional-room-preview',
      title: 'एखादी रूम पहा (ऐच्छिक)',
      body: 'नंतर इतरांशी चर्चा हवी असल्यास, रूम्स उघडून खाजगी टोपणनावासह पात्र जागा आणि त्यांचे नियम सामील होण्यापूर्वी पहा.',
      optionalNote: 'पूर्णपणे ऐच्छिक — तुमची खाजगी पुस्तके, उतारे आणि गुण वेगळेच राहतात.',
    },
  ],
};

const GU_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'તમે પાછા આવો ત્યારે',
  localOnlySummary:
    'ક્લાઉડ સાઇન-ઇન, AI વિનંતીઓ અને રૂમ્સ વૈકલ્પિક છે. સ્થાનિક વાંચન અને સાચવેલું પુનરાવર્તન ઑફલાઇન ચાલે છે.',
  items: [
    {
      id: 'due-review',
      title: 'બાકી પુનરાવર્તન ઑફલાઇન ચકાસો',
      body: 'સાચવેલું પુનરાવર્તન કાર્ડ બાકી હોય ત્યારે આજે ખોલો. જવાબ જોતા પહેલાં પ્રયાસ કરો, શંકા હોય તો મૂળ લીટી પર પાછા જાઓ અને આગલી તારીખ જુઓ.',
      optionalNote: 'સ્થાનિક રીતે સાચવેલું — પુનરાવર્તન દરમિયાન કોઈ આપમેળે ચૂકવણીવાળા AI કૉલ થતા નથી.',
    },
    {
      id: 'optional-room-preview',
      title: 'એક રૂમ પૂર્વદર્શન કરો (વૈકલ્પિક)',
      body: 'પછી સાથીઓ સાથે ચર્ચા કરવી હોય તો, રૂમ્સ ખોલીને ખાનગી ઉપનામ સાથે યોગ્ય જગ્યાઓ અને તેમના નિયમો જોડાતા પહેલાં જોઈ લો.',
      optionalNote: 'સંપૂર્ણ વૈકલ્પિક — તમારાં ખાનગી પુસ્તકો, ફકરા અને સ્કોર અલગ રહે છે.',
    },
  ],
};

const PA_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'ਜਦੋਂ ਤੁਸੀਂ ਵਾਪਸ ਆਉਂਦੇ ਹੋ',
  localOnlySummary:
    'ਕਲਾਊਡ ਸਾਈਨ-ਇਨ, AI ਬੇਨਤੀਆਂ ਅਤੇ ਰੂਮ ਚੋਣਵੇਂ ਹਨ। ਸਥਾਨਕ ਪੜ੍ਹਾਈ ਅਤੇ ਸੁਰੱਖਿਅਤ ਦੁਹਰਾਈ ਆਫ਼ਲਾਈਨ ਚੱਲਦੀ ਹੈ।',
  items: [
    {
      id: 'due-review',
      title: 'ਬਾਕੀ ਦੁਹਰਾਈ ਆਫ਼ਲਾਈਨ ਜਾਂਚੋ',
      body: 'ਜਦੋਂ ਕੋਈ ਸੰਭਾਲਿਆ ਹੋਇਆ ਦੁਹਰਾਈ ਕਾਰਡ ਬਾਕੀ ਹੋਵੇ ਤਾਂ ਅੱਜ ਖੋਲ੍ਹੋ। ਜਵਾਬ ਦੇਖਣ ਤੋਂ ਪਹਿਲਾਂ ਆਪ ਕੋਸ਼ਿਸ਼ ਕਰੋ, ਸ਼ੱਕ ਹੋਣ ਤੇ ਮੂਲ ਲਾਈਨ ਉੱਤੇ ਵਾਪਸ ਜਾਓ ਅਤੇ ਅਗਲੀ ਤਾਰੀਖ ਦੇਖੋ।',
      optionalNote: 'ਸਥਾਨਕ ਤੌਰ ਤੇ ਸੰਭਾਲਿਆ ਗਿਆ — ਦੁਹਰਾਈ ਦੌਰਾਨ ਕੋਈ ਆਪਣੇ-ਆਪ ਭੁਗਤਾਨ ਵਾਲੀ AI ਕਾਲ ਨਹੀਂ ਹੁੰਦੀ।',
    },
    {
      id: 'optional-room-preview',
      title: 'ਇੱਕ ਰੂਮ ਦੀ ਝਲਕ ਦੇਖੋ (ਚੋਣਵਾਂ)',
      body: 'ਜੇ ਬਾਅਦ ਵਿੱਚ ਸਾਥੀਆਂ ਨਾਲ ਚਰਚਾ ਕਰਨੀ ਹੋਵੇ ਤਾਂ ਰੂਮ ਖੋਲ੍ਹ ਕੇ ਨਿੱਜੀ ਉਪਨਾਮ ਨਾਲ ਯੋਗ ਥਾਵਾਂ ਅਤੇ ਉਨ੍ਹਾਂ ਦੇ ਨਿਯਮ ਸ਼ਾਮਲ ਹੋਣ ਤੋਂ ਪਹਿਲਾਂ ਦੇਖੋ।',
      optionalNote: 'ਪੂਰੀ ਤਰ੍ਹਾਂ ਚੋਣਵਾਂ — ਤੁਹਾਡੀਆਂ ਨਿੱਜੀ ਕਿਤਾਬਾਂ, ਹਿੱਸੇ ਅਤੇ ਅੰਕ ਵੱਖਰੇ ਰਹਿੰਦੇ ਹਨ।',
    },
  ],
};

const OD_REPLAY_EXTENSIONS: TourReplayExtensionsCopy = {
  heading: 'ଆପଣ ଯେତେବେଳେ ଫେରିବେ',
  localOnlySummary:
    'କ୍ଲାଉଡ୍ ସାଇନ୍-ଇନ୍, AI ଅନୁରୋଧ ଏବଂ ରୁମ୍ ଇଚ୍ଛାଧୀନ। ସ୍ଥାନୀୟ ପଠନ ଓ ସଂରକ୍ଷିତ ପୁନରାବୃତ୍ତି ଅଫ୍‌ଲାଇନ୍ କାମ କରେ।',
  items: [
    {
      id: 'due-review',
      title: 'ବାକି ପୁନରାବୃତ୍ତି ଅଫ୍‌ଲାଇନ୍ ଯାଞ୍ଚ କରନ୍ତୁ',
      body: 'ସଂରକ୍ଷିତ ରିକଲ୍ କାର୍ଡ ବାକି ଥିଲେ ଆଜି ଖୋଲନ୍ତୁ। ଉତ୍ତର ଦେଖିବା ଆଗରୁ ଚେଷ୍ଟା କରନ୍ତୁ, ସନ୍ଦେହ ଥିଲେ ମୂଳ ଧାଡ଼ିକୁ ଫେରନ୍ତୁ ଏବଂ ପରବର୍ତ୍ତୀ ତାରିଖ ଦେଖନ୍ତୁ।',
      optionalNote: 'ସ୍ଥାନୀୟ ଭାବରେ ସଂରକ୍ଷିତ — ପୁନରାବୃତ୍ତି ବେଳେ କୌଣସି ସ୍ୱୟଂଚାଳିତ ଦେୟଯୁକ୍ତ AI କଲ୍ ହୁଏ ନାହିଁ।',
    },
    {
      id: 'optional-room-preview',
      title: 'ଗୋଟିଏ ରୁମ୍ ଦେଖନ୍ତୁ (ଇଚ୍ଛାଧୀନ)',
      body: 'ପରେ ସାଥୀମାନଙ୍କ ସହ ଆଲୋଚନା ଚାହିଁଲେ, ରୁମ୍ ଖୋଲି ବ୍ୟକ୍ତିଗତ ଛଦ୍ମନାମ ସହ ଯୋଗ୍ୟ ସ୍ଥାନ ଏବଂ ନିୟମଗୁଡ଼ିକ ଯୋଗ ଦେବା ଆଗରୁ ଦେଖିନିଅନ୍ତୁ।',
      optionalNote: 'ସମ୍ପୂର୍ଣ୍ଣ ଇଚ୍ଛାଧୀନ — ଆପଣଙ୍କ ବ୍ୟକ୍ତିଗତ ବହି, ଅଂଶ ଓ ସ୍କୋର୍ ଅଲଗା ରହେ।',
    },
  ],
};

export const TOUR_REPLAY_EXTENSIONS: Record<InterfaceLocale, TourReplayExtensionsCopy> = {
  en: EN_REPLAY_EXTENSIONS,
  hi: HI_REPLAY_EXTENSIONS,
  bn: BN_REPLAY_EXTENSIONS,
  ta: TA_REPLAY_EXTENSIONS,
  te: TE_REPLAY_EXTENSIONS,
  kn: KN_REPLAY_EXTENSIONS,
  ml: ML_REPLAY_EXTENSIONS,
  mr: MR_REPLAY_EXTENSIONS,
  gu: GU_REPLAY_EXTENSIONS,
  pa: PA_REPLAY_EXTENSIONS,
  od: OD_REPLAY_EXTENSIONS,
};

export function getTourReplayExtensions(language?: string | null): TourReplayExtensionsCopy {
  return TOUR_REPLAY_EXTENSIONS[normalizeLocale(language)] ?? EN_REPLAY_EXTENSIONS;
}

export function buildLocalOnlyReplayNote(language?: string | null): string {
  return getTourReplayExtensions(language).localOnlySummary;
}
