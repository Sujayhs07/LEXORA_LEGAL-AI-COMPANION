"""
Voice Agent API Router (`/api/v1/voice`).

What: Exposes provider status discovery (`/status`), Deepgram STT transcription (`/stt`),
      and Murf AI neural TTS synthesis (`/tts`) for English, Kannada, and Hindi.
Why: Enables high-accuracy server-side neural speech across all browsers while keeping
     Deepgram and Murf API keys secured in backend `.env` configuration.
Used by: Mounted in `main.py`; consumed by `frontend/src/lib/api.ts` and `voice-engine.ts`.
"""

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from app.api.deps import get_current_user
from app.models.user import User
from app.services.voice_service import VoiceService

router = APIRouter(prefix="/voice", tags=["Voice AI Agent"])


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=5000)
    language: str = Field(default="en", pattern="^(en|kn|hi)$")
    rate: float = Field(default=1.0, ge=0.5, le=2.0)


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
