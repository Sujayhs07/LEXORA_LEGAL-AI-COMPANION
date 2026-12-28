"""
Voice AI Provider Service (Deepgram Nova-3 STT + Murf AI Falcon TTS).

What: Server-side proxy client for Deepgram Speech-to-Text (`/v1/listen`) and
      Murf AI Falcon streaming Text-to-Speech (`https://global.api.murf.ai/v1/speech/stream`)
      using MultiNative Indic voices (`Anisha` and `Nikhil`) across English (`en-IN`),
      Kannada (`kn-IN`), and Hindi (`hi-IN`).
Why: Keeps third-party API keys strictly on the backend, delivers sub-second neural
     Indian speech across all browsers, and falls back gracefully if keys are unset.
Used by: `app/api/voice.py` and `tests/test_backend.py`.
"""

from collections import OrderedDict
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

FALCON_VOICES: List[str] = ["Anisha", "Nikhil"]


class VoiceService:
    """Async adapter for Deepgram STT and Murf AI Falcon TTS with keep-alive pooling & caching."""

    _cached_voices: Optional[List[Dict[str, Any]]] = None
    _http_client: Optional[httpx.AsyncClient] = None
    _tts_cache: "OrderedDict[Tuple[str, str, str], bytes]" = OrderedDict()

    @classmethod
    def _get_client(cls) -> httpx.AsyncClient:
        if cls._http_client is None or cls._http_client.is_closed:
            cls._http_client = httpx.AsyncClient(timeout=30.0)
        return cls._http_client

    @staticmethod
    def get_status() -> Dict[str, Any]:
        """Reports configured voice providers and active Murf Falcon voices without exposing keys."""
        deepgram_enabled = bool(settings.DEEPGRAM_API_KEY.strip())
        murf_enabled = bool(settings.MURF_API_KEY.strip())
        return {
            "deepgram_enabled": deepgram_enabled,
            "murf_enabled": murf_enabled,
            "stt_provider": "deepgram" if deepgram_enabled else "browser",
            "tts_provider": "murf" if murf_enabled else "browser",
            "deepgram_model": settings.DEEPGRAM_MODEL,
            "murf_model": settings.MURF_MODEL or "Falcon",
            "murf_voices": FALCON_VOICES,
            "default_voices": {
                "en": settings.MURF_VOICE_EN.strip() or "Anisha",
                "hi": settings.MURF_VOICE_HI.strip() or "Anisha",
                "kn": settings.MURF_VOICE_KN.strip() or "Nikhil",
            },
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

        client = VoiceService._get_client()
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
    async def resolve_voice(
        cls,
        language: str,
        api_key: str,
        requested_voice_id: Optional[str] = None,
    ) -> Tuple[str, str]:
        """Selects the Murf voiceId (`Anisha`, `Nikhil`, etc.) and locale for EN/KN/HI."""
        lang = language if language in LOCALE_MAP else "en"
        target_locale = LOCALE_MAP[lang]

        if requested_voice_id and requested_voice_id.strip():
            return requested_voice_id.strip(), target_locale

        override_map = {
            "en": settings.MURF_VOICE_EN.strip() or "Anisha",
            "hi": settings.MURF_VOICE_HI.strip() or "Anisha",
            "kn": settings.MURF_VOICE_KN.strip() or "Nikhil",
        }
        if override_map.get(lang):
            return override_map[lang], target_locale

        voices = await cls._fetch_murf_voices(api_key)
        for v in voices:
            if str(v.get("locale", "")).lower() == target_locale.lower() and v.get("voiceId"):
                return str(v["voiceId"]), target_locale
        return "Anisha", target_locale

    @classmethod
    async def _synthesize_falcon_stream(
        cls,
        client: httpx.AsyncClient,
        api_key: str,
        clean_text: str,
        voice_id: str,
        target_locale: str,
        model_name: str,
    ) -> Optional[bytes]:
        """Calls Murf Falcon HTTP streaming endpoint (`/v1/speech/stream`) for low-latency MP3 audio."""
        headers = {
            "api-key": api_key,
            "Content-Type": "application/json",
        }

        # Try Murf Playground exact casing first, then uppercase/versioned fallback
        candidate_models = list(dict.fromkeys([model_name, "Falcon", "FALCON", "falcon-2.1"]))
        last_resp = None

        for m in candidate_models:
            payload = {
                "text": clean_text,
                "voiceId": voice_id,
                "model": m,
                "locale": target_locale,
                "multiNativeLocale": target_locale,
                "format": "MP3",
            }
            resp = await client.post(
                "https://global.api.murf.ai/v1/speech/stream",
                headers=headers,
                json=payload,
            )
            last_resp = resp
            if resp.status_code == 200 and resp.content:
                return resp.content

            # Retry without multiNativeLocale if endpoint rejects the redundant field
            if resp.status_code == 400:
                compact_payload = {
                    "text": clean_text,
                    "voiceId": voice_id,
                    "model": m,
                    "locale": target_locale,
                    "format": "MP3",
                }
                resp2 = await client.post(
                    "https://global.api.murf.ai/v1/speech/stream",
                    headers=headers,
                    json=compact_payload,
                )
                last_resp = resp2
                if resp2.status_code == 200 and resp2.content:
                    return resp2.content

        if last_resp is not None and last_resp.status_code >= 400:
            raise HTTPException(
                status_code=502,
                detail=f"Murf Falcon TTS failed ({last_resp.status_code}): {last_resp.text[:240]}",
            )
        return None

    @classmethod
    async def synthesize_speech(
        cls,
        text: str,
        language: str = "en",
        rate: float = 1.0,
        voice_id: Optional[str] = None,
    ) -> Tuple[bytes, str]:
        """Synthesizes clean MP3 audio via Murf Falcon (or Gen2/Gen3 fallback) and returns (bytes, voice_id)."""
        api_key = settings.MURF_API_KEY.strip()
        if not api_key:
            raise HTTPException(status_code=503, detail="Murf AI TTS is not configured.")

        clean_text = cls.clean_text_for_tts(text, language)
        if not clean_text:
            raise HTTPException(status_code=400, detail="No speakable text provided.")

        resolved_voice, target_locale = await cls.resolve_voice(language, api_key, voice_id)
        model_name = (settings.MURF_MODEL or "Falcon").strip()

        cache_key = (resolved_voice, target_locale, clean_text)
        if cache_key in cls._tts_cache:
            cls._tts_cache.move_to_end(cache_key)
            return cls._tts_cache[cache_key], resolved_voice

        def _remember_audio(audio_data: bytes) -> bytes:
            cls._tts_cache[cache_key] = audio_data
            if len(cls._tts_cache) > 32:
                cls._tts_cache.popitem(last=False)
            return audio_data

        client = cls._get_client()
        if "falcon" in model_name.lower():
            audio_bytes = await cls._synthesize_falcon_stream(
                client=client,
                api_key=api_key,
                clean_text=clean_text,
                voice_id=resolved_voice,
                target_locale=target_locale,
                model_name=model_name,
            )
            if audio_bytes:
                return _remember_audio(audio_bytes), resolved_voice

        # Standard /v1/speech/generate fallback for non-Falcon models
        murf_rate = max(-50, min(50, int(round((rate - 1.0) * 100))))
        payload: Dict[str, Any] = {
            "text": clean_text,
            "voiceId": resolved_voice,
            "format": "MP3",
            "rate": murf_rate,
            "multiNativeLocale": target_locale,
        }
        if model_name and "falcon" not in model_name.lower():
            payload["modelVersion"] = model_name

        resp = await client.post(
            "https://api.murf.ai/v1/speech/generate",
            headers={
                "api-key": api_key,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json=payload,
        )

        if resp.status_code >= 400:
            raise HTTPException(
                status_code=502,
                detail=f"Murf AI TTS failed ({resp.status_code}): {resp.text[:240]}",
            )

        data = resp.json()
        encoded = data.get("encodedAudio")
        if encoded:
            return _remember_audio(base64.b64decode(encoded)), resolved_voice

        audio_url = data.get("audioFile")
        if not audio_url:
            raise HTTPException(status_code=502, detail="Murf AI did not return audio output.")

        audio_resp = await client.get(audio_url)
        if audio_resp.status_code >= 400:
            raise HTTPException(status_code=502, detail="Failed to download generated Murf audio.")

        return _remember_audio(audio_resp.content), resolved_voice
