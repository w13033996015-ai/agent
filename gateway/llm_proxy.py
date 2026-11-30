"""OpenAI 兼容转发：把 Dify 的 LLM 请求转发到 OpenCode Go。

Dify 的 OpenAI 供应商只会发 `Authorization`，而 OpenCode Go 还要求
`x-opencode-session`。这一层统一补上，并把 Go Key 留在本机 `.env`。
"""
from __future__ import annotations

import logging

import httpx
from fastapi import APIRouter, Header, HTTPException, Request
from fastapi.responses import Response, StreamingResponse

from gateway import config

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/llm/opencode", tags=["llm"])

_MODEL_INFO = {
    "id": config.OPENCODE_MODEL,
    "object": "model",
    "owned_by": "opencode-go",
    "name": "DeepSeek V4.1 Flash",
    "context_window": 1000000,
    "max_output_tokens": 384000,
}


def _check_access(authorization: str | None) -> None:
    if config.GATEWAY_TOKEN and authorization != f"Bearer {config.GATEWAY_TOKEN}":
        raise HTTPException(status_code=401, detail="网关 token 不正确")
    if not config.OPENCODE_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="网关未配置 OPENCODE_API_KEY，请先在 .env 填入 OpenCode Go 的 API Key。",
        )


def _session_id(request: Request) -> str:
    value = (request.headers.get("x-opencode-session") or config.OPENCODE_SESSION).strip()
    if not value:
        value = "ses_manju_local"
    return value if value.startswith("ses_") else f"ses_{value}"


def _upstream_headers(request: Request) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {config.OPENCODE_API_KEY}",
        "Content-Type": "application/json",
        "Accept": request.headers.get("accept", "application/json"),
        "User-Agent": "manju-gateway/0.1",
        "x-opencode-session": _session_id(request),
    }


@router.get("/v1/models")
async def list_models(authorization: str | None = Header(default=None)) -> dict:
    _check_access(authorization)
    return {"object": "list", "data": [_MODEL_INFO]}


@router.post("/v1/chat/completions")
async def chat_completions(
    request: Request,
    authorization: str | None = Header(default=None),
):
    _check_access(authorization)

    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="请求体不是合法 JSON") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="请求体必须是 JSON 对象")

    payload["model"] = config.OPENCODE_MODEL
    url = f"{config.OPENCODE_BASE_URL}/chat/completions"
    headers = _upstream_headers(request)
    timeout = httpx.Timeout(
        config.OPENCODE_TIMEOUT,
        connect=20.0,
        read=config.OPENCODE_TIMEOUT,
        write=60.0,
        pool=20.0,
    )

    if not payload.get("stream"):
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                upstream = await client.post(url, headers=headers, json=payload)
        except httpx.HTTPError as exc:
            logger.warning("OpenCode Go 请求失败：%s", exc)
            raise HTTPException(status_code=502, detail=f"OpenCode Go 请求失败：{exc}") from exc

        return Response(
            content=upstream.content,
            status_code=upstream.status_code,
            media_type=upstream.headers.get("content-type", "application/json"),
        )

    client = httpx.AsyncClient(timeout=timeout)
    try:
        upstream = await client.send(
            client.build_request("POST", url, headers=headers, json=payload),
            stream=True,
        )
    except httpx.HTTPError as exc:
        await client.aclose()
        logger.warning("OpenCode Go 流式请求失败：%s", exc)
        raise HTTPException(status_code=502, detail=f"OpenCode Go 请求失败：{exc}") from exc

    if upstream.status_code >= 400:
        body = await upstream.aread()
        content_type = upstream.headers.get("content-type", "application/json")
        await upstream.aclose()
        await client.aclose()
        return Response(content=body, status_code=upstream.status_code, media_type=content_type)

    async def stream_body():
        try:
            async for chunk in upstream.aiter_bytes():
                yield chunk
        finally:
            await upstream.aclose()
            await client.aclose()

    return StreamingResponse(
        stream_body(),
        status_code=upstream.status_code,
        media_type=upstream.headers.get("content-type", "text/event-stream"),
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
