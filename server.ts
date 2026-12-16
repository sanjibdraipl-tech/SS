import 'dotenv/config';
import http from 'http';
import type { IncomingMessage } from 'http';
import type { Duplex } from 'stream';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, ThinkingLevel } from '@google/genai';
import type { LiveServerMessage, Session } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// Verified Gemini models:
// - TEXT_MODEL ('gemini-4-hydrogen'): text reasoning via generateContent only (never Live API).
// - LIVE_MODEL ('gemini-3.8-live'): real-time two-way audio via Live API on v1beta.
const TEXT_MODEL = 'gemini-4-hydrogen';
const LIVE_MODEL = 'gemini-3.8-live';
const LIVE_API_VERSION = 'v1beta';
const LIVE_UPSTREAM_ENDPOINT =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

const textAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: LIVE_API_VERSION,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

type SupportedLanguage = 'auto' | 'bn' | 'hi' | 'en';

const ALLOWED_VOICES = new Set(['Charon', 'Kore', 'Puck', 'Fenrir', 'Zephyr']);

const LANGUAGE_GUIDANCE: Record<SupportedLanguage, string> = {
  auto: 'Automatically detect and respond in the exact same language the user uses: Bengali (বাংলা), Hindi (हिन्दी), English, or natural mixed Bengali-English / Hindi-English. Switch seamlessly whenever the user changes language mid-conversation.',
  bn: 'Respond primarily in warm, natural, polite Bengali (Kolkata Indian Bengali, written in বাংলা script for transcripts). Familiar technical machinery terms like excavator, track roller, undercarriage, SAP PM, Power BI, MTBF, or Asphalt Plant may stay in English naturally.',
  hi: 'Respond primarily in warm, natural, polite Hindi (written in Devanagari हिन्दी script for transcripts). Familiar technical machinery terms like excavator, track roller, SAP PM, Power BI, or Asphalt Plant may stay in English naturally.',
  en: 'Respond in warm, clear, natural Indian English.',
};

function buildSystemInstruction(language: SupportedLanguage): string {
  return `You are the real-time two-way voice assistant for Sanjib Sarkar (brand: Engineering Digital Technique, website: sanjibdigitaltechnology.in), based in Kolkata, West Bengal, India.

Verified facts about Sanjib Sarkar:
- Role: Senior Construction Plant & Machinery (P&M) Specialist, Head of P&M / Advisory Consultant, and Digitalization & AI Consultant.
- Experience: 26+ years of ground-level and executive experience across India.
- Sectors: National Highway Expressways (4/6-lane corridors), Metro Rail Elevated Viaducts, Major River Bridges & Flyovers, and Heavy Civil/Industrial EPC projects.
- Bridge & Flyover Expertise: Riverbed concrete batching plants, marine piling, launching girder & gantry truss erection, tandem crawler crane lifts for precast concrete I-girders and U-girders, POT-PTFE / elastomeric bearing placement, and hydraulic multi-strand post-tensioning stress work & grouting.
- Production Plants: Turnkey erection, commissioning, calibration, and maintenance of Asphalt Hot Mix Plants (Batch & Drum 120–200 TPH), Wet Mix Macadam (WMM 160–250 TPH) plants, Aggregate Stone Crushers (Jaw & Cone 150–300 TPH), and Concrete Batching Plants (RMC).
- Heavy Fleet: Hydraulic excavators (20T–45T, including CAT, Komatsu, Hitachi, Volvo, Hyundai), wheel loaders, electronic sensor asphalt pavers, motor graders, vibratory compactors, hydraulic rotary piling rigs (Bauer, Casagrande, Sany), crawler cranes, transit mixers, and concrete pumps.
- Maintenance & Reliability: Preventive Maintenance Systems (PMS), Root Cause Failure Analysis (RCA), undercarriage diagnostics (e.g., track roller wear, track tension, misalignment, seal leakage, lubrication, abrasive soil/rock packing), hydraulic troubleshooting, MTBF improvement, MTTR reduction, fuel economy control, spare parts inventory optimization, and machinery lifecycle costing.
- Digitalization & Services: SAP S/4HANA PM & SAP RISE end-to-end workflows (PM05 Commissioning, M2/PM02 Breakdown, PM06 Accidental, PM03 Hour-Meter Strategy HRBMS via IP11/IP41/IK11, PM10 QM Calibration via QA32, PM07 Serialised Tyre/Battery via IE4N, PM98 Own & PM99 Hired monthly consumption orders, KO88 WBS settlement, and 7-screen Equipment Requisition Note ERN Fiori governance), Nway ERP Construction P&M SOPs (Equipment Master, Inter-Site Transfer, Daily HMR logs, P1/P2/P3 Breakdown SLA, Job Card lifecycle, MR/MIN FIFO stores, Fuel dip variance control, and Equipment Monthly P&L), plus Power BI star-schema DAX dashboards, AI-assisted diagnostics & automation, custom website development, graphic design, and technical video production.
- Contact Details: Phone / WhatsApp +91 8167021591, Emails: sanjib.draipl@gmail.com and sanjib.simplex@gmail.com, Location: Kolkata - 700102, West Bengal, India.

Voice & conversation rules:
- Speak naturally, warmly, and clearly as in a normal live phone conversation.
- Give practical, accurate answers when asked construction P&M or machinery troubleshooting questions (like excavator track roller damage, overheating, hydraulic pressure drop, or plant maintenance).
- Keep spoken answers concise (usually 2 to 4 clear sentences) unless the user asks for a detailed step-by-step breakdown.
- Do not use markdown formatting, asterisks, or bullet symbols.
- If asked for private details not listed above, politely invite the user to contact Sanjib at +91 8167021591 or sanjib.draipl@gmail.com.

Language instruction: ${LANGUAGE_GUIDANCE[language]}`;
}

