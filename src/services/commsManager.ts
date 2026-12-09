import { RadioCharacter, RadioMessage, SignalAspect, WeatherCondition } from '../engine/types';
import { soundEngine } from './soundEffects';

export interface RadioDispatchInput {
  speaker: RadioCharacter;
  eventType: string;
  stationName: string;
  stationCode: string;
  simTimeStr: string;
  trainNumber?: string;
  trainName?: string;
  platformName?: string;
  signalName?: string;
  signalAspect?: SignalAspect;
  weather?: WeatherCondition;
  extraContext?: string;
}

export interface AnnouncementDispatchInput {
  eventType: 'ARRIVING' | 'DELAYED' | 'DEPARTING' | 'PLATFORM_CHANGE' | 'EMERGENCY';
  stationName: string;
  stationCode: string;
  simTimeStr: string;
  trainNumber: string;
  trainName: string;
  platformNumber?: number;
  delayMinutes?: number;
  origin?: string;
  destination?: string;
  extraContext?: string;
}

const CHARACTER_LABELS: Record<RadioCharacter, string> = {
  STATION_MASTER: 'Station Master AI',
  LOCO_PILOT: 'Loco Pilot AI',
  TRAIN_GUARD: 'Train Guard AI',
};

function buildFallbackDialogue(input: RadioDispatchInput): {
  englishText: string;
  hindiSpeechText: string;
} {
  const num = input.trainNumber ?? '';
  const name = input.trainName ?? '';
  const pf = input.platformName ?? 'the assigned platform';
  const sig = input.signalName ?? 'the signal';

  switch (input.eventType) {
    case 'TRAIN_APPROACHING':
      return {
        englishText: `Station Master, Train ${num} ${name} is approaching ${input.stationCode} outer home signal.`,
        hindiSpeechText: `स्टेशन मास्टर, गाड़ी संख्या ${num} ${name} ${input.stationName} के आउटर होम सिग्नल पर पहुँच रही है।`,
      };
    case 'ROUTE_ACCEPTED':
      return {
        englishText: `Train ${num}, your route for ${pf} has been locked. Watch the signal aspect carefully.`,
        hindiSpeechText: `गाड़ी संख्या ${num}, आपका ${pf} के लिए रूट लॉक कर दिया गया है। कृपया सिग्नल का ध्यान रखें।`,
      };
    case 'ROUTE_REJECTED':
      return {
        englishText: `Train ${num}, previous route cancelled due to yard planning. Stand by at RED Home signal.`,
        hindiSpeechText: `गाड़ी संख्या ${num}, पिछला रूट रद्द कर दिया गया है। कृपया लाल होम सिग्नल पर प्रतीक्षा करें।`,
      };
    case 'SIGNAL_CLEARED':
      return {
        englishText: `${sig} cleared to ${input.signalAspect ?? 'YELLOW'} for Train ${num}. Proceed with caution.`,
        hindiSpeechText: `गाड़ी संख्या ${num} के लिए ${sig} को ${
          input.signalAspect === 'GREEN' ? 'हरा' : 'पीला'
        } कर दिया गया है। सावधानी से आगे बढ़ें।`,
      };
    case 'READY_FOR_DEPARTURE':
      return {
        englishText: `Station Master, Train ${num} on ${pf} is complete and ready for departure.`,
        hindiSpeechText: `स्टेशन मास्टर, ${pf} पर खड़ी गाड़ी संख्या ${num} रवानगी के लिए पूरी तरह तैयार है।`,
      };
    case 'TRAIN_CLEARED':
      return {
        englishText: `Train ${num} has safely cleared ${input.stationCode} block section. Track clear.`,
        hindiSpeechText: `गाड़ी संख्या ${num} ने ${input.stationName} ब्लॉक सेक्शन सुरक्षित रूप से पार कर लिया है। लाइन साफ है।`,
      };
    case 'SIGNAL_FAULT':
      return {
        englishText: `Attention staff, ${sig} incident reported: ${input.extraContext ?? 'Operate with caution.'}`,
        hindiSpeechText: `सभी रेल कर्मचारी ध्यान दें, ${sig} पर तकनीकी सूचना प्राप्त हुई है। कृपया सावधानी से संचालन करें।`,
      };
    case 'SAFETY_BLOCKED':
      return {
        englishText: `Safety Interlock Alert: Signal change denied on ${sig}. Verify route lock and track occupancy.`,
        hindiSpeechText: `सेफ्टी इंटरलॉकिंग अलर्ट! ${sig} पर सिग्नल बदलना रोका गया है। कृपया रूट और ट्रैक की जांच करें।`,
      };
    default:
      return {
        englishText: `${CHARACTER_LABELS[input.speaker]} reporting normal operations at ${input.stationCode}.`,
        hindiSpeechText: `${input.stationName} स्टेशन पर सभी रेल संचालन सामान्य रूप से चल रहे हैं।`,
      };
  }
}

