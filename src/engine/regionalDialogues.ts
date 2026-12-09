import {
  RadioCharacter,
  ResolvedLanguage,
  SignalAspect,
  WeatherCondition,
} from './types';
import { getLocalizedCharacterLabel } from './languageConfig';

export interface DialogueTemplateContext {
  speaker: RadioCharacter;
  eventType: string;
  language: ResolvedLanguage;
  stationName: string;
  stationCode: string;
  trainNumber?: string;
  trainName?: string;
  platformName?: string;
  signalName?: string;
  signalAspect?: SignalAspect;
  weather?: WeatherCondition;
  delayMinutes?: number;
  speedLimitKmh?: number;
  extraContext?: string;
}

export interface AnnouncementTemplateContext {
  eventType: 'ARRIVING' | 'DELAYED' | 'DEPARTING' | 'PLATFORM_CHANGE' | 'EMERGENCY';
  language: ResolvedLanguage;
  stationName: string;
  stationCode: string;
  trainNumber: string;
  trainName: string;
  platformNumber?: number;
  delayMinutes?: number;
  origin?: string;
  destination?: string;
  extraContext?: string;
}

function extractNumber(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const m = raw.match(/\d+/);
  return m ? m[0] : fallback;
}

const ASPECT_WORDS: Record<ResolvedLanguage, Record<SignalAspect, string>> = {
  Telugu: { RED: 'ఎరుపు', YELLOW: 'పసుపు', GREEN: 'ఆకుపచ్చ' },
  Hindi: { RED: 'लाल', YELLOW: 'पीला', GREEN: 'हरा' },
  Tamil: { RED: 'சிவப்பு', YELLOW: 'மஞ்சள்', GREEN: 'பச்சை' },
  Kannada: { RED: 'ಕೆಂಪು', YELLOW: 'ಹಳದಿ', GREEN: 'ಹಸಿರು' },
  Malayalam: { RED: 'ചുവപ്പ്', YELLOW: 'മഞ്ഞ', GREEN: 'പച്ച' },
  Marathi: { RED: 'लाल', YELLOW: 'पिवळा', GREEN: 'हिरवा' },
  Bengali: { RED: 'লাল', YELLOW: 'হলুদ', GREEN: 'সবুজ' },
  Gujarati: { RED: 'લાલ', YELLOW: 'પીળો', GREEN: 'લીલો' },
  Punjabi: { RED: 'ਲਾਲ', YELLOW: 'ਪੀਲਾ', GREEN: 'ਹਰਾ' },
  Odia: { RED: 'ଲାଲ୍', YELLOW: 'ହଳଦିଆ', GREEN: 'ସବୁଜ' },
  Assamese: { RED: 'ৰঙা', YELLOW: 'হালধীয়া', GREEN: 'সেউজীয়া' },
  Urdu: { RED: 'سرخ', YELLOW: 'پیلا', GREEN: 'سبز' },
  English: { RED: 'RED', YELLOW: 'YELLOW', GREEN: 'GREEN' },
};

interface LanguagePhraseSet {
  trainApproaching: (num: string) => string;
  platformConfirmation: (num: string, pf: string) => string;
  routeAccepted: (num: string, pf: string) => string;
  routeRejected: (num: string) => string;
  signalCleared: (num: string, sigNo: string, aspect: string) => string;
  readyForDeparture: (num: string, pf: string) => string;
  departureClearance: (num: string, pf: string) => string;
  trainDelayed: (num: string, delay: string) => string;
  trackObstruction: (pf: string) => string;
  signalFault: (sigNo: string) => string;
  speedRestriction: (num: string, spd: string) => string;
  trainCleared: (num: string) => string;
  safetyBlocked: (sigNo: string) => string;
  defaultStatus: (roleLabel: string) => string;
  paArriving: (num: string) => string;
  paDelayed: (num: string, delay: string) => string;
  paDeparting: (num: string, pf: string) => string;
  paPlatformChange: (num: string, pf: string) => string;
  paEmergency: () => string;
}

