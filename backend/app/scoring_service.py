import json
from typing import Dict, Any
from .llm_service import get_llm_provider, scoring_prompt
from .models import InterviewType, Interview


class ScoringService:
    def __init__(self):
        self.llm_provider = get_llm_provider()

    async def score_answer(self, question: str, answer: str, interview_type: InterviewType) -> Dict[str, Any]:
        messages = scoring_prompt(question, answer, interview_type)
        result = await self.llm_provider.generate(messages)
        
        try:
            return json.loads(result)
        except json.JSONDecodeError:
            start = result.find('{')
            end = result.rfind('}') + 1
            if start != -1 and end != -1:
                try:
                    return json.loads(result[start:end])
                except json.JSONDecodeError:
                    pass
            return {
                "completeness": 5,
                "clarity": 5,
                "depth": 5,
                "fluency": 5,
                "comment": "评分解析失败，使用默认评分"
            }

    def calculate_final_scores(self, interview: Interview, all_scores: list) -> Dict[str, Any]:
        if not all_scores:
            return {
                "completeness": 0,
                "clarity": 0,
                "depth": 0,
                "fluency": 0,
                "total": 0
            }

        n = len(all_scores)
        avg_completeness = sum(s.get("completeness", 0) for s in all_scores) / n
        avg_clarity = sum(s.get("clarity", 0) for s in all_scores) / n
        avg_depth = sum(s.get("depth", 0) for s in all_scores) / n
        avg_fluency = sum(s.get("fluency", 0) for s in all_scores) / n

        if interview.interview_type == InterviewType.TECHNICAL:
            weights = {"completeness": 0.25, "clarity": 0.20, "depth": 0.35, "fluency": 0.20}
        elif interview.interview_type == InterviewType.BEHAVIORAL:
            weights = {"completeness": 0.30, "clarity": 0.25, "depth": 0.20, "fluency": 0.25}
        else:
            weights = {"completeness": 0.25, "clarity": 0.25, "depth": 0.25, "fluency": 0.25}

        total_score = (
            avg_completeness * weights["completeness"] +
            avg_clarity * weights["clarity"] +
            avg_depth * weights["depth"] +
            avg_fluency * weights["fluency"]
        )

        return {
            "completeness": round(avg_completeness, 2),
            "clarity": round(avg_clarity, 2),
            "depth": round(avg_depth, 2),
            "fluency": round(avg_fluency, 2),
            "total": round(total_score, 2)
        }


def get_scoring_service() -> ScoringService:
    return ScoringService()
