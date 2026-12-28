'use client';

/**
 * Global Context-Aware Multilingual Voice Agent Widget (`VoiceAgentWidget`).
 *
 * What: Floating bottom-right Voice Legal Companion mounted across all routes.
 *       Supports browser Speech-to-Text (`en-IN`, `kn-IN`, `hi-IN`), natural chunked
 *       Text-to-Speech, hands-free conversation loop, voice navigation commands,
 *       spoken contract briefings (Summary / Top Risks / Missing Clauses), and
 *       document-grounded Q&A via `/api/v1/chat`.
 * Why: Makes complex contracts accessible to citizens who prefer listening or
 *      speaking in English, Kannada (ಕನ್ನಡ), or Hindi (हिन्दी), without requiring
 *      external paid voice API keys.
 * Used by: `frontend/src/app/layout.tsx`.
 */

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Mic, Volume2, VolumeX, X, Send, Sparkles,
  FileText, AlertTriangle, ShieldCheck, ArrowRight,
  Gauge, HelpCircle, MessageSquare
} from 'lucide-react';
import VoiceRobotAvatar from './VoiceRobotAvatar';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import { api } from '@/lib/api';
import { AnalysisResult, CitationItem, DocumentItem, Language } from '@/lib/types';
import {
  getPreferredMurfVoice,
  isSpeechRecognitionSupported,
  refreshVoiceProviderStatus,
  setPreferredMurfVoice,
  speakText,
  startListening,
  stopSpeaking,
  ListeningHandle,
  VoiceProviderStatus,
} from '@/lib/voice-engine';

interface VoiceTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: Language;
  citations?: CitationItem[];
  actionHref?: string;
  actionLabel?: string;
}

/** Extracts numeric document ID when the user is inside a document workspace route. */
function getDocumentIdFromPath(pathname: string): number | null {
  const match = pathname.match(/^\/(?:studio|risks|missing-clauses|reports|pdf-preview)\/(\d+)/);
  return match ? Number(match[1]) : null;
}

