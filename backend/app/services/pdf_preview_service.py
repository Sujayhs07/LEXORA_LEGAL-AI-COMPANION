"""
Structural PDF Missing-Clause Insertion Preview Builder (`PdfPreviewService`).

What: Maps each `MissingClauseFinding` (and inline `RiskFinding` highlights) to the exact
      section and page inside the uploaded document (`DocumentChunk` sequence), generating
      a structured page-by-page blueprint showing what is missing and where it should be added.
Why: Powers the dedicated structural PDF preview page (`/pdf-preview/[id]`) so citizens can
     visually see their contract page-by-page with "+ ADD MISSING CLAUSE HERE" slots
     without cluttering Studio or modifying their original uploaded file.
Used by: `app/api/analysis.py` (`GET /analysis/{document_id}/pdf-preview`).
"""

import re
from typing import Any, Dict, List, Optional, Tuple


ANCHOR_TOPIC_RULES = [
    (
        ("deposit", "refund"),
        ("deposit", "security", "refund", "earnest", "advance"),
        "Placed right after the Security Deposit terms so the refund deadline is next to the payment rule.",
        "ಠೇವಣಿ ಷರತ್ತಿನ ತಕ್ಷಣದ ನಂತರ ಇದನ್ನು ಸೇರಿಸುವುದರಿಂದ ಮರುಪಾವತಿ ಗಡುವು ಸ್ಪಷ್ಟವಾಗಿರುತ್ತದೆ.",
        "जमा राशि वाली शर्त के ठीक बाद इसे जोड़ने से पैसे वापसी की तारीख साफ लिखी रहेगी।",
    ),
    (
        ("inspection", "privacy", "entry", "notice"),
        ("enter", "entry", "inspection", "premises", "access", "landlord"),
        "Placed after the entry/inspection clause so advance notice protects your privacy.",
        "ಪ್ರವೇಶ/ಪರಿಶೀಲನಾ ಷರತ್ತಿನ ನಂತರ ಸೇರಿಸುವುದರಿಂದ ಪೂರ್ವ ಸೂಚನೆ ಕಡ್ಡಾಯವಾಗುತ್ತದೆ.",
        "प्रवेश या निरीक्षण वाली शर्त के बाद जोड़ने से पहले नोटिस देना ज़रूरी हो जाएगा।",
    ),
    (
        ("repair", "maintenance", "utilities", "wear"),
        ("repair", "maintenance", "upkeep", "utilities", "water", "electricity"),
        "Placed after maintenance rules to clearly split major structural repairs vs. daily upkeep.",
        "ನಿರ್ವಹಣಾ ಷರತ್ತಿನ ನಂತರ ಸೇರಿಸುವುದರಿಂದ ದೊಡ್ಡ ದುರಸ್ತಿ ಯಾರ ಜವಾಬ್ದಾರಿ ಎಂದು ಸ್ಪಷ್ಟವಾಗುತ್ತದೆ.",
        "रखरखाव वाले हिस्से के बाद जोड़ने से बड़ी मरम्मत की जिम्मेदारी साफ तय हो जाएगी।",
    ),
    (
        ("terminat", "notice", "cure", "severance", "probation"),
        ("terminat", "lock-in", "notice", "resign", "probation", "exit", "cancel"),
        "Placed right after termination/exit rules so both sides get equal notice and time to fix issues.",
        "ಒಪ್ಪಂದ ರದ್ದತಿ ಷರತ್ತಿನ ನಂತರ ಸೇರಿಸುವುದರಿಂದ ಎರಡೂ ಪಕ್ಷಗಳಿಗೆ ಸಮಾನ ನೋಟಿಸ್ ಅವಧಿ ಸಿಗುತ್ತದೆ.",
        "समाप्ति या इस्तीफे वाले हिस्से के बाद जोड़ने से दोनों तरफ बराबर नोटिस समय मिलेगा।",
    ),
    (
        ("salary", "overtime", "working hours", "compensation"),
        ("salary", "remuneration", "pay", "hours", "duties", "compensation"),
        "Placed next to salary and working-hour terms to prevent unpaid extra work.",
        "ವೇತನ ಮತ್ತು ಕೆಲಸದ ಸಮಯದ ಷರತ್ತಿನ ಪಕ್ಕದಲ್ಲಿ ಸೇರಿಸುವುದರಿಂದ ಹೆಚ್ಚುವರಿ ಕೆಲಸದ ನಿಯಮ ಸ್ಪಷ್ಟವಾಗುತ್ತದೆ.",
        "वेतन और काम के घंटों वाली शर्त के पास जोड़ने से बिना भुगतान अतिरिक्त काम रुकेगा।",
    ),
    (
        ("confidential", "exclusion", "return", "deletion", "public"),
        ("confidential", "proprietary", "disclosure", "secret", "nda", "data"),
        "Placed after confidentiality terms to define a fair time limit and what happens to files later.",
        "ಗೌಪ್ಯತಾ ಷರತ್ತಿನ ನಂತರ ಸೇರಿಸುವುದರಿಂದ ನಿಗದಿತ ಅವಧಿ ಮತ್ತು ದಾಖಲೆ ಮರಳಿಸುವ ನಿಯಮ ಸ್ಪಷ್ಟವಾಗುತ್ತದೆ.",
        "गोपनीयता वाले हिस्से के बाद जोड़ने से समय-सीमा और फाइल वापसी नियम साफ हो जाएंगे।",
    ),
    (
        ("emi", "grace", "prepayment", "foreclosure", "apr", "loan"),
        ("emi", "loan", "interest", "default", "repayment", "installment"),
        "Placed after loan repayment terms so grace period and early closure rules sit together.",
        "ಸಾಲ ಮರುಪಾವತಿ ಷರತ್ತಿನ ನಂತರ ಸೇರಿಸುವುದರಿಂದ ಗ್ರೇಸ್ ಅವಧಿ ಮತ್ತು ಮುಂಗಡ ಪಾವತಿ ನಿಯಮ ಸ್ಪಷ್ಟವಾಗುತ್ತದೆ.",
        "ऋण किस्त वाली शर्त के बाद जोड़ने से ग्रेस पीरियड और प्रीपेमेंट नियम एक साथ रहेंगे।",
    ),
    (
        ("dispute", "jurisdiction", "arbitration", "governing", "force majeure", "indemnity", "liability"),
        ("dispute", "arbitration", "jurisdiction", "governing", "law", "court", "liability"),
        "Placed near the closing legal/dispute section before signatures.",
        "ಸಹಿಗಳ ಮೊದಲು ಕೊನೆಯ ಕಾನೂನು/ವಿವಾದ ವಿಭಾಗದ ಬಳಿ ಸೇರಿಸುವುದು ಸೂಕ್ತವಾಗಿದೆ.",
        "दस्तखत से पहले अंतिम कानूनी या विवाद निवारण भाग के पास जोड़ना सबसे सही है।",
    ),
]


