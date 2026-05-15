import re
from typing import Dict, List
import logging

logger = logging.getLogger(__name__)


class KeywordScoringEngine:
    """关键词规则评分引擎 - LLM 降级时使用"""
    
    def __init__(self):
        self.keyword_categories = {
            'technical': {
                'frontend': ['react', 'vue', 'javascript', 'typescript', 'webpack', 'vite', 'css', 'html', 'redux', 'pinia', 'axios', 'node'],
                'backend': ['java', 'spring', 'python', 'django', 'flask', 'mysql', 'redis', 'docker', 'kubernetes', 'microservice', 'api'],
                'general': ['algorithm', 'data structure', 'design pattern', 'performance', 'optimization', 'security']
            },
            'behavioral': {
                'teamwork': ['team', 'collaborate', 'cooperate', '沟通', '协作', '团队', '配合'],
                'leadership': ['lead', 'manage', 'mentor', '带领', '管理', '指导'],
                'problemsolving': ['solve', 'problem', 'challenge', 'difficult', '解决', '问题', '挑战'],
                'communication': ['communicate', 'explain', 'discuss', '沟通', '解释', '讨论']
            }
        }
        
        self.quality_keywords = {
            'completeness': ['全面', '详细', '完整', '多方面', '多个角度', '涵盖', '包括', 'all', 'complete', 'comprehensive'],
            'clarity': ['清晰', '逻辑', '条理', '结构', '首先', '其次', '最后', '第一', '第二', 'clear', 'logical', 'structured'],
            'depth': ['深入', '原理', '底层', '机制', '本质', '深刻', '专业', '深度', 'deep', 'profound', 'principle'],
            'fluency': ['流畅', '流利', '自然', '通顺', '表达', 'fluency', 'smooth', 'natural']
        }
    
    def _count_keywords(self, text: str, keywords: List[str]) -> int:
        """统计关键词出现次数"""
        text_lower = text.lower()
        count = 0
        for keyword in keywords:
            if keyword.lower() in text_lower:
                count += 1
        return count
    
    def _calculate_answer_length_score(self, answer: str) -> float:
        """基于回答长度打分"""
        word_count = len(re.findall(r'\w+|[\u4e00-\u9fff]', answer))
        if word_count < 20:
            return 3.0
        elif word_count < 50:
            return 5.0
        elif word_count < 100:
            return 7.0
        elif word_count < 200:
            return 8.5
        else:
            return min(10.0, 7.0 + (word_count - 100) / 100 * 2)
    
    def _calculate_keyword_score(self, answer: str, question: str, interview_type: str) -> Dict[str, float]:
        """基于关键词匹配打分"""
        scores = {
            'completeness': 5.0,
            'clarity': 5.0,
            'depth': 5.0,
            'fluency': 5.0
        }
        
        for category, keywords in self.quality_keywords.items():
            count = self._count_keywords(answer, keywords)
            scores[category] += min(2.0, count * 0.5)
        
        if interview_type == 'technical':
            all_tech_keywords = []
            for category in self.keyword_categories['technical'].values():
                all_tech_keywords.extend(category)
            tech_count = self._count_keywords(answer, all_tech_keywords)
            scores['depth'] += min(3.0, tech_count * 0.3)
        elif interview_type == 'behavioral':
            all_behavioral_keywords = []
            for category in self.keyword_categories['behavioral'].values():
                all_behavioral_keywords.extend(category)
            behavioral_count = self._count_keywords(answer, all_behavioral_keywords)
            scores['completeness'] += min(2.0, behavioral_count * 0.3)
        
        return scores
    
    def _generate_comment(self, scores: Dict[str, float], interview_type: str) -> str:
        """生成评语"""
        avg_score = sum(scores.values()) / len(scores)
        
        if avg_score >= 8.0:
            return f"回答{interview_type}问题表现优秀，内容完整，逻辑清晰，体现了较好的专业素养。"
        elif avg_score >= 6.0:
            return f"回答{interview_type}问题表现良好，基本涵盖了要点，逻辑清晰，可进一步提升深度。"
        elif avg_score >= 4.0:
            return f"回答{interview_type}问题基本合格，但内容不够详细，建议增加具体案例和细节。"
        else:
            return f"回答{interview_type}问题需要改进，建议在回答时更加条理清晰，内容更加具体。"
    
    def score(self, question: str, answer: str, interview_type: str) -> Dict:
        """综合评分"""
        if not answer or len(answer.strip()) < 5:
            return {
                'completeness': 3,
                'clarity': 3,
                'depth': 2,
                'fluency': 3,
                'comment': '回答过短，建议提供更详细的内容。',
                'is_fallback': True
            }
        
        length_score = self._calculate_answer_length_score(answer)
        keyword_scores = self._calculate_keyword_score(answer, question, interview_type)
        
        final_scores = {}
        for key in keyword_scores:
            final_scores[key] = round((keyword_scores[key] * 0.7 + length_score * 0.3), 1)
        
        comment = self._generate_comment(final_scores, interview_type)
        
        return {
            **final_scores,
            'comment': comment,
            'is_fallback': True
        }
