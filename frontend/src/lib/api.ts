/**
 * Backend REST API Client (`api`).
 *
 * What: Wraps `fetch` calls to the FastAPI backend (`/api/v1/*`) for authentication,
 *       document CRUD/uploads, AI analysis, grounded chat, and authenticated PDF downloads.
 * Why: Centralizes base URL resolution (`NEXT_PUBLIC_API_URL`), Bearer token header
 *      injection from `localStorage`, and consistent error throwing across all pages.
 * Used by: `auth-context.tsx`, `page.tsx`, `dashboard`, `upload`, `studio`, `risks`, `missing-clauses`, `reports`.
 */

import { DocumentItem, AnalysisResult, ChatMessage, PdfPreviewResponse, User, UserSessionItem } from './types';

// Falls back to local FastAPI port 8000 when NEXT_PUBLIC_API_URL is unset
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/v1';

/** Reads the tab-scoped session JWT so exiting the website ends the login session automatically. */
function getAuthHeader(): Record<string, string> {
  if (typeof window !== 'undefined') {
    const token = sessionStorage.getItem('lexora_token');
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  }
  return {};
}

function saveSessionAuth(data: {
  access_token: string;
  user_id: number;
  email: string;
  full_name: string;
  account_type?: string;
}) {
  if (typeof window !== 'undefined') {
    sessionStorage.setItem('lexora_token', data.access_token);
    sessionStorage.setItem(
      'lexora_user',
      JSON.stringify({
        id: data.user_id,
        email: data.email,
        full_name: data.full_name,
        account_type: data.account_type || 'standard',
      })
    );
    localStorage.removeItem('lexora_token');
    localStorage.removeItem('lexora_user');
  }
}

