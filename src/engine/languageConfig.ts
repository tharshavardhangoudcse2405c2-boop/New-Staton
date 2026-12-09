import {
  LanguagePreference,
  RadioCharacter,
  ResolvedLanguage,
} from './types';

export interface LanguageMetadata {
  code: ResolvedLanguage;
  label: string;
  nativeLabel: string;
  scriptName: string;
  bcp47: string;
  geminiPromptName: string;
  paHeader: string;
}

export interface ResolvedLanguageInfo extends LanguageMetadata {
  isAutomatic: boolean;
  detectedFromState: string;
}

export const LANGUAGE_METADATA: Record<ResolvedLanguage, LanguageMetadata> = {
  Telugu: {
    code: 'Telugu',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    scriptName: 'Telugu script',
    bcp47: 'te-IN',
    geminiPromptName: 'natural spoken Indian Telugu (తెలుగు)',
    paHeader: 'స్టేషన్ ప్రకటన',
  },
  Hindi: {
    code: 'Hindi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    scriptName: 'Devanagari script',
    bcp47: 'hi-IN',
    geminiPromptName: 'natural spoken Indian Hindi (हिन्दी)',
    paHeader: 'यात्री उद्घोषणा',
  },
  Tamil: {
    code: 'Tamil',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    scriptName: 'Tamil script',
    bcp47: 'ta-IN',
    geminiPromptName: 'natural spoken Indian Tamil (தமிழ்)',
    paHeader: 'நிலைய அறிவிப்பு',
  },
  Kannada: {
    code: 'Kannada',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    scriptName: 'Kannada script',
    bcp47: 'kn-IN',
    geminiPromptName: 'natural spoken Indian Kannada (ಕನ್ನಡ)',
    paHeader: 'ನಿಲ್ದಾಣ ಪ್ರಕಟಣೆ',
  },
  Malayalam: {
    code: 'Malayalam',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം',
    scriptName: 'Malayalam script',
    bcp47: 'ml-IN',
    geminiPromptName: 'natural spoken Indian Malayalam (മലയാളം)',
    paHeader: 'സ്റ്റേഷൻ അറിയിപ്പ്',
  },
  Marathi: {
    code: 'Marathi',
    label: 'Marathi',
    nativeLabel: 'मराठी',
    scriptName: 'Devanagari script',
    bcp47: 'mr-IN',
    geminiPromptName: 'natural spoken Indian Marathi (मराठी)',
    paHeader: 'स्थानक उद्घोषणा',
  },
  Bengali: {
    code: 'Bengali',
    label: 'Bengali',
    nativeLabel: 'বাংলা',
    scriptName: 'Bengali script',
    bcp47: 'bn-IN',
    geminiPromptName: 'natural spoken Indian Bengali (বাংলা)',
    paHeader: 'স্টেশন ঘোষণা',
  },
  Gujarati: {
    code: 'Gujarati',
    label: 'Gujarati',
    nativeLabel: 'ગુજરાતી',
    scriptName: 'Gujarati script',
    bcp47: 'gu-IN',
    geminiPromptName: 'natural spoken Indian Gujarati (ગુજરાતી)',
    paHeader: 'સ્ટેશન જાહેરાત',
  },
  Punjabi: {
    code: 'Punjabi',
    label: 'Punjabi',
    nativeLabel: 'ਪੰਜਾਬੀ',
    scriptName: 'Gurmukhi script',
    bcp47: 'pa-IN',
    geminiPromptName: 'natural spoken Indian Punjabi (ਪੰਜਾਬੀ)',
    paHeader: 'ਸਟੇਸ਼ਨ ਘੋਸ਼ਣਾ',
  },
  Odia: {
    code: 'Odia',
    label: 'Odia',
    nativeLabel: 'ଓଡ଼ିଆ',
    scriptName: 'Odia script',
    bcp47: 'or-IN',
    geminiPromptName: 'natural spoken Indian Odia (ଓଡ଼ିଆ)',
    paHeader: 'ଷ୍ଟେସନ ଘୋଷଣା',
  },
  Assamese: {
    code: 'Assamese',
    label: 'Assamese',
    nativeLabel: 'অসমীয়া',
    scriptName: 'Assamese script',
    bcp47: 'as-IN',
    geminiPromptName: 'natural spoken Indian Assamese (অসমীয়া)',
    paHeader: 'ষ্টেচন ঘোষণা',
  },
  Urdu: {
    code: 'Urdu',
    label: 'Urdu / Hindi',
    nativeLabel: 'اردو / हिन्दी',
    scriptName: 'Urdu Nastaliq or Devanagari Hindustani',
    bcp47: 'ur-IN',
    geminiPromptName: 'natural spoken Jammu & Kashmir Urdu / Hindustani',
    paHeader: 'اسٹیشن اعلان',
  },
  English: {
    code: 'English',
    label: 'English',
    nativeLabel: 'English',
    scriptName: 'English',
    bcp47: 'en-IN',
    geminiPromptName: 'clear Indian Railway operational English',
    paHeader: 'Station PA Announcement',
  },
};

