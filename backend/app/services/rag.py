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
from typing import List, Dict, Any, Tuple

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
    def synthesize_grounded_answer(
        chunks: List[Dict[str, Any]],
        query: str,
        language: str = "en"
    ) -> Tuple[str, List[Dict[str, Any]]]:
        """
        Synthesizes an answer grounded exclusively in the retrieved chunks.
        Never fabricates clauses or legal citations.
        Returns (answer_text, citations_list).
        """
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
            if language == "kn":
                answer = (
                    "ನಿಮ್ಮ ಪ್ರಶ್ನೆಗೆ ನೇರವಾಗಿ ಹೊಂದಿಕೆಯಾಗುವ ನಿರ್ದಿಷ್ಟ ಷರತ್ತು ಈ ದಾಖಲೆಯಲ್ಲಿ ಕಂಡುಬಂದಿಲ್ಲ.\n\n"
                    "ಒಂದು ವೇಳೆ ಈ ರಕ್ಷಣಾ ನಿಯಮ ದಾಖಲೆಯಿಂದ ಬಿಟ್ಟುಹೋಗಿದ್ದರೆ, ದಯವಿಟ್ಟು 'ಕಾಣೆಯಾದವು' (Missing Clauses) ಟ್ಯಾಬ್ ಪರಿಶೀಲಿಸಿ.\n\n"
                    "(ಗಮನಿಸಿ: ಇದು ಕೇವಲ ಶೈಕ್ಷಣಿಕ ಮಾಹಿತಿಯಾಗಿದ್ದು, ವಕೀಲರ ಅಧಿಕೃತ ಸಲಹೆಗೆ ಬದಲಿಯಲ್ಲ.)"
                )
            elif language == "hi":
                answer = (
                    "आपके प्रश्न से सीधे मेल खाने वाला कोई विशिष्ट खंड इस दस्तावेज़ में नहीं मिला।\n\n"
                    "यदि यह सुरक्षात्मक शर्त अनुबंध से गायब है, तो कृपया 'लापता खंड' (Missing Clauses) टैब देखें।\n\n"
                    "(सूचना: यह केवल शैक्षिक मार्गदर्शन है, किसी पेशेवर वकील की कानूनी सलाह का विकल्प नहीं है।)"
                )
            else:
                answer = (
                    "No direct clause matching that question was found in the uploaded document text.\n\n"
                    "If you are looking for a protective safeguard (such as a refund timeline or cure period) that the contract omitted, check the **Missing** tab.\n\n"
                    "*Legal Safety Note: LEXORA provides citizen educational information and does not establish formal legal validity or substitute for qualified legal counsel.*"
                )
            return answer, citations

        primary_page, primary_heading, primary_excerpt, _ = excerpts[0]
        native_summary, takeaway = RAGEngine._contextual_guidance(primary_excerpt, query_tokens, language)
        secondary_note = ""
        if len(excerpts) > 1 and excerpts[1][3] >= 6.0 and excerpts[1][1] != primary_heading:
            sec_page, sec_heading, sec_excerpt, _ = excerpts[1]
            if language == "kn":
                secondary_note = f"\n\nಸಂಬಂಧಿತ ವಿಭಾಗ ({sec_heading}, ಪುಟ {sec_page}): \"{sec_excerpt[:160]}\""
            elif language == "hi":
                secondary_note = f"\n\nसंबंधित खंड ({sec_heading}, पृष्ठ {sec_page}): \"{sec_excerpt[:160]}\""
            else:
                secondary_note = f"\n\nRelated Clause ({sec_heading}, Page {sec_page}): \"{sec_excerpt[:180]}\""

        # Build grounded response by language (Kannada & Hindi lead with native explanation first)
        if language == "kn":
            intro = f"ದಾಖಲೆಯ ವಿವರಣೆ (ಪುಟ {primary_page} • {primary_heading}):\n\n"
            body = (
                f"{native_summary}\n\n"
                f"{takeaway}\n\n"
                f"ಮೂಲ ದಾಖಲೆಯ ಸಾಕ್ಷ್ಯ: \"{primary_excerpt}\"{secondary_note}"
            )
            disclaimer = "\n\n(ಗಮನಿಸಿ: ಇದು ಕೇವಲ ಶೈಕ್ಷಣಿಕ ಮಾಹಿತಿಯಾಗಿದ್ದು, ವಕೀಲರ ಅಧಿಕೃತ ಸಲಹೆಗೆ ಬದಲಿಯಲ್ಲ.)"
            answer = intro + body + disclaimer
        elif language == "hi":
            intro = f"दस्तावेज़ का विश्लेषण (पृष्ठ {primary_page} • {primary_heading}):\n\n"
            body = (
                f"{native_summary}\n\n"
                f"{takeaway}\n\n"
                f"मूल अनुबंध प्रमाण: \"{primary_excerpt}\"{secondary_note}"
            )
            disclaimer = "\n\n(सूचना: यह केवल शैक्षिक मार्गदर्शन है, किसी पेशेवर वकील की कानूनी सलाह का विकल्प नहीं है।)"
            answer = intro + body + disclaimer
        else:
            intro = f"In **{primary_heading}** (Page {primary_page}), the contract states:\n\n"
            body = f"> \"{primary_excerpt}\"\n\n{takeaway}{secondary_note}"
            disclaimer = "\n\n*Legal Safety Note: LEXORA provides citizen educational information and does not establish formal legal validity or substitute for qualified legal counsel.*"
            answer = intro + body + disclaimer

        return answer, citations