export const api = {
  // Auth
  async getAuthConfig(): Promise<{ google_enabled: boolean; google_client_id: string }> {
    const res = await fetch(`${API_BASE}/auth/config`);
    if (!res.ok) return { google_enabled: false, google_client_id: '' };
    return res.json();
  },

  async googleLogin(credential: string) {
    const res = await fetch(`${API_BASE}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Google Sign-In failed');
    const data = await res.json();
    saveSessionAuth(data);
    return data;
  },

  async demoLogin(): Promise<{ access_token: string; user: User }> {
    const res = await fetch(`${API_BASE}/auth/demo-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error('Demo login failed');
    const data = await res.json();
    saveSessionAuth({ ...data, account_type: data.account_type || 'demo' });
    return {
      access_token: data.access_token,
      user: {
        id: data.user_id,
        email: data.email,
        full_name: data.full_name,
        account_type: data.account_type || 'demo',
      }
    };
  },

  async login(email: string, password: string) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Login failed');
    const data = await res.json();
    saveSessionAuth(data);
    return data;
  },

  async register(email: string, password: string, full_name: string) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, full_name }),
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Registration failed');
    const data = await res.json();
    saveSessionAuth(data);
    return data;
  },

  async listSessions(): Promise<UserSessionItem[]> {
    const res = await fetch(`${API_BASE}/auth/sessions`, {
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) return [];
    return res.json();
  },

  async logoutAllSessions(): Promise<void> {
    try {
      const headers = getAuthHeader();
      if (headers.Authorization) {
        await fetch(`${API_BASE}/auth/logout-all`, {
          method: 'POST',
          headers,
        });
      }
    } catch {
      // Ignore cleanup errors
    } finally {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('lexora_token');
        sessionStorage.removeItem('lexora_user');
        localStorage.removeItem('lexora_token');
        localStorage.removeItem('lexora_user');
      }
    }
  },

  async logout(): Promise<void> {
    try {
      const headers = getAuthHeader();
      if (headers.Authorization) {
        await fetch(`${API_BASE}/auth/logout`, {
          method: 'POST',
          headers,
        });
      }
    } catch {
      // Ignore network errors during logout cleanup
    } finally {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('lexora_token');
        sessionStorage.removeItem('lexora_user');
        localStorage.removeItem('lexora_token');
        localStorage.removeItem('lexora_user');
      }
    }
  },

  async getMe(): Promise<User> {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Not authenticated');
    return res.json();
  },

  // Documents
  async listDocuments(): Promise<DocumentItem[]> {
    const res = await fetch(`${API_BASE}/documents/`, {
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Failed to fetch documents');
    return res.json();
  },

  async getDocument(id: number): Promise<DocumentItem> {
    const res = await fetch(`${API_BASE}/documents/${id}`, {
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Document not found');
    return res.json();
  },

  async uploadDocument(file: File, category?: string): Promise<DocumentItem> {
    const formData = new FormData();
    formData.append('file', file);
    if (category) formData.append('category', category);

    const res = await fetch(`${API_BASE}/documents/upload`, {
      method: 'POST',
      headers: { ...getAuthHeader() },
      body: formData,
    });
    if (!res.ok) throw new Error((await res.json()).detail || 'Upload failed');
    return res.json();
  },

  async loadSampleDocument(sampleId: number): Promise<DocumentItem> {
    const res = await fetch(`${API_BASE}/documents/load-sample/${sampleId}`, {
      method: 'POST',
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Failed to load sample document');
    return res.json();
  },

  async deleteDocument(id: number): Promise<void> {
    const res = await fetch(`${API_BASE}/documents/${id}`, {
      method: 'DELETE',
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Failed to delete document');
  },

  // Analysis
  async analyzeDocument(id: number): Promise<AnalysisResult> {
    const res = await fetch(`${API_BASE}/analysis/${id}/analyze`, {
      method: 'POST',
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Analysis failed');
    return res.json();
  },

  async getAnalysis(id: number): Promise<AnalysisResult> {
    const res = await fetch(`${API_BASE}/analysis/${id}`, {
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Analysis not ready');
    return res.json();
  },

  async getPdfPreview(id: number): Promise<PdfPreviewResponse> {
    const res = await fetch(`${API_BASE}/analysis/${id}/pdf-preview`, {
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Failed to load structural PDF preview');
    return res.json();
  },

  // Chat
  async sendChatMessage(documentId: number, message: string, language: string = 'en'): Promise<ChatMessage> {
    const res = await fetch(`${API_BASE}/chat/${documentId}/message`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify({ message, language }),
    });
    if (!res.ok) throw new Error('Failed to send message');
    return res.json();
  },

  async getChatHistory(documentId: number, language?: string): Promise<{ document_id: number; messages: ChatMessage[] }> {
    const query = language ? `?language=${encodeURIComponent(language)}` : '';
    const res = await fetch(`${API_BASE}/chat/${documentId}/history${query}`, {
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Failed to fetch chat history');
    return res.json();
  },

  // Reports
  async generateReport(documentId: number): Promise<{ download_url: string }> {
    const res = await fetch(`${API_BASE}/reports/${documentId}/generate`, {
      method: 'POST',
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Failed to generate report');
    return res.json();
  },

  getReportDownloadUrl(documentId: number): string {
    return `${API_BASE}/reports/${documentId}/download`;
  },

  async downloadReport(documentId: number): Promise<void> {
    const res = await fetch(`${API_BASE}/reports/${documentId}/download`, {
      headers: { ...getAuthHeader() },
    });
    if (!res.ok) throw new Error('Failed to download report');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = window.document.createElement('a');
    a.href = url;
    a.download = `LEXORA_Analysis_${documentId}.pdf`;
    window.document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  // Voice AI (Deepgram STT & Murf AI TTS)
  async getVoiceStatus(): Promise<{
    deepgram_enabled: boolean;
    murf_enabled: boolean;
    stt_provider: 'deepgram' | 'browser';
    tts_provider: 'murf' | 'browser';
    murf_model?: string;
    murf_voices?: string[];
  }> {
    const res = await fetch(`${API_BASE}/voice/status`);
    if (!res.ok) {
      return {
        deepgram_enabled: false,
        murf_enabled: false,
        stt_provider: 'browser',
        tts_provider: 'browser',
        murf_model: 'Falcon',
        murf_voices: ['Anisha', 'Nikhil'],
      };
    }
    return res.json();
  },

  async transcribeAudio(
    audioBlob: Blob,
    language: string = 'en'
  ): Promise<{ transcript: string; confidence: number; provider: string }> {
    const formData = new FormData();
    formData.append('audio', audioBlob, 'recording.webm');
    formData.append('language', language);

    const res = await fetch(`${API_BASE}/voice/stt`, {
      method: 'POST',
      headers: { ...getAuthHeader() },
      body: formData,
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => ({}));
      throw new Error(detail.detail || 'Speech transcription failed');
    }
    return res.json();
  },

  async synthesizeSpeech(
    text: string,
    language: string = 'en',
    rate: number = 1.0,
    voiceId?: string
  ): Promise<Blob> {
    const res = await fetch(`${API_BASE}/voice/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify({ text, language, rate, voice_id: voiceId || null }),
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => ({}));
      throw new Error(detail.detail || 'Speech synthesis failed');
    }
    return res.blob();
  },

  async askVoiceAssistant(
    message: string,
    language: string = 'en',
    history: Array<{ role: string; content: string }> = [],
    documentId?: number | null
  ): Promise<{ answer: string; language: string }> {
    const res = await fetch(`${API_BASE}/voice/assistant`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeader(),
      },
      body: JSON.stringify({
        message,
        language,
        history,
        document_id: documentId ?? null,
      }),
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => ({}));
      throw new Error(detail.detail || 'Voice assistant failed');
    }
    return res.json();
  }
};
