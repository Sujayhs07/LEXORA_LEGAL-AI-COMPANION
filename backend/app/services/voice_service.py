"""
Voice AI Provider Service (Deepgram Nova-3 STT + Murf AI TTS).

What: Server-side proxy client for Deepgram Speech-to-Text (`/v1/listen`) and
      Murf AI Text-to-Speech (`/v1/speech/voices`, `/v1/speech/generate`) across
      English (`en`), Kannada (`kn`), and Hindi (`hi`).
Why: Keeps third-party API keys strictly on the backend, provides cross-browser
     neural STT/TTS (including Firefox/Safari), and supports seamless fallback to
     browser Web Speech when API keys are omitted.
Used by: `app/api/voice.py` and `tests/test_backend.py`.
"""

import base64
import re
from typing import Dict, Any, List, Optional, Tuple
import httpx
from fastapi import HTTPException
from app.core.config import settings


LOCALE_MAP: Dict[str, str] = {
    "en": "en-IN",
    "kn": "kn-IN",
    "hi": "hi-IN",
}


class VoiceService:
    """Async adapter for Deepgram STT and Murf AI TTS."""

    _cached_voices: Optional[List[Dict[str, Any]]] = None

    @staticmethod
    def get_status() -> Dict[str, Any]:
        """Reports configured voice providers without exposing secret keys."""
        deepgram_enabled = bool(settings.DEEPGRAM_API_KEY.strip())
        murf_enabled = bool(settings.MURF_API_KEY.strip())
        return {
            "deepgram_enabled": deepgram_enabled,
            "murf_enabled": murf_enabled,
            "stt_provider": "deepgram" if deepgram_enabled else "browser",
            "tts_provider": "murf" if murf_enabled else "browser",
            "deepgram_model": settings.DEEPGRAM_MODEL,
        }

    @staticmethod
    def clean_text_for_tts(raw_text: str, language: str) -> str:
        """Strips Markdown clutter and normalizes Indian currency symbols for natural speech."""
        cleaned = re.sub(r"\*\*(.*?)\*\*", r"\1", raw_text or "")
        cleaned = re.sub(r"\*(.*?)\*", r"\1", cleaned)
        cleaned = re.sub(r"__(.*?)__", r"\1", cleaned)
        cleaned = re.sub(r"^>\s*", "", cleaned, flags=re.MULTILINE)
        cleaned = re.sub(r"^#{1,6}\s*", "", cleaned, flags=re.MULTILINE)
        cleaned = re.sub(r"`([^`]+)`", r"\1", cleaned)
        cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", cleaned)

        def _replace_currency(match: re.Match) -> str:
            num = match.group(1)
            if language == "kn":
                return f"{num} ರೂಪಾಯಿ"
            if language == "hi":
                return f"{num} रुपये"
            return f"{num} rupees"

        cleaned = re.sub(r"(?:INR|Rs\.?|₹)\s*([\d,]+)(?:\/-)?", _replace_currency, cleaned, flags=re.I)
        cleaned = re.sub(r"Legal Safety Note:.*$", "", cleaned, flags=re.I | re.S)
        cleaned = re.sub(r"\(ಗಮನಿಸಿ: ಇದು ಕೇವಲ ಶೈಕ್ಷಣಿಕ ಮಾಹಿತಿಯಾಗಿದ್ದು.*?\)", "", cleaned, flags=re.S)
        cleaned = re.sub(r"\(सूचना: यह केवल शैक्षिक मार्गदर्शन है.*?\)", "", cleaned, flags=re.S)
        cleaned = re.sub(r"\s{2,}", " ", cleaned.replace("\n", ". ")).strip()
        return cleaned[:2900]

    @staticmethod
    async def transcribe_audio(
        audio_bytes: bytes,
        content_type: str = "audio/webm",
        language: str = "en",
    ) -> Dict[str, Any]:
        """Transcribes user microphone audio via Deepgram REST API (`/v1/listen`)."""
        api_key = settings.DEEPGRAM_API_KEY.strip()
        if not api_key:
            raise HTTPException(status_code=503, detail="Deepgram STT is not configured.")
        if not audio_bytes:
            raise HTTPException(status_code=400, detail="Empty audio recording.")

        dg_lang = language if language in ("en", "hi", "kn") else "en"
        base_ct = (content_type or "audio/webm").split(";")[0].strip() or "audio/webm"
        headers = {
            "Authorization": f"Token {api_key}",
            "Content-Type": base_ct,
        }

        async with httpx.AsyncClient(timeout=25.0) as client:
            params = {
                "model": settings.DEEPGRAM_MODEL or "nova-3",
                "smart_format": "true",
                "punctuate": "true",
                "language": dg_lang,
            }
            resp = await client.post(
                "https://api.deepgram.com/v1/listen",
                params=params,
                headers=headers,
                content=audio_bytes,
            )

            # Retry with Deepgram multilingual mode if explicit code triggers a model-language error
            if resp.status_code == 400 and dg_lang != "multi":
                retry_params = {
                    "model": settings.DEEPGRAM_MODEL or "nova-3",
                    "smart_format": "true",
                    "punctuate": "true",
                    "language": "multi",
                }
                resp = await client.post(
                    "https://api.deepgram.com/v1/listen",
                    params=retry_params,
                    headers=headers,
                    content=audio_bytes,
                )

        if resp.status_code >= 400:
            raise HTTPException(
                status_code=502,
                detail=f"Deepgram STT failed ({resp.status_code}): {resp.text[:240]}",
            )

        data = resp.json()
        alt = (
            data.get("results", {})
            .get("channels", [{}])[0]
            .get("alternatives", [{}])[0]
        )
        transcript = (alt.get("transcript") or "").strip()
        return {
            "transcript": transcript,
            "confidence": alt.get("confidence", 0.0),
            "language": dg_lang,
            "provider": "deepgram",
        }

    @classmethod
    async def _fetch_murf_voices(cls, api_key: str) -> List[Dict[str, Any]]:
        """Fetches and caches Murf AI's available voice catalog."""
        if cls._cached_voices is not None:
            return cls._cached_voices

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                "https://api.murf.ai/v1/speech/voices",
                headers={"api-key": api_key, "Accept": "application/json"},
            )
        if resp.status_code >= 400:
            return []

        payload = resp.json()
        voices = payload if isinstance(payload, list) else payload.get("voices", [])
        if isinstance(voices, list):
            cls._cached_voices = voices
            return voices
        return []

    @classmethod
    async def resolve_voice(cls, language: str, api_key: str) -> Tuple[str, str]:
        """Selects the best Murf voiceId + target locale for English, Kannada, or Hindi."""
        lang = language if language in LOCALE_MAP else "en"
        target_locale = LOCALE_MAP[lang]

        override_map = {
            "en": settings.MURF_VOICE_EN.strip(),
            "hi": settings.MURF_VOICE_HI.strip(),
            "kn": settings.MURF_VOICE_KN.strip(),
        }
        if override_map.get(lang):
            return override_map[lang], target_locale

        voices = await cls._fetch_murf_voices(api_key)

        # 1. Exact native locale match (e.g., kn-IN, hi-IN, en-IN)
        for v in voices:
            if str(v.get("locale", "")).lower() == target_locale.lower() and v.get("voiceId"):
                return str(v["voiceId"]), target_locale

        # 2. Multi-native supportedLocales match
        for v in voices:
            supported = v.get("supportedLocales") or {}
            if isinstance(supported, dict) and target_locale in supported and v.get("voiceId"):
                return str(v["voiceId"]), target_locale

        # 3. Language-prefix match (e.g., en-US fallback)
        for v in voices:
            if str(v.get("locale", "")).lower().startswith(lang) and v.get("voiceId"):
                return str(v["voiceId"]), target_locale

        # 4. Safe fallback voice identifier if voice discovery returned empty
        if voices and voices[0].get("voiceId"):
            return str(voices[0]["voiceId"]), target_locale
        return "en-IN-aarav", target_locale

    @classmethod
    async def synthesize_speech(
        cls,
        text: str,
        language: str = "en",
        rate: float = 1.0,
    ) -> Tuple[bytes, str]:
        """Synthesizes clean MP3 audio via Murf AI (`/v1/speech/generate`) and returns (bytes, voice_id)."""
        api_key = settings.MURF_API_KEY.strip()
        if not api_key:
            raise HTTPException(status_code=503, detail="Murf AI TTS is not configured.")

        clean_text = cls.clean_text_for_tts(text, language)
        if not clean_text:
            raise HTTPException(status_code=400, detail="No speakable text provided.")

        voice_id, target_locale = await cls.resolve_voice(language, api_key)
        murf_rate = max(-50, min(50, int(round((rate - 1.0) * 100))))

        payload: Dict[str, Any] = {
            "text": clean_text,
            "voiceId": voice_id,
            "format": "MP3",
            "rate": murf_rate,
            "multiNativeLocale": target_locale,
        }
        if settings.MURF_MODEL.strip():
            payload["modelVersion"] = settings.MURF_MODEL.strip()

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://api.murf.ai/v1/speech/generate",
                headers={
                    "api-key": api_key,
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                json=payload,
            )

            # Retry without multiNativeLocale if chosen voice rejects it
            if resp.status_code == 400 and "multiNativeLocale" in payload:
                fallback_payload = {k: v for k, v in payload.items() if k != "multiNativeLocale"}
                resp = await client.post(
                    "https://api.murf.ai/v1/speech/generate",
                    headers={
                        "api-key": api_key,
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                    },
                    json=fallback_payload,
                )

            if resp.status_code >= 400:
                raise HTTPException(
                    status_code=502,
                    detail=f"Murf AI TTS failed ({resp.status_code}): {resp.text[:240]}",
                )

            data = resp.json()
            encoded = data.get("encodedAudio")
            if encoded:
                return base64.b64decode(encoded), voice_id

            audio_url = data.get("audioFile")
            if not audio_url:
                raise HTTPException(status_code=502, detail="Murf AI did not return audio output.")

            audio_resp = await client.get(audio_url)
            if audio_resp.status_code >= 400:
                raise HTTPException(status_code=502, detail="Failed to download generated Murf audio.")

            return audio_resp.content, voice_id
