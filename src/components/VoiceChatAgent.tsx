import { useState, useRef, useEffect, useCallback, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  X,
  Trash2,
  MessageSquare,
  AlertCircle,
  ExternalLink,
  Activity,
  ChevronDown,
  ChevronUp,
  Volume2,
} from 'lucide-react';

type LanguageOption = 'auto' | 'bn' | 'hi' | 'en';
type VoiceOption = 'Charon' | 'Kore';
type LiveState = 'DISCONNECTED' | 'CONNECTING' | 'LISTENING' | 'THINKING' | 'SPEAKING' | 'ERROR';
type MicPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied';

interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  finalized: boolean;
}

interface DiagnosticsState {
  model: string;
  textModel: string;
  apiVersion: string;
  endpoint: string;
  wsUrl: string;
  hardwareSampleRate: number | null;
  targetInputRate: number;
  targetOutputRate: number;
  outgoingChunks: number;
  outgoingBytes: number;
  incomingChunks: number;
  incomingBytes: number;
  micActive: boolean;
  muted: boolean;
  reconnectAttempt: number;
  errorCode: string;
  errorMessage: string;
}

const AVATAR_URL = '/assets/aistudio/Sanjib_Sarkar_ba7512e2.png';
const TARGET_INPUT_SAMPLE_RATE = 16000;
const TARGET_OUTPUT_SAMPLE_RATE = 24000;
const MAX_RECONNECT_ATTEMPTS = 3;

