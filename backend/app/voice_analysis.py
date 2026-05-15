import numpy as np
from typing import Dict, Optional


class VoiceAnalyzer:
    def __init__(self):
        self.keywords_db = {
            "frontend": ["react", "vue", "angular", "javascript", "typescript", "html", "css", "webpack", "vite"],
            "backend": ["python", "java", "spring", "django", "flask", "nodejs", "express", "api", "database"],
            "data": ["python", "pandas", "numpy", "machine learning", "deep learning", "sql", "statistics"],
            "ai": ["机器学习", "深度学习", "神经网络", "transformer", "大模型", "llm", "prompt"],
        }

    def analyze_audio_features(self, audio_array: np.ndarray, sample_rate: int = 16000) -> Dict:
        if audio_array is None or len(audio_array) == 0:
            return {
                "speed": 0,
                "pause_freq": 0,
                "volume_std": 0,
                "confidence_score": 5.0
            }

        duration = len(audio_array) / sample_rate
        volume_std = np.std(audio_array)
        volume_norm = min(volume_std * 10, 1.0)

        energy = np.abs(audio_array)
        threshold = np.mean(energy) * 0.3
        is_speech = energy > threshold

        speech_segments = self._detect_segments(is_speech)
        pause_count = max(0, len(speech_segments) - 1)
        pause_freq = pause_count / max(duration, 1)

        speech_duration = sum(end - start for start, end in speech_segments)
        words_estimate = int(speech_duration * 3.5)
        speed = words_estimate / max(duration, 1) * 60

        speed_score = max(0, 10 - abs(speed - 150) / 20)
        pause_score = max(0, 10 - pause_freq)
        volume_score = volume_norm * 10

        confidence_score = (speed_score * 0.4 + pause_score * 0.3 + volume_score * 0.3)
        confidence_score = min(10, max(0, confidence_score))

        return {
            "speed": round(speed, 1),
            "pause_freq": round(pause_freq, 2),
            "volume_std": round(volume_norm, 3),
            "confidence_score": round(confidence_score, 1)
        }

    def _detect_segments(self, is_speech: np.ndarray, min_duration: int = 1000) -> list:
        segments = []
        start = None

        for i, speaking in enumerate(is_speech):
            if speaking and start is None:
                start = i
            elif not speaking and start is not None:
                if i - start >= min_duration:
                    segments.append((start, i))
                start = None

        if start is not None and len(is_speech) - start >= min_duration:
            segments.append((start, len(is_speech)))

        return segments

    def analyze_keywords(self, text: str, position: str = "general") -> Dict:
        text_lower = text.lower()
        keywords = self.keywords_db.get(position, self.keywords_db["backend"])

        matched = []
        for kw in keywords:
            if kw in text_lower:
                matched.append(kw)

        coverage = len(matched) / max(len(keywords), 1) * 100

        return {
            "matched_keywords": matched,
            "keyword_count": len(matched),
            "coverage_percent": round(coverage, 1)
        }


_voice_analyzer = VoiceAnalyzer()


def analyze_voice(audio_array: Optional[np.ndarray] = None, text: str = "", position: str = "general") -> Dict:
    result = {}

    if audio_array is not None:
        result.update(_voice_analyzer.analyze_audio_features(audio_array))
    else:
        result.update({
            "speed": 150,
            "pause_freq": 2.5,
            "volume_std": 0.5,
            "confidence_score": 7.0
        })

    if text:
        result["keywords"] = _voice_analyzer.analyze_keywords(text, position)
    else:
        result["keywords"] = {
            "matched_keywords": [],
            "keyword_count": 0,
            "coverage_percent": 0
        }

    return result
