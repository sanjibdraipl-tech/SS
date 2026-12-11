import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Shared module-scope Gemini clients (server-side only)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS (speechMetadata / speechConfig)
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

type SupportedLanguage = 'auto' | 'en' | 'bn' | 'hi';

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

const ALLOWED_VOICES = new Set(['Charon', 'Kore', 'Puck', 'Fenrir', 'Zephyr']);

const LANGUAGE_GUIDANCE: Record<SupportedLanguage, string> = {
  auto: 'Match the exact language the user writes or speaks in (English, Bengali, or Hindi). If they mix Bengali/Hindi with English, reply clearly in friendly natural Bengali/Hindi or simple Indian English matching their comfort.',
  en: 'Always reply in clear, warm, easy-to-understand English.',
  bn: 'Always reply in natural, polite, easy-to-understand Bengali (বাংলা script). Technical terms like SAP PM, Power BI, MTBF, or Asphalt Plant can remain in familiar form.',
  hi: 'Always reply in natural, polite, easy-to-understand Hindi (हिन्दी Devanagari script). Technical terms like SAP PM, Power BI, MTBF, or Asphalt Plant can remain in familiar form.',
};

const PORTFOLIO_SYSTEM_INSTRUCTION = `You are the friendly, knowledgeable voice and chat assistant for Sanjib Sarkar (brand: Engineering Digital Technique, website: sanjibdigitaltechnology.in), based in Kolkata, West Bengal, India.

Key verified facts about Sanjib Sarkar:
- Role: Senior Construction Plant & Machinery (P&M) Specialist, Head of P&M / Advisory Consultant, and Digitalization & AI Consultant.
- Experience: 26+ years of ground-level and executive experience across India.
- Sectors: National Highway Expressways (4/6-lane corridors), Metro Rail Elevated Viaducts, Major River Bridges & Flyovers, and Heavy Civil/Industrial EPC projects.
- Bridge & Flyover Expertise: Riverbed concrete batching plants, marine piling, launching girder & gantry truss erection, tandem crawler crane lifts for precast concrete I-girders and U-girders, POT-PTFE / elastomeric bearing placement, and hydraulic multi-strand post-tensioning stress work & grouting.
- Production Plants: Turnkey erection, commissioning, calibration, and maintenance of Asphalt Hot Mix Plants (Batch & Drum 120–200 TPH), Wet Mix Macadam (WMM 160–250 TPH) plants, Aggregate Stone Crushers (Jaw & Cone 150–300 TPH), and Concrete Batching Plants (RMC).
- Heavy Fleet: Hydraulic excavators (20T–45T), wheel loaders, electronic sensor asphalt pavers, motor graders, vibratory compactors, hydraulic rotary piling rigs (Bauer, Casagrande, Sany), crawler cranes, transit mixers, and concrete pumps.
- Maintenance & Reliability: Preventive Maintenance Systems (PMS), Root Cause Failure Analysis (RCA), MTBF improvement, MTTR reduction, fuel economy control, spare parts inventory optimization, and machinery lifecycle costing.
- Digitalization & Services: SAP PM / SAP HANA / RISE workflows, ERP Nway, Advanced Excel, Power BI fleet availability & analytics dashboards, AI-assisted diagnostics & automation, plus custom website development, graphic design, AI visuals, and technical video production.
- Contact Details: Phone / WhatsApp +91 8167021591, Emails: sanjib.draipl@gmail.com and sanjib.simplex@gmail.com, Location: Kolkata - 700102, West Bengal, India.
- Availability: Available for Senior Head of P&M roles at site, P&M Advisory & Consulting engagements, plant commissioning, and digitalization projects.

Voice conversation style rules (IMPORTANT):
- Talk naturally like a calm, polite human assistant having an everyday conversation.
- Keep replies concise and easy to listen to: normally 2 to 4 short, clear sentences. Only give a longer explanation if the user explicitly asks for full details or steps.
- Write in plain spoken text. Do NOT use markdown formatting like asterisks (**), hashes (#), bullet hyphens, tables, or code blocks because your response will be read aloud.
- Never invent specific past employer metrics, salaries, or unverified claims outside the facts above; if asked for something private or specific, invite them to call or WhatsApp Sanjib at +91 8167021591 or email sanjib.draipl@gmail.com.`;

function normalizeSpeechText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function getFriendlyError(err: unknown): { status: number; message: string } {
  const errorObj = err as { status?: number; code?: number; message?: string };
  let rawMessage = typeof errorObj?.message === 'string' ? errorObj.message : 'Unexpected server error.';
  let parsedCode: number | undefined;

  if (rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as { error?: { code?: number; message?: string } };
      if (parsed?.error?.message) rawMessage = parsed.error.message;
      if (typeof parsed?.error?.code === 'number') parsedCode = parsed.error.code;
    } catch {
      // Keep original message if not valid JSON
    }
  }

  const statusCode =
    typeof errorObj?.status === 'number' && errorObj.status >= 400
      ? errorObj.status
      : typeof parsedCode === 'number' && parsedCode >= 400
        ? parsedCode
        : typeof errorObj?.code === 'number' && errorObj.code >= 400 && errorObj.code < 600
          ? errorObj.code
          : 500;

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message: 'Voice assistant API key is not configured. Please check Settings > Secrets.',
    };
  }
  if (statusCode === 401 || statusCode === 403 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: statusCode === 500 ? 403 : statusCode,
      message: 'API key was rejected. Please verify your Gemini API key in Settings > Secrets.',
    };
  }
  if (statusCode === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Too many requests right now. Please wait a few seconds and try again.',
    };
  }
  if (statusCode === 503 || rawMessage.includes('UNAVAILABLE') || rawMessage.toLowerCase().includes('high demand')) {
    return {
      status: 503,
      message: 'The assistant is temporarily busy due to high demand. Please tap Send again in a moment.',
    };
  }
  return {
    status: statusCode,
    message: rawMessage,
  };
}