class PdfPreviewService:
    """Builds a structured page-by-page document layout with exact missing-clause insertion points."""

    @staticmethod
    def _find_signature_chunk_index(chunks: List[Dict[str, Any]]) -> Optional[int]:
        """Returns index of the chunk immediately preceding signatures, if a signature block exists."""
        for idx, c in enumerate(chunks):
            txt = (c.get("content", "") + " " + (c.get("clause_heading") or "")).lower()
            if re.search(r'\b(in witness whereof|signed\s+and\s+delivered|signatures?|executed\s+by)\b', txt):
                return max(0, idx - 1) if idx > 0 else idx
        return None

    @staticmethod
    def _match_anchor_chunk(
        missing_item: Dict[str, Any],
        chunks: List[Dict[str, Any]],
        sig_prev_idx: Optional[int],
    ) -> Tuple[int, str, str, str]:
        """
        Finds the best chunk index after which a missing clause should be inserted,
        returning (chunk_index, reason_en, reason_kn, reason_hi).
        """
        if not chunks:
            return (
                0,
                "Add as a new numbered clause in your agreement.",
                "ನಿಮ್ಮ ಒಪ್ಪಂದದಲ್ಲಿ ಹೊಸ ಕ್ರಮಸಂಖ್ಯೆಯ ಷರತ್ತಾಗಿ ಸೇರಿಸಿ.",
                "अपने समझौते में एक नए क्रमांकित खंड के रूप में जोड़ें।",
            )

        name_lower = (missing_item.get("clause_name") or "").lower()
        selected_keywords: Tuple[str, ...] = ()
        reason_en = "Add before the signature section so this safeguard becomes legally binding."
        reason_kn = "ಈ ರಕ್ಷಣಾ ಷರತ್ತು ಕಾನೂನುಬದ್ಧವಾಗಲು ಸಹಿ ವಿಭಾಗದ ಮೊದಲು ಸೇರಿಸಿ."
        reason_hi = "दस्तखत वाले हिस्से से ठीक पहले इसे जोड़ें ताकि यह सुरक्षा पक्की लागू हो सके।"

        for name_keys, chunk_keys, r_en, r_kn, r_hi in ANCHOR_TOPIC_RULES:
            if any(k in name_lower for k in name_keys):
                selected_keywords = chunk_keys
                reason_en, reason_kn, reason_hi = r_en, r_kn, r_hi
                break

        best_idx = -1
        best_hits = 0
        if selected_keywords:
            for idx, c in enumerate(chunks):
                haystack = ((c.get("clause_heading") or "") + " " + (c.get("content") or "")).lower()
                hits = sum(1 for kw in selected_keywords if kw in haystack)
                if hits > best_hits:
                    best_hits = hits
                    best_idx = idx

        if best_idx >= 0:
            return best_idx, reason_en, reason_kn, reason_hi

        fallback_idx = sig_prev_idx if sig_prev_idx is not None else len(chunks) - 1
        return fallback_idx, reason_en, reason_kn, reason_hi

    @staticmethod
    def build_preview(
        document_id: int,
        title: str,
        category: str,
        overall_risk_level: str,
        chunks: List[Dict[str, Any]],
        risks: List[Dict[str, Any]],
        missing_clauses: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        """Generates a structured page-by-page preview showing existing PDF blocks and AI insertion slots."""
        sig_prev_idx = PdfPreviewService._find_signature_chunk_index(chunks)

        # Map inline risk warnings to chunks by page + snippet overlap
        chunk_risks: Dict[int, List[Dict[str, Any]]] = {idx: [] for idx in range(len(chunks))}
        for r in risks:
            r_page = r.get("page_number", 1)
            r_text = (r.get("original_text") or "").strip().lower()[:45]
            matched_idx = None
            for idx, c in enumerate(chunks):
                if c.get("page_number", 1) == r_page and r_text and r_text in (c.get("content") or "").lower():
                    matched_idx = idx
                    break
            if matched_idx is None:
                for idx, c in enumerate(chunks):
                    if c.get("page_number", 1) == r_page:
                        matched_idx = idx
                        break
            if matched_idx is not None:
                chunk_risks[matched_idx].append({
                    "id": r.get("id"),
                    "severity": r.get("severity"),
                    "clause_reference": r.get("clause_reference"),
                    "explanation_en": r.get("explanation_en"),
                    "explanation_kn": r.get("explanation_kn"),
                    "explanation_hi": r.get("explanation_hi"),
                })

        # Map each missing clause to its optimal PDF insertion position
        chunk_insertions: Dict[int, List[Dict[str, Any]]] = {idx: [] for idx in range(len(chunks))}
        insertion_index_items: List[Dict[str, Any]] = []

        for mc_idx, mc in enumerate(missing_clauses):
            anchor_idx, reason_en, reason_kn, reason_hi = PdfPreviewService._match_anchor_chunk(
                mc, chunks, sig_prev_idx
            )
            anchor_chunk = chunks[anchor_idx] if chunks else None
            target_page = anchor_chunk.get("page_number", 1) if anchor_chunk else 1
            anchor_heading = (
                anchor_chunk.get("clause_heading") or f"Section {anchor_idx + 1}"
                if anchor_chunk
                else "End of Document"
            )
            insert_id = f"insert-{mc.get('id') or (mc_idx + 1)}"

            insertion_payload = {
                "insertion_id": insert_id,
                "missing_clause_id": mc.get("id") or (mc_idx + 1),
                "clause_name": mc.get("clause_name"),
                "status": mc.get("status", "Absent"),
                "clause_type": mc.get("clause_type", "Recommended"),
                "importance_level": mc.get("importance_level", "Moderate"),
                "target_page": target_page,
                "insert_after_heading": anchor_heading,
                "insert_position_label": f"Add after \"{anchor_heading}\" (Page {target_page})",
                "anchor_reason_en": reason_en,
                "anchor_reason_kn": reason_kn,
                "anchor_reason_hi": reason_hi,
                "why_it_matters_en": mc.get("why_it_matters_en"),
                "why_it_matters_kn": mc.get("why_it_matters_kn"),
                "why_it_matters_hi": mc.get("why_it_matters_hi"),
                "recommended_standard_language": mc.get("recommended_standard_language"),
            }

            if chunks:
                chunk_insertions[anchor_idx].append(insertion_payload)
            insertion_index_items.append(insertion_payload)

        # Group into visual PDF pages
        pages_map: Dict[int, List[Dict[str, Any]]] = {}
        for idx, c in enumerate(chunks):
            p_num = c.get("page_number", 1)
            pages_map.setdefault(p_num, []).append({
                "chunk_id": c.get("id", idx),
                "chunk_index": idx,
                "clause_heading": c.get("clause_heading") or f"Clause {idx + 1}",
                "content": c.get("content", ""),
                "inline_risks": chunk_risks.get(idx, []),
                "missing_insertions_after": chunk_insertions.get(idx, []),
            })

        pages = [
            {"page_number": p_num, "blocks": pages_map[p_num]}
            for p_num in sorted(pages_map.keys())
        ]

        return {
            "document_id": document_id,
            "title": title,
            "category": category,
            "overall_risk_level": overall_risk_level,
            "total_pages": len(pages) or 1,
            "total_missing_additions": len(missing_clauses),
            "insertion_outline": insertion_index_items,
            "pages": pages,
        }