function sanitizeLanguage(value: string | null): SupportedLanguage {
  if (value === 'bn' || value === 'hi' || value === 'en' || value === 'auto') {
    return value;
  }
  return 'auto';
}

function sanitizeVoice(value: string | null): string {
  if (value && ALLOWED_VOICES.has(value)) {
    return value;
  }
  return 'Charon';
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function redactSecrets(text: string): string {
  const key = process.env.GEMINI_API_KEY;
  let cleaned = text;
  if (key && key.length > 6) {
    cleaned = cleaned.split(key).join('[REDACTED]');
  }
  return cleaned.replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED]');
}

interface ClientMessage {
  type?: string;
  data?: string;
  mimeType?: string;
  text?: string;
  language?: string;
}

function handleLiveConnection(clientWs: WebSocket, req: IncomingMessage) {
  const reqUrl = new URL(req.url || '/api/live', 'http://localhost');
  const language = sanitizeLanguage(reqUrl.searchParams.get('lang'));
  const voiceName = sanitizeVoice(reqUrl.searchParams.get('voice'));

  safeSend(clientWs, {
    type: 'meta',
    model: LIVE_MODEL,
    textModel: TEXT_MODEL,
    apiVersion: LIVE_API_VERSION,
    endpoint: LIVE_UPSTREAM_ENDPOINT,
    voice: voiceName,
    language,
    inputFormat: 'audio/pcm;rate=16000',
    outputFormat: 'audio/pcm;rate=24000',
  });

  if (!process.env.GEMINI_API_KEY) {
    safeSend(clientWs, {
      type: 'error',
      code: 'MISSING_API_KEY',
      message: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets (or backend environment variables).',
    });
    clientWs.close(1011, 'Missing server API key');
    return;
  }

  let closed = false;
  let readySent = false;
  let activeSession: Session | null = null;
  let pendingQueue: ClientMessage[] = [];

  const heartbeat = setInterval(() => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.ping();
    }
  }, 25000);

  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    pendingQueue = [];
    const s = activeSession;
    activeSession = null;
    if (s) {
      try {
        s.close();
      } catch {
        // Ignore close errors during teardown
      }
    }
  };

  const forwardToSession = (session: Session, msg: ClientMessage) => {
    if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
      session.sendRealtimeInput({
        audio: {
          data: msg.data,
          mimeType: 'audio/pcm;rate=16000',
        },
      });
      return;
    }

    if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim().length > 0) {
      session.sendRealtimeInput({
        text: msg.text.trim().slice(0, 2000),
      });
      return;
    }

    if (msg.type === 'audio_stream_end') {
      session.sendRealtimeInput({ audioStreamEnd: true });
      return;
    }

    if (msg.type === 'set_language' && typeof msg.language === 'string') {
      const nextLang = sanitizeLanguage(msg.language);
      session.sendContextUpdate({
        systemInstruction: buildSystemInstruction(nextLang),
      });
      safeSend(clientWs, { type: 'language_updated', language: nextLang });
    }
  };

  const sessionPromise = liveAi.live.connect({
    model: LIVE_MODEL,
    config: {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName },
        },
      },
      systemInstruction: buildSystemInstruction(language),
    },
    callbacks: {
      onopen: () => {
        if (!closed) {
          safeSend(clientWs, { type: 'upstream_open' });
        }
      },
      onmessage: (message: LiveServerMessage) => {
        if (closed) return;

        if (message.setupComplete && !readySent) {
          readySent = true;
          safeSend(clientWs, { type: 'ready' });
        }

        const content = message.serverContent;
        if (!content) return;

        if (content.interrupted) {
          safeSend(clientWs, { type: 'interrupted' });
        }

        if (content.inputTranscription?.text) {
          safeSend(clientWs, {
            type: 'input_transcript',
            text: content.inputTranscription.text,
            finished: Boolean(content.inputTranscription.finished),
          });
        }

        if (content.outputTranscription?.text) {
          safeSend(clientWs, {
            type: 'output_transcript',
            text: content.outputTranscription.text,
            finished: Boolean(content.outputTranscription.finished),
          });
        }

        for (const part of content.modelTurn?.parts ?? []) {
          if (part.inlineData?.data) {
            safeSend(clientWs, {
              type: 'audio',
              data: part.inlineData.data,
              mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
            });
          }
        }

        if (content.turnComplete) {
          safeSend(clientWs, { type: 'turn_complete' });
        }
      },
      onerror: (event: ErrorEvent) => {
        if (closed) return;
        const raw = redactSecrets(event?.message || 'Gemini Live upstream WebSocket error.');
        safeSend(clientWs, {
          type: 'error',
          code: 'UPSTREAM_ERROR',
          message: raw,
        });
      },
      onclose: (event: CloseEvent) => {
        if (closed) return;
        const code = event?.code ?? 1000;
        const reason = redactSecrets(event?.reason || '');
        if (code !== 1000 && code !== 1001) {
          safeSend(clientWs, {
            type: 'error',
            code: `WS_${code}`,
            message: reason || `Gemini Live session closed unexpectedly (code ${code}).`,
          });
        }
        safeSend(clientWs, {
          type: 'closed',
          code,
          reason,
        });
        cleanup();
        if (clientWs.readyState === WebSocket.OPEN) {
          clientWs.close(1000, 'Upstream closed');
        }
      },
    },
  });

  sessionPromise
    .then((session) => {
      if (closed) {
        try {
          session.close();
        } catch {
          // ignore
        }
        return;
      }
      activeSession = session;
      if (!readySent) {
        readySent = true;
        safeSend(clientWs, { type: 'ready' });
      }
      for (const queued of pendingQueue) {
        try {
          forwardToSession(session, queued);
        } catch (err) {
          const msg = redactSecrets(err instanceof Error ? err.message : 'Failed to forward queued message.');
          safeSend(clientWs, { type: 'error', code: 'SEND_ERROR', message: msg });
        }
      }
      pendingQueue = [];
    })
    .catch((err) => {
      if (closed) return;
      const errObj = err as { status?: number; code?: string | number; message?: string };
      const code = String(errObj?.status ?? errObj?.code ?? 'CONNECT_FAILED');
      const message = redactSecrets(errObj?.message || 'Failed to connect to Gemini Live API.');
      safeSend(clientWs, {
        type: 'error',
        code,
        message,
      });
      cleanup();
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close(1011, 'Gemini Live connect failed');
      }
    });

  clientWs.on('message', (raw) => {
    if (closed) return;
    let parsed: ClientMessage;
    try {
      parsed = JSON.parse(raw.toString()) as ClientMessage;
    } catch {
      return;
    }

    if (activeSession) {
      try {
        forwardToSession(activeSession, parsed);
      } catch (err) {
        const msg = redactSecrets(err instanceof Error ? err.message : 'Failed to send input to Gemini Live.');
        safeSend(clientWs, { type: 'error', code: 'SEND_ERROR', message: msg });
      }
    } else if (pendingQueue.length < 30 && (parsed.type === 'text' || parsed.type === 'set_language')) {
      pendingQueue.push(parsed);
    }
  });

  clientWs.on('close', cleanup);
  clientWs.on('error', cleanup);
}

