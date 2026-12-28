'use client';

/**
 * Split-Screen AI Analysis Studio (`/studio/[id]`).
 *
 * What: Left pane displays searchable original contract passages (`DocumentChunk`s);
 *       right pane provides tabbed views for Plain-Language Overview, Obligations & Rights,
 *       Risks (with "View Passage" jump-to-clause), Missing Clauses, Ambiguous Legalese,
 *       and grounded multilingual RAG Chat.
 * Why: Lets citizens inspect AI findings side-by-side against exact contract clauses
 *      and switch between English, Kannada, and Hindi in real time.
 * Used by: Route `/studio/[id]`, protected by `<RequireAuth>`.
 */

import React, { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import RequireAuth from '@/components/auth/RequireAuth';
import { api } from '@/lib/api';
import { DocumentItem, AnalysisResult, ChatMessage, Language } from '@/lib/types';
import {
  speakText,
  startListening,
  stopSpeaking,
  ListeningHandle,
} from '@/lib/voice-engine';
import { 
  Scale, FileText, AlertTriangle, ShieldCheck, 
  HelpCircle, Globe, Download, Send, RefreshCw, 
  ArrowRight, Search, CheckCircle2, ChevronRight, 
  AlertCircle, BookOpen, Layers, MessageSquare, ExternalLink,
  Mic, MicOff, Volume2, VolumeX
} from 'lucide-react';

const FREQUENT_QUESTIONS_BY_CATEGORY: Record<string, Record<Language, string[]>> = {
  'Rental / Lease Agreement': {
    en: [
      'What is the lock-in period and what happens if I leave early?',
      'When and how will my security deposit be refunded?',
      'Can the landlord enter the property without prior notice?',
      'What penalty or late fee applies if rent is delayed?',
    ],
    kn: [
      'ಲಾಕ್-ಇನ್ ಅವಧಿ ಎಷ್ಟು ಮತ್ತು ನಾನು ಮುಂಚಿತವಾಗಿ ಮನೆ ಖಾಲಿ ಮಾಡಿದರೆ ಏನಾಗುತ್ತದೆ?',
      'ಭದ್ರತಾ ಠೇವಣಿಯನ್ನು ಯಾವಾಗ ಮತ್ತು ಹೇಗೆ ಮರುಪಾವತಿಸಲಾಗುತ್ತದೆ?',
      'ಮನೆಮಾಲೀಕರು ಪೂರ್ವ ಸೂಚನೆ ನೀಡದೆ ಮನೆಗೆ ಪ್ರವೇಶಿಸಬಹುದೇ?',
      'ಬಾಡಿಗೆ ಪಾವತಿ ವಿಳಂಬವಾದರೆ ಯಾವ ದಂಡ ಅಥವಾ ಬಡ್ಡಿ ವಿಧಿಸಲಾಗುತ್ತದೆ?',
    ],
    hi: [
      'लॉक-इन अवधि क्या है और जल्दी घर छोड़ने पर क्या होता है?',
      'मेरी सुरक्षा जमा कब और कैसे वापस होगी?',
      'क्या मकान मालिक बिना पूर्व सूचना के परिसर में प्रवेश कर सकता है?',
      'किराया देर से देने पर क्या जुर्माना या ब्याज लगता है?',
    ],
  },
  'Employment Contract': {
    en: [
      'Is there a service bond or compensation if I resign early?',
      'Does this contract include a post-employment non-compete restriction?',
      'Can the employer terminate me immediately without notice?',
      'What are the probation period, notice period, and salary terms?',
    ],
    kn: [
      'ನಾನು ಮುಂಚಿತವಾಗಿ ರಾಜೀನಾಮೆ ನೀಡಿದರೆ ಸೇವಾ ಬಾಂಡ್ ಅಥವಾ ಪರಿಹಾರ ಪಾವತಿಸಬೇಕೇ?',
      'ಕೆಲಸ ಬಿಟ್ಟ ನಂತರ ಸ್ಪರ್ಧಿ ಕಂಪನಿಗಳಲ್ಲಿ ಕೆಲಸ ಮಾಡದಂತೆ ನಿರ್ಬಂಧವಿದೆಯೇ?',
      'ಕಂಪನಿಯು ಯಾವುದೇ ಮುನ್ಸೂಚನೆ ಇಲ್ಲದೆ ನನ್ನನ್ನು ತಕ್ಷಣವೇ ವಜಾಗೊಳಿಸಬಹುದೇ?',
      'ಪ್ರೊಬೇಷನ್ ಅವಧಿ, ನೋಟಿಸ್ ಅವಧಿ ಮತ್ತು ವೇತನದ ನಿಯಮಗಳು ಯಾವುವು?',
    ],
    hi: [
      'क्या जल्दी इस्तीफा देने पर कोई सर्विस बॉन्ड या मुआवजा देना होगा?',
      'क्या इसमें नौकरी छोड़ने के बाद प्रतिस्पर्धी कंपनी में काम करने पर रोक है?',
      'क्या नियोक्ता बिना नोटिस के मुझे तुरंत नौकरी से निकाल सकता है?',
      'प्रोबेशन अवधि, नोटिस पीरियड और वेतन की शर्तें क्या हैं?',
    ],
  },
  'Non-Disclosure Agreement (NDA)': {
    en: [
      'How long do the confidentiality obligations last?',
      'Are publicly known facts or court orders excluded from confidentiality?',
      'What happens to confidential files after this agreement ends?',
      'Where will legal disputes be resolved and which governing law applies?',
    ],
    kn: [
      'ಗೌಪ್ಯತೆಯ ಬಾಧ್ಯತೆಗಳು ಎಷ್ಟು ವರ್ಷಗಳವರೆಗೆ ಮುಂದುವರಿಯುತ್ತವೆ?',
      'ಸಾರ್ವಜನಿಕವಾಗಿ ಲಭ್ಯವಿರುವ ಮಾಹಿತಿ ಅಥವಾ ನ್ಯಾಯಾಲಯದ ಆದೇಶಗಳಿಗೆ ವಿನಾಯಿತಿ ಇದೆಯೇ?',
      'ಒಪ್ಪಂದ ಮುಗಿದ ನಂತರ ಗೌಪ್ಯ ದಾಖಲೆಗಳನ್ನು ಏನು ಮಾಡಬೇಕು?',
      'ಕಾನೂನು ವಿವಾದಗಳನ್ನು ಎಲ್ಲಿ ಇತ್ಯರ್ಥಪಡಿಸಲಾಗುತ್ತದೆ ಮತ್ತು ಯಾವ ಕಾನೂನು ಅನ್ವಯಿಸುತ್ತದೆ?',
    ],
    hi: [
      'गोपनीयता की शर्तें कितने समय तक लागू रहेंगी?',
      'क्या सार्वजनिक जानकारी या कोर्ट के आदेश को गोपनीयता से छूट दी गई है?',
      'अनुबंध समाप्त होने पर गोपनीय फाइलों का क्या करना होगा?',
      'कानूनी विवाद कहाँ सुलझाए जाएंगे और कौन सा कानून लागू होगा?',
    ],
  },
  'Consumer Loan Agreement': {
    en: [
      'What are the interest rate, processing fees, and EMI schedule?',
      'Is there any prepayment or foreclosure penalty for closing the loan early?',
      'What penalty or default interest applies if an EMI is missed?',
      'Is there a grace period or written notice before declaring default?',
    ],
    kn: [
      'ಬಡ್ಡಿ ದರ, ಸಂಸ್ಕರಣಾ ಶುಲ್ಕ ಮತ್ತು EMI ಪಾವತಿ ವಿವರಗಳು ಯಾವುವು?',
      'ಅವಧಿಗೂ ಮುನ್ನ ಸಾಲ ಮುಕ್ತಾಯಗೊಳಿಸಿದರೆ ಪೂರ್ವಪಾವತಿ ದಂಡವಿದೆಯೇ?',
      'EMI ತಪ್ಪಿದರೆ ಯಾವ ದಂಡ ಬಡ್ಡಿ ಅಥವಾ ಕ್ರಮ ಜರುಗಿಸಲಾಗುತ್ತದೆ?',
      'ಡೀಫಾಲ್ಟ್ ಘೋಷಿಸುವ ಮೊದಲು ಕಾಲಾವಕಾಶ ಅಥವಾ ಲಿಖಿತ ನೋಟಿಸ್ ನೀಡಲಾಗುತ್ತದೆಯೇ?',
    ],
    hi: [
      'ब्याज दर, प्रोसेसिंग शुल्क और ईएमआई शेड्यूल क्या है?',
      'क्या समय से पहले ऋण बंद करने पर कोई प्रीपेमेंट या फोरक्लोज़र पेनल्टी है?',
      'ईएमआई चूकने पर क्या डिफ़ॉल्ट ब्याज या कार्रवाई लागू होती है?',
      'डिफ़ॉल्ट घोषित करने से पहले क्या कोई ग्रेस पीरियड या लिखित नोटिस मिलता है?',
    ],
  },
  default: {
    en: [
      'Can either party terminate this contract with written notice?',
      'Are there automatic penalty clauses or deposit forfeitures?',
      'Is there any cap on liability or one-sided indemnity clause?',
      'What are the payment timelines and governing law?',
    ],
    kn: [
      'ಯಾವುದೇ ಪಕ್ಷವು ಲಿಖಿತ ಸೂಚನೆ ನೀಡಿ ಈ ಒಪ್ಪಂದವನ್ನು ರದ್ದುಗೊಳಿಸಬಹುದೇ?',
      'ದಂಡ ವಿಧಿಸುವ ಅಥವಾ ಠೇವಣಿ ಮುಟ್ಟುಗೋಲು ಹಾಕಿಕೊಳ್ಳುವ ಷರತ್ತುಗಳಿವೆಯೇ?',
      'ನಷ್ಟದ ಹೊಣೆಗಾರಿಕೆಗೆ ಮಿತಿ ಇದೆಯೇ ಅಥವಾ ಏಕಪಕ್ಷೀಯ ಇಂಡೆಮ್ನಿಟಿ ಷರತ್ತಿದೆಯೇ?',
      'ಪಾವತಿ ಗಡುವು ಮತ್ತು ಅನ್ವಯಿಸುವ ಕಾನೂನು ಯಾವುದು?',
    ],
    hi: [
      'क्या कोई भी पक्ष लिखित सूचना देकर इस अनुबंध को समाप्त कर सकता है?',
      'क्या इसमें स्वतः जुर्माना या जमा राशि जब्त करने की शर्तें हैं?',
      'क्या देनदारी की कोई सीमा है या एकतरफा क्षतिपूर्ति खंड है?',
      'भुगतान की समय सीमा और लागू कानून क्या हैं?',
    ],
  },
};

/** Returns frequent category-tailored sample questions in the active UI language. */
function getFrequentQuestions(category: string | undefined, language: Language): string[] {
  const bucket = (category && FREQUENT_QUESTIONS_BY_CATEGORY[category]) || FREQUENT_QUESTIONS_BY_CATEGORY.default;
  return bucket[language] || bucket.en;
}

export default function AnalysisStudioPage() {
  return (
    <RequireAuth>
      <AnalysisStudioContent />
    </RequireAuth>
  );
}

function AnalysisStudioContent() {
  const params = useParams();
  const router = useRouter();
  const documentId = Number(params.id);

  const { user } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const [document, setDocument] = useState<DocumentItem | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [activeTab, setActiveTab] = useState<'summary' | 'obligations' | 'risks' | 'missing' | 'unclear' | 'chat'>('summary');
  const [activeHighlightId, setActiveHighlightId] = useState<number | null>(null);
  const [docSearch, setDocSearch] = useState('');
  const [studioError, setStudioError] = useState<string | null>(null);
  
  // Chat & Voice state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [inputQuery, setInputQuery] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [autoSpeakReplies, setAutoSpeakReplies] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | number | null>(null);
  const [listeningChat, setListeningChat] = useState(false);
  const [interimSpeech, setInterimSpeech] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatMicRef = useRef<ListeningHandle | null>(null);

  useEffect(() => {
    return () => {
      chatMicRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  /** Reads any Studio section or assistant message aloud and tracks playback state. */
  const toggleSpeak = (id: string | number, text: string, lang: Language = language) => {
    if (speakingId === id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    speakText(text, {
      language: lang,
      onStart: () => setSpeakingId(id),
      onEnd: () => setSpeakingId(null),
      onError: () => setSpeakingId(null),
    });
  };

  /** Scrolls only the AI Guidance message container without moving the outer page viewport. */
  const scrollChatToBottom = () => {
    setTimeout(() => {
      const container = chatContainerRef.current;
      if (container) {
        container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      }
    }, 60);
  };

  // Load document and existing analysis
  const loadData = async () => {
    try {
      setLoading(true);
      const doc = await api.getDocument(documentId);
      setDocument(doc);

      // Check if analysis exists, else trigger it
      try {
        const existingAnalysis = await api.getAnalysis(documentId);
        setAnalysis(existingAnalysis);
      } catch {
        // Auto-trigger analysis if not yet run
        await triggerAnalysis();
      }

      // Load chat history in the currently active UI language
      try {
        const history = await api.getChatHistory(documentId, language);
        setChatMessages(history.messages);
      } catch (e) {
        // chat history empty
      }
    } catch (e) {
      console.error('Failed to load document data', e);
    } finally {
      setLoading(false);
    }
  };

  const triggerAnalysis = async () => {
    setAnalyzing(true);
    try {
      const result = await api.analyzeDocument(documentId);
      setAnalysis(result);
    } catch (e) {
      console.error('Analysis failed', e);
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    if (!documentId || Number.isNaN(documentId) || documentId <= 0) {
      setLoading(false);
      return;
    }
    loadData();
  }, [documentId, user]);

  // Re-fetch chat history when switching EN / ಕನ್ನಡ / हिन्दी or when Voice Agent posts a message
  useEffect(() => {
    if (!user || !document || sendingChat) return;
    api
      .getChatHistory(documentId, language)
      .then((history) => setChatMessages(history.messages))
      .catch(() => {});
  }, [language, documentId, user]);

  useEffect(() => {
    if (!user) return;
    const onVoiceChatUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ documentId?: number }>).detail;
      if (detail?.documentId === documentId) {
        api
          .getChatHistory(documentId, language)
          .then((history) => {
            setChatMessages(history.messages);
            scrollChatToBottom();
          })
          .catch(() => {});
      }
    };
    window.addEventListener('lexora-chat-updated', onVoiceChatUpdated);
    return () => window.removeEventListener('lexora-chat-updated', onVoiceChatUpdated);
  }, [documentId, language, user]);

  // Navigate directly from finding or citation to matching clause on left pane
  const scrollToPassage = (pageNumber: number, matchText?: string) => {
    const chunks = document?.chunks || [];
    if (chunks.length === 0) return;

    const needle = (matchText || '').replace(/\.\.\.$/, '').trim().toLowerCase();
    const shortNeedle = needle.slice(0, 60);

    let targetChunk =
      (shortNeedle
        ? chunks.find(
            (c) =>
              c.page_number === pageNumber &&
              (c.content.toLowerCase().includes(shortNeedle) ||
                (c.clause_heading || '').toLowerCase().includes(shortNeedle))
          )
        : undefined) ||
      (shortNeedle
        ? chunks.find(
            (c) =>
              c.content.toLowerCase().includes(shortNeedle) ||
              (c.clause_heading || '').toLowerCase().includes(shortNeedle)
          )
        : undefined) ||
      chunks.find((c) => c.page_number === pageNumber) ||
      chunks[0];

    if (docSearch) {
      setDocSearch('');
    }
    setActiveHighlightId(targetChunk.id);

    setTimeout(() => {
      const element = window.document.getElementById(`chunk-${targetChunk.id}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);
  };

  /** Submits a user or quick-sample question to the grounded RAG endpoint and appends the reply. */
  const sendChatQuery = async (rawQuery: string, forceSpeakReply = false) => {
    const query = rawQuery.trim();
    if (!query || sendingChat) return;

    setInputQuery('');
    setVoiceError('');
    setSendingChat(true);

    // Optimistic user message
    const tempId = Date.now();
    const tempUserMsg: ChatMessage = {
      id: tempId,
      role: 'user',
      language: language,
      content: query,
      citations: [],
      created_at: new Date().toISOString()
    };
    setChatMessages(prev => [...prev, tempUserMsg]);
    scrollChatToBottom();

    try {
      const res = await api.sendChatMessage(documentId, query, language);
      setChatMessages(prev => [...prev, res]);
      scrollChatToBottom();
      if (forceSpeakReply || autoSpeakReplies) {
        toggleSpeak(res.id, res.content, res.language || language);
      }
    } catch (e) {
      setChatMessages(prev => prev.filter(m => m.id !== tempId));
      setInputQuery(query);
      setStudioError('Failed to get answer from AI Assistant. Please try again.');
    } finally {
      setSendingChat(false);
    }
  };

  /** Captures a spoken question in the active language and submits it automatically. */
  const handleToggleChatMic = () => {
    if (listeningChat) {
      chatMicRef.current?.stop();
      setListeningChat(false);
      setInterimSpeech('');
      return;
    }

    stopSpeaking();
    setSpeakingId(null);
    setVoiceError('');
    setListeningChat(true);
    setInterimSpeech('');

    const handle = startListening({
      language,
      onInterim: (text) => setInterimSpeech(text),
      onFinal: (finalTranscript) => {
        setInterimSpeech('');
        setListeningChat(false);
        chatMicRef.current = null;
        sendChatQuery(finalTranscript, true);
      },
      onError: (_code, friendly) => {
        setInterimSpeech('');
        setListeningChat(false);
        chatMicRef.current = null;
        setVoiceError(friendly);
      },
      onEnd: () => {
        setListeningChat(false);
        chatMicRef.current = null;
      },
    });

    if (handle) {
      chatMicRef.current = handle;
    } else {
      setListeningChat(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendChatQuery(inputQuery);
  };

  const frequentQuestions = getFrequentQuestions(document?.category, language);

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4">
        <Scale className="w-10 h-10 text-[#B77B50] animate-pulse" />
        <h3 className="font-serif text-xl font-bold text-[#173D32]">Opening AI Document Studio...</h3>
        <p className="text-xs text-[#77766E]">Extracting coordinates, clauses, and legal findings</p>
      </div>
    );
  }

  if (!document) {
    return (
      <div className="max-w-2xl mx-auto p-12 text-center space-y-4">
        <h3 className="font-serif text-2xl font-bold text-[#173D32]">Document Not Found</h3>
        <Link href="/dashboard" className="text-xs text-[#B77B50] underline font-semibold">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      {/* Top Editorial Breadcrumb & Action Header */}
      <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-4 rounded-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-paper-sm">
        <div>
          <div className="flex items-center space-x-2 text-xs">
            <Link href="/dashboard" className="text-[#77766E] hover:text-[#173D32]">{t('navDashboard')}</Link>
            <ChevronRight className="w-3 h-3 text-[#D8D0C3]" />
            <span className="font-bold text-[#173D32]">{document.category}</span>
          </div>
          <h1 className="font-serif text-2xl font-bold text-[#173D32] mt-1">
            {document.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {analysis && (
            <span className={`text-xs uppercase font-bold tracking-wider px-3 py-1 rounded ${
              analysis.overall_risk_level === 'High'
                ? 'bg-[#FDF1F1] text-[#992E2E] border border-[#E8B2B2]'
                : analysis.overall_risk_level === 'Elevated'
                ? 'bg-[#FEF7EE] text-[#9E641B] border border-[#E8CBA1]'
                : 'bg-[#EEF7F2] text-[#1E5E45] border border-[#A3D4BE]'
            }`}>
              {t('studioRiskProfile')}: {analysis.overall_risk_level}
            </span>
          )}

          <Link
            href={`/pdf-preview/${document.id}`}
            className="px-3 py-1.5 bg-[#EEF7F2] hover:bg-[#E3F3EC] text-[#1E5E45] border border-[#A3D4BE] rounded text-xs font-semibold flex items-center space-x-1 transition-colors"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>PDF Map</span>
          </Link>

          <Link
            href={`/reports/${document.id}`}
            className="px-3 py-1.5 bg-[#FAF6F0] hover:bg-[#FFFFFF] text-[#173D32] border border-[#D8D0C3] rounded text-xs font-medium flex items-center space-x-1 transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#B77B50]" />
            <span>Brief</span>
          </Link>

          <button
            onClick={triggerAnalysis}
            disabled={analyzing}
            className="px-3 py-1.5 bg-[#FAF6F0] hover:bg-[#FFFFFF] text-[#173D32] border border-[#D8D0C3] rounded text-xs font-medium flex items-center space-x-1"
            title="Re-run AI Analysis"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
            <span>{analyzing ? t('studioAuditing') : t('reAnalyze')}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              api.downloadReport(document.id).catch(() => setStudioError('Failed to download PDF report.'))
            }
            className="px-3 py-1.5 bg-[#173D32] hover:bg-[#315D49] text-[#FFFFFF] rounded text-xs font-semibold flex items-center space-x-1 shadow-paper-sm"
          >
            <Download className="w-3.5 h-3.5 text-[#B77B50]" />
            <span>{t('btnDownloadReport')}</span>
          </button>
        </div>
      </div>

      {studioError && (
        <div className="bg-[#FDF1F1] border border-[#E8B2B2] text-[#992E2E] px-4 py-2.5 rounded-lg text-xs flex items-center justify-between">
          <span className="flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{studioError}</span>
          </span>
          <button type="button" onClick={() => setStudioError(null)} className="font-bold underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* Split-Screen Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (5 cols): Original Document Clause Preview */}
        <div className="lg:col-span-5 bg-[#FAF6F0] border border-[#D8D0C3] rounded-lg shadow-paper-sm overflow-hidden flex flex-col h-[calc(100vh-210px)] min-h-[600px]">
          <div className="p-3 border-b border-[#D8D0C3] bg-[#FBF8F3] flex justify-between items-center">
            <div className="flex items-center space-x-2">
              <FileText className="w-4 h-4 text-[#173D32]" />
              <span className="font-serif text-sm font-bold text-[#173D32]">{t('originalPassageHeader')}</span>
            </div>
            <span className="text-[11px] text-[#77766E] font-mono">
              {document.chunks?.length || 0} {t('studioClausesExtracted')}
            </span>
          </div>

          {/* Search inside Document */}
          <div className="p-2 border-b border-[#D8D0C3] bg-[#FAF6F0]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#77766E] absolute left-2.5 top-2" />
              <input
                type="text"
                placeholder={t('studioSearchPlaceholder')}
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                className="w-full pl-8 pr-2 py-1 bg-[#FFFFFF] border border-[#D8D0C3] rounded text-xs text-[#252B29] focus:outline-none focus:border-[#173D32]"
              />
            </div>
          </div>

          {/* Scrollable Clause Stream */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 font-serif text-sm text-[#252B29] leading-relaxed">
            {document.chunks && document.chunks.length > 0 ? (
              document.chunks
                .filter(chunk => !docSearch || chunk.content.toLowerCase().includes(docSearch.toLowerCase()))
                .map((chunk, idx) => (
                  <div
                    key={chunk.id}
                    id={`chunk-${chunk.id}`}
                    className={`p-3.5 rounded border transition-all ${
                      activeHighlightId === chunk.id
                        ? 'border-[#B77B50] bg-[#FFFBF5] ring-2 ring-[#B77B50]/30 shadow-sm'
                        : 'border-[#D8D0C3]/80 bg-[#FFFFFF] hover:border-[#B77B50]/60'
                    }`}
                  >
                    <div className="flex justify-between items-center pb-1.5 mb-2 border-b border-[#D8D0C3]/50">
                      <span className="font-sans font-semibold text-xs text-[#173D32]">
                        {chunk.clause_heading || `Clause ${idx + 1}`}
                      </span>
                      <span className="text-[10px] font-sans text-[#77766E] bg-[#FAF6F0] px-1.5 py-0.5 rounded border border-[#D8D0C3]">
                        {t('pageLabel')} {chunk.page_number}
                      </span>
                    </div>
                    <p className="whitespace-pre-line text-xs font-sans text-[#252B29] leading-relaxed">
                      {chunk.content}
                    </p>
                  </div>
                ))
            ) : (
              <div className="p-8 text-center text-xs text-[#77766E]">
                No clause text available for preview.
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (7 cols): AI Studio Insights, Obligations, Risks, Missing Clauses, Chat */}
        <div className="lg:col-span-7 bg-[#FAF6F0] border border-[#D8D0C3] rounded-lg shadow-paper-sm overflow-hidden flex flex-col h-[calc(100vh-210px)] min-h-[600px]">
          {/* Navigation Tabs Header */}
          <div className="border-b border-[#D8D0C3] bg-[#FBF8F3] px-3 pt-2 flex items-center justify-between overflow-x-auto">
            <div className="flex space-x-1 text-xs">
              <button
                onClick={() => setActiveTab('summary')}
                className={`px-3 py-2 border-b-2 font-medium transition-colors ${
                  activeTab === 'summary'
                    ? 'border-[#173D32] text-[#173D32] font-semibold'
                    : 'border-transparent text-[#77766E] hover:text-[#173D32]'
                }`}
              >
                {t('tabOverview')}
              </button>
              <button
                onClick={() => setActiveTab('obligations')}
                className={`px-3 py-2 border-b-2 font-medium transition-colors ${
                  activeTab === 'obligations'
                    ? 'border-[#173D32] text-[#173D32] font-semibold'
                    : 'border-transparent text-[#77766E] hover:text-[#173D32]'
                }`}
              >
                {t('tabObligations')} ({analysis?.key_obligations?.length || 0})
              </button>
              <button
                onClick={() => setActiveTab('risks')}
                className={`px-3 py-2 border-b-2 font-medium transition-colors flex items-center space-x-1 ${
                  activeTab === 'risks'
                    ? 'border-[#992E2E] text-[#992E2E] font-semibold'
                    : 'border-transparent text-[#77766E] hover:text-[#992E2E]'
                }`}
              >
                <span>{t('tabRisks')}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#FDF1F1] text-[#992E2E] font-bold">
                  {analysis?.risks?.length || 0}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('missing')}
                className={`px-3 py-2 border-b-2 font-medium transition-colors flex items-center space-x-1 ${
                  activeTab === 'missing'
                    ? 'border-[#B77B50] text-[#B77B50] font-semibold'
                    : 'border-transparent text-[#77766E] hover:text-[#B77B50]'
                }`}
              >
                <span>{t('tabMissing')}</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#FAF6F0] text-[#B77B50] font-bold">
                  {analysis?.missing_clauses?.length || 0}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('unclear')}
                className={`px-3 py-2 border-b-2 font-medium transition-colors ${
                  activeTab === 'unclear'
                    ? 'border-[#173D32] text-[#173D32] font-semibold'
                    : 'border-transparent text-[#77766E] hover:text-[#173D32]'
                }`}
              >
                {t('tabUnclear')}
              </button>
              <button
                onClick={() => setActiveTab('chat')}
                className={`px-3 py-2 border-b-2 font-medium transition-colors flex items-center space-x-1 ${
                  activeTab === 'chat'
                    ? 'border-[#173D32] text-[#173D32] font-semibold'
                    : 'border-transparent text-[#77766E] hover:text-[#173D32]'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{t('tabChat')}</span>
              </button>
            </div>

            {/* Language Switcher Pill inside Studio */}
            <div className="hidden sm:flex items-center space-x-1 text-[11px] bg-[#EAE1D1] px-1 py-0.5 rounded border border-[#D8D0C3]">
              <button
                onClick={() => setLanguage('en')}
                className={`px-1.5 py-0.5 rounded ${language === 'en' ? 'bg-[#173D32] text-[#FFFFFF]' : 'text-[#77766E]'}`}
              >
                EN
              </button>
              <button
                onClick={() => setLanguage('kn')}
                className={`px-1.5 py-0.5 rounded ${language === 'kn' ? 'bg-[#173D32] text-[#FFFFFF]' : 'text-[#77766E]'}`}
              >
                ಕನ್ನಡ
              </button>
              <button
                onClick={() => setLanguage('hi')}
                className={`px-1.5 py-0.5 rounded ${language === 'hi' ? 'bg-[#173D32] text-[#FFFFFF]' : 'text-[#77766E]'}`}
              >
                हिन्दी
              </button>
            </div>
          </div>

          {/* Tab Content Body */}
          <div className={`flex-1 min-h-0 p-5 ${activeTab === 'chat' ? 'overflow-hidden flex flex-col' : 'overflow-y-auto'}`}>
            {/* 1. OVERVIEW & PLAIN-LANGUAGE SUMMARY */}
            {activeTab === 'summary' && (
              <div className="space-y-5">
                {/* At-a-glance Audit Scorecard Strip */}
                {analysis && (
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('risks')}
                      className="text-left bg-[#FDF1F1]/70 hover:bg-[#FDF1F1] border border-[#E8B2B2] p-3 rounded-lg transition-colors"
                    >
                      <span className="text-[10px] uppercase font-bold tracking-wider text-[#992E2E] block">
                        {t('tabRisks')}
                      </span>
                      <span className="font-serif text-xl font-bold text-[#992E2E]">
                        {analysis.risks?.length || 0}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('missing')}
                      className="text-left bg-[#FEF7EE]/80 hover:bg-[#FEF7EE] border border-[#E8CBA1] p-3 rounded-lg transition-colors"
                    >
                      <span className="text-[10px] uppercase font-bold tracking-wider text-[#9E641B] block">
                        {t('tabMissing')}
                      </span>
                      <span className="font-serif text-xl font-bold text-[#9E641B]">
                        {analysis.missing_clauses?.length || 0}
                      </span>
                    </button>
                    <Link
                      href={`/pdf-preview/${document.id}`}
                      className="text-left bg-[#EEF7F2]/80 hover:bg-[#EEF7F2] border border-[#A3D4BE] p-3 rounded-lg transition-colors block"
                    >
                      <span className="text-[10px] uppercase font-bold tracking-wider text-[#1E5E45] block">
                        PDF Additions
                      </span>
                      <span className="font-serif text-sm font-bold text-[#1E5E45] inline-flex items-center space-x-1 mt-1">
                        <span>View Map</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </Link>
                  </div>
                )}

                <div className="bg-[#FFFFFF] border border-[#D8D0C3] p-5 rounded-lg space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs uppercase font-semibold text-[#B77B50] tracking-wider">
                      {t('plainLanguageTitle')}
                    </span>
                    <div className="flex items-center space-x-2">
                      {analysis && (
                        <button
                          type="button"
                          onClick={() =>
                            toggleSpeak(
                              'overview',
                              language === 'kn'
                                ? analysis.summary_kn || analysis.summary_en
                                : language === 'hi'
                                ? analysis.summary_hi || analysis.summary_en
                                : analysis.summary_en,
                              language
                            )
                          }
                          className={`px-2.5 py-1 rounded border text-[11px] font-semibold flex items-center space-x-1 transition-colors ${
                            speakingId === 'overview'
                              ? 'bg-[#992E2E] text-white border-[#992E2E]'
                              : 'bg-[#FAF6F0] hover:bg-[#EAE1D1] text-[#173D32] border-[#D8D0C3]'
                          }`}
                        >
                          {speakingId === 'overview' ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-[#B77B50]" />}
                          <span>{speakingId === 'overview' ? t('voiceStopBtn') : t('voiceListenBtn')}</span>
                        </button>
                      )}
                      <span className="text-[11px] text-[#77766E]">
                        Language: {language === 'kn' ? 'ಕನ್ನಡ (Kannada)' : language === 'hi' ? 'हिन्दी (Hindi)' : 'English'}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm text-[#252B29] leading-relaxed font-serif">
                    {language === 'kn'
                      ? (analysis?.summary_kn || analysis?.summary_en)
                      : language === 'hi'
                      ? (analysis?.summary_hi || analysis?.summary_en)
                      : analysis?.summary_en}
                  </p>
                </div>

                {/* Suggested Questions */}
                {analysis?.suggested_questions && analysis.suggested_questions.length > 0 && (
                  <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-4 rounded-lg space-y-3">
                    <h4 className="font-serif text-sm font-bold text-[#173D32] flex items-center space-x-1.5">
                      <HelpCircle className="w-4 h-4 text-[#B77B50]" />
                      <span>{t('studioSuggestedQuestions')}</span>
                    </h4>
                    <div className="space-y-2">
                      {(language === 'en' ? analysis.suggested_questions : frequentQuestions).map((q, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setActiveTab('chat');
                            sendChatQuery(q);
                          }}
                          className="w-full text-left cursor-pointer text-xs bg-[#FFFFFF] hover:bg-[#FBF8F3] border border-[#D8D0C3] p-2.5 rounded text-[#252B29] flex items-center justify-between group transition-colors"
                        >
                          <span>{q}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#B77B50] shrink-0 group-hover:translate-x-1 transition-transform" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 2. OBLIGATIONS & RIGHTS */}
            {activeTab === 'obligations' && (
              <div className="space-y-6">
                <div>
                  <h4 className="font-serif text-base font-bold text-[#173D32] mb-3">
                    {t('studioObligationsTitle')}
                  </h4>
                  <div className="space-y-3">
                    {analysis?.key_obligations?.map((ob, idx) => (
                      <div key={idx} className="bg-[#FFFFFF] border border-[#D8D0C3] p-3.5 rounded text-xs space-y-1.5">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-[#173D32] uppercase tracking-wider">{ob.party}</span>
                          {ob.deadline && (
                            <span className="px-2 py-0.5 rounded bg-[#FAF6F0] text-[#77766E] border border-[#D8D0C3]">
                              {ob.deadline}
                            </span>
                          )}
                        </div>
                        <p className="text-[#252B29] font-medium">{ob.obligation}</p>
                        {ob.consequence && (
                          <p className="text-[11px] text-[#992E2E]">
                            <strong>{t('studioConsequenceDefault')}</strong> {ob.consequence}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {analysis?.party_rights && analysis.party_rights.length > 0 && (
                  <div>
                    <h4 className="font-serif text-base font-bold text-[#173D32] mb-3">
                      {t('studioPartyRightsTitle')}
                    </h4>
                    <div className="space-y-3">
                      {analysis.party_rights.map((r, idx) => (
                        <div key={idx} className="bg-[#FFFFFF] border border-[#D8D0C3] p-3.5 rounded text-xs space-y-1">
                          <span className="font-bold text-[#315D49] uppercase tracking-wider">{r.party}</span>
                          <p className="text-[#252B29]">{r.right}</p>
                          {r.condition && (
                            <p className="text-[11px] text-[#77766E]">
                              <em>{t('studioCondition')}</em> {r.condition}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 3. RISKS WITH DIRECT CLAUSE NAVIGATION */}
            {activeTab === 'risks' && (
              <div className="space-y-4">
                <div className="flex justify-between items-center pb-2 border-b border-[#D8D0C3]">
                  <span className="text-xs text-[#77766E]">
                    Identified {analysis?.risks?.length || 0} contractual risks requiring citizen review
                  </span>
                  <Link
                    href={`/risks/${document.id}`}
                    className="text-xs font-semibold text-[#992E2E] hover:underline flex items-center space-x-1"
                  >
                    <span>{t('studioOpenRiskCenter')}</span>
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                </div>

                {analysis?.risks?.map((risk) => (
                  <div
                    key={risk.id}
                    className="bg-[#FFFFFF] border border-[#E8B2B2] p-4 rounded-lg space-y-3 shadow-sm hover:border-[#992E2E] transition-colors"
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex items-center space-x-2">
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                          risk.severity === 'High'
                            ? 'bg-[#FDF1F1] text-[#992E2E] border border-[#E8B2B2]'
                            : risk.severity === 'Medium'
                            ? 'bg-[#FEF7EE] text-[#9E641B] border border-[#E8CBA1]'
                            : 'bg-[#EEF7F2] text-[#1E5E45] border border-[#A3D4BE]'
                        }`}>
                          {risk.severity} Severity
                        </span>
                        <span className="text-xs font-semibold text-[#173D32]">{risk.category}</span>
                      </div>

                      {/* Direct jump to clause button */}
                      <button
                        onClick={() => scrollToPassage(risk.page_number, risk.original_text)}
                        className="text-[11px] font-semibold text-[#B77B50] hover:text-[#173D32] underline flex items-center space-x-1"
                      >
                        <span>{t('viewPassage')}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    <h4 className="font-serif text-sm font-bold text-[#173D32]">
                      {risk.clause_reference}
                    </h4>

                    {/* Multilingual Explanation */}
                    <p className="text-xs text-[#252B29] leading-relaxed">
                      {language === 'kn'
                        ? (risk.explanation_kn || risk.explanation_en)
                        : language === 'hi'
                        ? (risk.explanation_hi || risk.explanation_en)
                        : risk.explanation_en}
                    </p>

                    <div className="bg-[#FAF6F0] p-2.5 rounded border border-[#D8D0C3] text-[11px] space-y-1">
                      <strong className="text-[#173D32]">{t('studioLegalRationale')} </strong>
                      <span className="text-[#77766E]">{risk.legal_rationale}</span>
                    </div>

                    {risk.questions_to_ask && risk.questions_to_ask.length > 0 && (
                      <div className="pt-1">
                        <span className="text-[11px] font-semibold text-[#173D32] block mb-1">
                          {t('studioQuestionsToAsk')}
                        </span>
                        <ul className="list-disc list-inside text-[11px] text-[#77766E] space-y-0.5">
                          {risk.questions_to_ask.map((q, i) => (
                            <li key={i}>{q}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 4. MISSING CLAUSES */}
            {activeTab === 'missing' && (
              <div className="space-y-4">
                <div className="flex flex-wrap justify-between items-center gap-2 pb-2 border-b border-[#D8D0C3]">
                  <span className="text-xs text-[#77766E]">
                    Audited against standard protective checklists for {document.category}
                  </span>
                  <div className="flex items-center space-x-3">
                    <Link
                      href={`/pdf-preview/${document.id}`}
                      className="text-xs font-semibold text-[#173D32] hover:underline flex items-center space-x-1"
                    >
                      <span>{t('openPdfPreviewBtn')}</span>
                      <ExternalLink className="w-3 h-3 text-[#B77B50]" />
                    </Link>
                    <Link
                      href={`/missing-clauses/${document.id}`}
                      className="text-xs font-semibold text-[#B77B50] hover:underline flex items-center space-x-1"
                    >
                      <span>{t('studioOpenChecklist')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>

                {analysis?.missing_clauses?.map((mc) => (
                  <div
                    key={mc.id}
                    className="bg-[#FFFFFF] border border-[#D8D0C3] p-4 rounded-lg space-y-2.5"
                  >
                    <div className="flex justify-between items-start">
                      <h4 className="font-serif text-sm font-bold text-[#173D32]">
                        {mc.clause_name}
                      </h4>
                      <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#FEF7EE] text-[#9E641B] border border-[#E8CBA1]">
                        {mc.status}
                      </span>
                    </div>

                    <div className="flex items-center space-x-3 text-[11px] text-[#77766E]">
                      <span><strong>Type:</strong> {mc.clause_type}</span>
                      <span>•</span>
                      <span><strong>Importance:</strong> {mc.importance_level}</span>
                    </div>

                    <p className="text-xs text-[#252B29] leading-relaxed">
                      {language === 'kn'
                        ? (mc.why_it_matters_kn || mc.why_it_matters_en)
                        : language === 'hi'
                        ? (mc.why_it_matters_hi || mc.why_it_matters_en)
                        : mc.why_it_matters_en}
                    </p>

                    {mc.recommended_standard_language && (
                      <div className="bg-[#FAF6F0] p-3 rounded border border-[#D8D0C3] text-[11px] space-y-1">
                        <strong className="text-[#173D32]">{t('studioRecommendedLanguage')}</strong>
                        <p className="font-serif italic text-[#252B29]">"{mc.recommended_standard_language}"</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* 5. UNCLEAR LANGUAGE */}
            {activeTab === 'unclear' && (
              <div className="space-y-4">
                <span className="text-xs text-[#77766E] block pb-2 border-b border-[#D8D0C3]">
                  {t('studioUnclearHeader')}
                </span>

                {analysis?.unclear_terms && analysis.unclear_terms.length > 0 ? (
                  analysis.unclear_terms.map((item, idx) => (
                    <div key={idx} className="bg-[#FFFFFF] border border-[#D8D0C3] p-4 rounded-lg space-y-2">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-mono font-bold text-[#992E2E] bg-[#FDF1F1] px-2 py-0.5 rounded border border-[#E8B2B2]">
                          "{item.term}"
                        </span>
                      </div>
                      <p className="text-xs italic text-[#77766E] bg-[#FAF6F0] p-2 rounded border border-[#D8D0C3]/60">
                        Context: "...{item.context}..."
                      </p>
                      <p className="text-xs text-[#252B29]">
                        <strong>Why it's risky: </strong>{item.why_unclear}
                      </p>
                      <p className="text-xs text-[#315D49]">
                        <strong>Suggested Fix: </strong>{item.suggested_clarification}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="p-8 text-center text-xs text-[#77766E]">
                    {t('studioUnclearNone')}
                  </div>
                )}
              </div>
            )}

            {/* 6. INTERACTIVE MULTILINGUAL GROUNDED CHAT */}
            {activeTab === 'chat' && (
              <div className="flex flex-col flex-1 min-h-0 space-y-3">
                {/* Voice Controls Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#D8D0C3]/70">
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => setAutoSpeakReplies((v) => !v)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border flex items-center space-x-1 transition-colors ${
                        autoSpeakReplies
                          ? 'bg-[#173D32] text-white border-[#173D32]'
                          : 'bg-[#FFFFFF] text-[#77766E] border-[#D8D0C3] hover:text-[#173D32]'
                      }`}
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>{autoSpeakReplies ? t('voiceSpeakRepliesOn') : t('voiceSpeakRepliesOff')}</span>
                    </button>
                    {speakingId !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          stopSpeaking();
                          setSpeakingId(null);
                        }}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FDF1F1] text-[#992E2E] border border-[#E8B2B2] flex items-center space-x-1"
                      >
                        <VolumeX className="w-3 h-3" />
                        <span>{t('voiceStopBtn')}</span>
                      </button>
                    )}
                  </div>
                  <span className="text-[10px] text-[#77766E]">
                    {listeningChat && interimSpeech ? `🎙️ "${interimSpeech}"` : t('voiceReady')}
                  </span>
                </div>

                {voiceError && (
                  <div className="px-3 py-1.5 rounded bg-[#FEF7EE] border border-[#E8CBA1] text-[11px] text-[#9E641B]">
                    {voiceError}
                  </div>
                )}

                <div ref={chatContainerRef} className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
                  {chatMessages.length === 0 ? (
                    <div className="p-4 sm:p-6 space-y-5">
                      <div className="text-center space-y-2 text-[#77766E]">
                        <MessageSquare className="w-8 h-8 text-[#B77B50] mx-auto opacity-70" />
                        <h4 className="font-serif text-base font-bold text-[#173D32]">{t('chatTitle')}</h4>
                        <p className="text-xs max-w-sm mx-auto">
                          {t('chatSubtitle')}
                        </p>
                      </div>

                      {/* Clickable Frequent Sample Questions */}
                      <div className="bg-[#FFFFFF] border border-[#D8D0C3] p-4 rounded-lg space-y-2.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B77B50] flex items-center space-x-1.5">
                          <HelpCircle className="w-3.5 h-3.5" />
                          <span>{t('frequentQuestionsTitle')}</span>
                        </span>
                        <div className="grid grid-cols-1 gap-2">
                          {frequentQuestions.map((q, idx) => (
                            <button
                              key={idx}
                              type="button"
                              disabled={sendingChat}
                              onClick={() => sendChatQuery(q)}
                              className="w-full text-left text-xs bg-[#FAF6F0] hover:bg-[#FBF8F3] hover:border-[#B77B50] border border-[#D8D0C3] px-3 py-2 rounded text-[#173D32] flex items-center justify-between gap-2 group transition-colors disabled:opacity-50"
                            >
                              <span>{q}</span>
                              <ArrowRight className="w-3.5 h-3.5 text-[#B77B50] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    chatMessages.map((msg, i) => (
                      <div
                        key={msg.id || i}
                        className={`p-3.5 rounded-lg text-xs space-y-2 ${
                          msg.role === 'user'
                            ? 'bg-[#173D32] text-[#FFFFFF] ml-8'
                            : 'bg-[#FFFFFF] border border-[#D8D0C3] text-[#252B29] mr-4 shadow-sm'
                        }`}
                      >
                        <div className="flex justify-between items-center text-[10px] opacity-85">
                          <span className="font-semibold uppercase tracking-wider">
                            {msg.role === 'user' ? t('chatUserLabel') : t('chatAssistantLabel')}
                          </span>
                          <div className="flex items-center space-x-2">
                            {msg.role === 'assistant' && (
                              <button
                                type="button"
                                onClick={() => toggleSpeak(msg.id || i, msg.content, msg.language || language)}
                                className="inline-flex items-center space-x-1 text-[#173D32] hover:text-[#B77B50] font-semibold"
                                title={speakingId === (msg.id || i) ? t('voiceStopBtn') : t('voiceListenBtn')}
                              >
                                {speakingId === (msg.id || i) ? (
                                  <>
                                    <VolumeX className="w-3 h-3 text-[#992E2E]" />
                                    <span className="text-[#992E2E]">{t('voiceStopBtn')}</span>
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="w-3 h-3" />
                                    <span>{t('voiceListenBtn')}</span>
                                  </>
                                )}
                              </button>
                            )}
                            <span>{msg.language.toUpperCase()}</span>
                          </div>
                        </div>
                        <p className="whitespace-pre-line leading-relaxed font-sans">{msg.content}</p>

                        {/* Citations */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="pt-2 border-t border-[#D8D0C3]/60 space-y-1">
                            <span className="text-[10px] uppercase font-bold text-[#B77B50] block">
                              {t('chatCitationsLabel')}
                            </span>
                            <div className="space-y-1">
                              {msg.citations.map((c, idx) => (
                                <div
                                  key={idx}
                                  onClick={() => scrollToPassage(c.page_number, c.snippet || c.clause_heading)}
                                  className="cursor-pointer bg-[#FAF6F0] hover:bg-[#FBF8F3] p-1.5 rounded border border-[#D8D0C3] flex items-center justify-between text-[10px] text-[#173D32]"
                                >
                                  <span>
                                    <strong>{t('pageLabel')} {c.page_number}:</strong> {c.clause_heading}
                                  </span>
                                  <ArrowRight className="w-3 h-3 text-[#B77B50]" />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}

                  {/* Animated Thinking Bubble while Studio AI writes simple answer */}
                  {sendingChat && (
                    <div className="p-3.5 rounded-lg text-xs bg-[#FFFFFF] border border-[#B77B50]/60 text-[#252B29] mr-4 shadow-sm flex items-center space-x-3">
                      <span className="inline-flex items-center space-x-1 shrink-0">
                        <span className="w-2 h-2 rounded-full bg-[#173D32] animate-bounce" />
                        <span className="w-2 h-2 rounded-full bg-[#B77B50] animate-bounce [animation-delay:150ms]" />
                        <span className="w-2 h-2 rounded-full bg-[#173D32] animate-bounce [animation-delay:300ms]" />
                      </span>
                      <span className="text-[#77766E] font-medium">{t('voicePreparingAnswer')}</span>
                    </div>
                  )}
                </div>

                {/* Compact Quick Sample Prompts once conversation has started */}
                {chatMessages.length > 0 && (
                  <div className="pt-2 border-t border-[#D8D0C3]/60 space-y-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#77766E] block">
                      {t('quickPromptsLabel')}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {frequentQuestions.map((q, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={sendingChat}
                          onClick={() => sendChatQuery(q)}
                          className="text-[11px] bg-[#FFFFFF] hover:bg-[#FBF8F3] hover:border-[#B77B50] border border-[#D8D0C3] px-2.5 py-1 rounded-full text-[#173D32] transition-colors disabled:opacity-50 text-left"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Input Bar */}
                <form onSubmit={handleSendChat} className="flex gap-2 pt-2 border-t border-[#D8D0C3]">
                  <button
                    type="button"
                    disabled={sendingChat}
                    onClick={handleToggleChatMic}
                    className={`px-3 py-2 rounded text-xs font-semibold flex items-center space-x-1 transition-colors border shrink-0 ${
                      listeningChat
                        ? 'bg-[#992E2E] text-white border-[#992E2E] animate-pulse'
                        : 'bg-[#FFFFFF] hover:bg-[#EAE1D1] text-[#173D32] border-[#D8D0C3]'
                    } disabled:opacity-50`}
                    title={listeningChat ? t('voiceStopBtn') : t('voiceSpeakQuestionBtn')}
                  >
                    {listeningChat ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#B77B50]" />}
                    <span className="hidden sm:inline">
                      {listeningChat ? t('voiceListening') : t('voiceSpeakQuestionBtn')}
                    </span>
                  </button>
                  <input
                    type="text"
                    value={listeningChat && interimSpeech ? interimSpeech : inputQuery}
                    onChange={(e) => setInputQuery(e.target.value)}
                    placeholder={
                      language === 'kn'
                        ? 'ದಾಖಲೆಯ ಬಗ್ಗೆ ಪ್ರಶ್ನೆ ಕೇಳಿ...'
                        : language === 'hi'
                        ? 'दस्तावेज़ के बारे में प्रश्न पूछें...'
                        : 'Ask a question about this contract...'
                    }
                    className="flex-1 px-3 py-2 bg-[#FFFFFF] border border-[#D8D0C3] rounded text-xs text-[#252B29] focus:outline-none focus:border-[#173D32]"
                  />
                  <button
                    type="submit"
                    disabled={!inputQuery.trim() || sendingChat}
                    className="px-4 py-2 bg-[#173D32] hover:bg-[#315D49] text-[#FFFFFF] rounded text-xs font-semibold disabled:opacity-50 transition-colors flex items-center space-x-1"
                  >
                    <Send className="w-3.5 h-3.5 text-[#B77B50]" />
                    <span>{sendingChat ? t('chatThinkingBtn') : t('chatAskBtn')}</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
