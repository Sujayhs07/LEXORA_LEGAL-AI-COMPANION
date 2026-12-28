"""
AI Legal Intelligence Orchestrator (`AIEngine`).

What: Coordinates document analysis (plain-language summaries, risk detection, missing-clause
      audit), contract-grounded chat (`chat_rag`), and general citizen Voice/AI research
      assistance (`general_citizen_assistant`) using Gemini with resilient model fallback
      and deterministic offline fallback (`RAGEngine`).
Why: Gives ordinary citizens crystal-clear, everyday-language answers (including practical
     "what should I do/make next" steps) powered by Gemini when `GEMINI_API_KEY` is set,
     while staying 100% functional offline.
Used by: `app/api/analysis.py`, `app/api/chat.py`, and `app/api/voice.py`.
"""

import json
import logging
from typing import List, Dict, Any, Optional, Tuple
import httpx
from app.core.config import settings
from app.services.risk_detector import RiskDetector
from app.services.missing_clause_detector import MissingClauseDetector
from app.services.simplifier import DocumentSimplifier
from app.services.rag import RAGEngine

logger = logging.getLogger(__name__)

GEMINI_FALLBACK_MODELS: List[str] = [
    "gemini-3-flash-preview",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-flash-latest",
    "gemini-flash-lite-latest",
]

LANGUAGE_STYLE_INSTRUCTIONS: Dict[str, str] = {
    "en": (
        "Respond in very simple, warm everyday English (as if helping a friend who has zero legal background). "
        "Avoid heavy legal jargon like 'prima facie', 'liquidated damages', 'indemnify', or 'statutory validity'; "
        "if a legal word appears in the paper, immediately explain it in 3-5 plain words."
    ),
    "kn": (
        "Respond strictly in natural, easy-to-understand everyday spoken Kannada (ಕನ್ನಡ). "
        "Do NOT use stiff textbook or Sanskritized words. Keep sentences short and friendly so anyone can follow when listening."
    ),
    "hi": (
        "Respond strictly in natural, easy-to-understand everyday conversational Hindi (हिन्दी). "
        "Do NOT use heavy courtroom or bookish Hindi words. Keep sentences short and simple so anyone can understand when listening."
    ),
}


