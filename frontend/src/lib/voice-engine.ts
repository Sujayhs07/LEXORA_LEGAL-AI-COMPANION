/**
 * Hybrid Multilingual Speech-to-Text & Text-to-Speech Engine (`voice-engine`).
 *
 * What: Combines neural server providers (**Deepgram Nova-3 STT** + **Murf AI TTS**)
 *       with zero-config browser fallback (Web Speech Recognition + SpeechSynthesis)
 *       for English (`en-IN`), Kannada (`kn-IN`), and Hindi (`hi-IN`).
 * Why: Uses Murf AI & Deepgram whenever backend API keys are configured and the
 *      user is signed in (giving studio-quality Indian voices across every browser),
 *      while guaranteeing seamless offline/guest fallback via browser speech APIs.
 * Used by: `VoiceAgentWidget.tsx` and `studio/[id]/page.tsx`.
 */

import { Language } from './types';
import { api } from './api';

export interface VoiceProviderStatus {
  deepgram_enabled: boolean;
  murf_enabled: boolean;
  stt_provider: 'deepgram' | 'browser';
  tts_provider: 'murf' | 'browser';
  murf_model?: string;
  murf_voices?: string[];
}

export function getPreferredMurfVoice(): string {
  if (typeof window === 'undefined') return 'Anisha';
  return localStorage.getItem('lexora_murf_voice') || 'Anisha';
}

export function setPreferredMurfVoice(voiceId: string): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('lexora_murf_voice', voiceId);
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

let cachedStatus: VoiceProviderStatus | null = null;
let activeSpeechSession = 0;
let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;

function hasAuthToken(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(sessionStorage.getItem('lexora_token'));
}

export async function refreshVoiceProviderStatus(): Promise<VoiceProviderStatus> {
  try {
    cachedStatus = await api.getVoiceStatus();
  } catch {
    cachedStatus = {
      deepgram_enabled: false,
      murf_enabled: false,
      stt_provider: 'browser',
      tts_provider: 'browser',
    };
  }
  return cachedStatus;
}

export function getCachedVoiceProviderStatus(): VoiceProviderStatus {
  return (
    cachedStatus || {
      deepgram_enabled: false,
      murf_enabled: false,
      stt_provider: 'browser',
      tts_provider: 'browser',
    }
  );
}

export function getSpeechLocale(language: Language): string {
  switch (language) {
    case 'kn':
      return 'kn-IN';
    case 'hi':
      return 'hi-IN';
    default:
      return 'en-IN';
  }
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const hasMediaRecorder =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition || hasMediaRecorder);
}

export function isSpeechSynthesisSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    typeof Audio !== 'undefined' ||
    (typeof window.speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined')
  );
}

/** Formats Markdown legal text into clean, natural spoken prose for TTS engines. */
export function formatTextForSpeech(rawText: string, language: Language): string {
  if (!rawText) return '';

  let cleaned = rawText
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/^>\s*/gm, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/(?:INR|Rs\.?|₹)\s*([\d,]+)(?:\/-)?/gi, (_, num) => {
      if (language === 'kn') return `${num} ರೂಪಾಯಿ`;
      if (language === 'hi') return `${num} रुपये`;
      return `${num} rupees`;
    })
    .replace(/•/g, ', ')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  cleaned = cleaned
    .replace(/Legal Safety Note:.*$/i, '')
    .replace(/\(ಗಮನಿಸಿ: ಇದು ಕೇವಲ ಶೈಕ್ಷಣಿಕ ಮಾಹಿತಿಯಾಗಿದ್ದು.*?\)/g, '')
    .replace(/\(सूचना: यह केवल शैक्षिक मार्गदर्शन है.*?\)/g, '')
    .trim();

  return cleaned;
}

