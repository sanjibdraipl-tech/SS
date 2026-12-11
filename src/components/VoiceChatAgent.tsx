import { useState, useRef, useEffect, useCallback, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mic,
  Square,
  Send,
  Volume2,
  VolumeX,
  X,
  RotateCcw,
  Loader2,
  MessageSquare,
  AlertCircle,
  Pause,
  Play,
  ExternalLink,
} from 'lucide-react';

type LanguageOption = 'auto' | 'bn' | 'hi' | 'en';
type VoiceOption = 'Charon' | 'Kore';
type AgentPhase = 'idle' | 'listening' | 'recording' | 'transcribing' | 'thinking' | 'speaking';
type MicPermissionState = 'unknown' | 'prompt' | 'granted' | 'denied';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEvt {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvt) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

const AVATAR_URL = '/assets/aistudio/Sanjib_Sarkar_ba7512e2.png';
// Minimal silent PCM WAV used only inside a click gesture to unlock browser audio autoplay
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const LANGUAGES: { value: LanguageOption; label: string; bcp47: string }[] = [
  { value: 'auto', label: 'Auto', bcp47: 'en-IN' },
  { value: 'bn', label: 'বাংলা', bcp47: 'bn-IN' },
  { value: 'hi', label: 'हिन्दी', bcp47: 'hi-IN' },
  { value: 'en', label: 'English', bcp47: 'en-IN' },
];

const LOCALIZED_COPY: Record<
  LanguageOption,
  { welcome: string; placeholder: string; prompts: string[]; listenHint: string }
