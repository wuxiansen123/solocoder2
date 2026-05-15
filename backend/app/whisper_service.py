import numpy as np
import torch
import librosa
import logging
from typing import Optional, Dict, Any
import asyncio
from concurrent.futures import ThreadPoolExecutor

logger = logging.getLogger(__name__)


class SileroVAD:
    """Silero VAD - 语音活动检测，过滤静音片段"""
    
    def __init__(self, threshold: float = 0.5, sample_rate: int = 16000):
        self.threshold = threshold
        self.sample_rate = sample_rate
        self.model = None
        self._init_model()
    
    def _init_model(self):
        """初始化 Silero VAD 模型"""
        try:
            self.model, _ = torch.hub.load(
                repo_or_dir='snakers4/silero-vad',
                model='silero_vad',
                force_reload=False,
                verbose=False
            )
            logger.info("Silero VAD model loaded successfully")
        except Exception as e:
            logger.warning(f"Failed to load Silero VAD: {e}, fallback to simple VAD")
            self.model = None
    
    def get_speech_timestamps(self, audio: np.ndarray) -> list:
        """获取语音片段的时间戳"""
        if self.model is None:
            return self._simple_vad(audio)
        
        try:
            audio_tensor = torch.from_numpy(audio).float()
            speech_timestamps = []
            window_size = int(self.sample_rate * 0.03)
            
            for i in range(0, len(audio) - window_size, window_size):
                chunk = audio_tensor[i:i + window_size]
                if len(chunk) < window_size:
                    continue
                speech_prob = self.model(chunk, self.sample_rate).item()
                if speech_prob > self.threshold:
                    start_time = i / self.sample_rate
                    end_time = (i + window_size) / self.sample_rate
                    speech_timestamps.append({'start': start_time, 'end': end_time})
            
            return self._merge_timestamps(speech_timestamps)
        except Exception as e:
            logger.warning(f"Silero VAD failed: {e}")
            return self._simple_vad(audio)
    
    def _simple_vad(self, audio: np.ndarray) -> list:
        """简单的基于能量的 VAD 作为降级方案"""
        energy = np.abs(audio)
        threshold = np.mean(energy) * 1.5
        
        speech_timestamps = []
        in_speech = False
        start_idx = 0
        
        for i, e in enumerate(energy):
            if e > threshold and not in_speech:
                in_speech = True
                start_idx = i
            elif e < threshold * 0.5 and in_speech:
                in_speech = False
                start_time = start_idx / self.sample_rate
                end_time = i / self.sample_rate
                if end_time - start_time > 0.1:
                    speech_timestamps.append({'start': start_time, 'end': end_time})
        
        if in_speech:
            speech_timestamps.append({
                'start': start_idx / self.sample_rate,
                'end': len(audio) / self.sample_rate
            })
        
        return speech_timestamps
    
    def _merge_timestamps(self, timestamps: list, gap_threshold: float = 0.3) -> list:
        """合并相邻的语音片段"""
        if not timestamps:
            return []
        
        merged = [timestamps[0].copy()]
        
        for ts in timestamps[1:]:
            last = merged[-1]
            if ts['start'] - last['end'] < gap_threshold:
                last['end'] = ts['end']
            else:
                merged.append(ts.copy())
        
        return [ts for ts in merged if ts['end'] - ts['start'] > 0.1]
    
    def filter_silence(self, audio: np.ndarray) -> tuple:
        """过滤静音，只保留语音片段"""
        speech_timestamps = self.get_speech_timestamps(audio)
        
        if not speech_timestamps:
            return audio, 1.0, []
        
        speech_audio = []
        for ts in speech_timestamps:
            start_idx = int(ts['start'] * self.sample_rate)
            end_idx = int(ts['end'] * self.sample_rate)
            speech_audio.append(audio[start_idx:end_idx])
        
        if speech_audio:
            filtered_audio = np.concatenate(speech_audio)
        else:
            filtered_audio = audio
        
        compression_ratio = len(filtered_audio) / len(audio) if len(audio) > 0 else 1.0
        
        return filtered_audio, compression_ratio, speech_timestamps


class WhisperServiceOptimized:
    """优化后的 Whisper 语音识别服务"""
    
    def __init__(self, model_name: str = "base", use_float16: bool = True):
        self.model_name = model_name
        self.use_float16 = use_float16
        self.model = None
        self.vad = SileroVAD()
        self.executor = ThreadPoolExecutor(max_workers=2)
        self._init_model()
    
    def _init_model(self):
        """初始化 Whisper 模型（带 FP16 量化）"""
        try:
            import whisper
            
            device = "cuda" if torch.cuda.is_available() else "cpu"
            
            self.model = whisper.load_model(self.model_name, device=device)
            
            if self.use_float16 and device == "cuda":
                self.model = self.model.half()
                logger.info("Whisper model loaded with FP16 quantization")
            else:
                logger.info(f"Whisper model loaded on {device} with FP32")
            
        except Exception as e:
            logger.error(f"Failed to load Whisper model: {e}")
            self.model = None
    
    async def transcribe_with_vad(self, audio_path: str) -> Dict[str, Any]:
        """带 VAD 的语音识别"""
        loop = asyncio.get_event_loop()
        
        try:
            audio, sr = await loop.run_in_executor(
                self.executor,
                librosa.load,
                audio_path,
                16000
            )
            
            filtered_audio, compression_ratio, speech_segments = await loop.run_in_executor(
                self.executor,
                self.vad.filter_silence,
                audio
            )
            
            logger.info(f"VAD compression ratio: {compression_ratio:.2f}, speech segments: {len(speech_segments)}")
            
            if self.model is None:
                return {
                    'text': self._simple_transcribe(filtered_audio),
                    'language': 'zh',
                    'duration': len(audio) / 16000,
                    'speech_duration': len(filtered_audio) / 16000,
                    'compression_ratio': compression_ratio,
                    'is_fallback': True
                }
            
            result = await loop.run_in_executor(
                self.executor,
                self.model.transcribe,
                filtered_audio
            )
            
            return {
                'text': result.get('text', ''),
                'language': result.get('language', 'zh'),
                'segments': result.get('segments', []),
                'duration': len(audio) / 16000,
                'speech_duration': len(filtered_audio) / 16000,
                'compression_ratio': compression_ratio,
                'speech_segments': speech_segments,
                'is_fallback': False
            }
            
        except Exception as e:
            logger.error(f"Transcription failed: {e}")
            return {
                'text': '',
                'error': str(e),
                'is_fallback': True
            }
    
    def _simple_transcribe(self, audio: np.ndarray) -> str:
        """简单的降级转录方案"""
        duration = len(audio) / 16000
        estimated_words = int(duration * 2.5)
        
        return f"[语音识别服务暂时不可用] 音频时长约 {duration:.1f} 秒，估计约 {estimated_words} 个词"


_whisper_service: Optional[WhisperServiceOptimized] = None


def get_whisper_service() -> WhisperServiceOptimized:
    global _whisper_service
    if _whisper_service is None:
        _whisper_service = WhisperServiceOptimized(model_name="base", use_float16=True)
    return _whisper_service
