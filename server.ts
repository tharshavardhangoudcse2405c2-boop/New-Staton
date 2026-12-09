import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ensureDatabaseLoaded,
  getAuditReport,
  getStationByCode,
  getStationServices,
  getTrainByNumber,
  queryStations,
  queryTrains,
  refreshDatabaseFromSources,
} from './server/db/store.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function createAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function createTtsClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const ai = createAiClient();
const ttsAi = createTtsClient();

const SPEAKER_VOICE_MAP: Record<
  string,
  { voiceName: string; roleDescription: (language: string) => string }
> = {
  STATION_MASTER: {
    voiceName: 'Charon',
    roleDescription: (lang) =>
      `Calm, authoritative senior Indian Railway Station Master speaking natural ${lang} over station VHF radio, clear steady pace`,
  },
  LOCO_PILOT: {
    voiceName: 'Fenrir',
    roleDescription: (lang) =>
      `Alert, focused Indian Railway Loco Pilot speaking natural ${lang} from a locomotive cab radio, crisp and professional`,
  },
  ASSISTANT_LOCO_PILOT: {
    voiceName: 'Zephyr',
    roleDescription: (lang) =>
      `Attentive Indian Railway Assistant Loco Pilot calling signal aspects and caution speeds in natural ${lang} from the cab`,
  },
  TRAIN_GUARD: {
    voiceName: 'Puck',
    roleDescription: (lang) =>
      `Steady, articulate Indian Railway Train Guard speaking natural ${lang} from the rear brake van walkie-talkie`,
  },
  SIGNAL_OPERATOR: {
    voiceName: 'Kore',
    roleDescription: (lang) =>
      `Precise, methodical Indian Railway Signal Cabin Operator speaking natural ${lang} over yard interlocking intercom`,
  },
  CONTROL_ROOM: {
    voiceName: 'Charon',
    roleDescription: (lang) =>
      `Brisk, decisive Divisional Railway Control Room Section Controller speaking natural ${lang} with urgent operational clarity`,
  },
  ANNOUNCEMENT: {
    voiceName: 'Kore',
    roleDescription: (lang) =>
      `Clear, polite Indian Railway platform public address announcer speaking natural ${lang} steadily for station passengers`,
  },
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Load persistent All-India station and real train database at startup
  const loadedDb = ensureDatabaseLoaded();
  console.log(
    `[Railway DB] Loaded ${loadedDb.stations.length} stations & ${loadedDb.trains.length} real train schedules.`
  );

  // Station Directory API (Server-side search & pagination across all imported Indian stations)
  app.get('/api/stations', (req, res) => {
    const result = queryStations({
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      state: typeof req.query.state === 'string' ? req.query.state : undefined,
      zone: typeof req.query.zone === 'string' ? req.query.zone : undefined,
      division: typeof req.query.division === 'string' ? req.query.division : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      verifiedOnly: req.query.verifiedOnly === 'true',
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 48,
    });
    return res.json(result);
  });

  // Administrative Database Audit Endpoint
  app.get('/api/stations/audit', (_req, res) => {
    return res.json(getAuditReport());
  });

  // Re-run import from raw sources and refresh persistent DB
  app.post('/api/stations/import', (_req, res) => {
    try {
      const audit = refreshDatabaseFromSources();
      return res.json({ ok: true, audit });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Database import failed';
      return res.status(500).json({ ok: false, error: msg });
    }
  });

  // Single station metadata lookup
  app.get('/api/stations/:code', (req, res) => {
    const station = getStationByCode(req.params.code);
    if (!station) {
      return res.status(404).json({ error: `Station ${req.params.code} not found` });
    }
    return res.json(station);
  });

  // Station-wise real train services & connected route distribution
  app.get('/api/stations/:code/services', (req, res) => {
    const limit = req.query.limit ? Number(req.query.limit) : 60;
    const services = getStationServices(req.params.code, limit);
    if (!services) {
      return res.status(404).json({ error: `Station ${req.params.code} not found` });
    }
    return res.json(services);
  });

  // Real Indian Railways train directory search
  app.get('/api/trains', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const category = typeof req.query.category === 'string' ? req.query.category : 'ALL';
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 40;
    return res.json(queryTrains(q, category, page, pageSize));
  });

  app.get('/api/trains/:number', (req, res) => {
    const train = getTrainByNumber(req.params.number);
    if (!train) {
      return res.status(404).json({ error: `Train ${req.params.number} not found` });
    }
    return res.json(train);
  });

  // Generate contextual regional-language radio dialogue via Gemini
  app.post('/api/comms/dialogue', async (req, res) => {
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in environment.',
      });
    }

    try {
      const {
        speaker,
        eventType,
        targetLanguage,
        targetScript,
        stationName,
        stationCode,
        trainNumber,
        trainName,
        platformName,
        signalName,
        signalAspect,
        weather,
        delayMinutes,
        speedLimitKmh,
        extraContext,
      } = req.body ?? {};

      const lang = typeof targetLanguage === 'string' && targetLanguage.trim() ? targetLanguage : 'Hindi';
      const scriptHint =
        typeof targetScript === 'string' && targetScript.trim() ? targetScript : `${lang} script`;

      const prompt = [
        `Target Language: ${lang} (${scriptHint})`,
        `Speaking Staff Role: ${speaker || 'STATION_MASTER'}`,
        `Operational Event: ${eventType || 'STATUS_UPDATE'}`,
        `Station: ${stationName || 'Station'} (${stationCode || 'STN'})`,
        trainNumber ? `Train: ${trainNumber} ${trainName || ''}` : '',
        platformName ? `Platform/Line: ${platformName}` : '',
        signalName ? `Signal: ${signalName} (${signalAspect || 'RED'})` : '',
        delayMinutes ? `Delay: ${delayMinutes} minutes` : '',
        speedLimitKmh ? `Speed Restriction: ${speedLimitKmh} km/h` : '',
        weather ? `Weather: ${weather}` : '',
        extraContext ? `Context: ${extraContext}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const isEnglish = lang.toLowerCase() === 'english';
      const languageRules = isEnglish
        ? 'Write in clear, authentic Indian Railways operational English.'
        : `Write EXCLUSIVELY in natural spoken ${lang} using ${scriptHint}. ` +
          `Do NOT include English sentences or random Latin-script words—transliterate train and station names smoothly into ${scriptHint}, and express railway terms (platform, signal, route, delay, caution) naturally in ${lang}. Keep numeric train numbers and numbers as digits (e.g., 12723, 3).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You simulate authentic Indian Railways VHF walkie-talkie operations among Station Master, Loco Pilot, Assistant Loco Pilot, Train Guard, Signal Operator, and Control Room. ' +
            'Generate ONE concise, realistic operational radio message (1-2 sentences, under 24 words) matching the exact speaking character role and event. ' +
            languageRules +
            ' Output JSON with a single field "text" containing the exact message that will be both spoken aloud and shown as the matching subtitle.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
            },
            required: ['text'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      return res.json({
        text: String(parsed.text || ''),
        language: lang,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate radio dialogue';
      console.error('[comms/dialogue error]', msg);
      return res.status(500).json({ error: msg });
    }
  });

  // Synthesize natural regional speech audio via Gemini 3.8 Flash Lite TTS
  app.post('/api/comms/tts', async (req, res) => {
    if (!ttsAi) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in environment.',
      });
    }

    try {
      const { text, speaker, language, kind } = req.body ?? {};
      if (!text || typeof text !== 'string') {
        return res.status(400).json({ error: 'Missing speech text' });
      }

      const langLabel =
        typeof language === 'string' && language.trim() ? language : 'Indian Hindi';
      const voiceKey = kind === 'ANNOUNCEMENT' ? 'ANNOUNCEMENT' : speaker;
      const voiceProfile = SPEAKER_VOICE_MAP[voiceKey] || SPEAKER_VOICE_MAP.STATION_MASTER;

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style: voiceProfile.roleDescription(langLabel),
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voiceProfile.voiceName },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        return res.status(502).json({ error: 'No audio returned from TTS model' });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to synthesize regional speech';
      console.error('[comms/tts error]', msg);
      return res.status(500).json({ error: msg });
    }
  });

  // AI route advice explanation when player rejects or asks about interlocking rules
  app.post('/api/ai/route-advice', async (req, res) => {
    if (!ai) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in environment.',
      });
    }

    try {
      const { stationName, trainLabel, rejectedRoute, alternativeRoute, yardSummary } = req.body ?? {};
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Station: ${stationName}\nTrain: ${trainLabel}\nRejected Route: ${rejectedRoute}\nAlternative Proposed: ${alternativeRoute || 'None available'}\nYard State: ${yardSummary}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an Indian Railway AI Route Planning Assistant advising a Station Master. ' +
            'Explain in 1-2 concise, beginner-friendly English sentences why the rejected route was reconsidered and why the alternative (or holding at Home signal) is safer.',
        },
      });
      return res.json({ explanation: (response.text ?? '').trim() });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate route advice';
      return res.status(500).json({ error: msg });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bharatiya Rail Control server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