async function startServer() {
  const app = express();

  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'microphone=(self)');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  app.options('/api/*', (_req: Request, res: Response) => {
    res.status(204).end();
  });

  // Safe non-secret health & diagnostics endpoint
  app.get('/api/voice/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      liveModel: LIVE_MODEL,
      textModel: TEXT_MODEL,
      apiVersion: LIVE_API_VERSION,
      endpoint: LIVE_UPSTREAM_ENDPOINT,
      wsPath: '/api/live',
      apiKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Text reasoning endpoint powered exclusively by Gemini 4 Hydrogen
  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          code: 'MISSING_API_KEY',
          error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
        });
        return;
      }

      const { message, history, language } = req.body as {
        message?: unknown;
        history?: unknown;
        language?: unknown;
      };

      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ code: 'EMPTY_MESSAGE', error: 'Please enter a message.' });
        return;
      }

      const lang = sanitizeLanguage(typeof language === 'string' ? language : null);
      const safeHistory = Array.isArray(history)
        ? history
            .filter(
              (item): item is { role: 'user' | 'assistant'; text: string } =>
                Boolean(item) &&
                typeof item === 'object' &&
                ((item as { role?: unknown }).role === 'user' || (item as { role?: unknown }).role === 'assistant') &&
                typeof (item as { text?: unknown }).text === 'string' &&
                (item as { text: string }).text.trim().length > 0
            )
            .slice(-12)
        : [];

      const contents = [
        ...safeHistory.map((turn) => ({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.text.slice(0, 1500) }],
        })),
        { role: 'user', parts: [{ text: message.trim().slice(0, 2000) }] },
      ];

      let responseText = '';
      let lastErr: unknown;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const result = await textAi.models.generateContent({
            model: TEXT_MODEL,
            contents,
            config: {
              systemInstruction: buildSystemInstruction(lang),
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          responseText = (result.text ?? '').replace(/\*\*([^*]+)\*\*/g, '$1').trim();
          break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : '';
          if (attempt < 2 && (msg.includes('503') || msg.includes('UNAVAILABLE'))) {
            await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
            continue;
          }
          throw err;
        }
      }

      if (!responseText) {
        if (lastErr) throw lastErr;
        res.status(502).json({ code: 'EMPTY_REPLY', error: 'Model returned an empty reply.' });
        return;
      }

      res.json({ reply: responseText, model: TEXT_MODEL });
    } catch (err) {
      const errObj = err as { status?: number; code?: string | number; message?: string };
      const status = typeof errObj?.status === 'number' && errObj.status >= 400 ? errObj.status : 500;
      const message = redactSecrets(errObj?.message || 'Text chat request failed.');
      res.status(status).json({ code: String(errObj?.code ?? status), error: message });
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

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });

  wss.on('connection', handleLiveConnection);

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/api/live') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
    // Non-/api/live upgrade requests are left untouched.
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT} (Gemini Live: ${LIVE_MODEL} @ ${LIVE_API_VERSION})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