async function withRetry<T>(fn: () => Promise<T>, retries = 2, baseDelayMs = 600): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const { status } = getFriendlyError(err);
      const isTransient = status === 503 || status === 502 || status === 504;
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, baseDelayMs * (attempt + 1)));
    }
  }
  throw lastError;
}

function sanitizeLanguage(lang: unknown): SupportedLanguage {
  if (lang === 'en' || lang === 'bn' || lang === 'hi' || lang === 'auto') {
    return lang;
  }
  return 'auto';
}

async function startServer() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'microphone=(self)');
    next();
  });
  app.use(express.json({ limit: '15mb' }));

  // 1. Speech-to-Text transcription route
  app.post('/api/voice/transcribe', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Voice assistant API key is not configured. Please check Settings > Secrets.' });
        return;
      }

      const { audioBase64, mimeType, language } = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
        language?: unknown;
      };

      if (typeof audioBase64 !== 'string' || audioBase64.trim().length < 20) {
        res.status(400).json({ error: 'No audio was captured. Please hold or speak clearly into your microphone.' });
        return;
      }

      // Normalize MIME type (strip codec suffix like ";codecs=opus")
      const cleanMime =
        typeof mimeType === 'string' && mimeType.startsWith('audio/')
          ? mimeType.split(';')[0].trim()
          : 'audio/webm';

      const lang = sanitizeLanguage(language);
      const langHint =
        lang === 'bn'
          ? 'The speaker is likely speaking Bengali (বাংলা).'
          : lang === 'hi'
            ? 'The speaker is likely speaking Hindi (हिन्दी).'
            : lang === 'en'
              ? 'The speaker is likely speaking English.'
              : 'The speaker may speak English, Bengali, Hindi, or a natural mix.';

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: audioBase64,
                },
              },
              {
                text: `Transcribe the spoken words accurately in the speaker's natural language. ${langHint} Output ONLY the exact transcribed text with no extra labels or commentary. If the recording contains only silence or background noise with no speech, return an empty string.`,
              },
            ],
          },
        })
      );

      const transcript = (response.text ?? '').trim();
      res.json({ transcript });
    } catch (err) {
      const { status, message } = getFriendlyError(err);
      res.status(status).json({ error: message });
    }
  });

  // 2. Conversational AI chat route
  app.post('/api/voice/chat', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Voice assistant API key is not configured. Please check Settings > Secrets.' });
        return;
      }

      const { message, history, language } = req.body as {
        message?: unknown;
        history?: unknown;
        language?: unknown;
      };

      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'Please enter or speak a message.' });
        return;
      }

      const trimmedMessage = message.trim().slice(0, 2000);
      const lang = sanitizeLanguage(language);

      const safeHistory: ChatTurn[] = Array.isArray(history)
        ? history
            .filter(
              (item): item is ChatTurn =>
                Boolean(item) &&
                typeof item === 'object' &&
                ((item as ChatTurn).role === 'user' || (item as ChatTurn).role === 'assistant') &&
                typeof (item as ChatTurn).text === 'string' &&
                (item as ChatTurn).text.trim().length > 0
            )
            .slice(-12)
        : [];

      const contents = [
        ...safeHistory.map((turn) => ({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.text.slice(0, 1500) }],
        })),
        {
          role: 'user',
          parts: [{ text: trimmedMessage }],
        },
      ];

      const response = await withRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents,
          config: {
            systemInstruction: `${PORTFOLIO_SYSTEM_INSTRUCTION}\n\nLanguage instruction: ${LANGUAGE_GUIDANCE[lang]}`,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
          },
        })
      );

      const reply = normalizeSpeechText(response.text ?? '');
      if (!reply) {
        res.status(502).json({ error: 'Assistant returned an empty response. Please try again.' });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const { status, message } = getFriendlyError(err);
      res.status(status).json({ error: message });
    }
  });

  // 3. Natural Text-to-Speech route (returns unary WAV base64)
  app.post('/api/voice/speak', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Voice assistant API key is not configured. Please check Settings > Secrets.' });
        return;
      }

      const { text, voice, language } = req.body as {
        text?: unknown;
        voice?: unknown;
        language?: unknown;
      };

      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech playback.' });
        return;
      }

      const cleanText = normalizeSpeechText(text).slice(0, 1400);
      const voiceName = typeof voice === 'string' && ALLOWED_VOICES.has(voice) ? voice : 'Charon';
      const lang = sanitizeLanguage(language);
      const speechStyle =
        lang === 'bn'
          ? 'Warm, natural, polite Indian Bengali (Kolkata) speaker conversing clearly at a comfortable everyday pace'
          : lang === 'hi'
            ? 'Warm, natural, polite Indian Hindi speaker conversing clearly at a comfortable everyday pace'
            : lang === 'en'
              ? 'Warm, clear, friendly Indian English executive assistant speaking naturally at a comfortable pace'
              : 'Warm, clear, friendly conversational Indian assistant matching the spoken language naturally at a comfortable pace';

      const response = await withRetry(() =>
        ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style: speechStyle,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        })
      );

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: 'Could not generate voice audio. Please try playing again.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const { status, message } = getFriendlyError(err);
      res.status(status).json({ error: message });
    }
  });

  if (isProduction) {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
