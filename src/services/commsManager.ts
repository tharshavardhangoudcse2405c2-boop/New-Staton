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
        englishText: `Attention Loco Pilots, ${sig} green lamp has failed. Expect YELLOW caution aspect only.`,
        hindiSpeechText: `सभी लोको पायलट ध्यान दें, ${sig} का हरा बल्ब खराब है। केवल पीले कॉशन सिग्नल का पालन करें।`,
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

class WalkieTalkieCommsManager {
  private radioEnabled = true;
  private volume = 0.8;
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
    if (!enabled) {
      this.stopCurrentPlayback();
    }
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.currentAudio) {
      this.currentAudio.volume = this.volume;
    }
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
    // Deduplicate bursts within 2.5 seconds for identical train+event
    const key = `${input.eventType}:${input.trainNumber ?? ''}:${input.signalName ?? ''}`;
    const now = Date.now();
    if (key === this.lastEventKey && now - this.lastEventAt < 2500) {
      return;
    }
    this.lastEventKey = key;
    this.lastEventAt = now;

    let englishText = '';
    let hindiSpeechText = '';
    let source: 'GEMINI' | 'LOCAL' = 'LOCAL';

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
      // Fallback handled cleanly below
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
    };

    onMessageCreated(msg);

    if (this.radioEnabled) {
      this.queue.push({ msg, onPlayState });
      this.processQueue();
    }
  }

  private async processQueue() {
    if (this.isPlaying || !this.radioEnabled) return;
    const next = this.queue.shift();
    if (!next) return;

    this.isPlaying = true;
    const { msg, onPlayState } = next;
    onPlayState(msg.id, true);
    soundEngine.playRadioSquelch('START');

    try {
      const playedGeminiTts = await this.playGeminiHindiTts(msg.hindiSpeechText, msg.speaker);
      if (!playedGeminiTts) {
        await this.playBrowserHindiFallback(msg.hindiSpeechText, msg.speaker);
      }
    } finally {
      soundEngine.playRadioSquelch('END');
      onPlayState(msg.id, false);
      this.isPlaying = false;
      if (this.queue.length > 0 && this.radioEnabled) {
        setTimeout(() => this.processQueue(), 220);
      }
    }
  }

  private async playGeminiHindiTts(
    hindiText: string,
    speaker: RadioCharacter
  ): Promise<boolean> {
    if (!this.radioEnabled) return false;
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
        audio.volume = this.volume;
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

  private playBrowserHindiFallback(hindiText: string, speaker: RadioCharacter): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !this.radioEnabled) {
        setTimeout(resolve, 1400);
        return;
      }

      const utter = new SpeechSynthesisUtterance(hindiText);
      utter.lang = 'hi-IN';
      utter.volume = this.volume;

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

      // Distinct pitch & rate for the 3 AI characters
      utter.pitch = speaker === 'STATION_MASTER' ? 0.92 : speaker === 'LOCO_PILOT' ? 1.05 : 1.15;
      utter.rate = speaker === 'LOCO_PILOT' ? 1.06 : 0.98;

      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      utter.onend = done;
      utter.onerror = done;
      setTimeout(done, 7000);
      window.speechSynthesis.speak(utter);
    });
  }
}

export const commsManager = new WalkieTalkieCommsManager();