function splitIntoSpeechChunks(text: string, maxLen = 190): string[] {
  const sentences = text
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length === 0) return text ? [text] : [];

  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      const subParts = sentence.split(/,\s+/).map((p) => p.trim()).filter(Boolean);
      let subCurrent = '';
      for (const part of subParts) {
        if ((subCurrent + ', ' + part).length <= maxLen) {
          subCurrent = subCurrent ? `${subCurrent}, ${part}` : part;
        } else {
          if (subCurrent) chunks.push(subCurrent);
          subCurrent = part;
        }
      }
      if (subCurrent) chunks.push(subCurrent);
      continue;
    }

    if ((current + ' ' + sentence).length <= maxLen) {
      current = current ? `${current} ${sentence}` : sentence;
    } else {
      if (current) chunks.push(current);
      current = sentence;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

export function pickBestVoice(language: Language): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || typeof window.speechSynthesis === 'undefined') return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const targetLocale = getSpeechLocale(language).toLowerCase();
  const langPrefix = language.toLowerCase();

  const exactMatches = voices.filter((v) => v.lang.toLowerCase() === targetLocale);
  const preferredExact =
    exactMatches.find((v) => /natural|google|microsoft|neural/i.test(v.name)) || exactMatches[0];
  if (preferredExact) return preferredExact;

  const prefixMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const preferredPrefix =
    prefixMatches.find((v) => /natural|google|microsoft|neural/i.test(v.name)) || prefixMatches[0];
  return preferredPrefix || null;
}

function cleanupAudioElement(): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.onended = null;
      activeAudioEl.onerror = null;
      activeAudioEl.pause();
      activeAudioEl.removeAttribute('src');
      activeAudioEl.load();
    } catch {
      // Ignore cleanup errors
    }
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // Ignore revoke errors
    }
    activeAudioUrl = null;
  }
}

export function stopSpeaking(): void {
  activeSpeechSession += 1;
  cleanupAudioElement();
  if (typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined') {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser errors when speechSynthesis is already idle
    }
  }
}

export interface SpeakOptions {
  language: Language;
  rate?: number;
  pitch?: number;
  voiceId?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: string) => void;
}