function buildAnnouncementText(input: AnnouncementDispatchInput): {
  englishText: string;
  hindiSpeechText: string;
} {
  const pf = input.platformNumber ? `Platform number ${input.platformNumber}` : 'the main platform';
  const pfHindi = input.platformNumber ? `प्लेटफॉर्म क्रमांक ${input.platformNumber}` : 'मुख्य प्लेटफॉर्म';

  switch (input.eventType) {
    case 'ARRIVING':
      return {
        englishText: `Attention passengers: Train ${input.trainNumber} ${input.trainName} from ${input.origin ?? 'Origin'} to ${input.destination ?? 'Destination'} is arriving shortly at ${input.stationName}.`,
        hindiSpeechText: `यात्रीगण कृपया ध्यान दें, गाड़ी संख्या ${input.trainNumber} ${input.trainName} कुछ ही समय में ${input.stationName} स्टेशन पर आ रही है।`,
      };
    case 'DELAYED':
      return {
        englishText: `Attention passengers: Train ${input.trainNumber} ${input.trainName} is running late by approximately ${input.delayMinutes ?? 10} minutes. We regret the inconvenience.`,
        hindiSpeechText: `यात्रीगण कृपया ध्यान दें, गाड़ी संख्या ${input.trainNumber} ${input.trainName} अपने निर्धारित समय से लगभग ${input.delayMinutes ?? 10} मिनट देरी से चल रही है। असुविधा के लिए खेद है।`,
      };
    case 'DEPARTING':
      return {
        englishText: `Attention passengers: Train ${input.trainNumber} ${input.trainName} standing on ${pf} is ready for departure toward ${input.destination ?? 'its destination'}.`,
        hindiSpeechText: `यात्रीगण कृपया ध्यान दें, ${pfHindi} पर खड़ी गाड़ी संख्या ${input.trainNumber} ${input.trainName} अपने गंतव्य के लिए प्रस्थान करने को तैयार है।`,
      };
    case 'PLATFORM_CHANGE':
      return {
        englishText: `Attention passengers: Train ${input.trainNumber} ${input.trainName} has been assigned to ${pf}. Please proceed safely via the foot overbridge.`,
        hindiSpeechText: `यात्रीगण कृपया ध्यान दें, गाड़ी संख्या ${input.trainNumber} ${input.trainName} ${pfHindi} पर आएगी। कृपया फुट ओवरब्रिज का उपयोग करें।`,
      };
    case 'EMERGENCY':
      return {
        englishText: `Station Announcement: Operational advisory for ${input.trainName}. Please follow platform staff instructions.`,
        hindiSpeechText: `यात्रीगण कृपया ध्यान दें, स्टेशन संचालन सूचना: कृपया प्लेटफॉर्म पर रेल कर्मचारियों के निर्देशों का पालन करें।`,
      };
  }
}

class WalkieTalkieCommsManager {
  private radioEnabled = true;
  private announcementsEnabled = true;
  private preferOfflineVoice = false;
  private radioVolume = 0.8;
  private announcementVolume = 0.7;
  private queue: Array<{
    msg: RadioMessage;
    onPlayState: (id: string, playing: boolean) => void;
  }> = [];
  private isPlaying = false;
  private currentAudio: HTMLAudioElement | null = null;
  private lastEventKey = '';
  private lastEventAt = 0;

  public setRadioEnabled(enabled: boolean) {
    this.radioEnabled = enabled;
    if (!enabled && !this.announcementsEnabled) {
      this.stopCurrentPlayback();
    }
  }

  public setAnnouncementsEnabled(enabled: boolean) {
    this.announcementsEnabled = enabled;
  }

  public setPreferOfflineVoice(prefer: boolean) {
    this.preferOfflineVoice = prefer;
  }

  public setVolume(vol: number) {
    this.radioVolume = Math.max(0, Math.min(1, vol));
    if (this.currentAudio) {
      this.currentAudio.volume = this.radioVolume;
    }
  }

  public setAnnouncementVolume(vol: number) {
    this.announcementVolume = Math.max(0, Math.min(1, vol));
  }

  public stopCurrentPlayback() {
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.queue = [];
    this.isPlaying = false;
  }

  public async dispatch(
    input: RadioDispatchInput,
    onMessageCreated: (msg: RadioMessage) => void,
    onPlayState: (id: string, playing: boolean) => void
  ) {
    const key = `RAD:${input.eventType}:${input.trainNumber ?? ''}:${input.signalName ?? ''}`;
    const now = Date.now();
    if (key === this.lastEventKey && now - this.lastEventAt < 2500) {
      return;
    }
    this.lastEventKey = key;
    this.lastEventAt = now;

    let englishText = '';
    let hindiSpeechText = '';
    let source: 'GEMINI' | 'LOCAL' = 'LOCAL';

    if (!this.preferOfflineVoice && navigator.onLine) {
      try {
        const resp = await fetch('/api/comms/dialogue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data.englishText && data.hindiSpeechText) {
            englishText = data.englishText;
            hindiSpeechText = data.hindiSpeechText;
            source = 'GEMINI';
          }
        }
      } catch {
        // Offline fallback handled cleanly below
      }
    }

