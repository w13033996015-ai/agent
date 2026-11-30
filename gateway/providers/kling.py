from __future__ import annotations

import asyncio
import time
from pathlib import Path

import httpx

from gateway import config
from gateway.models import ShotSpec
from gateway.providers.base import ProviderError, RenderContext, VideoProvider

KLING_BASE_URL = "https://api-beijing.klingai.com"


class KlingProvider(VideoProvider):
    """可灵 Kling 视频生成（异步任务 + JWT 鉴权）。"""

    name = "kling"
    label = "可灵 Kling"
    note = "需要 KLING_ACCESS_KEY / KLING_SECRET_KEY；模型与模式可在 .env 调整。"
    supports_reference_image = True
    supports_seed = True

    def configured(self) -> bool:
        return bool(config.KLING_ACCESS_KEY and config.KLING_SECRET_KEY)

    def _token(self) -> str:
        try:
            import jwt
        except ImportError as exc:
            raise ProviderError("缺少 PyJWT，请执行 pip install PyJWT") from exc

        payload = {
            "iss": config.KLING_ACCESS_KEY,
            "exp": int(time.time()) + 1800,
            "nbf": int(time.time()) - 5,
        }
        return jwt.encode(
            payload,
            config.KLING_SECRET_KEY,
            algorithm="HS256",
            headers={"alg": "HS256", "typ": "JWT"},
        )

    async def generate(
        self,
        shot: ShotSpec,
        ctx: RenderContext,
        output: Path,
        index: int = 0,
        total: int = 1,
    ) -> Path:
        if not self.configured():
            raise ProviderError(
                "未配置 KLING_ACCESS_KEY / KLING_SECRET_KEY，请先在 .env 中填写可灵密钥。"
            )

        ratio = ctx.aspect_ratio if ctx.aspect_ratio in {"9:16", "16:9", "1:1"} else "9:16"
        duration = "5" if shot.duration <= 5 else "10"
        mode = config.KLING_MODE if config.KLING_MODE in {"std", "pro"} else "std"

        body = {
            "model_name": config.KLING_MODEL,
            "prompt": shot.prompt,
            "negative_prompt": shot.negative_prompt or "",
            "cfg_scale": 0.5,
            "mode": mode,
            "duration": duration,
            "aspect_ratio": ratio,
        }
        if shot.seed is not None:
            body["seed"] = shot.seed
        if shot.reference_image:
            if shot.reference_image.startswith("/files/"):
                raise ProviderError("本地参考图仅智谱支持；可灵请填写公网图片 URL。")
            body["image"] = shot.reference_image

        path = "/v1/videos/image2video" if shot.reference_image else "/v1/videos/text2video"
        headers = {
            "Authorization": f"Bearer {self._token()}",
            "Content-Type": "application/json",
        }
        timeout = httpx.Timeout(60.0, connect=20.0, read=120.0)

        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.post(f"{KLING_BASE_URL}{path}", headers=headers, json=body)
            data = response.json() if response.content else {}
            if response.status_code >= 400 or data.get("code", 0) != 0:
                retryable = response.status_code == 429 or response.status_code >= 500
                raise ProviderError(
                    f"可灵创建任务失败 {response.status_code}：{str(data)[:800]}",
                    retryable=retryable,
                    status_code=response.status_code,
                )

            task_id = (data.get("data") or {}).get("task_id")
            if not task_id:
                raise ProviderError(f"可灵未返回任务 ID：{data}")

            deadline = time.monotonic() + config.RENDER_TIMEOUT
            while time.monotonic() < deadline:
                await asyncio.sleep(5)
                poll = await client.get(
                    f"{KLING_BASE_URL}{path}/{task_id}",
                    headers={"Authorization": f"Bearer {self._token()}"},
                )
                result = poll.json() if poll.content else {}
                if poll.status_code >= 400 or result.get("code", 0) != 0:
                    retryable = poll.status_code == 429 or poll.status_code >= 500
                    raise ProviderError(
                        f"可灵查询任务失败 {poll.status_code}：{str(result)[:800]}",
                        retryable=retryable,
                        status_code=poll.status_code,
                    )

                task = result.get("data") or {}
                status = str(task.get("task_status", "")).lower()
                if status == "succeed":
                    videos = (task.get("task_result") or {}).get("videos") or []
                    if not videos or not videos[0].get("url"):
                        raise ProviderError(f"可灵任务成功但未找到视频地址：{task}")
                    await self._download(client, videos[0]["url"], output)
                    return output
                if status == "failed":
                    message = task.get("task_status_msg") or task
                    raise ProviderError(f"可灵任务失败：{message}")

            raise ProviderError("可灵任务轮询超时，请调大 RENDER_TIMEOUT 后重试。", retryable=True)

    @staticmethod
    async def _download(client: httpx.AsyncClient, url: str, output: Path) -> None:
        output.parent.mkdir(parents=True, exist_ok=True)
        async with client.stream("GET", url) as response:
            response.raise_for_status()
            with output.open("wb") as handle:
                async for chunk in response.aiter_bytes(1024 * 1024):
                    handle.write(chunk)
