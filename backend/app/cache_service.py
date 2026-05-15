import redis.asyncio as redis
import hashlib
import json
from typing import Optional, Any
from cachetools import TTLCache
from functools import wraps
from datetime import timedelta
import logging

logger = logging.getLogger(__name__)


class L1Cache:
    """L1 内存缓存 - TTLCache"""
    def __init__(self, maxsize: int = 1000, ttl: int = 300):
        self.cache = TTLCache(maxsize=maxsize, ttl=ttl)
    
    def get(self, key: str) -> Optional[Any]:
        try:
            return self.cache.get(key)
        except Exception:
            return None
    
    def set(self, key: str, value: Any) -> None:
        try:
            self.cache[key] = value
        except Exception:
            pass


class CacheService:
    """三级缓存服务 - L1 内存 + L2 Redis + L3 物化视图"""
    
    def __init__(self, redis_url: str = "redis://localhost:6379/0"):
        self.l1 = L1Cache(maxsize=1000, ttl=300)
        self.redis = redis.from_url(
            redis_url,
            decode_responses=False,
            socket_connect_timeout=5,
            socket_timeout=10
        )
        
        self.ttl_config = {
            'llm_cache': 86400,  # 24小时
            'interview_list': 300,  # 5分钟
            'question_search': 600,  # 10分钟
            'org_stats': 1800,  # 30分钟
            'user_profile': 600,  # 10分钟
        }
    
    def _hash_prompt(self, prompt: str) -> str:
        """对 prompt 进行哈希，生成缓存 key"""
        return hashlib.md5(prompt.encode('utf-8')).hexdigest()
    
    def _get_cache_key(self, prefix: str, identifier: str) -> str:
        return f"{prefix}:{identifier}"
    
    async def get_llm_cache(self, prompt: str) -> Optional[str]:
        """获取 LLM 缓存结果 - L1 -> L2"""
        prompt_hash = self._hash_prompt(prompt)
        key = self._get_cache_key('llm_cache', prompt_hash)
        
        result = self.l1.get(key)
        if result:
            logger.info(f"L1 LLM cache hit: {prompt_hash}")
            return result
        
        try:
            result = await self.redis.get(key)
            if result:
                self.l1.set(key, result.decode('utf-8'))
                logger.info(f"L2 LLM cache hit: {prompt_hash}")
                return result.decode('utf-8')
        except Exception as e:
            logger.warning(f"Redis LLM cache error: {e}")
        
        return None
    
    async def set_llm_cache(self, prompt: str, result: str) -> None:
        """设置 LLM 缓存结果"""
        prompt_hash = self._hash_prompt(prompt)
        key = self._get_cache_key('llm_cache', prompt_hash)
        
        self.l1.set(key, result)
        try:
            await self.redis.setex(
                key,
                self.ttl_config['llm_cache'],
                result
            )
            logger.info(f"LLM cache set: {prompt_hash}")
        except Exception as e:
            logger.warning(f"Redis set LLM cache error: {e}")
    
    async def get_interview_list(self, user_id: int, status: Optional[str] = None) -> Optional[dict]:
        """获取面试列表缓存"""
        key = self._get_cache_key('interview_list', f"{user_id}:{status or 'all'}")
        
        result = self.l1.get(key)
        if result:
            return json.loads(result)
        
        try:
            result = await self.redis.get(key)
            if result:
                return json.loads(result)
        except Exception as e:
            logger.warning(f"Redis interview list cache error: {e}")
        
        return None
    
    async def set_interview_list(self, user_id: int, status: Optional[str], data: dict) -> None:
        """设置面试列表缓存"""
        key = self._get_cache_key('interview_list', f"{user_id}:{status or 'all'}")
        
        self.l1.set(key, json.dumps(data))
        try:
            await self.redis.setex(
                key,
                self.ttl_config['interview_list'],
                json.dumps(data)
            )
        except Exception as e:
            logger.warning(f"Redis set interview list cache error: {e}")
    
    async def invalidate_interview_list(self, user_id: int) -> None:
        """失效用户面试列表缓存"""
        pattern = self._get_cache_key('interview_list', f"{user_id}:*")
        try:
            keys = await self.redis.keys(pattern)
            if keys:
                await self.redis.delete(*keys)
        except Exception as e:
            logger.warning(f"Redis invalidate cache error: {e}")
    
    async def get_org_stats(self, org_id: int) -> Optional[dict]:
        """获取组织统计缓存"""
        key = self._get_cache_key('org_stats', str(org_id))
        
        try:
            result = await self.redis.get(key)
            if result:
                return json.loads(result)
        except Exception as e:
            logger.warning(f"Redis org stats cache error: {e}")
        
        return None
    
    async def set_org_stats(self, org_id: int, data: dict) -> None:
        """设置组织统计缓存"""
        key = self._get_cache_key('org_stats', str(org_id))
        
        try:
            await self.redis.setex(
                key,
                self.ttl_config['org_stats'],
                json.dumps(data)
            )
        except Exception as e:
            logger.warning(f"Redis set org stats cache error: {e}")
    
    async def get_question_search(self, search_key: str) -> Optional[dict]:
        """获取题目搜索缓存"""
        key = self._get_cache_key('question_search', search_key)
        
        result = self.l1.get(key)
        if result:
            return json.loads(result)
        
        try:
            result = await self.redis.get(key)
            if result:
                return json.loads(result)
        except Exception as e:
            logger.warning(f"Redis question search cache error: {e}")
        
        return None
    
    async def set_question_search(self, search_key: str, data: dict) -> None:
        """设置题目搜索缓存"""
        key = self._get_cache_key('question_search', search_key)
        
        self.l1.set(key, json.dumps(data))
        try:
            await self.redis.setex(
                key,
                self.ttl_config['question_search'],
                json.dumps(data)
            )
        except Exception as e:
            logger.warning(f"Redis set question search cache error: {e}")
    
    async def close(self) -> None:
        """关闭连接"""
        await self.redis.close()


_cache_service: Optional[CacheService] = None


def get_cache_service() -> CacheService:
    global _cache_service
    if _cache_service is None:
        _cache_service = CacheService()
    return _cache_service


def cached(cache_type: str):
    """缓存装饰器"""
    def decorator(func):
        @wraps(func)
        async def wrapper(*args, **kwargs):
            cache_service = get_cache_service()
            
            cache_key = f"{func.__name__}:{str(args)}:{str(kwargs)}"
            cache_key = hashlib.md5(cache_key.encode()).hexdigest()
            
            l1_key = f"{cache_type}:{cache_key}"
            cached_result = cache_service.l1.get(l1_key)
            if cached_result:
                logger.info(f"L1 cache hit for {func.__name__}")
                return cached_result
            
            try:
                result = await func(*args, **kwargs)
                
                cache_service.l1.set(l1_key, result)
                
                return result
            except Exception as e:
                logger.error(f"Error in cached function {func.__name__}: {e}")
                raise
        return wrapper
    return decorator
