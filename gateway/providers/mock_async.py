from __future__ import annotations

import asyncio
from pathlib import Path

from gateway import config
from gateway.models import ShotSpec
from gateway.providers.base import ProviderError, RenderContext
from gateway.providers.mock import MockProvider


class MockAsyncProvider(MockProvider):
    """模拟真实视频服务的异步任务：创建 → 轮询 → 下载。

    通过 MOCK_ASYNC_FAIL_ATTEMPTS 可以让每个镜头的前 N 次调用失败，
    用来验证逐镜头重试逻辑，不需要任何外部 Key。
    """

    name = "mock-async"
    label = "Mock 异步（模拟真实视频 API）"
    note = "模拟创建任务/轮询/下载；可配置前 N 次失败，用于测试重试与队列。"
    supports_reference_image = True
    supports_seed = True

    _attempts: dict[tuple[str, int, str], int] = {}

    async def generate(
        self,
        shot: ShotSpec,
        ctx: RenderContext,
        output: Path,
        index: int = 0,
        total: int = 1,
    ) -> Path:
        key = (ctx.job_id, index, shot.id or str(index))
        self._attempts[key] = self._attempts.get(key, 0) + 1
        attempt = self._attempts[key]

        # 模拟提交任务 + 轮询等待
        await asyncio.sleep(config.MOCK_ASYNC_DELAY)

        if attempt <= config.MOCK_ASYNC_FAIL_ATTEMPTS:
            raise ProviderError(
                f"模拟异步视频任务失败（镜头 {index + 1} 第 {attempt} 次尝试）",
                retryable=True,
            )

        return await super().generate(shot, ctx, output, index=index, total=total)
