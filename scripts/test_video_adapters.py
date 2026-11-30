"""离线验证火山 Ark / 可灵适配器的异步任务链路。"""
from __future__ import annotations

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from gateway import config
from gateway.models import ShotSpec
from gateway.providers.base import RenderContext
from gateway.providers.kling import KlingProvider
from gateway.providers.volcengine import VolcengineProvider
from gateway.providers.zhipu import ZhipuProvider


async def main() -> int:
    root = Path(__file__).resolve().parent.parent
    workdir = root / "data" / "preview"
    workdir.mkdir(parents=True, exist_ok=True)

    config.ARK_API_KEY = "test"
    config.ARK_BASE_URL = "http://127.0.0.1:8100"
    config.ARK_VIDEO_MODEL = "test-ark-model"
    config.KLING_ACCESS_KEY = "test-ak"
    config.KLING_SECRET_KEY = "test-sk"
    config.KLING_MODEL = "test-kling-model"
    config.RENDER_TIMEOUT = 60
    config.ZHIPU_API_KEY = "test"
    config.ZHIPU_BASE_URL = "http://127.0.0.1:8100/paas/v4"
    config.ZHIPU_VIDEO_MODEL = "cogvideox-flash"

    import gateway.providers.kling as kling_module

    kling_module.KLING_BASE_URL = "http://127.0.0.1:8100"

    shot = ShotSpec(prompt="雨夜天台，测试镜头", duration=3, seed=42)
    ctx = RenderContext(
        job_id="adapter_test",
        workdir=workdir,
        width=320,
        height=568,
        fps=24,
        style="测试",
        title="适配器测试",
    )

    for provider, output in (
        (VolcengineProvider(), workdir / "ark_adapter.mp4"),
        (KlingProvider(), workdir / "kling_adapter.mp4"),
        (ZhipuProvider(), workdir / "zhipu_adapter.mp4"),
    ):
        await provider.generate(shot, ctx, output, index=0, total=1)
        assert output.exists() and output.stat().st_size > 0, output
        print(f"[OK] {provider.name}: {output.stat().st_size} bytes")

    print("ADAPTER_CHECKS_PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
