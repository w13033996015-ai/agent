from __future__ import annotations

import asyncio
import time
from pathlib import Path

import httpx

from gateway import config
from gateway.models import ShotSpec
from gateway.providers.base import ProviderError, RenderContext, VideoProvider


class VolcengineProvider(VideoProvider):
    """火山引擎 Ark 视频生成（即梦 / Seedance）。

    采用官方异步任务模式：创建任务 -> 轮询 -> 下载视频。
    模型名与参数以控制台开通的版本为准，如有差异只需改 .env。
    """

    name = "volcengine"
    label = "火山引擎 Ark（即梦 / Seedance）"
    note = "需要 ARK_API_KEY，并在 Ark 控制台开通视频生成模型。"
    supports_reference_image = True
    supports_seed = True

    def configured(self) -> bool:
        return bool(config.ARK_API_KEY)

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {config.ARK_API_KEY}",
            "Content-Type": "application/json",
        }

    def _ratio(self, aspect_ratio: str) -> str:
        return aspect_ratio if aspect_ratio in {"9:16", "16:9", "1:1"} else "9:16"

    async def generate(
        self,
        shot: ShotSpec,
        ctx: RenderContext,
        output: Path,
        index: int = 0,
        total: int = 1,
    ) -> Path:
        if not self.configured():
            raise ProviderError("未配置 ARK_API_KEY，请先在 .env 中填写火山引擎密钥。")

        resolution = "1080p" if ctx.width >= 1080 else "720p"
        duration = 5 if shot.duration <= 5 else 10
        prompt = shot.prompt.replace("\n", " ").strip()
        text = (
            f"{prompt} --resolution {resolution} --ratio {self._ratio(ctx.aspect_ratio)} "
            f"--duration {duration} --watermark false"
        )
        if shot.negative_prompt:
            text += f" --negative {shot.negative_prompt}"
        if shot.seed is not None:
            text += f" --seed {shot.seed}"

        content: list[dict] = [{"type": "text", "text": text}]
        if shot.reference_image:
            if shot.reference_image.startswith("/files/"):
                raise ProviderError("本地参考图仅智谱支持；火山引擎请填写公网图片 URL。")
            content.append({"type": "image_url", "image_url": {"url": shot.reference_image}})

        body = {"model": config.ARK_VIDEO_MODEL, "content": content}
        timeout = httpx.Timeout(60.0, connect=20.0, read=120.0)

        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(
                f"{config.ARK_BASE_URL}/contents/generations/tasks",
                headers=self._headers(),
                json=body,
            )
            if response.status_code >= 400:
                retryable = response.status_code == 429 or response.status_code >= 500
                raise ProviderError(
                    f"Ark 创建任务失败 {response.status_code}：{response.text[:800]}",
                    retryable=retryable,
                    status_code=response.status_code,
                )
            data = response.json()
            task_id = data.get("id") or data.get("task_id")
            if not task_id:
                raise ProviderError(f"Ark 未返回任务 ID：{data}")

            deadline = time.monotonic() + config.RENDER_TIMEOUT
            while time.monotonic() < deadline:
                await asyncio.sleep(5)
                poll = await client.get(
                    f"{config.ARK_BASE_URL}/contents/generations/tasks/{task_id}",
                    headers=self._headers(),
                )
                if poll.status_code >= 400:
                    retryable = poll.status_code == 429 or poll.status_code >= 500
                    raise ProviderError(
                        f"Ark 查询任务失败 {poll.status_code}：{poll.text[:500]}",
                        retryable=retryable,
                        status_code=poll.status_code,
                    )
                result = poll.json()
                status = str(result.get("status", "")).lower()

                if status in {"succeeded", "success", "completed"}:
                    video_url = self._extract_url(result)
                    if not video_url:
                        raise ProviderError(f"Ark 任务成功但未找到视频地址：{result}")
                    await self._download(client, video_url, output)
                    return output

                if status in {"failed", "cancelled", "canceled", "expired"}:
                    error = result.get("error") or result.get("message") or result
                    raise ProviderError(f"Ark 任务失败：{error}")

            raise ProviderError("Ark 任务轮询超时，请稍后重试或调大 RENDER_TIMEOUT。", retryable=True)

    @staticmethod
    def _extract_url(result: dict) -> str | None:
        content = result.get("content")
        if isinstance(content, dict):
            return content.get("video_url") or content.get("url")
        if isinstance(content, list):
            for item in content:
                if isinstance(item, dict) and item.get("video_url"):
                    return item["video_url"]
        return result.get("video_url")

    @staticmethod
    async def _download(client: httpx.AsyncClient, url: str, output: Path) -> None:
        output.parent.mkdir(parents=True, exist_ok=True)
        async with client.stream("GET", url) as response:
            response.raise_for_status()
            with output.open("wb") as handle:
                async for chunk in response.aiter_bytes(1024 * 1024):
                    handle.write(chunk)
