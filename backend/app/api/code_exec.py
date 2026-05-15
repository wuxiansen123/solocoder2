from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from ..auth import get_current_user
from ..models import User
from ..code_executor import execute_code

router = APIRouter(prefix="/code", tags=["code"])


class CodeExecutionRequest(BaseModel):
    code: str
    language: str = "python"
    input_data: str = ""


class CodeExecutionResponse(BaseModel):
    output: str
    error: str | None
    execution_time: float


@router.post("/execute", response_model=dict)
async def execute_user_code(
    request: CodeExecutionRequest,
    current_user: User = Depends(get_current_user)
):
    try:
        result = await execute_code(
            code=request.code,
            language=request.language,
            input_data=request.input_data,
            use_sandbox=False
        )

        return {
            "success": True,
            "data": {
                "output": result["output"],
                "error": result.get("error"),
                "execution_time": result["execution_time"]
            }
        }
    except Exception as e:
        return {
            "success": False,
            "error": str(e)
        }


@router.get("/languages", response_model=dict)
async def get_supported_languages():
    return {
        "success": True,
        "data": [
            {
                "id": "python",
                "name": "Python",
                "version": "3.11",
                "default_code": '''def main():
    print("Hello, World!")

if __name__ == "__main__":
    main()'''
            },
            {
                "id": "javascript",
                "name": "JavaScript",
                "version": "ES6+",
                "default_code": '''function main() {
    console.log("Hello, World!");
}

main();'''
            },
            {
                "id": "java",
                "name": "Java",
                "version": "17",
                "default_code": '''public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, World!");
    }
}'''
            }
        ]
    }
