'use client';

/**
 * Public Landing Page (`/`).
 *
 * What: Presents LEXORA's multilingual hero section, interactive sample-contract previews,
 *       3-stage analysis pipeline overview, feature breakdown, and privacy commitments.
 * Why: Serves as the only page accessible before sign-in; all action buttons and sample
 *      cards route unauthenticated visitors to `/auth?redirect=...` rather than auto-logging in.
 * Used by: Root route `/` in Next.js App Router.
 */

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useLanguage } from '@/lib/language-context';
import { api } from '@/lib/api';
import TextLoop from '@/components/ui/TextLoop';
import { 
  Scale, FileText, AlertTriangle, ShieldCheck, 
  HelpCircle, Globe2, ArrowRight, CheckCircle2, 
  FileSearch, Sparkles, BookOpen, Layers, Mic, FilePlus2
} from 'lucide-react';

export default function LandingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const loc = (en: string, kn: string, hi: string) => (language === 'kn' ? kn : language === 'hi' ? hi : en);

  const handleQuickSample = async (sampleId: number) => {
    if (!user) {
      router.push('/auth?redirect=/dashboard');
      return;
    }
    try {
      const doc = await api.loadSampleDocument(sampleId);
      router.push(`/studio/${doc.id}`);
    } catch (e) {
      console.error('Failed to load sample', e);
      router.push('/dashboard');
    }
  };

  return (
    <div className="space-y-20 pb-16">
      {/* Editorial Masthead / Header Bar */}
      <section className="border-b border-[#D8D0C3] bg-[#EAE1D1]/60 py-2.5 text-center text-xs tracking-widest uppercase font-semibold text-[#B77B50]">
        <span>
          {loc(
            'Volume I • Citizen Legal Intelligence • Multilingual Clarity for Ordinary People',
            'ಸಂಪುಟ I • ನಾಗರಿಕ ಕಾನೂನು ಬುದ್ಧಿಮತ್ತೆ • ಸಾಮಾನ್ಯ ಜನರಿಗಾಗಿ ಬಹುಭಾಷಾ ಸ್ಪಷ್ಟತೆ',
            'अंक I • नागरिक कानूनी बुद्धिमत्ता • आम नागरिकों के लिए बहुभाषी स्पष्टता'
          )}
        </span>
      </section>

      {/* Hero Section */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 text-center space-y-6">
        <div className="inline-flex items-center space-x-2 bg-[#FAF6F0] border border-[#B77B50]/40 rounded-full px-4 py-1.5 text-xs text-[#173D32] shadow-sm">
          <Scale className="w-3.5 h-3.5 text-[#B77B50]" />
          <span className="font-medium tracking-wide">
            {language === 'kn' ? 'ನಾಗರಿಕರ ಎಐ ಕಾನೂನು ಸಹಾಯಕ' : language === 'hi' ? 'नागरिकों का एआई कानूनी साथी' : 'AI Legal Intelligence for Citizens'}
          </span>
        </div>

        <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-bold text-[#173D32] tracking-tight leading-[1.12]">
          {language === 'kn' ? (
            <>ಕಾನೂನು ಎಲ್ಲರಿಗೂ ರಚಿತವಾಗಿದೆ.<br/><span className="text-[#B77B50] italic">ಈಗ ನೀವು ಅದನ್ನು ಸುಲಭವಾಗಿ ಅರ್ಥಮಾಡಿಕೊಳ್ಳಬಹುದು.</span></>
          ) : language === 'hi' ? (
            <>कानून सभी के लिए बनाया गया था।<br/><span className="text-[#B77B50] italic">अब आप इसे वास्तव में समझ सकते हैं।</span></>
          ) : (
            <>The Law Was Written for Everyone.<br/><span className="text-[#B77B50] italic font-normal">Now You Can Actually Understand It.</span></>
          )}
        </h1>

        <p className="max-w-2xl mx-auto text-base sm:text-lg text-[#77766E] leading-relaxed">
          {language === 'kn' ? (
            'ಬಾಡಿಗೆ ಒಪ್ಪಂದಗಳು, ಉದ್ಯೋಗ ಪತ್ರಗಳು ಅಥವಾ ವ್ಯಾಪಾರ ಒಪ್ಪಂದಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ. ಕಠಿಣ ಷರತ್ತುಗಳನ್ನು ಸರಳ ಕನ್ನಡಕ್ಕೆ ಭಾಷಾಂತರಿಸಿ, ಅಪಾಯಕಾರಿ ನಿಯಮಗಳನ್ನು ಪತ್ತೆಹಚ್ಚಿ ಮತ್ತು ಎಐ ಸಹಾಯಕರೊಂದಿಗೆ ಚರ್ಚಿಸಿ.'
          ) : language === 'hi' ? (
            'किराया अनुबंध, रोजगार पत्र या व्यावसायिक दस्तावेज अपलोड करें। छिपे हुए जोखिमों की पहचान करें, लापता सुरक्षात्मक खंड खोजें और हिंदी में सीधे एआई से सवाल पूछें।'
          ) : (
            'Upload complex rental agreements, employment bonds, and service contracts. Receive simplified plain-language explanations, pinpoint predatory clauses, audit missing legal protections, and ask questions in English, Kannada, and Hindi.'
          )}
        </p>

        {/* CTA Button Group */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
          <Link
            href={user ? '/upload' : '/auth?redirect=/upload'}
            className="w-full sm:w-auto px-7 py-3.5 bg-[#173D32] hover:bg-[#315D49] text-[#FFFFFF] rounded font-medium text-sm transition-all shadow-paper-sm flex items-center justify-center space-x-2 group"
          >
            <span>{user ? t('heroCtaAuthed') : t('heroCtaGuest')}</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1 text-[#B77B50]" />
          </Link>
          <button
            onClick={() => handleQuickSample(1)}
            className="w-full sm:w-auto px-6 py-3.5 bg-[#FAF6F0] hover:bg-[#FFFFFF] text-[#173D32] border border-[#B77B50] rounded font-medium text-sm transition-all shadow-paper-sm flex items-center justify-center space-x-2"
          >
            <Sparkles className="w-4 h-4 text-[#B77B50]" />
            <span>{user ? t('heroSampleAuthed') : t('heroSampleGuest')}</span>
          </button>
        </div>

        {/* Language Pill Row */}
        <div className="pt-3 flex items-center justify-center space-x-4 text-xs text-[#77766E]">
          <span className="flex items-center space-x-1">
            <Globe2 className="w-3.5 h-3.5 text-[#B77B50]" />
            <span>{t('supportedDialects')}</span>
          </span>
          <button onClick={() => setLanguage('en')} className={`underline hover:text-[#173D32] ${language === 'en' ? 'font-bold text-[#173D32]' : ''}`}>English</button>
          <span>•</span>
          <button onClick={() => setLanguage('kn')} className={`underline hover:text-[#173D32] ${language === 'kn' ? 'font-bold text-[#173D32]' : ''}`}>ಕನ್ನಡ (Kannada)</button>
          <span>•</span>
          <button onClick={() => setLanguage('hi')} className={`underline hover:text-[#173D32] ${language === 'hi' ? 'font-bold text-[#173D32]' : ''}`}>हिन्दी (Hindi)</button>
        </div>
      </section>

      {/* Editorial Animated TextLoop Ribbon */}
      <section className="max-w-6xl mx-auto px-2 sm:px-6 lg:px-8 -my-8 sm:-my-12">
        <div className="h-[155px] sm:h-[210px] flex items-center justify-center overflow-hidden">
          <TextLoop
            text={loc(
              'Know Your Rights · Spot Hidden Traps · AI Voice Companion',
              'ನಿಮ್ಮ ಹಕ್ಕುಗಳನ್ನು ತಿಳಿಯಿರಿ · ಅಪಾಯ ಪತ್ತೆ · ಎಐ ಧ್ವನಿ ಸಹಾಯಕ',
              'अपने अधिकार जानें · छुपे जोखिम खोजें · एआई वॉइस साथी'
            )}
            shape="wave"
            speed={80}
            direction="forward"
            separator="✦"
            curviness={28}
            tilt={0}
            fontSize={30}
            fontWeight={700}
            letterSpacing={2}
            uppercase={language === 'en'}
            color="#F3EBDD"
            ribbon
            ribbonColor="#173D32"
            ribbonWidth={68}
            edgeFade={0.18}
            cross
            crossColor="#B77B50"
            crossAngle={12}
            draggable
            scrollBoost={0.5}
            pauseOnHover
          />
        </div>
      </section>

      {/* Synthetic Demonstration Quick Picks */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#FAF6F0] border border-[#D8D0C3] rounded-lg p-6 sm:p-8 shadow-paper-sm">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center pb-6 border-b border-[#D8D0C3] gap-4">
            <div>
              <span className="text-xs uppercase tracking-widest text-[#B77B50] font-semibold">{t('demoBadge')}</span>
              <h3 className="font-serif text-2xl font-bold text-[#173D32]">{t('demoHeading')}</h3>
              <p className="text-sm text-[#77766E] mt-1">
                {t('demoSubtitle')}
              </p>
            </div>
            <Link
              href={user ? '/dashboard' : '/auth?redirect=/dashboard'}
              className="text-xs font-semibold text-[#173D32] hover:text-[#B77B50] flex items-center space-x-1"
            >
              <span>{user ? t('viewAllDashboard') : t('signInDashboard')}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6">
            {/* Sample 1: Rental */}
            <div 
              onClick={() => handleQuickSample(1)}
              className="cursor-pointer bg-[#FBF8F3] hover:bg-[#FFFFFF] border border-[#D8D0C3] hover:border-[#B77B50] hover:-translate-y-0.5 hover:shadow-paper-md p-5 rounded transition-all group flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9E641B] bg-[#FEF7EE] px-2 py-0.5 rounded border border-[#E8CBA1]">
                    {loc('Rental & Tenancy', 'ಬಾಡಿಗೆ ಮತ್ತು ಗುತ್ತಿಗೆ', 'किराया और पट्टा')}
                  </span>
                  <span className="text-xs text-[#992E2E] font-medium flex items-center">
                    <AlertTriangle className="w-3 h-3 mr-1" />
                    {loc('High Risk', 'ಹೆಚ್ಚಿನ ಅಪಾಯ', 'उच्च जोखिम')}
                  </span>
                </div>
                <h4 className="font-serif text-lg font-bold text-[#173D32] mt-3 group-hover:text-[#B77B50] transition-colors">
                  {loc('Residential Tenancy Agreement (Bengaluru)', 'ವಸತಿ ಬಾಡಿಗೆ ಒಪ್ಪಂದ (ಬೆಂಗಳೂರು)', 'आवासीय किराया अनुबंध (बेंगलुरु)')}
                </h4>
                <p className="text-xs text-[#77766E] mt-2 line-clamp-3 leading-relaxed">
                  {loc(
                    'Contains harsh 11-month lock-in, total deposit forfeiture, unrestricted landlord entry, and 24% late penalty interest.',
                    'ಕಠಿಣ 11 ತಿಂಗಳ ಲಾಕ್-ಇನ್, ಸಂಪೂರ್ಣ ಠೇವಣಿ ಮುಟ್ಟುಗೋಲು, ಅನಿಯಂತ್ರಿತ ಪ್ರವೇಶ ಮತ್ತು 24% ವಿಳಂಬ ಬಡ್ಡಿಯನ್ನು ಹೊಂದಿದೆ.',
                    'कठोर 11-माह लॉक-इन, पूरी जमा राशि जब्त होने, असीमित प्रवेश और 24% विलंब ब्याज की शर्तें शामिल हैं।'
                  )}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#D8D0C3]/60 flex items-center justify-between text-xs font-medium text-[#173D32]">
                <span>{t('loadInStudio')}</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform text-[#B77B50]" />
              </div>
            </div>

            {/* Sample 2: Employment */}
            <div 
              onClick={() => handleQuickSample(2)}
              className="cursor-pointer bg-[#FBF8F3] hover:bg-[#FFFFFF] border border-[#D8D0C3] hover:border-[#B77B50] hover:-translate-y-0.5 hover:shadow-paper-md p-5 rounded transition-all group flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#173D32] bg-[#E2EAE6] px-2 py-0.5 rounded border border-[#B8AE9F]">
                    {loc('Employment', 'ಉದ್ಯೋಗ', 'रोज़गार')}
                  </span>
                  <span className="text-xs text-[#992E2E] font-medium flex items-center">
                    <AlertTriangle className="w-3 h-3 mr-1" />
                    {loc('Onerous Bond', 'ಕಠಿಣ ಬಾಂಡ್', 'कठोर बॉन्ड')}
                  </span>
                </div>
                <h4 className="font-serif text-lg font-bold text-[#173D32] mt-3 group-hover:text-[#B77B50] transition-colors">
                  {loc('Software Engineer Service Bond & Contract', 'ಸಾಫ್ಟ್‌ವೇರ್ ಎಂಜಿನಿಯರ್ ಸೇವಾ ಬಾಂಡ್', 'सॉफ्टवेयर इंजीनियर सेवा बॉन्ड और अनुबंध')}
                </h4>
                <p className="text-xs text-[#77766E] mt-2 line-clamp-3 leading-relaxed">
                  {loc(
                    'Mandatory 3-year service bond with ₹5 Lakh liquidated penalty, 2-year post-termination non-compete, and 24/7 on-call duty.',
                    '₹5 ಲಕ್ಷ ದಂಡದೊಂದಿಗೆ ಕಡ್ಡಾಯ 3-ವರ್ಷದ ಸೇವಾ ಬಾಂಡ್ ಮತ್ತು ಕೆಲಸ ಬಿಟ್ಟ ನಂತರ 2-ವರ್ಷದ ನಾನ್-ಕಂಪೀಟ್ ನಿರ್ಬಂಧ ಹೊಂದಿದೆ.',
                    '₹5 लाख जुर्माने के साथ अनिवार्य 3-वर्षीय सेवा बॉन्ड और नौकरी के बाद 2-वर्षीय नॉन-कम्पीट प्रतिबंध शामिल है।'
                  )}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#D8D0C3]/60 flex items-center justify-between text-xs font-medium text-[#173D32]">
                <span>{t('loadInStudio')}</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform text-[#B77B50]" />
              </div>
            </div>

            {/* Sample 3: NDA */}
            <div 
              onClick={() => handleQuickSample(3)}
              className="cursor-pointer bg-[#FBF8F3] hover:bg-[#FFFFFF] border border-[#D8D0C3] hover:border-[#B77B50] hover:-translate-y-0.5 hover:shadow-paper-md p-5 rounded transition-all group flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#B77B50] bg-[#EBDCCF] px-2 py-0.5 rounded border border-[#B77B50]/40">
                    {loc('Commercial NDA', 'ವಾಣಿಜ್ಯ NDA', 'व्यावसायिक NDA')}
                  </span>
                  <span className="text-xs text-[#9E641B] font-medium flex items-center">
                    <AlertTriangle className="w-3 h-3 mr-1" />
                    {loc('Missing Clauses', 'ಕಾಣೆಯಾದ ಷರತ್ತುಗಳು', 'लापता खंड')}
                  </span>
                </div>
                <h4 className="font-serif text-lg font-bold text-[#173D32] mt-3 group-hover:text-[#B77B50] transition-colors">
                  {loc('Mutual Non-Disclosure Agreement', 'ಪರಸ್ಪರ ಗೌಪ್ಯತೆ ಒಪ್ಪಂದ (NDA)', 'पारस्परिक गोपनीयता समझौता (NDA)')}
                </h4>
                <p className="text-xs text-[#77766E] mt-2 line-clamp-3 leading-relaxed">
                  {loc(
                    'Lacks standard public domain exceptions, imposes perpetual indefinite confidentiality, and omits return/destruction protocols.',
                    'ಸಾರ್ವಜನಿಕ ವಿನಾಯಿತಿಗಳ ಕೊರತೆ, ಶಾಶ್ವತ ಗೌಪ್ಯತೆ ಮತ್ತು ದಾಖಲೆ ಮರಳಿಸುವ ನಿಯಮಗಳಿಲ್ಲದಿರುವುದನ್ನು ಒಳಗೊಂಡಿದೆ.',
                    'सार्वजनिक अपवादों का अभाव, आजीवन गोपनीयता और फ़ाइल वापसी नियमों की कमी को दर्शाता है।'
                  )}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#D8D0C3]/60 flex items-center justify-between text-xs font-medium text-[#173D32]">
                <span>{t('loadInStudio')}</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform text-[#B77B50]" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works: 3-Stage Editorial Pipeline */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center space-y-2">
          <span className="text-xs uppercase tracking-widest text-[#B77B50] font-semibold">
            {loc('The Architecture of Clarity', 'ಸ್ಪಷ್ಟತೆಯ ವಿನ್ಯಾಸ', 'स्पष्टता की संरचना')}
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#173D32]">
            {t('howItWorksTitle')}
          </h2>
          <p className="text-sm text-[#77766E] max-w-xl mx-auto">
            {loc(
              'A methodical document intelligence pipeline designed to reveal hidden contractual exposures before you sign.',
              'ನೀವು ಸಹಿ ಮಾಡುವ ಮೊದಲು ಒಪ್ಪಂದದ ಅಡಗಿರುವ ಅಪಾಯಗಳನ್ನು ಬಹಿರಂಗಪಡಿಸಲು ರೂಪಿಸಲಾದ ವ್ಯವಸ್ಥಿತ ವಿಶ್ಲೇಷಣಾ ಪ್ರಕ್ರಿಯೆ.',
              'हस्ताक्षर करने से पहले छिपे हुए अनुबंध जोखिमों को उजागर करने के लिए डिज़ाइन की गई एक व्यवस्थित विश्लेषण प्रक्रिया।'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Step 1 */}
          <div className="bg-[#FAF6F0] p-6 rounded border border-[#D8D0C3] space-y-4">
            <div className="w-10 h-10 rounded bg-[#173D32] text-[#F3EBDD] font-serif text-xl font-bold flex items-center justify-center">
              1
            </div>
            <h3 className="font-serif text-xl font-bold text-[#173D32]">{t('step1Title')}</h3>
            <p className="text-sm text-[#77766E] leading-relaxed">
              {loc(
                'Upload PDF, Word document, or scanned image. Advanced parsing cleans formatting and extracts clause boundaries with page coordinate tracking.',
                'PDF, ವರ್ಡ್ ಅಥವಾ ಸ್ಕ್ಯಾನ್ ಮಾಡಿದ ಚಿತ್ರವನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ. ಪಠ್ಯ ಮತ್ತು ಪುಟ ಸಂಖ್ಯೆಯೊಂದಿಗೆ ಷರತ್ತುಗಳನ್ನು ನಿಖರವಾಗಿ ವಿಂಗಡಿಸುತ್ತದೆ.',
                'PDF, Word दस्तावेज़ या स्कैन की गई छवि अपलोड करें। यह पृष्ठ संख्या के साथ प्रत्येक अनुच्छेद को अलग-अलग निकालता है।'
              )}
            </p>
          </div>

          {/* Step 2 */}
          <div className="bg-[#FAF6F0] p-6 rounded border border-[#D8D0C3] space-y-4">
            <div className="w-10 h-10 rounded bg-[#315D49] text-[#F3EBDD] font-serif text-xl font-bold flex items-center justify-center">
              2
            </div>
            <h3 className="font-serif text-xl font-bold text-[#173D32]">{t('step2Title')}</h3>
            <p className="text-sm text-[#77766E] leading-relaxed">
              {loc(
                'Deep legal heuristics evaluate severe risks (forfeitures, non-competes, one-sided indemnity) and audit missing statutory safeguards against standard checklists.',
                'ಗಂಭೀರ ಅಪಾಯಗಳನ್ನು (ಠೇವಣಿ ಮುಟ್ಟುಗೋಲು, ನಾನ್-ಕಂಪೀಟ್) ಮೌಲ್ಯಮಾಪನ ಮಾಡುತ್ತದೆ ಮತ್ತು ಕಾಣೆಯಾದ ಕಾನೂನು ರಕ್ಷಣೆಗಳನ್ನು ಪರಿಶೀಲಿಸುತ್ತದೆ.',
                'गंभीर जोखिमों (जमा जब्ती, नॉन-कम्पीट) का मूल्यांकन करता है और मानक चेकलिस्ट से लापता कानूनी सुरक्षाओं की जाँच करता है।'
              )}
            </p>
          </div>

          {/* Step 3 */}
          <div className="bg-[#FAF6F0] p-6 rounded border border-[#D8D0C3] space-y-4">
            <div className="w-10 h-10 rounded bg-[#B77B50] text-[#FFFFFF] font-serif text-xl font-bold flex items-center justify-center">
              3
            </div>
            <h3 className="font-serif text-xl font-bold text-[#173D32]">{t('step3Title')}</h3>
            <p className="text-sm text-[#77766E] leading-relaxed">
              {loc(
                'Review findings in an interactive split-screen studio. Click any risk finding to jump directly to the passage, converse in your regional language, and export a formal PDF brief.',
                'ಸ್ಪ್ಲಿಟ್-ಸ್ಕ್ರೀನ್ ಸ್ಟುಡಿಯೋದಲ್ಲಿ ವಿವರಗಳನ್ನು ನೋಡಿ, ಕನ್ನಡದಲ್ಲಿ ಪ್ರಶ್ನೆ ಕೇಳಿ ಮತ್ತು ಔಪಚಾರಿಕ PDF ವರದಿಯನ್ನು ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ.',
                'स्प्लिट-स्क्रीन स्टूडियो में परिणाम देखें, अपनी भाषा में सवाल पूछें और औपचारिक PDF रिपोर्ट डाउनलोड करें।'
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Feature Deep Dive Grid */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="text-center space-y-2">
          <span className="text-xs uppercase tracking-widest text-[#B77B50] font-semibold">
            {loc('Comprehensive Capabilities', 'ಸಂಪೂರ್ಣ ಸಾಮರ್ಥ್ಯಗಳು', 'व्यापक क्षमताएँ')}
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#173D32]">
            {loc('Built with Editorial Rigor, Not Generic AI Hype', 'ನಿಖರ ಕಾನೂನು ವಿಶ್ಲೇಷಣೆಗಾಗಿ ನಿರ್ಮಿತವಾಗಿದೆ', 'सटीक और प्रमाणित कानूनी विश्लेषण के लिए निर्मित')}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-8 rounded space-y-4">
            <div className="w-10 h-10 rounded bg-[#E2EAE6] flex items-center justify-center text-[#173D32]">
              <FileSearch className="w-5 h-5" />
            </div>
            <h3 className="font-serif text-2xl font-bold text-[#173D32]">
              {loc('Evidence-Grounded Risk Detection', 'ಸಾಕ್ಷ್ಯಾಧಾರಿತ ಅಪಾಯ ಪತ್ತೆ', 'साक्ष्य-आधारित जोखिम पहचान')}
            </h3>
            <p className="text-sm text-[#77766E] leading-relaxed">
              {loc(
                'LEXORA never outputs arbitrary or hallucinated risk scores. Every finding links explicitly to the exact page number, quotes the clause verbatim, explains the legal rationale in plain language, and suggests specific questions to ask an advocate.',
                'ಪ್ರತಿಯೊಂದು ಅಪಾಯದ ಎಚ್ಚರಿಕೆಯೂ ನಿಖರ ಪುಟ ಸಂಖ್ಯೆ, ಮೂಲ ಷರತ್ತು ಮತ್ತು ಸರಳ ಭಾಷೆಯ ವಿವರಣೆಯೊಂದಿಗೆ ಬರುತ್ತದೆ.',
                'प्रत्येक जोखिम चेतावनी सटीक पृष्ठ संख्या, मूल अनुच्छेद उद्धरण और सरल भाषा में स्पष्टीकरण के साथ दी जाती है।'
              )}
            </p>
          </div>

          <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-8 rounded space-y-4">
            <div className="w-10 h-10 rounded bg-[#EBDCCF] flex items-center justify-center text-[#B77B50]">
              <Layers className="w-5 h-5" />
            </div>
            <h3 className="font-serif text-2xl font-bold text-[#173D32]">
              {loc('Missing-Clause Checklist Audit', 'ಕಾಣೆಯಾದ ಷರತ್ತುಗಳ ಪರಿಶೀಲನೆ', 'लापता खंड चेकलिस्ट ऑडिट')}
            </h3>
            <p className="text-sm text-[#77766E] leading-relaxed">
              {loc(
                'Contracts are dangerous not just for what they say, but for what they omit. LEXORA compares your document against category-specific standards (e.g. 24-hour inspection notice, security deposit refund deadlines, IP carve-outs, PoSH policies).',
                'ಒಪ್ಪಂದದಲ್ಲಿ ಬರೆದಿರುವುದಷ್ಟೇ ಅಲ್ಲ, ಬಿಟ್ಟುಹೋದ ಪ್ರಮುಖ ಸುರಕ್ಷಾ ನಿಯಮಗಳನ್ನೂ (ಉದಾ. ಠೇವಣಿ ಮರುಪಾವತಿ ಗಡುವು, 24-ಗಂಟೆ ನೋಟಿಸ್) ಪರಿಶೀಲಿಸುತ್ತದೆ.',
                'अनुबंध में जो लिखा है उसके साथ-साथ जो ज़रूरी सुरक्षा शर्तें छूट गई हैं (जैसे जमा वापसी समय-सीमा, 24-घंटे का नोटिस), उनकी भी जाँच करता है।'
              )}
            </p>
          </div>

          <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-8 rounded space-y-4">
            <div className="w-10 h-10 rounded bg-[#E2EAE6] flex items-center justify-center text-[#173D32]">
              <Globe2 className="w-5 h-5" />
            </div>
            <h3 className="font-serif text-2xl font-bold text-[#173D32]">
              {loc('Multilingual Native Equality', 'ಬಹುಭಾಷಾ ಸಮಾನತೆ', 'बहुभाषी समानता')}
            </h3>
            <p className="text-sm text-[#77766E] leading-relaxed">
              {loc(
                "Legal rights shouldn't depend on English fluency. LEXORA renders simplified summaries, key obligations, and interactive conversational Q&A natively in English, Kannada (ಕನ್ನಡ), and Hindi (हिन्दी).",
                'ಕಾನೂನು ಹಕ್ಕುಗಳು ಇಂಗ್ಲಿಷ್ ಜ್ಞಾನದ ಮೇಲೆ ಅವಲಂಬಿತವಾಗಬಾರದು. ಇಂಗ್ಲಿಷ್, ಕನ್ನಡ ಮತ್ತು ಹಿಂದಿಯಲ್ಲಿ ಸರಳ ವಿವರಣೆ ಮತ್ತು ಎಐ ಪ್ರಶ್ನೋತ್ತರ ಲಭ್ಯವಿದೆ.',
                'कानूनी अधिकार केवल अंग्रेजी ज्ञान पर निर्भर नहीं होने चाहिए। अंग्रेजी, कन्नड़ और हिंदी में सरल सारांश और एआई मार्गदर्शन उपलब्ध है।'
              )}
            </p>
          </div>

          <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-8 rounded space-y-4">
            <div className="w-10 h-10 rounded bg-[#EBDCCF] flex items-center justify-center text-[#B77B50]">
              <BookOpen className="w-5 h-5" />
            </div>
            <h3 className="font-serif text-2xl font-bold text-[#173D32]">
              {loc('Downloadable Executive Legal Briefs', 'ಡೌನ್‌ಲೋಡ್ ಮಾಡಬಹುದಾದ ಕಾನೂನು ವರದಿ', 'डाउनलोड करने योग्य कानूनी रिपोर्ट')}
            </h3>
            <p className="text-sm text-[#77766E] leading-relaxed">
              {loc(
                'Generate a polished, editorial PDF analysis brief with clean typography, tables of obligations, risk breakdown matrices, and suggested negotiation questions ready for your attorney or counterparty.',
                'ಬಾಧ್ಯತೆಗಳ ಪಟ್ಟಿ, ಅಪಾಯಗಳ ವಿವರ ಮತ್ತು ವಕೀಲರೊಂದಿಗೆ ಚರ್ಚಿಸಲು ಸಿದ್ಧವಿರುವ PDF ವರದಿಯನ್ನು ತಕ್ಷಣ ಪಡೆಯಿರಿ.',
                'दायित्वों की तालिका, जोखिम विवरण और वकील के साथ चर्चा के लिए तैयार PDF रिपोर्ट तुरंत प्राप्त करें।'
              )}
            </p>
          </div>

          <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-8 rounded space-y-4">
            <div className="w-10 h-10 rounded bg-[#E2EAE6] flex items-center justify-center text-[#173D32]">
              <Mic className="w-5 h-5" />
            </div>
            <h3 className="font-serif text-2xl font-bold text-[#173D32]">
              {loc('Interactive Voice Robot Companion', 'ಸಂವಾದಾತ್ಮಕ ಧ್ವನಿ ರೋಬೋಟ್ ಸಹಾಯಕ', 'इंटरैक्टिव वॉइस रोबोट सहायक')}
            </h3>
            <p className="text-sm text-[#77766E] leading-relaxed">
              {loc(
                'Talk directly with LEXORA in plain English, Kannada, or Hindi using Deepgram STT and Murf Falcon voices (Anisha & Nikhil) to hear summaries, ask simple questions, and get practical next steps.',
                'ಇಂಗ್ಲಿಷ್, ಕನ್ನಡ ಅಥವಾ ಹಿಂದಿಯಲ್ಲಿ ಧ್ವನಿ ಸಹಾಯಕನೊಂದಿಗೆ ಮಾತನಾಡಿ ದಾಖಲೆಯ ಸಾರಾಂಶ, ಅಪಾಯಗಳು ಮತ್ತು ಮುಂದಿನ ಹಂತಗಳನ್ನು ಸುಲಭವಾಗಿ ಕೇಳಿ.',
                'अंग्रेजी, कन्नड़ या हिंदी में वॉइस रोबोट से सीधे बात करके सारांश, जोखिम और आगे क्या करना है—सरल शब्दों में सुनें।'
              )}
            </p>
          </div>

          <div className="bg-[#FAF6F0] border border-[#D8D0C3] p-8 rounded space-y-4">
            <div className="w-10 h-10 rounded bg-[#EEF7F2] flex items-center justify-center text-[#1E5E45]">
              <FilePlus2 className="w-5 h-5" />
            </div>
            <h3 className="font-serif text-2xl font-bold text-[#173D32]">
              {loc('Structural PDF Missing-Clause Map', 'PDF ಕಾಣೆಯಾದ ಷರತ್ತು ಸೇರ್ಪಡೆ ನಕ್ಷೆ', 'PDF गायब नियम जोड़ने का नक्शा')}
            </h3>
            <p className="text-sm text-[#77766E] leading-relaxed">
              {loc(
                'Inspect a standalone page-by-page structural preview showing your original PDF text alongside highlighted "+ Add Missing Clause" slots showing exact locations and copyable protective wording.',
                'ಮೂಲ ದಾಖಲೆಯ ಪುಟಗಳ ಜೊತೆಗೆ ಕಾಣೆಯಾದ ಷರತ್ತುಗಳನ್ನು ಎಲ್ಲಿ ಸೇರಿಸಬೇಕು ಎಂಬುದನ್ನು ಪ್ರತ್ಯೇಕ ರಚನಾತ್ಮಕ PDF ಪೂರ್ವವೀಕ್ಷಣೆಯಲ್ಲಿ ನೋಡಿ.',
                'मूल दस्तावेज़ के पन्नों के साथ यह देखें कि गायब सुरक्षा नियम ठीक किस जगह जोड़े जाने चाहिए और उन्हें एक क्लिक में कॉपी करें।'
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Trust & Privacy Section */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
        <div className="bg-[#EAE1D1]/70 border border-[#D8D0C3] rounded-lg p-8 space-y-4">
          <ShieldCheck className="w-10 h-10 text-[#173D32] mx-auto" />
          <h3 className="font-serif text-2xl font-bold text-[#173D32]">{t('privacyTitle')}</h3>
          <p className="text-sm text-[#77766E] max-w-xl mx-auto leading-relaxed">
            {loc(
              'Legal documents often contain highly sensitive personal and financial information. LEXORA enforces strict user-level data isolation, allows instant document deletion, and does not sell or distribute citizen documents to third parties.',
              'ಕಾನೂನು ದಾಖಲೆಗಳು ಸೂಕ್ಷ್ಮ ವೈಯಕ್ತಿಕ ಮತ್ತು ಆರ್ಥಿಕ ಮಾಹಿತಿಯನ್ನು ಹೊಂದಿರುತ್ತವೆ. ಲೆಕ್ಸೋರಾ ಕಟ್ಟುನಿಟ್ಟಾದ ಬಳಕೆದಾರ ಡೇಟಾ ಪ್ರತ್ಯೇಕತೆಯನ್ನು ಕಾಪಾಡುತ್ತದೆ ಮತ್ತು ತಕ್ಷಣ ದಾಖಲೆ ಅಳಿಸುವ ಅವಕಾಶ ನೀಡುತ್ತದೆ.',
              'कानूनी दस्तावेज़ों में संवेदनशील व्यक्तिगत व वित्तीय जानकारी होती है। लेक्सोरा कड़ा डेटा अलगाव सुनिश्चित करता है और दस्तावेज़ों को तुरंत हटाने की सुविधा देता है।'
            )}
          </p>
          <div className="pt-2">
            <Link
              href={user ? '/upload' : '/auth?redirect=/upload'}
              className="inline-flex items-center space-x-2 text-sm font-semibold text-[#173D32] hover:text-[#B77B50]"
            >
              <span>{user ? t('getStartedNow') : t('signInGetStarted')}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
