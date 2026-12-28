'use client';

/**
 * Authenticated Citizen Document Dashboard (`/dashboard`).
 *
 * What: Displays summary metrics, synthetic sample loaders, search/category filters,
 *       and the user's isolated document list with direct links to Studio, Risks,
 *       Missing Clauses, Report Briefs, and deletion.
 * Why: Gives signed-in citizens a central workspace to manage and revisit their contracts.
 * Used by: Route `/dashboard`, protected by `<RequireAuth>`.
 */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import RequireAuth from '@/components/auth/RequireAuth';
import { api } from '@/lib/api';
import { DocumentItem, UserSessionItem } from '@/lib/types';
import TextLoop from '@/components/ui/TextLoop';
import { 
  FileText, Upload, Plus, Trash2, ArrowRight, 
  AlertTriangle, ShieldCheck, Clock, Sparkles, 
  ExternalLink, Download, Search, CheckCircle2, KeyRound, LogOut, FilePlus2
} from 'lucide-react';

function formatUtcTimestamp(iso?: string | null, timeOnly = false): string {
  if (!iso) return '';
  const normalized = /(?:Z|[+-]\d{2}:\d{2})$/.test(iso) ? iso : `${iso}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return iso;
  return timeOnly ? d.toLocaleTimeString() : d.toLocaleString();
}

export default function DashboardPage() {
  return (
    <RequireAuth>
      <DashboardContent />
    </RequireAuth>
  );
}

function DashboardContent() {
  const router = useRouter();
  const { user, logoutAll } = useAuth();
  const { language, t } = useLanguage();

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [sessions, setSessions] = useState<UserSessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadDocs = async () => {
    try {
      setLoading(true);
      const [docs, sessionList] = await Promise.all([api.listDocuments(), api.listSessions()]);
      setDocuments(docs);
      setSessions(sessionList);
    } catch (e) {
      console.error('Failed to fetch documents', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadDocs();
    }
  }, [user]);

  const handleLoadSample = async (sampleId: number) => {
    try {
      const doc = await api.loadSampleDocument(sampleId);
      router.push(`/studio/${doc.id}`);
    } catch (e) {
      console.error('Error loading sample', e);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      setDeletingId(id);
      await api.deleteDocument(id);
      setDocuments(prev => prev.filter(d => d.id !== id));
      setConfirmDeleteId(null);
    } catch (e) {
      alert('Failed to delete document');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredDocs = documents.filter(doc => {
    const matchesSearch = doc.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          doc.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat = selectedCategory === 'All' || doc.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Top Editorial Welcome Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center pb-6 border-b border-[#D8D0C3] gap-4">
        <div>
          <span className="text-xs uppercase tracking-widest text-[#B77B50] font-semibold">{t('dashEyebrow')}</span>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#173D32]">
            {user ? `${t('dashWelcome')}, ${user.full_name}` : t('navDashboard')}
          </h1>
          <p className="text-sm text-[#77766E] mt-1">
            {t('dashSubtitle')}
          </p>
        </div>
        <div className="flex items-center space-x-3">
          <Link
            href="/upload"
            className="px-4 py-2.5 bg-[#173D32] hover:bg-[#315D49] text-[#FFFFFF] rounded text-xs font-semibold transition-all shadow-paper-sm flex items-center space-x-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t('dashUploadNew')}</span>
          </Link>
        </div>
      </div>

      {/* Subtle Straight Workspace Ticker Strip */}
      <div className="bg-[#FAF6F0] border border-[#D8D0C3] rounded-lg overflow-hidden h-[56px] sm:h-[64px] flex items-center shadow-paper-sm">
        <TextLoop
          text={
            language === 'kn'
              ? `${documents.length} ದಾಖಲೆಗಳು · ಸ್ಟುಡಿಯೋ AI ಮಾರ್ಗದರ್ಶನ · PDF ಸೇರ್ಪಡೆ ನಕ್ಷೆ · ಧ್ವನಿ ಸಹಾಯಕ`
              : language === 'hi'
              ? `${documents.length} दस्तावेज़ · स्टूडियो AI मार्गदर्शन · PDF सुधार नक्शा · वॉइस रोबोट तैयार`
              : `${documents.length} Archived Contracts · Studio AI Guidance · Structural PDF Map · Voice Robot Ready`
          }
          shape="line"
          speed={62}
          direction="forward"
          separator="✦"
          curviness={0}
          tilt={0}
          fontSize={24}
          fontWeight={700}
          letterSpacing={2}
          uppercase={language === 'en'}
          color="#F3EBDD"
          ribbon
          ribbonColor="#173D32"
          ribbonWidth={56}
          edgeFade={0.14}
          cross={false}
          draggable
          pauseOnHover
        />
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-5 rounded">
          <span className="text-xs text-[#77766E] font-medium uppercase tracking-wider">{t('dashTotalDocs')}</span>
          <div className="font-serif text-3xl font-bold text-[#173D32] mt-2">
            {documents.length}
          </div>
          <span className="text-[11px] text-[#77766E] mt-1 block">{t('dashActiveArchive')}</span>
        </div>

        <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-5 rounded">
          <span className="text-xs text-[#992E2E] font-medium uppercase tracking-wider flex items-center">
            <AlertTriangle className="w-3.5 h-3.5 mr-1" />
            {t('dashAnalyzed')}
          </span>
          <div className="font-serif text-3xl font-bold text-[#992E2E] mt-2">
            {documents.filter(d => d.status === 'analyzed').length}
          </div>
          <span className="text-[11px] text-[#77766E] mt-1 block">{t('dashAuditBriefs')}</span>
        </div>

        <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-5 rounded">
          <span className="text-xs text-[#B77B50] font-medium uppercase tracking-wider flex items-center">
            <Sparkles className="w-3.5 h-3.5 mr-1" />
            {t('dashRegionalLangs')}
          </span>
          <div className="font-serif text-3xl font-bold text-[#B77B50] mt-2">
            {t('dashActiveCount')}
          </div>
          <span className="text-[11px] text-[#77766E] mt-1 block">English, ಕನ್ನಡ, हिन्दी</span>
        </div>

        <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-5 rounded">
          <span className="text-xs text-[#315D49] font-medium uppercase tracking-wider flex items-center">
            <ShieldCheck className="w-3.5 h-3.5 mr-1" />
            {t('dashDataIsolation')}
          </span>
          <div className="font-serif text-3xl font-bold text-[#315D49] mt-2">
            100%
          </div>
          <span className="text-[11px] text-[#77766E] mt-1 block">{t('dashEncryptedStorage')}</span>
        </div>
      </div>

      {/* Quick Synthetic Sample Loader Banner */}
      <div className="bg-[#EAE1D1]/60 border border-[#D8D0C3] p-5 rounded-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h3 className="font-serif text-lg font-bold text-[#173D32]">
            {t('dashTestSamplesTitle')}
          </h3>
          <p className="text-xs text-[#77766E] mt-0.5">
            {t('dashTestSamplesDesc')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => handleLoadSample(1)}
            className="px-3 py-1.5 bg-[#FAF6F0] hover:bg-[#FFFFFF] text-[#173D32] border border-[#B77B50]/60 rounded text-xs font-medium transition-colors flex items-center space-x-1"
          >
            <Sparkles className="w-3 h-3 text-[#B77B50]" />
            <span>{t('dashSampleRental')}</span>
          </button>
          <button
            onClick={() => handleLoadSample(2)}
            className="px-3 py-1.5 bg-[#FAF6F0] hover:bg-[#FFFFFF] text-[#173D32] border border-[#B77B50]/60 rounded text-xs font-medium transition-colors flex items-center space-x-1"
          >
            <Sparkles className="w-3 h-3 text-[#B77B50]" />
            <span>{t('dashSampleEmployment')}</span>
          </button>
          <button
            onClick={() => handleLoadSample(3)}
            className="px-3 py-1.5 bg-[#FAF6F0] hover:bg-[#FFFFFF] text-[#173D32] border border-[#B77B50]/60 rounded text-xs font-medium transition-colors flex items-center space-x-1"
          >
            <Sparkles className="w-3 h-3 text-[#B77B50]" />
            <span>{t('dashSampleNda')}</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#77766E] absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder={t('dashSearchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-[#FAF6F0] border border-[#D8D0C3] rounded text-xs text-[#252B29] focus:outline-none focus:border-[#173D32]"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 text-xs">
          {['All', 'Rental / Lease Agreement', 'Employment Contract', 'Non-Disclosure Agreement (NDA)'].map(cat => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded transition-colors whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-[#173D32] text-[#FFFFFF] font-medium'
                  : 'bg-[#FAF6F0] text-[#77766E] border border-[#D8D0C3] hover:text-[#173D32]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Document List */}
      <div className="bg-[#FAF6F0] border border-[#D8D0C3] rounded-lg overflow-hidden shadow-paper-sm">
        <div className="px-6 py-4 border-b border-[#D8D0C3] bg-[#FBF8F3] flex justify-between items-center">
          <h2 className="font-serif text-lg font-bold text-[#173D32]">{t('dashRecentDocs')}</h2>
          <span className="text-xs text-[#77766E]">{filteredDocs.length} items found</span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-sm text-[#77766E]">
            Loading citizen documents...
          </div>
        ) : filteredDocs.length === 0 ? (
          <div className="p-12 text-center space-y-4">
            <FileText className="w-12 h-12 text-[#B77B50] mx-auto opacity-70" />
            <h3 className="font-serif text-xl font-bold text-[#173D32]">{t('dashNoDocs')}</h3>
            <p className="text-xs text-[#77766E] max-w-sm mx-auto">
              {t('dashTestSamplesDesc')}
            </p>
            <div className="pt-2">
              <Link
                href="/upload"
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-[#173D32] text-[#FFFFFF] text-xs font-semibold rounded"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t('navUpload')}</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#D8D0C3]">
            {filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className="p-5 hover:bg-[#FBF8F3] transition-colors flex flex-col md:flex-row justify-between items-start md:items-center gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center space-x-2">
                    <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-[#E2EAE6] text-[#173D32] border border-[#B8AE9F]/50">
                      {doc.category}
                    </span>
                    <span className={`text-[10px] uppercase font-semibold px-2 py-0.5 rounded ${
                      doc.status === 'analyzed' 
                        ? 'bg-[#EEF7F2] text-[#1E5E45] border border-[#A3D4BE]' 
                        : 'bg-[#FEF7EE] text-[#9E641B] border border-[#E8CBA1]'
                    }`}>
                      {doc.status}
                    </span>
                    <span className="text-xs text-[#77766E] font-mono">
                      {doc.file_type.toUpperCase()} • {Math.round(doc.file_size / 1024)} KB
                    </span>
                  </div>

                  <h3 className="font-serif text-lg font-bold text-[#173D32] hover:text-[#B77B50] transition-colors">
                    <Link href={`/studio/${doc.id}`}>
                      {doc.title}
                    </Link>
                  </h3>
                  
                  <div className="flex items-center space-x-4 text-xs text-[#77766E]">
                    <span className="flex items-center space-x-1">
                      <Clock className="w-3 h-3" />
                      <span>{formatUtcTimestamp(doc.created_at)}</span>
                    </span>
                    <span>•</span>
                    <span>Pages: {doc.page_count}</span>
                  </div>
                </div>

                {/* Action Button Set */}
                <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end pt-2 md:pt-0">
                  <Link
                    href={`/studio/${doc.id}`}
                    className="px-3 py-1.5 bg-[#173D32] hover:bg-[#315D49] text-[#FFFFFF] rounded text-xs font-medium transition-colors flex items-center space-x-1"
                  >
                    <span>{t('dashBtnStudio')}</span>
                    <ArrowRight className="w-3 h-3 text-[#B77B50]" />
                  </Link>
                  <Link
                    href={`/risks/${doc.id}`}
                    className="px-2.5 py-1.5 bg-[#FAF6F0] hover:bg-[#FFFFFF] text-[#992E2E] border border-[#E8B2B2] rounded text-xs font-medium transition-colors"
                    title={t('navRiskCenter')}
                  >
                    {t('tabRisks')}
                  </Link>
                  <Link
                    href={`/missing-clauses/${doc.id}`}
                    className="px-2.5 py-1.5 bg-[#FAF6F0] hover:bg-[#FFFFFF] text-[#B77B50] border border-[#B77B50]/50 rounded text-xs font-medium transition-colors"
                    title={t('navMissingClauses')}
                  >
                    {t('tabMissing')}
                  </Link>
                  <Link
                    href={`/pdf-preview/${doc.id}`}
                    className="px-2.5 py-1.5 bg-[#EEF7F2] hover:bg-[#E3F3EC] text-[#1E5E45] border border-[#A3D4BE] rounded text-xs font-medium transition-colors flex items-center space-x-1"
                    title={t('openPdfPreviewBtn')}
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">PDF Map</span>
                  </Link>
                  <Link
                    href={`/reports/${doc.id}`}
                    className="px-2.5 py-1.5 bg-[#FAF6F0] hover:bg-[#FFFFFF] text-[#173D32] border border-[#D8D0C3] rounded text-xs font-medium transition-colors"
                    title="Report Brief"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </Link>
                  {confirmDeleteId === doc.id ? (
                    <div className="flex items-center space-x-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(doc.id)}
                        disabled={deletingId === doc.id}
                        className="px-2 py-1 bg-[#992E2E] text-white rounded text-[11px] font-semibold"
                      >
                        {deletingId === doc.id ? '...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 bg-[#EAE1D1] text-[#173D32] rounded text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(doc.id)}
                      className="p-1.5 text-[#77766E] hover:text-[#992E2E] rounded transition-colors"
                      title="Delete Document"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Collected Login Sessions Audit Card */}
      <div className="bg-[#FAF6F0] border border-[#D8D0C3] rounded-lg shadow-paper-sm overflow-hidden">
        <div className="p-4 border-b border-[#D8D0C3] bg-[#FBF8F3] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#173D32] flex items-center space-x-2">
              <KeyRound className="w-4 h-4 text-[#B77B50]" />
              <span>Collected Login Sessions ({sessions.length})</span>
            </h2>
            <p className="text-[11px] text-[#77766E]">
              Every sign-in is logged to SQLite. Exiting the website or restarting the local server ends active sessions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              logoutAll();
              router.push('/auth');
            }}
            className="px-3 py-1.5 bg-[#FDF1F1] hover:bg-[#F9DFDF] text-[#992E2E] border border-[#E8B2B2] rounded text-xs font-semibold flex items-center space-x-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>End All Sessions & Sign Out</span>
          </button>
        </div>

        <div className="divide-y divide-[#D8D0C3]/70">
          {sessions.length === 0 ? (
            <div className="p-5 text-xs text-[#77766E]">No login sessions recorded yet.</div>
          ) : (
            sessions.slice(0, 8).map((sess) => {
              const ended = Boolean(sess.revoked_at);
              return (
                <div key={sess.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center space-x-2.5">
                    <span className="uppercase font-bold text-[10px] px-2 py-0.5 rounded bg-[#EAE1D1] text-[#173D32] border border-[#D8D0C3]">
                      {sess.login_method}
                    </span>
                    <span className="text-[#252B29] font-medium">
                      Signed in: {formatUtcTimestamp(sess.created_at)}
                    </span>
                    {sess.ip_address && (
                      <span className="text-[11px] font-mono text-[#77766E]">• {sess.ip_address}</span>
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    {ended ? (
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-[#FAF6F0] text-[#77766E] border border-[#D8D0C3]">
                        Ended {sess.revoked_at ? formatUtcTimestamp(sess.revoked_at, true) : ''}
                      </span>
                    ) : (
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-[#EEF7F2] text-[#1E5E45] border border-[#A3D4BE]">
                        Active Session
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