const PHRASES: Record<ResolvedLanguage, LanguagePhraseSet> = {
  Telugu: {
    trainApproaching: (num) =>
      `స్టేషన్ మాస్టర్, రైలు నంబర్ ${num} స్టేషన్ బాహ్య హోమ్ సిగ్నల్ వద్దకు చేరుకుంటోంది.`,
    platformConfirmation: (num, pf) =>
      `రైలు నంబర్ ${num} ప్లాట్‌ఫారమ్ ${pf} పై సురక్షితంగా నిలిచింది.`,
    routeAccepted: (num, pf) =>
      `రైలు నంబర్ ${num} కు ప్లాట్‌ఫారమ్ ${pf} మార్గం ఆమోదించి లాక్ చేయబడింది.`,
    routeRejected: (num) =>
      `రైలు నంబర్ ${num} మునుపటి మార్గం రద్దు చేయబడింది, ఎరుపు సిగ్నల్ వద్ద వేచి ఉండండి.`,
    signalCleared: (num, sigNo, aspect) =>
      `రైలు నంబర్ ${num} కోసం సిగ్నల్ ${sigNo} ${aspect} కు అనుమతించబడింది, జాగ్రత్తగా ముందుకు సాగండి.`,
    readyForDeparture: (num, pf) =>
      `స్టేషన్ మాస్టర్, ప్లాట్‌ఫారమ్ ${pf} పై ఉన్న రైలు నంబర్ ${num} బయలుదేరడానికి సిద్ధంగా ఉంది.`,
    departureClearance: (num, pf) =>
      `ప్లాట్‌ఫారమ్ ${pf} నుండి రైలు నంబర్ ${num} బయలుదేరడానికి అనుమతి ఇవ్వబడింది.`,
    trainDelayed: (num, delay) =>
      `కంట్రోల్ రూమ్ సమాచారం, రైలు నంబర్ ${num} సుమారు ${delay} నిమిషాలు ఆలస్యంగా నడుస్తోంది.`,
    trackObstruction: (pf) =>
      `అప్రమత్తం, ప్లాట్‌ఫారమ్ ${pf} లైన్‌పై అడ్డంకి గుర్తించబడింది, వెంటనే తనిఖీ చేయండి.`,
    signalFault: (sigNo) =>
      `అత్యవసర సమాచారం, సిగ్నల్ ${sigNo} వద్ద సాంకేతిక లోపం నమోదైంది, అప్రమత్తంగా వ్యవహరించండి.`,
    speedRestriction: (num, spd) =>
      `రైలు నంబర్ ${num} క్యాబ్ నుండి అప్రమత్తం, వాతావరణం కారణంగా గంటకు ${spd} కిలోమీటర్ల వేగ పరిమితి పాటించండి.`,
    trainCleared: (num) =>
      `రైలు నంబర్ ${num} బ్లాక్ సెక్షన్ సురక్షితంగా దాటింది, రైలు మార్గం స్పష్టంగా ఉంది.`,
    safetyBlocked: (sigNo) =>
      `భద్రతా ఇంటర్‌లాక్ హెచ్చరిక, సిగ్నల్ ${sigNo} మార్చడం నిలిపివేయబడింది, లైన్ తనిఖీ చేయండి.`,
    defaultStatus: (role) =>
      `${role} నివేదిక, స్టేషన్‌లో అన్ని రైలు కార్యకలాపాలు సజావుగా సాగుతున్నాయి.`,
    paArriving: (num) =>
      `ప్రయాణికులకు విజ్ఞప్తి, రైలు నంబర్ ${num} మరికొద్ది సేపట్లో స్టేషన్‌కు చేరుకుంటుంది.`,
    paDelayed: (num, delay) =>
      `ప్రయాణికులకు విజ్ఞప్తి, రైలు నంబర్ ${num} సుమారు ${delay} నిమిషాలు ఆలస్యంగా నడుస్తోంది.`,
    paDeparting: (num, pf) =>
      `ప్రయాణికులకు విజ్ఞప్తి, ప్లాట్‌ఫారమ్ ${pf} పై ఉన్న రైలు నంబర్ ${num} బయలుదేరడానికి సిద్ధంగా ఉంది.`,
    paPlatformChange: (num, pf) =>
      `ప్రయాణికులకు విజ్ఞప్తి, రైలు నంబర్ ${num} ప్లాట్‌ఫారమ్ ${pf} పైకి వస్తుంది.`,
    paEmergency: () =>
      `ప్రయాణికులకు ముఖ్య ప్రకటన, దయచేసి ప్లాట్‌ఫారమ్ సిబ్బంది సూచనలను పాటించండి.`,
  },

  Hindi: {
    trainApproaching: (num) =>
      `स्टेशन मास्टर, गाड़ी संख्या ${num} बाहरी होम सिग्नल के निकट पहुँच रही है।`,
    platformConfirmation: (num, pf) =>
      `गाड़ी संख्या ${num} प्लेटफॉर्म ${pf} पर सुरक्षित रूप से खड़ी हो गई है।`,
    routeAccepted: (num, pf) =>
      `गाड़ी संख्या ${num} के लिए प्लेटफॉर्म ${pf} का मार्ग स्वीकृत और लॉक किया गया है।`,
    routeRejected: (num) =>
      `गाड़ी संख्या ${num} का पिछला मार्ग रद्द किया गया है, लाल सिग्नल पर प्रतीक्षा करें।`,
    signalCleared: (num, sigNo, aspect) =>
      `गाड़ी संख्या ${num} के लिए सिग्नल ${sigNo} को ${aspect} किया गया है, सावधानी से आगे बढ़ें।`,
    readyForDeparture: (num, pf) =>
      `स्टेशन मास्टर, प्लेटफॉर्म ${pf} पर खड़ी गाड़ी संख्या ${num} प्रस्थान के लिए तैयार है।`,
    departureClearance: (num, pf) =>
      `प्लेटफॉर्म ${pf} से गाड़ी संख्या ${num} को प्रस्थान की अनुमति दी जाती है।`,
    trainDelayed: (num, delay) =>
      `कंट्रोल रूम सूचना, गाड़ी संख्या ${num} लगभग ${delay} मिनट देरी से चल रही है।`,
    trackObstruction: (pf) =>
      `सावधान, प्लेटफॉर्म ${pf} के ट्रैक पर अवरोध की सूचना है, तुरंत जांच करें।`,
    signalFault: (sigNo) =>
      `आपात सूचना, सिग्नल ${sigNo} पर तकनीकी खराबी दर्ज हुई है, सतर्कता से संचालन करें।`,
    speedRestriction: (num, spd) =>
      `गाड़ी संख्या ${num} के लिए मौसम के कारण ${spd} किलोमीटर प्रति घंटा की गति सीमा लागू है।`,
    trainCleared: (num) =>
      `गाड़ी संख्या ${num} ने ब्लॉक सेक्शन सुरक्षित रूप से पार कर लिया है, लाइन साफ है।`,
    safetyBlocked: (sigNo) =>
      `सुरक्षा इंटरलॉकिंग चेतावनी, सिग्नल ${sigNo} बदलना रोका गया है, ट्रैक की जांच करें।`,
    defaultStatus: (role) =>
      `${role} सूचना, स्टेशन पर सभी रेल संचालन सामान्य रूप से जारी हैं।`,
    paArriving: (num) =>
      `यात्रीगण कृपया ध्यान दें, गाड़ी संख्या ${num} कुछ ही समय में स्टेशन पर आ रही है।`,
    paDelayed: (num, delay) =>
      `यात्रीगण कृपया ध्यान दें, गाड़ी संख्या ${num} लगभग ${delay} मिनट देरी से चल रही है।`,
    paDeparting: (num, pf) =>
      `यात्रीगण कृपया ध्यान दें, प्लेटफॉर्म ${pf} पर खड़ी गाड़ी संख्या ${num} प्रस्थान के लिए तैयार है।`,
    paPlatformChange: (num, pf) =>
      `यात्रीगण कृपया ध्यान दें, गाड़ी संख्या ${num} प्लेटफॉर्म ${pf} पर आएगी।`,
    paEmergency: () =>
      `यात्रीगण कृपया ध्यान दें, कृपया प्लेटफॉर्म पर रेल कर्मचारियों के निर्देशों का पालन करें।`,
  },

  Tamil: {
    trainApproaching: (num) =>
      `நிலைய அதிகாரி, ரயில் எண் ${num} வெளிப்புற ஹோம் சிக்னலை நெருங்கி வருகிறது.`,
    platformConfirmation: (num, pf) =>
      `ரயில் எண் ${num} பிளாட்பாரம் ${pf}-இல் பாதுகாப்பாக வந்து நின்றுள்ளது.`,
    routeAccepted: (num, pf) =>
      `ரயில் எண் ${num} பிளாட்பாரம் ${pf}-க்கு பாதை அனுமதிக்கப்பட்டு பூட்டப்பட்டது.`,
    routeRejected: (num) =>
      `ரயில் எண் ${num} முந்தைய பாதை ரத்து செய்யப்பட்டது, சிவப்பு சிக்னலில் காத்திருக்கவும்.`,
    signalCleared: (num, sigNo, aspect) =>
      `ரயில் எண் ${num}-க்காக சிக்னல் ${sigNo} ${aspect}-ஆக மாற்றப்பட்டது, கவனமாகச் செல்லவும்.`,
    readyForDeparture: (num, pf) =>
      `நிலைய அதிகாரி, பிளாட்பாரம் ${pf}-இல் உள்ள ரயில் எண் ${num} புறப்படத் தயாராக உள்ளது.`,
    departureClearance: (num, pf) =>
      `பிளாட்பாரம் ${pf}-இலிருந்து ரயில் எண் ${num} புறப்பட அனுமதி வழங்கப்பட்டுள்ளது.`,
    trainDelayed: (num, delay) =>
      `கட்டுப்பாட்டு அறை தகவல், ரயில் எண் ${num} சுமார் ${delay} நிமிடங்கள் தாமதமாக வருகிறது.`,
    trackObstruction: (pf) =>
      `எச்சரிக்கை, பிளாட்பாரம் ${pf} தண்டவாளத்தில் தடை கண்டறியப்பட்டுள்ளது, உடனே சரிபார்க்கவும்.`,
    signalFault: (sigNo) =>
      `அவசர தகவல், சிக்னல் ${sigNo}-இல் தொழில்நுட்ப கோளாறு ஏற்பட்டுள்ளது, கவனமாகச் செயல்படவும்.`,
    speedRestriction: (num, spd) =>
      `ரயில் எண் ${num}-க்கு வானிலை காரணமாக மணிக்கு ${spd} கிலோமீட்டர் வேகக் கட்டுப்பாடு விதிக்கப்பட்டுள்ளது.`,
    trainCleared: (num) =>
      `ரயில் எண் ${num} பிளாக் பிரிவை பாதுகாப்பாகக் கடந்துவிட்டது, பாதை தெளிவாக உள்ளது.`,
    safetyBlocked: (sigNo) =>
      `பாதுகாப்பு எச்சரிக்கை, சிக்னல் ${sigNo} மாற்றம் தடுக்கப்பட்டது, தண்டவாளத்தைச் சரிபார்க்கவும்.`,
    defaultStatus: (role) =>
      `${role} அறிக்கை, நிலையத்தில் அனைத்து ரயில் சேவைகளும் சீராக இயங்குகின்றன.`,
    paArriving: (num) =>
      `பயணிகளின் கவனத்திற்கு, ரயில் எண் ${num} சிறிது நேரத்தில் நிலையத்திற்கு வரவுள்ளது.`,
    paDelayed: (num, delay) =>
      `பயணிகளின் கவனத்திற்கு, ரயில் எண் ${num} சுமார் ${delay} நிமிடங்கள் தாமதமாக வருகிறது.`,
    paDeparting: (num, pf) =>
      `பயணிகளின் கவனத்திற்கு, பிளாட்பாரம் ${pf}-இல் உள்ள ரயில் எண் ${num} புறப்படத் தயாராக உள்ளது.`,
    paPlatformChange: (num, pf) =>
      `பயணிகளின் கவனத்திற்கு, ரயில் எண் ${num} பிளாட்பாரம் ${pf}-க்கு வரும்.`,
    paEmergency: () =>
      `பயணிகளின் கவனத்திற்கு, தயவுசெய்து நிலைய ஊழியர்களின் வழிகாட்டுதலைப் பின்பற்றவும்.`,
  },

  Kannada: {
    trainApproaching: (num) =>
      `ನಿಲ್ದಾಣಾಧಿಕಾರಿ, ರೈಲು ಸಂಖ್ಯೆ ${num} ಹೊರಗಿನ ಹೋಮ್ ಸಿಗ್ನಲ್ ಬಳಿ ಬರುತ್ತಿದೆ.`,
    platformConfirmation: (num, pf) =>
      `ರೈಲು ಸಂಖ್ಯೆ ${num} ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ${pf} ನಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿ ನಿಂತಿದೆ.`,
    routeAccepted: (num, pf) =>
      `ರೈಲು ಸಂಖ್ಯೆ ${num} ಗೆ ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ${pf} ಮಾರ್ಗವನ್ನು ಅನುಮೋದಿಸಿ ಲಾಕ್ ಮಾಡಲಾಗಿದೆ.`,
    routeRejected: (num) =>
      `ರೈಲು ಸಂಖ್ಯೆ ${num} ರ ಹಿಂದಿನ ಮಾರ್ಗ ರದ್ದಾಗಿದೆ, ಕೆಂಪು ಸಿಗ್ನಲ್ ಬಳಿ ನಿರೀಕ್ಷಿಸಿ.`,
    signalCleared: (num, sigNo, aspect) =>
      `ರೈಲು ಸಂಖ್ಯೆ ${num} ಗಾಗಿ ಸಿಗ್ನಲ್ ${sigNo} ಅನ್ನು ${aspect} ಮಾಡಲಾಗಿದೆ, ಎಚ್ಚರಿಕೆಯಿಂದ ಮುಂದುವರಿಯಿರಿ.`,
    readyForDeparture: (num, pf) =>
      `ನಿಲ್ದಾಣಾಧಿಕಾರಿ, ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ${pf} ನಲ್ಲಿರುವ ರೈಲು ಸಂಖ್ಯೆ ${num} ಹೊರಡಲು ಸಿದ್ಧವಾಗಿದೆ.`,
    departureClearance: (num, pf) =>
      `ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ${pf} ರಿಂದ ರೈಲು ಸಂಖ್ಯೆ ${num} ಹೊರಡಲು ಅನುಮತಿ ನೀಡಲಾಗಿದೆ.`,
    trainDelayed: (num, delay) =>
      `ನಿಯಂತ್ರಣ ಕೊಠಡಿ ಮಾಹಿತಿ, ರೈಲು ಸಂಖ್ಯೆ ${num} ಸುಮಾರು ${delay} ನಿಮಿಷ ತಡವಾಗಿ ಬರುತ್ತಿದೆ.`,
    trackObstruction: (pf) =>
      `ಎಚ್ಚರಿಕೆ, ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ${pf} ಹಳಿಯ ಮೇಲೆ ಅಡಚಣೆ ಕಂಡುಬಂದಿದೆ, ತಕ್ಷಣ ಪರಿಶೀಲಿಸಿ.`,
    signalFault: (sigNo) =>
      `ತುರ್ತು ಮಾಹಿತಿ, ಸಿಗ್ನಲ್ ${sigNo} ರಲ್ಲಿ ತಾಂತ್ರಿಕ ದೋಷ ಕಂಡುಬಂದಿದೆ, ಜಾಗರೂಕರಾಗಿರಿ.`,
    speedRestriction: (num, spd) =>
      `ರೈಲು ಸಂಖ್ಯೆ ${num} ಗಾಗಿ ಹವಾಮಾನದ ಕಾರಣ ಗಂಟೆಗೆ ${spd} ಕಿಲೋಮೀಟರ್ ವೇಗದ ಮಿತಿ ಪಾಲಿಸಿ.`,
    trainCleared: (num) =>
      `ರೈಲು ಸಂಖ್ಯೆ ${num} ಬ್ಲಾಕ್ ವಿಭಾಗವನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ದಾಟಿದೆ, ಹಳಿ ತೆರವಾಗಿದೆ.`,
    safetyBlocked: (sigNo) =>
      `ಸುರಕ್ಷತಾ ಎಚ್ಚರಿಕೆ, ಸಿಗ್ನಲ್ ${sigNo} ಬದಲಾವಣೆ ತಡೆಯಲಾಗಿದೆ, ಮಾರ್ಗವನ್ನು ಪರಿಶೀಲಿಸಿ.`,
    defaultStatus: (role) =>
      `${role} ವರದಿ, ನಿಲ್ದಾಣದಲ್ಲಿ ಎಲ್ಲಾ ರೈಲು ಸಂಚಾರ ಸಾಮಾನ್ಯವಾಗಿದೆ.`,
    paArriving: (num) =>
      `ಪ್ರಯಾಣಿಕರ ಗಮನಕ್ಕೆ, ರೈಲು ಸಂಖ್ಯೆ ${num} ಸ್ವಲ್ಪ ಸಮಯದಲ್ಲಿ ನಿಲ್ದಾಣಕ್ಕೆ ಆಗಮಿಸಲಿದೆ.`,
    paDelayed: (num, delay) =>
      `ಪ್ರಯಾಣಿಕರ ಗಮನಕ್ಕೆ, ರೈಲು ಸಂಖ್ಯೆ ${num} ಸುಮಾರು ${delay} ನಿಮಿಷ ತಡವಾಗಿ ಬರುತ್ತಿದೆ.`,
    paDeparting: (num, pf) =>
      `ಪ್ರಯಾಣಿಕರ ಗಮನಕ್ಕೆ, ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ${pf} ನಲ್ಲಿರುವ ರೈಲು ಸಂಖ್ಯೆ ${num} ಹೊರಡಲು ಸಿದ್ಧವಾಗಿದೆ.`,
    paPlatformChange: (num, pf) =>
      `ಪ್ರಯಾಣಿಕರ ಗಮನಕ್ಕೆ, ರೈಲು ಸಂಖ್ಯೆ ${num} ಪ್ಲಾಟ್‌ಫಾರ್ಮ್ ${pf} ಗೆ ಬರಲಿದೆ.`,
    paEmergency: () =>
      `ಪ್ರಯಾಣಿಕರ ಗಮನಕ್ಕೆ, ದಯವಿಟ್ಟು ರೈಲ್ವೆ ಸಿಬ್ಬಂದಿಯ ಸೂಚನೆಗಳನ್ನು ಪಾಲಿಸಿ.`,
  },

  Malayalam: {
    trainApproaching: (num) =>
      `സ്റ്റേഷൻ മാസ്റ്റർ, ട്രെയിൻ നമ്പർ ${num} ഔട്ടർ ഹോം സിഗ്നലിന് സമീപം എത്തുന്നു.`,
    platformConfirmation: (num, pf) =>
      `ട്രെയിൻ നമ്പർ ${num} പ്ലാറ്റ്‌ഫോം ${pf}-ൽ സുരക്ഷിതമായി നിർത്തിയിട്ടുണ്ട്.`,
    routeAccepted: (num, pf) =>
      `ട്രെയിൻ നമ്പർ ${num}-ന് പ്ലാറ്റ്‌ഫോം ${pf}-ലേക്കുള്ള പാത അംഗീകരിച്ച് ലോക്ക് ചെയ്തു.`,
    routeRejected: (num) =>
      `ട്രെയിൻ നമ്പർ ${num}-ന്റെ മുൻ പാത റദ്ദാക്കി, ചുവപ്പ് സിഗ്നലിൽ കാത്തിരിക്കുക.`,
    signalCleared: (num, sigNo, aspect) =>
      `ട്രെയിൻ നമ്പർ ${num}-നായി സിഗ്നൽ ${sigNo} ${aspect} ആക്കിയിട്ടുണ്ട്, ശ്രദ്ധയോടെ മുന്നോട്ട് പോകുക.`,
    readyForDeparture: (num, pf) =>
      `സ്റ്റേഷൻ മാസ്റ്റർ, പ്ലാറ്റ്‌ഫോം ${pf}-ൽ നിൽക്കുന്ന ട്രെയിൻ നമ്പർ ${num} പുറപ്പെടാൻ തയ്യാറാണ്.`,
    departureClearance: (num, pf) =>
      `പ്ലാറ്റ്‌ഫോം ${pf}-ൽ നിന്ന് ട്രെയിൻ നമ്പർ ${num} പുറപ്പെടാൻ അനുമതി നൽകിയിരിക്കുന്നു.`,
    trainDelayed: (num, delay) =>
      `കൺട്രോൾ റൂം അറിയിപ്പ്, ട്രെയിൻ നമ്പർ ${num} ഏകദേശം ${delay} മിനിറ്റ് വൈകിയാണ് ഓടുന്നത്.`,
    trackObstruction: (pf) =>
      `ജാഗ്രത, പ്ലാറ്റ്‌ഫോം ${pf} ട്രാക്കിൽ തടസ്സം കണ്ടെത്തിയിട്ടുണ്ട്, ഉടൻ പരിശോധിക്കുക.`,
    signalFault: (sigNo) =>
      `അടിയന്തര അറിയിപ്പ്, സിഗ്നൽ ${sigNo}-ൽ സാങ്കേതിക തകരാർ റിപ്പോർട്ട് ചെയ്തു.`,
    speedRestriction: (num, spd) =>
      `ട്രെയിൻ നമ്പർ ${num}-ന് കാലാവസ്ഥ കാരണം മണിക്കൂറിൽ ${spd} കിലോമീറ്റർ വേഗപരിധി പാലിക്കുക.`,
    trainCleared: (num) =>
      `ട്രെയിൻ നമ്പർ ${num} ബ്ലോക്ക് സെക്ഷൻ സുരക്ഷിതമായി കടന്നു, പാത തെളിഞ്ഞിരിക്കുന്നു.`,
    safetyBlocked: (sigNo) =>
      `സുരക്ഷാ മുന്നറിയിപ്പ്, സിഗ്നൽ ${sigNo} മാറ്റുന്നത് തടഞ്ഞിരിക്കുന്നു, പാത പരിശോധിക്കുക.`,
    defaultStatus: (role) =>
      `${role} റിപ്പോർട്ട്, സ്റ്റേഷനിലെ എല്ലാ ട്രെയിൻ പ്രവർത്തനങ്ങളും സാധാരണ നിലയിലാണ്.`,
    paArriving: (num) =>
      `യാത്രക്കാരുടെ ശ്രദ്ധയ്ക്ക്, ട്രെയിൻ നമ്പർ ${num} അല്പസമയത്തിനകം സ്റ്റേഷനിൽ എത്തും.`,
    paDelayed: (num, delay) =>
      `യാത്രക്കാരുടെ ശ്രദ്ധയ്ക്ക്, ട്രെയിൻ നമ്പർ ${num} ഏകദേശം ${delay} മിനിറ്റ് വൈകിയാണ് വരുന്നത്.`,
    paDeparting: (num, pf) =>
      `യാത്രക്കാരുടെ ശ്രദ്ധയ്ക്ക്, പ്ലാറ്റ്‌ഫോം ${pf}-ലെ ട്രെയിൻ നമ്പർ ${num} പുറപ്പെടാൻ തയ്യാറാണ്.`,
    paPlatformChange: (num, pf) =>
      `യാത്രക്കാരുടെ ശ്രദ്ധയ്ക്ക്, ട്രെയിൻ നമ്പർ ${num} പ്ലാറ്റ്‌ഫോം ${pf}-ലേക്ക് വരുന്നതാണ്.`,
    paEmergency: () =>
      `യാത്രക്കാരുടെ ശ്രദ്ധയ്ക്ക്, ദയവായി സ്റ്റേഷൻ ജീവനക്കാരുടെ നിർദ്ദേശങ്ങൾ പാലിക്കുക.`,
  },

  Marathi: {
    trainApproaching: (num) =>
      `स्टेशन मास्टर, गाडी क्रमांक ${num} बाह्य होम सिग्नलजवळ येत आहे.`,
    platformConfirmation: (num, pf) =>
      `गाडी क्रमांक ${num} फलाट क्रमांक ${pf} वर सुरक्षितपणे थांबली आहे.`,
    routeAccepted: (num, pf) =>
      `गाडी क्रमांक ${num} साठी फलाट क्रमांक ${pf} चा मार्ग मंजूर करून लॉक केला आहे.`,
    routeRejected: (num) =>
      `गाडी क्रमांक ${num} चा आधीचा मार्ग रद्द केला आहे, लाल सिग्नलवर थांबा.`,
    signalCleared: (num, sigNo, aspect) =>
      `गाडी क्रमांक ${num} साठी सिग्नल ${sigNo} ${aspect} केला आहे, सावधगिरीने पुढे जा.`,
    readyForDeparture: (num, pf) =>
      `स्टेशन मास्टर, फलाट क्रमांक ${pf} वरील गाडी क्रमांक ${num} सुटण्यासाठी तयार आहे.`,
    departureClearance: (num, pf) =>
      `फलाट क्रमांक ${pf} वरून गाडी क्रमांक ${num} ला सुटण्याची परवानगी दिली आहे.`,
    trainDelayed: (num, delay) =>
      `नियंत्रण कक्ष सूचना, गाडी क्रमांक ${num} सुमारे ${delay} मिनिटे उशिराने धावत आहे.`,
    trackObstruction: (pf) =>
      `सावधान, फलाट क्रमांक ${pf} च्या रुळावर अडथळा आढळला आहे, त्वरित तपासणी करा.`,
    signalFault: (sigNo) =>
      `तातडीची सूचना, सिग्नल ${sigNo} मध्ये तांत्रिक बिघाड झाला आहे, सावध रहा.`,
    speedRestriction: (num, spd) =>
      `गाडी क्रमांक ${num} साठी हवामानामुळे ताशी ${spd} किलोमीटर वेगमर्यादा पाळा.`,
    trainCleared: (num) =>
      `गाडी क्रमांक ${num} ने ब्लॉक विभाग सुरक्षितपणे ओलांडला आहे, मार्ग मोकळा आहे.`,
    safetyBlocked: (sigNo) =>
      `सुरक्षा इशारा, सिग्नल ${sigNo} बदलण्यास मनाई केली आहे, रूळ तपासा.`,
    defaultStatus: (role) =>
      `${role} अहवाल, स्थानकावरील सर्व रेल्वे वाहतूक सुरळीत सुरू आहे.`,
    paArriving: (num) =>
      `प्रवाशांसाठी सूचना, गाडी क्रमांक ${num} थोड्याच वेळात स्थानकावर येत आहे.`,
    paDelayed: (num, delay) =>
      `प्रवाशांसाठी सूचना, गाडी क्रमांक ${num} सुमारे ${delay} मिनिटे उशिराने येत आहे.`,
    paDeparting: (num, pf) =>
      `प्रवाशांसाठी सूचना, फलाट क्रमांक ${pf} वरील गाडी क्रमांक ${num} सुटण्यासाठी तयार आहे.`,
    paPlatformChange: (num, pf) =>
      `प्रवाशांसाठी सूचना, गाडी क्रमांक ${num} फलाट क्रमांक ${pf} वर येईल.`,
    paEmergency: () =>
      `प्रवाशांसाठी सूचना, कृपया स्थानकावरील रेल्वे कर्मचाऱ्यांच्या सूचनांचे पालन करा.`,
  },

  Bengali: {
    trainApproaching: (num) =>
      `স্টেশন মাস্টার, ট্রেন নম্বর ${num} আউটার হোম সিগন্যালের কাছে আসছে।`,
    platformConfirmation: (num, pf) =>
      `ট্রেন নম্বর ${num} নিরাপদে প্ল্যাটফর্ম ${pf}-এ এসে দাঁড়িয়েছে।`,
    routeAccepted: (num, pf) =>
      `ট্রেন নম্বর ${num}-এর জন্য প্ল্যাটফর্ম ${pf}-এর রুট অনুমোদন ও লক করা হয়েছে।`,
    routeRejected: (num) =>
      `ট্রেন নম্বর ${num}-এর পূর্বের রুট বাতিল করা হয়েছে, লাল সিগন্যালে অপেক্ষা করুন।`,
    signalCleared: (num, sigNo, aspect) =>
      `ট্রেন নম্বর ${num}-এর জন্য সিগন্যাল ${sigNo} ${aspect} করা হয়েছে, সতর্কভাবে এগিয়ে যান।`,
    readyForDeparture: (num, pf) =>
      `স্টেশন মাস্টার, প্ল্যাটফর্ম ${pf}-এ থাকা ট্রেন নম্বর ${num} যাত্রার জন্য সম্পূর্ণ প্রস্তুত।`,
    departureClearance: (num, pf) =>
      `প্ল্যাটফর্ম ${pf} থেকে ট্রেন নম্বর ${num}-কে ছাড়ার অনুমতি দেওয়া হয়েছে।`,
    trainDelayed: (num, delay) =>
      `কন্ট্রোল রুম বার্তা, ট্রেন নম্বর ${num} প্রায় ${delay} মিনিট দেরিতে চলছে।`,
    trackObstruction: (pf) =>
      `সতর্কতা, প্ল্যাটফর্ম ${pf}-এর লাইনে বাধা দেখা গেছে, অবিলম্বে পরীক্ষা করুন।`,
    signalFault: (sigNo) =>
      `জরুরি বার্তা, সিগন্যাল ${sigNo}-এ যান্ত্রিক ত্রুটি ধরা পড়েছে, সতর্ক থাকুন।`,
    speedRestriction: (num, spd) =>
      `ট্রেন নম্বর ${num}-এর জন্য আবহাওয়ার কারণে ঘণ্টায় ${spd} কিলোমিটার গতিসীমা মেনে চলুন।`,
    trainCleared: (num) =>
      `ট্রেন নম্বর ${num} নিরাপদে ব্লক সেকশন অতিক্রম করেছে, লাইন পরিষ্কার আছে।`,
    safetyBlocked: (sigNo) =>
      `নিরাপত্তা সতর্কতা, সিগন্যাল ${sigNo} পরিবর্তন বন্ধ রাখা হয়েছে, লাইন যাচাই করুন।`,
    defaultStatus: (role) =>
      `${role} প্রতিবেদন, স্টেশনে সমস্ত ট্রেন চলাচল স্বাভাবিকভাবে চলছে।`,
    paArriving: (num) =>
      `যাত্রীদের দৃষ্টি আকর্ষণ করছি, ট্রেন নম্বর ${num} কিছুক্ষণের মধ্যেই স্টেশনে আসছে।`,
    paDelayed: (num, delay) =>
      `যাত্রীদের দৃষ্টি আকর্ষণ করছি, ট্রেন নম্বর ${num} প্রায় ${delay} মিনিট দেরিতে চলছে।`,
    paDeparting: (num, pf) =>
      `যাত্রীদের দৃষ্টি আকর্ষণ করছি, প্ল্যাটফর্ম ${pf}-এ দাঁড়ানো ট্রেন নম্বর ${num} ছাড়ার জন্য প্রস্তুত।`,
    paPlatformChange: (num, pf) =>
      `যাত্রীদের দৃষ্টি আকর্ষণ করছি, ট্রেন নম্বর ${num} প্ল্যাটফর্ম ${pf}-এ আসবে।`,
    paEmergency: () =>
      `যাত্রীদের দৃষ্টি আকর্ষণ করছি, অনুগ্রহ করে স্টেশন কর্মীদের নির্দেশ মেনে চলুন।`,
  },

  Gujarati: {
    trainApproaching: (num) =>
      `સ્ટેશન માસ્ટર, ટ્રેન નંબર ${num} આઉટર હોમ સિગ્નલ પાસે આવી રહી છે.`,
    platformConfirmation: (num, pf) =>
      `ટ્રેન નંબર ${num} પ્લેટફોર્મ ${pf} પર સુરક્ષિત રીતે ઊભી રહી ગઈ છે.`,
    routeAccepted: (num, pf) =>
      `ટ્રેન નંબર ${num} માટે પ્લેટફોર્મ ${pf} નો માર્ગ મંજૂર કરીને લોક કરવામાં આવ્યો છે.`,
    routeRejected: (num) =>
      `ટ્રેન નંબર ${num} નો અગાઉનો માર્ગ રદ કરવામાં આવ્યો છે, લાલ સિગ્નલ પર રાહ જુઓ.`,
    signalCleared: (num, sigNo, aspect) =>
      `ટ્રેન નંબર ${num} માટે સિગ્નલ ${sigNo} ${aspect} કરવામાં આવ્યું છે, સાવધાનીથી આગળ વધો.`,
    readyForDeparture: (num, pf) =>
      `સ્ટેશન માસ્ટર, પ્લેટફોર્મ ${pf} પરની ટ્રેન નંબર ${num} ઉપડવા માટે તૈયાર છે.`,
    departureClearance: (num, pf) =>
      `પ્લેટફોર્મ ${pf} પરથી ટ્રેન નંબર ${num} ને ઉપડવાની મંજૂરી આપવામાં આવે છે.`,
    trainDelayed: (num, delay) =>
      `કંટ્રોલ રૂમ માહિતી, ટ્રેન નંબર ${num} અંદાજે ${delay} મિનિટ મોડી ચાલી રહી છે.`,
    trackObstruction: (pf) =>
      `સાવધાન, પ્લેટફોર્મ ${pf} ના ટ્રેક પર અવરોધ જોવા મળ્યો છે, તાત્કાલિક તપાસ કરો.`,
    signalFault: (sigNo) =>
      `તાત્કાલિક સૂચના, સિગ્નલ ${sigNo} માં ટેકનિકલ ખામી નોંધાઈ છે, સાવચેત રહો.`,
    speedRestriction: (num, spd) =>
      `ટ્રેન નંબર ${num} માટે હવામાનને કારણે પ્રતિ કલાક ${spd} કિલોમીટરની ઝડપ મર્યાદા રાખો.`,
    trainCleared: (num) =>
      `ટ્રેન નંબર ${num} બ્લોક સેક્શન સુરક્ષિત રીતે પાર કરી ગઈ છે, લાઇન ખુલ્લી છે.`,
    safetyBlocked: (sigNo) =>
      `સુરક્ષા ચેતવણી, સિગ્નલ ${sigNo} બદલવાનું રોકવામાં આવ્યું છે, ટ્રેક તપાસો.`,
    defaultStatus: (role) =>
      `${role} અહેવાલ, સ્ટેશન પર તમામ ટ્રેન વ્યવહાર સામાન્ય રીતે ચાલી રહ્યો છે.`,
    paArriving: (num) =>
      `મુસાફરોને વિનંતી, ટ્રેન નંબર ${num} થોડી જ વારમાં સ્ટેશન પર આવી રહી છે.`,
    paDelayed: (num, delay) =>
      `મુસાફરોને વિનંતી, ટ્રેન નંબર ${num} અંદાજે ${delay} મિનિટ મોડી ચાલી રહી છે.`,
    paDeparting: (num, pf) =>
      `મુસાફરોને વિનંતી, પ્લેટફોર્મ ${pf} પર ઊભેલી ટ્રેન નંબર ${num} ઉપડવા માટે તૈયાર છે.`,
    paPlatformChange: (num, pf) =>
      `મુસાફરોને વિનંતી, ટ્રેન નંબર ${num} પ્લેટફોર્મ ${pf} પર આવશે.`,
    paEmergency: () =>
      `મુસાફરોને વિનંતી, કૃપા કરીને સ્ટેશન કર્મચારીઓની સૂચનાઓનું પાલન કરો.`,
  },

  Punjabi: {
    trainApproaching: (num) =>
      `ਸਟੇਸ਼ਨ ਮਾਸਟਰ, ਗੱਡੀ ਨੰਬਰ ${num} ਬਾਹਰੀ ਹੋਮ ਸਿਗਨਲ ਦੇ ਨੇੜੇ ਪਹੁੰਚ ਰਹੀ ਹੈ।`,
    platformConfirmation: (num, pf) =>
      `ਗੱਡੀ ਨੰਬਰ ${num} ਪਲੇਟਫਾਰਮ ${pf} ਉੱਤੇ ਸੁਰੱਖਿਅਤ ਖੜ੍ਹੀ ਹੋ ਗਈ ਹੈ।`,
    routeAccepted: (num, pf) =>
      `ਗੱਡੀ ਨੰਬਰ ${num} ਲਈ ਪਲੇਟਫਾਰਮ ${pf} ਦਾ ਰਸਤਾ ਮਨਜ਼ੂਰ ਕਰਕੇ ਲਾਕ ਕਰ ਦਿੱਤਾ ਗਿਆ ਹੈ।`,
    routeRejected: (num) =>
      `ਗੱਡੀ ਨੰਬਰ ${num} ਦਾ ਪਿਛਲਾ ਰਸਤਾ ਰੱਦ ਕੀਤਾ ਗਿਆ ਹੈ, ਲਾਲ ਸਿਗਨਲ ਉੱਤੇ ਉਡੀਕ ਕਰੋ।`,
    signalCleared: (num, sigNo, aspect) =>
      `ਗੱਡੀ ਨੰਬਰ ${num} ਲਈ ਸਿਗਨਲ ${sigNo} ਨੂੰ ${aspect} ਕੀਤਾ ਗਿਆ ਹੈ, ਸਾਵਧਾਨੀ ਨਾਲ ਅੱਗੇ ਵਧੋ।`,
    readyForDeparture: (num, pf) =>
      `ਸਟੇਸ਼ਨ ਮਾਸਟਰ, ਪਲੇਟਫਾਰਮ ${pf} ਉੱਤੇ ਖੜ੍ਹੀ ਗੱਡੀ ਨੰਬਰ ${num} ਰਵਾਨਗੀ ਲਈ ਤਿਆਰ ਹੈ।`,
    departureClearance: (num, pf) =>
      `ਪਲੇਟਫਾਰਮ ${pf} ਤੋਂ ਗੱਡੀ ਨੰਬਰ ${num} ਨੂੰ ਰਵਾਨਗੀ ਦੀ ਮਨਜ਼ੂਰੀ ਦਿੱਤੀ ਜਾਂਦੀ ਹੈ।`,
    trainDelayed: (num, delay) =>
      `ਕੰਟਰੋਲ ਰੂਮ ਸੂਚਨਾ, ਗੱਡੀ ਨੰਬਰ ${num} ਲਗਭਗ ${delay} ਮਿੰਟ ਦੇਰੀ ਨਾਲ ਚੱਲ ਰਹੀ ਹੈ।`,
    trackObstruction: (pf) =>
      `ਸਾਵਧਾਨ, ਪਲੇਟਫਾਰਮ ${pf} ਦੀ ਲਾਈਨ ਉੱਤੇ ਰੁਕਾਵਟ ਮਿਲੀ ਹੈ, ਤੁਰੰਤ ਜਾਂਚ ਕਰੋ।`,
    signalFault: (sigNo) =>
      `ਜ਼ਰੂਰੀ ਸੂਚਨਾ, ਸਿਗਨਲ ${sigNo} ਵਿੱਚ ਤਕਨੀਕੀ ਖਰਾਬੀ ਆਈ ਹੈ, ਸਾਵਧਾਨੀ ਵਰਤੋ।`,
    speedRestriction: (num, spd) =>
      `ਗੱਡੀ ਨੰਬਰ ${num} ਲਈ ਮੌਸਮ ਕਾਰਨ ${spd} ਕਿਲੋਮੀਟਰ ਪ੍ਰਤੀ ਘੰਟਾ ਦੀ ਗਤੀ ਸੀਮਾ ਲਾਗੂ ਹੈ।`,
    trainCleared: (num) =>
      `ਗੱਡੀ ਨੰਬਰ ${num} ਨੇ ਬਲਾਕ ਸੈਕਸ਼ਨ ਸੁਰੱਖਿਅਤ ਪਾਰ ਕਰ ਲਿਆ ਹੈ, ਲਾਈਨ ਸਾਫ਼ ਹੈ।`,
    safetyBlocked: (sigNo) =>
      `ਸੁਰੱਖਿਆ ਚੇਤਾਵਨੀ, ਸਿਗਨਲ ${sigNo} ਬਦਲਣਾ ਰੋਕਿਆ ਗਿਆ ਹੈ, ਲਾਈਨ ਦੀ ਜਾਂਚ ਕਰੋ।`,
    defaultStatus: (role) =>
      `${role} ਰਿਪੋਰਟ, ਸਟੇਸ਼ਨ ਉੱਤੇ ਸਾਰੀਆਂ ਗੱਡੀਆਂ ਦੀ ਆਵਾਜਾਈ ਆਮ ਵਾਂਗ ਜਾਰੀ ਹੈ।`,
    paArriving: (num) =>
      `ਯਾਤਰੀਆਂ ਲਈ ਸੂਚਨਾ, ਗੱਡੀ ਨੰਬਰ ${num} ਕੁਝ ਹੀ ਸਮੇਂ ਵਿੱਚ ਸਟੇਸ਼ਨ ਉੱਤੇ ਪਹੁੰਚ ਰਹੀ ਹੈ।`,
    paDelayed: (num, delay) =>
      `ਯਾਤਰੀਆਂ ਲਈ ਸੂਚਨਾ, ਗੱਡੀ ਨੰਬਰ ${num} ਲਗਭਗ ${delay} ਮਿੰਟ ਦੇਰੀ ਨਾਲ ਆ ਰਹੀ ਹੈ।`,
    paDeparting: (num, pf) =>
      `ਯਾਤਰੀਆਂ ਲਈ ਸੂਚਨਾ, ਪਲੇਟਫਾਰਮ ${pf} ਉੱਤੇ ਖੜ੍ਹੀ ਗੱਡੀ ਨੰਬਰ ${num} ਰਵਾਨਗੀ ਲਈ ਤਿਆਰ ਹੈ।`,
    paPlatformChange: (num, pf) =>
      `ਯਾਤਰੀਆਂ ਲਈ ਸੂਚਨਾ, ਗੱਡੀ ਨੰਬਰ ${num} ਪਲੇਟਫਾਰਮ ${pf} ਉੱਤੇ ਆਵੇਗੀ।`,
    paEmergency: () =>
      `ਯਾਤਰੀਆਂ ਲਈ ਸੂਚਨਾ, ਕਿਰਪਾ ਕਰਕੇ ਸਟੇਸ਼ਨ ਸਟਾਫ਼ ਦੀਆਂ ਹਦਾਇਤਾਂ ਦੀ ਪਾਲਣਾ ਕਰੋ।`,
  },

  Odia: {
    trainApproaching: (num) =>
      `ଷ୍ଟେସନ ମାଷ୍ଟର, ଟ୍ରେନ୍ ନମ୍ବର ${num} ବାହ୍ୟ ହୋମ୍ ସିଗ୍ନାଲ ନିକଟରେ ପହଞ୍ଚୁଛି।`,
    platformConfirmation: (num, pf) =>
      `ଟ୍ରେନ୍ ନମ୍ବର ${num} ପ୍ଲାଟଫର୍ମ ${pf} ରେ ସୁରକ୍ଷିତ ଭାବେ ଅଟକିଛି।`,
    routeAccepted: (num, pf) =>
      `ଟ୍ରେନ୍ ନମ୍ବର ${num} ପାଇଁ ପ୍ଲାଟଫର୍ମ ${pf} ର ମାର୍ଗ ଅନୁମୋଦିତ ଓ ଲକ୍ କରାଯାଇଛି।`,
    routeRejected: (num) =>
      `ଟ୍ରେନ୍ ନମ୍ବର ${num} ର ପୂର୍ବ ମାର୍ଗ ବାତିଲ୍ ହୋଇଛି, ଲାଲ୍ ସିଗ୍ନାଲରେ ଅପେକ୍ଷା କରନ୍ତୁ।`,
    signalCleared: (num, sigNo, aspect) =>
      `ଟ୍ରେନ୍ ନମ୍ବର ${num} ପାଇଁ ସିଗ୍ନାଲ ${sigNo} କୁ ${aspect} କରାଯାଇଛି, ସତର୍କତାର ସହ ଆଗକୁ ବଢ଼ନ୍ତୁ।`,
    readyForDeparture: (num, pf) =>
      `ଷ୍ଟେସନ ମାଷ୍ଟର, ପ୍ଲାଟଫର୍ମ ${pf} ରେ ଥିବା ଟ୍ରେନ୍ ନମ୍ବର ${num} ଯାତ୍ରା ପାଇଁ ପ୍ରସ୍ତୁତ ଅଛି।`,
    departureClearance: (num, pf) =>
      `ପ୍ଲାଟଫର୍ମ ${pf} ରୁ ଟ୍ରେନ୍ ନମ୍ବର ${num} କୁ ଛାଡ଼ିବାକୁ ଅନୁମତି ଦିଆଗଲା।`,
    trainDelayed: (num, delay) =>
      `କଣ୍ଟ୍ରୋଲ୍ ରୁମ୍ ସୂଚନା, ଟ୍ରେନ୍ ନମ୍ବର ${num} ପ୍ରାୟ ${delay} ମିନିଟ୍ ବିଳମ୍ବରେ ଚାଲୁଛି।`,
    trackObstruction: (pf) =>
      `ସତର୍କତା, ପ୍ଲାଟଫର୍ମ ${pf} ଟ୍ରାକରେ ବାଧା ଦେଖାଦେଇଛି, ତୁରନ୍ତ ଯାଞ୍ଚ କରନ୍ତୁ।`,
    signalFault: (sigNo) =>
      `ଜରୁରୀ ସୂଚନା, ସିଗ୍ନାଲ ${sigNo} ରେ ଯାନ୍ତ୍ରିକ ତ୍ରୁଟି ଦେଖାଦେଇଛି, ସତର୍କ ରୁହନ୍ତୁ।`,
    speedRestriction: (num, spd) =>
      `ଟ୍ରେନ୍ ନମ୍ବର ${num} ପାଇଁ ପାଣିପାଗ କାରଣରୁ ଘଣ୍ଟାପ୍ରତି ${spd} କିଲୋମିଟର ବେଗ ସୀମା ପାଳନ କରନ୍ତୁ।`,
    trainCleared: (num) =>
      `ଟ୍ରେନ୍ ନମ୍ବର ${num} ସୁରକ୍ଷିତ ଭାବେ ବ୍ଲକ୍ ସେକ୍ସନ ଅତିକ୍ରମ କରିଛି, ଲାଇନ୍ ସଫା ଅଛି।`,
    safetyBlocked: (sigNo) =>
      `ସୁରକ୍ଷା ଚେତାବନୀ, ସିଗ୍ନାଲ ${sigNo} ପରିବର୍ତ୍ତନ ବନ୍ଦ ରଖାଯାଇଛି, ଟ୍ରାକ୍ ଯାଞ୍ଚ କରନ୍ତୁ।`,
    defaultStatus: (role) =>
      `${role} ବିବରଣୀ, ଷ୍ଟେସନରେ ସମସ୍ତ ଟ୍ରେନ୍ ଚଳାଚଳ ସ୍ୱାଭାବିକ ଅଛି।`,
    paArriving: (num) =>
      `ଯାତ୍ରୀମାନେ ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ, ଟ୍ରେନ୍ ନମ୍ବର ${num} କିଛି ସମୟ ମଧ୍ୟରେ ଷ୍ଟେସନରେ ପହଞ୍ଚୁଛି।`,
    paDelayed: (num, delay) =>
      `ଯାତ୍ରୀମାନେ ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ, ଟ୍ରେନ୍ ନମ୍ବର ${num} ପ୍ରାୟ ${delay} ମିନିଟ୍ ବିଳମ୍ବରେ ଚାଲୁଛି।`,
    paDeparting: (num, pf) =>
      `ଯାତ୍ରୀମାନେ ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ, ପ୍ଲାଟଫର୍ମ ${pf} ରେ ଥିବା ଟ୍ରେନ୍ ନମ୍ବର ${num} ଛାଡ଼ିବାକୁ ପ୍ରସ୍ତୁତ।`,
    paPlatformChange: (num, pf) =>
      `ଯାତ୍ରୀମାନେ ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ, ଟ୍ରେନ୍ ନମ୍ବର ${num} ପ୍ଲାଟଫର୍ମ ${pf} କୁ ଆସିବ।`,
    paEmergency: () =>
      `ଯାତ୍ରୀମାନେ ଦୟାକରି ଧ୍ୟାନ ଦିଅନ୍ତୁ, ଷ୍ଟେସନ କର୍ମଚାରୀଙ୍କ ନିର୍ଦ୍ଦେଶ ପାଳନ କରନ୍ତୁ।`,
  },

  Assamese: {
    trainApproaching: (num) =>
      `ষ্টেচন মাষ্টাৰ, ট্ৰেইন নম্বৰ ${num} বাহিৰৰ হোম চিগনেলৰ ওচৰলৈ আহি আছে।`,
    platformConfirmation: (num, pf) =>
      `ট্ৰেইন নম্বৰ ${num} সুৰক্ষিতভাৱে প্লেটফৰ্ম ${pf}-ত আহি ৰৈছে।`,
    routeAccepted: (num, pf) =>
      `ট্ৰেইন নম্বৰ ${num}-ৰ বাবে প্লেটফৰ্ম ${pf}-ৰ পথ অনুমোদন কৰি লক কৰা হৈছে।`,
    routeRejected: (num) =>
      `ট্ৰেইন নম্বৰ ${num}-ৰ পূৰ্বৰ পথ বাতিল কৰা হৈছে, ৰঙা চিগনেলত অপেক্ষা কৰক।`,
    signalCleared: (num, sigNo, aspect) =>
      `ট্ৰেইন নম্বৰ ${num}-ৰ বাবে চিগনেল ${sigNo} ${aspect} কৰা হৈছে, সাৱধানে আগবাঢ়ক।`,
    readyForDeparture: (num, pf) =>
      `ষ্টেচন মাষ্টাৰ, প্লেটফৰ্ম ${pf}-ত থকা ট্ৰেইন নম্বৰ ${num} যাত্ৰাৰ বাবে সম্পূৰ্ণ সাজু।`,
    departureClearance: (num, pf) =>
      `প্লেটফৰ্ম ${pf}-ৰ পৰা ট্ৰেইন নম্বৰ ${num}-ক যাত্ৰাৰ অনুমতি দিয়া হৈছে।`,
    trainDelayed: (num, delay) =>
      `কণ্ট্ৰল ৰুমৰ খবৰ, ট্ৰেইন নম্বৰ ${num} প্ৰায় ${delay} মিনিট পলমকৈ চলি আছে।`,
    trackObstruction: (pf) =>
      `সাৱধান, প্লেটফৰ্ম ${pf}-ৰ লাইনত বাধা দেখা গৈছে, তৎক্ষণাত পৰীক্ষা কৰক।`,
    signalFault: (sigNo) =>
      `জৰুৰী খবৰ, চিগনেল ${sigNo}-ত যান্ত্ৰিক বিজুতি ধৰা পৰিছে, সতৰ্ক থাকক।`,
    speedRestriction: (num, spd) =>
      `ট্ৰেইন নম্বৰ ${num}-ৰ বাবে বতৰৰ কাৰণে ঘণ্টাত ${spd} কিলোমিটাৰ গতি সীমা মানি চলক।`,
    trainCleared: (num) =>
      `ট্ৰেইন নম্বৰ ${num} সুৰক্ষিতভাৱে ব্লক ছেকচন পাৰ হৈছে, লাইন পৰিষ্কাৰ আছে।`,
    safetyBlocked: (sigNo) =>
      `সুৰক্ষা সতৰ্কবাণী, চিগনেল ${sigNo} সলনি কৰা বন্ধ ৰখা হৈছে, লাইন পৰীক্ষা কৰক।`,
    defaultStatus: (role) =>
      `${role} প্ৰতিবেদন, ষ্টেচনত সকলো ৰেল সেৱা স্বাভাৱিকভাৱে চলি আছে।`,
    paArriving: (num) =>
      `যাত্ৰীসকল অনুগ্ৰহ কৰি মন দিয়ক, ট্ৰেইন নম্বৰ ${num} অলপ সময়ৰ ভিতৰতে ষ্টেচনত আহি পাব।`,
    paDelayed: (num, delay) =>
      `যাত্ৰীসকল অনুগ্ৰহ কৰি মন দিয়ক, ট্ৰেইন নম্বৰ ${num} প্ৰায় ${delay} মিনিট পলমকৈ আহিছে।`,
    paDeparting: (num, pf) =>
      `যাত্ৰীসকল অনুগ্ৰহ কৰি মন দিয়ক, প্লেটফৰ্ম ${pf}-ত থকা ট্ৰেইন নম্বৰ ${num} এৰিবলৈ সাজু হৈছে।`,
    paPlatformChange: (num, pf) =>
      `যাত্ৰীসকল অনুগ্ৰহ কৰি মন দিয়ক, ট্ৰেইন নম্বৰ ${num} প্লেটফৰ্ম ${pf}-লৈ আহিব।`,
    paEmergency: () =>
      `যাত্ৰীসকল অনুগ্ৰহ কৰি মন দিয়ক, অনুগ্ৰহ কৰি ষ্টেচন কৰ্মচাৰীৰ নিৰ্দেশ মানি চলক।`,
  },

  Urdu: {
    trainApproaching: (num) =>
      `اسٹیشن ماسٹر، ٹرین نمبر ${num} آؤٹر ہوم سگنل کے قریب پہنچ رہی ہے۔`,
    platformConfirmation: (num, pf) =>
      `ٹرین نمبر ${num} پلیٹ فارم ${pf} پر بحفاظت رک گئی ہے۔`,
    routeAccepted: (num, pf) =>
      `ٹرین نمبر ${num} کے لیے پلیٹ فارم ${pf} کا راستہ منظور اور لاک کر دیا گیا ہے۔`,
    routeRejected: (num) =>
      `ٹرین نمبر ${num} کا پچھلا راستہ منسوخ کر دیا گیا ہے، سرخ سگنل پر انتظار کریں۔`,
    signalCleared: (num, sigNo, aspect) =>
      `ٹرین نمبر ${num} کے لیے سگنل ${sigNo} کو ${aspect} کر دیا گیا ہے، احتیاط سے آگے بڑھیں۔`,
    readyForDeparture: (num, pf) =>
      `اسٹیشن ماسٹر، پلیٹ فارم ${pf} پر کھڑی ٹرین نمبر ${num} روانگی کے لیے تیار ہے۔`,
    departureClearance: (num, pf) =>
      `پلیٹ فارم ${pf} سے ٹرین نمبر ${num} کو روانگی کی اجازت دی جاتی ہے۔`,
    trainDelayed: (num, delay) =>
      `کنٹرول روم کی اطلاع، ٹرین نمبر ${num} تقریباً ${delay} منٹ تاخیر سے چل رہی ہے۔`,
    trackObstruction: (pf) =>
      `خبردار، پلیٹ فارم ${pf} کی پٹری پر رکاوٹ کی اطلاع ہے، فوری جانچ کریں۔`,
    signalFault: (sigNo) =>
      `ہنگامی اطلاع، سگنل ${sigNo} میں تکنیکی خرابی درج ہوئی ہے، احتیاط سے کام لیں۔`,
    speedRestriction: (num, spd) =>
      `ٹرین نمبر ${num} کے لیے موسم کے باعث ${spd} کلومیٹر فی گھنٹہ کی رفتار مقرر کی گئی ہے۔`,
    trainCleared: (num) =>
      `ٹرین نمبر ${num} نے بلاک سیکشن بحفاظت عبور کر لیا ہے، لائن صاف ہے۔`,
    safetyBlocked: (sigNo) =>
      `حفاظتی انتباہ، سگنل ${sigNo} کی تبدیلی روک دی گئی ہے، ٹریک کی جانچ کریں۔`,
    defaultStatus: (role) =>
      `${role} کی اطلاع، اسٹیشن پر تمام ریل خدمات معمول کے مطابق جاری ہیں۔`,
    paArriving: (num) =>
      `مسافروں سے گزارش ہے، ٹرین نمبر ${num} کچھ ہی دیر میں اسٹیشن پر پہنچ رہی ہے۔`,
    paDelayed: (num, delay) =>
      `مسافروں سے گزارش ہے، ٹرین نمبر ${num} تقریباً ${delay} منٹ تاخیر سے آ رہی ہے۔`,
    paDeparting: (num, pf) =>
      `مسافروں سے گزارش ہے، پلیٹ فارم ${pf} پر کھڑی ٹرین نمبر ${num} روانگی کے لیے تیار ہے۔`,
    paPlatformChange: (num, pf) =>
      `مسافروں سے گزارش ہے، ٹرین نمبر ${num} پلیٹ فارم ${pf} پر آئے گی۔`,
    paEmergency: () =>
      `مسافروں سے گزارش ہے، براہ کرم اسٹیشن عملے کی ہدایات پر عمل کریں۔`,
  },

  English: {
    trainApproaching: (num) =>
      `Station Master, Train ${num} is approaching the outer home signal and awaiting entry clearance.`,
    platformConfirmation: (num, pf) =>
      `Confirmation from Station Master: Train ${num} has berthed safely at Platform ${pf}.`,
    routeAccepted: (num, pf) =>
      `Train ${num}, route for Platform ${pf} has been verified and locked. Watch signal aspect.`,
    routeRejected: (num) =>
      `Train ${num}, previous route proposal cancelled. Hold outside at RED Home signal.`,
    signalCleared: (num, sigNo, aspect) =>
      `Signal ${sigNo} cleared to ${aspect} for Train ${num}. Proceed cautiously under aspect rules.`,
    readyForDeparture: (num, pf) =>
      `Station Master, Train ${num} at Platform ${pf} has completed dwell and is ready for departure.`,
    departureClearance: (num, pf) =>
      `Starter clearance granted from Platform ${pf} for Train ${num}. Safe journey ahead.`,
    trainDelayed: (num, delay) =>
      `Control Room update: Train ${num} is running approximately ${delay} minutes behind schedule.`,
    trackObstruction: (pf) =>
      `Urgent track alert: Obstruction reported near Platform ${pf} line. Verify clearance immediately.`,
    signalFault: (sigNo) =>
      `Emergency control alert: Technical fault reported at Signal ${sigNo}. Maintain restricted caution.`,
    speedRestriction: (num, spd) =>
      `Cab advisory for Train ${num}: Observe speed restriction of ${spd} km/h due to track and weather conditions.`,
    trainCleared: (num) =>
      `Block section clear: Train ${num} has safely departed and cleared station limits.`,
    safetyBlocked: (sigNo) =>
      `Safety interlocking alert: Signal change denied on ${sigNo}. Verify route lock and occupancy.`,
    defaultStatus: (role) =>
      `${role} reporting normal railway operations at the station.`,
    paArriving: (num) =>
      `May I have your attention please: Train ${num} is arriving shortly at the station.`,
    paDelayed: (num, delay) =>
      `May I have your attention please: Train ${num} is running late by approximately ${delay} minutes.`,
    paDeparting: (num, pf) =>
      `May I have your attention please: Train ${num} standing on Platform ${pf} is ready for departure.`,
    paPlatformChange: (num, pf) =>
      `May I have your attention please: Train ${num} will arrive on Platform ${pf}.`,
    paEmergency: () =>
      `Station Announcement: Passengers are requested to follow platform staff instructions.`,
  },
};

