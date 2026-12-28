'use client';

/**
 * Separate Structural Missing-Clause PDF Preview Page (`/pdf-preview/[id]`).
 *
 * What: Renders an authentic, page-by-page structural preview of the uploaded document
 *       with inline "+ RECOMMENDED MISSING CLAUSE ADDITION" insertion slots showing
 *       what is missing, why it matters (EN/KN/HI), exact copyable wording, and
 *       the precise section/page in the PDF where each clause should be added.
 * Why: Keeps the structural PDF amendment preview completely clean and separate from
 *      the primary Studio view while giving citizens an easy visual blueprint before signing.
 * Used by: Route `/pdf-preview/[id]`, linked from Studio and Missing Clauses, protected by `<RequireAuth>`.
 */

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  AlertTriangle,
  Check,
  Copy,
  FilePlus2,
  FileText,
  Layers,
  MapPin,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import RequireAuth from '@/components/auth/RequireAuth';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import { api } from '@/lib/api';
import { PdfMissingInsertion, PdfPreviewResponse } from '@/lib/types';

export default function PdfPreviewPage() {
  return (
    <RequireAuth>
      <PdfPreviewContent />
    </RequireAuth>
  );
}

function PdfPreviewContent() {
  const params = useParams();
  const documentId = Number(params.id);

  const { user } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const [preview, setPreview] = useState<PdfPreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [showInlineRisks, setShowInlineRisks] = useState(true);
  const [activeInsertionId, setActiveInsertionId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    if (!documentId || Number.isNaN(documentId) || documentId <= 0) {
      setLoading(false);
      return;
    }
    const load = async () => {
      try {
        setLoading(true);
        const data = await api.getPdfPreview(documentId);
        setPreview(data);
      } catch (err) {
        console.error('Failed to load structural PDF preview', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [documentId, user]);

  const jumpToInsertion = (insertionId: string) => {
    setActiveInsertionId(insertionId);
    setTimeout(() => {
      const el = window.document.getElementById(insertionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 40);
  };

  const copyClauseText = (insertionId: string, text?: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(insertionId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const pickLoc = (en?: string, kn?: string, hi?: string) =>
    language === 'kn' ? kn || en || '' : language === 'hi' ? hi || en || '' : en || '';

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center space-y-4">
        <FilePlus2 className="w-10 h-10 text-[#B77B50] animate-pulse" />
        <h3 className="font-serif text-xl font-bold text-[#173D32]">
          Building Structural PDF Insertion Preview...
        </h3>
        <p className="text-xs text-[#77766E]">
          Mapping missing safeguards to exact document sections and pages
        </p>
      </div>
    );
  }

  if (!preview) {
    return (
      <div className="max-w-2xl mx-auto p-12 text-center space-y-4">
        <h3 className="font-serif text-2xl font-bold text-[#173D32]">Preview Unavailable</h3>
        <Link href={`/studio/${documentId}`} className="text-xs text-[#B77B50] underline font-semibold">
          Return to Studio
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Top Action Header (hidden when printing) */}
      <div className="print:hidden flex flex-col md:flex-row justify-between items-start md:items-center pb-5 border-b border-[#D8D0C3] gap-4">
        <div>
          <div className="flex items-center space-x-4 text-xs mb-2">
            <Link
              href={`/studio/${documentId}`}
              className="text-[#77766E] hover:text-[#173D32] flex items-center space-x-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t('backToStudio')}</span>
            </Link>
            <span className="text-[#D8D0C3]">•</span>
            <Link
              href={`/missing-clauses/${documentId}`}
              className="text-[#B77B50] hover:underline font-medium flex items-center space-x-1"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{t('missingClausesTitle')}</span>
            </Link>
          </div>
          <span className="text-xs uppercase tracking-widest text-[#B77B50] font-semibold">
            {t('pdfPreviewEyebrow')}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#173D32] mt-0.5">
            {t('pdfPreviewTitle')}
          </h1>
          <p className="text-xs text-[#77766E] mt-1 max-w-2xl">
            {t('pdfPreviewSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center space-x-1.5 text-xs text-[#173D32] bg-[#FAF6F0] px-2.5 py-1.5 rounded border border-[#D8D0C3] cursor-pointer">
            <input
              type="checkbox"
              checked={showInlineRisks}
              onChange={(e) => setShowInlineRisks(e.target.checked)}
              className="rounded border-[#173D32] text-[#173D32]"
            />
            <span>Show Risk Markers</span>
          </label>

          {/* Language Switcher */}
          <div className="flex items-center space-x-1 text-xs bg-[#EAE1D1] px-1 py-0.5 rounded border border-[#D8D0C3]">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2 py-1 rounded ${language === 'en' ? 'bg-[#173D32] text-white' : 'text-[#77766E]'}`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLanguage('kn')}
              className={`px-2 py-1 rounded ${language === 'kn' ? 'bg-[#173D32] text-white' : 'text-[#77766E]'}`}
            >
              ಕನ್ನಡ
            </button>
            <button
              type="button"
              onClick={() => setLanguage('hi')}
              className={`px-2 py-1 rounded ${language === 'hi' ? 'bg-[#173D32] text-white' : 'text-[#77766E]'}`}
            >
              हिन्दी
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 bg-[#173D32] hover:bg-[#315D49] text-white rounded text-xs font-semibold flex items-center space-x-1.5 shadow-sm"
          >
            <Printer className="w-3.5 h-3.5 text-[#B77B50]" />
            <span>{t('printViewBtn')}</span>
          </button>
        </div>
      </div>

      {/* Main Split Layout: Insertion Map (Left) + Paper-Styled PDF Sheets (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT SIDEBAR: Missing-Clause Insertion Map */}
        <aside className="print:hidden lg:col-span-4 bg-[#FAF6F0] border border-[#D8D0C3] rounded-lg p-4 space-y-4 lg:sticky lg:top-20">
          <div className="border-b border-[#D8D0C3] pb-3">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-base font-bold text-[#173D32] flex items-center space-x-1.5">
                <MapPin className="w-4 h-4 text-[#B77B50]" />
                <span>{t('pdfPreviewOutlineTitle')}</span>
              </h2>
              <span className="text-[11px] font-mono bg-[#EEF7F2] text-[#1E5E45] border border-[#A3D4BE] px-2 py-0.5 rounded font-bold">
                {preview.total_missing_additions}
              </span>
            </div>
            <p className="text-[11px] text-[#77766E] mt-1">
              {preview.title} • {preview.total_pages} Page(s)
            </p>
          </div>

          {preview.insertion_outline.length === 0 ? (
            <div className="p-4 text-center text-xs text-[#1E5E45] bg-[#EEF7F2] rounded border border-[#A3D4BE]">
              All standard citizen protections appear present in this document.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
              {preview.insertion_outline.map((item: PdfMissingInsertion, idx: number) => (
                <button
                  key={item.insertion_id}
                  type="button"
                  onClick={() => jumpToInsertion(item.insertion_id)}
                  className={`w-full text-left p-3 rounded border transition-all space-y-1 ${
                    activeInsertionId === item.insertion_id
                      ? 'bg-[#EEF7F2] border-[#1E5E45] ring-2 ring-[#1E5E45]/25'
                      : 'bg-white border-[#D8D0C3] hover:border-[#1E5E45]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#1E5E45]">
                      #{idx + 1} • Page {item.target_page}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        item.importance_level === 'Critical'
                          ? 'bg-[#FDF1F1] text-[#992E2E] border border-[#E8B2B2]'
                          : 'bg-[#FEF7EE] text-[#9E641B] border border-[#E8CBA1]'
                      }`}
                    >
                      {item.importance_level}
                    </span>
                  </div>
                  <div className="font-serif text-xs font-bold text-[#173D32]">
                    {item.clause_name}
                  </div>
                  <div className="text-[11px] text-[#77766E]">
                    {item.insert_position_label}
                  </div>
                </button>
              ))}
            </div>
          )}
        </aside>

        {/* RIGHT PANEL: Page-by-Page Structural PDF Preview Sheets */}
        <div className="lg:col-span-8 space-y-8">
          {preview.pages.map((page) => (
            <section
              key={page.page_number}
              className="bg-white border border-[#C4B9A7] rounded-sm shadow-md p-6 sm:p-10 space-y-6"
            >
              {/* PDF Page Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b-2 border-[#173D32]">
                <div className="flex items-center space-x-2">
                  <FileText className="w-4 h-4 text-[#173D32]" />
                  <span className="font-serif text-sm font-bold text-[#173D32] uppercase tracking-wide">
                    {preview.title}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[#77766E] bg-[#FAF6F0] px-2.5 py-0.5 rounded border border-[#D8D0C3]">
                  PDF Page {page.page_number} of {preview.total_pages}
                </span>
              </div>

              {/* Clauses + Inline Risk Badges + Exact Insertion Slots */}
              <div className="space-y-5">
                {page.blocks.map((block) => (
                  <div key={block.chunk_id} className="space-y-3">
                    {/* Original PDF Passage */}
                    <div className="p-4 rounded border border-[#EAE1D1] bg-[#FFFEFC] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-serif text-sm font-bold text-[#173D32]">
                          {block.clause_heading}
                        </h3>
                        {showInlineRisks &&
                          block.inline_risks &&
                          block.inline_risks.map((rk, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center space-x-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#FDF1F1] text-[#992E2E] border border-[#E8B2B2]"
                            >
                              <AlertTriangle className="w-3 h-3" />
                              <span>{rk.severity} Risk</span>
                            </span>
                          ))}
                      </div>

                      <p className="text-xs sm:text-[13px] text-[#252B29] leading-relaxed whitespace-pre-line font-serif">
                        {block.content}
                      </p>

                      {showInlineRisks &&
                        block.inline_risks &&
                        block.inline_risks.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-[#E8B2B2]/60 space-y-1">
                            {block.inline_risks.map((rk, idx) => (
                              <p key={idx} className="text-[11px] text-[#992E2E]">
                                <strong>Watchout: </strong>
                                {pickLoc(rk.explanation_en, rk.explanation_kn, rk.explanation_hi)}
                              </p>
                            ))}
                          </div>
                        )}
                    </div>

                    {/* Inline Missing-Clause Insertion Slots Anchored Right After This Section */}
                    {block.missing_insertions_after &&
                      block.missing_insertions_after.map((ins) => (
                        <div
                          key={ins.insertion_id}
                          id={ins.insertion_id}
                          className={`rounded-lg border-2 border-dashed p-4 sm:p-5 space-y-3 transition-all ${
                            activeInsertionId === ins.insertion_id
                              ? 'border-[#173D32] bg-[#E3F3EC] ring-4 ring-[#1E5E45]/20'
                              : 'border-[#1E5E45] bg-[#EEF7F2]/80'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center space-x-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1E5E45]">
                              <ShieldCheck className="w-4 h-4" />
                              <span>{t('pdfPreviewInsertLabel')}</span>
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white text-[#173D32] border border-[#A3D4BE]">
                              {ins.insert_position_label}
                            </span>
                          </div>

                          <div className="space-y-1">
                            <h4 className="font-serif text-base font-bold text-[#173D32]">
                              {ins.clause_name}
                            </h4>
                            <p className="text-xs text-[#1E5E45] font-medium">
                              {pickLoc(ins.anchor_reason_en, ins.anchor_reason_kn, ins.anchor_reason_hi)}
                            </p>
                          </div>

                          <p className="text-xs text-[#252B29] leading-relaxed">
                            {pickLoc(ins.why_it_matters_en, ins.why_it_matters_kn, ins.why_it_matters_hi)}
                          </p>

                          {ins.recommended_standard_language && (
                            <div className="bg-white border border-[#A3D4BE] rounded p-3.5 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[#B77B50]">
                                  Suggested Clause to Add Here
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    copyClauseText(ins.insertion_id, ins.recommended_standard_language)
                                  }
                                  className="print:hidden text-[11px] font-semibold text-[#173D32] hover:text-[#B77B50] flex items-center space-x-1"
                                >
                                  {copiedId === ins.insertion_id ? (
                                    <>
                                      <Check className="w-3.5 h-3.5 text-[#1E5E45]" />
                                      <span>Copied!</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3.5 h-3.5" />
                                      <span>Copy Clause</span>
                                    </>
                                  )}
                                </button>
                              </div>
                              <p className="font-serif text-xs sm:text-[13px] italic text-[#252B29] leading-relaxed">
                                "{ins.recommended_standard_language}"
                              </p>
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
