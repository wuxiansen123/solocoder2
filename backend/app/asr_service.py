from abc import ABC, abstractmethod
import io
import numpy as np
from .config import get_settings

settings = get_settings()


class ASRProvider(ABC):
    @abstractmethod
    async def transcribe(self, audio_data: bytes) -> str:
        pass


class WhisperProvider(ASRProvider):
    def __init__(self):
        self.model = None
        self.model_name = settings.WHISPER_MODEL

    def _load_model(self):
        if self.model is None:
            from faster_whisper import WhisperModel
            self.model = WhisperModel(self.model_name, device="cpu", compute_type="int8")

    async def transcribe(self, audio_data: bytes) -> str:
        self._load_model()
        
        audio_file = io.BytesIO(audio_data)
        
        segments, _ = self.model.transcribe(
            audio_file,
            language="zh",
            beam_size=5
        )
        
        transcript = ""
        for segment in segments:
            transcript += segment.text
        
        return transcript.strip()


def get_asr_provider() -> ASRProvider:
    return WhisperProvider()