/** Browser-native sequential Web Speech Synthesis fallback. */
function speakWithBrowserTts(spokenText: string, sessionId: number, options: SpeakOptions): void {
  const { language, rate = 1.0, pitch = 1.0, onStart, onEnd, onError } = options;

  if (
    typeof window === 'undefined' ||
    typeof window.speechSynthesis === 'undefined' ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    onError?.('Text-to-speech is not supported in this browser.');
    onEnd?.();
    return;
  }

  const chunks = splitIntoSpeechChunks(spokenText);
  if (chunks.length === 0) {
    onEnd?.();
    return;
  }

  const beginQueue = () => {
    if (sessionId !== activeSpeechSession) return;
    const voice = pickBestVoice(language);
    const locale = getSpeechLocale(language);

    let index = 0;
    let started = false;

    const speakNext = () => {
      if (sessionId !== activeSpeechSession) return;
      if (index >= chunks.length) {
        onEnd?.();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = voice?.lang || locale;
      if (voice) utterance.voice = voice;
      utterance.rate = rate;
      utterance.pitch = pitch;

      utterance.onstart = () => {
        if (sessionId !== activeSpeechSession) return;
        if (!started) {
          started = true;
          onStart?.();
        }
      };

      utterance.onend = () => {
        if (sessionId !== activeSpeechSession) return;
        index += 1;
        speakNext();
      };

      utterance.onerror = (ev) => {
        if (sessionId !== activeSpeechSession) return;
        if (ev.error === 'interrupted' || ev.error === 'canceled') return;
        onError?.(ev.error || 'Speech playback failed');
        onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
    };

    speakNext();
  };

  const existingVoices = window.speechSynthesis.getVoices();
  if (existingVoices.length > 0) {
    beginQueue();
  } else {
    let resolved = false;
    const triggerOnce = () => {
      if (resolved) return;
      resolved = true;
      beginQueue();
    };
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.onvoiceschanged = null;
      triggerOnce();
    };
    setTimeout(triggerOnce, 180);
  }
}

/**
 * Speaks text using Murf AI neural TTS when configured & authenticated,
 * pipelining sentence 1 first while pre-fetching remaining sentences in parallel
 * so playback starts as quickly as possible, with automatic Web Speech fallback.
 */
export function speakText(rawText: string, options: SpeakOptions): void {
  const { language, rate = 1.0, voiceId, onStart, onEnd } = options;

  stopSpeaking();
  const sessionId = activeSpeechSession;

  const spokenText = formatTextForSpeech(rawText, language);
  if (!spokenText) {
    onEnd?.();
    return;
  }

  const run = async () => {
    const status = cachedStatus || (await refreshVoiceProviderStatus());
    if (sessionId !== activeSpeechSession) return;

    if (status.murf_enabled && hasAuthToken()) {
      const chosenVoice = voiceId || getPreferredMurfVoice();

      // Split into first sentence + remaining text (~240 chars per chunk) to start talking faster
      const rawSentences = splitIntoSpeechChunks(spokenText, 160);
      const murfChunks: string[] = [];
      if (rawSentences.length <= 1) {
        murfChunks.push(spokenText);
      } else {
        murfChunks.push(rawSentences[0]);
        let rest = rawSentences.slice(1).join(' ');
        while (rest.length > 0) {
          if (rest.length <= 420) {
            murfChunks.push(rest);
            break;
          }
          const slicePoint = rest.lastIndexOf('.', 420);
          const cut = slicePoint > 120 ? slicePoint + 1 : 420;
          murfChunks.push(rest.slice(0, cut).trim());
          rest = rest.slice(cut).trim();
        }
      }

      let started = false;
      try {
        let nextPromise: Promise<Blob> | null = api.synthesizeSpeech(murfChunks[0], language, rate, chosenVoice);

        for (let idx = 0; idx < murfChunks.length; idx++) {
          if (sessionId !== activeSpeechSession) return;
          const currentPromise: Promise<Blob> =
            nextPromise || api.synthesizeSpeech(murfChunks[idx], language, rate, chosenVoice);

          // Start prefetching chunk idx + 1 while awaiting / playing chunk idx
          nextPromise =
            idx + 1 < murfChunks.length
              ? api.synthesizeSpeech(murfChunks[idx + 1], language, rate, chosenVoice)
              : null;

          const blob = await currentPromise;
          if (sessionId !== activeSpeechSession) return;

          if (!started) {
            started = true;
            onStart?.();
          }

          await new Promise<void>((resolve, reject) => {
            const objectUrl = URL.createObjectURL(blob);
            const audio = new Audio(objectUrl);
            audio.playbackRate = rate;
            activeAudioEl = audio;
            activeAudioUrl = objectUrl;

            let settled = false;

            audio.onended = () => {
              if (settled || sessionId !== activeSpeechSession) return;
              settled = true;
              cleanupAudioElement();
              resolve();
            };

            audio.onerror = () => {
              if (settled || sessionId !== activeSpeechSession) return;
              settled = true;
              cleanupAudioElement();
              reject(new Error('Audio element playback failed'));
            };

            audio.play().catch((err) => {
              if (settled || sessionId !== activeSpeechSession) return;
              settled = true;
              cleanupAudioElement();
              reject(err);
            });
          });
        }

        if (sessionId === activeSpeechSession) {
          activeSpeechSession += 1;
          onEnd?.();
        }
        return;
      } catch {
        if (sessionId !== activeSpeechSession) return;
        cleanupAudioElement();
        if (started) {
          activeSpeechSession += 1;
          onEnd?.();
          return;
        }
      }
    }

    speakWithBrowserTts(spokenText, sessionId, options);
  };

  void run();
}

export interface ListenOptions {
  language: Language;
  onInterim?: (transcript: string) => void;
  onFinal: (transcript: string) => void;
  onError?: (code: string, friendlyMessage: string) => void;
  onEnd?: () => void;
}

export interface ListeningHandle {
  stop: () => void;
  abort: () => void;
}

function getFriendlyMicError(code: string, language: Language): string {
  if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'NotAllowedError') {
    if (language === 'kn') return 'ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿ ನಿರಾಕರಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ನಲ್ಲಿ ಅನುಮತಿಸಿ.';
    if (language === 'hi') return 'माइक्रोफ़ोन की अनुमति अस्वीकृत है। कृपया ब्राउज़र में माइक्रोफ़ोन अनुमति दें।';
    return 'Microphone access was blocked. Please allow microphone permission in your browser.';
  }
  if (code === 'no-speech') {
    if (language === 'kn') return 'ಯಾವುದೇ ಧ್ವನಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೊಮ್ಮೆ ಮಾತನಾಡಿ.';
    if (language === 'hi') return 'कोई आवाज़ नहीं सुनी गई। कृपया फिर से बोलें।';
    return 'No speech detected. Please tap the mic and speak clearly.';
  }
  if (code === 'audio-capture' || code === 'NotFoundError') {
    if (language === 'kn') return 'ಮೈಕ್ರೋಫೋನ್ ಸಾಧನ ಕಂಡುಬಂದಿಲ್ಲ.';
    if (language === 'hi') return 'कोई माइक्रोफ़ोन डिवाइस नहीं मिला।';
    return 'No microphone was found on this device.';
  }
  if (language === 'kn') return 'ಧ್ವನಿ ಗುರುತಿಸುವಲ್ಲಿ ದೋಷ ಉಂಟಾಗಿದೆ. ದಯವಿಟ್ಟು ಟೈಪ್ ಮಾಡಿ ಕೇಳಿ.';
  if (language === 'hi') return 'आवाज़ पहचानने में त्रुटि हुई। कृपया टाइप करके पूछें।';
  return 'Voice recognition encountered an issue. You can also type your question below.';
}