export function buildRegionalFallbackDialogue(ctx: DialogueTemplateContext): string {
  const bank = PHRASES[ctx.language] ?? PHRASES.Hindi;
  const num = ctx.trainNumber || '00000';
  const pf = extractNumber(ctx.platformName, '1');
  const sigNo = extractNumber(ctx.signalName, '1');
  const aspectWord =
    ASPECT_WORDS[ctx.language]?.[ctx.signalAspect ?? 'YELLOW'] ?? 'YELLOW';
  const delay = String(ctx.delayMinutes ?? 12);
  const spd = String(ctx.speedLimitKmh ?? 30);
  const roleLabel = getLocalizedCharacterLabel(ctx.speaker, ctx.language);

  switch (ctx.eventType) {
    case 'TRAIN_APPROACHING':
      return bank.trainApproaching(num);
    case 'PLATFORM_CONFIRMATION':
      return bank.platformConfirmation(num, pf);
    case 'ROUTE_ACCEPTED':
    case 'ROUTE_ASSIGNED':
      return bank.routeAccepted(num, pf);
    case 'ROUTE_REJECTED':
      return bank.routeRejected(num);
    case 'SIGNAL_CLEARED':
      return bank.signalCleared(num, sigNo, aspectWord);
    case 'READY_FOR_DEPARTURE':
      return bank.readyForDeparture(num, pf);
    case 'DEPARTURE_CLEARANCE':
      return bank.departureClearance(num, pf);
    case 'TRAIN_DELAYED':
      return bank.trainDelayed(num, delay);
    case 'TRACK_OBSTRUCTION':
      return bank.trackObstruction(pf);
    case 'SIGNAL_FAULT':
    case 'EMERGENCY_ALERT':
      return bank.signalFault(sigNo);
    case 'SPEED_RESTRICTION':
      return bank.speedRestriction(num, spd);
    case 'TRAIN_CLEARED':
      return bank.trainCleared(num);
    case 'SAFETY_BLOCKED':
      return bank.safetyBlocked(sigNo);
    default:
      return bank.defaultStatus(roleLabel);
  }
}

export function buildRegionalAnnouncement(ctx: AnnouncementTemplateContext): string {
  const bank = PHRASES[ctx.language] ?? PHRASES.Hindi;
  const pf = String(ctx.platformNumber ?? 1);
  const delay = String(ctx.delayMinutes ?? 10);

  switch (ctx.eventType) {
    case 'ARRIVING':
      return bank.paArriving(ctx.trainNumber);
    case 'DELAYED':
      return bank.paDelayed(ctx.trainNumber, delay);
    case 'DEPARTING':
      return bank.paDeparting(ctx.trainNumber, pf);
    case 'PLATFORM_CHANGE':
      return bank.paPlatformChange(ctx.trainNumber, pf);
    case 'EMERGENCY':
      return bank.paEmergency();
  }
}