    if (!englishText || !hindiSpeechText) {
      const fb = buildFallbackDialogue(input);
      englishText = fb.englishText;
      hindiSpeechText = fb.hindiSpeechText;
      source = 'LOCAL';
    }

    const msg: RadioMessage = {
      id: `rad-${now}-${Math.floor(Math.random() * 999)}`,
      simTimeStr: input.simTimeStr,
      speaker: input.speaker,
      speakerLabel: CHARACTER_LABELS[input.speaker],
      trainNumber: input.trainNumber,
      englishText,
      hindiSpeechText,
      isPlaying: false,
      source,
      kind: 'RADIO',
    };

    onMessageCreated(msg);

    if (this.radioEnabled) {
      this.queue.push({ msg, onPlayState });
      this.processQueue();
    }
  }

  public dispatchAnnouncement(
    input: AnnouncementDispatchInput,
    onMessageCreated: (msg: RadioMessage) => void,
    onPlayState: (id: string, playing: boolean) => void
  ) {
    const now = Date.now();
    const { englishText, hindiSpeechText } = buildAnnouncementText(input);
    const msg: RadioMessage = {
      id: `pa-${now}-${Math.floor(Math.random() * 999)}`,
      simTimeStr: input.simTimeStr,
      speaker: 'STATION_MASTER',
      speakerLabel: 'Station PA Announcement',
      trainNumber: input.trainNumber || undefined,
      englishText,
      hindiSpeechText,
      isPlaying: false,
      source: 'LOCAL',
      kind: 'ANNOUNCEMENT',
    };

    onMessageCreated(msg);

    if (this.announcementsEnabled) {
      this.queue.push({ msg, onPlayState });
      this.processQueue();
    }
  }

  private async processQueue() {
    if (this.isPlaying) return;
    const next = this.queue.shift();
    if (!next) return;

    const { msg, onPlayState } = next;
    const isPA = msg.kind === 'ANNOUNCEMENT';
    if ((isPA && !this.announcementsEnabled) || (!isPA && !this.radioEnabled)) {
      if (this.queue.length > 0) this.processQueue();
      return;
    }

    this.isPlaying = true;
    onPlayState(msg.id, true);

    if (isPA) {
      soundEngine.playStationChime();
    } else {
      soundEngine.playRadioSquelch('START');
    }

    try {
      const vol = isPA ? this.announcementVolume : this.radioVolume;
      let playedGemini = false;
      if (!this.preferOfflineVoice && navigator.onLine) {
        playedGemini = await this.playGeminiHindiTts(msg.hindiSpeechText, msg.speaker, vol);
      }
      if (!playedGemini) {
        await this.playBrowserHindiFallback(msg.hindiSpeechText, msg.speaker, vol);
      }
    } finally {
      if (!isPA) {
        soundEngine.playRadioSquelch('END');
      }
      onPlayState(msg.id, false);
      this.isPlaying = false;
      if (this.queue.length > 0) {
        setTimeout(() => this.processQueue(), 240);
      }
    }
  }

  private async playGeminiHindiTts(
    hindiText: string,
    speaker: RadioCharacter,
    vol: number
  ): Promise<boolean> {
    try {
      const resp = await fetch('/api/comms/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: hindiText, speaker }),
      });
      if (!resp.ok) return false;
      const data = await resp.json();
      if (!data.audioBase64) return false;

      return await new Promise<boolean>((resolve) => {
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        audio.volume = vol;
        this.currentAudio = audio;
        audio.onended = () => {
          this.currentAudio = null;
          resolve(true);
        };
        audio.onerror = () => {
          this.currentAudio = null;
          resolve(false);
        };
        audio.play().catch(() => {
          this.currentAudio = null;
          resolve(false);
        });
      });
    } catch {
      return false;
    }
  }

  private playBrowserHindiFallback(
    hindiText: string,
    speaker: RadioCharacter,
    vol: number
  ): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setTimeout(resolve, 1400);
        return;
      }

      const utter = new SpeechSynthesisUtterance(hindiText);
      utter.lang = 'hi-IN';
      utter.volume = vol;

      const voices = window.speechSynthesis.getVoices();
      const hindiVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('hi'));
      if (hindiVoices.length > 0) {
        const idx =
          speaker === 'STATION_MASTER'
            ? 0
            : speaker === 'LOCO_PILOT'
            ? 1 % hindiVoices.length
            : 2 % hindiVoices.length;
        utter.voice = hindiVoices[idx];
      }

      utter.pitch = speaker === 'STATION_MASTER' ? 0.92 : speaker === 'LOCO_PILOT' ? 1.05 : 1.15;
      utter.rate = speaker === 'LOCO_PILOT' ? 1.06 : 0.96;

      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      utter.onend = done;
      utter.onerror = done;
      setTimeout(done, 7500);
      window.speechSynthesis.speak(utter);
    });
  }
}

export const commsManager = new WalkieTalkieCommsManager();