> = {
  auto: {
    welcome:
      'Hello! I am Sanjib Sarkar’s voice assistant. Tap the mic to speak or type in বাংলা, हिन्दी, or English — I will understand and reply by voice.',
    placeholder: 'Type or tap mic to speak…',
    prompts: [
      'Sanjib’s 26+ years P&M experience',
      'বাংলায় সঞ্জীবের কাজের অভিজ্ঞতা বলুন',
      'Bridge & girder launching work',
      'SAP PM, ERP & Power BI services',
      'Contact details',
    ],
    listenHint: 'Speak in any language, then tap Send.',
  },
  bn: {
    welcome:
      'নমস্কার! আমি সঞ্জীব সরকারের ভয়েস অ্যাসিস্ট্যান্ট। কথা বলার জন্য মাইক বোতামে চাপুন অথবা নিচে লিখুন — আমি বাংলায় উত্তর দেব এবং মুখে পড়ে শোনাব।',
    placeholder: 'বাংলায় লিখুন অথবা মাইকে কথা বলুন…',
    prompts: [
      'সঞ্জীবের P&M কাজের অভিজ্ঞতা বলুন',
      'ব্রিজ ও ফ্লাইওভার গার্ডার লঞ্চিং কাজ',
      'অ্যাসফল্ট ও ক্রাশার প্ল্যান্ট সেটআপ',
      'SAP PM ও Power BI সার্ভিস',
      'সঞ্জীবের সাথে যোগাযোগের নম্বর',
    ],
    listenHint: 'মাইক চেপে কথা বলুন, থামলেই উত্তর আসবে।',
  },
  hi: {
    welcome:
      'नमस्ते! मैं संजीब सरकार का वॉइस असिस्टेंट हूँ। बोलने के लिए माइक बटन दबाएँ या नीचे लिखें — मैं हिन्दी में जवाब दूँगा और बोलकर सुनाऊँगा।',
    placeholder: 'हिन्दी में लिखें या माइक पर बोलें…',
    prompts: [
      'संजीब का P&M अनुभव बताइए',
      'ब्रिज और फ्लाईओवर गर्डर लॉन्चिंग काम',
      'प्लांट इरेक्शन और मेंटेनेंस सेवाएँ',
      'SAP PM और Power BI कार्य',
      'संपर्क नंबर और ईमेल',
    ],
    listenHint: 'माइक दबाकर बोलें, रुकते ही जवाब मिलेगा।',
  },
  en: {
    welcome:
      'Hello! I am Sanjib Sarkar’s voice assistant. Tap the mic to speak naturally or type your question — I will reply in text and voice.',
    placeholder: 'Type or tap mic to speak…',
    prompts: [
      'Tell me about Sanjib’s P&M experience',
      'Bridge & girder launching expertise',
      'Plant erection & maintenance services',
      'SAP PM, ERP & Power BI work',
      'How can I contact Sanjib?',
    ],
    listenHint: 'Tap mic and speak — sends automatically when you pause.',
  },
};

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function getPreferredMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined;
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToWavUrl(base64: string, mimeType = 'audio/wav'): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function VoiceChatAgent() {
  const [isOpen, setIsOpen] = useState(false);
  const [language, setLanguage] = useState<LanguageOption>('auto');
  const [voice, setVoice] = useState<VoiceOption>('Charon');
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'welcome', role: 'assistant', text: LOCALIZED_COPY.auto.welcome },
  ]);
  const [inputText, setInputText] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [phase, setPhase] = useState<AgentPhase>('idle');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [handsFree, setHandsFree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedTurn, setLastFailedTurn] = useState<{ text: string; byVoice: boolean } | null>(null);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [micPermission, setMicPermission] = useState<MicPermissionState>('unknown');
  const [isEmbedded, setIsEmbedded] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const liveTranscriptRef = useRef('');
  const recognitionCancelledRef = useRef(false);
  const recognitionFallbackRef = useRef(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const cancelRecordingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  const handsFreeRef = useRef(handsFree);
  const isOpenRef = useRef(isOpen);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    handsFreeRef.current = handsFree;
  }, [handsFree]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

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
            if (result.state === 'granted') setError(null);
          }
        };
      })
      .catch(() => {
        // Not supported in all browsers
      });
    return () => {
      active = false;
      if (statusObj) statusObj.onchange = null;
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, phase, liveTranscript, isOpen]);

  // Update the initial welcome bubble when user switches language on a fresh conversation
  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'welcome'
        ? [{ id: 'welcome', role: 'assistant', text: LOCALIZED_COPY[language].welcome }]
        : prev
    );
  }, [language]);

  const unlockAudio = useCallback(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    if (audioUnlockedRef.current) return;
    const player = audioRef.current;
    player.muted = true;
    player.src = SILENT_WAV_DATA_URI;
    player
      .play()
      .then(() => {
        player.pause();
        player.currentTime = 0;
        player.muted = false;
        audioUnlockedRef.current = true;
      })
      .catch(() => {
        player.muted = false;
      });
  }, []);

  const cleanupMeterAndStream = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    setMicLevel(0);
    setRecordSeconds(0);
  }, []);

  const stopPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setSpeakingMessageId(null);
    setLoadingAudioId(null);
    setPhase((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, []);

  const clearAudioCache = useCallback(() => {
    audioCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
    audioCacheRef.current.clear();
  }, []);

  useEffect(() => {
    clearAudioCache();
  }, [voice, clearAudioCache]);

  useEffect(() => {
    return () => {
      recognitionCancelledRef.current = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      cancelRecordingRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      cleanupMeterAndStream();
      if (audioRef.current) {
        audioRef.current.pause();
      }
      clearAudioCache();
    };
  }, [cleanupMeterAndStream, clearAudioCache]);

  const startVoiceInputRef = useRef<() => Promise<void>>(async () => {});

  // Stage 4: Text-to-Speech (Answer -> Natural Voice via Gemini TTS)
  const speakMessage = useCallback(
    async (messageId: string, text: string, allowAutoRelisten = false) => {
      setError(null);
      stopPlayback();

      try {
        const cacheKey = `${voice}:${language}:${messageId}`;
        let audioUrl = audioCacheRef.current.get(cacheKey);

        if (!audioUrl) {
          setLoadingAudioId(messageId);
          setPhase('speaking');

          const res = await fetch('/api/voice/speak', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, voice, language }),
          });
          const data = (await res.json()) as { audioBase64?: string; mimeType?: string; error?: string };

          if (!res.ok || !data.audioBase64) {
            throw new Error(data.error || 'Voice playback failed.');
          }

          audioUrl = base64ToWavUrl(data.audioBase64, data.mimeType || 'audio/wav');
          audioCacheRef.current.set(cacheKey, audioUrl);
        }

        if (!audioRef.current) {
          audioRef.current = new Audio();
        }

        const player = audioRef.current;
        player.muted = false;
        player.src = audioUrl;
        setLoadingAudioId(null);
        setSpeakingMessageId(messageId);
        setPhase('speaking');

        player.onended = () => {
          setSpeakingMessageId(null);
          setPhase('idle');
          if (allowAutoRelisten && handsFreeRef.current && isOpenRef.current) {
            window.setTimeout(() => {
              startVoiceInputRef.current();
            }, 350);
          }
        };

        player.onerror = () => {
          setSpeakingMessageId(null);
          setLoadingAudioId(null);
          setPhase('idle');
          setError('Audio could not be played. Tap Listen on the reply to try again.');
        };

        await player.play();
      } catch (err) {
        setSpeakingMessageId(null);
        setLoadingAudioId(null);
        setPhase('idle');
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setError('Your browser paused automatic playback. Tap Listen below the reply to hear it.');
        } else {
          const msg = err instanceof Error ? err.message : 'Unable to play audio reply.';
          setError(msg);
        }
      }
    },
    [language, stopPlayback, voice]
  );

  // Stage 3: Gemini Conversational Model (Text -> Answer)
  const sendMessageToAgent = useCallback(
    async (rawText: string, initiatedByVoice: boolean, skipAppendUser = false) => {
      const text = rawText.trim();
      if (!text) return;

      setError(null);
      setLastFailedTurn(null);
      stopPlayback();

      const historyPayload = messagesRef.current
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, text: m.text }));

      if (!skipAppendUser) {
        const userMsg: ChatMessage = {
          id: `user-${Date.now()}`,
          role: 'user',
          text,
        };
        setMessages((prev) => [...prev, userMsg]);
      } else if (historyPayload.length > 0 && historyPayload[historyPayload.length - 1].role === 'user') {
        historyPayload.pop();
      }

      setInputText('');
      setPhase('thinking');

      try {
        const res = await fetch('/api/voice/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: historyPayload,
            language,
          }),
        });
        const data = (await res.json()) as { reply?: string; error?: string };

        if (!res.ok || !data.reply) {
          throw new Error(data.error || 'Could not get a response from the assistant.');
        }

        const assistantMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
        };

        setMessages((prev) => [...prev, assistantMsg]);

        if (autoSpeak || initiatedByVoice) {
          await speakMessage(assistantMsg.id, assistantMsg.text, initiatedByVoice);
        } else {
          setPhase('idle');
        }
      } catch (err) {
        setPhase('idle');
        setLastFailedTurn({ text, byVoice: initiatedByVoice });
        const msg = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
        setError(msg);
      }
    },
    [autoSpeak, language, speakMessage, stopPlayback]
  );

  // Stage 1 & 2B: MediaRecorder + Server Gemini Speech-to-Text (Auto language & browser fallback)
  const startRecordedVoice = useCallback(async () => {
    setError(null);
    setLastFailedTurn(null);
    stopPlayback();
    unlockAudio();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not supported in this browser. You can type your message below.');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (constraintErr) {
        if (constraintErr instanceof DOMException && constraintErr.name === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          throw constraintErr;
        }
      }
      setMicPermission('granted');
      mediaStreamRef.current = stream;

      const mimeType = getPreferredMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];
      cancelRecordingRef.current = false;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = cancelRecordingRef.current;
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
        const chunks = [...audioChunksRef.current];
        audioChunksRef.current = [];
        cleanupMeterAndStream();

        if (wasCancelled) {
          setPhase('idle');
          return;
        }

        const blob = new Blob(chunks, { type: recordedMime });
        if (blob.size < 400) {
          setPhase('idle');
          setError('Recording was too short. Tap the mic, speak clearly, then tap Send.');
          return;
        }

        setPhase('transcribing');
        try {
          const audioBase64 = await blobToBase64(blob);
          const res = await fetch('/api/voice/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64,
              mimeType: recordedMime,
              language,
            }),
          });
          const data = (await res.json()) as { transcript?: string; error?: string };

          if (!res.ok) {
            throw new Error(data.error || 'Could not understand the recording.');
          }

          const transcript = (data.transcript ?? '').trim();
          if (!transcript) {
            setPhase('idle');
            setError('I did not hear any speech. Please speak a little closer to your microphone.');
            return;
          }

          await sendMessageToAgent(transcript, true);
        } catch (err) {
          setPhase('idle');
          const msg = err instanceof Error ? err.message : 'Could not transcribe voice recording.';
          setError(msg);
        }
      };

      try {
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioContextClass) {
          const ctx = new AudioContextClass();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const samples = new Uint8Array(analyser.frequencyBinCount);

          const updateLevel = () => {
            analyser.getByteTimeDomainData(samples);
            let sum = 0;
            for (let i = 0; i < samples.length; i += 1) {
              const normalized = (samples[i] - 128) / 128;
              sum += normalized * normalized;
            }
            const rms = Math.sqrt(sum / samples.length);
            setMicLevel(Math.min(1, rms * 4.5));
            rafRef.current = window.requestAnimationFrame(updateLevel);
          };
          updateLevel();
        }
      } catch {
        // Continue recording normally if analyser meter is unavailable
      }

      recorder.start();
      setPhase('recording');
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev >= 59) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
              mediaRecorderRef.current.stop();
            }
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      cleanupMeterAndStream();
      setPhase('idle');
      if (
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || err.name === 'SecurityError')
      ) {
        setMicPermission('denied');
        setError('Microphone access is currently blocked by your browser or preview window.');
      } else if (err instanceof DOMException && (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError')) {
        setError('No microphone was found on this device. You can type your message below.');
      } else if (err instanceof DOMException && (err.name === 'NotReadableError' || err.name === 'TrackStartError')) {
        setError('Your microphone is busy in another app. Close the other app and try again.');
      } else {
        setError('Could not access your microphone. Please check your browser mic settings or type below.');
      }
    }
  }, [cleanupMeterAndStream, language, sendMessageToAgent, stopPlayback, unlockAudio]);

  // Stage 1 & 2A: Instant live SpeechRecognition (bn-IN / hi-IN / en-IN) with seamless fallback
  const startVoiceInput = useCallback(async () => {
    setError(null);
    setLastFailedTurn(null);
    stopPlayback();
    unlockAudio();

    const SpeechRecognitionCtor = getSpeechRecognitionCtor();
    const shouldUseLiveRecognition = Boolean(SpeechRecognitionCtor) && language !== 'auto';

    if (!shouldUseLiveRecognition || !SpeechRecognitionCtor) {
      await startRecordedVoice();
      return;
    }

    const langConfig = LANGUAGES.find((l) => l.value === language) ?? LANGUAGES[0];
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = langConfig.bcp47;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognitionRef.current = recognition;
    liveTranscriptRef.current = '';
    recognitionCancelledRef.current = false;
    recognitionFallbackRef.current = false;
    setLiveTranscript('');

    recognition.onresult = (event) => {
      let combined = '';
      for (let i = 0; i < event.results.length; i += 1) {
        combined += event.results[i][0].transcript;
      }
      liveTranscriptRef.current = combined.trim();
      setLiveTranscript(combined.trim());
    };

    recognition.onerror = (event) => {
      if (recognitionCancelledRef.current) return;
      if (event.error === 'not-allowed' || event.error === 'audio-capture') {
        recognitionRef.current = null;
        setLiveTranscript('');
        setPhase('idle');
        if (event.error === 'not-allowed') {
          setMicPermission('denied');
          setError('Microphone access is currently blocked by your browser or preview window.');
        } else {
          setError('No working microphone was detected. Please check your device settings.');
        }
        return;
      }
      if (event.error === 'no-speech') {
        recognitionRef.current = null;
        setLiveTranscript('');
        setPhase('idle');
        setError('I did not hear any speech. Tap the mic and try again.');
        return;
      }
      // Fall back transparently to MediaRecorder + Gemini transcription on service/network errors
      if (
        event.error === 'network' ||
        event.error === 'service-not-allowed' ||
        event.error === 'language-not-supported'
      ) {
        recognitionFallbackRef.current = true;
      }
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      const shouldFallback = recognitionFallbackRef.current;
      const wasCancelled = recognitionCancelledRef.current;
      const spokenText = liveTranscriptRef.current.trim();
      liveTranscriptRef.current = '';
      setLiveTranscript('');

      if (wasCancelled) {
        setPhase('idle');
        return;
      }
      if (shouldFallback) {
        startRecordedVoice();
        return;
      }
      if (spokenText) {
        setMicPermission('granted');
        sendMessageToAgent(spokenText, true);
      } else {
        setPhase((prev) => (prev === 'listening' ? 'idle' : prev));
      }
    };

    try {
      recognition.start();
      setPhase('listening');
    } catch {
      recognitionRef.current = null;
      await startRecordedVoice();
    }
  }, [language, sendMessageToAgent, startRecordedVoice, stopPlayback, unlockAudio]);

  useEffect(() => {
    startVoiceInputRef.current = startVoiceInput;
  }, [startVoiceInput]);

  const stopAndSendVoice = () => {
    unlockAudio();
    if (recognitionRef.current) {
      recognitionCancelledRef.current = false;
      recognitionRef.current.stop();
      return;
    }
    cancelRecordingRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelVoiceInput = () => {
    if (recognitionRef.current) {
      recognitionCancelledRef.current = true;
      liveTranscriptRef.current = '';
      setLiveTranscript('');
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setPhase('idle');
    }
    cancelRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else if (phase === 'recording') {
      cleanupMeterAndStream();
      setPhase('idle');
    }
  };

  const handleSubmitText = (e: FormEvent) => {
    e.preventDefault();
    if (phase === 'thinking' || phase === 'transcribing' || phase === 'recording' || phase === 'listening') return;
    if (!inputText.trim()) return;
    unlockAudio();
    sendMessageToAgent(inputText, false);
  };

  const handleResetChat = () => {
    cancelVoiceInput();
    stopPlayback();
    clearAudioCache();
    setMessages([{ id: 'welcome', role: 'assistant', text: LOCALIZED_COPY[language].welcome }]);
    setError(null);
    setLastFailedTurn(null);
    setInputText('');
    setLiveTranscript('');
    setPhase('idle');
  };

  const statusLabel: Record<AgentPhase, string> = {
    idle: 'Ready to talk or type',
    listening: 'Listening… speak naturally',
    recording: 'Recording voice…',
    transcribing: 'Converting voice to text…',
    thinking: 'Thinking…',
    speaking: loadingAudioId ? 'Preparing voice…' : 'Speaking…',
  };

  const isBusy = phase === 'transcribing' || phase === 'thinking';
  const copy = LOCALIZED_COPY[language];

  return (
    <>
      {/* Floating Voice Chat Launcher */}
      {!isOpen && (
        <motion.button
          type="button"
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => setIsOpen(true)}
          aria-label="Open voice and chat assistant"
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex items-center gap-3 pl-2 pr-4 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white shadow-2xl border border-slate-700/80 cursor-pointer transition-colors group"
        >
          <div className="relative w-10 h-10 rounded-full overflow-hidden border-2 border-[#E8B735] bg-white shrink-0">
            <img
              src={AVATAR_URL}
              alt="Sanjib Sarkar Assistant"
              className="w-full h-full object-cover object-top"
            />
          </div>
          <div className="text-left leading-tight">
            <span className="block text-xs font-bold tracking-tight">Voice Chat</span>
            <span className="block text-[10px] text-blue-300 font-medium">বাংলা • हिन्दी • English</span>
          </div>
          <div className="w-8 h-8 rounded-full bg-[#1267D3] group-hover:bg-blue-500 flex items-center justify-center transition-colors ml-0.5">
            <Mic className="w-4 h-4 text-white" />
          </div>
        </motion.button>
      )}

      {/* Voice & Text Chat Drawer */}
      <AnimatePresence>
        {isOpen && (
          <motion.aside
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            aria-label="Voice and text chat assistant"
            className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[400px] h-[580px] max-h-[calc(100vh-2rem)] z-50 bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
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
                    Sanjib’s Voice Assistant
                  </h3>
                  <p className="text-[11px] text-blue-200 truncate mt-0.5">
                    {statusLabel[phase]}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (autoSpeak) stopPlayback();
                    setAutoSpeak((prev) => !prev);
                  }}
                  title={autoSpeak ? 'Mute automatic voice replies' : 'Turn on automatic voice replies'}
                  aria-label={autoSpeak ? 'Mute voice replies' : 'Unmute voice replies'}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    autoSpeak ? 'bg-white/15 hover:bg-white/25 text-white' : 'bg-black/25 hover:bg-black/35 text-slate-300'
                  }`}
                >
                  {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={handleResetChat}
                  title="Start new conversation"
                  aria-label="Reset chat"
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    cancelVoiceInput();
                    stopPlayback();
                    setIsOpen(false);
                  }}
                  title="Close assistant"
                  aria-label="Close voice chat"
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Compact Language & Voice Controls */}
            <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px] shrink-0">
              <div className="flex items-center gap-1 overflow-x-auto">
                {LANGUAGES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setLanguage(item.value)}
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

              <button
                type="button"
                onClick={() => setVoice((prev) => (prev === 'Charon' ? 'Kore' : 'Charon'))}
                title="Switch assistant voice"
                className="px-2 py-1 rounded-md bg-white border border-slate-200 text-slate-700 hover:border-slate-300 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {voice === 'Charon' ? 'Voice: Male' : 'Voice: Female'}
              </button>
            </div>

            {/* Messages Thread */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 bg-white">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isPlayingThis = speakingMessageId === msg.id;
                const isLoadingThis = loadingAudioId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                        isUser
                          ? 'bg-[#1267D3] text-white rounded-br-md shadow-xs'
                          : 'bg-slate-100 text-slate-800 border border-slate-200/80 rounded-bl-md'
                      }`}
                    >
                      {msg.text}
                    </div>

                    {!isUser && (
                      <button
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          if (isPlayingThis || isLoadingThis) {
                            stopPlayback();
                          } else {
                            speakMessage(msg.id, msg.text, false);
                          }
                        }}
                        className="mt-1 ml-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#1267D3] transition-colors cursor-pointer"
                      >
                        {isLoadingThis ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Loading voice…</span>
                          </>
                        ) : isPlayingThis ? (
                          <>
                            <Pause className="w-3 h-3 text-[#1267D3]" />
                            <span className="text-[#1267D3]">Stop</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3" />
                            <span>Listen</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                );
              })}

              {/* Quick Starter Prompts on Fresh Chat */}
              {messages.length === 1 && phase === 'idle' && (
                <div className="pt-1 flex flex-wrap gap-1.5">
                  {copy.prompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        sendMessageToAgent(prompt, false);
                      }}
                      className="text-left px-3 py-1.5 rounded-xl bg-blue-50/70 hover:bg-blue-100/80 text-[#1267D3] border border-blue-200/70 text-xs font-medium transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {/* Busy Indicator */}
              {isBusy && (
                <div className="flex items-start">
                  <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl rounded-bl-md bg-slate-100 border border-slate-200/80 text-xs font-medium text-slate-600">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1267D3]" />
                    <span>{phase === 'transcribing' ? 'Converting speech to text…' : 'Thinking…'}</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Microphone Permission Helper Banner */}
            {micPermission === 'denied' && (
              <div className="mx-3 mb-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs shrink-0 space-y-2">
                <p className="font-semibold leading-snug">
                  Turn on microphone access in your browser:
                </p>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  Click the tune/lock icon beside the address bar, set <strong>Microphone</strong> to <strong>Allow</strong>, then click Retry.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={startVoiceInput}
                    className="px-3 py-1.5 rounded-lg bg-[#1267D3] hover:bg-[#0e52aa] text-white font-bold text-[11px] cursor-pointer"
                  >
                    Retry Microphone
                  </button>
                  {isEmbedded && (
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 font-semibold text-[11px]"
                    >
                      <span>Open in New Tab</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Error Banner with Optional One-Tap Retry */}
            {error && micPermission !== 'denied' && (
              <div className="mx-3 mb-2 px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start justify-between gap-2 shrink-0">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <span className="block leading-snug">{error}</span>
                    {lastFailedTurn && (
                      <button
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          sendMessageToAgent(lastFailedTurn.text, lastFailedTurn.byVoice, true);
                        }}
                        className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] cursor-pointer"
                      >
                        Retry
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setLastFailedTurn(null);
                  }}
                  aria-label="Dismiss error"
                  className="text-red-500 hover:text-red-700 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Speaking Strip */}
            {phase === 'speaking' && !loadingAudioId && (
              <div className="mx-3 mb-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between text-xs shrink-0">
                <div className="flex items-center gap-2 text-[#1267D3] font-semibold">
                  <Volume2 className="w-4 h-4 animate-pulse" />
                  <span>Speaking reply…</span>
                </div>
                <button
                  type="button"
                  onClick={stopPlayback}
                  className="px-2.5 py-1 rounded-lg bg-[#1267D3] hover:bg-[#0e52aa] text-white font-bold text-[11px] cursor-pointer"
                >
                  Stop
                </button>
              </div>
            )}

            {/* Input / Voice Controls Footer */}
            <div className="p-3 bg-slate-50 border-t border-slate-200 shrink-0">
              {phase === 'listening' ? (
                <div className="flex items-center gap-2.5 bg-white border-2 border-[#1267D3] rounded-2xl px-3 py-2.5 shadow-xs">
                  <button
                    type="button"
                    onClick={cancelVoiceInput}
                    title="Cancel"
                    aria-label="Cancel listening"
                    className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#1267D3] mb-0.5">
                      <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                      <span>Listening…</span>
                    </div>
                    <p className="text-xs text-slate-700 truncate">
                      {liveTranscript || 'Speak clearly now…'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={stopAndSendVoice}
                    className="px-3.5 py-2.5 rounded-xl bg-[#1267D3] hover:bg-[#0e52aa] text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                </div>
              ) : phase === 'recording' ? (
                <div className="flex items-center gap-2.5 bg-white border-2 border-red-400 rounded-2xl px-3 py-2 shadow-xs">
                  <button
                    type="button"
                    onClick={cancelVoiceInput}
                    title="Cancel recording"
                    aria-label="Cancel recording"
                    className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between text-[11px] font-bold text-red-600 mb-1">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                        Listening… speak now
                      </span>
                      <span className="font-mono text-slate-700">{formatDuration(recordSeconds)}</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-red-100 overflow-hidden">
                      <div
                        className="h-full bg-red-500 rounded-full transition-all duration-75"
                        style={{ width: `${Math.max(10, Math.round(micLevel * 100))}%` }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={stopAndSendVoice}
                    className="px-3.5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Send</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitText} className="flex items-center gap-2">
                  <div className="flex-1 relative">
                    <MessageSquare className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      disabled={isBusy}
                      placeholder={copy.placeholder}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-slate-300 focus:border-[#1267D3] focus:outline-none focus:ring-2 focus:ring-[#1267D3]/15 text-sm text-slate-800 placeholder:text-slate-400 disabled:bg-slate-100"
                    />
                  </div>

                  {inputText.trim() ? (
                    <button
                      type="submit"
                      disabled={isBusy}
                      aria-label="Send message"
                      className="w-11 h-11 rounded-xl bg-[#1267D3] hover:bg-[#0e52aa] disabled:bg-slate-300 text-white flex items-center justify-center shrink-0 transition-colors shadow-sm cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={startVoiceInput}
                      title="Tap to speak"
                      aria-label="Tap to speak"
                      className="w-11 h-11 rounded-xl bg-[#1267D3] hover:bg-[#0e52aa] disabled:bg-slate-300 text-white flex items-center justify-center shrink-0 transition-all shadow-sm active:scale-95 cursor-pointer"
                    >
                      <Mic className="w-5 h-5" />
                    </button>
                  )}
                </form>
              )}

              <div className="mt-2 flex items-center justify-between gap-2 px-1 text-[11px] text-slate-500">
                <span className="truncate">{copy.listenHint}</span>
                <label className="inline-flex items-center gap-1.5 font-medium text-slate-600 cursor-pointer select-none shrink-0">
                  <input
                    type="checkbox"
                    checked={handsFree}
                    onChange={(e) => setHandsFree(e.target.checked)}
                    className="rounded border-slate-300 text-[#1267D3] focus:ring-[#1267D3]"
                  />
                  <span>Continuous</span>
                </label>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