export const LANGUAGE_SELECTOR_OPTIONS: Array<{
  value: LanguagePreference;
  label: string;
  nativeLabel: string;
}> = [
  { value: 'AUTO', label: 'Automatic (Station State)', nativeLabel: 'Auto' },
  { value: 'Telugu', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { value: 'Hindi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { value: 'Tamil', label: 'Tamil', nativeLabel: 'தமிழ்' },
  { value: 'Kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { value: 'Malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം' },
  { value: 'Marathi', label: 'Marathi', nativeLabel: 'मराठी' },
  { value: 'Bengali', label: 'Bengali', nativeLabel: 'বাংলা' },
  { value: 'Gujarati', label: 'Gujarati', nativeLabel: 'ગુજરાતી' },
  { value: 'Punjabi', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ' },
  { value: 'English', label: 'English', nativeLabel: 'English' },
  { value: 'Odia', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ' },
  { value: 'Assamese', label: 'Assamese', nativeLabel: 'অসমীয়া' },
  { value: 'Urdu', label: 'Urdu / Hindi', nativeLabel: 'اردو / हिन्दी' },
];

const STATE_CODE_LANGUAGE_MAP: Record<string, ResolvedLanguage> = {
  TS: 'Telugu',
  TG: 'Telugu',
  AP: 'Telugu',
  DL: 'Hindi',
  UP: 'Hindi',
  BR: 'Hindi',
  RJ: 'Hindi',
  MP: 'Hindi',
  HR: 'Hindi',
  JH: 'Hindi',
  CG: 'Hindi',
  CT: 'Hindi',
  UK: 'Hindi',
  UT: 'Hindi',
  HP: 'Hindi',
  CH: 'Hindi',
  TN: 'Tamil',
  PY: 'Tamil',
  KA: 'Kannada',
  KL: 'Malayalam',
  LD: 'Malayalam',
  MH: 'Marathi',
  GA: 'Marathi',
  WB: 'Bengali',
  TR: 'Bengali',
  INTL: 'Bengali',
  GJ: 'Gujarati',
  DN: 'Gujarati',
  DD: 'Gujarati',
  PB: 'Punjabi',
  OR: 'Odia',
  OD: 'Odia',
  AS: 'Assamese',
  JK: 'Urdu',
  LA: 'Urdu',
};

const STATE_NAME_LANGUAGE_MAP: Record<string, ResolvedLanguage> = {
  telangana: 'Telugu',
  'andhra pradesh': 'Telugu',
  delhi: 'Hindi',
  'nct of delhi': 'Hindi',
  'uttar pradesh': 'Hindi',
  bihar: 'Hindi',
  rajasthan: 'Hindi',
  'madhya pradesh': 'Hindi',
  haryana: 'Hindi',
  jharkhand: 'Hindi',
  chhattisgarh: 'Hindi',
  uttarakhand: 'Hindi',
  'himachal pradesh': 'Hindi',
  chandigarh: 'Hindi',
  'tamil nadu': 'Tamil',
  puducherry: 'Tamil',
  pondicherry: 'Tamil',
  karnataka: 'Kannada',
  kerala: 'Malayalam',
  lakshadweep: 'Malayalam',
  maharashtra: 'Marathi',
  goa: 'Marathi',
  'west bengal': 'Bengali',
  tripura: 'Bengali',
  gujarat: 'Gujarati',
  'dadra & nagar haveli and daman & diu': 'Gujarati',
  'dadra and nagar haveli': 'Gujarati',
  'daman and diu': 'Gujarati',
  punjab: 'Punjabi',
  odisha: 'Odia',
  orissa: 'Odia',
  assam: 'Assamese',
  'jammu & kashmir': 'Urdu',
  'jammu and kashmir': 'Urdu',
  ladakh: 'Urdu',
};

export function detectStateRegionalLanguage(
  stateName?: string,
  stateCode?: string
): ResolvedLanguage {
  const cleanCode = (stateCode ?? '').trim().toUpperCase();
  if (cleanCode && STATE_CODE_LANGUAGE_MAP[cleanCode]) {
    return STATE_CODE_LANGUAGE_MAP[cleanCode];
  }

  const cleanName = (stateName ?? '').trim().toLowerCase();
  if (cleanName && STATE_NAME_LANGUAGE_MAP[cleanName]) {
    return STATE_NAME_LANGUAGE_MAP[cleanName];
  }

  for (const [key, lang] of Object.entries(STATE_NAME_LANGUAGE_MAP)) {
    if (cleanName.includes(key)) {
      return lang;
    }
  }

  return 'Hindi';
}

export function resolveStationLanguage(
  stateName: string,
  stateCode: string,
  preference: LanguagePreference = 'AUTO'
): ResolvedLanguageInfo {
  const autoLang = detectStateRegionalLanguage(stateName, stateCode);
  const chosen: ResolvedLanguage = preference === 'AUTO' ? autoLang : preference;
  const meta = LANGUAGE_METADATA[chosen] ?? LANGUAGE_METADATA.Hindi;

  return {
    ...meta,
    isAutomatic: preference === 'AUTO',
    detectedFromState: stateName && stateName !== 'UNKNOWN' ? stateName : 'Indian Railways Standard',
  };
}

export interface CharacterVoiceProfile {
  id: RadioCharacter;
  title: string;
  shortRole: string;
  browserPitch: number;
  browserRate: number;
  voiceSlotIndex: number;
}

export const RADIO_CHARACTER_PROFILES: CharacterVoiceProfile[] = [
  {
    id: 'STATION_MASTER',
    title: 'Station Master',
    shortRole: 'Command & Clearance',
    browserPitch: 0.9,
    browserRate: 0.96,
    voiceSlotIndex: 0,
  },
  {
    id: 'LOCO_PILOT',
    title: 'Loco Pilot',
    shortRole: 'Lead Cab Radio',
    browserPitch: 1.0,
    browserRate: 1.04,
    voiceSlotIndex: 1,
  },
  {
    id: 'ASSISTANT_LOCO_PILOT',
    title: 'Asst. Loco Pilot',
    shortRole: 'Signal & Speed Call',
    browserPitch: 1.14,
    browserRate: 1.07,
    voiceSlotIndex: 2,
  },
  {
    id: 'TRAIN_GUARD',
    title: 'Train Guard',
    shortRole: 'Brake Van & Ready',
    browserPitch: 1.06,
    browserRate: 0.98,
    voiceSlotIndex: 3,
  },
  {
    id: 'SIGNAL_OPERATOR',
    title: 'Signal Operator',
    shortRole: 'Interlocking & Points',
    browserPitch: 0.95,
    browserRate: 1.0,
    voiceSlotIndex: 4,
  },
  {
    id: 'CONTROL_ROOM',
    title: 'Control Room',
    shortRole: 'Section Dispatcher',
    browserPitch: 0.86,
    browserRate: 1.05,
    voiceSlotIndex: 5,
  },
];

export const CHARACTER_NATIVE_LABELS: Record<
  ResolvedLanguage,
  Record<RadioCharacter, string>
> = {
  Telugu: {
    STATION_MASTER: 'స్టేషన్ మాస్టర్',
    LOCO_PILOT: 'లోకో పైలట్',
    ASSISTANT_LOCO_PILOT: 'సహాయ లోకో పైలట్',
    TRAIN_GUARD: 'రైలు గార్డు',
    SIGNAL_OPERATOR: 'సిగ్నల్ ఆపరేటర్',
    CONTROL_ROOM: 'రైల్వే కంట్రోల్ రూమ్',
  },
  Hindi: {
    STATION_MASTER: 'स्टेशन मास्टर',
    LOCO_PILOT: 'लोको पायलट',
    ASSISTANT_LOCO_PILOT: 'सहायक लोको पायलट',
    TRAIN_GUARD: 'ट्रेन गार्ड',
    SIGNAL_OPERATOR: 'सिग्नल ऑपरेटर',
    CONTROL_ROOM: 'रेलवे कंट्रोल रूम',
  },
  Tamil: {
    STATION_MASTER: 'நிலைய அதிகாரி',
    LOCO_PILOT: 'லோகோ பைலட்',
    ASSISTANT_LOCO_PILOT: 'உதவி லோகோ பைலட்',
    TRAIN_GUARD: 'ரயில் கார்டு',
    SIGNAL_OPERATOR: 'சிக்னல் ஆபரேட்டர்',
    CONTROL_ROOM: 'ரயில்வே கட்டுப்பாட்டு அறை',
  },
  Kannada: {
    STATION_MASTER: 'ನಿಲ್ದಾಣಾಧಿಕಾರಿ',
    LOCO_PILOT: 'ಲೋಕೋ ಪೈಲಟ್',
    ASSISTANT_LOCO_PILOT: 'ಸಹಾಯಕ ಲೋಕೋ ಪೈಲಟ್',
    TRAIN_GUARD: 'ರೈಲು ಗಾರ್ಡ್',
    SIGNAL_OPERATOR: 'ಸಿಗ್ನಲ್ ಆಪರೇಟರ್',
    CONTROL_ROOM: 'ರೈಲ್ವೆ ನಿಯಂತ್ರಣ ಕೊಠಡಿ',
  },
  Malayalam: {
    STATION_MASTER: 'സ്റ്റേഷൻ മാസ്റ്റർ',
    LOCO_PILOT: 'ലോക്കോ പൈലറ്റ്',
    ASSISTANT_LOCO_PILOT: 'സഹ ലോക്കോ പൈലറ്റ്',
    TRAIN_GUARD: 'ട്രെയിൻ ഗാർഡ്',
    SIGNAL_OPERATOR: 'സിഗ്നൽ ഓപ്പറേറ്റർ',
    CONTROL_ROOM: 'റെയിൽവേ കൺട്രോൾ റൂം',
  },
  Marathi: {
    STATION_MASTER: 'स्टेशन मास्टर',
    LOCO_PILOT: 'लोको पायलट',
    ASSISTANT_LOCO_PILOT: 'सहाय्यक लोको पायलट',
    TRAIN_GUARD: 'रेल्वे गार्ड',
    SIGNAL_OPERATOR: 'सिग्नल ऑपरेटर',
    CONTROL_ROOM: 'रेल्वे नियंत्रण कक्ष',
  },
  Bengali: {
    STATION_MASTER: 'স্টেশন মাস্টার',
    LOCO_PILOT: 'লোকো পাইলট',
    ASSISTANT_LOCO_PILOT: 'সহকারী লোকো পাইলট',
    TRAIN_GUARD: 'ট্রেন গার্ড',
    SIGNAL_OPERATOR: 'সিগন্যাল অপারেটর',
    CONTROL_ROOM: 'রেলওয়ে কন্ট্রোল রুম',
  },
  Gujarati: {
    STATION_MASTER: 'સ્ટેશન માસ્ટર',
    LOCO_PILOT: 'લોકો પાઇલટ',
    ASSISTANT_LOCO_PILOT: 'મદદનીશ લોકો પાઇલટ',
    TRAIN_GUARD: 'ટ્રેન ગાર્ડ',
    SIGNAL_OPERATOR: 'સિગ્નલ ઓપરેટર',
    CONTROL_ROOM: 'રેલવે કંટ્રોલ રૂમ',
  },
  Punjabi: {
    STATION_MASTER: 'ਸਟੇਸ਼ਨ ਮਾਸਟਰ',
    LOCO_PILOT: 'ਲੋਕੋ ਪਾਇਲਟ',
    ASSISTANT_LOCO_PILOT: 'ਸਹਾਇਕ ਲੋਕੋ ਪਾਇਲਟ',
    TRAIN_GUARD: 'ਰੇਲ ਗਾਰਡ',
    SIGNAL_OPERATOR: 'ਸਿਗਨਲ ਆਪਰੇਟਰ',
    CONTROL_ROOM: 'ਰੇਲਵੇ ਕੰਟਰੋਲ ਰੂਮ',
  },
  Odia: {
    STATION_MASTER: 'ଷ୍ଟେସନ ମାଷ୍ଟର',
    LOCO_PILOT: 'ଲୋକୋ ପାଇଲଟ୍',
    ASSISTANT_LOCO_PILOT: 'ସହକାରୀ ଲୋକୋ ପାଇଲଟ୍',
    TRAIN_GUARD: 'ଟ୍ରେନ୍ ଗାର୍ଡ',
    SIGNAL_OPERATOR: 'ସିଗ୍ନାଲ ଅପରେଟର',
    CONTROL_ROOM: 'ରେଳବାଇ କଣ୍ଟ୍ରୋଲ୍ ରୁମ୍',
  },
  Assamese: {
    STATION_MASTER: 'ষ্টেচন মাষ্টাৰ',
    LOCO_PILOT: 'লোকো পাইলট',
    ASSISTANT_LOCO_PILOT: 'সহকাৰী লোকো পাইলট',
    TRAIN_GUARD: 'ট্ৰেইন গাৰ্ড',
    SIGNAL_OPERATOR: 'চিগনেল অপাৰেটৰ',
    CONTROL_ROOM: 'ৰেলৱে কণ্ট্ৰল ৰুম',
  },
  Urdu: {
    STATION_MASTER: 'اسٹیشن ماسٹر',
    LOCO_PILOT: 'لوکو پائلٹ',
    ASSISTANT_LOCO_PILOT: 'اسسٹنٹ لوکو پائلٹ',
    TRAIN_GUARD: 'ٹرین گارڈ',
    SIGNAL_OPERATOR: 'سگنل آپریٹر',
    CONTROL_ROOM: 'ریلوے کنٹرول روم',
  },
  English: {
    STATION_MASTER: 'Station Master',
    LOCO_PILOT: 'Loco Pilot',
    ASSISTANT_LOCO_PILOT: 'Assistant Loco Pilot',
    TRAIN_GUARD: 'Train Guard',
    SIGNAL_OPERATOR: 'Signal Operator',
    CONTROL_ROOM: 'Railway Control Room',
  },
};

export function getLocalizedCharacterLabel(
  speaker: RadioCharacter,
  language: ResolvedLanguage
): string {
  return (
    CHARACTER_NATIVE_LABELS[language]?.[speaker] ??
    CHARACTER_NATIVE_LABELS.Hindi[speaker] ??
    speaker
  );
}