function buildChatHttpUrl(): string {
  const customWs = (import.meta.env.VITE_BACKEND_WS_URL as string | undefined)?.trim();
  if (customWs) {
    const httpBase = customWs
      .replace(/^wss:\/\//i, 'https://')
      .replace(/^ws:\/\//i, 'http://')
      .replace(/\/api\/live\/?$/i, '')
      .replace(/\/$/, '');
    return `${httpBase}/api/chat`;
  }
  return '/api/chat';
}

const LANGUAGES: { value: LanguageOption; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'bn', label: 'বাংলা' },
  { value: 'hi', label: 'हिन्दी' },
  { value: 'en', label: 'English' },
];

const QUICK_PROMPTS = [
  'আমার কথা কি শুনতে পাচ্ছেন?',
  'क्या आप मेरी बात सुन सकते हैं?',
  'Can you hear my voice?',
  'আমার CAT 323D3 excavator-এর track roller কেন damage হচ্ছে?',
  'Explain SAP S/4HANA RISE PM & Nway ERP P&M workflow',
];

const STATE_BADGE_STYLES: Record<LiveState, string> = {
  DISCONNECTED: 'bg-slate-600/80 text-slate-100 border-slate-500',
  CONNECTING: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
  LISTENING: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60',
  THINKING: 'bg-blue-500/25 text-blue-100 border-blue-300/60',
  SPEAKING: 'bg-indigo-500/30 text-indigo-100 border-indigo-300/60',
  ERROR: 'bg-red-500/30 text-red-100 border-red-400/60',
};

function buildLiveWsUrl(language: LanguageOption, voice: VoiceOption): string {
  const customBase = (import.meta.env.VITE_BACKEND_WS_URL as string | undefined)?.trim();
  const params = new URLSearchParams({ lang: language, voice });
  if (customBase) {
    const clean = customBase.replace(/\/$/, '');
    const fullPath = clean.endsWith('/api/live') ? clean : `${clean}/api/live`;
    return `${fullPath}?${params.toString()}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/api/live?${params.toString()}`;
}

function downsampleTo16kPcmBase64(input: Float32Array, inputSampleRate: number): { base64: string; byteLength: number } {
  let samples: Float32Array;
  if (inputSampleRate === TARGET_INPUT_SAMPLE_RATE) {
    samples = input;
  } else {
    const ratio = inputSampleRate / TARGET_INPUT_SAMPLE_RATE;
    const outputLength = Math.max(1, Math.round(input.length / ratio));
    samples = new Float32Array(outputLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < outputLength) {
      const nextOffsetBuffer = Math.min(input.length, Math.round((offsetResult + 1) * ratio));
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
        accum += input[i];
        count += 1;
      }
      samples[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult += 1;
      offsetBuffer = nextOffsetBuffer;
    }
  }

  const pcm16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return { base64: btoa(binary), byteLength: bytes.byteLength };
}

function decodePcm24kToAudioBuffer(ctx: AudioContext, base64: string): { buffer: AudioBuffer; byteLength: number } {
  const binary = atob(base64);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const buffer = ctx.createBuffer(1, Math.max(1, sampleCount), TARGET_OUTPUT_SAMPLE_RATE);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i += 1) {
    channel[i] = view.getInt16(i * 2, true) / 32768;
  }
  return { buffer, byteLength };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function VoiceChatAgent() {
  const [isOpen, setIsOpen] = useState(false);
  const [liveState, setLiveState] = useState<LiveState>('DISCONNECTED');
  const [language, setLanguage] = useState<LanguageOption>('auto');
  const [voice, setVoice] = useState<VoiceOption>('Charon');
  const [isMuted, setIsMuted] = useState(false);
  const [inputText, setInputText] = useState('');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [micLevel, setMicLevel] = useState(0);
  const [micPermission, setMicPermission] = useState<MicPermissionState>('unknown');
  const [isEmbedded, setIsEmbedded] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsState>({
    model: 'gemini-3.8-live',
    textModel: 'gemini-4-hydrogen',
    apiVersion: 'v1beta',
    endpoint: 'BidiGenerateContent (via /api/live)',
    wsUrl: '/api/live',
    hardwareSampleRate: null,
    targetInputRate: TARGET_INPUT_SAMPLE_RATE,
    targetOutputRate: TARGET_OUTPUT_SAMPLE_RATE,
    outgoingChunks: 0,
    outgoingBytes: 0,
    incomingChunks: 0,
    incomingBytes: 0,
    micActive: false,
    muted: false,
    reconnectAttempt: 0,
    errorCode: '',
    errorMessage: '',
  });
  const [reconnectNotice, setReconnectNotice] = useState('');

  // Mutable refs for real-time audio callbacks (prevents stale closures)
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const zeroGainRef = useRef<GainNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextPlayTimeRef = useRef<number>(0);
  const isMutedRef = useRef<boolean>(false);
  const micActiveRef = useRef<boolean>(false);
  const liveStateRef = useRef<LiveState>('DISCONNECTED');
  const intentionalCloseRef = useRef<boolean>(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const hadMicRequestedRef = useRef<boolean>(false);
  const connectLiveRef = useRef<(withMic: boolean, initialText?: string, isRetry?: boolean) => Promise<void>>(
    async () => {}
  );
  const transcriptRef = useRef<TranscriptEntry[]>([]);
  const speechDetectedRef = useRef<boolean>(false);
  const lastSpeechAtRef = useRef<number>(0);
  const outStatsRef = useRef<{ chunks: number; bytes: number; lastFlush: number }>({
    chunks: 0,
    bytes: 0,
    lastFlush: 0,
  });
  const inStatsRef = useRef<{ chunks: number; bytes: number }>({ chunks: 0, bytes: 0 });
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    isMutedRef.current = isMuted;
    setDiagnostics((prev) => ({ ...prev, muted: isMuted }));
  }, [isMuted]);

  useEffect(() => {
    liveStateRef.current = liveState;
  }, [liveState]);

  useEffect(() => {
    try {
      setIsEmbedded(window.self !== window.top);
    } catch {
      setIsEmbedded(true);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || !navigator.permissions?.query) return;
    let active = true;
    let statusObj: PermissionStatus | null = null;
    navigator.permissions
      .query({ name: 'microphone' as PermissionName })
      .then((result) => {
        if (!active) return;
        statusObj = result;
        setMicPermission(result.state as MicPermissionState);
        result.onchange = () => {
          if (active) {
            setMicPermission(result.state as MicPermissionState);
          }
        };
      })
      .catch(() => {
        // Permissions API microphone query unsupported in this browser
      });
    return () => {
      active = false;
      if (statusObj) statusObj.onchange = null;
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcript, liveState, isOpen]);

  const stopOutputAudio = useCallback(() => {
    activeSourcesRef.current.forEach((node) => {
      try {
        node.onended = null;
        node.stop();
        node.disconnect();
      } catch {
        // Node may already have ended
      }
    });
    activeSourcesRef.current.clear();
    nextPlayTimeRef.current = 0;
  }, []);

  const stopMicCapture = useCallback(() => {
    micActiveRef.current = false;
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    if (zeroGainRef.current) {
      try {
        zeroGainRef.current.disconnect();
      } catch {
        // ignore
      }
      zeroGainRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    setMicLevel(0);
    setDiagnostics((prev) => ({ ...prev, micActive: false }));
  }, []);

  const teardownSession = useCallback(
    (nextState: LiveState = 'DISCONNECTED', keepReconnectTimer = false) => {
      if (!keepReconnectTimer && reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (nextState === 'DISCONNECTED') {
        reconnectAttemptRef.current = 0;
        setReconnectNotice('');
        setDiagnostics((prev) => ({ ...prev, reconnectAttempt: 0 }));
      }
      intentionalCloseRef.current = nextState === 'DISCONNECTED';
      stopMicCapture();
      stopOutputAudio();
      if (outputCtxRef.current) {
        outputCtxRef.current.close().catch(() => {});
        outputCtxRef.current = null;
      }
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        try {
          ws.close(1000, 'User stopped voice session');
        } catch {
          // ignore
        }
      }
      speechDetectedRef.current = false;
      setLiveState(nextState);
    },
    [stopMicCapture, stopOutputAudio]
  );

  // Clean up when component unmounts
  useEffect(() => {
    return () => {
      teardownSession('DISCONNECTED');
    };
  }, [teardownSession]);

  const appendTranscriptChunk = useCallback((role: 'user' | 'assistant', chunk: string, finished: boolean) => {
    if (!chunk) return;
    setTranscript((prev) => {
      const next = [...prev];
      const last = next[next.length - 1];
      if (last && last.role === role && !last.finalized) {
        next[next.length - 1] = {
          ...last,
          text: last.text + chunk,
          finalized: finished,
        };
        return next;
      }
      next.push({
        id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role,
        text: chunk,
        finalized: finished,
      });
      return next;
    });
  }, []);

  const finalizeTranscriptRole = useCallback((role?: 'user' | 'assistant') => {
    setTranscript((prev) =>
      prev.map((item) => (!role || item.role === role ? { ...item, finalized: true } : item))
    );
  }, []);

  const scheduleOutputAudioChunk = useCallback((base64: string) => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!outputCtxRef.current || outputCtxRef.current.state === 'closed') {
      outputCtxRef.current = new AudioCtx({ sampleRate: TARGET_OUTPUT_SAMPLE_RATE });
    }
    const ctx = outputCtxRef.current;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const { buffer, byteLength } = decodePcm24kToAudioBuffer(ctx, base64);
    inStatsRef.current.chunks += 1;
    inStatsRef.current.bytes += byteLength;
    setDiagnostics((prev) => ({
      ...prev,
      incomingChunks: inStatsRef.current.chunks,
      incomingBytes: inStatsRef.current.bytes,
    }));

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextPlayTimeRef.current);
    nextPlayTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    setLiveState('SPEAKING');

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && wsRef.current?.readyState === WebSocket.OPEN) {
        setLiveState((prev) => (prev === 'SPEAKING' ? 'LISTENING' : prev));
      }
    };

    source.start(startAt);
  }, []);

  const attachMicToSocket = useCallback(
    async (ws: WebSocket) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone capture is not supported in this browser.');
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          throw err;
        }
      }

      if (ws.readyState !== WebSocket.OPEN && ws.readyState !== WebSocket.CONNECTING) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      setMicPermission('granted');
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const inputCtx = new AudioCtx({ sampleRate: TARGET_INPUT_SAMPLE_RATE });
      inputCtxRef.current = inputCtx;
      if (inputCtx.state === 'suspended') {
        await inputCtx.resume();
      }

      const hwRate = inputCtx.sampleRate;
      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(2048, 1, 1);
      // Route through a muted GainNode so ScriptProcessor fires without audible speaker feedback
      const zeroGain = inputCtx.createGain();
      zeroGain.gain.value = 0;

      sourceNodeRef.current = source;
      processorRef.current = processor;
      zeroGainRef.current = zeroGain;
      micActiveRef.current = true;

      setDiagnostics((prev) => ({
        ...prev,
        hardwareSampleRate: hwRate,
        micActive: true,
      }));

      processor.onaudioprocess = (event) => {
        if (!micActiveRef.current || isMutedRef.current) {
          setMicLevel(0);
          return;
        }
        const socket = wsRef.current;
        if (!socket || socket.readyState !== WebSocket.OPEN) return;
        if (liveStateRef.current === 'CONNECTING') return;

        const floatSamples = event.inputBuffer.getChannelData(0);

        // Compute RMS level for visual meter and light UI thinking hint
        let sumSq = 0;
        for (let i = 0; i < floatSamples.length; i += 1) {
          sumSq += floatSamples[i] * floatSamples[i];
        }
        const rms = Math.sqrt(sumSq / floatSamples.length);
        const normalizedLevel = Math.min(1, rms * 5);
        const now = performance.now();

        if (rms > 0.018) {
          speechDetectedRef.current = true;
          lastSpeechAtRef.current = now;
        } else if (
          speechDetectedRef.current &&
          now - lastSpeechAtRef.current > 850 &&
          liveStateRef.current === 'LISTENING'
        ) {
          speechDetectedRef.current = false;
          setLiveState('THINKING');
        }

        const { base64, byteLength } = downsampleTo16kPcmBase64(floatSamples, hwRate);
        socket.send(JSON.stringify({ type: 'audio', data: base64 }));

        outStatsRef.current.chunks += 1;
        outStatsRef.current.bytes += byteLength;

        if (now - outStatsRef.current.lastFlush > 150) {
          outStatsRef.current.lastFlush = now;
          setMicLevel(normalizedLevel);
          setDiagnostics((prev) => ({
            ...prev,
            outgoingChunks: outStatsRef.current.chunks,
            outgoingBytes: outStatsRef.current.bytes,
          }));
        }
      };

      source.connect(processor);
      processor.connect(zeroGain);
      zeroGain.connect(inputCtx.destination);
    },
    []
  );

  const connectLiveSession = useCallback(
    async (withMicrophone: boolean, initialText?: string, isRetry = false) => {
      teardownSession('CONNECTING', isRetry);
      intentionalCloseRef.current = false;
      hadMicRequestedRef.current = withMicrophone;
      if (!isRetry) {
        reconnectAttemptRef.current = 0;
        setReconnectNotice('');
      }
      outStatsRef.current = { chunks: 0, bytes: 0, lastFlush: 0 };
      inStatsRef.current = { chunks: 0, bytes: 0 };

      // Prepare & unlock 24kHz playback AudioContext inside the user tap gesture
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const outCtx = new AudioCtx({ sampleRate: TARGET_OUTPUT_SAMPLE_RATE });
        outputCtxRef.current = outCtx;
        outCtx.resume().catch(() => {});
      }

      const wsUrl = buildLiveWsUrl(language, voice);
      setDiagnostics((prev) => ({
        ...prev,
        wsUrl,
        outgoingChunks: 0,
        outgoingBytes: 0,
        incomingChunks: 0,
        incomingBytes: 0,
        reconnectAttempt: reconnectAttemptRef.current,
        errorCode: isRetry ? prev.errorCode : '',
        errorMessage: isRetry ? prev.errorMessage : '',
      }));

      // Request microphone directly inside user gesture before awaiting socket open
      let micPromise: Promise<void> | null = null;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      if (withMicrophone) {
        micPromise = attachMicToSocket(ws);
      }

      ws.onmessage = (event) => {
        let msg: {
          type?: string;
          model?: string;
          textModel?: string;
          apiVersion?: string;
          endpoint?: string;
          data?: string;
          text?: string;
          finished?: boolean;
          code?: string | number;
          message?: string;
          reason?: string;
        };
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }

        if (msg.type === 'meta') {
          setDiagnostics((prev) => ({
            ...prev,
            model: msg.model || prev.model,
            textModel: msg.textModel || prev.textModel,
            apiVersion: msg.apiVersion || prev.apiVersion,
            endpoint: msg.endpoint || prev.endpoint,
          }));
          return;
        }

        if (msg.type === 'ready') {
          reconnectAttemptRef.current = 0;
          setReconnectNotice('');
          setDiagnostics((prev) => ({
            ...prev,
            reconnectAttempt: 0,
            errorCode: '',
            errorMessage: '',
          }));
          if (initialText && initialText.trim()) {
            ws.send(JSON.stringify({ type: 'text', text: initialText.trim() }));
            setLiveState('THINKING');
          } else {
            setLiveState('LISTENING');
          }
          return;
        }

        if (msg.type === 'input_transcript' && msg.text) {
          finalizeTranscriptRole('assistant');
          appendTranscriptChunk('user', msg.text, Boolean(msg.finished));
          return;
        }

        if (msg.type === 'output_transcript' && msg.text) {
          finalizeTranscriptRole('user');
          speechDetectedRef.current = false;
          appendTranscriptChunk('assistant', msg.text, Boolean(msg.finished));
          return;
        }

        if (msg.type === 'audio' && msg.data) {
          finalizeTranscriptRole('user');
          speechDetectedRef.current = false;
          scheduleOutputAudioChunk(msg.data);
          return;
        }

        if (msg.type === 'interrupted') {
          stopOutputAudio();
          finalizeTranscriptRole('assistant');
          setLiveState('LISTENING');
          return;
        }

        if (msg.type === 'turn_complete') {
          finalizeTranscriptRole();
          if (activeSourcesRef.current.size === 0) {
            setLiveState('LISTENING');
          }
          return;
        }

        if (msg.type === 'error') {
          setDiagnostics((prev) => ({
            ...prev,
            errorCode: String(msg.code || 'ERROR'),
            errorMessage: msg.message || 'Unknown Gemini Live API error.',
          }));
          setLiveState('ERROR');
        }
      };

      ws.onerror = () => {
        if (intentionalCloseRef.current) return;
        setDiagnostics((prev) => ({
          ...prev,
          errorCode: prev.errorCode || 'WS_CONNECTION_ERROR',
          errorMessage:
            prev.errorMessage ||
            'Could not connect to the Live Voice WebSocket server (/api/live). Verify the backend server is running.',
        }));
        setLiveState('ERROR');
      };

      ws.onclose = (event) => {
        stopMicCapture();
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (intentionalCloseRef.current) {
          setLiveState('DISCONNECTED');
          return;
        }
        const isUnexpectedDrop = event.code !== 1000 && event.code !== 1001;
        const canReconnect =
          isUnexpectedDrop &&
          hadMicRequestedRef.current &&
          reconnectAttemptRef.current < MAX_RECONNECT_ATTEMPTS;

        if (canReconnect) {
          const nextAttempt = reconnectAttemptRef.current + 1;
          reconnectAttemptRef.current = nextAttempt;
          const delayMs = nextAttempt * 1400;
          setReconnectNotice(`Connection interrupted. Reconnecting (${nextAttempt}/${MAX_RECONNECT_ATTEMPTS})…`);
          setDiagnostics((prev) => ({
            ...prev,
            reconnectAttempt: nextAttempt,
            errorCode: prev.errorCode || `WS_${event.code}`,
          }));
          setLiveState('CONNECTING');
          reconnectTimerRef.current = window.setTimeout(() => {
            if (!intentionalCloseRef.current) {
              connectLiveRef.current(hadMicRequestedRef.current, undefined, true);
            }
          }, delayMs);
          return;
        }

        setReconnectNotice('');
        if (liveStateRef.current !== 'ERROR') {
          if (isUnexpectedDrop) {
            setDiagnostics((prev) => ({
              ...prev,
              errorCode: prev.errorCode || `WS_${event.code}`,
              errorMessage: prev.errorMessage || event.reason || `Connection closed (code ${event.code}).`,
            }));
            setLiveState('ERROR');
          } else {
            setLiveState('DISCONNECTED');
          }
        }
      };

      if (micPromise) {
        try {
          await micPromise;
        } catch (err) {
          const domErr = err instanceof DOMException ? err : null;
          let code = domErr?.name || 'MIC_ERROR';
          let message = err instanceof Error ? err.message : 'Unable to start microphone.';
          if (code === 'NotAllowedError' || code === 'PermissionDeniedError' || code === 'SecurityError') {
            setMicPermission('denied');
            message = 'Microphone permission was blocked by the browser or preview frame.';
          } else if (code === 'NotFoundError' || code === 'DevicesNotFoundError') {
            message = 'No microphone was detected on this device.';
          } else if (code === 'NotReadableError' || code === 'TrackStartError') {
            message = 'Your microphone is currently in use by another application.';
          }
          setDiagnostics((prev) => ({ ...prev, errorCode: code, errorMessage: message }));
          teardownSession('ERROR');
        }
      }
    },
    [
      appendTranscriptChunk,
      attachMicToSocket,
      finalizeTranscriptRole,
      language,
      scheduleOutputAudioChunk,
      stopMicCapture,
      stopOutputAudio,
      teardownSession,
      voice,
    ]
  );

  useEffect(() => {
    connectLiveRef.current = connectLiveSession;
  }, [connectLiveSession]);

  const handleLanguageChange = (nextLang: LanguageOption) => {
    setLanguage(nextLang);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'set_language', language: nextLang }));
    }
  };

  const handleSendText = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    setInputText('');
    stopOutputAudio();
    finalizeTranscriptRole();

    const priorHistory = transcriptRef.current.map((t) => ({ role: t.role, text: t.text }));
    setTranscript((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, role: 'user', text: trimmed, finalized: true },
    ]);

    // Inside an active Live voice call, forward into the same bidirectional voice session
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      if (outputCtxRef.current?.state === 'suspended') {
        outputCtxRef.current.resume().catch(() => {});
      }
      wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
      setLiveState('THINKING');
      return;
    }

    // Outside a Live voice call, use Gemini 4 Hydrogen REST endpoint for text reasoning
    setLiveState('THINKING');
    setDiagnostics((prev) => ({ ...prev, errorCode: '', errorMessage: '' }));
    try {
      const res = await fetch(buildChatHttpUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: priorHistory,
          language,
        }),
      });
      const data = (await res.json()) as { reply?: string; code?: string; error?: string; model?: string };
      if (!res.ok || !data.reply) {
        setDiagnostics((prev) => ({
          ...prev,
          errorCode: String(data.code || res.status),
          errorMessage: data.error || 'Text reasoning request failed.',
        }));
        setLiveState('ERROR');
        return;
      }
      setTranscript((prev) => [
        ...prev,
        { id: `assistant-${Date.now()}`, role: 'assistant', text: data.reply!, finalized: true },
      ]);
      setLiveState('DISCONNECTED');
    } catch (err) {
      setDiagnostics((prev) => ({
        ...prev,
        errorCode: 'TEXT_CHAT_ERROR',
        errorMessage: err instanceof Error ? err.message : 'Unable to reach /api/chat.',
      }));
      setLiveState('ERROR');
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    handleSendText(inputText);
  };

  const handleClearConversation = () => {
    stopOutputAudio();
    setTranscript([]);
    setDiagnostics((prev) => ({ ...prev, errorCode: '', errorMessage: '' }));
    if (liveState === 'ERROR') {
      setLiveState('DISCONNECTED');
    }
  };

  const isSessionActive =
    liveState === 'CONNECTING' ||
    liveState === 'LISTENING' ||
    liveState === 'THINKING' ||
    liveState === 'SPEAKING';

  return (
    <>
      {/* Floating Voice Agent Launcher */}
      {!isOpen && (
        <motion.button
          type="button"
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => setIsOpen(true)}
          aria-label="Open Gemini Live Voice Agent"
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex items-center gap-3 pl-2 pr-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white shadow-2xl border border-slate-700/80 cursor-pointer transition-colors group"
        >
          <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-[#E8B735] bg-white shrink-0">
            <img
              src={AVATAR_URL}
              alt="Sanjib Sarkar Voice Assistant"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="text-left leading-tight">
            <span className="block text-xs font-bold tracking-tight">Live Voice Agent</span>
            <span className="block text-[10px] text-blue-300 font-medium">বাংলা • हिन्दी • English</span>
          </div>
          <div className="w-8 h-8 rounded-full bg-[#1267D3] group-hover:bg-blue-500 flex items-center justify-center transition-colors ml-0.5">
            <Mic className="w-4 h-4 text-white" />
          </div>
        </motion.button>
      )}

      {/* Real-Time Gemini Live Voice Drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.aside
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            aria-label="Gemini Live Voice Assistant"
            className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[420px] h-[610px] max-h-[calc(100vh-2rem)] z-50 bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-[#1267D3] text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl overflow-hidden border-2 border-[#E8B735] bg-white shrink-0">
                  <img
                    src={AVATAR_URL}
                    alt="Sanjib Sarkar"
                    className="w-full h-full object-cover object-top"
                  />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold leading-tight truncate">
                    Sanjib’s Live Voice Agent
                  </h3>
                  <div className="flex items-center gap-2 mt-1">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wider border ${STATE_BADGE_STYLES[liveState]}`}
                    >
                      {liveState}
                    </span>
                    {isMuted && isSessionActive && (
                      <span className="text-[10px] font-semibold text-amber-300">MUTED</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleClearConversation}
                  title="Clear conversation"
                  aria-label="Clear conversation"
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    teardownSession('DISCONNECTED');
                    setIsOpen(false);
                  }}
                  title="Close voice agent"
                  aria-label="Close voice agent"
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Language, Voice & Diagnostics Bar */}
            <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-1.5 text-[11px] shrink-0">
              <div className="flex items-center gap-1 overflow-x-auto">
                {LANGUAGES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => handleLanguageChange(item.value)}
                    className={`px-2 py-1 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      language === item.value
                        ? 'bg-[#1267D3] text-white'
                        : 'text-slate-600 hover:bg-slate-200/80'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={isSessionActive}
                  onClick={() => setVoice((prev) => (prev === 'Charon' ? 'Kore' : 'Charon'))}
                  title={isSessionActive ? 'Stop voice to change speaker' : 'Switch voice'}
                  className="px-2 py-1 rounded-md bg-white border border-slate-200 text-slate-700 hover:border-slate-300 disabled:opacity-50 font-semibold whitespace-nowrap cursor-pointer"
                >
                  {voice === 'Charon' ? 'Male' : 'Female'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDiagnostics((prev) => !prev)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    diagnostics.errorCode
                      ? 'bg-red-50 border-red-300 text-red-700'
                      : showDiagnostics
                        ? 'bg-slate-800 border-slate-800 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <Activity className="w-3 h-3" />
                  <span>Diag</span>
                  {showDiagnostics ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              </div>
            </div>

            {/* Expandable Diagnostics Panel */}
            {showDiagnostics && (
              <div className="px-3.5 py-2.5 bg-slate-900 text-slate-200 text-[11px] font-mono border-b border-slate-700 space-y-1 max-h-48 overflow-y-auto shrink-0">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Live Model:</span>
                  <span className="text-emerald-300 font-semibold">{diagnostics.model}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Text Model:</span>
                  <span className="text-sky-300 font-semibold">{diagnostics.textModel}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">API Version:</span>
                  <span>{diagnostics.apiVersion}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Endpoint:</span>
                  <span className="truncate max-w-[240px]" title={diagnostics.endpoint}>
                    {diagnostics.endpoint}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Status:</span>
                  <span className="text-blue-300 font-semibold">{liveState}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Mic Permission:</span>
                  <span>{micPermission}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Input Format:</span>
                  <span>
                    PCM16 {diagnostics.hardwareSampleRate ? `${diagnostics.hardwareSampleRate}→` : ''}
                    {diagnostics.targetInputRate}Hz mono
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Outgoing Audio:</span>
                  <span>
                    {diagnostics.micActive ? (diagnostics.muted ? 'muted' : 'streaming') : 'idle'} ({diagnostics.outgoingChunks} /{' '}
                    {formatBytes(diagnostics.outgoingBytes)})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400">Incoming Audio:</span>
                  <span>
                    PCM16 {diagnostics.targetOutputRate}Hz ({diagnostics.incomingChunks} /{' '}
                    {formatBytes(diagnostics.incomingBytes)})
                  </span>
                </div>
                {diagnostics.errorCode || diagnostics.errorMessage ? (
                  <div className="pt-1 mt-1 border-t border-slate-700 text-red-300 break-words">
                    <span className="font-bold">Error [{diagnostics.errorCode}]:</span> {diagnostics.errorMessage}
                  </div>
                ) : (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">API Error:</span>
                    <span className="text-slate-400">None</span>
                  </div>
                )}
              </div>
            )}

            {/* Conversation Transcript */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-white">
              {transcript.length === 0 ? (
                <div className="space-y-3">
                  <div className="rounded-2xl rounded-bl-md bg-slate-100 border border-slate-200/80 px-3.5 py-3 text-[13px] text-slate-800 leading-relaxed">
                    Tap <strong>Start Voice</strong> for automatic real-time two-way conversation in{' '}
                    <strong>বাংলা</strong>, <strong>हिन्दी</strong>, <strong>English</strong>, or mixed
                    Bengali-English. You can interrupt anytime by speaking, or type a message below.
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => handleSendText(prompt)}
                        className="text-left px-3 py-1.5 rounded-xl bg-blue-50/70 hover:bg-blue-100/80 text-[#1267D3] border border-blue-200/70 text-xs font-medium transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                transcript.map((entry) => {
                  const isUser = entry.role === 'user';
                  return (
                    <div
                      key={entry.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-[10px] font-semibold text-slate-400 mb-0.5 px-1">
                        {isUser ? 'You' : 'Assistant'}
                      </span>
                      <div
                        className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                          isUser
                            ? 'bg-[#1267D3] text-white rounded-br-md shadow-xs'
                            : 'bg-slate-100 text-slate-800 border border-slate-200/80 rounded-bl-md'
                        }`}
                      >
                        {entry.text}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={transcriptEndRef} />
            </div>

            {/* Microphone Permission Unblock Banner */}
            {micPermission === 'denied' && (
              <div className="mx-3 mb-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs shrink-0 space-y-1.5">
                <p className="font-semibold leading-snug">
                  Microphone access is blocked by your browser or preview frame.
                </p>
                <p className="text-[11px] text-amber-900">
                  Click the tune/lock icon beside the address bar, set <strong>Microphone</strong> to{' '}
                  <strong>Allow</strong>, then click <strong>Start Voice</strong> again.
                </p>
                {isEmbedded && (
                  <a
                    href={typeof window !== 'undefined' ? window.location.href : '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 font-semibold text-[11px]"
                  >
                    <span>Open in New Tab</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}

            {/* Reconnecting Banner */}
            {reconnectNotice && (
              <div className="mx-3 mb-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium shrink-0">
                {reconnectNotice}
              </div>
            )}

            {/* Error Banner */}
            {liveState === 'ERROR' && diagnostics.errorMessage && (
              <div className="mx-3 mb-2 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start justify-between gap-2 shrink-0">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-1">
                    <div>
                      <span className="font-bold">[{diagnostics.errorCode || 'ERROR'}] </span>
                      <span className="break-words">{diagnostics.errorMessage}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => connectLiveSession(true)}
                        className="px-2.5 py-0.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] cursor-pointer"
                      >
                        Reconnect
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowDiagnostics(true)}
                        className="text-[11px] font-bold text-red-700 underline cursor-pointer"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Primary Live Controls + Text Fallback Footer */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 space-y-2.5 shrink-0">
              {/* Live Voice Meter / Action Row */}
              <div className="flex items-center gap-2">
                {!isSessionActive ? (
                  <button
                    type="button"
                    onClick={() => connectLiveSession(true)}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-[#1267D3] hover:bg-[#0e52aa] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                  >
                    <PhoneCall className="w-4 h-4" />
                    <span>Start Voice</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => teardownSession('DISCONNECTED')}
                      className="py-2.5 px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer shrink-0"
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                      <span>Stop Voice</span>
                    </button>

                    <button
                      type="button"
                      disabled={!diagnostics.micActive}
                      onClick={() => setIsMuted((prev) => !prev)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                        isMuted
                          ? 'bg-amber-100 border-amber-300 text-amber-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      <span>{isMuted ? 'Unmute' : 'Mute'}</span>
                    </button>

                    <div className="flex-1 min-w-0 px-2">
                      {liveState === 'SPEAKING' ? (
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700">
                          <Volume2 className="w-3.5 h-3.5 animate-pulse shrink-0" />
                          <span className="truncate">Speaking…</span>
                        </div>
                      ) : (
                        <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-75 ${
                              isMuted ? 'bg-slate-400' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${isMuted ? 0 : Math.max(8, Math.round(micLevel * 100))}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Text Input Fallback */}
              <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
                <div className="flex-1 relative">
                  <MessageSquare className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Type message fallback (বাংলা / हिन्दी / EN)…"
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-300 focus:border-[#1267D3] focus:outline-none focus:ring-2 focus:ring-[#1267D3]/15 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!inputText.trim() || liveState === 'CONNECTING'}
                  aria-label="Send text message"
                  className="w-10 h-10 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
