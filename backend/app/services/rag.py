"""
Document-Grounded Retrieval-Augmented Generation Engine (`RAGEngine`).

What: Tokenizes queries and contract chunks (supporting English, Devanagari/Hindi, and
      Kannada Unicode ranges), ranks the most relevant clauses via term-overlap + heading
      + exact-phrase scoring, and builds grounded multilingual replies with citations.
Why: Provides offline, zero-hallucination question answering and also selects the top-k
     context passages when `AIEngine.chat_rag` delegates synthesis to the Gemini API.
Used by: `app/services/ai_engine.py` (`chat_rag`) and `backend/tests/test_backend.py`.
"""

import re
import math
from typing import List, Dict, Any, Optional, Tuple

class RAGEngine:
    """
    Retrieval-Augmented Generation engine for document-grounded question answering.
    Uses term-vector overlap scoring with heading/phrase boosts and citation extraction.
    """

    # Maps common Kannada/Hindi query concepts to English contract search terms for cross-lingual retrieval
    CROSS_LINGUAL_LEGAL_HINTS = {
        "ಠೇವಣಿ": ["deposit", "security", "refund"],
        "ಜಮಾ": ["deposit", "security", "refund"],
        "जमा": ["deposit", "security", "refund"],
        "वापस": ["refund", "return", "deposit"],
        "ಮರುಪಾವತಿ": ["refund", "return"],
        "ಲಾಕ್": ["lock", "minimum", "period"],
        "लॉक": ["lock", "minimum", "period"],
        "ಬಾಡಿಗೆ": ["rent", "monthly", "lease"],
        "किराया": ["rent", "monthly", "lease"],
        "ಮನೆಮಾಲೀಕ": ["landlord", "lessor"],
        "मालिक": ["landlord", "lessor"],
        "ಪ್ರವೇಶ": ["enter", "entry", "inspection", "notice"],
        "प्रवेश": ["enter", "entry", "inspection", "notice"],
        "ದಂಡ": ["penalty", "forfeit", "damages", "interest", "fine"],
        "जुर्माना": ["penalty", "forfeit", "damages", "fine"],
        "ब्याज": ["interest", "apr", "penalty"],
        "ಬಡ್ಡಿ": ["interest", "apr", "penalty"],
        "ರದ್ದು": ["terminate", "termination", "notice", "cancel"],
        "समाप्त": ["terminate", "termination", "notice"],
        "ರಾಜೀನಾಮೆ": ["resign", "resignation", "bond", "lock"],
        "इस्तीफा": ["resign", "resignation", "bond", "lock"],
        "ಬಾಂಡ್": ["bond", "compensation", "training"],
        "बॉन्ड": ["bond", "compensation", "training"],
        "ಪ್ರೊಬೇಷನ್": ["probation", "confirmation"],
        "प्रोबेशन": ["probation", "confirmation"],
        "ನೋಟಿಸ್": ["notice", "prior", "days"],
        "नोटिस": ["notice", "prior", "days"],
        "ವೇತನ": ["salary", "remuneration", "payroll"],
        "वेतन": ["salary", "remuneration", "payroll"],
        "ಗೌಪ್ಯ": ["confidential", "confidentiality", "disclosure"],
        "गोपनीय": ["confidential", "confidentiality", "disclosure"],
        "ವಿವಾದ": ["dispute", "arbitration", "jurisdiction", "governing"],
        "विवाद": ["dispute", "arbitration", "jurisdiction", "governing"],
        "ಹೊಣೆಗಾರಿಕೆ": ["liability", "indemnity", "damages"],
        "देनदारी": ["liability", "indemnity", "damages"],
        "ಕ್ಷತಿಪೂರ್ತಿ": ["indemnity", "harmless"],
        "क्षतिपूर्ति": ["indemnity", "harmless"],
    }

    STOPWORDS = {
        "what", "when", "where", "which", "who", "whom", "whose", "why", "how",
        "are", "was", "were", "will", "would", "could", "should", "can", "may",
        "does", "did", "has", "have", "had", "for", "and", "the", "with", "from",
        "this", "that", "these", "those", "there", "their", "they", "them", "your",
        "any", "all", "some", "other", "either", "about", "into", "under", "upon",
        "must", "before", "after", "only", "also", "apply", "applies", "happens",
        "include", "includes", "including", "contain", "contains", "document",
        "contract", "agreement", "clause", "section", "legal", "explain", "tell",
    }

    # Contextual citizen guidance rules matched against extracted clause text + query terms
    # Includes `summary_kn` / `summary_hi` so regional users get full native answers for English contracts
    GUIDANCE_RULES = [
        {
            "keywords": {"forfeit", "forfeiture", "lock", "lock-in", "early", "leave", "vacate"},
            "summary_kn": "ಈ ಷರತ್ತು ಕಡ್ಡಾಯ ಲಾಕ್-ಇನ್ ಅವಧಿ ಮತ್ತು ಅವಧಿಗೂ ಮುನ್ನ ಮನೆ/ಒಪ್ಪಂದ ಬಿಟ್ಟರೆ ಭದ್ರತಾ ಠೇವಣಿ ಮುಟ್ಟುಗೋಲು ಹಾಕಿಕೊಳ್ಳುವ ನಿಯಮವನ್ನು ವಿವರಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड अनिवार्य लॉक-इन अवधि और समय से पहले छोड़ने पर सुरक्षा जमा राशि जब्त करने के नियम को दर्शाता है।",
            "en": "Key Watchout: Lock-in or deposit forfeiture clauses can cost you the entire deposit on early exit unless mutual exceptions (like job transfer or structural defects) are added.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ಲಾಕ್-ಇನ್ ಅಥವಾ ಸಂಪೂರ್ಣ ಠೇವಣಿ ಮುಟ್ಟುಗೋಲು ನಿಯಮವು ಮುಂಚಿತವಾಗಿ ಮನೆ ಖಾಲಿ ಮಾಡಿದರೆ ದೊಡ್ಡ ಆರ್ಥಿಕ ನಷ್ಟಕ್ಕೆ ಕಾರಣವಾಗಬಹುದು.",
            "hi": "मुख्य सावधानी: लॉक-इन या पूरी जमा राशि जब्त होने की शर्त के कारण समय से पहले छोड़ने पर भारी आर्थिक नुकसान हो सकता है।",
        },
        {
            "keywords": {"deposit", "refund", "deduction", "deductions", "handover"},
            "summary_kn": "ಈ ಷರತ್ತು ಭದ್ರತಾ ಠೇವಣಿ ಮೊತ್ತ ಮತ್ತು ಮನೆ ಖಾಲಿ ಮಾಡುವಾಗ ಬಣ್ಣ, ಶುಚಿತ್ವ ಅಥವಾ ದುರಸ್ತಿ ಕಡಿತಗಳ ಅಧಿಕಾರವನ್ನು ವಿವರಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड सुरक्षा जमा राशि तथा खाली करते समय पेंटिंग, सफाई या नुकसान की कटौती के अधिकारों का विवरण देता है।",
            "en": "Key Watchout: Verify whether an explicit refund deadline (typically 15–30 days after handover) and itemized wear-and-tear exclusions are stated—check the Missing Clauses tab if absent.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ಕೀ ಹಸ್ತಾಂತರಿಸಿದ 15–30 ದಿನಗಳಲ್ಲಿ ಠೇವಣಿ ಮರುಪಾವತಿಯ ಗಡುವು ಮತ್ತು ನ್ಯಾಯಯುತ ಕಡಿತ ನಿಯಮಗಳು ಇದೆಯೇ ಎಂದು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
            "hi": "मुख्य सावधानी: सुनिश्चित करें कि चाबी सौंपने के 15–30 दिनों में जमा वापसी की समय-सीमा और उचित कटौती के नियम स्पष्ट लिखे हों।",
        },
        {
            "keywords": {"enter", "entry", "inspection", "landlord", "lessor", "hours", "privacy"},
            "summary_kn": "ಈ ಷರತ್ತು ಮನೆಮಾಲೀಕರು ಅಥವಾ ಪ್ರತಿನಿಧಿಗಳು ಆವರಣವನ್ನು ಪರಿಶೀಲಿಸಲು ಪ್ರವೇಶಿಸುವ ಹಕ್ಕು ಮತ್ತು ನೋಟಿಸ್ ನಿಯಮವನ್ನು ತಿಳಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड मकान मालिक या उनके प्रतिनिधियों के परिसर में प्रवेश और निरीक्षण से जुड़े अधिकार व नोटिस की शर्त बताता है।",
            "en": "Key Watchout: Under Model Tenancy principles, landlords should give at least 24 hours prior written notice for daytime inspection rather than unrestricted entry at any time.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ಮಾದರಿ ಬಾಡಿಗೆ ನಿಯಮಗಳ ಪ್ರಕಾರ, ಮನೆಮಾಲೀಕರು ಪ್ರವೇಶಿಸುವ ಮೊದಲು ಕನಿಷ್ಠ 24 ಗಂಟೆಗಳ ಲಿಖಿತ ನೋಟಿಸ್ ನೀಡಬೇಕು.",
            "hi": "मुख्य सावधानी: मॉडल किरायेदारी नियमों के अनुसार, मकान मालिक को निरीक्षण के लिए कम से कम 24 घंटे पहले लिखित नोटिस देना चाहिए।",
        },
        {
            "keywords": {"late", "penalty", "interest", "delay", "delayed", "fine", "default", "liquidated"},
            "summary_kn": "ಈ ಷರತ್ತು ಪಾವತಿ ಗಡುವು, ವಿಳಂಬವಾದರೆ ವಿಧಿಸುವ ಬಡ್ಡಿ/ದಂಡ ಶುಲ್ಕ ಮತ್ತು ಡೀಫಾಲ್ಟ್ ಪರಿಣಾಮಗಳನ್ನು ವಿವರಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड भुगतान की अंतिम तिथि, देरी होने पर लगने वाले ब्याज/जुर्माने और डिफ़ॉल्ट के परिणामों का उल्लेख करता है।",
            "en": "Key Watchout: Steep late fees or compounding default interest may be treated as an unenforceable penalty under Section 74 of the Indian Contract Act unless reasonable and proportional.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ಅತಿಯಾದ ವಿಳಂಬ ಶುಲ್ಕ ಅಥವಾ ದಂಡ ಬಡ್ಡಿಯನ್ನು ಭಾರತೀಯ ಒಪ್ಪಂದ ಕಾಯ್ದೆ ಸೆಕ್ಷನ್ 74 ಅಡಿಯಲ್ಲಿ ಪ್ರಶ್ನಿಸಬಹುದು.",
            "hi": "मुख्य सावधानी: अत्यधिक विलंब शुल्क या दंडात्मक ब्याज को भारतीय संविदा अधिनियम की धारा 74 के तहत अनुचित जुर्माना माना जा सकता है।",
        },
        {
            "keywords": {"terminate", "termination", "immediately", "forthwith", "notice", "cancel"},
            "summary_kn": "ಈ ಷರತ್ತು ಒಪ್ಪಂದವನ್ನು ರದ್ದುಗೊಳಿಸುವ ಹಕ್ಕು, ತಕ್ಷಣದ ವಜಾ/ಮುಕ್ತಾಯ ಅಥವಾ ನೋಟಿಸ್ ಅವಧಿಯ ನಿಯಮವನ್ನು ವಿವರಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड अनुबंध को समाप्त करने के अधिकार, तत्काल समाप्ति या नोटिस अवधि से जुड़े नियम बताता है।",
            "en": "Key Watchout: Fair contracts allow mutual termination with 30 days written notice and a breach cure period instead of immediate one-sided termination.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ನ್ಯಾಯಯುತ ಒಪ್ಪಂದದಲ್ಲಿ ಎರಡೂ ಪಕ್ಷಗಳಿಗೆ 30 ದಿನಗಳ ಲಿಖಿತ ನೋಟಿಸ್ ಮೂಲಕ ಒಪ್ಪಂದ ರದ್ದುಗೊಳಿಸುವ ಸಮಾನ ಹಕ್ಕಿರಬೇಕು.",
            "hi": "मुख्य सावधानी: निष्पक्ष अनुबंध में दोनों पक्षों को 30 दिनों के लिखित नोटिस के साथ समाप्ति का समान अधिकार होना चाहिए।",
        },
        {
            "keywords": {"compete", "non-compete", "competing", "bond", "resign", "resignation", "training"},
            "summary_kn": "ಈ ಷರತ್ತು ಕನಿಷ್ಠ ಸೇವಾ ಅವಧಿ (ಬಾಂಡ್), ರಾಜೀನಾಮೆ ಪರಿಹಾರ ಅಥವಾ ಕೆಲಸ ಬಿಟ್ಟ ನಂತರದ ಸ್ಪರ್ಧಾತ್ಮಕ ನಿರ್ಬಂಧಗಳನ್ನು ವಿವರಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड न्यूनतम सेवा अवधि (सर्विस बॉन्ड), इस्तीफे पर मुआवजे या नौकरी के बाद प्रतिस्पर्धी काम पर प्रतिबंध को बताता है।",
            "en": "Key Watchout: Under Section 27 of the Indian Contract Act, post-employment non-competes are generally void, and service bonds can only recover actual documented training costs.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ಭಾರತೀಯ ಒಪ್ಪಂದ ಕಾಯ್ದೆ ಸೆಕ್ಷನ್ 27 ರ ಅಡಿಯಲ್ಲಿ ಕೆಲಸ ಬಿಟ್ಟ ನಂತರದ ನಾನ್-ಕಂಪೀಟ್ ನಿರ್ಬಂಧಗಳು ಸಾಮಾನ್ಯವಾಗಿ ಅಸಿಂಧುವಾಗಿರುತ್ತವೆ.",
            "hi": "मुख्य सावधानी: भारतीय संविदा अधिनियम की धारा 27 के तहत नौकरी के बाद नॉन-कम्पीट प्रतिबंध सामान्यतः अमान्य होते हैं।",
        },
        {
            "keywords": {"probation", "salary", "remuneration", "payroll"},
            "summary_kn": "ಈ ಷರತ್ತು ಪ್ರೊಬೇಷನ್ ಅವಧಿ, ವೇತನ ಪಾವತಿ ಮತ್ತು ಉದ್ಯೋಗ ದೃಢೀಕರಣದ ನಿಯಮಗಳನ್ನು ವಿವರಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड परिवीक्षा (प्रोबेशन) अवधि, वेतन भुगतान और नौकरी की पुष्टि से जुड़ी शर्तों को बताता है।",
            "en": "Key Watchout: Ensure probation duration (typically 3–6 months), written confirmation criteria, and exact monthly salary payout dates are clearly stated.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ಪ್ರೊಬೇಷನ್ ಅವಧಿ (3–6 ತಿಂಗಳು), ಲಿಖಿತ ದೃಢೀಕರಣ ಮತ್ತು ವೇತನ ದಿನಾಂಕಗಳು ಸ್ಪಷ್ಟವಾಗಿವೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಿ.",
            "hi": "मुख्य सावधानी: सुनिश्चित करें कि प्रोबेशन अवधि (3–6 महीने), लिखित पुष्टि और वेतन भुगतान की तारीख स्पष्ट लिखी हो।",
        },
        {
            "keywords": {"confidential", "confidentiality", "exclusions", "public", "court", "destroy", "return"},
            "summary_kn": "ಈ ಷರತ್ತು ಗೌಪ್ಯ ಮಾಹಿತಿಯ ರಕ್ಷಣೆ, ಅವಧಿ, ವಿನಾಯಿತಿಗಳು ಮತ್ತು ದಾಖಲೆಗಳನ್ನು ಹಿಂದಿರುಗಿಸುವ/ಅಳಿಸುವ ನಿಯಮವನ್ನು ವಿವರಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड गोपनीय जानकारी की सुरक्षा, समय-सीमा, अपवाद और दस्तावेज़ वापस करने या नष्ट करने की शर्त बताता है।",
            "en": "Key Watchout: Balanced NDAs specify a fixed duration (2–5 years) and exclude public-domain facts, prior knowledge, and court-ordered disclosures.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ಸಮತೋಲಿತ ಗೌಪ್ಯತೆ ಒಪ್ಪಂದದಲ್ಲಿ ನಿಗದಿತ ಅವಧಿ (2–5 ವರ್ಷ) ಮತ್ತು ಸಾರ್ವಜನಿಕ ಮಾಹಿತಿಗೆ ವಿನಾಯಿತಿ ಇರಬೇಕು.",
            "hi": "मुख्य सावधानी: संतुलित एनडीए (NDA) में निश्चित समय-सीमा (2–5 वर्ष) और सार्वजनिक जानकारी के लिए स्पष्ट छूट होनी चाहिए।",
        },
        {
            "keywords": {"emi", "prepayment", "foreclosure", "apr", "processing", "grace", "loan", "borrower"},
            "summary_kn": "ಈ ಷರತ್ತು ಸಾಲದ ಬಡ್ಡಿ ದರ, ಶುಲ್ಕಗಳು, EMI ಮರುಪಾವತಿ, ಪೂರ್ವಪಾವತಿ ಅಥವಾ ಡೀಫಾಲ್ಟ್ ನಿಯಮಗಳನ್ನು ವಿವರಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड ऋण की ब्याज दर, प्रोसेसिंग शुल्क, ईएमआई भुगतान, प्रीपेमेंट या डिफ़ॉल्ट से जुड़ी शर्तों को बताता है।",
            "en": "Key Watchout: Check whether total APR, hidden processing charges, floating-rate foreclosure waivers, and a written EMI default grace period are disclosed.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ಒಟ್ಟು ಬಡ್ಡಿ ದರ (APR), ಸಂಸ್ಕರಣಾ ಶುಲ್ಕಗಳು, ಪೂರ್ವಪಾವತಿ ದಂಡ ಮತ್ತು EMI ಗ್ರೇಸ್ ಅವಧಿಯನ್ನು ಸ್ಪಷ್ಟವಾಗಿ ಪರಿಶೀಲಿಸಿ.",
            "hi": "मुख्य सावधानी: कुल ब्याज दर (APR), प्रोसेसिंग शुल्क, प्रीपेमेंट नियम और ईएमआई चूक पर ग्रेस पीरियड की स्पष्ट जाँच करें।",
        },
        {
            "keywords": {"rent", "monthly", "utilities", "maintenance", "charges", "fee", "fees"},
            "summary_kn": "ಈ ಷರತ್ತು ಮಾಸಿಕ ಬಾಡಿಗೆ/ಶುಲ್ಕದ ಮೊತ್ತ, ಪಾವತಿ ದಿನಾಂಕ ಮತ್ತು ಉಪಯುಕ್ತತೆ/ನಿರ್ವಹಣಾ ವೆಚ್ಚಗಳ ಜವಾಬ್ದಾರಿಯನ್ನು ವಿವರಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड मासिक किराया/शुल्क राशि, भुगतान की तारीख और बिजली-पानी या रखरखाव खर्च की जिम्मेदारी बताता है।",
            "en": "Key Watchout: Confirm whether monthly maintenance, water, and electricity dues are included or billed separately, and verify payment due dates.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ಮಾಸಿಕ ನಿರ್ವಹಣೆ, ನೀರು ಮತ್ತು ವಿದ್ಯುತ್ ಶುಲ್ಕಗಳು ಪ್ರತ್ಯೇಕವೇ ಅಥವಾ ಸೇರಿವೆಯೇ ಹಾಗೂ ಪಾವತಿ ದಿನಾಂಕವನ್ನು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.",
            "hi": "मुख्य सावधानी: सुनिश्चित करें कि मासिक मेंटेनेंस, पानी और बिजली का खर्च अलग है या शामिल है, तथा भुगतान की अंतिम तिथि स्पष्ट है।",
        },
        {
            "keywords": {"indemnity", "indemnify", "liability", "harmless", "dispute", "arbitration", "jurisdiction", "governing"},
            "summary_kn": "ಈ ಷರತ್ತು ನಷ್ಟ ಪರಿಹಾರ (Indemnity), ಆರ್ಥಿಕ ಹೊಣೆಗಾರಿಕೆಯ ಮಿತಿ ಮತ್ತು ವಿವಾದ ಪರಿಹಾರ/ನ್ಯಾಯಾಲಯ ವ್ಯಾಪ್ತಿಯನ್ನು ವಿವರಿಸುತ್ತದೆ.",
            "summary_hi": "यह खंड क्षतिपूर्ति (Indemnity), वित्तीय देनदारी की सीमा और कानूनी विवाद निवारण के स्थान/कानून को दर्शाता है।",
            "en": "Key Watchout: Ensure indemnity obligations are mutual, total liability is capped at contract fees, and disputes are resolved in a convenient local jurisdiction.",
            "kn": "ಪ್ರಮುಖ ಎಚ್ಚರಿಕೆ: ನಷ್ಟ ಪರಿಹಾರ (Indemnity) ಎರಡೂ ಪಕ್ಷಗಳಿಗೆ ಸಮಾನವಾಗಿರಬೇಕು ಮತ್ತು ಹೊಣೆಗಾರಿಕೆಗೆ ಮಿತಿ ನಿಗದಿಪಡಿಸಿರಬೇಕು.",
            "hi": "मुख्य सावधानी: क्षतिपूर्ति (Indemnity) दोनों पक्षों के लिए समान होनी चाहिए और देनदारी की एक उचित सीमा तय होनी चाहिए।",
        },
    ]

    @staticmethod
    def tokenize(text: str) -> List[str]:
        """Extracts >=3-char alphanumeric, Devanagari (Hindi), and Kannada tokens for matching."""
        return [w.lower() for w in re.findall(r'\b[a-zA-Z0-9_\u0900-\u097F\u0C80-\u0CFF]{3,}\b', text)]

    @staticmethod
    def _expand_query_tokens(query: str) -> set:
        """Tokenizes query, drops stop-words, and expands Kannada/Hindi roots to English legal terms."""
        raw_tokens = set(RAGEngine.tokenize(query)) - RAGEngine.STOPWORDS
        lowered = query.lower()
        for stem, english_terms in RAGEngine.CROSS_LINGUAL_LEGAL_HINTS.items():
            if stem in lowered:
                raw_tokens.update(english_terms)
        return raw_tokens

    @staticmethod
    def _score_chunks(chunks: List[Dict[str, Any]], query: str) -> List[Tuple[float, Dict[str, Any]]]:
        """Returns chunks sorted descending by relevance score along with their numeric score."""
        query_tokens = RAGEngine._expand_query_tokens(query)
        if not query_tokens:
            return [(0.0, c) for c in chunks]

        scored_chunks = []
        for chunk in chunks:
            heading = chunk.get("clause_heading", "")
            content = chunk.get("content", "") + " " + heading
            tokens = RAGEngine.tokenize(content)
            if not tokens:
                continue

            token_set = set(tokens)
            overlap = query_tokens.intersection(token_set)
            heading_overlap = query_tokens.intersection(set(RAGEngine.tokenize(heading)))

            score = (len(overlap) * 2.0) + (len(heading_overlap) * 4.0)
            if query.lower() in content.lower():
                score += 5.0

            scored_chunks.append((score, chunk))

        scored_chunks.sort(key=lambda x: x[0], reverse=True)
        return scored_chunks

    @staticmethod
    def retrieve_relevant_chunks(chunks: List[Dict[str, Any]], query: str, top_k: int = 3) -> List[Dict[str, Any]]:
        """Ranks document chunks by query token overlap, clause-heading matches, and exact phrase hits."""
        scored = RAGEngine._score_chunks(chunks, query)
        return [item[1] for item in scored[:top_k]]

    @staticmethod
    def _extract_relevant_excerpt(text: str, heading: str, query_tokens: set) -> str:
        """Extracts the most relevant body sentence(s) rather than returning only the clause heading."""
        lines = [l.strip() for l in text.split("\n") if l.strip()]
        # Drop leading duplicate heading line or noisy e-Stamp watermark lines when body text exists
        filtered_lines = [
            l for idx, l in enumerate(lines)
            if not (idx == 0 and heading and l.lower() == heading.lower() and len(lines) > 1)
            and l.lower() != "e-stamp  karnataka"
        ]
        body = " ".join(filtered_lines) if filtered_lines else " ".join(lines)
        if not body:
            return text[:180].strip()

        # Split body into sentences without breaking after common legal abbreviations/decimals
        sentences = [
            s.strip()
            for s in re.split(r'(?<!Rs)(?<!No)(?<!Mr)(?<!Mrs)(?<!Ms)(?<!Dr)(?<=[.!?])\s+', body)
            if s.strip()
        ]
        if not sentences:
            return body[:320]

        scored_sentences = []
        for idx, sent in enumerate(sentences):
            sent_tokens = set(RAGEngine.tokenize(sent))
            overlap = len(query_tokens.intersection(sent_tokens))
            has_terms = 1 if re.search(r'(?:\d+|INR|Rs\.?|%|months?|days?|hours?|years?)', sent, re.I) else 0
            scored_sentences.append((overlap * 3 + has_terms, -idx, idx, sent))

        scored_sentences.sort(reverse=True)
        best_score, _, best_idx, best_sent = scored_sentences[0]

        # Include immediate follow-up sentence when helpful and compact
        chosen = [best_sent]
        if best_idx + 1 < len(sentences) and len(best_sent) < 220:
            next_sent = sentences[best_idx + 1]
            if len(best_sent) + len(next_sent) <= 380:
                chosen.append(next_sent)

        excerpt = " ".join(chosen).strip()
        return excerpt[:380] + ("..." if len(excerpt) > 380 else "")

    @staticmethod
    def _contextual_guidance(passage: str, query_tokens: set, language: str) -> Tuple[str, str]:
        """Returns (native_clause_explanation, watchout_takeaway) for the matched passage & query."""
        combined_tokens = query_tokens.union(set(RAGEngine.tokenize(passage)))
        matched_rule = None
        for rule in RAGEngine.GUIDANCE_RULES:
            if combined_tokens.intersection(rule["keywords"]):
                matched_rule = rule
                break

        # Extract concrete amounts, percentages, or periods so regional answers include exact numbers
        facts = re.findall(
            r'(?:INR\s*[\d,]+(?:/-)?|Rs\.?\s*[\d,]+(?:/-)?|₹\s*[\d,]+|\d+\s*%|\d+[-\s](?:month|months|year|years|day|days|hour|hours))',
            passage,
            re.I,
        )
        facts_str = ", ".join(dict.fromkeys(f.strip() for f in facts))[:120]

        if language == "kn":
            base_summary = (
                matched_rule["summary_kn"]
                if matched_rule
                else "ಈ ಷರತ್ತು ಪಕ್ಷಗಳ ನಡುವಿನ ಹಕ್ಕುಗಳು, ಪಾವತಿ ನಿಯಮಗಳು ಮತ್ತು ಜವಾಬ್ದಾರಿಗಳನ್ನು ನಿಗದಿಪಡಿಸುತ್ತದೆ."
            )
            if facts_str:
                base_summary += f" (ದಾಖಲೆಯಲ್ಲಿರುವ ಪ್ರಮುಖ ಅಂಕಿಅಂಶಗಳು: {facts_str})"
            takeaway = (
                matched_rule["kn"]
                if matched_rule
                else "ಈ ನಿಯಮದ ಅವಧಿ, ಶುಲ್ಕ ಅಥವಾ ನೋಟಿಸ್ ದಿನಗಳು ನಿಮ್ಮ ನಿರೀಕ್ಷೆಗೆ ಹೊಂದಿಕೆಯಾಗುತ್ತವೆಯೇ ಎಂದು ಪರಿಶೀಲಿಸಿ."
            )
            return base_summary, takeaway

        if language == "hi":
            base_summary = (
                matched_rule["summary_hi"]
                if matched_rule
                else "यह खंड पक्षों के बीच अधिकारों, भुगतान शर्तों और मुख्य दायित्वों को निर्धारित करता है।"
            )
            if facts_str:
                base_summary += f" (दस्तावेज़ में दर्ज मुख्य आँकड़े: {facts_str})"
            takeaway = (
                matched_rule["hi"]
                if matched_rule
                else "कृपया जाँचें कि इस खंड में दी गई समय-सीमा, शुल्क और नोटिस अवधि आपकी अपेक्षाओं के अनुरूप हैं या नहीं।"
            )
            return base_summary, takeaway

        takeaway = (
            matched_rule["en"]
            if matched_rule
            else "Verify that the exact timelines, amounts, and notice requirements stated above match what was verbally agreed."
        )
        return "", takeaway

    @staticmethod
    def detect_query_intent(query: str) -> str:
        """
        Classifies user message before RAG search so casual greetings never trigger
        'clause not found / missing clause' replies, and overview questions get document form.
        Returns: 'casual' | 'document_details' | 'next_steps' | 'clause_question'.
        """
        cleaned = re.sub(r'[!.,?]+', '', (query or '').strip().lower())
        if not cleaned:
            return "casual"

        casual_exact = {
            "hi", "hii", "hiii", "hello", "helo", "hey", "heyy", "yo", "hola",
            "namaste", "namaskara", "vanakkam", "good morning", "good afternoon",
            "good evening", "good night", "how are you", "how r u", "whats up",
            "what's up", "who are you", "thanks", "thank you", "thx", "ty",
            "ok", "okay", "alright", "fine", "great", "nice", "cool", "bye", "goodbye",
            "ನಮಸ್ಕಾರ", "ಹಾಯ್", "ಹಲೋ", "ಧನ್ಯವಾದ", "ಧನ್ಯವಾದಗಳು", "ಹೇಗಿದ್ದೀರಾ", "ಸರಿ",
            "नमस्ते", "हाय", "हैलो", "हेलो", "धन्यवाद", "शुक्रिया", "कैसे हो", "कैसे हैं", "ठीक है",
        }
        if cleaned in casual_exact or re.match(
            r'^(?:hi+|hello+|hey+|namaste|namaskara)\s*(?:there|lexora|friend|sir|madam|bro|bot|assistant)?$',
            cleaned,
        ):
            return "casual"

        if re.search(
            r'(document\s+details|details\s+of\s+(?:the\s+|this\s+)?document|what\s+(?:is|are)\s+in\s+(?:the\s+|this\s+)?(?:document|contract|pdf|file)|about\s+this\s+(?:document|contract|pdf)|full\s+overview|ದಾಖಲೆಯ\s+ವಿವರ|ದಾಖಲೆಯಲ್ಲಿ\s+ಏನಿದೆ|दस्तावेज़\s+का\s+विवरण|दस्तावेज़\s+में\s+क्या\s+है)',
            cleaned,
        ):
            return "document_details"

        if RAGEngine._is_next_steps_query(cleaned):
            return "next_steps"

        return "clause_question"

    @staticmethod
    def casual_reply(query: str, language: str = "en", has_document: bool = False) -> str:
        """Returns a warm, natural conversational greeting without referencing missing clauses."""
        cleaned = (query or "").strip().lower()
        is_thanks = any(w in cleaned for w in ("thank", "thx", "ಧನ್ಯವಾದ", "धन्यवाद", "शुक्रिया"))
        is_bye = any(w in cleaned for w in ("bye", "goodbye"))

        if language == "kn":
            if is_thanks:
                return "ಧನ್ಯವಾದಗಳು! ನಿಮಗೆ ಬೇರೆ ಏನಾದರೂ ಸಹಾಯ ಬೇಕಿದ್ದರೆ ದಯವಿಟ್ಟು ಕೇಳಿ."
            if is_bye:
                return "ಧನ್ಯವಾದಗಳು! ನಿಮ್ಮ ಒಪ್ಪಂದಗಳ ಬಗ್ಗೆ ಯಾವಾಗ ಬೇಕಾದರೂ ಕೇಳಿ."
            return (
                "ನಮಸ್ಕಾರ! ನಾನು ಲೆಕ್ಸೋರಾ. ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ — ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ? "
                + ("ಈ ಒಪ್ಪಂದದ ವಿವರಗಳು, ಅಪಾಯಗಳು ಅಥವಾ ಕಾಣೆಯಾದ ಷರತ್ತುಗಳ ಬಗ್ಗೆ ಕೇಳಬಹುದು." if has_document else "ನಿಮ್ಮ ದಾಖಲೆಗಳು ಅಥವಾ ಕಾನೂನು ಪ್ರಶ್ನೆಗಳ ಬಗ್ಗೆ ಕೇಳಿ.")
            )
        if language == "hi":
            if is_thanks:
                return "आपका स्वागत है! अगर कोई और सवाल हो तो बेझिझक पूछें।"
            if is_bye:
                return "अलविदा! जब भी किसी दस्तावेज़ में मदद चाहिए हो, मुझे बताइए।"
            return (
                "नमस्ते! मैं लेक्सोरा हूँ। बताइए आज मैं आपकी क्या मदद करूँ? "
                + ("आप इस दस्तावेज़ के विवरण, जोखिम या आगे क्या करना है—कुछ भी पूछ सकते हैं।" if has_document else "आप कोई भी दस्तावेज़ या सामान्य सवाल पूछ सकते हैं।")
            )

        if is_thanks:
            return "You're very welcome! Let me know anytime if you want to check anything else."
        if is_bye:
            return "Goodbye! Feel free to come back whenever you need help checking a document."
        return (
            "Hi! Doing great—nice to talk with you. "
            + (
                "What would you like to know about this contract? You can ask for the document details, top risks, or what to do next."
                if has_document
                else "How can I help you today? You can ask any question or open a contract from your Dashboard."
            )
        )

    @staticmethod
    def format_document_details(
        analysis_context: Optional[Dict[str, Any]],
        chunks: List[Dict[str, Any]],
        language: str = "en",
    ) -> str:
        """Formats full contract metadata, summary, risks, and missing safeguards in clear document form."""
        title = (analysis_context or {}).get("title") or "Uploaded Legal Document"
        category = (analysis_context or {}).get("category") or "Contract"
        risk_level = (analysis_context or {}).get("overall_risk_level") or "Pending"
        pages = max((c.get("page_number", 1) for c in chunks), default=1)
        sections = [c.get("clause_heading") for c in chunks if c.get("clause_heading")][:5]
        section_str = ", ".join(sections) if sections else "General Clauses"
        risks = (analysis_context or {}).get("risks") or []
        missing = (analysis_context or {}).get("missing_clauses") or []
        summary = (analysis_context or {}).get("summary_en") or (chunks[0].get("content", "")[:220] if chunks else "")

        if language == "kn":
            return (
                f"ದಾಖಲೆಯ ವಿವರಗಳು:\n"
                f"• ಶೀರ್ಷಿಕೆ: {title} ({category})\n"
                f"• ಪುಟಗಳು: {pages} | ಅಪಾಯ ಮಟ್ಟ: {risk_level}\n"
                f"• ಪ್ರಮುಖ ವಿಭಾಗಗಳು: {section_str}\n"
                f"• ಪತ್ತೆಯಾದ ಅಪಾಯಗಳು: {len(risks)} | ಕಾಣೆಯಾದ ರಕ್ಷಣಾ ಷರತ್ತುಗಳು: {len(missing)}\n\n"
                f"ಸಾರಾಂಶ: {summary}"
            )
        if language == "hi":
            return (
                f"दस्तावेज़ का पूरा विवरण:\n"
                f"• नाम: {title} ({category})\n"
                f"• कुल पृष्ठ: {pages} | जोखिम स्तर: {risk_level}\n"
                f"• मुख्य भाग: {section_str}\n"
                f"• पाए गए जोखिम: {len(risks)} | गायब सुरक्षा नियम: {len(missing)}\n\n"
                f"सरल सारांश: {summary}"
            )
        return (
            f"Document Details:\n"
            f"• Title: {title} ({category})\n"
            f"• Length: {pages} page(s) | Overall Risk: {risk_level}\n"
            f"• Main Sections: {section_str}\n"
            f"• Issues Found: {len(risks)} risk(s) and {len(missing)} missing protection(s)\n\n"
            f"What it says: {summary}"
        )

    @staticmethod
    def _is_next_steps_query(query: str) -> bool:
        """Detects practical citizen action questions like 'what I have to make later' or 'what next'."""
        lower = (query or "").lower()
        return bool(
            re.search(
                r'(what\s+(?:should|do|must|have\s+to)\s+i\s+(?:do|make|prepare|check|change|ask)|make\s+later|do\s+later|next\s+step|before\s+sign|after\s+sign|action\s+plan|ಮುಂದೆ\s+ಏನು|ತಯಾರಿ|आगे\s+क्या|बाद\s+में\s+क्या)',
                lower,
            )
        )

    @staticmethod
    def general_guidance_fallback(query: str, language: str = "en") -> str:
        """Simple, citizen-friendly guidance when answering outside a contract without Gemini."""
        if RAGEngine._is_next_steps_query(query):
            if language == "kn":
                return (
                    "ಸಹಿ ಮಾಡುವ ಮೊದಲು ಮತ್ತು ನಂತರ ನೀವು ಮಾಡಬೇಕಾದ 3 ಸರಳ ಹಂತಗಳು:\n"
                    "1. ಗುರುತಿನ ಚೀಟಿ, ಪಾವತಿ ರಶೀದಿ ಮತ್ತು ಲಿಖಿತ ಒಪ್ಪಂದದ ಪ್ರತಿಯನ್ನು ಸುರಕ್ಷಿತವಾಗಿಡಿ.\n"
                    "2. ನೋಟಿಸ್ ಅವಧಿ, ಮರುಪಾವತಿ ದಿನಾಂಕ ಮತ್ತು ದಂಡದ ನಿಯಮಗಳನ್ನು ಬದಲಾಯಿಸಲು ಕೇಳಿ.\n"
                    "3. ನಿಮ್ಮ ಒಪ್ಪಂದವನ್ನು LEXORA ಗೆ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ 'ಅಪಾಯಗಳು' ಮತ್ತು 'ಕಾಣೆಯಾದ ಷರತ್ತುಗಳನ್ನು' ಪರಿಶೀಲಿಸಿ."
                )
            if language == "hi":
                return (
                    "दस्तखत करने से पहले और बाद में करने के 3 आसान काम:\n"
                    "1. अपना पहचान पत्र, पेमेंट की रसीद और पक्के समझौते की कॉपी संभालकर रखें।\n"
                    "2. नोटिस समय, पैसे वापसी की तारीख और जुर्माने वाली शर्तों को साफ लिखवाने को कहें।\n"
                    "3. अपना दस्तावेज़ LEXORA में अपलोड करके जोखिम और गायब सुरक्षा नियम जाँच लें।"
                )
            return (
                "Here are 3 simple things to prepare and check:\n"
                "1. Keep your ID proof, payment receipts (UPI/bank), and a signed copy of the agreement safe.\n"
                "2. Ask to put verbal promises in writing—like deposit refund dates, notice periods, and repair rules.\n"
                "3. Upload your paper to LEXORA to check hidden risks and missing protections before signing."
            )

        if language == "kn":
            return (
                "ನಿಮ್ಮ ದಾಖಲೆಯ ಬಗ್ಗೆ ಸರಳ ಉತ್ತರ ಪಡೆಯಲು, ದಯವಿಟ್ಟು ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಅಥವಾ ಅಪ್‌ಲೋಡ್ ಪುಟದಿಂದ ಒಪ್ಪಂದವನ್ನು ತೆರೆಯಿರಿ. "
                "ನಾನು ಅದರ ಅಪಾಯಗಳು, ಪಾವತಿ ನಿಯಮಗಳು ಮತ್ತು ಮುಂದಿನ ಹಂತಗಳನ್ನು ಸುಲಭ ಕನ್ನಡದಲ್ಲಿ ವಿವರಿಸುತ್ತೇನೆ."
            )
        if language == "hi":
            return (
                "आसान भाषा में पूरा जवाब पाने के लिए डैशबोर्ड या अपलोड पेज से अपना दस्तावेज़ खोलें। "
                "मैं उसके जोखिम, भुगतान नियम और आगे क्या करना है—सब कुछ सरल हिन्दी में समझा दूँगा।"
            )
        return (
            "Open or upload any contract from your Dashboard, and I can explain what it means, "
            "what hidden traps to watch out for, and what simple steps you should take next."
        )

    @staticmethod
    def synthesize_grounded_answer(
        chunks: List[Dict[str, Any]],
        query: str,
        language: str = "en",
        analysis_context: Dict[str, Any] = None,
    ) -> Tuple[str, List[Dict[str, Any]]]:
        """
        Synthesizes an answer grounded exclusively in the retrieved chunks and optional audit findings.
        Classifies intent first so casual greetings never trigger missing-clause responses.
        """
        intent = RAGEngine.detect_query_intent(query)
        if intent == "casual":
            return RAGEngine.casual_reply(query, language=language, has_document=bool(chunks)), []

        if intent == "document_details":
            return RAGEngine.format_document_details(analysis_context, chunks, language=language), []

        if RAGEngine._is_next_steps_query(query) and analysis_context:
            risks = analysis_context.get("risks") or []
            missing = analysis_context.get("missing_clauses") or []
            top_risk = risks[0].get("clause_reference") if risks else None
            top_missing = missing[0].get("clause_name") if missing else None

            if language == "kn":
                steps = ["1. ಸಹಿ ಮಾಡುವ ಮೊದಲು ಒಪ್ಪಂದದ ಸಂಪೂರ್ಣ ಪ್ರತಿ ಮತ್ತು ಪಾವತಿ ರಶೀದಿಗಳನ್ನು ಇಟ್ಟುಕೊಳ್ಳಿ."]
                if top_risk:
                    steps.append(f"2. '{top_risk}' ಷರತ್ತನ್ನು ಸರಳ ಮತ್ತು ನ್ಯಾಯಯುತವಾಗಿ ಬದಲಾಯಿಸಲು ಕೇಳಿ.")
                if top_missing:
                    steps.append(f"3. ದಾಖಲೆಯಲ್ಲಿಲ್ಲದ '{top_missing}' ರಕ್ಷಣಾ ನಿಯಮವನ್ನು ಸೇರಿಸಲು ಕೇಳಿ.")
                steps.append("4. ಅಂತಿಮ ಸಹಿ ಮಾಡುವ ಮೊದಲು ವಕೀಲರಿಂದ ಒಮ್ಮೆ ಪರಿಶೀಲಿಸಿ.")
                return "\n".join(steps), []
            if language == "hi":
                steps = ["1. साइन करने से पहले समझौते की पूरी कॉपी और पेमेंट रसीद सुरक्षित रखें।"]
                if top_risk:
                    steps.append(f"2. '{top_risk}' वाली शर्त को आसान और बराबरी का बनाने को कहें।")
                if top_missing:
                    steps.append(f"3. गायब सुरक्षा नियम '{top_missing}' को इसमें जोड़ने का अनुरोध करें।")
                steps.append("4. पक्का साइन करने से पहले एक बार वकील को जरूर दिखाएँ।")
                return "\n".join(steps), []

            steps = ["Here is what you should do and prepare next:"]
            steps.append("1. Keep ID proof, payment records, and a signed copy of this paper.")
            if top_risk:
                steps.append(f"2. Ask to soften or fix the risky part in '{top_risk}' before signing.")
            if top_missing:
                steps.append(f"3. Request adding the missing protection '{top_missing}' in writing.")
            steps.append("4. Have a local lawyer glance over the final copy before you sign.")
            return "\n".join(steps), []

        query_tokens = RAGEngine._expand_query_tokens(query)
        scored = RAGEngine._score_chunks(chunks, query)
        relevant = [item[1] for item in scored[:3]]
        top_score = scored[0][0] if scored else 0.0

        citations = []
        excerpts = []
        for idx, c in enumerate(relevant):
            page = c.get("page_number", 1)
            heading = c.get("clause_heading", "Document Excerpt")
            text = c.get("content", "")
            excerpt = RAGEngine._extract_relevant_excerpt(text, heading, query_tokens)
            excerpts.append((page, heading, excerpt, scored[idx][0]))
            citations.append({
                "page_number": page,
                "clause_heading": heading,
                "snippet": excerpt[:180] + ("..." if len(excerpt) > 180 else "")
            })

        if not citations or top_score <= 0.0:
            if RAGEngine._is_next_steps_query(query):
                return RAGEngine.general_guidance_fallback(query, language=language), []
            if language == "kn":
                answer = (
                    "ಈ ಪ್ರಶ್ನೆಗೆ ನೇರವಾದ ಷರತ್ತು ದಾಖಲೆಯಲ್ಲಿ ಕಂಡುಬಂದಿಲ್ಲ.\n\n"
                    "ಒಂದು ವೇಳೆ ಈ ರಕ್ಷಣಾ ನಿಯಮ ದಾಖಲೆಯಲ್ಲಿ ಬಿಟ್ಟುಹೋಗಿದ್ದರೆ, ದಯವಿಟ್ಟು 'ಕಾಣೆಯಾದವು' (Missing) ಟ್ಯಾಬ್ ನೋಡಿ."
                )
            elif language == "hi":
                answer = (
                    "इस सवाल से जुड़ा सीधा नियम दस्तावेज़ में नहीं मिला।\n\n"
                    "हो सकता है यह सुरक्षा नियम इसमें लिखा ही न हो — कृपया 'लापता खंड' (Missing) टैब देखें।"
                )
            else:
                answer = (
                    "I could not find an exact line about that in this paper.\n\n"
                    "It might be left out of the contract—check the Missing tab to see what protections are absent, "
                    "or ask me what you should prepare before signing."
                )
            return answer, citations

        primary_page, primary_heading, primary_excerpt, _ = excerpts[0]
        native_summary, takeaway = RAGEngine._contextual_guidance(primary_excerpt, query_tokens, language)
        secondary_note = ""
        if len(excerpts) > 1 and excerpts[1][3] >= 6.0 and excerpts[1][1] != primary_heading:
            sec_page, sec_heading, sec_excerpt, _ = excerpts[1]
            if language == "kn":
                secondary_note = f"\n\nಇನ್ನೊಂದು ಸಂಬಂಧಿತ ಭಾಗ (ಪುಟ {sec_page}, {sec_heading}): \"{sec_excerpt[:150]}\""
            elif language == "hi":
                secondary_note = f"\n\nदूसरा संबंधित हिस्सा (पृष्ठ {sec_page}, {sec_heading}): \"{sec_excerpt[:150]}\""
            else:
                secondary_note = f"\n\nAlso check {sec_heading} (Page {sec_page}): \"{sec_excerpt[:160]}\""

        # Build simple everyday response by language
        if language == "kn":
            intro = f"ಸರಳ ವಿವರಣೆ (ಪುಟ {primary_page} • {primary_heading}):\n\n"
            body = (
                f"{native_summary}\n\n"
                f"{takeaway}\n\n"
                f"ದಾಖಲೆಯಲ್ಲಿರುವ ಸಾಲು: \"{primary_excerpt}\"{secondary_note}"
            )
            answer = intro + body
        elif language == "hi":
            intro = f"आसान भाषा में मतलब (पृष्ठ {primary_page} • {primary_heading}):\n\n"
            body = (
                f"{native_summary}\n\n"
                f"{takeaway}\n\n"
                f"दस्तावेज़ की लाइन: \"{primary_excerpt}\"{secondary_note}"
            )
            answer = intro + body
        else:
            intro = f"In simple words (**{primary_heading}**, Page {primary_page}):\n\n"
            body = f"> \"{primary_excerpt}\"\n\n{takeaway}{secondary_note}"
            answer = intro + body

        return answer, citations
