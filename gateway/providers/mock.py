from __future__ import annotations

from pathlib import Path

from gateway import media, mock_art
from gateway.models import ShotSpec
from gateway.providers.base import RenderContext, VideoProvider


class MockProvider(VideoProvider):
    name = "mock"
    label = "Mock 占位画面（离线可用）"
    note = "无需任何 API Key，用于跑通链路；画面为程序生成的占位图。"
    supports_reference_image = False
    supports_seed = True

    async def generate(
        self,
        shot: ShotSpec,
        ctx: RenderContext,
        output: Path,
        index: int = 0,
        total: int = 1,
    ) -> Path:
        image = ctx.workdir / f"mock_{index:02d}.png"
        mock_art.make_shot_image(
            image,
            index=index,
            total=total,
            prompt=shot.prompt,
            character=shot.character,
            style=ctx.style,
            size=(ctx.width, ctx.height),
            seed=shot.seed,
        )
        await media.image_to_clip(
            image=image,
            output=output,
            width=ctx.width,
            height=ctx.height,
            duration=shot.duration,
            fps=ctx.fps,
            motion=(shot.seed or index),
        )
        return output
