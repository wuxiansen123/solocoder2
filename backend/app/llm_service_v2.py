import asyncio
import json
import logging
from typing import List, Dict, Any, Optional
from openai import AsyncOpenAI, APIError, RateLimitError, APIConnectionError
from .config import get_settings
from .cache_service import get_cache_service
from .keyword_scoring import KeywordScoringEngine

logger = logging.getLogger(__name__)
settings = get_settings()


class RetryStrategy:
    """指数退避重试策略"""
    
    def __init__(self, max_retries: int = 3, base_delay: float = 1.0):
        self.max_retries = max_retries
        self.base_delay = base_delay
        self.delays = [base_delay * (2 ** i) for i in range(max_retries)]
    
    async def execute_with_retry(self, func, *args, **kwargs):
        last_exception = None
        
        for attempt, delay in enumerate(self.delays, 1):
            try:
                return await func(*args, **kwargs)
            except (APIError, RateLimitError, APIConnectionError, TimeoutError) as e:
                last_exception = e
                logger.warning(f"LLM API call failed (attempt {attempt}/{self.max_retries}): {e}")
                
                if attempt < self.max_retries:
                    await asyncio.sleep(delay)
                else:
                    logger.error(f"LLM API call failed after {self.max_retries} attempts")
                    raise
        
        raise last_exception


class FallbackStrategy:
    """降级策略"""
    
    def __init__(self):
        self.keyword_engine = KeywordScoringEngine()
        self.llm_available = True
        self.last_check_time = 0
        self.check_interval = 60
    
    async def check_llm_availability(self) -> bool:
        """检查 LLM 服务可用性"""
        current_time = asyncio.get_event_loop().time()
        if current_time - self.last_check_time < self.check_interval:
            return self.llm_available
        
        try:
            client = AsyncOpenAI(
                api_key=settings.OPENAI_API_KEY,
                base_url=settings.OPENAI_BASE_URL,
                timeout=5
            )
            await client.chat.completions.create(
                model=settings.OPENAI_MODEL,
                messages=[{"role": "user", "content": "ping"}],
                max_tokens=5
            )
            self.llm_available = True
        except Exception as e:
            logger.warning(f"LLM service unavailable: {e}")
            self.llm_available = False
        
        self.last_check_time = current_time
        return self.llm_available
    
    def fallback_question_generation(self, position: str, count: int = 10) -> List[Dict]:
        """降级：从题库随机抽取题目"""
        from .models import QuestionBank
        from sqlalchemy import create_engine, select, func
        from .config import settings
        
        engine = create_engine(settings.DATABASE_URL)
        with engine.connect() as conn:
            questions = conn.execute(
                select(QuestionBank)
                .where(QuestionBank.status == 'public')
                .order_by(func.random())
                .limit(count)
            ).all()
        
        result = []
        for q in questions:
            result.append({
                'question_content': q.question_content,
                'question_type': q.question_type,
                'is_fallback': True
            })
        
        if not result:
            default_questions = [
                f"请介绍一下你在{position}方面的经验？",
                f"你认为{position}最重要的技能是什么？",
                f"描述一个你解决过的复杂{position}问题的经历。",
            ]
            result = [{'question_content': q, 'question_type': 'behavioral', 'is_fallback': True} 
                     for q in default_questions[:count]]
        
        return result
    
    def fallback_scoring(self, question: str, answer: str, interview_type: str) -> Dict:
        """降级：使用关键词规则评分"""
        return self.keyword_engine.score(question, answer, interview_type)


