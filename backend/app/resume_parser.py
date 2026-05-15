import fitz
import jieba
import re
from typing import List, Dict
from sklearn.feature_extraction.text import TfidfVectorizer


class ResumeParser:
    def __init__(self):
        self.stop_words = self._load_stop_words()
        jieba.initialize()

    def _load_stop_words(self) -> set:
        common_stop = {'的', '了', '是', '在', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这'}
        return common_stop

    def extract_text_from_pdf(self, pdf_path: str) -> str:
        doc = fitz.open(pdf_path)
        text = ""
        for page in doc:
            text += page.get_text()
        doc.close()
        return text

    def extract_skills(self, text: str) -> List[str]:
        skill_keywords = [
            'Python', 'Java', 'JavaScript', 'C++', 'C#', 'Go', 'Rust', 'TypeScript', 'PHP', 'Ruby',
            'React', 'Vue', 'Angular', 'Node.js', 'Django', 'Flask', 'Spring', 'Spring Boot',
            'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Elasticsearch',
            'Docker', 'Kubernetes', 'AWS', '阿里云', '腾讯云',
            '机器学习', '深度学习', 'AI', 'NLP', '计算机视觉',
            'Git', 'Linux', 'Unix', '微服务', '分布式',
            'HTML', 'CSS', 'Sass', 'Less', 'Webpack',
            'RESTful', 'GraphQL', 'WebSocket',
            'PMP', '敏捷开发', 'Scrum',
            '英语', '日语', '韩语',
        ]
        
        found_skills = []
        text_lower = text.lower()
        for skill in skill_keywords:
            if skill.lower() in text_lower:
                found_skills.append(skill)
        
        return list(set(found_skills))

    def extract_companies(self, text: str) -> List[str]:
        company_patterns = [
            r'在([^\s，。、]{2,20})公司',
            r'就职于([^\s，。、]{2,20})',
            r'([^\s，。、]{2,20})科技有限公司',
            r'([^\s，。、]{2,20})有限公司',
            r'([^\s，。、]{2,20})股份有限公司',
            r'([^\s，。、]{2,20})集团',
        ]
        
        companies = []
        for pattern in company_patterns:
            matches = re.findall(pattern, text)
            companies.extend(matches)
        
        return list(set([c.strip() for c in companies if len(c.strip()) > 1]))

    def extract_education(self, text: str) -> List[str]:
        education_keywords = [
            '学士', '本科', '硕士', '博士', '研究生',
            '大学', '学院', '学校', '毕业', '就读',
            '计算机科学', '软件工程', '电子工程', '自动化', '数学',
        ]
        
        education_info = []
        lines = text.split('\n')
        
        for line in lines:
            for keyword in education_keywords:
                if keyword in line and len(line.strip()) > 5:
                    education_info.append(line.strip())
                    break
        
        return list(set(education_info))

    def parse(self, pdf_path: str) -> Dict[str, any]:
        raw_text = self.extract_text_from_pdf(pdf_path)
        
        return {
            'skills': self.extract_skills(raw_text),
            'companies': self.extract_companies(raw_text),
            'education': self.extract_education(raw_text),
            'raw_text': raw_text[:2000]
        }


def get_resume_parser() -> ResumeParser:
    return ResumeParser()
