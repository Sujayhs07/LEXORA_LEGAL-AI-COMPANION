'use client';

/**
 * Editorial Footer & Legal Safety Disclaimer (`Footer`).
 *
 * What: Renders brand overview, capability links (routed to `/auth` when signed out),
 *       citizen privacy highlights, and the mandatory non-legal-advice disclaimer.
 * Why: Ensures every page clearly communicates LEXORA's educational scope and routes
 *      unauthenticated capability clicks through Sign In.
 * Used by: `frontend/src/app/layout.tsx`.
 */

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import { Scale, ShieldCheck, HeartHandshake, BookOpen } from 'lucide-react';

export default function Footer() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const uploadHref = user ? '/upload' : '/auth?redirect=/upload';
  const dashboardHref = user ? '/dashboard' : '/auth?redirect=/dashboard';
  return (
    <footer className="print:hidden bg-[#FAF6F0] border-t border-[#D8D0C3] mt-20 text-[#252B29]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Col */}
          <div className="md:col-span-2 space-y-4">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded bg-[#173D32] flex items-center justify-center text-[#B77B50]">
                <Scale className="w-4 h-4" />
              </div>
              <span className="font-serif text-2xl font-bold tracking-tight text-[#173D32]">
                {t('appName')}
              </span>
            </div>
            <p className="text-xs uppercase tracking-widest text-[#B77B50] font-semibold">
              {t('tagline')}
            </p>
            <p className="text-sm text-[#77766E] max-w-md leading-relaxed">
              {t('footerDescription')}
            </p>
          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h4 className="font-serif text-base font-semibold text-[#173D32]">{t('footerCapabilities')}</h4>
            <ul className="space-y-2 text-sm text-[#77766E]">
              <li><Link href={uploadHref} className="hover:text-[#173D32] transition-colors">{t('footerCapSimplifier')}</Link></li>
              <li><Link href={dashboardHref} className="hover:text-[#173D32] transition-colors">{t('footerCapRisk')}</Link></li>
              <li><Link href={dashboardHref} className="hover:text-[#173D32] transition-colors">{t('footerCapMissing')}</Link></li>
              <li><Link href={dashboardHref} className="hover:text-[#173D32] transition-colors">{t('footerCapAssistant')}</Link></li>
              <li><Link href={dashboardHref} className="hover:text-[#173D32] transition-colors">{t('footerCapBriefs')}</Link></li>
            </ul>
          </div>

          {/* Trust & Safety */}
          <div className="space-y-3">
            <h4 className="font-serif text-base font-semibold text-[#173D32]">{t('footerTrust')}</h4>
            <div className="space-y-2.5 text-xs text-[#77766E]">
              <div className="flex items-start space-x-2">
                <ShieldCheck className="w-4 h-4 text-[#315D49] shrink-0 mt-0.5" />
                <span>{t('footerTrust1')}</span>
              </div>
              <div className="flex items-start space-x-2">
                <BookOpen className="w-4 h-4 text-[#B77B50] shrink-0 mt-0.5" />
                <span>{t('footerTrust2')}</span>
              </div>
              <div className="flex items-start space-x-2">
                <HeartHandshake className="w-4 h-4 text-[#173D32] shrink-0 mt-0.5" />
                <span>{t('footerTrust3')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Legal Disclaimer Banner */}
        <div className="mt-10 pt-6 border-t border-[#D8D0C3]/80">
          <div className="bg-[#EAE1D1]/60 p-4 rounded border border-[#D8D0C3] text-xs text-[#77766E] leading-relaxed">
            <strong className="text-[#173D32] font-semibold">{t('footerSafetyTitle')} </strong>
            {t('disclaimer')} {t('footerSafetyBody')}
          </div>
          <div className="mt-4 flex flex-col sm:flex-row justify-between items-center text-xs text-[#77766E]">
            <p>© {new Date().getFullYear()} {t('appName')}. {t('footerCopyright')}</p>
            <p className="mt-2 sm:mt-0 font-serif italic text-[#B77B50]">
              {t('footerTaglineBottom')}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