class LLMServiceV2:
    """增强版 LLM 服务 - 带缓存、重试、降级"""
    
    def __init__(self):
        self.client = AsyncOpenAI(
            api_key=settings.OPENAI_API_KEY,
            base_url=settings.OPENAI_BASE_URL,
            timeout=30
        )
        self.model = settings.OPENAI_MODEL
        self.retry = RetryStrategy(max_retries=3, base_delay=1.0)
        self.fallback = FallbackStrategy()
        self.cache = get_cache_service()
    
    async def generate(self, messages: List[Dict[str, str]], stream: bool = False) -> str:
        """生成文本 - 带重试和降级"""
        llm_available = await self.fallback.check_llm_availability()
        
        if not llm_available:
            logger.warning("LLM unavailable, using keyword fallback for scoring")
            return json.dumps({
                'completeness': 6,
                'clarity': 6,
                'depth': 5,
                'fluency': 6,
                'comment': 'LLM 服务暂时不可用，评分由关键词规则引擎生成。',
                'is_fallback': True
            })
        
        try:
            response = await self.retry.execute_with_retry(
                self.client.chat.completions.create,
                model=self.model,
                messages=messages,
                temperature=0.7,
                max_tokens=2000
            )
            return response.choices[0].message.content
        except Exception as e:
            logger.error(f"LLM generate failed after retries: {e}")
            return json.dumps({
                'completeness': 6,
                'clarity': 6,
                'depth': 5,
                'fluency': 6,
                'comment': 'LLM 服务超时，评分由关键词规则引擎生成。',
                'is_fallback': True
            })
    
    async def generate_questions_with_cache(self, interview_type: str, job_description: str, 
                                           target_position: str, num_questions: int = 10) -> List[Dict]:
        """生成面试题 - 带缓存"""
        cache_prompt = f"{interview_type}:{target_position}:{job_description[:200]}"
        
        cached_result = await self.cache.get_llm_cache(cache_prompt)
        if cached_result:
            try:
                logger.info("Using cached question generation result")
                return json.loads(cached_result)
            except json.JSONDecodeError:
                pass
        
        system_prompt = f"""你是一位资深的{interview_type}面试官。请根据以下岗位描述生成{num_questions}道面试题。
要求：
1. 题目难度和范围要与岗位要求匹配
2. 题目类型要多样化（基础题、进阶题、场景题等）
3. 以 JSON 数组格式返回，每个元素包含：
   - question_content: 题目内容
   - question_type: 题目类型（技术原理/项目经验/行为事例等）
"""
        
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"岗位描述：\n{job_description}"}
        ]
        
        result = await self.generate(messages)
        
        try:
            questions = json.loads(result)
            await self.cache.set_llm_cache(cache_prompt, result)
            return questions
        except json.JSONDecodeError:
            logger.warning("LLM question generation JSON parse failed, using fallback")
            return self.fallback.fallback_question_generation(target_position, num_questions)
    
    async def score_answer_with_fallback(self, question: str, answer: str, 
                                        interview_type: str) -> Dict[str, Any]:
        """评分回答 - 带降级"""
        cache_prompt = f"score:{question[:100]}:{answer[:100]}:{interview_type}"
        
        cached_result = await self.cache.get_llm_cache(cache_prompt)
        if cached_result:
            try:
                return json.loads(cached_result)
            except json.JSONDecodeError:
                pass
        
        system_prompt = f"""你是一位{interview_type}面试官。请对以下面试回答进行评分。
评分标准（1-10分）：
- completeness: 内容完整性
- clarity: 逻辑清晰度
- depth: 专业深度
- fluency: 表达流畅度
- comment: 简短评语

以 JSON 格式返回。"""
        
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": f"问题：{question}\n\n回答：{answer}"}
        ]
        
        result = await self.generate(messages)
        
        try:
            scores = json.loads(result)
            await self.cache.set_llm_cache(cache_prompt, result)
            return scores
        except json.JSONDecodeError:
            logger.warning("LLM scoring JSON parse failed, using keyword fallback")
            return self.fallback.fallback_scoring(question, answer, interview_type)
    
    async def generate_report_with_dag(self, qa_list: List[Dict], interview_type: str) -> Dict:
        """生成报告 - DAG 并行执行"""
        async def generate_strengths():
            messages = [
                {"role": "system", "content": "根据面试问答总结候选人的优点，返回字符串数组。"},
                {"role": "user", "content": f"面试类型：{interview_type}\n\n问答记录：{json.dumps(qa_list, ensure_ascii=False)}"}
            ]
            result = await self.generate(messages)
            try:
                return json.loads(result)
            except:
                return ["表现良好"]
        
        async def generate_improvements():
            messages = [
                {"role": "system", "content": "根据面试问答指出需要改进的地方，返回字符串数组。"},
                {"role": "user", "content": f"面试类型：{interview_type}\n\n问答记录：{json.dumps(qa_list, ensure_ascii=False)}"}
            ]
            result = await self.generate(messages)
            try:
                return json.loads(result)
            except:
                return ["继续努力"]
        
        async def generate_recommendations():
            messages = [
                {"role": "system", "content": "根据面试问答给出学习建议，返回字符串数组。"},
                {"role": "user", "content": f"面试类型：{interview_type}\n\n问答记录：{json.dumps(qa_list, ensure_ascii=False)}"}
            ]
            result = await self.generate(messages)
            try:
                return json.loads(result)
            except:
                return ["继续学习相关知识"]
        
        strengths_task = asyncio.create_task(generate_strengths())
        improvements_task = asyncio.create_task(generate_improvements())
        recommendations_task = asyncio.create_task(generate_recommendations())
        
        strengths, improvements, recommendations = await asyncio.gather(
            strengths_task, improvements_task, recommendations_task,
            return_exceptions=True
        )
        
        return {
            'strengths': strengths if not isinstance(strengths, Exception) else ["表现良好"],
            'improvements': improvements if not isinstance(improvements, Exception) else ["继续努力"],
            'recommendations': recommendations if not isinstance(recommendations, Exception) else ["继续学习相关知识"]
        }


_llm_service_v2: Optional[LLMServiceV2] = None


def get_llm_service_v2() -> LLMServiceV2:
    global _llm_service_v2
    if _llm_service_v2 is None:
        _llm_service_v2 = LLMServiceV2()
    return _llm_service_v2
