import docker
import asyncio
import uuid
import logging
from typing import Optional, List, Dict, Any
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import time
import os
import tempfile

logger = logging.getLogger(__name__)


class SandboxContainer:
    """沙箱容器实例"""
    
    def __init__(self, container, language: str):
        self.container = container
        self.language = language
        self.id = container.id
        self.created_at = time.time()
        self.in_use = False
        self.use_count = 0


class DockerSandboxPool:
    """Docker 沙箱容器池"""
    
    def __init__(self, pool_size: int = 5, max_uses_per_container: int = 10, 
                 timeout: int = 30, memory_limit: str = "256m", cpus: float = 0.5):
        self.pool_size = pool_size
        self.max_uses_per_container = max_uses_per_container
        self.timeout = timeout
        self.memory_limit = memory_limit
        self.cpus = cpus
        
        self.client = docker.from_env()
        self.pools: Dict[str, List[SandboxContainer]] = {
            "python": [],
            "javascript": [],
            "java": []
        }
        
        self.locks: Dict[str, asyncio.Lock] = {
            lang: asyncio.Lock() for lang in self.pools.keys()
        }
        
        self.executor = ThreadPoolExecutor(max_workers=pool_size * 2)
        self._initialized = False
    
    async def initialize(self):
        """初始化容器池"""
        if self._initialized:
            return
        
        logger.info("Initializing Docker sandbox pool...")
        
        await self._cleanup_old_containers()
        
        for language in self.pools.keys():
            for _ in range(self.pool_size):
                container = await self._create_container(language)
                if container:
                    self.pools[language].append(SandboxContainer(container, language))
        
        self._initialized = True
        logger.info(f"Sandbox pool initialized, total containers: {sum(len(p) for p in self.pools.values())}")
    
    async def _cleanup_old_containers(self):
        """清理旧的沙箱容器"""
        try:
            containers = self.client.containers.list(all=True, filters={"name": "interview-sandbox-"})
            for container in containers:
                try:
                    container.stop(timeout=5)
                    container.remove(force=True)
                except Exception as e:
                    logger.warning(f"Failed to cleanup container {container.id}: {e}")
        except Exception as e:
            logger.warning(f"Failed to cleanup old containers: {e}")
    
    async def _create_container(self, language: str) -> Optional[docker.models.containers.Container]:
        """创建新容器"""
        try:
            container_id = str(uuid.uuid4())[:12]
            name = f"interview-sandbox-{language}-{container_id}"
            
            if language == "python":
                image = "python:3.11-slim"
                command = "tail -f /dev/null"
            elif language == "javascript":
                image = "node:18-alpine"
                command = "tail -f /dev/null"
            elif language == "java":
                image = "openjdk:17-slim"
                command = "tail -f /dev/null"
            else:
                return None
            
            loop = asyncio.get_event_loop()
            container = await loop.run_in_executor(
                self.executor,
                lambda: self.client.containers.run(
                    image,
                    command=command,
                    name=name,
                    detach=True,
                    network_disabled=True,
                    mem_limit=self.memory_limit,
                    nano_cpus=int(self.cpus * 1e9),
                    pids_limit=32,
                    read_only=False,
                    tmpfs={"/tmp": "size=64m"},
                    auto_remove=False,
                    privileged=False
                )
            )
            
            logger.info(f"Created {language} container: {container.id[:12]}")
            return container
            
        except Exception as e:
            logger.error(f"Failed to create {language} container: {e}")
            return None
    
    async def _destroy_container(self, container: SandboxContainer):
        """销毁容器"""
        try:
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(
                self.executor,
                lambda: container.container.stop(timeout=5)
            )
            await loop.run_in_executor(
                self.executor,
                lambda: container.container.remove(force=True)
            )
            logger.info(f"Destroyed {container.language} container: {container.id[:12]}")
        except Exception as e:
            logger.warning(f"Failed to destroy container: {e}")
    
    @contextmanager
    async def acquire(self, language: str, timeout: float = 10) -> SandboxContainer:
        """获取容器"""
        if language not in self.pools:
            raise ValueError(f"Unsupported language: {language}")
        
        start_time = time.time()
        
        while time.time() - start_time < timeout:
            async with self.locks[language]:
                for container in self.pools[language]:
                    if not container.in_use:
                        container.in_use = True
                        container.use_count += 1
                        try:
                            yield container
                        finally:
                            container.in_use = False
                            
                            if container.use_count >= self.max_uses_per_container:
                                await self._destroy_container(container)
                                self.pools[language].remove(container)
                                
                                new_container = await self._create_container(language)
                                if new_container:
                                    self.pools[language].append(SandboxContainer(new_container, language))
                        return
            
            await asyncio.sleep(0.1)
        
        raise TimeoutError(f"No {language} container available after {timeout}s")
    
    async def execute_code(self, language: str, code: str, input_data: Optional[str] = None) -> Dict[str, Any]:
        """执行代码"""
        if not self._initialized:
            await self.initialize()
        
        try:
            async with self.acquire(language) as sandbox:
                loop = asyncio.get_event_loop()
                
                with tempfile.NamedTemporaryFile(mode='w', suffix=f'.{self._get_file_ext(language)}', delete=False) as f:
                    f.write(code)
                    temp_file = f.name
                
                try:
                    container_path = f"/tmp/code.{self._get_file_ext(language)}"
                    
                    await loop.run_in_executor(
                        self.executor,
                        lambda: sandbox.container.put_archive(
                            "/tmp",
                            docker.utils.build_tar(
                                os.path.dirname(temp_file),
                                arcname="",
                                filter=None
                            )
                        )
                    )
                    
                    exec_command = self._get_exec_command(language, container_path)
                    
                    start_time = time.time()
                    
                    def run_exec():
                        exit_code, output = sandbox.container.exec_run(
                            exec_command,
                            timeout=self.timeout,
                            demux=True
                        )
                        return exit_code, output
                    
                    exit_code, output = await loop.run_in_executor(self.executor, run_exec)
                    
                    execution_time = time.time() - start_time
                    
                    stdout = output[0].decode('utf-8', errors='replace') if output[0] else ''
                    stderr = output[1].decode('utf-8', errors='replace') if output[1] else ''
                    
                    return {
                        'exit_code': exit_code,
                        'stdout': stdout,
                        'stderr': stderr,
                        'execution_time': round(execution_time, 3),
                        'container_id': sandbox.id[:12],
                        'success': exit_code == 0
                    }
                    
                finally:
                    os.unlink(temp_file)
                    
        except Exception as e:
            logger.error(f"Code execution failed: {e}")
            return {
                'success': False,
                'error': str(e),
                'execution_time': 0
            }
    
    def _get_file_ext(self, language: str) -> str:
        """获取文件扩展名"""
        ext_map = {
            'python': 'py',
            'javascript': 'js',
            'java': 'java'
        }
        return ext_map.get(language, 'txt')
    
    def _get_exec_command(self, language: str, file_path: str) -> List[str]:
        """获取执行命令"""
        if language == 'python':
            return ['python', file_path]
        elif language == 'javascript':
            return ['node', file_path]
        elif language == 'java':
            return ['sh', '-c', f"cd /tmp && javac {os.path.basename(file_path)} && java {os.path.basename(file_path)[:-5]}"]
        return []
    
    async def shutdown(self):
        """关闭容器池"""
        logger.info("Shutting down sandbox pool...")
        
        for language, containers in self.pools.items():
            for container in containers:
                await self._destroy_container(container)
        
        self.pools = {lang: [] for lang in self.pools.keys()}
        self._initialized = False
        
        logger.info("Sandbox pool shutdown complete")


_sandbox_pool: Optional[DockerSandboxPool] = None


def get_sandbox_pool() -> DockerSandboxPool:
    global _sandbox_pool
    if _sandbox_pool is None:
        _sandbox_pool = DockerSandboxPool(pool_size=5, max_uses_per_container=10)
    return _sandbox_pool
