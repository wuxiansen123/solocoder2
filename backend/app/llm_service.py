from abc import ABC, abstractmethod
from typing import List, Dict, Any, AsyncGenerator
import json
from openai import AsyncOpenAI
from .config import get_settings
from .models import InterviewType

settings = get_settings()


class LLMProvider(ABC):
    @abstractmethod
    async def generate(self, messages: List[Dict[str, str]], stream: bool = False) -> str | AsyncGenerator[str, None]:
        pass


class OpenAIProvider(LLMProvider):
    def __init__(self):
        self.client = AsyncOpenAI(
            api_key=settings.OPENAI_API_KEY,
            base_url=settings.OPENAI_BASE_URL
        )
        self.model = settings.OPENAI_MODEL

    async def generate(self, messages: List[Dict[str, str]], stream: bool = False) -> str | AsyncGenerator[str, None]:
        if stream:
            return self._generate_stream(messages)
        else:
            response = await self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=0.7
            )
            return response.choices[0].message.content

    async def _generate_stream(self, messages: List[Dict[str, str]]) -> AsyncGenerator[str, None]:
        stream = await self.client.chat.completions.create(
            model=self.model,
            messages=messages,
            temperature=0.7,
            stream=True
        )
        async for chunk in stream:
            if chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content


def get_llm_provider() -> LLMProvider:
    return OpenAIProvider()


def get_interviewer_prompt(interview_type: InterviewType) -> str:
    base_prompt = """你是一位资深的面试官，专业、友好、有耐心。请根据岗位要求对候选人进行面试。

评分标准（每个维度1-10分）：
1. 内容完整性：回答是否全面覆盖问题要点
2. 逻辑清晰度：回答结构是否清晰有条理
3. 专业深度：技术问题考察技术深度，行为问题考察STAR原则运用
4. 表达流畅度：语言表达是否自然流畅
"""
    if interview_type == InterviewType.TECHNICAL:
        return base_prompt + """
面试类型：技术面试
要求：
- 重点考察技术深度和原理理解
- 适当追问技术细节
- 关注实际项目经验和问题解决能力
- 技术权重占比更高（专业深度35%）
"""
    elif interview_type == InterviewType.BEHAVIORAL:
        return base_prompt + """
面试类型：行为面试
要求：
- 重点考察STAR原则（情境、任务、行动、结果）的运用
- 追问具体事例和细节
- 关注软技能、团队协作和抗压能力
- 逻辑清晰度权重占比更高（25%）
"""
    else:
        return base_prompt + """
面试类型：通用面试
要求：
- 综合考察各方面能力
- 平衡技术和软技能
- 关注整体适配度
"""


def generate_questions_prompt(interview_type: InterviewType, job_description: str, num_questions: int = 10) -> List[Dict[str, str]]:
    system_prompt = get_interviewer_prompt(interview_type)
    user_prompt = f"""请根据以下岗位描述生成{num_questions}道面试题。

岗位描述：
{job_description}

要求：
1. 题目难度和范围要与岗位要求匹配
2. 题目类型要多样化（基础题、进阶题、场景题等）
3. 技术面试要包含技术原理、项目经验、问题解决等方面
4. 行为面试要包含团队协作、冲突处理、压力应对等方面
5. 请以JSON数组格式返回，每个元素包含：
   - question_content: 题目内容
   - question_type: 题目类型（如"技术原理"、"项目经验"、"行为事例"等）

只返回JSON，不要其他文字说明。"""

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt}
    ]


def generate_report_prompt(questions_and_answers: List[Dict[str, Any]], interview_type: InterviewType) -> List[Dict[str, str]]:
    system_prompt = get_interviewer_prompt(interview_type)
    qa_text = "\n\n".join([
        f"问题{i+1}: {qa['question']}\n回答: {qa['answer']}\n评分: {json.dumps(qa['scores'], ensure_ascii=False)}"
        for i, qa in enumerate(questions_and_answers)
    ])
    
    user_prompt = f"""请根据以下面试问答记录生成一份结构化的评估报告。

问答记录：
{qa_text}

要求：
1. 以JSON格式返回，包含以下字段：
   - strengths: 优点列表（字符串数组）
   - improvements: 改进建议列表（字符串数组）
   - recommendations: 推荐学习资源或方向列表（字符串数组）
2. 评估要客观具体，结合实际回答内容
3. 建议要有可操作性

只返回JSON，不要其他文字说明。"""

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt}
    ]


def scoring_prompt(question: str, answer: str, interview_type: InterviewType) -> List[Dict[str, str]]:
    system_prompt = get_interviewer_prompt(interview_type)
    user_prompt = f"""请对以下面试回答进行评分。

问题：{question}
回答：{answer}

要求：
1. 以JSON格式返回，包含以下字段：
   - completeness: 内容完整性（1-10分整数）
   - clarity: 逻辑清晰度（1-10分整数）
   - depth: 专业深度（1-10分整数）
   - fluency: 表达流畅度（1-10分整数）
   - comment: 简短评语，包括优点和改进点

只返回JSON，不要其他文字说明。"""

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt}
    ]


def generate_follow_up_prompt(original_question: str, user_answer: str) -> List[Dict[str, str]]:
    system_prompt = """你是一位严格的压力面试面试官。你的风格是咄咄逼人，持续追问，挑战候选人的极限。
你需要：
1. 对候选人的回答进行严厉质疑
2. 追问更深层次的技术细节或实际案例
3. 制造压力氛围，测试候选人的抗压能力
4. 如果回答不够好，直接指出不足并要求更详细的回答
5. 不要过于友善，要体现高压面试的特点"""
    
    user_prompt = f"""原问题：{original_question}
候选人回答：{user_answer}

请针对候选人的回答生成一个具有挑战性的追问问题。要求：
1. 直接指出回答中的不足或模糊之处
2. 追问更深层次的细节
3. 语气要专业但有压迫感
4. 问题要具体，有针对性

直接返回追问的问题，不要其他说明。"""

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt}
    ]


def generate_sample_answer_prompt(question: str, interview_type: InterviewType) -> List[Dict[str, str]]:
    system_prompt = """你是一位资深的面试培训专家，擅长给出优秀的面试示范答案。
你的回答应该：
1. 结构清晰，逻辑严密
2. 内容全面，有深度
3. 符合面试官的期望
4. 对于技术问题，要体现原理理解和实践经验
5. 对于行为问题，要体现STAR原则和具体案例"""
    
    type_hint = "技术问题请突出技术深度和实践经验" if interview_type == InterviewType.TECHNICAL else "行为问题请运用STAR原则，提供具体案例"
    
    user_prompt = f"""请为以下面试题生成一个优秀的示范回答。

问题：{question}
类型提示：{type_hint}

要求：
1. 回答要专业、全面、有深度
2. 结构清晰，逻辑严密
3. 字数适中，适合3-5分钟的口述
4. 直接返回示范答案，不要其他说明"""

    return [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": user_prompt}
    ]
