'use client';

/**
 * Global Multilingual UI Context (`LanguageProvider` & `useLanguage`).
 *
 * What: Manages the active UI & analysis language (`en` | `kn` | `hi`), persists it
 *       in `localStorage` (`lexora_lang`), updates `<html lang>`, and provides `t(key)`.
 * Why: Delivers instant switching between English, Kannada (ಕನ್ನಡ), and Hindi (हिन्दी)
 *      without losing language preference on page reload.
 * Used by: `app/layout.tsx`, `Navbar.tsx`, `Footer.tsx`, and all UI pages.
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { Language } from './types';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const UI_TRANSLATIONS: Record<string, Record<Language, string>> = {
  appName: {
    en: 'LEXORA',
    kn: 'ಲೆಕ್ಸೋರಾ',
    hi: 'लेक्सोरा',
  },
  legalIntelBadge: {
    en: 'Legal Intelligence',
    kn: 'ಕಾನೂನು ಬುದ್ಧಿಮತ್ತೆ',
    hi: 'कानूनी बुद्धिमत्ता',
  },
  tagline: {
    en: 'Understand Your Rights. Understand Your Documents.',
    kn: 'ನಿಮ್ಮ ಹಕ್ಕುಗಳನ್ನು ತಿಳಿಯಿರಿ. ನಿಮ್ಮ ದಾಖಲೆಗಳನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ.',
    hi: 'अपने अधिकार समझें। अपने दस्तावेज़ समझें।',
  },
  navHome: {
    en: 'Home',
    kn: 'ಮುಖಪುಟ',
    hi: 'होम',
  },
  navDashboard: {
    en: 'Dashboard',
    kn: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
    hi: 'डैशबोर्ड',
  },
  navUpload: {
    en: 'Upload Document',
    kn: 'ದಾಖಲೆ ಅಪ್‌ಲೋಡ್',
    hi: 'दस्तावेज़ अपलोड',
  },
  navSignIn: {
    en: 'Sign In',
    kn: 'ಸೈನ್ ಇನ್',
    hi: 'साइन इन',
  },
  navSignOut: {
    en: 'Sign Out',
    kn: 'ಸೈನ್ ಔಟ್',
    hi: 'साइन आउट',
  },
  navRiskCenter: {
    en: 'Risk Detection',
    kn: 'ಅಪಾಯ ಪತ್ತೆ',
    hi: 'जोखिम पहचान',
  },
  navMissingClauses: {
    en: 'Missing Clauses',
    kn: 'ಕಾಣೆಯಾದ ಷರತ್ತುಗಳು',
    hi: 'लापता खंड',
  },
  navAssistant: {
    en: 'AI Assistant',
    kn: 'ಎಐ ಸಹಾಯಕ',
    hi: 'एआई सहायक',
  },
  btnAnalyze: {
    en: 'Analyze Document',
    kn: 'ದಾಖಲೆ ವಿಶ್ಲೇಷಿಸಿ',
    hi: 'दस्तावेज़ का विश्लेषण करें',
  },
  btnDownloadReport: {
    en: 'Download PDF Brief',
    kn: 'PDF ವರದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ',
    hi: 'PDF रिपोर्ट डाउनलोड करें',
  },
  btnExportBrief: {
    en: 'Export Brief',
    kn: 'ವರದಿ ರಫ್ತು ಮಾಡಿ',
    hi: 'रिपोर्ट डाउनलोड',
  },
  // Landing page
  heroCtaAuthed: {
    en: 'Analyze Your Document',
    kn: 'ನಿಮ್ಮ ದಾಖಲೆ ವಿಶ್ಲೇಷಿಸಿ',
    hi: 'अपना दस्तावेज़ विश्लेषित करें',
  },
  heroCtaGuest: {
    en: 'Sign In to Analyze Document',
    kn: 'ವಿಶ್ಲೇಷಿಸಲು ಸೈನ್ ಇನ್ ಮಾಡಿ',
    hi: 'विश्लेषण के लिए साइन इन करें',
  },
  heroSampleAuthed: {
    en: 'Try Sample Rental Agreement',
    kn: 'ಮಾದರಿ ಬಾಡಿಗೆ ಒಪ್ಪಂದ ಪರೀಕ್ಷಿಸಿ',
    hi: 'नमूना किराया अनुबंध आज़माएँ',
  },
  heroSampleGuest: {
    en: 'Sign In for Sample Agreement',
    kn: 'ಮಾದರಿ ಒಪ್ಪಂದಕ್ಕೆ ಸೈನ್ ಇನ್ ಮಾಡಿ',
    hi: 'नमूना अनुबंध के लिए साइन इन करें',
  },
  supportedDialects: {
    en: 'Supported Languages:',
    kn: 'ಬೆಂಬಲಿತ ಭಾಷೆಗಳು:',
    hi: 'समर्थित भाषाएँ:',
  },
  demoBadge: {
    en: 'Immediate Demonstration',
    kn: 'ತಕ್ಷಣದ ಪ್ರದರ್ಶನ',
    hi: 'त्वरित प्रदर्शन',
  },
  demoHeading: {
    en: 'Test Real-World Problematic Documents',
    kn: 'ನೈಜ ಒಪ್ಪಂದಗಳ ಅಪಾಯಗಳನ್ನು ಪರೀಕ್ಷಿಸಿ',
    hi: 'वास्तविक अनुबंधों के जोखिमों का परीक्षण करें',
  },
  demoSubtitle: {
    en: 'Explore pre-loaded authentic contracts containing harsh clauses, unfair bonds, and missing safeguards.',
    kn: 'ಕಠಿಣ ಷರತ್ತುಗಳು ಮತ್ತು ಕಾಣೆಯಾದ ರಕ್ಷಣೆಗಳನ್ನು ಹೊಂದಿರುವ ಪೂರ್ವ-ಲೋಡ್ ಮಾಡಿದ ಒಪ್ಪಂದಗಳನ್ನು ಅನ್ವೇಷಿಸಿ.',
    hi: 'कठोर शर्तों और लापता सुरक्षाओं वाले पहले से लोड किए गए अनुबंधों का अन्वेषण करें।',
  },
  viewAllDashboard: {
    en: 'View All In Dashboard',
    kn: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ಎಲ್ಲಾ ನೋಡಿ',
    hi: 'डैशबोर्ड में सभी देखें',
  },
  signInDashboard: {
    en: 'Sign In to Open Dashboard',
    kn: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆಯಲು ಸೈನ್ ಇನ್ ಮಾಡಿ',
    hi: 'डैशबोर्ड खोलने के लिए साइन इन करें',
  },
  loadInStudio: {
    en: 'Load in Analysis Studio',
    kn: 'ವಿಶ್ಲೇಷಣಾ ಸ್ಟುಡಿಯೋದಲ್ಲಿ ತೆರೆಯಿರಿ',
    hi: 'विश्लेषण स्टूडियो में खोलें',
  },
  howItWorksTitle: {
    en: 'How LEXORA Protects Ordinary Citizens',
    kn: 'ಲೆಕ್ಸೋರಾ ಸಾಮಾನ್ಯ ನಾಗರಿಕರನ್ನು ಹೇಗೆ ರಕ್ಷಿಸುತ್ತದೆ',
    hi: 'लेक्सोरा आम नागरिकों की सुरक्षा कैसे करता है',
  },
  step1Title: {
    en: 'Ingest & Extract',
    kn: 'ದಾಖಲೆ ಓದಿ ಮತ್ತು ವಿಂಗಡಿಸಿ',
    hi: 'दस्तावेज़ पढ़ें और निकालें',
  },
  step2Title: {
    en: 'Audit & Diagnose',
    kn: 'ಅಪಾಯ ಮತ್ತು ಕೊರತೆ ಪರಿಶೀಲಿಸಿ',
    hi: 'जोखिम और कमी की जाँच करें',
  },
  step3Title: {
    en: 'Interactive Studio',
    kn: 'ಸಂವಾದಾತ್ಮಕ ಸ್ಟುಡಿಯೋ',
    hi: 'इंटरैक्टिव स्टूडियो',
  },
  privacyTitle: {
    en: 'Citizen Privacy & Ethical Safeguards',
    kn: 'ನಾಗರಿಕ ಗೌಪ್ಯತೆ ಮತ್ತು ನೈತಿಕ ರಕ್ಷಣೆ',
    hi: 'नागरिक गोपनीयता और नैतिक सुरक्षा',
  },
  getStartedNow: {
    en: 'Get Started Now',
    kn: 'ಈಗಲೇ ಪ್ರಾರಂಭಿಸಿ',
    hi: 'अभी शुरू करें',
  },
  signInGetStarted: {
    en: 'Sign In to Get Started',
    kn: 'ಪ್ರಾರಂಭಿಸಲು ಸೈನ್ ಇನ್ ಮಾಡಿ',
    hi: 'शुरू करने के लिए साइन इन करें',
  },
  // Auth page
  authSignInTitle: {
    en: 'Sign In to LEXORA',
    kn: 'ಲೆಕ್ಸೋರಾಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ',
    hi: 'लेक्सोरा में साइन इन करें',
  },
  authRegisterTitle: {
    en: 'Create Citizen Account',
    kn: 'ನಾಗರಿಕ ಖಾತೆ ರಚಿಸಿ',
    hi: 'नागरिक खाता बनाएँ',
  },
  authDemoOption: {
    en: 'Option 1 • Instant Evaluation',
    kn: 'ಆಯ್ಕೆ 1 • ತಕ್ಷಣದ ಮೌಲ್ಯಮಾಪನ',
    hi: 'विकल्प 1 • त्वरित मूल्यांकन',
  },
  authDemoBtn: {
    en: 'Demo Account',
    kn: 'ಡೆಮೊ ಖಾತೆ',
    hi: 'डेमो खाता',
  },
  authSignInOption: {
    en: 'Option 2 • Sign In Account',
    kn: 'ಆಯ್ಕೆ 2 • ಖಾತೆಗೆ ಸೈನ್ ಇನ್',
    hi: 'विकल्प 2 • खाते में साइन इन',
  },
  authRegisterOption: {
    en: 'Option 2 • Register New Account',
    kn: 'ಆಯ್ಕೆ 2 • ಹೊಸ ಖಾತೆ ನೋಂದಣಿ',
    hi: 'विकल्प 2 • नया खाता पंजीकृत करें',
  },
  authSignInBtn: {
    en: 'Sign In Account',
    kn: 'ಸೈನ್ ಇನ್ ಮಾಡಿ',
    hi: 'साइन इन करें',
  },
  authCreateBtn: {
    en: 'Create Account',
    kn: 'ಖಾತೆ ರಚಿಸಿ',
    hi: 'खाता बनाएँ',
  },
  // Dashboard
  dashEyebrow: {
    en: 'Citizen Intelligence Center',
    kn: 'ನಾಗರಿಕ ಕಾನೂನು ಕೇಂದ್ರ',
    hi: 'नागरिक कानूनी केंद्र',
  },
  dashWelcome: {
    en: 'Welcome',
    kn: 'ಸ್ವಾಗತ',
    hi: 'स्वागत है',
  },
  dashSubtitle: {
    en: 'Review your legal documents, track identified contractual risks, and access multilingual AI studio guidance.',
    kn: 'ನಿಮ್ಮ ಕಾನೂನು ದಾಖಲೆಗಳನ್ನು ಪರಿಶೀಲಿಸಿ, ಒಪ್ಪಂದದ ಅಪಾಯಗಳನ್ನು ಗುರುತಿಸಿ ಮತ್ತು ಬಹುಭಾಷಾ ಎಐ ಮಾರ್ಗದರ್ಶನ ಪಡೆಯಿರಿ.',
    hi: 'अपने कानूनी दस्तावेज़ों की समीक्षा करें, अनुबंध जोखिमों को ट्रैक करें और बहुभाषी एआई मार्गदर्शन प्राप्त करें।',
  },
  dashUploadNew: {
    en: 'Upload New Document',
    kn: 'ಹೊಸ ದಾಖಲೆ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    hi: 'नया दस्तावेज़ अपलोड करें',
  },
  dashTotalDocs: {
    en: 'Total Documents',
    kn: 'ಒಟ್ಟು ದಾಖಲೆಗಳು',
    hi: 'कुल दस्तावेज़',
  },
  dashAnalyzed: {
    en: 'Analyzed & Verified',
    kn: 'ವಿಶ್ಲೇಷಿಸಿದ ದಾಖಲೆಗಳು',
    hi: 'विश्लेषित और सत्यापित',
  },
  dashRecentDocs: {
    en: 'Recent Legal Documents',
    kn: 'ಇತ್ತೀಚಿನ ಕಾನೂನು ದಾಖಲೆಗಳು',
    hi: 'हालिया कानूनी दस्तावेज़',
  },
  dashSearchPlaceholder: {
    en: 'Search documents or categories...',
    kn: 'ದಾಖಲೆಗಳು ಅಥವಾ ವರ್ಗಗಳನ್ನು ಹುಡುಕಿ...',
    hi: 'दस्तावेज़ या श्रेणी खोजें...',
  },
  // Upload page
  uploadTitle: {
    en: 'Upload Citizen Legal Document',
    kn: 'ಕಾನೂನು ದಾಖಲೆ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    hi: 'कानूनी दस्तावेज़ अपलोड करें',
  },
  uploadSubtitle: {
    en: 'Submit any contract, lease, bond, or legal notice to receive plain-language simplification, risk auditing, and missing clause diagnosis.',
    kn: 'ಸರಳ ಭಾಷಾ ವಿವರಣೆ, ಅಪಾಯ ಪರಿಶೀಲನೆ ಮತ್ತು ಕಾಣೆಯಾದ ಷರತ್ತುಗಳ ಪತ್ತೆಗಾಗಿ ಯಾವುದೇ ಒಪ್ಪಂದವನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.',
    hi: 'सरल भाषा स्पष्टीकरण, जोखिम ऑडिट और लापता खंड की जाँच के लिए कोई भी अनुबंध या कानूनी नोटिस अपलोड करें।',
  },
  uploadDropPrompt: {
    en: 'Drag and drop your legal document here',
    kn: 'ನಿಮ್ಮ ಕಾನೂನು ದಾಖಲೆಯನ್ನು ಇಲ್ಲಿ ಎಳೆದು ಬಿಡಿ',
    hi: 'अपना कानूनी दस्तावेज़ यहाँ खींचें और छोड़ें',
  },
  uploadProceed: {
    en: 'Proceed to Document Studio',
    kn: 'ಡಾಕ್ಯುಮೆಂಟ್ ಸ್ಟುಡಿಯೋಗೆ ಮುಂದುವರಿಯಿರಿ',
    hi: 'दस्तावेज़ स्टूडियो पर जाएँ',
  },
  // Studio tabs & actions
  tabOverview: {
    en: 'Overview',
    kn: 'ಸಾರಾಂಶ',
    hi: 'सारांश',
  },
  tabObligations: {
    en: 'Obligations',
    kn: 'ಬಾಧ್ಯತೆಗಳು',
    hi: 'दायित्व',
  },
  tabRisks: {
    en: 'Risks',
    kn: 'ಅಪಾಯಗಳು',
    hi: 'जोखिम',
  },
  tabMissing: {
    en: 'Missing',
    kn: 'ಕಾಣೆಯಾದವು',
    hi: 'लापता खंड',
  },
  tabUnclear: {
    en: 'Confusing Legalese',
    kn: 'ಗೊಂದಲಮಯ ಪದಗಳು',
    hi: 'अस्पष्ट शब्दावली',
  },
  tabChat: {
    en: 'AI Guidance',
    kn: 'ಎಐ ಮಾರ್ಗದರ್ಶನ',
    hi: 'एआई मार्गदर्शन',
  },
  frequentQuestionsTitle: {
    en: 'Frequently Asked Questions (Click to Ask)',
    kn: 'ಸಾಮಾನ್ಯವಾಗಿ ಕೇಳಲಾಗುವ ಪ್ರಶ್ನೆಗಳು (ಕೇಳಲು ಕ್ಲಿಕ್ ಮಾಡಿ)',
    hi: 'अक्सर पूछे जाने वाले प्रश्न (पूछने के लिए क्लिक करें)',
  },
  quickPromptsLabel: {
    en: 'Quick Sample Questions:',
    kn: 'ತ್ವರಿತ ಮಾದರಿ ಪ್ರಶ್ನೆಗಳು:',
    hi: 'त्वरित नमूना प्रश्न:',
  },
  plainLanguageTitle: {
    en: 'Plain-Language Explanation',
    kn: 'ಸರಳ ಭಾಷಾ ವಿವರಣೆ',
    hi: 'सरल भाषा में व्याख्या',
  },
  reAnalyze: {
    en: 'Re-Analyze',
    kn: 'ಮರು-ವಿಶ್ಲೇಷಿಸಿ',
    hi: 'पुनः विश्लेषण',
  },
  viewPassage: {
    en: 'View Passage',
    kn: 'ಭಾಗವನ್ನು ನೋಡಿ',
    hi: 'अनुच्छेद देखें',
  },
  originalPassageHeader: {
    en: 'Original Contract Passage',
    kn: 'ಮೂಲ ಒಪ್ಪಂದದ ಪಠ್ಯ',
    hi: 'मूल अनुबंध पाठ',
  },
  riskCenterTitle: {
    en: 'Risk Detection Center',
    kn: 'ಅಪಾಯ ಪತ್ತೆ ಕೇಂದ್ರ',
    hi: 'जोखिम पहचान केंद्र',
  },
  missingClausesTitle: {
    en: 'Missing-Clause Diagnostic',
    kn: 'ಕಾಣೆಯಾದ ಷರತ್ತುಗಳ ಪರಿಶೀಲನೆ',
    hi: 'लापता खंड निदान',
  },
  reportTitle: {
    en: 'Executive Contract Analysis',
    kn: 'ಕಾರ್ಯನಿರ್ವಾಹಕ ಒಪ್ಪಂದ ವಿಶ್ಲೇಷಣೆ',
    hi: 'कार्यकारी अनुबंध विश्लेषण',
  },
  backToStudio: {
    en: 'Back to Split-Screen Studio',
    kn: 'ಸ್ಟುಡಿಯೋಗೆ ಹಿಂತಿರುಗಿ',
    hi: 'स्टूडियो पर वापस जाएँ',
  },
  disclaimer: {
    en: 'Educational citizen information only. Not formal legal advice.',
    kn: 'ಶೈಕ್ಷಣಿಕ ನಾಗರಿಕ ಮಾಹಿತಿಗಾಗಿ ಮಾತ್ರ. ಅಧಿಕೃತ ಕಾನೂನು ಸಲಹೆಯಲ್ಲ.',
    hi: 'केवल शैक्षिक नागरिक सूचना के लिए। औपचारिक कानूनी सलाह नहीं।',
  },
  // Chat / AI Guidance UI
  chatTitle: {
    en: 'Ask LEXORA About This Document',
    kn: 'ಈ ದಾಖಲೆಯ ಬಗ್ಗೆ ಲೆಕ್ಸೋರಾವನ್ನು ಕೇಳಿ',
    hi: 'इस दस्तावेज़ के बारे में लेक्सोरा से पूछें',
  },
  chatSubtitle: {
    en: 'Ask any question in English, Kannada, or Hindi. Every answer is strictly grounded in this document with clause citations.',
    kn: 'ಇಂಗ್ಲಿಷ್, ಕನ್ನಡ ಅಥವಾ ಹಿಂದಿಯಲ್ಲಿ ಯಾವುದೇ ಪ್ರಶ್ನೆ ಕೇಳಿ. ಪ್ರತಿಯೊಂದು ಉತ್ತರವೂ ದಾಖಲೆಯ ಷರತ್ತುಗಳ ಸಾಕ್ಷ್ಯದೊಂದಿಗೆ ಬರುತ್ತದೆ.',
    hi: 'अंग्रेजी, कन्नड़ या हिंदी में कोई भी प्रश्न पूछें। हर उत्तर इस दस्तावेज़ के अनुच्छेद प्रमाण के साथ दिया जाता है।',
  },
  chatUserLabel: {
    en: 'You',
    kn: 'ನೀವು',
    hi: 'आप',
  },
  chatAssistantLabel: {
    en: 'LEXORA Companion',
    kn: 'ಲೆಕ್ಸೋರಾ ಸಹಾಯಕ',
    hi: 'लेक्सोरा साथी',
  },
  chatCitationsLabel: {
    en: 'Supporting Document Citations:',
    kn: 'ಪೂರಕ ದಾಖಲೆ ಉಲ್ಲೇಖಗಳು:',
    hi: 'सहायक दस्तावेज़ प्रमाण:',
  },
  chatAskBtn: {
    en: 'Ask',
    kn: 'ಕೇಳಿ',
    hi: 'पूछें',
  },
  chatThinkingBtn: {
    en: 'Thinking...',
    kn: 'ವಿಶ್ಲೇಷಿಸುತ್ತಿದೆ...',
    hi: 'सोच रहा है...',
  },
  pageLabel: {
    en: 'Page',
    kn: 'ಪುಟ',
    hi: 'पृष्ठ',
  },
  // Studio labels
  studioRiskProfile: {
    en: 'Risk Profile',
    kn: 'ಅಪಾಯದ ಮಟ್ಟ',
    hi: 'जोखिम स्तर',
  },
  studioAuditing: {
    en: 'Auditing...',
    kn: 'ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...',
    hi: 'जाँच हो रही है...',
  },
  studioClausesExtracted: {
    en: 'Clauses Extracted',
    kn: 'ವಿಂಗಡಿಸಿದ ಷರತ್ತುಗಳು',
    hi: 'निकाले गए खंड',
  },
  studioSearchPlaceholder: {
    en: 'Search raw contract text...',
    kn: 'ಒಪ್ಪಂದದ ಪಠ್ಯದಲ್ಲಿ ಹುಡುಕಿ...',
    hi: 'मूल अनुबंध पाठ में खोजें...',
  },
  studioSuggestedQuestions: {
    en: 'Suggested Questions for Citizen Review',
    kn: 'ಪರಿಶೀಲನೆಗಾಗಿ ಸೂಚಿಸಲಾದ ಪ್ರಶ್ನೆಗಳು',
    hi: 'नागरिक समीक्षा के लिए सुझाए गए प्रश्न',
  },
  studioObligationsTitle: {
    en: 'Contractual Obligations & Deadlines',
    kn: 'ಒಪ್ಪಂದದ ಬಾಧ್ಯತೆಗಳು ಮತ್ತು ಗಡುವುಗಳು',
    hi: 'अनुबंध संबंधी दायित्व और समय-सीमाएँ',
  },
  studioConsequenceDefault: {
    en: 'Consequence of Default:',
    kn: 'ಉಲ್ಲಂಘನೆಯ ಪರಿಣಾಮ:',
    hi: 'चूक का परिणाम:',
  },
  studioPartyRightsTitle: {
    en: 'Explicit Party Rights',
    kn: 'ಪಕ್ಷಗಳ ಸ್ಪಷ್ಟ ಹಕ್ಕುಗಳು',
    hi: 'पक्षों के स्पष्ट अधिकार',
  },
  studioCondition: {
    en: 'Condition:',
    kn: 'ಷರತ್ತು:',
    hi: 'शर्त:',
  },
  studioOpenRiskCenter: {
    en: 'Open Full Risk Center',
    kn: 'ಪೂರ್ಣ ಅಪಾಯ ಕೇಂದ್ರ ತೆರೆಯಿರಿ',
    hi: 'पूर्ण जोखिम केंद्र खोलें',
  },
  studioLegalRationale: {
    en: 'Legal Rationale:',
    kn: 'ಕಾನೂನು ತರ್ಕ:',
    hi: 'कानूनी आधार:',
  },
  studioQuestionsToAsk: {
    en: 'Questions to ask a lawyer or landlord/employer:',
    kn: 'ವಕೀಲರು ಅಥವಾ ಮನೆಮಾಲೀಕರು/ಉದ್ಯೋಗದಾತರನ್ನು ಕೇಳಬೇಕಾದ ಪ್ರಶ್ನೆಗಳು:',
    hi: 'वकील या मकान मालिक/नियोक्ता से पूछने योग्य प्रश्न:',
  },
  studioOpenChecklist: {
    en: 'Open Checklist View',
    kn: 'ಪರಿಶೀಲನಾ ಪಟ್ಟಿ ತೆರೆಯಿರಿ',
    hi: 'चेकलिस्ट दृश्य खोलें',
  },
  studioRecommendedLanguage: {
    en: 'Recommended Protective Language to Insert:',
    kn: 'ಸೇರಿಸಲು ಶಿಫಾರಸು ಮಾಡಲಾದ ರಕ್ಷಣಾ ಷರತ್ತು:',
    hi: 'शामिल करने के लिए अनुशंसित सुरक्षात्मक भाषा:',
  },
  studioUnclearHeader: {
    en: 'Detected ambiguous or one-sided legal terminology in this agreement',
    kn: 'ಈ ಒಪ್ಪಂದದಲ್ಲಿ ಪತ್ತೆಯಾದ ಅಸ್ಪಷ್ಟ ಅಥವಾ ಏಕಪಕ್ಷೀಯ ಕಾನೂನು ಪದಗಳು',
    hi: 'इस अनुबंध में पाई गई अस्पष्ट या एकतरफा कानूनी शब्दावली',
  },
  studioUnclearNone: {
    en: 'No severe ambiguous phrases detected.',
    kn: 'ಯಾವುದೇ ಗಂಭೀರ ಅಸ್ಪಷ್ಟ ಪದಗಳು ಕಂಡುಬಂದಿಲ್ಲ.',
    hi: 'कोई गंभीर अस्पष्ट वाक्यांश नहीं मिला।',
  },
  // Dashboard & Upload & Auth & Subpages
  dashRegionalLangs: {
    en: 'Regional Languages',
    kn: 'ಪ್ರಾದೇಶಿಕ ಭಾಷೆಗಳು',
    hi: 'क्षेत्रीय भाषाएँ',
  },
  dashActiveCount: {
    en: '3 Active',
    kn: '3 ಸಕ್ರಿಯ',
    hi: '3 सक्रिय',
  },
  dashDataIsolation: {
    en: 'Data Isolation',
    kn: 'ಡೇಟಾ ಸುರಕ್ಷತೆ',
    hi: 'डेटा अलगाव',
  },
  dashEncryptedStorage: {
    en: 'Encrypted local storage',
    kn: 'ಸುರಕ್ಷಿತ ಸ್ಥಳೀಯ ಸಂಗ್ರಹಣೆ',
    hi: 'सुरक्षित स्थानीय संग्रहण',
  },
  dashActiveArchive: {
    en: 'Active citizen archive',
    kn: 'ಸಕ್ರಿಯ ನಾಗರಿಕ ದಾಖಲೆಗಳು',
    hi: 'सक्रिय नागरिक संग्रह',
  },
  dashAuditBriefs: {
    en: 'Audit briefs available',
    kn: 'ಪರಿಶೀಲನಾ ವರದಿಗಳು ಲಭ್ಯ',
    hi: 'ऑडिट रिपोर्ट उपलब्ध',
  },
  dashTestSamplesTitle: {
    en: 'Test Synthetic Demonstration Documents',
    kn: 'ಮಾದರಿ ಕಾನೂನು ದಾಖಲೆಗಳನ್ನು ಪರೀಕ್ಷಿಸಿ',
    hi: 'नमूना कानूनी दस्तावेज़ों का परीक्षण करें',
  },
  dashTestSamplesDesc: {
    en: 'Instantly load real-world contracts containing tricky clauses, harsh penalties, or missing protections.',
    kn: 'ಕಠಿಣ ಷರತ್ತುಗಳು, ದಂಡಗಳು ಅಥವಾ ಕಾಣೆಯಾದ ರಕ್ಷಣೆಗಳನ್ನು ಹೊಂದಿರುವ ನೈಜ ಮಾದರಿ ಒಪ್ಪಂದಗಳನ್ನು ತಕ್ಷಣ ಲೋಡ್ ಮಾಡಿ.',
    hi: 'कठोर शर्तों, भारी जुर्माने या लापता सुरक्षाओं वाले वास्तविक नमूना अनुबंध तुरंत लोड करें।',
  },
  dashSampleRental: {
    en: 'Rental Lease',
    kn: 'ಬಾಡಿಗೆ ಒಪ್ಪಂದ',
    hi: 'किराया अनुबंध',
  },
  dashSampleEmployment: {
    en: 'Employment Bond',
    kn: 'ಉದ್ಯೋಗ ಬಾಂಡ್',
    hi: 'रोजगार बॉन्ड',
  },
  dashSampleNda: {
    en: 'Mutual NDA',
    kn: 'ಪರಸ್ಪರ NDA',
    hi: 'पारस्परिक NDA',
  },
  dashNoDocs: {
    en: 'No Documents Found',
    kn: 'ಯಾವುದೇ ದಾಖಲೆಗಳು ಕಂಡುಬಂದಿಲ್ಲ',
    hi: 'कोई दस्तावेज़ नहीं मिला',
  },
  dashBtnStudio: {
    en: 'Studio',
    kn: 'ಸ್ಟುಡಿಯೋ',
    hi: 'स्टूडियो',
  },
  uploadEyebrow: {
    en: 'Document Workspace',
    kn: 'ದಾಖಲೆ ಕಾರ್ಯಕ್ಷೇತ್ರ',
    hi: 'दस्तावेज़ कार्यक्षेत्र',
  },
  uploadBrowseHint: {
    en: 'or browse files from your computer (PDF, Word DOCX, TXT, PNG, JPG up to 25MB)',
    kn: 'ಅಥವಾ ನಿಮ್ಮ ಕಂಪ್ಯೂಟರ್‌ನಿಂದ ಫೈಲ್ ಆಯ್ಕೆಮಾಡಿ (PDF, DOCX, TXT, PNG, JPG — 25MB ವರೆಗೆ)',
    hi: 'या अपने कंप्यूटर से फ़ाइल चुनें (PDF, DOCX, TXT, PNG, JPG — 25MB तक)',
  },
  uploadCatLabel: {
    en: 'Document Category (Optional)',
    kn: 'ದಾಖಲೆಯ ವರ್ಗ (ಐಚ್ಛಿಕ)',
    hi: 'दस्तावेज़ श्रेणी (वैकल्पिक)',
  },
  uploadCatAuto: {
    en: 'Auto-Detect via AI',
    kn: 'AI ಮೂಲಕ ಸ್ವಯಂ-ಗುರುತಿಸಿ',
    hi: 'AI द्वारा स्वतः पहचानें',
  },
  uploadProcessing: {
    en: 'Processing Document...',
    kn: 'ದಾಖಲೆಯನ್ನು ಸಂಸ್ಕರಿಸಲಾಗುತ್ತಿದೆ...',
    hi: 'दस्तावेज़ संसाधित हो रहा है...',
  },
  // Risks, Missing Clauses, Reports
  filterSeverity: {
    en: 'Filter Severity:',
    kn: 'ತೀವ್ರತೆ ಫಿಲ್ಟರ್:',
    hi: 'गंभीरता फ़िल्टर:',
  },
  riskExcerptLabel: {
    en: 'Original Document Clause Excerpt:',
    kn: 'ಮೂಲ ದಾಖಲೆಯ ಷರತ್ತು ಭಾಗ:',
    hi: 'मूल दस्तावेज़ खंड उद्धरण:',
  },
  riskImpactLabel: {
    en: 'Citizen Impact & Plain-Language Explanation:',
    kn: 'ನಾಗರಿಕರ ಮೇಲಿನ ಪರಿಣಾಮ ಮತ್ತು ಸರಳ ವಿವರಣೆ:',
    hi: 'नागरिक प्रभाव और सरल भाषा में व्याख्या:',
  },
  riskReasonLabel: {
    en: 'Reason for Identifying This Risk:',
    kn: 'ಈ ಅಪಾಯವನ್ನು ಗುರುತಿಸಲು ಕಾರಣ:',
    hi: 'इस जोखिम की पहचान का कारण:',
  },
  riskQuestionsLabel: {
    en: 'Suggested Questions for Lawyer or Counterparty:',
    kn: 'ವಕೀಲರು ಅಥವಾ ಎದುರು ಪಕ್ಷವನ್ನು ಕೇಳಬೇಕಾದ ಪ್ರಶ್ನೆಗಳು:',
    hi: 'वकील या दूसरे पक्ष से पूछने योग्य प्रश्न:',
  },
  missingWhyLabel: {
    en: 'Why You Need This Protection:',
    kn: 'ಈ ರಕ್ಷಣೆ ನಿಮಗೆ ಏಕೆ ಬೇಕು:',
    hi: 'आपको यह सुरक्षा क्यों चाहिए:',
  },
  missingInsertLabel: {
    en: 'Recommended Standard Clause to Insert:',
    kn: 'ಸೇರಿಸಲು ಶಿಫಾರಸು ಮಾಡಲಾದ ಪ್ರಮಾಣಿತ ಷರತ್ತು:',
    hi: 'शामिल करने के लिए अनुशंसित मानक खंड:',
  },
  copyClauseBtn: {
    en: 'Copy Clause',
    kn: 'ಷರತ್ತು ನಕಲಿಸಿ',
    hi: 'खंड कॉपी करें',
  },
  copiedLabel: {
    en: 'Copied!',
    kn: 'ನಕಲಿಸಲಾಗಿದೆ!',
    hi: 'कॉपी हो गया!',
  },
  printViewBtn: {
    en: 'Print View',
    kn: 'ಮುದ್ರಣ ನೋಟ',
    hi: 'प्रिंट दृश्य',
  },
  // Footer
  footerDescription: {
    en: 'An advanced AI legal companion crafted for ordinary citizens. Transforming dense legal jargon into transparent plain-language explanations, detecting hidden contractual risks, uncovering missing statutory safeguards, and bridging regional linguistic barriers in English, Kannada, and Hindi.',
    kn: 'ಸಾಮಾನ್ಯ ನಾಗರಿಕರಿಗಾಗಿ ರೂಪಿಸಲಾದ ಸುಧಾರಿತ ಎಐ ಕಾನೂನು ಸಹಾಯಕ. ಸಂಕೀರ್ಣ ಕಾನೂನು ಭಾಷೆಯನ್ನು ಸರಳ ವಿವರಣೆಯಾಗಿ ಪರಿವರ್ತಿಸಿ, ಅಡಗಿರುವ ಅಪಾಯಗಳನ್ನು ಪತ್ತೆಹಚ್ಚಿ, ಇಂಗ್ಲಿಷ್, ಕನ್ನಡ ಮತ್ತು ಹಿಂದಿಯಲ್ಲಿ ಸ್ಪಷ್ಟತೆ ಒದಗಿಸುತ್ತದೆ.',
    hi: 'आम नागरिकों के लिए बनाया गया उन्नत एआई कानूनी साथी। जटिल कानूनी शब्दावली को सरल भाषा में बदलकर छिपे जोखिमों की पहचान करता है और अंग्रेजी, कन्नड़ व हिंदी में मार्गदर्शन प्रदान करता है।',
  },
  footerCapabilities: {
    en: 'Capabilities',
    kn: 'ಸಾಮರ್ಥ್ಯಗಳು',
    hi: 'क्षमताएँ',
  },
  footerCapSimplifier: {
    en: 'Document Simplifier',
    kn: 'ದಾಖಲೆ ಸರಳೀಕರಣ',
    hi: 'दस्तावेज़ सरलीकरण',
  },
  footerCapRisk: {
    en: 'Risk Detection Studio',
    kn: 'ಅಪಾಯ ಪತ್ತೆ ಸ್ಟುಡಿಯೋ',
    hi: 'जोखिम पहचान स्टूडियो',
  },
  footerCapMissing: {
    en: 'Missing-Clause Checker',
    kn: 'ಕಾಣೆಯಾದ ಷರತ್ತು ಪರಿಶೀಲನೆ',
    hi: 'लापता खंड जाँचकर्ता',
  },
  footerCapAssistant: {
    en: 'Multilingual RAG Assistant',
    kn: 'ಬಹುಭಾಷಾ ಎಐ ಸಹಾಯಕ',
    hi: 'बहुभाषी एआई सहायक',
  },
  footerCapBriefs: {
    en: 'Downloadable Legal Briefs',
    kn: 'ಡೌನ್‌ಲೋಡ್ ಮಾಡಬಹುದಾದ ವರದಿಗಳು',
    hi: 'डाउनलोड करने योग्य रिपोर्ट',
  },
  footerTrust: {
    en: 'Citizen Trust',
    kn: 'ನಾಗರಿಕ ವಿಶ್ವಾಸ',
    hi: 'नागरिक विश्वास',
  },
  footerTrust1: {
    en: 'Zero permanent document storage without user consent. Complete user data isolation.',
    kn: 'ಬಳಕೆದಾರರ ಅನುಮತಿಯಿಲ್ಲದೆ ಶಾಶ್ವತ ಸಂಗ್ರಹಣೆ ಇಲ್ಲ. ಸಂಪೂರ್ಣ ವೈಯಕ್ತಿಕ ಡೇಟಾ ಸುರಕ್ಷತೆ.',
    hi: 'उपयोगकर्ता की सहमति के बिना स्थायी संग्रहण नहीं। पूर्ण डेटा गोपनीयता।',
  },
  footerTrust2: {
    en: 'Evidence-grounded citations. No hallucinated legal clauses or statutes.',
    kn: 'ದಾಖಲೆ ಆಧಾರಿತ ಸಾಕ್ಷ್ಯ ಉಲ್ಲೇಖಗಳು. ಯಾವುದೇ ಕಲ್ಪಿತ ಕಾನೂನು ಷರತ್ತುಗಳಿಲ್ಲ.',
    hi: 'प्रमाण-आधारित उद्धरण। कोई काल्पनिक कानूनी खंड नहीं।',
  },
  footerTrust3: {
    en: 'Multilingual equality across English, Kannada (ಕನ್ನಡ), and Hindi (हिन्दी).',
    kn: 'ಇಂಗ್ಲಿಷ್, ಕನ್ನಡ ಮತ್ತು ಹಿಂದಿ ಭಾಷೆಗಳಲ್ಲಿ ಸಮಾನ ಕಾನೂನು ಸ್ಪಷ್ಟತೆ.',
    hi: 'अंग्रेजी, कन्नड़ और हिंदी में समान कानूनी स्पष्टता।',
  },
  footerSafetyTitle: {
    en: 'LEGAL SAFETY NOTICE & DISCLAIMER:',
    kn: 'ಕಾನೂನು ಸುರಕ್ಷತಾ ಸೂಚನೆ ಮತ್ತು ಹಕ್ಕುತ್ಯಾಗ:',
    hi: 'कानूनी सुरक्षा सूचना एवं अस्वीकरण:',
  },
  footerSafetyBody: {
    en: 'LEXORA does not provide formal legal advice, establish attorney-client privilege, or make determinations on the statutory validity or invalidity of any agreement. Findings represent potential contractual risks requiring professional review. Citizens are strongly encouraged to consult an authorized legal advocate or bar-certified attorney before signing or executing legally binding instruments.',
    kn: 'ಲೆಕ್ಸೋರಾ ಅಧಿಕೃತ ಕಾನೂನು ಸಲಹೆಯನ್ನು ನೀಡುವುದಿಲ್ಲ ಅಥವಾ ವಕೀಲ-ಕಕ್ಷಿದಾರ ಸಂಬಂಧವನ್ನು ಸ್ಥಾಪಿಸುವುದಿಲ್ಲ. ಇಲ್ಲಿನ ಅಂಶಗಳು ವೃತ್ತಿಪರ ಪರಿಶೀಲನೆಗೆ ಒಳಪಡುವ ಸಂಭಾವ್ಯ ಒಪ್ಪಂದದ ಅಪಾಯಗಳನ್ನು ಸೂಚಿಸುತ್ತವೆ. ಯಾವುದೇ ಕಾನೂನು ಒಪ್ಪಂದಕ್ಕೆ ಸಹಿ ಮಾಡುವ ಮೊದಲು ದಯವಿಟ್ಟು ಅಧಿಕೃತ ವಕೀಲರನ್ನು ಸಂಪರ್ಕಿಸಿ.',
    hi: 'लेक्सोरा औपचारिक कानूनी सलाह प्रदान नहीं करता है और न ही वकील-मुवक्किल संबंध बनाता है। ये निष्कर्ष संभावित अनुबंध जोखिमों को दर्शाते हैं जिनके लिए पेशेवर समीक्षा आवश्यक है। किसी भी कानूनी दस्तावेज़ पर हस्ताक्षर करने से पहले अधिकृत अधिवक्ता से परामर्श अवश्य लें।',
  },
  footerCopyright: {
    en: 'Built for Citizen Legal Empowerment.',
    kn: 'ನಾಗರಿಕ ಕಾನೂನು ಸಬಲೀಕರಣಕ್ಕಾಗಿ ನಿರ್ಮಿಸಲಾಗಿದೆ.',
    hi: 'नागरिक कानूनी सशक्तिकरण के लिए निर्मित।',
  },
  footerTaglineBottom: {
    en: 'Empowering Citizens Through Document Intelligence',
    kn: 'ದಾಖಲೆ ಬುದ್ಧಿಮತ್ತೆಯ ಮೂಲಕ ನಾಗರಿಕರ ಸಬಲೀಕರಣ',
    hi: 'दस्तावेज़ बुद्धिमत्ता के माध्यम से नागरिकों का सशक्तिकरण',
  },
  // Voice Agent & Studio Speech Controls
  voiceAgentName: {
    en: 'LEXORA Voice Agent',
    kn: 'ಲೆಕ್ಸೋರಾ ಧ್ವನಿ ಸಹಾಯಕ',
    hi: 'लेक्सोरा वॉइस एजेंट',
  },
  voiceAgentBadge: {
    en: 'Hands-Free Citizen Guide',
    kn: 'ಧ್ವನಿ ಆಧಾರಿತ ನಾಗರಿಕ ಮಾರ್ಗದರ್ಶಿ',
    hi: 'हैंड्स-फ्री नागरिक मार्गदर्शक',
  },
  voiceFloatingBtn: {
    en: 'Voice Agent',
    kn: 'ಧ್ವನಿ ಸಹಾಯಕ',
    hi: 'वॉइस एजेंट',
  },
  voiceListening: {
    en: 'Listening...',
    kn: 'ಕೇಳಿಸಿಕೊಳ್ಳುತ್ತಿದೆ...',
    hi: 'सुन रहा हूँ...',
  },
  voiceSpeaking: {
    en: 'Speaking...',
    kn: 'ಮಾತನಾಡುತ್ತಿದೆ...',
    hi: 'बोल रहा हूँ...',
  },
  voiceThinking: {
    en: 'Thinking...',
    kn: 'ಆಲೋಚಿಸುತ್ತಿದೆ...',
    hi: 'सोच रहा हूँ...',
  },
  voicePreparingAnswer: {
    en: 'Finding the simplest answer for you...',
    kn: 'ನಿಮಗಾಗಿ ಸರಳ ಉತ್ತರವನ್ನು ಸಿದ್ಧಪಡಿಸುತ್ತಿದೆ...',
    hi: 'आपके लिए सबसे आसान जवाब तैयार कर रहा हूँ...',
  },
  voiceReady: {
    en: 'Tap Mic & Ask Anything',
    kn: 'ಮೈಕ್ ಒತ್ತಿ ಪ್ರಶ್ನೆ ಕೇಳಿ',
    hi: 'माइक दबाएँ और पूछें',
  },
  voiceModeContract: {
    en: 'Contract Voice Mode',
    kn: 'ಒಪ್ಪಂದ ಧ್ವನಿ ಮೋಡ್',
    hi: 'अनुबंध वॉइस मोड',
  },
  voiceModeGuide: {
    en: 'Citizen Portal Guide',
    kn: 'ನಾಗರಿಕ ಪೋರ್ಟಲ್ ಮಾರ್ಗದರ್ಶಿ',
    hi: 'नागरिक पोर्टल गाइड',
  },
  voiceHandsFreeOn: {
    en: 'Auto-Listen: ON',
    kn: 'ಸ್ವಯಂ-ಆಲಿಸುವಿಕೆ: ಆನ್',
    hi: 'ऑटो-सुनना: चालू',
  },
  voiceHandsFreeOff: {
    en: 'Auto-Listen: OFF',
    kn: 'ಸ್ವಯಂ-ಆಲಿಸುವಿಕೆ: ಆಫ್',
    hi: 'ऑटो-सुनना: बंद',
  },
  voiceSpeakRepliesOn: {
    en: 'Voice Reply: ON',
    kn: 'ಧ್ವನಿ ಉತ್ತರ: ಆನ್',
    hi: 'वॉइस उत्तर: चालू',
  },
  voiceSpeakRepliesOff: {
    en: 'Voice Reply: OFF',
    kn: 'ಧ್ವನಿ ಉತ್ತರ: ಆಫ್',
    hi: 'वॉइस उत्तर: बंद',
  },
  voiceListenBtn: {
    en: 'Listen',
    kn: 'ಕೇಳಿ',
    hi: 'सुनें',
  },
  voiceStopBtn: {
    en: 'Stop Voice',
    kn: 'ಧ್ವನಿ ನಿಲ್ಲಿಸಿ',
    hi: 'आवाज़ रोकें',
  },
  voiceSpeakQuestionBtn: {
    en: 'Speak',
    kn: 'ಮಾತನಾಡಿ',
    hi: 'बोलें',
  },
  voiceReadSummary: {
    en: 'Read Summary',
    kn: 'ಸಾರಾಂಶ ಓದಿ',
    hi: 'सारांश सुनें',
  },
  voiceReadRisks: {
    en: 'Read Top Risks',
    kn: 'ಪ್ರಮುಖ ಅಪಾಯಗಳು',
    hi: 'मुख्य जोखिम सुनें',
  },
  voiceReadMissing: {
    en: 'Missing Clauses',
    kn: 'ಕಾಣೆಯಾದ ಷರತ್ತುಗಳು',
    hi: 'लापता खंड सुनें',
  },
  voiceGuideCap: {
    en: 'What can LEXORA do?',
    kn: 'ಲೆಕ್ಸೋರಾ ಏನು ಮಾಡುತ್ತದೆ?',
    hi: 'लेक्सोरा क्या कर सकता है?',
  },
  voiceOpenSample: {
    en: 'Try Rental Sample',
    kn: 'ಮಾದರಿ ಬಾಡಿಗೆ ಒಪ್ಪಂದ',
    hi: 'किराया नमूना खोलें',
  },
  voiceOpenDashboard: {
    en: 'My Documents',
    kn: 'ನನ್ನ ದಾಖಲೆಗಳು',
    hi: 'मेरे दस्तावेज़',
  },
  voiceUploadGuide: {
    en: 'Upload Contract',
    kn: 'ದಾಖಲೆ ಅಪ್‌ಲೋಡ್',
    hi: 'दस्तावेज़ अपलोड करें',
  },
  voiceInputPlaceholder: {
    en: 'Speak above or type a question/command...',
    kn: 'ಮೇಲೆ ಮಾತನಾಡಿ ಅಥವಾ ಪ್ರಶ್ನೆ ಟೈಪ್ ಮಾಡಿ...',
    hi: 'ऊपर बोलें या प्रश्न/कमांड टाइप करें...',
  },
  voiceCommandHint: {
    en: 'Ask anything in plain words: "What should I do next?", "Read summary", or "Top risks"',
    kn: 'ಸರಳವಾಗಿ ಕೇಳಿ: "ಮುಂದೆ ಏನು ಮಾಡಬೇಕು?", "ಸಾರಾಂಶ ಓದಿ", ಅಥವಾ "ಅಪಾಯಗಳು"',
    hi: 'आसान शब्दों में पूछें: "आगे क्या करना है?", "सारांश सुनाओ", या "मुख्य जोखिम"',
  },
  voiceWhatNextBtn: {
    en: 'What to do next?',
    kn: 'ಮುಂದೆ ಏನು ಮಾಡಬೇಕು?',
    hi: 'आगे क्या करना है?',
  },
  openPdfPreviewBtn: {
    en: 'AI PDF Insertion Preview',
    kn: 'AI PDF ಸೇರ್ಪಡೆ ಪೂರ್ವವೀಕ್ಷಣೆ',
    hi: 'AI PDF सुधार पूर्वावलोकन',
  },
  pdfPreviewEyebrow: {
    en: 'Structural Missing-Clause Map',
    kn: 'ಕಾಣೆಯಾದ ಷರತ್ತು ಸೇರ್ಪಡೆ ನಕ್ಷೆ',
    hi: 'गायब नियम जोड़ने का नक्शा',
  },
  pdfPreviewTitle: {
    en: 'AI PDF Preview: What Is Missing & Where to Add It',
    kn: 'AI PDF ಪೂರ್ವವೀಕ್ಷಣೆ: ಏನು ಕಾಣೆಯಾಗಿದೆ ಮತ್ತು ಎಲ್ಲಿ ಸೇರಿಸಬೇಕು',
    hi: 'AI PDF पूर्वावलोकन: क्या गायब है और कहाँ जोड़ें',
  },
  pdfPreviewSubtitle: {
    en: 'Structured page-by-page document layout showing original clauses alongside exact spots to insert missing safeguards.',
    kn: 'ಮೂಲ ಷರತ್ತುಗಳ ಜೊತೆಗೆ ಕಾಣೆಯಾದ ರಕ್ಷಣಾ ನಿಯಮಗಳನ್ನು ಎಲ್ಲಿ ಸೇರಿಸಬೇಕು ಎಂಬುದನ್ನು ಪುಟವಾರು ತೋರಿಸುವ ರಚನಾತ್ಮಕ ಪೂರ್ವವೀಕ್ಷಣೆ.',
    hi: 'मूल अनुबंध के पन्नों के साथ यह संरचनात्मक रूप दिखाता है कि गायब सुरक्षा नियम ठीक किस जगह जोड़े जाने चाहिए।',
  },
  pdfPreviewOutlineTitle: {
    en: 'Insertion Outline (Click to Jump)',
    kn: 'ಸೇರ್ಪಡೆ ಪಟ್ಟಿ (ಸ್ಥಳಕ್ಕೆ ಹೋಗಲು ಕ್ಲಿಕ್ ಮಾಡಿ)',
    hi: 'जोड़ने की सूची (सीधे देखने के लिए क्लिक करें)',
  },
  pdfPreviewInsertLabel: {
    en: '+ RECOMMENDED MISSING CLAUSE ADDITION',
    kn: '+ ಇಲ್ಲಿ ಕಾಣೆಯಾದ ಷರತ್ತನ್ನು ಸೇರಿಸಿ',
    hi: '+ यहाँ गायब सुरक्षा नियम जोड़ें',
  },
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('lexora_lang');
      if (saved === 'en' || saved === 'kn' || saved === 'hi') {
        setLanguageState(saved);
        document.documentElement.lang = saved;
      }
    }
  }, []);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    if (typeof window !== 'undefined') {
      localStorage.setItem('lexora_lang', lang);
      document.documentElement.lang = lang;
    }
  };

  const t = (key: string): string => {
    return UI_TRANSLATIONS[key]?.[language] || UI_TRANSLATIONS[key]?.['en'] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within a LanguageProvider');
  return context;
}