class AIEngine:
    _http_client: Optional[httpx.AsyncClient] = None

    @classmethod
    def _get_client(cls) -> httpx.AsyncClient:
        if cls._http_client is None or cls._http_client.is_closed:
            cls._http_client = httpx.AsyncClient(timeout=20.0)
        return cls._http_client

    @staticmethod
    def _candidate_models() -> List[str]:
        configured = (settings.DEFAULT_LLM_MODEL or "").strip()
        raw = [configured] + GEMINI_FALLBACK_MODELS if configured else GEMINI_FALLBACK_MODELS
        return list(dict.fromkeys(m for m in raw if m))

    @staticmethod
    async def _generate_with_gemini(
        prompt: str,
        temperature: float = 0.25,
        max_output_tokens: int = 2048,
        json_mode: bool = False,
        disable_thinking: bool = False,
    ) -> Optional[str]:
        """Calls Gemini `generateContent` using keep-alive pooling and resilient model fallback."""
        api_key = (settings.GEMINI_API_KEY or "").strip()
        if not api_key:
            return None

        generation_config: Dict[str, Any] = {
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
        }
        if json_mode:
            generation_config["response_mime_type"] = "application/json"
        if disable_thinking:
            generation_config["thinkingConfig"] = {"thinkingBudget": 0}

        client = AIEngine._get_client()
        for model_name in AIEngine._candidate_models():
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
            cfg = dict(generation_config)
            if "lite" in model_name.lower() and "thinkingConfig" in cfg:
                cfg.pop("thinkingConfig", None)

            payload = {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": cfg,
            }
            try:
                resp = await client.post(url, json=payload)
                if resp.status_code == 400 and "thinkingConfig" in cfg:
                    cfg.pop("thinkingConfig", None)
                    resp = await client.post(
                        url,
                        json={"contents": [{"parts": [{"text": prompt}]}], "generationConfig": cfg},
                    )
                if resp.status_code == 200:
                    data = resp.json()
                    text = (
                        data.get("candidates", [{}])[0]
                        .get("content", {})
                        .get("parts", [{}])[0]
                        .get("text", "")
                        .strip()
                    )
                    if text:
                        return text
                else:
                    logger.warning(f"Gemini model {model_name} returned {resp.status_code}; trying next fallback.")
            except Exception as exc:
                logger.warning(f"Gemini model {model_name} failed ({exc}); trying next fallback.")
        return None

    @staticmethod
    async def analyze_document(chunks: List[Dict[str, Any]], category: str) -> Dict[str, Any]:
        """
        Executes end-to-end document intelligence pipeline:
        1. Simplifies clauses into plain English, Kannada, and Hindi
        2. Detects high/medium/low severity legal risks with supporting evidence
        3. Identifies absent and incomplete protective clauses against standard checklists
        4. Detects ambiguous legalese and crafts citizen questions
        """
        full_text = "\n\n".join(c["content"] for c in chunks)

        risks = RiskDetector.analyze_chunks(chunks, category)
        missing_clauses = MissingClauseDetector.detect_missing_clauses(full_text, category)
        simplification = DocumentSimplifier.simplify(full_text, category, chunks)

        high_risk_count = sum(1 for r in risks if r["severity"] == "High")
        med_risk_count = sum(1 for r in risks if r["severity"] == "Medium")

        if high_risk_count >= 2:
            overall_risk = "High"
        elif high_risk_count == 1 or med_risk_count >= 2:
            overall_risk = "Elevated"
        elif med_risk_count >= 1 or len(missing_clauses) >= 2:
            overall_risk = "Moderate"
        else:
            overall_risk = "Low"

        result = {
            "summary_en": simplification["summary_en"],
            "summary_kn": simplification["summary_kn"],
            "summary_hi": simplification["summary_hi"],
            "overall_risk_level": overall_risk,
            "key_obligations": simplification["key_obligations"],
            "party_rights": simplification["party_rights"],
            "unclear_terms": simplification["unclear_terms"],
            "suggested_questions": simplification["suggested_questions"],
            "risks": risks,
            "missing_clauses": missing_clauses,
        }

        if settings.GEMINI_API_KEY:
            try:
                gemini_summary = await AIEngine._call_gemini_summary(full_text[:4500], category)
                if gemini_summary:
                    for key in ("summary_en", "summary_kn", "summary_hi"):
                        if gemini_summary.get(key):
                            result[key] = gemini_summary[key]
            except Exception as e:
                logger.warning(f"Gemini summary enrichment skipped: {e}")

        return result

    @staticmethod
    def _format_analysis_context(analysis_context: Optional[Dict[str, Any]]) -> str:
        """Compacts document summary, risks, and missing clauses into a concise prompt block."""
        if not analysis_context:
            return ""
        parts = []
        if analysis_context.get("title"):
            parts.append(f"Document Title: {analysis_context['title']} ({analysis_context.get('category', 'Contract')})")
        if analysis_context.get("overall_risk_level"):
            parts.append(f"Overall Risk Level: {analysis_context['overall_risk_level']}")
        if analysis_context.get("summary_en"):
            parts.append(f"Plain Summary: {analysis_context['summary_en'][:450]}")

        risks = analysis_context.get("risks") or []
        if risks:
            risk_lines = "; ".join(
                f"[{r.get('severity')}] {r.get('clause_reference')}: {r.get('explanation_en', '')[:140]}"
                for r in risks[:4]
            )
            parts.append(f"Detected Risks: {risk_lines}")

        missing = analysis_context.get("missing_clauses") or []
        if missing:
            missing_lines = "; ".join(
                f"{m.get('clause_name')} ({m.get('importance_level')}): {m.get('why_it_matters_en', '')[:120]}"
                for m in missing[:4]
            )
            parts.append(f"Missing Safeguards: {missing_lines}")

        return "\n".join(parts)

    @staticmethod
    async def chat_rag(
        chunks: List[Dict[str, Any]],
        query: str,
        history: List[Dict[str, Any]] = None,
        language: str = "en",
        analysis_context: Optional[Dict[str, Any]] = None,
    ) -> Tuple[str, List[Dict[str, Any]]]:
        """
        Document-grounded question answering with simple everyday wording and citations.
        Handles both clause questions AND practical next-step questions ("what to do/make later").
        """
        lang = language if language in LANGUAGE_STYLE_INSTRUCTIONS else "en"
        intent = RAGEngine.detect_query_intent(query)

        # Casual greetings ("hi", "hello", "thanks") get a natural casual reply—never search the PDF
        if intent == "casual":
            if settings.GEMINI_API_KEY:
                casual_prompt = (
                    f"You are LEXORA, a friendly, warm voice helper. {LANGUAGE_STYLE_INSTRUCTIONS[lang]}\n"
                    f"The user just said casually: '{query}'.\n"
                    f"Reply naturally and casually in 1-2 short sentences. Do NOT mention missing clauses, "
                    f"legal disclaimers, or say 'not found in the document'."
                )
                text = await AIEngine._generate_with_gemini(
                    casual_prompt,
                    temperature=0.5,
                    max_output_tokens=256,
                    disable_thinking=True,
                )
                if text:
                    return text, []
            return RAGEngine.casual_reply(query, language=lang, has_document=bool(chunks)), []

        relevant_chunks = RAGEngine.retrieve_relevant_chunks(chunks, query, top_k=3)

        if settings.GEMINI_API_KEY:
            try:
                context_passages = "\n\n".join(
                    f"[Clause: {c.get('clause_heading', 'Section')}, Page {c.get('page_number', 1)}]\n{c.get('content', '')}"
                    for c in (chunks[:6] if intent == "document_details" else relevant_chunks)
                )
                analysis_block = AIEngine._format_analysis_context(analysis_context)
                history_block = ""
                if history:
                    recent_turns = "\n".join(
                        f"{m.get('role', 'user').upper()}: {m.get('content', '')}"
                        for m in history[-6:]
                    )
                    history_block = f"RECENT CONVERSATION:\n{recent_turns}\n\n"

                intent_hint = (
                    "The user is asking for the DOCUMENT DETAILS ('What is in this document?'). "
                    "Reply in a clean, structured document-details format listing: Document Name & Type, Key Sections/Money Terms, Main Risks, and Missing Protections in very simple everyday words.\n"
                    if intent == "document_details"
                    else "Answer the specific question clearly and simply.\n"
                )

                prompt = (
                    f"You are LEXORA, a friendly, easy-to-understand legal helper for everyday citizens.\n"
                    f"INTENT DETECTED: {intent}. {intent_hint}"
                    f"LANGUAGE & TONE RULES:\n"
                    f"- {LANGUAGE_STYLE_INSTRUCTIONS[lang]}\n"
                    f"- Keep your answer short, clear, and easy to understand when heard aloud (around 60-130 words).\n"
                    f"- Use clean bullet points or numbered steps when listing document details or next steps.\n\n"
                    f"ANSWERING RULES:\n"
                    f"1. Base facts about the uploaded agreement strictly on the excerpts and audit findings below (never invent fake clauses or fake numbers).\n"
                    f"2. If the user asks practical next-step or preparation questions (like 'what I have to make later', 'what should I do next'), give concrete practical steps tailored to this contract.\n"
                    f"3. Mention the matching clause name and page number naturally if relevant (e.g., Page 1).\n"
                    f"4. Do NOT dump long boilerplate disclaimers on every turn.\n\n"
                    f"{('CONTRACT AUDIT SUMMARY:\n' + analysis_block + '\n\n') if analysis_block else ''}"
                    f"CONTRACT EXCERPTS:\n{context_passages}\n\n"
                    f"{history_block}"
                    f"USER QUESTION: {query}"
                )

                text = await AIEngine._generate_with_gemini(
                    prompt,
                    temperature=0.25,
                    max_output_tokens=1024,
                    disable_thinking=True,
                )
                if text:
                    citations = [
                        {
                            "page_number": c.get("page_number", 1),
                            "clause_heading": c.get("clause_heading", "Excerpt"),
                            "snippet": (c.get("content", "")[:180] + "...") if c.get("content") else "",
                        }
                        for c in relevant_chunks
                    ]
                    return text, citations
            except Exception as e:
                logger.warning(f"Gemini chat call failed, falling back to offline RAGEngine: {e}")

        return RAGEngine.synthesize_grounded_answer(
            chunks,
            query,
            language=lang,
            analysis_context=analysis_context,
        )

    @staticmethod
    async def general_citizen_assistant(
        query: str,
        history: List[Dict[str, Any]] = None,
        language: str = "en",
        doc_context: Optional[Dict[str, Any]] = None,
    ) -> str:
        """
        Gemini-powered research & plain-language assistant for general citizen questions
        such as 'what I have to make later', 'what documents are needed for a lease',
        or practical guidance when browsing LEXORA outside a single contract tab.
        """
        lang = language if language in LANGUAGE_STYLE_INSTRUCTIONS else "en"
        intent = RAGEngine.detect_query_intent(query)

        if intent == "casual":
            if settings.GEMINI_API_KEY:
                casual_prompt = (
                    f"You are LEXORA, a friendly, warm voice helper. {LANGUAGE_STYLE_INSTRUCTIONS[lang]}\n"
                    f"The user just said casually: '{query}'.\n"
                    f"Reply warmly and naturally in 1-2 short sentences without any legal jargon or disclaimers."
                )
                text = await AIEngine._generate_with_gemini(
                    casual_prompt,
                    temperature=0.5,
                    max_output_tokens=256,
                    disable_thinking=True,
                )
                if text:
                    return text
            return RAGEngine.casual_reply(query, language=lang, has_document=bool(doc_context))

        analysis_block = AIEngine._format_analysis_context(doc_context)
        history_block = ""
        if history:
            recent = "\n".join(
                f"{m.get('role', 'user').upper()}: {m.get('content', '')}"
                for m in history[-6:]
            )
            history_block = f"RECENT CONVERSATION:\n{recent}\n\n"

        prompt = (
            f"You are LEXORA, a kind, clear voice assistant helping everyday citizens in India understand contracts, paperwork, and next steps.\n"
            f"STYLE RULES:\n"
            f"- {LANGUAGE_STYLE_INSTRUCTIONS[lang]}\n"
            f"- Keep answers concise and natural to listen to (about 60-120 words, short clear sentences).\n"
            f"- Avoid markdown symbols like **, ##, or >.\n\n"
            f"TASK:\n"
            f"- Do helpful research-backed reasoning on the user's question.\n"
            f"- If they ask vague practical questions like 'what I have to make later', 'what should I do next', or 'what papers do I need', clearly break down practical steps in 1-2-3 order: (a) key documents or proofs to keep ready (e.g., ID proof, payment receipts, written notice/addendum, signed copy), (b) important checks before signing, and (c) how they can upload or check their contract right here in LEXORA.\n"
            f"- Never claim to be their official lawyer; end with a short 1-sentence friendly tip to confirm critical papers with an advocate.\n\n"
            f"{('CURRENT OPEN DOCUMENT CONTEXT:\n' + analysis_block + '\n\n') if analysis_block else ''}"
            f"{history_block}"
            f"USER QUESTION: {query}"
        )

        text = await AIEngine._generate_with_gemini(
            prompt,
            temperature=0.3,
            max_output_tokens=1024,
            disable_thinking=True,
        )
        if text:
            return text

        return RAGEngine.general_guidance_fallback(query, language=lang)

    @staticmethod
    async def _call_gemini_summary(text: str, category: str) -> Optional[Dict[str, str]]:
        """Calls Gemini JSON mode to produce warm, ultra-simple EN/KN/HI contract summaries."""
        prompt = (
            f"You are LEXORA. Explain this {category} contract in VERY SIMPLE, everyday language for an ordinary citizen with no legal background.\n"
            f"Avoid heavy legal words. Write 3-4 short, easy sentences covering: what this agreement is for, main money/notice rules, and the biggest watchout.\n"
            f"Return valid JSON only:\n"
            f"{{\"summary_en\": \"Simple everyday English...\", \"summary_kn\": \"Simple everyday spoken Kannada...\", \"summary_hi\": \"Simple everyday conversational Hindi...\"}}\n\n"
            f"DOCUMENT TEXT:\n{text}"
        )
        raw_json = await AIEngine._generate_with_gemini(
            prompt,
            temperature=0.2,
            max_output_tokens=2048,
            json_mode=True,
        )
        if not raw_json:
            return None
        return json.loads(raw_json)