/** Captures audio via MediaRecorder + silence detection and transcribes via Deepgram Nova-3. */
function startDeepgramListening(options: ListenOptions): ListeningHandle {
  let mediaRecorder: MediaRecorder | null = null;
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let silenceTimer: number | null = null;
  let maxTimer: number | null = null;
  let cancelled = false;
  let stopped = false;

  const stopTracksAndTimers = () => {
    if (silenceTimer !== null) {
      window.clearInterval(silenceTimer);
      silenceTimer = null;
    }
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
  };

  const stopRecording = () => {
    if (stopped) return;
    stopped = true;
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try {
        mediaRecorder.stop();
      } catch {
        stopTracksAndTimers();
        options.onEnd?.();
      }
    } else {
      stopTracksAndTimers();
      options.onEnd?.();
    }
  };

  const begin = async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (cancelled || stopped) {
        stopTracksAndTimers();
        options.onEnd?.();
        return;
      }

      const chunks: BlobPart[] = [];
      const candidateMimes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const preferredMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? candidateMimes.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;

      mediaRecorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      mediaRecorder.onstop = async () => {
        const mimeType = mediaRecorder?.mimeType || 'audio/webm';
        stopTracksAndTimers();
        if (cancelled) {
          options.onEnd?.();
          return;
        }

        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size < 400) {
          options.onError?.('no-speech', getFriendlyMicError('no-speech', options.language));
          options.onEnd?.();
          return;
        }

        try {
          options.onInterim?.(
            options.language === 'kn'
              ? 'Deepgram ಮೂಲಕ ಪರಿಶೀಲಿಸುತ್ತಿದೆ...'
              : options.language === 'hi'
              ? 'Deepgram से पहचान हो रही है...'
              : 'Transcribing with Deepgram...'
          );
          const result = await api.transcribeAudio(blob, options.language);
          if (result.transcript && result.transcript.trim()) {
            options.onFinal(result.transcript.trim());
          } else {
            options.onError?.('no-speech', getFriendlyMicError('no-speech', options.language));
          }
        } catch {
          options.onError?.('deepgram-error', getFriendlyMicError('unknown', options.language));
        } finally {
          options.onEnd?.();
        }
      };

      mediaRecorder.start(250);
      options.onInterim?.(
        options.language === 'kn'
          ? 'ಮಾತನಾಡಿ... ಮುಗಿದ ನಂತರ ನಿಲ್ಲಿಸಿ ಒತ್ತಿ'
          : options.language === 'hi'
          ? 'बोलें... समाप्त होने पर रोकें दबाएँ'
          : 'Listening via Deepgram... (tap mic when done)'
      );

      // Lightweight silence detector to auto-finish after speaking stops for ~1.8s
      try {
        const AudioContextCtor =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioContextCtor) {
          audioCtx = new AudioContextCtor();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          let spokeOnce = false;
          let quietTicks = 0;

          silenceTimer = window.setInterval(() => {
            if (cancelled || stopped) return;
            analyser.getByteTimeDomainData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const v = (dataArray[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / dataArray.length);
            if (rms > 0.022) {
              spokeOnce = true;
              quietTicks = 0;
            } else if (spokeOnce) {
              quietTicks += 1;
              // ~0.9s silence after speech stops -> crisp turnaround to Deepgram
              if (quietTicks >= 6) {
                stopRecording();
              }
            }
          }, 150);
        }
      } catch {
        // Silence detector is optional; manual tap & maxTimer remain active
      }

      maxTimer = window.setTimeout(stopRecording, 14000);
    } catch (err) {
      stopTracksAndTimers();
      const name = err instanceof Error ? err.name : 'unknown';
      options.onError?.(name, getFriendlyMicError(name, options.language));
      options.onEnd?.();
    }
  };

  void begin();

  return {
    stop: stopRecording,
    abort: () => {
      cancelled = true;
      stopRecording();
    },
  };
}