export default function VoiceAgentWidget() {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const activeDocId = getDocumentIdFromPath(pathname || '');

  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  const [interimText, setInterimText] = useState('');
  const [typedInput, setTypedInput] = useState('');
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [autoListen, setAutoListen] = useState<boolean>(false);
  const [voiceMuted, setVoiceMuted] = useState<boolean>(false);
  const [micSupported, setMicSupported] = useState<boolean>(true);
  const [providerStatus, setProviderStatus] = useState<VoiceProviderStatus>({
    deepgram_enabled: false,
    murf_enabled: false,
    stt_provider: 'browser',
    tts_provider: 'browser',
    murf_model: 'Falcon',
    murf_voices: ['Anisha', 'Nikhil'],
  });
  const [selectedVoice, setSelectedVoice] = useState<string>('Anisha');
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [activeDoc, setActiveDoc] = useState<DocumentItem | null>(null);
  const [cachedAnalysis, setCachedAnalysis] = useState<AnalysisResult | null>(null);

  const micHandleRef = useRef<ListeningHandle | null>(null);
  const turnsContainerRef = useRef<HTMLDivElement>(null);
  const autoListenRef = useRef(autoListen);
  const languageRef = useRef(language);
  const voiceMutedRef = useRef(voiceMuted);
  const speechRateRef = useRef(speechRate);
  const isOpenRef = useRef(isOpen);
  const selectedVoiceRef = useRef(selectedVoice);

  autoListenRef.current = autoListen;
  languageRef.current = language;
  voiceMutedRef.current = voiceMuted;
  speechRateRef.current = speechRate;
  isOpenRef.current = isOpen;
  selectedVoiceRef.current = selectedVoice;

  useEffect(() => {
    setMicSupported(isSpeechRecognitionSupported());
    setSelectedVoice(getPreferredMurfVoice());
    refreshVoiceProviderStatus().then(setProviderStatus).catch(() => {});
  }, []);

  // Reset cached document details & stale turns whenever route moves to another document
  useEffect(() => {
    setActiveDoc(null);
    setCachedAnalysis(null);
    setTurns([]);
    micHandleRef.current?.abort();
    stopSpeaking();
    setStatus('idle');
  }, [activeDocId]);

  // Cleanup active speech/recognition on unmount
  useEffect(() => {
    return () => {
      micHandleRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  // Load document title when widget opens inside a document route
  useEffect(() => {
    if (!isOpen || !activeDocId || !user) return;
    if (activeDoc?.id === activeDocId) return;
    api
      .getDocument(activeDocId)
      .then((doc) => setActiveDoc(doc))
      .catch(() => {});
  }, [isOpen, activeDocId, user, activeDoc?.id]);

  // Welcome greeting when opening the drawer (updates until the user asks a first question)
  useEffect(() => {
    if (!isOpen) return;
    if (turns.length > 1 || (turns.length === 1 && turns[0].id !== 'welcome-0')) return;

    const greeting = activeDocId
      ? language === 'kn'
        ? 'ನಮಸ್ಕಾರ! ನಾನು ಲೆಕ್ಸೋರಾ ಧ್ವನಿ ಸಹಾಯಕ. ಈ ಒಪ್ಪಂದದ ಅರ್ಥ ಏನು, ಏನು ಅಪಾಯವಿದೆ, ಅಥವಾ ಮುಂದೆ ಏನು ಮಾಡಬೇಕು ಎಂದು ಸರಳವಾಗಿ ಕೇಳಿ.'
        : language === 'hi'
        ? 'नमस्ते! मैं लेक्सोरा वॉइस एजेंट हूँ। इस कागज़ का मतलब क्या है, क्या खतरा है, या आगे आपको क्या करना है—सब सरल भाषा में पूछें।'
        : 'Hi! I am LEXORA. Ask me what this paper means, what to watch out for, or what you should do and prepare next.'
      : language === 'kn'
      ? 'ನಮಸ್ಕಾರ! ನಾನು ಲೆಕ್ಸೋರಾ ಧ್ವನಿ ಸಹಾಯಕ. ಒಪ್ಪಂದಕ್ಕೆ ಮುನ್ನ ಏನು ತಯಾರಿ ಮಾಡಬೇಕು, ಯಾವ ದಾಖಲೆ ಬೇಕು ಅಥವಾ ಯಾವುದೇ ಪ್ರಶ್ನೆ ಕೇಳಿ.'
      : language === 'hi'
      ? 'नमस्ते! मैं लेक्सोरा वॉइस एजेंट हूँ। दस्तखत से पहले क्या तैयारी करनी है, कौन से कागज़ चाहिए या कोई भी सवाल बोलकर पूछें।'
      : 'Hi! I am LEXORA. Ask me any question—like what papers to make next, what to check before signing, or open a contract.';

    setTurns([
      {
        id: 'welcome-0',
        role: 'assistant',
        text: greeting,
        language,
      },
    ]);
  }, [isOpen, activeDocId, language, turns.length]);

  const scrollTurnsToBottom = () => {
    setTimeout(() => {
      const box = turnsContainerRef.current;
      if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    }, 60);
  };

  const appendTurn = (turn: Omit<VoiceTurn, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setTurns((prev) => [...prev, { ...turn, id }]);
    scrollTurnsToBottom();
  };

  /** Fetches (or runs) document analysis so voice briefings always speak real findings. */
  const ensureDocAndAnalysis = async (docId: number): Promise<{ doc: DocumentItem; analysis: AnalysisResult }> => {
    let doc = activeDoc && activeDoc.id === docId ? activeDoc : null;
    if (!doc) {
      doc = await api.getDocument(docId);
      setActiveDoc(doc);
    }

    let analysis = cachedAnalysis && cachedAnalysis.document_id === docId ? cachedAnalysis : null;
    if (!analysis) {
      try {
        analysis = await api.getAnalysis(docId);
      } catch {
        analysis = await api.analyzeDocument(docId);
      }
      setCachedAnalysis(analysis);
    }
    return { doc, analysis };
  };

  /** Speaks assistant text and optionally triggers hands-free auto-listen for the next turn. */
  const speakResponse = (text: string, targetLang: Language, allowAutoFollowUp = true) => {
    if (voiceMutedRef.current) {
      setStatus('idle');
      return;
    }

    setStatus('thinking');
    speakText(text, {
      language: targetLang,
      rate: speechRateRef.current,
      voiceId: selectedVoiceRef.current,
      onStart: () => setStatus('speaking'),
      onEnd: () => {
        setStatus('idle');
        if (allowAutoFollowUp && autoListenRef.current && isOpenRef.current && isSpeechRecognitionSupported()) {
          setTimeout(() => {
            if (isOpenRef.current && autoListenRef.current) {
              beginVoiceCapture(targetLang);
            }
          }, 350);
        }
      },
      onError: () => setStatus('idle'),
    });
  };

  /** Stops both active microphone capture and any ongoing TTS audio. */
  const stopAllAudio = () => {
    micHandleRef.current?.abort();
    micHandleRef.current = null;
    stopSpeaking();
    setInterimText('');
    setStatus('idle');
  };

  /** Handles one-tap or spoken "Read Plain Summary" briefing. */
  const handleBriefSummary = async (lang: Language) => {
    if (!activeDocId || !user) return;
    setStatus('thinking');
    try {
      const { doc, analysis } = await ensureDocAndAnalysis(activeDocId);
      const summary =
        lang === 'kn'
          ? analysis.summary_kn || analysis.summary_en
          : lang === 'hi'
          ? analysis.summary_hi || analysis.summary_en
          : analysis.summary_en;

      const reply =
        lang === 'kn'
          ? `${doc.title} — ಸರಳ ಸಾರಾಂಶ: ${summary}`
          : lang === 'hi'
          ? `${doc.title} — सरल सारांश: ${summary}`
          : `${doc.title} — Plain-Language Summary: ${summary}`;

      appendTurn({ role: 'assistant', text: reply, language: lang });
      speakResponse(reply, lang);
    } catch {
      const err =
        lang === 'kn'
          ? 'ದಾಖಲೆಯ ಸಾರಾಂಶವನ್ನು ತರಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'
          : lang === 'hi'
          ? 'दस्तावेज़ का सारांश प्राप्त करने में समस्या हुई।'
          : 'Could not load the document summary right now.';
      appendTurn({ role: 'assistant', text: err, language: lang });
      speakResponse(err, lang, false);
    }
  };

  /** Handles one-tap or spoken "Read Top Risks" briefing. */
  const handleBriefRisks = async (lang: Language) => {
    if (!activeDocId || !user) return;
    setStatus('thinking');
    try {
      const { analysis } = await ensureDocAndAnalysis(activeDocId);
      const risks = analysis.risks || [];
      let reply = '';

      if (risks.length === 0) {
        reply =
          lang === 'kn'
            ? `ಒಟ್ಟಾರೆ ಅಪಾಯ ಮಟ್ಟ: ${analysis.overall_risk_level}. ಯಾವುದೇ ಪ್ರಮುಖ ಅಪಾಯಕಾರಿ ಷರತ್ತುಗಳು ಪತ್ತೆಯಾಗಿಲ್ಲ.`
            : lang === 'hi'
            ? `समग्र जोखिम स्तर: ${analysis.overall_risk_level}। कोई प्रमुख जोखिम वाला खंड नहीं मिला।`
            : `Overall risk level is ${analysis.overall_risk_level}. No major high-risk clauses were detected.`;
      } else {
        const top = risks.slice(0, 3);
        const lines = top.map((r, i) => {
          const exp =
            lang === 'kn'
              ? r.explanation_kn || r.explanation_en
              : lang === 'hi'
              ? r.explanation_hi || r.explanation_en
              : r.explanation_en;
          return `${i + 1}. ${r.severity} — ${r.clause_reference}: ${exp}`;
        });

        reply =
          lang === 'kn'
            ? `ಒಟ್ಟು ${risks.length} ಅಪಾಯಗಳು ಪತ್ತೆಯಾಗಿವೆ (ಒಟ್ಟಾರೆ ಮಟ್ಟ: ${analysis.overall_risk_level}). ಪ್ರಮುಖ ಅಪಾಯಗಳು:\n${lines.join('\n')}`
            : lang === 'hi'
            ? `कुल ${risks.length} जोखिम पाए गए हैं (समग्र स्तर: ${analysis.overall_risk_level})। मुख्य जोखिम:\n${lines.join('\n')}`
            : `Found ${risks.length} contractual risks (Overall level: ${analysis.overall_risk_level}). Top findings:\n${lines.join('\n')}`;
      }

      appendTurn({
        role: 'assistant',
        text: reply,
        language: lang,
        actionHref: `/risks/${activeDocId}`,
        actionLabel: t('studioOpenRiskCenter'),
      });
      speakResponse(reply, lang);
    } catch {
      const err =
        lang === 'kn'
          ? 'ಅಪಾಯಗಳ ವರದಿಯನ್ನು ಓದಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'
          : lang === 'hi'
          ? 'जोखिम विवरण लोड नहीं हो सका।'
          : 'Could not load risk findings right now.';
      appendTurn({ role: 'assistant', text: err, language: lang });
      speakResponse(err, lang, false);
    }
  };

  /** Handles one-tap or spoken "Missing Clauses" briefing. */
  const handleBriefMissing = async (lang: Language) => {
    if (!activeDocId || !user) return;
    setStatus('thinking');
    try {
      const { analysis } = await ensureDocAndAnalysis(activeDocId);
      const missing = analysis.missing_clauses || [];
      let reply = '';

      if (missing.length === 0) {
        reply =
          lang === 'kn'
            ? 'ಎಲ್ಲಾ ಪ್ರಮುಖ ನಾಗರಿಕ ರಕ್ಷಣಾ ಷರತ್ತುಗಳು ದಾಖಲೆಯಲ್ಲಿ ಇವೆ.'
            : lang === 'hi'
            ? 'सभी आवश्यक सुरक्षात्मक खंड इस दस्तावेज़ में मौजूद हैं।'
            : 'All core citizen protective safeguards appear present in this document.';
      } else {
        const top = missing.slice(0, 3);
        const lines = top.map((m, i) => {
          const why =
            lang === 'kn'
              ? m.why_it_matters_kn || m.why_it_matters_en
              : lang === 'hi'
              ? m.why_it_matters_hi || m.why_it_matters_en
              : m.why_it_matters_en;
          return `${i + 1}. ${m.clause_name} (${m.importance_level}): ${why}`;
        });

        reply =
          lang === 'kn'
            ? `ಒಟ್ಟು ${missing.length} ರಕ್ಷಣಾ ಷರತ್ತುಗಳು ಕಾಣೆಯಾಗಿವೆ:\n${lines.join('\n')}`
            : lang === 'hi'
            ? `कुल ${missing.length} आवश्यक सुरक्षा खंड अनुपस्थित हैं:\n${lines.join('\n')}`
            : `Detected ${missing.length} missing protective clauses:\n${lines.join('\n')}`;
      }

      appendTurn({
        role: 'assistant',
        text: reply,
        language: lang,
        actionHref: `/missing-clauses/${activeDocId}`,
        actionLabel: t('studioOpenChecklist'),
      });
      speakResponse(reply, lang);
    } catch {
      const err =
        lang === 'kn'
          ? 'ಕಾಣೆಯಾದ ಷರತ್ತುಗಳನ್ನು ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'
          : lang === 'hi'
          ? 'लापता खंडों की जाँच नहीं हो सकी।'
          : 'Could not check missing clauses right now.';
      appendTurn({ role: 'assistant', text: err, language: lang });
      speakResponse(err, lang, false);
    }
  };

  /** Executes a voice or typed query through navigation intents, briefings, or grounded RAG. */
  const processUserQuery = async (rawText: string) => {
    const query = rawText.trim();
    if (!query) return;

    const lang = languageRef.current;
    appendTurn({ role: 'user', text: query, language: lang });
    setTypedInput('');
    const lower = query.toLowerCase();

    // 1. Immediate Stop / Mute voice intent
    if (/^(stop|quiet|silence|mute|ನಿಲ್ಲಿಸು|ನಿಲ್ಲಿಸಿ|साइलेंट|चुप|रुको|रोको)$/i.test(lower)) {
      stopAllAudio();
      return;
    }

    // 1b. Casual Greeting / Small-Talk Intent (never send to PDF clause search!)
    const normalizedCasual = lower.replace(/[!.,?]+$/g, '').trim();
    const isCasualGreeting =
      /^(?:hi+|hii+|hello+|helo+|hey+|yo|hola|namaste|namaskara|vanakkam|good\s+(?:morning|afternoon|evening|night)|how\s+are\s+you|how\s+r\s+u|what'?s\s+up|who\s+are\s+you|thanks?|thank\s+you|thx|ty|ok|okay|bye|goodbye|ನಮಸ್ಕಾರ|ಹಾಯ್|ಹಲೋ|ಧನ್ಯವಾದಗಳು?|ಹೇಗಿದ್ದೀರಾ|नमस्ते|हाय|हैलो|हेलो|धन्यवाद|शुक्रिया|कैसे\s+हैं|कैसे\s+हो)(?:\s+(?:lexora|there|friend|assistant|bot|sir|madam))?$/i.test(
        normalizedCasual
      );

    if (isCasualGreeting) {
      if (user) {
        setStatus('thinking');
        try {
          const res = await api.askVoiceAssistant(query, lang, [], activeDocId);
          appendTurn({ role: 'assistant', text: res.answer, language: lang });
          speakResponse(res.answer, lang);
          return;
        } catch {
          // Fall through to clean local greeting
        }
      }

      const casualFallback =
        lang === 'kn'
          ? 'ನಮಸ್ಕಾರ! ನಾನು ಲೆಕ್ಸೋರಾ. ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ — ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ? ಒಪ್ಪಂದದ ವಿವರಗಳು ಅಥವಾ ಮುಂದಿನ ಹಂತಗಳ ಬಗ್ಗೆ ಕೇಳಿ.'
          : lang === 'hi'
          ? 'नमस्ते! मैं लेक्सोरा हूँ। बताइए आज मैं आपकी क्या मदद करूँ? आप दस्तावेज़ के विवरण या आगे क्या करना है पूछ सकते हैं।'
          : activeDocId
          ? 'Hi there! Doing great, thanks for saying hello. Ask me about the document details, top risks, or what you should do next!'
          : 'Hi there! Doing great! Ask me any question, or open a contract to check what is inside.';
      appendTurn({ role: 'assistant', text: casualFallback, language: lang });
      speakResponse(casualFallback, lang);
      return;
    }

    // 2. Language switching voice command
    if (/(switch|change|speak|talk).*(kannada)|^ಕನ್ನಡ|ಕನ್ನಡದಲ್ಲಿ/i.test(lower)) {
      setLanguage('kn');
      const reply = 'ಸರಿ, ಇನ್ನು ಮುಂದೆ ನಾನು ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡುತ್ತೇನೆ ಮತ್ತು ಉತ್ತರಿಸುತ್ತೇನೆ.';
      appendTurn({ role: 'assistant', text: reply, language: 'kn' });
      speakResponse(reply, 'kn');
      return;
    }
    if (/(switch|change|speak|talk).*(hindi)|^हिन्दी|^हिंदी|हिंदी में|हिन्दी में/i.test(lower)) {
      setLanguage('hi');
      const reply = 'ठीक है, अब से मैं हिन्दी में बात करूँगा और आपके प्रश्नों का उत्तर दूँगा।';
      appendTurn({ role: 'assistant', text: reply, language: 'hi' });
      speakResponse(reply, 'hi');
      return;
    }
    if (/(switch|change|speak|talk).*(english)|in english/i.test(lower)) {
      setLanguage('en');
      const reply = 'Sure! I have switched to English and will respond in English.';
      appendTurn({ role: 'assistant', text: reply, language: 'en' });
      speakResponse(reply, 'en');
      return;
    }

    // 3. Portal Navigation Commands
    if (/(open|go to|show).*dashboard|ಡ್ಯಾಶ್‌ಬೋರ್ಡ್|डैशबोर्ड/i.test(lower)) {
      const target = user ? '/dashboard' : '/auth?redirect=/dashboard';
      router.push(target);
      const reply =
        lang === 'kn'
          ? 'ನಿಮ್ಮ ದಾಖಲೆಗಳ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಲಾಗುತ್ತಿದೆ.'
          : lang === 'hi'
          ? 'आपका दस्तावेज़ डैशबोर्ड खोला जा रहा है।'
          : user
          ? 'Opening your Document Dashboard.'
          : 'Taking you to Sign In so you can access your Document Dashboard.';
      appendTurn({ role: 'assistant', text: reply, language: lang });
      speakResponse(reply, lang, false);
      return;
    }

    if (/(upload|new contract|new document|ದಾಖಲೆ ಅಪ್|ಅಪ್‌ಲೋಡ್|अपलोड)/i.test(lower)) {
      const target = user ? '/upload' : '/auth?redirect=/upload';
      router.push(target);
      const reply =
        lang === 'kn'
          ? 'ದಾಖಲೆ ಅಪ್‌ಲೋಡ್ ಪುಟವನ್ನು ತೆರೆಯಲಾಗುತ್ತಿದೆ. ನೀವು PDF, DOCX ಅಥವಾ TXT ಫೈಲ್ ಅಪ್‌ಲೋಡ್ ಮಾಡಬಹುದು.'
          : lang === 'hi'
          ? 'दस्तावेज़ अपलोड पृष्ठ खोला जा रहा है। आप PDF, DOCX या TXT फ़ाइल अपलोड कर सकते हैं।'
          : user
          ? 'Opening Document Upload. You can upload a PDF, DOCX, or TXT agreement.'
          : 'Taking you to Sign In before uploading your contract.';
      appendTurn({ role: 'assistant', text: reply, language: lang });
      speakResponse(reply, lang, false);
      return;
    }

    if (/(go home|home page|landing page|ಮುಖಪುಟ|होम पेज)/i.test(lower)) {
      router.push('/');
      const reply =
        lang === 'kn'
          ? 'ಮುಖಪುಟಕ್ಕೆ ಹಿಂತಿರುಗಲಾಗುತ್ತಿದೆ.'
          : lang === 'hi'
          ? 'मुख्य पृष्ठ पर जा रहे हैं।'
          : 'Returning to the LEXORA home page.';
      appendTurn({ role: 'assistant', text: reply, language: lang });
      speakResponse(reply, lang, false);
      return;
    }

    if (/(sign in|log in|login|demo account|ಸೈನ್ ಇನ್|साइन इन|लॉगिन)/i.test(lower) && !user) {
      router.push('/auth');
      const reply =
        lang === 'kn'
          ? 'ಸೈನ್ ಇನ್ ಪುಟವನ್ನು ತೆರೆಯಲಾಗುತ್ತಿದೆ. ತ್ವರಿತ ಪರೀಕ್ಷೆಗಾಗಿ ನೀವು Demo Account ಆಯ್ಕೆ ಮಾಡಬಹುದು.'
          : lang === 'hi'
          ? 'साइन इन पृष्ठ खोला जा रहा है। त्वरित परीक्षण के लिए आप Demo Account चुन सकते हैं।'
          : 'Opening the Sign In page. You can click Demo Account for instant access.';
      appendTurn({ role: 'assistant', text: reply, language: lang });
      speakResponse(reply, lang, false);
      return;
    }

    // 4. Document-Specific Context Routes (/studio/[id], /risks/[id], etc.)
    if (activeDocId && user) {
      if (/(download|export).*(pdf|report|brief)|ಪಿಡಿಎಫ್|रिपोर्ट डाउनलोड/i.test(lower)) {
        setStatus('thinking');
        try {
          await api.downloadReport(activeDocId);
          const reply =
            lang === 'kn'
              ? 'ನಿಮ್ಮ PDF ವಿಶ್ಲೇಷಣಾ ವರದಿಯನ್ನು ಡೌನ್‌ಲೋಡ್ ಮಾಡಲಾಗುತ್ತಿದೆ.'
              : lang === 'hi'
              ? 'आपकी PDF विश्लेषण रिपोर्ट डाउनलोड की जा रही है।'
              : 'Downloading your PDF Legal Brief report now.';
          appendTurn({ role: 'assistant', text: reply, language: lang });
          speakResponse(reply, lang, false);
        } catch {
          const reply =
            lang === 'kn'
              ? 'PDF ವರದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'
              : lang === 'hi'
              ? 'PDF रिपोर्ट डाउनलोड नहीं हो सकी।'
              : 'Could not download the PDF report.';
          appendTurn({ role: 'assistant', text: reply, language: lang });
          speakResponse(reply, lang, false);
        }
        return;
      }

      if (/(open|show|go to).*(pdf preview|insertion preview|where to add)|ಪೂರ್ವವೀಕ್ಷಣೆ|पूर्वावलोकन/i.test(lower)) {
        router.push(`/pdf-preview/${activeDocId}`);
        const reply =
          lang === 'kn'
            ? 'ಕಾಣೆಯಾದ ಷರತ್ತುಗಳನ್ನು PDF ನಲ್ಲಿ ಎಲ್ಲಿ ಸೇರಿಸಬೇಕು ಎಂದು ತೋರಿಸುವ ಪೂರ್ವವೀಕ್ಷಣೆ ತೆರೆಯಲಾಗುತ್ತಿದೆ.'
            : lang === 'hi'
            ? 'PDF में गायब नियम कहाँ जोड़ने हैं, इसका पूर्वावलोकन खोला जा रहा है।'
            : 'Opening the structural PDF preview showing where missing clauses can be added.';
        appendTurn({ role: 'assistant', text: reply, language: lang });
        speakResponse(reply, lang, false);
        return;
      }

      if (/(open|show|go to).*(risk|risks)|ಅಪಾಯ ಪುಟ|जोखिम केंद्र/i.test(lower)) {
        router.push(`/risks/${activeDocId}`);
        const reply =
          lang === 'kn'
            ? 'ಅಪಾಯ ಪತ್ತೆ ಕೇಂದ್ರವನ್ನು ತೆರೆಯಲಾಗುತ್ತಿದೆ.'
            : lang === 'hi'
            ? 'जोखिम पहचान केंद्र खोला जा रहा है।'
            : 'Opening the dedicated Risk Detection Center.';
        appendTurn({ role: 'assistant', text: reply, language: lang });
        speakResponse(reply, lang, false);
        return;
      }

      if (/(open|show|go to).*(missing)|ಕಾಣೆಯಾದ ಪುಟ|लापता खंड पेज/i.test(lower)) {
        router.push(`/missing-clauses/${activeDocId}`);
        const reply =
          lang === 'kn'
            ? 'ಕಾಣೆಯಾದ ಷರತ್ತುಗಳ ಪರಿಶೀಲನಾ ಪಟ್ಟಿಯನ್ನು ತೆರೆಯಲಾಗುತ್ತಿದೆ.'
            : lang === 'hi'
            ? 'लापता खंड जाँच पृष्ठ खोला जा रहा है।'
            : 'Opening the Missing-Clause Checklist.';
        appendTurn({ role: 'assistant', text: reply, language: lang });
        speakResponse(reply, lang, false);
        return;
      }

      // Spoken Briefings inside active document
      if (/(read|give|tell|what is).*(summary|overview|about)|^summary$|ಸಾರಾಂಶ|सारांश/i.test(lower)) {
        await handleBriefSummary(lang);
        return;
      }
      if (/(read|give|tell|what are).*(risk|risks|danger|problem)|^risks?$|ಅಪಾಯಗಳು|ಮುಖ್ಯ ಅಪಾಯ|जोखिम|खतरे/i.test(lower)) {
        await handleBriefRisks(lang);
        return;
      }
      if (/(read|give|tell|what are).*(missing|omitted|absent)|^missing clauses?$|ಕಾಣೆಯಾದ|लापता/i.test(lower)) {
        await handleBriefMissing(lang);
        return;
      }

      // Otherwise send straight to grounded multilingual RAG API
      setStatus('thinking');
      try {
        const res = await api.sendChatMessage(activeDocId, query, lang);
        window.dispatchEvent(
          new CustomEvent('lexora-chat-updated', { detail: { documentId: activeDocId } })
        );
        appendTurn({
          role: 'assistant',
          text: res.content,
          language: res.language || lang,
          citations: res.citations,
        });
        speakResponse(res.content, res.language || lang);
      } catch {
        const err =
          lang === 'kn'
            ? 'ಕ್ಷಮಿಸಿ, AI ಸಹಾಯಕರಿಂದ ಉತ್ತರ ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.'
            : lang === 'hi'
            ? 'क्षमा करें, AI सहायक से उत्तर प्राप्त करने में त्रुटि हुई।'
            : 'Sorry, I could not reach the AI assistant for this document.';
        appendTurn({ role: 'assistant', text: err, language: lang });
        speakResponse(err, lang, false);
      }
      return;
    }

    // 5. General Citizen Portal & Gemini Research Mode (outside active document routes)
    setStatus('thinking');

    if (/(?:open|load|try|show|start).*(?:sample|demo)|^sample$|^demo$|ಮಾದರಿ ಒಪ್ಪಂದ ತೆರೆ|नमूना खोल/i.test(lower)) {
      if (user) {
        try {
          const doc = await api.loadSampleDocument(1);
          const reply =
            lang === 'kn'
              ? 'ಮಾದರಿ ಬಾಡಿಗೆ ಒಪ್ಪಂದವನ್ನು ಸ್ಟುಡಿಯೋದಲ್ಲಿ ತೆರೆಯಲಾಗುತ್ತಿದೆ. ಅಲ್ಲಿ ನೀವು ಪ್ರಶ್ನೆಗಳನ್ನು ಕೇಳಬಹುದು.'
              : lang === 'hi'
              ? 'नमूना किराया अनुबंध को स्टूडियो में खोला जा रहा है। वहाँ आप कोई भी प्रश्न पूछ सकते हैं।'
              : 'Opening the Sample Rental Agreement in Studio now.';
          appendTurn({
            role: 'assistant',
            text: reply,
            language: lang,
            actionHref: `/studio/${doc.id}`,
            actionLabel: t('loadInStudio'),
          });
          speakResponse(reply, lang, false);
          router.push(`/studio/${doc.id}`);
          return;
        } catch {
          // Fall through to helpful response below
        }
      } else {
        router.push('/auth');
        const reply =
          lang === 'kn'
            ? 'ಮಾದರಿ ಒಪ್ಪಂದವನ್ನು ತೆರೆಯಲು ದಯವಿಟ್ಟು ಮೊದಲು Demo Account ಮೂಲಕ ಸೈನ್ ಇನ್ ಮಾಡಿ.'
            : lang === 'hi'
            ? 'नमूना अनुबंध खोलने के लिए कृपया पहले Demo Account से साइन इन करें।'
            : 'Please sign in with the Demo Account first so I can open the sample contract for you.';
        appendTurn({ role: 'assistant', text: reply, language: lang });
        speakResponse(reply, lang, false);
        return;
      }
    }

    if (/(my document|latest document|open document|ನನ್ನ ದಾಖಲೆ|ಇತ್ತೀಚಿನ ದಾಖಲೆ|मेरे दस्तावेज़)/i.test(lower) && user) {
      try {
        const docs = await api.listDocuments();
        if (docs.length === 0) {
          const reply =
            lang === 'kn'
              ? 'ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಇನ್ನೂ ಯಾವುದೇ ದಾಖಲೆಗಳಿಲ್ಲ. ಹೊಸ ಒಪ್ಪಂದವನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಅಥವಾ ಮಾದರಿ ಒಪ್ಪಂದವನ್ನು ತೆರೆಯಿರಿ.'
              : lang === 'hi'
              ? 'आपके खाते में अभी कोई दस्तावेज़ नहीं है। आप नया अनुबंध अपलोड कर सकते हैं या नमूना खोल सकते हैं।'
              : 'You do not have any documents yet. Would you like to upload a contract or try a sample agreement?';
          appendTurn({ role: 'assistant', text: reply, language: lang, actionHref: '/upload', actionLabel: t('navUpload') });
          speakResponse(reply, lang);
          return;
        }
        const latest = docs[0];
        const reply =
          lang === 'kn'
            ? `ನಿಮ್ಮ ಬಳಿ ${docs.length} ದಾಖಲೆಗಳಿವೆ. ಇತ್ತೀಚಿನ ದಾಖಲೆ "${latest.title}". ಸ್ಟುಡಿಯೋದಲ್ಲಿ ತೆರೆಯಲು ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ.`
            : lang === 'hi'
            ? `आपके पास ${docs.length} दस्तावेज़ हैं। सबसे नया दस्तावेज़ "${latest.title}" है। इसे स्टूडियो में खोलने के लिए नीचे क्लिक करें।`
            : `You have ${docs.length} documents. Your latest document is "${latest.title}". Click below to open it in Studio.`;
        appendTurn({
          role: 'assistant',
          text: reply,
          language: lang,
          actionHref: `/studio/${latest.id}`,
          actionLabel: t('loadInStudio'),
        });
        speakResponse(reply, lang);
        return;
      } catch {
        // Fallback below
      }
    }

    // Signed-in users get real Gemini-powered plain-language answers & research on any question
    if (user && !/(what can lexora do|ಲೆಕ್ಸೋರಾ ಏನು ಮಾಡುತ್ತದೆ|लेक्सोरा क्या कर सकता है)/i.test(lower)) {
      try {
        const historyPayload = turns
          .filter((item) => item.id !== 'welcome-0')
          .slice(-6)
          .map((item) => ({ role: item.role, content: item.text }));
        const res = await api.askVoiceAssistant(query, lang, historyPayload, activeDocId);
        appendTurn({
          role: 'assistant',
          text: res.answer,
          language: lang,
        });
        speakResponse(res.answer, lang);
        return;
      } catch {
        // Fall through to helpful portal reply below if network fails
      }
    }

    // Portal capability overview (guest or explicit help request)
    const guideReply =
      lang === 'kn'
        ? 'ಲೆಕ್ಸೋರಾ ನಿಮ್ಮ ಒಪ್ಪಂದಗಳನ್ನು ಸರಳ ಕನ್ನಡದಲ್ಲಿ ವಿವರಿಸುತ್ತದೆ, ಅಪಾಯಗಳನ್ನು ತೋರಿಸುತ್ತದೆ ಮತ್ತು ಮುಂದೆ ಏನು ಮಾಡಬೇಕು ಎಂದು ಮಾರ್ಗದರ್ಶನ ನೀಡುತ್ತದೆ. ಪ್ರಾರಂಭಿಸಲು ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಅಥವಾ ಸ್ಟುಡಿಯೋದಿಂದ ಯಾವುದೇ ದಾಖಲೆಯನ್ನು ತೆರೆಯಿರಿ.'
        : lang === 'hi'
        ? 'लेक्सोरा आपके कागज़ों को आसान हिन्दी में समझाता है, छुपे खतरे बताता है और आगे क्या कदम उठाने हैं यह भी समझाता है। शुरू करने के लिए डैशबोर्ड से कोई दस्तावेज़ खोलें।'
        : user
        ? 'LEXORA explains contracts in simple everyday words, spots hidden risks and missing protections, and tells you what steps to take next. Ask me any question directly, or open a contract from your Dashboard.'
        : 'LEXORA explains contracts in simple words, catches hidden traps, and answers voice questions in English, Kannada, and Hindi. Click Sign In and choose Demo Account to ask anything.';

    appendTurn({
      role: 'assistant',
      text: guideReply,
      language: lang,
      actionHref: user ? '/dashboard' : '/auth',
      actionLabel: user ? t('navDashboard') : t('navSignIn'),
    });
    speakResponse(guideReply, lang);
  };

  /** Starts browser microphone speech capture in the active UI language. */
  const beginVoiceCapture = (overrideLang?: Language) => {
    stopAllAudio();
    const targetLang = overrideLang || languageRef.current;
    setStatus('listening');
    setInterimText('');

    const handle = startListening({
      language: targetLang,
      onInterim: (text) => setInterimText(text),
      onFinal: (finalTranscript) => {
        setInterimText('');
        micHandleRef.current = null;
        processUserQuery(finalTranscript);
      },
      onError: (_code, friendly) => {
        setInterimText('');
        micHandleRef.current = null;
        setStatus('idle');
        appendTurn({ role: 'assistant', text: friendly, language: targetLang });
      },
      onEnd: () => {
        micHandleRef.current = null;
        setStatus((prev) => (prev === 'listening' ? 'idle' : prev));
      },
    });

    if (handle) {
      micHandleRef.current = handle;
    } else {
      setStatus('idle');
    }
  };

  const handleMicToggle = () => {
    if (status === 'listening') {
      micHandleRef.current?.stop();
      setStatus(providerStatus.deepgram_enabled && user ? 'thinking' : 'idle');
      return;
    }
    if (status === 'speaking') {
      stopSpeaking();
      setStatus('idle');
      return;
    }
    beginVoiceCapture();
  };

  const handleSendTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedInput.trim()) return;
    processUserQuery(typedInput);
  };

  const cycleSpeechRate = () => {
    setSpeechRate((prev) => (prev === 1.0 ? 1.15 : prev === 1.15 ? 0.85 : 1.0));
  };

  return (
    <>
      {/* Expanded Voice Legal Companion Drawer */}
      {isOpen && (
        <div
          role="dialog"
          aria-label={t('voiceAgentName')}
          className="print:hidden fixed bottom-20 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[410px] max-h-[80vh] bg-[#FAF6F0] border-2 border-[#173D32] rounded-xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="bg-[#173D32] text-[#F3EBDD] px-4 py-3 flex items-center justify-between">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="shrink-0">
                <VoiceRobotAvatar state={status} size="sm" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center space-x-1.5">
                  <h3 className="font-serif text-sm font-bold truncate">{t('voiceAgentName')}</h3>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#315D49] text-[#F3EBDD] uppercase font-mono">
                    {language}
                  </span>
                </div>
                <p className="text-[10px] text-[#E6D4C0] truncate">
                  {activeDocId
                    ? activeDoc?.title || t('voiceModeContract')
                    : t('voiceModeGuide')}
                  {' • '}
                  {user && (providerStatus.deepgram_enabled || providerStatus.murf_enabled)
                    ? `${providerStatus.deepgram_enabled ? 'Deepgram' : 'Browser'} STT · ${providerStatus.murf_enabled ? 'Murf AI' : 'Browser'} TTS`
                    : 'Browser Voice'}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1">
              {/* Murf Falcon Voice Actor Switcher (Anisha / Nikhil) */}
              {user && providerStatus.murf_enabled && (
                <button
                  type="button"
                  onClick={() => {
                    const voices = providerStatus.murf_voices?.length ? providerStatus.murf_voices : ['Anisha', 'Nikhil'];
                    const next = voices[(voices.indexOf(selectedVoice) + 1) % voices.length];
                    setSelectedVoice(next);
                    setPreferredMurfVoice(next);
                  }}
                  className="px-2 py-1 rounded text-[10px] font-semibold bg-[#B77B50] hover:bg-[#9E641B] text-[#FFFFFF] transition-colors"
                  title="Switch Murf Falcon Voice (Anisha / Nikhil)"
                >
                  {selectedVoice}
                </button>
              )}

              {/* Speed Selector */}
              <button
                type="button"
                onClick={cycleSpeechRate}
                className="px-1.5 py-1 rounded text-[10px] font-mono bg-[#315D49] hover:bg-[#B77B50] text-[#F3EBDD] transition-colors flex items-center space-x-1"
                title="Speech Speed"
              >
                <Gauge className="w-3 h-3" />
                <span>{speechRate}x</span>
              </button>

              {/* Mute / Unmute Audio */}
              <button
                type="button"
                onClick={() => {
                  const next = !voiceMuted;
                  setVoiceMuted(next);
                  if (next) stopSpeaking();
                }}
                className="p-1.5 rounded hover:bg-[#315D49] text-[#F3EBDD] transition-colors"
                title={voiceMuted ? 'Unmute Voice' : 'Mute Voice'}
              >
                {voiceMuted ? <VolumeX className="w-4 h-4 text-[#E8B2B2]" /> : <Volume2 className="w-4 h-4 text-[#B77B50]" />}
              </button>

              {/* Close Panel */}
              <button
                type="button"
                onClick={() => {
                  stopAllAudio();
                  setIsOpen(false);
                }}
                className="p-1.5 rounded hover:bg-[#315D49] text-[#F3EBDD] transition-colors"
                title="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Voice Orb & Controls Bar */}
          <div className="bg-[#FBF8F3] border-b border-[#D8D0C3] px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center space-x-3 min-w-0">
              <button
                type="button"
                onClick={handleMicToggle}
                disabled={status === 'thinking'}
                className={`relative w-14 h-14 rounded-full flex items-center justify-center transition-all shadow-sm shrink-0 border-2 ${
                  status === 'listening'
                    ? 'bg-[#FDF1F1] border-[#992E2E] ring-4 ring-[#992E2E]/20 scale-105'
                    : status === 'speaking'
                    ? 'bg-[#FEF7EE] border-[#B77B50] ring-4 ring-[#B77B50]/20'
                    : 'bg-[#FAF6F0] hover:bg-[#EAE1D1] border-[#173D32]'
                } disabled:opacity-50`}
                title={status === 'listening' ? t('voiceStopBtn') : t('voiceSpeakQuestionBtn')}
              >
                <VoiceRobotAvatar state={status} size="md" />
                <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#173D32] border border-[#B77B50] flex items-center justify-center text-[#F3EBDD]">
                  <Mic className="w-2.5 h-2.5" />
                </span>
              </button>

              <div className="min-w-0">
                <div className="flex items-center space-x-2">
                  <span className="text-xs font-bold text-[#173D32]">
                    {status === 'listening'
                      ? t('voiceListening')
                      : status === 'speaking'
                      ? t('voiceSpeaking')
                      : status === 'thinking'
                      ? t('voiceThinking')
                      : t('voiceReady')}
                  </span>
                  {(status === 'listening' || status === 'speaking') && (
                    <span className="flex items-end space-x-0.5 h-3">
                      <span className="w-0.5 h-2 bg-[#B77B50] animate-bounce" />
                      <span className="w-0.5 h-3 bg-[#173D32] animate-bounce [animation-delay:120ms]" />
                      <span className="w-0.5 h-2 bg-[#B77B50] animate-bounce [animation-delay:240ms]" />
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#77766E] truncate">
                  {interimText
                    ? `"${interimText}"`
                    : !micSupported
                    ? 'Type below — audio replies active'
                    : t('voiceCommandHint')}
                </p>
              </div>
            </div>

            {/* Hands-free Auto-Listen Toggle */}
            <button
              type="button"
              onClick={() => setAutoListen((v) => !v)}
              className={`px-2 py-1 rounded border text-[10px] font-semibold shrink-0 transition-colors ${
                autoListen
                  ? 'bg-[#173D32] text-white border-[#173D32]'
                  : 'bg-[#FFFFFF] text-[#77766E] border-[#D8D0C3] hover:text-[#173D32]'
              }`}
              title="Automatically listen again after the Voice Agent finishes speaking"
            >
              {autoListen ? t('voiceHandsFreeOn') : t('voiceHandsFreeOff')}
            </button>
          </div>

          {/* Context-Aware Quick Spoken Briefings */}
          <div className="bg-[#FAF6F0] border-b border-[#D8D0C3] px-3 py-2 flex flex-wrap gap-1.5">
            {activeDocId && user ? (
              <>
                <button
                  type="button"
                  disabled={status === 'thinking'}
                  onClick={() => handleBriefSummary(language)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#FFFFFF] border border-[#D8D0C3] hover:border-[#173D32] text-[#173D32] font-medium flex items-center space-x-1 transition-colors"
                >
                  <FileText className="w-3 h-3 text-[#B77B50]" />
                  <span>{t('voiceReadSummary')}</span>
                </button>
                <button
                  type="button"
                  disabled={status === 'thinking'}
                  onClick={() => handleBriefRisks(language)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#FFFFFF] border border-[#E8B2B2] hover:border-[#992E2E] text-[#992E2E] font-medium flex items-center space-x-1 transition-colors"
                >
                  <AlertTriangle className="w-3 h-3" />
                  <span>{t('voiceReadRisks')}</span>
                </button>
                <button
                  type="button"
                  disabled={status === 'thinking'}
                  onClick={() => handleBriefMissing(language)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#FFFFFF] border border-[#E8CBA1] hover:border-[#B77B50] text-[#9E641B] font-medium flex items-center space-x-1 transition-colors"
                >
                  <ShieldCheck className="w-3 h-3" />
                  <span>{t('voiceReadMissing')}</span>
                </button>
                <button
                  type="button"
                  disabled={status === 'thinking'}
                  onClick={() => processUserQuery(t('voiceWhatNextBtn'))}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#FFFFFF] border border-[#D8D0C3] hover:border-[#173D32] text-[#173D32] font-medium flex items-center space-x-1 transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-[#B77B50]" />
                  <span>{t('voiceWhatNextBtn')}</span>
                </button>
              </>
            ) : (
              <>
                {user && (
                  <button
                    type="button"
                    disabled={status === 'thinking'}
                    onClick={() => processUserQuery(t('voiceWhatNextBtn'))}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-[#FFFFFF] border border-[#D8D0C3] hover:border-[#173D32] text-[#173D32] font-medium flex items-center space-x-1 transition-colors"
                  >
                    <Sparkles className="w-3 h-3 text-[#B77B50]" />
                    <span>{t('voiceWhatNextBtn')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => processUserQuery(t('voiceGuideCap'))}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#FFFFFF] border border-[#D8D0C3] hover:border-[#173D32] text-[#173D32] font-medium flex items-center space-x-1 transition-colors"
                >
                  <HelpCircle className="w-3 h-3 text-[#B77B50]" />
                  <span>{t('voiceGuideCap')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => processUserQuery(user ? 'my documents' : 'sign in')}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#FFFFFF] border border-[#D8D0C3] hover:border-[#173D32] text-[#173D32] font-medium flex items-center space-x-1 transition-colors"
                >
                  <MessageSquare className="w-3 h-3 text-[#B77B50]" />
                  <span>{user ? t('voiceOpenDashboard') : t('navSignIn')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => processUserQuery('open sample rental agreement')}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#FFFFFF] border border-[#D8D0C3] hover:border-[#173D32] text-[#173D32] font-medium flex items-center space-x-1 transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-[#B77B50]" />
                  <span>{t('voiceOpenSample')}</span>
                </button>
              </>
            )}

            {status === 'speaking' && (
              <button
                type="button"
                onClick={stopAllAudio}
                className="text-[11px] px-2.5 py-1 rounded-full bg-[#FDF1F1] border border-[#E8B2B2] text-[#992E2E] font-semibold flex items-center space-x-1"
              >
                <VolumeX className="w-3 h-3" />
                <span>{t('voiceStopBtn')}</span>
              </button>
            )}
          </div>

          {/* Conversation Transcript */}
          <div
            ref={turnsContainerRef}
            className="flex-1 min-h-[180px] max-h-[300px] overflow-y-auto p-3.5 space-y-2.5 bg-[#FAF6F0]"
          >
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`p-3 rounded-lg text-xs space-y-2 ${
                  turn.role === 'user'
                    ? 'bg-[#173D32] text-[#FFFFFF] ml-8'
                    : 'bg-[#FFFFFF] border border-[#D8D0C3] text-[#252B29] mr-4 shadow-sm'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] opacity-80">
                  <span className="font-semibold uppercase tracking-wider">
                    {turn.role === 'user' ? t('chatUserLabel') : t('voiceAgentName')}
                  </span>
                  {turn.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => speakResponse(turn.text, turn.language, false)}
                      className="inline-flex items-center space-x-1 text-[#173D32] hover:text-[#B77B50] font-semibold"
                      title={t('voiceListenBtn')}
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>{t('voiceListenBtn')}</span>
                    </button>
                  )}
                </div>

                <p className="whitespace-pre-line leading-relaxed">{turn.text}</p>

                {turn.citations && turn.citations.length > 0 && activeDocId && (
                  <div className="pt-1.5 border-t border-[#D8D0C3]/60 space-y-1">
                    {turn.citations.slice(0, 2).map((c, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          if (!pathname.startsWith(`/studio/${activeDocId}`)) {
                            router.push(`/studio/${activeDocId}`);
                          }
                        }}
                        className="w-full text-left bg-[#FAF6F0] hover:bg-[#FBF8F3] px-2 py-1 rounded border border-[#D8D0C3] flex items-center justify-between text-[10px] text-[#173D32]"
                      >
                        <span className="truncate">
                          <strong>{t('pageLabel')} {c.page_number}:</strong> {c.clause_heading}
                        </span>
                        <ArrowRight className="w-3 h-3 text-[#B77B50] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                {turn.actionHref && turn.actionLabel && (
                  <button
                    type="button"
                    onClick={() => router.push(turn.actionHref!)}
                    className="inline-flex items-center space-x-1 text-[11px] font-semibold text-[#B77B50] hover:text-[#173D32] underline pt-0.5"
                  >
                    <span>{turn.actionLabel}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}

            {/* Animated Thinking Bubble while Gemini / Murf prepares reply */}
            {status === 'thinking' && (
              <div className="p-3 rounded-lg bg-[#FFFFFF] border border-[#B77B50]/60 text-[#252B29] mr-4 shadow-sm flex items-center space-x-3">
                <VoiceRobotAvatar state="thinking" size="sm" />
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center space-x-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#173D32]">
                      {t('voiceThinking')}
                    </span>
                    <span className="inline-flex items-center space-x-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#B77B50] animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#173D32] animate-bounce [animation-delay:140ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-[#B77B50] animate-bounce [animation-delay:280ms]" />
                    </span>
                  </div>
                  <p className="text-[11px] text-[#77766E] truncate">{t('voicePreparingAnswer')}</p>
                </div>
              </div>
            )}
          </div>

          {/* Fallback Text Input + Quick Send */}
          <form onSubmit={handleSendTyped} className="p-2.5 bg-[#FBF8F3] border-t border-[#D8D0C3] flex items-center gap-2">
            <input
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              placeholder={t('voiceInputPlaceholder')}
              className="flex-1 px-3 py-1.5 bg-[#FFFFFF] border border-[#D8D0C3] rounded text-xs text-[#252B29] focus:outline-none focus:border-[#173D32]"
            />
            <button
              type="submit"
              disabled={!typedInput.trim() || status === 'thinking'}
              className="px-3 py-1.5 bg-[#173D32] hover:bg-[#315D49] text-white rounded text-xs font-semibold disabled:opacity-50 transition-colors flex items-center space-x-1"
            >
              <Send className="w-3.5 h-3.5 text-[#B77B50]" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher Pill */}
      <div className="print:hidden fixed bottom-5 right-4 sm:right-6 z-50 flex items-center space-x-2">
        {!isOpen && status === 'speaking' && (
          <button
            type="button"
            onClick={stopAllAudio}
            className="px-3 py-2.5 rounded-full bg-[#992E2E] text-white text-xs font-semibold shadow-lg flex items-center space-x-1.5 hover:opacity-95"
          >
            <VolumeX className="w-3.5 h-3.5" />
            <span>{t('voiceStopBtn')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className={`group pl-2 pr-4 py-1.5 rounded-full shadow-xl border-2 border-[#B77B50]/80 flex items-center space-x-2 transition-all ${
            isOpen
              ? 'bg-[#315D49] text-[#F3EBDD]'
              : 'bg-[#173D32] hover:bg-[#315D49] text-[#F3EBDD] hover:scale-[1.03]'
          }`}
          aria-expanded={isOpen}
          title={t('voiceAgentName')}
        >
          <VoiceRobotAvatar state={status} size="md" />
          <div className="text-left leading-tight">
            <span className="text-xs font-semibold tracking-wide block">{t('voiceFloatingBtn')}</span>
            <span className="text-[9px] text-[#E6D4C0] block">
              {status === 'listening' ? t('voiceListening') : status === 'speaking' ? t('voiceSpeaking') : 'AI Companion'}
            </span>
          </div>
        </button>
      </div>
    </>
  );
}
