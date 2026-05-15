import asyncio
from celery import Celery
from typing import Dict, Any, Optional
import json
import logging
from datetime import timedelta

logger = logging.getLogger(__name__)

celery = Celery(
    'interview_tasks',
    broker='redis://localhost:6379/1',
    backend='redis://localhost:6379/2'
)

celery.conf.update(
    task_serializer='json',
    accept_content=['json'],
    result_serializer='json',
    timezone='Asia/Shanghai',
    enable_utc=True,
    task_track_started=True,
    task_time_limit=300,
    task_soft_time_limit=240,
    worker_prefetch_multiplier=1,
    worker_max_tasks_per_child=100,
    result_expires=timedelta(hours=24),
)


class WebSocketNotifier:
    """任务完成后通过 WebSocket 推送结果"""
    
    def __init__(self):
        self.connections: Dict[str, Any] = {}
    
    def add_connection(self, user_id: int, websocket: Any):
        self.connections[str(user_id)] = websocket
    
    def remove_connection(self, user_id: int):
        self.connections.pop(str(user_id), None)
    
    async def notify_task_complete(self, user_id: int, task_type: str, data: Dict[str, Any]):
        ws = self.connections.get(str(user_id))
        if ws:
            try:
                message = {
                    'type': task_type,
                    'data': data,
                    'timestamp': asyncio.get_event_loop().time()
                }
                await ws.send_text(json.dumps(message))
            except Exception as e:
                logger.error(f"WebSocket notify error: {e}")


_notifier = WebSocketNotifier()


def get_websocket_notifier() -> WebSocketNotifier:
    return _notifier


@celery.task(bind=True, max_retries=3, default_retry_delay=5)
def generate_questions_task(self, interview_id: int, interview_type: str, job_description: str, target_position: str):
    """异步生成面试题任务"""
    try:
        from .llm_service_v2 import get_llm_service_v2
        
        llm_service = get_llm_service_v2()
        questions = asyncio.run(llm_service.generate_questions_with_cache(
            interview_type=interview_type,
            job_description=job_description,
            target_position=target_position
        ))
        
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker
        from .config import settings
        from .models import Interview
        
        engine = create_engine(settings.DATABASE_URL)
        SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
        db = SessionLocal()
        
        try:
            interview = db.query(Interview).filter(Interview.id == interview_id).first()
            if interview:
                interview.questions_generated = True
                interview.question_count = len(questions)
                db.commit()
        finally:
            db.close()
        
        return {
            'status': 'success',
            'interview_id': interview_id,
            'questions_count': len(questions),
            'questions': questions
        }
        
    except Exception as e:
        logger.error(f"Generate questions task failed: {e}")
        self.retry(exc=e)


@celery.task(bind=True, max_retries=2)
def generate_report_pdf_task(self, interview_id: int, user_id: int):
    """异步生成报告 PDF"""
    try:
        from .report_generator import generate_interview_pdf
        
        pdf_path = generate_interview_pdf(interview_id)
        
        download_token = f"pdf_download_{interview_id}_{user_id}"
        
        return {
            'status': 'success',
            'interview_id': interview_id,
            'download_token': download_token,
            'pdf_path': pdf_path
        }
        
    except Exception as e:
        logger.error(f"Generate PDF task failed: {e}")
        self.retry(exc=e)


@celery.task(bind=True)
def transcribe_audio_task(self, audio_path: str, interview_id: int, question_number: int):
    """异步语音识别任务"""
    try:
        from .whisper_service import get_whisper_service
        
        whisper_service = get_whisper_service()
        transcription = whisper_service.transcribe_with_vad(audio_path)
        
        return {
            'status': 'success',
            'interview_id': interview_id,
            'question_number': question_number,
            'transcription': transcription
        }
        
    except Exception as e:
        logger.error(f"Transcribe audio task failed: {e}")
        self.retry(exc=e, countdown=2)


@celery.task
def refresh_materialized_view():
    """刷新物化视图 - 定时任务"""
    try:
        from sqlalchemy import create_engine, text
        from .config import settings
        
        engine = create_engine(settings.DATABASE_URL)
        with engine.connect() as conn:
            conn.execute(text("REFRESH MATERIALIZED VIEW daily_interview_stats;"))
            conn.commit()
        
        logger.info("Materialized view refreshed successfully")
        return {'status': 'success', 'timestamp': asyncio.get_event_loop().time()}
        
    except Exception as e:
        logger.error(f"Refresh materialized view failed: {e}")
        return {'status': 'error', 'error': str(e)}


@celery.task
def sync_elasticsearch_index():
    """同步 Elasticsearch 索引"""
    try:
        from .elasticsearch_service import get_es_service
        from sqlalchemy import create_engine, select
        from .config import settings
        from .models import QuestionBank
        
        engine = create_engine(settings.DATABASE_URL)
        with engine.connect() as conn:
            questions = conn.execute(
                select(QuestionBank).where(QuestionBank.status == 'public')
            ).all()
        
        es_service = get_es_service()
        for question in questions:
            es_service.index_question(question)
        
        logger.info(f"Elasticsearch synced: {len(questions)} questions")
        return {'status': 'success', 'synced_count': len(questions)}
        
    except Exception as e:
        logger.error(f"Sync Elasticsearch failed: {e}")
        return {'status': 'error', 'error': str(e)}


celery.conf.beat_schedule = {
    'refresh-daily-stats': {
        'task': 'app.task_queue.refresh_materialized_view',
        'schedule': timedelta(hours=24),
        'args': ()
    },
    'sync-es-hourly': {
        'task': 'app.task_queue.sync_elasticsearch_index',
        'schedule': timedelta(hours=1),
        'args': ()
    }
}