/** Browser-native single-turn SpeechRecognition fallback. */
function startBrowserListening(options: ListenOptions): ListeningHandle | null {
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  const RecognitionCtor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!RecognitionCtor) {
    const msg =
      options.language === 'kn'
        ? 'ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ಇನ್‌ಪುಟ್ ಬೆಂಬಲವಿಲ್ಲ (Chrome, Edge ಅಥವಾ Deepgram API ಕೀ ಬಳಸಿ).'
        : options.language === 'hi'
        ? 'इस ब्राउज़र में वॉइस इनपुट समर्थित नहीं है (Chrome, Edge या Deepgram API कुंजी उपयोग करें)।'
        : 'Browser voice recognition requires Chrome/Edge unless Deepgram API key is configured.';
    options.onError?.('unsupported', msg);
    options.onEnd?.();
    return null;
  }

  const recognition = new RecognitionCtor();
  recognition.lang = getSpeechLocale(options.language);
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalTranscript = '';
  let deliveredFinal = false;

  recognition.onresult = (event: SpeechRecognitionEventLike) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0]?.transcript || '';
      if (result.isFinal) {
        finalTranscript += (finalTranscript ? ' ' : '') + text.trim();
      } else {
        interim += text;
      }
    }

    const preview = (finalTranscript + ' ' + interim).trim();
    if (preview) {
      options.onInterim?.(preview);
    }

    if (finalTranscript.trim() && !deliveredFinal) {
      deliveredFinal = true;
      options.onFinal(finalTranscript.trim());
    }
  };

  recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
    if (event.error === 'aborted') return;
    options.onError?.(event.error, getFriendlyMicError(event.error, options.language));
  };

  recognition.onend = () => {
    options.onEnd?.();
  };

  try {
    recognition.start();
  } catch {
    options.onError?.('start-failed', getFriendlyMicError('unknown', options.language));
    options.onEnd?.();
    return null;
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // Ignore already stopped
      }
    },
    abort: () => {
      try {
        recognition.abort();
      } catch {
        // Ignore already aborted
      }
    },
  };
}

/**
 * Starts multilingual voice capture: uses Deepgram Nova-3 STT when configured &
 * authenticated, or automatically falls back to browser SpeechRecognition.
 */
export function startListening(options: ListenOptions): ListeningHandle | null {
  if (typeof window === 'undefined') return null;

  const status = getCachedVoiceProviderStatus();
  const canUseMediaRecorder =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  if (status.deepgram_enabled && hasAuthToken() && canUseMediaRecorder) {
    return startDeepgramListening(options);
  }

  return startBrowserListening(options);
}
