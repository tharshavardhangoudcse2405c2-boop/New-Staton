import {
  getLocalizedCharacterLabel,
  LANGUAGE_METADATA,
  RADIO_CHARACTER_PROFILES,
  ResolvedLanguageInfo,
  resolveStationLanguage,
} from '../engine/languageConfig';
import {
  buildRegionalAnnouncement,
  buildRegionalFallbackDialogue,
} from '../engine/regionalDialogues';
import {
  RadioCharacter,
  RadioMessage,
  ResolvedLanguage,
  SignalAspect,
  WeatherCondition,
} from '../engine/types';
import { soundEngine } from './soundEffects';

export interface RadioDispatchInput {
  speaker: RadioCharacter;
  eventType: string;
  stationName: string;
  stationCode: string;
  simTimeStr: string;
  language?: ResolvedLanguage;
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

export interface AnnouncementDispatchInput {
  eventType: 'ARRIVING' | 'DELAYED' | 'DEPARTING' | 'PLATFORM_CHANGE' | 'EMERGENCY';
  stationName: string;
  stationCode: string;
  simTimeStr: string;
  language?: ResolvedLanguage;
  trainNumber: string;
  trainName: string;
  platformNumber?: number;
  delayMinutes?: number;
  origin?: string;
  destination?: string;
  extraContext?: string;
}

const PROFILE_BY_ID = new Map(RADIO_CHARACTER_PROFILES.map((p) => [p.id, p]));

class WalkieTalkieCommsManager {
  private radioEnabled = true;
  private announcementsEnabled = true;
  private preferOfflineVoice = false;
  private radioVolume = 0.8;
  private announcementVolume = 0.7;
  private activeLanguageInfo: ResolvedLanguageInfo = resolveStationLanguage(
    'Delhi',
    'DL',
    'AUTO'
  );
  private queue: Array<{
    msg: RadioMessage;
    onPlayState: (id: string, playing: boolean) => void;
  }> = [];
  private isPlaying = false;
  private currentAudio: HTMLAudioElement | null = null;
  private lastEventKey = '';
  private lastEventAt = 0;

  public setActiveLanguage(info: ResolvedLanguageInfo) {
    const changed = this.activeLanguageInfo.code !== info.code;
    this.activeLanguageInfo = info;
    if (changed) {
      this.stopCurrentPlayback();
    }
  }

  public getActiveLanguage(): ResolvedLanguageInfo {
    return this.activeLanguageInfo;
  }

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
    const key = `RAD:${input.speaker}:${input.eventType}:${input.trainNumber ?? ''}:${input.signalName ?? ''}`;
    const now = Date.now();
    if (key === this.lastEventKey && now - this.lastEventAt < 2200) {
      return;
    }
    this.lastEventKey = key;
    this.lastEventAt = now;

    const lang = input.language ?? this.activeLanguageInfo.code;
    const meta = LANGUAGE_METADATA[lang] ?? LANGUAGE_METADATA.Hindi;

    let text = '';
    let source: 'GEMINI' | 'LOCAL' = 'LOCAL';

    if (!this.preferOfflineVoice && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const resp = await fetch('/api/comms/dialogue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...input,
            targetLanguage: meta.label,
            targetScript: meta.scriptName,
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (typeof data.text === 'string' && data.text.trim().length > 0) {
            text = data.text.trim();
            source = 'GEMINI';
          }
        }
      } catch {
        // Offline fallback handled cleanly below
      }
    }

    if (!text) {
      text = buildRegionalFallbackDialogue({
        ...input,
        language: lang,
      });
      source = 'LOCAL';
    }

    const msg: RadioMessage = {
      id: `rad-${now}-${Math.floor(Math.random() * 999)}`,
      simTimeStr: input.simTimeStr,
      speaker: input.speaker,
      speakerLabel: getLocalizedCharacterLabel(input.speaker, lang),
      trainNumber: input.trainNumber,
      text,
      language: lang,
      languageLabel: meta.label,
      bcp47: meta.bcp47,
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
    const lang = input.language ?? this.activeLanguageInfo.code;
    const meta = LANGUAGE_METADATA[lang] ?? LANGUAGE_METADATA.Hindi;
    const text = buildRegionalAnnouncement({
      ...input,
      language: lang,
    });

    const msg: RadioMessage = {
      id: `pa-${now}-${Math.floor(Math.random() * 999)}`,
      simTimeStr: input.simTimeStr,
      speaker: 'STATION_MASTER',
      speakerLabel: meta.paHeader,
      trainNumber: input.trainNumber || undefined,
      text,
      language: lang,
      languageLabel: meta.label,
      bcp47: meta.bcp47,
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
      if (!this.preferOfflineVoice && typeof navigator !== 'undefined' && navigator.onLine) {
        playedGemini = await this.playGeminiRegionalTts(
          msg.text,
          msg.speaker,
          msg.languageLabel,
          msg.kind ?? 'RADIO',
          vol
        );
      }
      if (!playedGemini) {
        await this.playBrowserRegionalFallback(msg.text, msg.speaker, msg.bcp47, vol);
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

  private async playGeminiRegionalTts(
    speechText: string,
    speaker: RadioCharacter,
    languageLabel: string,
    kind: 'RADIO' | 'ANNOUNCEMENT',
    vol: number
  ): Promise<boolean> {
    try {
      const resp = await fetch('/api/comms/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: speechText,
          speaker,
          language: languageLabel,
          kind,
        }),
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

  private playBrowserRegionalFallback(
    speechText: string,
    speaker: RadioCharacter,
    bcp47: string,
    vol: number
  ): Promise<void> {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setTimeout(resolve, 1400);
        return;
      }

      const utter = new SpeechSynthesisUtterance(speechText);
      utter.lang = bcp47;
      utter.volume = vol;

      const profile = PROFILE_BY_ID.get(speaker) ?? RADIO_CHARACTER_PROFILES[0];
      const langPrefix = bcp47.split('-')[0].toLowerCase();
      const voices = window.speechSynthesis.getVoices();
      const matchingVoices = voices.filter((v) =>
        v.lang.toLowerCase().startsWith(langPrefix)
      );
      const indianFallbackVoices = voices.filter((v) =>
        v.lang.toLowerCase().includes('-in')
      );
      const pool = matchingVoices.length > 0 ? matchingVoices : indianFallbackVoices;
      if (pool.length > 0) {
        utter.voice = pool[profile.voiceSlotIndex % pool.length];
      }

      utter.pitch = profile.browserPitch;
      utter.rate = profile.browserRate;

      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      utter.onend = done;
      utter.onerror = done;
      setTimeout(done, 8000);
      window.speechSynthesis.speak(utter);
    });
  }
}

export const commsManager = new WalkieTalkieCommsManager();
