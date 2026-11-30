from __future__ import annotations

import asyncio
import base64
import mimetypes
import time
from pathlib import Path
from urllib.parse import urlparse

import httpx

from gateway import config
from gateway.models import ShotSpec
from gateway.providers.base import ProviderError, RenderContext, VideoProvider


class ZhipuProvider(VideoProvider):
    """智谱 CogVideoX-Flash：官方免费视频模型，异步任务 + 轮询。

    文档：https://docs.bigmodel.cn/cn/guide/models/free/cogvideox-flash
    POST /videos/generations -> GET /async-result/{id}
    """

    name = "zhipu"
    label = "智谱 CogVideoX-Flash（免费）"
    note = "免费视频模型；需要 ZHIPU_API_KEY，注册并实名后即可调用。"
    supports_reference_image = True
    supports_seed = False

    def configured(self) -> bool:
        return bool(config.ZHIPU_API_KEY)

    def _size(self, aspect_ratio: str) -> str:
        if aspect_ratio == "16:9":
            return "1920x1080"
        if aspect_ratio == "1:1":
            return "1024x1024"
        return "1080x1920"

    def _image_input(self, image: str) -> str:
        """本地上传文件转 Base64；公网 URL 原样返回。"""
        if not image or image.startswith("data:image/"):
            return image
        parsed = urlparse(image)
        if parsed.path.startswith("/files/"):
            local = config.DATA_DIR / parsed.path[len("/files/") :]
            if local.exists():
                mime = mimetypes.guess_type(local.name)[0] or "image/png"
                encoded = base64.b64encode(local.read_bytes()).decode("ascii")
                return f"data:{mime};base64,{encoded}"
        return image

    async def generate(
        self,
        shot: ShotSpec,
        ctx: RenderContext,
        output: Path,
        index: int = 0,
        total: int = 1,
    ) -> Path:
        if not self.configured():
            raise ProviderError("未配置 ZHIPU_API_KEY，请先在 .env 填入智谱 API Key。")

        prompt = shot.prompt.strip()[:512]
        image = shot.reference_image or (shot.reference_images[0] if shot.reference_images else None)
        if not prompt and not image:
            raise ProviderError("CogVideoX-Flash 需要 prompt 或参考图。")

        body: dict = {
            "model": config.ZHIPU_VIDEO_MODEL,
            "prompt": prompt,
            "size": self._size(ctx.aspect_ratio),
            "fps": 30,
            "with_audio": False,
            "request_id": f"{ctx.job_id}-{index}-{int(time.time() * 1000)}"[:128],
        }
        if image:
            body["image_url"] = self._image_input(image)

        headers = {
            "Authorization": f"Bearer {config.ZHIPU_API_KEY}",
            "Content-Type": "application/json",
        }
        timeout = httpx.Timeout(60.0, connect=20.0, read=120.0)

        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(
                f"{config.ZHIPU_BASE_URL}/videos/generations",
                headers=headers,
                json=body,
            )
            data = response.json() if response.content else {}
            if response.status_code >= 400:
                retryable = response.status_code == 429 or response.status_code >= 500
                raise ProviderError(
                    f"智谱创建任务失败 {response.status_code}：{str(data)[:800]}",
                    retryable=retryable,
                    status_code=response.status_code,
                )
            error = data.get("error") if isinstance(data, dict) else None
            if error:
                raise ProviderError(f"智谱创建任务失败：{str(error)[:800]}")

            task_id = data.get("id")
            if not task_id:
                raise ProviderError(f"智谱未返回任务 ID：{str(data)[:800]}")

            deadline = time.monotonic() + config.RENDER_TIMEOUT
            while time.monotonic() < deadline:
                await asyncio.sleep(5)
                poll = await client.get(
                    f"{config.ZHIPU_BASE_URL}/async-result/{task_id}",
                    headers=headers,
                )
                result = poll.json() if poll.content else {}
                if poll.status_code >= 400:
                    retryable = poll.status_code == 429 or poll.status_code >= 500
                    raise ProviderError(
                        f"智谱查询任务失败 {poll.status_code}：{str(result)[:800]}",
                        retryable=retryable,
                        status_code=poll.status_code,
                    )
                if isinstance(result, dict) and result.get("error"):
                    raise ProviderError(f"智谱任务失败：{str(result['error'])[:800]}")

                status = str(result.get("task_status", "")).upper()
                if status == "SUCCESS":
                    videos = result.get("video_result") or []
                    url = videos[0].get("url") if videos else None
                    if not url:
                        raise ProviderError(f"智谱任务成功但未找到视频地址：{str(result)[:800]}")
                    await self._download(client, url, output)
                    return output
                if status == "FAIL":
                    raise ProviderError(f"智谱任务失败：{str(result)[:800]}")

            raise ProviderError("智谱任务轮询超时，请稍后重试或调大 RENDER_TIMEOUT。", retryable=True)

    @staticmethod
    async def _download(client: httpx.AsyncClient, url: str, output: Path) -> None:
        output.parent.mkdir(parents=True, exist_ok=True)
        async with client.stream("GET", url) as response:
            response.raise_for_status()
            with output.open("wb") as handle:
                async for chunk in response.aiter_bytes(1024 * 1024):
                    handle.write(chunk)
