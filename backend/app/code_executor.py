import subprocess
import tempfile
import os
import time
from typing import Dict, Optional


class CodeExecutor:
    def __init__(self, timeout: int = 10):
        self.timeout = timeout
        self.language_configs = {
            "python": {
                "ext": ".py",
                "cmd": ["python", "-c"],
                "docker_image": "python:3.11-slim",
                "docker_cmd": ["python", "-c"]
            },
            "javascript": {
                "ext": ".js",
                "cmd": ["node", "-e"],
                "docker_image": "node:18-alpine",
                "docker_cmd": ["node", "-e"]
            },
            "java": {
                "ext": ".java",
                "cmd": None,
                "docker_image": "openjdk:17-slim",
                "docker_cmd": None
            }
        }

    async def execute_local(self, code: str, language: str, input_data: Optional[str] = None) -> Dict:
        start_time = time.time()
        config = self.language_configs.get(language)

        if not config:
            return {
                "output": "",
                "error": f"不支持的语言: {language}",
                "execution_time": 0
            }

        try:
            if language == "java":
                result = await self._execute_java_local(code, input_data)
            else:
                result = await self._execute_script_local(
                    code, config["cmd"], input_data
                )
        except subprocess.TimeoutExpired:
            result = {
                "output": "",
                "error": "执行超时",
                "execution_time": self.timeout
            }
        except Exception as e:
            result = {
                "output": "",
                "error": str(e),
                "execution_time": time.time() - start_time
            }

        return result

    async def _execute_script_local(self, code: str, cmd: list, input_data: Optional[str] = None) -> Dict:
        start_time = time.time()
        full_cmd = cmd + [code]
        process = subprocess.Popen(
            full_cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True
        )
        stdout, stderr = process.communicate(input=input_data, timeout=self.timeout)
        return {
            "output": stdout,
            "error": stderr if stderr else None,
            "execution_time": time.time() - start_time
        }

    async def _execute_java_local(self, code: str, input_data: Optional[str] = None) -> Dict:
        start_time = time.time()
        with tempfile.TemporaryDirectory() as tmpdir:
            java_file = os.path.join(tmpdir, "Main.java")
            with open(java_file, "w") as f:
                f.write(code)

            compile_proc = subprocess.run(
                ["javac", "Main.java"],
                cwd=tmpdir,
                capture_output=True,
                text=True,
                timeout=self.timeout
            )

            if compile_proc.returncode != 0:
                return {
                    "output": "",
                    "error": compile_proc.stderr,
                    "execution_time": time.time() - start_time
                }

            run_proc = subprocess.run(
                ["java", "Main"],
                cwd=tmpdir,
                capture_output=True,
                text=True,
                timeout=self.timeout
            )

            return {
                "output": run_proc.stdout,
                "error": run_proc.stderr if run_proc.stderr else None,
                "execution_time": time.time() - start_time
            }

    async def execute_sandbox(self, code: str, language: str, input_data: Optional[str] = None) -> Dict:
        start_time = time.time()
        config = self.language_configs.get(language)

        if not config:
            return {
                "output": "",
                "error": f"不支持的语言: {language}",
                "execution_time": 0
            }

        try:
            with tempfile.TemporaryDirectory() as tmpdir:
                code_file = os.path.join(tmpdir, f"code{config['ext']}")
                with open(code_file, "w") as f:
                    f.write(code)

                docker_cmd = [
                    "docker", "run", "--rm",
                    "--network", "none",
                    "--memory", "512m",
                    "--cpus", "1",
                    "--pids-limit", "32",
                    "--read-only",
                    "-v", f"{code_file}:/app/code{config['ext']}:ro",
                    "-w", "/app",
                    config["docker_image"]
                ]

                if language == "java":
                    docker_cmd.extend(["javac", "code.java", "&&", "java", "code"])
                else:
                    docker_cmd.extend(config["docker_cmd"] + [code])

                process = subprocess.Popen(
                    docker_cmd,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    text=True
                )
                stdout, stderr = process.communicate(timeout=self.timeout)

                return {
                    "output": stdout,
                    "error": stderr if stderr else None,
                    "execution_time": time.time() - start_time
                }
        except FileNotFoundError:
            return await self.execute_local(code, language, input_data)
        except subprocess.TimeoutExpired:
            return {
                "output": "",
                "error": "执行超时",
                "execution_time": self.timeout
            }
        except Exception as e:
            return {
                "output": "",
                "error": str(e),
                "execution_time": time.time() - start_time
            }


_code_executor = CodeExecutor()


async def execute_code(code: str, language: str, input_data: Optional[str] = None, use_sandbox: bool = False) -> Dict:
    if use_sandbox:
        return await _code_executor.execute_sandbox(code, language, input_data)
    else:
        return await _code_executor.execute_local(code, language, input_data)
