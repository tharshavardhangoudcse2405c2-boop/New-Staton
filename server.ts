import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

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

const SPEAKER_VOICE_MAP: Record<string, { voiceName: string; style: string }> = {
  STATION_MASTER: {
    voiceName: 'Charon',
    style:
      'Calm, authoritative senior Indian Railway Station Master speaking natural Indian Hindi over station VHF radio, clear steady pace',
  },
  LOCO_PILOT: {
    voiceName: 'Fenrir',
    style:
      'Alert, focused Indian Railway Loco Pilot speaking natural Indian Hindi from a locomotive cab radio, crisp and professional',
  },
  TRAIN_GUARD: {
    voiceName: 'Puck',
    style:
      'Clear, polite Indian Railway Train Manager Guard speaking natural Indian Hindi on walkie-talkie, steady and articulate',
  },
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Generate contextual English + natural Hindi radio dialogue via Gemini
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
        stationName,
        stationCode,
        trainNumber,
        trainName,
        platformName,
        signalName,
        signalAspect,
        weather,
        extraContext,
      } = req.body ?? {};

      const prompt = [
        `Role: ${speaker || 'STATION_MASTER'}`,
        `Event: ${eventType || 'STATUS_UPDATE'}`,
        `Station: ${stationName || 'Station'} (${stationCode || 'STN'})`,
        `Train: ${trainNumber || '00000'} ${trainName || ''}`,
        platformName ? `Platform/Track: ${platformName}` : '',
        signalName ? `Signal: ${signalName} (${signalAspect || 'RED'})` : '',
        weather ? `Weather: ${weather}` : '',
        extraContext ? `Context: ${extraContext}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are simulating authentic Indian Railways VHF walkie-talkie radio communication. ' +
            'Generate ONE short, realistic radio transmission (1-2 sentences, under 22 words). ' +
            'Output JSON with two fields: ' +
            '1) "englishText": Natural, clear operational English subtitle for display on screen. Never use Hindi words in englishText except official Indian station/train names. ' +
            '2) "hindiSpeechText": Natural spoken Indian Hindi (Devanagari script) conveying the exact same operational message as spoken by Indian railway staff (you may keep numeric train numbers and standard terms like "Station Master", "Platform", "Signal", "Route", "Caution" naturally as Indian railway staff speak).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              englishText: { type: Type.STRING },
              hindiSpeechText: { type: Type.STRING },
            },
            required: ['englishText', 'hindiSpeechText'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw);
      return res.json({
        englishText: String(parsed.englishText || ''),
        hindiSpeechText: String(parsed.hindiSpeechText || ''),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate radio dialogue';
      console.error('[comms/dialogue error]', msg);
      return res.status(500).json({ error: msg });
    }
  });

  // Synthesize natural Hindi speech audio via Gemini 3.8 Flash Lite TTS
  app.post('/api/comms/tts', async (req, res) => {
    if (!ttsAi) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in environment.',
      });
    }

    try {
      const { text, speaker } = req.body ?? {};
      if (!text || typeof text !== 'string') {
        return res.status(400).json({ error: 'Missing speech text' });
      }

      const voiceProfile = SPEAKER_VOICE_MAP[speaker] || SPEAKER_VOICE_MAP.STATION_MASTER;

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style: voiceProfile.style,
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
      const msg = err instanceof Error ? err.message : 'Failed to synthesize Hindi speech';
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
