from elasticsearch import AsyncElasticsearch
from typing import List, Dict, Any, Optional
import logging

logger = logging.getLogger(__name__)


class ElasticsearchService:
    """Elasticsearch 全文搜索服务"""
    
    def __init__(self, hosts: Optional[List[str]] = None):
        self.hosts = hosts or ["http://localhost:9200"]
        self.es: Optional[AsyncElasticsearch] = None
        self.available = False
        self._connect()
    
    def _connect(self):
        """连接 Elasticsearch"""
        try:
            self.es = AsyncElasticsearch(
                self.hosts,
                timeout=10,
                max_retries=3,
                retry_on_timeout=True
            )
            self.available = True
            logger.info("Elasticsearch connected successfully")
        except Exception as e:
            logger.warning(f"Failed to connect to Elasticsearch: {e}")
            self.available = False
    
    async def check_availability(self) -> bool:
        """检查 Elasticsearch 可用性"""
        if not self.es:
            return False
        
        try:
            return await self.es.ping()
        except Exception as e:
            logger.warning(f"Elasticsearch ping failed: {e}")
            self.available = False
            return False
    
    async def create_index(self, index_name: str = "questions"):
        """创建索引"""
        if not self.es or not self.available:
            return False
        
        try:
            if not await self.es.indices.exists(index=index_name):
                mapping = {
                    "mappings": {
                        "properties": {
                            "question_content": {"type": "text", "analyzer": "ik_max_word"},
                            "question_type": {"type": "keyword"},
                            "position_category": {"type": "keyword"},
                            "difficulty_level": {"type": "keyword"},
                            "tags": {"type": "keyword"},
                            "created_at": {"type": "date"},
                            "use_count": {"type": "integer"},
                            "like_count": {"type": "integer"}
                        }
                    }
                }
                await self.es.indices.create(index=index_name, body=mapping)
                logger.info(f"Created Elasticsearch index: {index_name}")
            return True
        except Exception as e:
            logger.warning(f"Failed to create index: {e}")
            return False
    
    async def index_question(self, question: Any, index_name: str = "questions") -> bool:
        """索引题目"""
        if not self.es or not self.available:
            return False
        
        try:
            doc = {
                "question_content": question.question_content,
                "question_type": question.question_type,
                "position_category": getattr(question, 'position_category', None),
                "difficulty_level": getattr(question, 'difficulty_level', None),
                "tags": getattr(question, 'tags', []),
                "created_at": question.created_at if hasattr(question, 'created_at') else None,
                "use_count": getattr(question, 'use_count', 0),
                "like_count": getattr(question, 'like_count', 0)
            }
            
            await self.es.index(
                index=index_name,
                id=str(question.id),
                body=doc
            )
            return True
        except Exception as e:
            logger.warning(f"Failed to index question: {e}")
            return False
    
    async def search_questions(self, query: str, filters: Optional[Dict] = None, 
                               page: int = 1, size: int = 20, index_name: str = "questions") -> Dict:
        """搜索题目"""
        if not self.es or not self.available:
            return {"use_fallback": True, "results": [], "total": 0}
        
        try:
            es_query = {
                "query": {
                    "bool": {
                        "must": [
                            {
                                "multi_match": {
                                    "query": query,
                                    "fields": ["question_content^3", "tags^2"],
                                    "fuzziness": "AUTO"
                                }
                            }
                        ],
                        "filter": []
                    }
                },
                "from": (page - 1) * size,
                "size": size,
                "sort": [
                    {"_score": {"order": "desc"}},
                    {"use_count": {"order": "desc"}}
                ]
            }
            
            if filters:
                if filters.get("question_type"):
                    es_query["query"]["bool"]["filter"].append({
                        "term": {"question_type": filters["question_type"]}
                    })
                if filters.get("position_category"):
                    es_query["query"]["bool"]["filter"].append({
                        "term": {"position_category": filters["position_category"]}
                    })
                if filters.get("difficulty_level"):
                    es_query["query"]["bool"]["filter"].append({
                        "term": {"difficulty_level": filters["difficulty_level"]}
                    })
            
            response = await self.es.search(index=index_name, body=es_query)
            
            results = []
            for hit in response["hits"]["hits"]:
                results.append({
                    "id": int(hit["_id"]),
                    "score": hit["_score"],
                    **hit["_source"]
                })
            
            return {
                "use_fallback": False,
                "results": results,
                "total": response["hits"]["total"]["value"],
                "page": page,
                "size": size
            }
            
        except Exception as e:
            logger.warning(f"Elasticsearch search failed: {e}, using fallback")
            return {"use_fallback": True, "results": [], "total": 0}
    
    async def bulk_index(self, questions: List[Any], index_name: str = "questions") -> int:
        """批量索引"""
        if not self.es or not self.available:
            return 0
        
        success_count = 0
        for question in questions:
            if await self.index_question(question, index_name):
                success_count += 1
        
        logger.info(f"Bulk indexed {success_count}/{len(questions)} questions")
        return success_count
    
    async def close(self):
        """关闭连接"""
        if self.es:
            await self.es.close()


_es_service: Optional[ElasticsearchService] = None


def get_es_service() -> ElasticsearchService:
    global _es_service
    if _es_service is None:
        _es_service = ElasticsearchService()
    return _es_service
