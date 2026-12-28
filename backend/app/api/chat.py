"""
Document-Grounded RAG Chat API Router (`/api/v1/chat`).

What: Accepts citizen questions in English (`en`), Kannada (`kn`), or Hindi (`hi`),
      passes document chunks + recent conversation history to `AIEngine.chat_rag`,
      and persists both user and assistant messages with clause citations.
Why: Enables interactive Q&A strictly grounded in the uploaded contract's passages.
Used by: Mounted in `main.py`; called by the "AI Guidance" tab in `studio/[id]/page.tsx`.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.document import Document, ChatMessage
from app.schemas.chat import ChatMessageCreate, ChatMessageResponse, ChatHistoryResponse
from app.services.ai_engine import AIEngine
from app.services.rag import RAGEngine

router = APIRouter(prefix="/chat", tags=["AI Legal Assistant"])

@router.post("/{document_id}/message", response_model=ChatMessageResponse)
async def send_chat_message(
    document_id: int,
    payload: ChatMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Stores the user's question, synthesizes a grounded answer with citations, and persists the reply."""
    doc = db.query(Document).filter(Document.id == document_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    # Fetch recent conversation history for multi-turn context
    recent_msgs = (
        db.query(ChatMessage)
        .filter(ChatMessage.document_id == doc.id)
        .order_by(ChatMessage.created_at.desc())
        .limit(6)
        .all()
    )
    history_data = [
        {"role": m.role, "content": m.content}
        for m in reversed(recent_msgs)
    ]

    # Record user message
    user_msg = ChatMessage(
        document_id=doc.id,
        user_id=current_user.id,
        role="user",
        language=payload.language or "en",
        content=payload.message,
        citations=[]
    )
    db.add(user_msg)
    db.commit()

    # Prepare chunks + optional document audit context so AI can answer practical next-step questions
    chunks_data = [
        {
            "page_number": c.page_number,
            "clause_heading": c.clause_heading,
            "content": c.content
        }
        for c in doc.chunks
    ]

    analysis_context = None
    if doc.analysis or doc.risks or doc.missing_clauses:
        analysis_context = {
            "title": doc.title,
            "category": doc.category,
            "overall_risk_level": doc.analysis.overall_risk_level if doc.analysis else "Unknown",
            "summary_en": doc.analysis.summary_en if doc.analysis else "",
            "risks": [
                {
                    "severity": r.severity,
                    "clause_reference": r.clause_reference,
                    "explanation_en": r.explanation_en,
                }
                for r in (doc.risks or [])
            ],
            "missing_clauses": [
                {
                    "clause_name": mc.clause_name,
                    "importance_level": mc.importance_level,
                    "why_it_matters_en": mc.why_it_matters_en,
                }
                for mc in (doc.missing_clauses or [])
            ],
        }

    # Retrieve answer + citations via AIEngine
    answer, citations = await AIEngine.chat_rag(
        chunks=chunks_data,
        query=payload.message,
        history=history_data,
        language=payload.language or "en",
        analysis_context=analysis_context,
    )

    # Record assistant message
    asst_msg = ChatMessage(
        document_id=doc.id,
        user_id=current_user.id,
        role="assistant",
        language=payload.language or "en",
        content=answer,
        citations=citations
    )
    db.add(asst_msg)
    db.commit()
    db.refresh(asst_msg)

    return asst_msg

@router.get("/{document_id}/history", response_model=ChatHistoryResponse)
def get_chat_history(
    document_id: int,
    language: Optional[str] = Query(default=None, description="Optional target display language: en, kn, or hi"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns chronological chat messages for a document owned by the caller.
    When `language` is supplied (`en`/`kn`/`hi`), assistant replies asked in another
    language are dynamically re-synthesized via RAGEngine so switching UI language
    updates existing AI Guidance answers immediately.
    """
    doc = db.query(Document).filter(Document.id == document_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    messages = (
        db.query(ChatMessage)
        .filter(ChatMessage.document_id == document_id)
        .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        .all()
    )

    target_lang = language if language in ("en", "kn", "hi") else None
    if not target_lang:
        return ChatHistoryResponse(document_id=document_id, messages=messages)

    chunks_data = [
        {
            "page_number": c.page_number,
            "clause_heading": c.clause_heading,
            "content": c.content,
        }
        for c in doc.chunks
    ]

    localized_messages: List[ChatMessageResponse] = []
    last_user_query = ""
    for m in messages:
        if m.role == "user":
            last_user_query = m.content
            localized_messages.append(ChatMessageResponse.model_validate(m))
        elif m.role == "assistant" and m.language != target_lang and last_user_query and chunks_data:
            answer, citations = RAGEngine.synthesize_grounded_answer(
                chunks_data,
                last_user_query,
                language=target_lang,
            )
            localized_messages.append(
                ChatMessageResponse(
                    id=m.id,
                    role=m.role,
                    language=target_lang,
                    content=answer,
                    citations=citations,
                    created_at=m.created_at,
                )
            )
        else:
            localized_messages.append(ChatMessageResponse.model_validate(m))

    return ChatHistoryResponse(
        document_id=document_id,
        messages=localized_messages
    )
