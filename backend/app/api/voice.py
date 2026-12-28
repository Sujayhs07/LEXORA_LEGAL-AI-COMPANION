"""
Voice Agent API Router (`/api/v1/voice`).

What: Exposes provider status discovery (`/status`), Deepgram STT transcription (`/stt`),
      and Murf AI neural TTS synthesis (`/tts`) for English, Kannada, and Hindi.
Why: Enables high-accuracy server-side neural speech across all browsers while keeping
     Deepgram and Murf API keys secured in backend `.env` configuration.
Used by: Mounted in `main.py`; consumed by `frontend/src/lib/api.ts` and `voice-engine.ts`.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.document import Document
from app.models.user import User
from app.services.ai_engine import AIEngine
from app.services.voice_service import VoiceService

router = APIRouter(prefix="/voice", tags=["Voice AI Agent"])


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=5000)
    language: str = Field(default="en", pattern="^(en|kn|hi)$")
    rate: float = Field(default=1.0, ge=0.5, le=2.0)
    voice_id: str | None = Field(default=None, max_length=64)


class VoiceHistoryTurn(BaseModel):
    role: str
    content: str


class VoiceAssistantRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    language: str = Field(default="en", pattern="^(en|kn|hi)$")
    document_id: Optional[int] = None
    history: List[VoiceHistoryTurn] = Field(default_factory=list)


@router.get("/status")
def voice_provider_status():
    """Returns whether Deepgram STT and Murf TTS are active on the server."""
    return VoiceService.get_status()


@router.post("/stt")
async def speech_to_text(
    audio: UploadFile = File(...),
    language: str = Form(default="en"),
    current_user: User = Depends(get_current_user),
):
    """Transcribes recorded citizen microphone audio using Deepgram Nova-3."""
    audio_bytes = await audio.read()
    return await VoiceService.transcribe_audio(
        audio_bytes=audio_bytes,
        content_type=audio.content_type or "audio/webm",
        language=language,
    )


@router.post("/tts")
async def text_to_speech(
    payload: TTSRequest,
    current_user: User = Depends(get_current_user),
):
    """Synthesizes natural EN/KN/HI audio via Murf AI and streams MP3 bytes."""
    mp3_bytes, voice_id = await VoiceService.synthesize_speech(
        text=payload.text,
        language=payload.language,
        rate=payload.rate,
        voice_id=payload.voice_id,
    )
    return Response(
        content=mp3_bytes,
        media_type="audio/mpeg",
        headers={
            "X-Voice-Provider": "murf",
            "X-Voice-Id": voice_id,
            "Cache-Control": "no-store",
        },
    )


@router.post("/assistant")
async def voice_general_assistant(
    payload: VoiceAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Answers broad citizen legal, paperwork, and next-step questions ("what I have to make later")
    in very simple everyday language via Gemini (with offline fallback).
    """
    doc_context = None
    if payload.document_id is not None:
        doc = (
            db.query(Document)
            .filter(Document.id == payload.document_id, Document.user_id == current_user.id)
            .first()
        )
        if doc:
            doc_context = {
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

    history_data = [{"role": h.role, "content": h.content} for h in payload.history[-6:]]
    answer = await AIEngine.general_citizen_assistant(
        query=payload.message,
        history=history_data,
        language=payload.language,
        doc_context=doc_context,
    )
    return {"answer": answer, "language": payload.language}
