from __future__ import annotations

import asyncio
import base64
import binascii
import html
import io
import json
import logging
import re
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import parse_qs

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import ValidationError

from gateway import __version__, config, render, store
from gateway import characters as character_lib
from gateway.llm_proxy import router as llm_router
from gateway.models import (
    CharacterCard,
    EpisodeJob,
    EpisodeRequest,
    ImageUploadRequest,
    ShotRenderRequest,
)
from gateway.providers import ProviderError, list_providers
from gateway.queue import job_queue


class UTF8JSONResponse(JSONResponse):
    media_type = "application/json; charset=utf-8"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
)
logger = logging.getLogger("gateway")

TEMPLATE_PATH = Path(__file__).resolve().parent / "templates" / "index.html"
CHARACTER_TEMPLATE_PATH = Path(__file__).resolve().parent / "templates" / "characters.html"
_render_slot = asyncio.Semaphore(1)


@asynccontextmanager
async def lifespan(_: FastAPI):
    loop = asyncio.get_running_loop()

    def _quiet_connection_reset(current_loop, context):
        if isinstance(context.get("exception"), ConnectionResetError):
            return
        current_loop.default_exception_handler(context)

    loop.set_exception_handler(_quiet_connection_reset)
    try:
        logger.info("FFmpeg: %s", config.ffmpeg_exe())
    except Exception as exc:
        logger.error("FFmpeg 不可用：%s", exc)
    await job_queue.start()
    logger.info("网关已启动，公开地址：%s", config.PUBLIC_BASE_URL)
    yield
    await job_queue.stop()


app = FastAPI(
    title="漫剧渲染网关",
    description="Dify 漫剧工作流的视频渲染、配音、字幕与合成后端。",
    version=__version__,
    lifespan=lifespan,
    default_response_class=UTF8JSONResponse,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(llm_router)

app.mount("/files", StaticFiles(directory=config.DATA_DIR), name="files")


async def require_token(x_api_key: str | None = Header(default=None, alias="X-API-Key")) -> None:
    if config.GATEWAY_TOKEN and x_api_key != config.GATEWAY_TOKEN:
        raise HTTPException(status_code=401, detail="X-API-Key 缺失或不正确")


def with_urls(job: EpisodeJob) -> dict:
    data = job.model_dump()
    if job.video_path:
        data["video_url"] = f"/files/{job.video_path}"
        data["preview_url"] = f"{config.PUBLIC_BASE_URL}/files/{job.video_path}"
        data["download_url"] = data["preview_url"]
    if job.cover_path:
        data["cover_url"] = f"/files/{job.cover_path}"
        data["cover_preview_url"] = f"{config.PUBLIC_BASE_URL}/files/{job.cover_path}"
    for shot in data.get("shots", []):
        clip = shot.get("clip")
        if clip:
            shot["clip_url"] = f"/files/{clip}"
    return data


@app.get("/health")
async def health() -> dict:
    ffmpeg = None
    try:
        ffmpeg = config.ffmpeg_exe()
    except Exception as exc:
        ffmpeg = f"unavailable: {exc}"

    try:
        import edge_tts  # noqa: F401

        tts_ready = True
    except ImportError:
        tts_ready = False

    return {
        "status": "ok",
        "version": __version__,
        "ffmpeg": ffmpeg,
        "tts": tts_ready,
        "public_base_url": config.PUBLIC_BASE_URL,
        "providers": list_providers(),
        "queue": job_queue.size,
        "characters": len(character_lib.load_all()),
    }


@app.get("/api/v1/providers")
async def providers(_: None = Depends(require_token)) -> dict:
    return {"providers": list_providers()}


@app.post("/api/v1/episodes/render")
async def render_episode(
    request: EpisodeRequest, _: None = Depends(require_token)
) -> dict:
    """同步渲染整集（Mock 通常 20~60 秒）。"""
    async with _render_slot:
        job = render.new_job(request)
        job = await render.run_episode(job)
    return with_urls(job)


async def _episode_request_from_raw(request: Request) -> EpisodeRequest:
    """兼容 x-www-form-urlencoded，避免 Dify 里 JSON 字符串转义踩坑。"""
    content_type = (request.headers.get("content-type") or "").lower()
    body = await request.body()
    try:
        if "application/json" in content_type:
            return EpisodeRequest.model_validate(json.loads(body.decode("utf-8")))
        form = parse_qs(body.decode("utf-8"), keep_blank_values=True)
        payload = (form.get("payload_json") or [""])[0]
        if not payload:
            raise HTTPException(status_code=422, detail="缺少 payload_json 字段")
        return EpisodeRequest(payload_json=payload)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=422, detail=f"请求体不是合法 JSON：{exc}") from exc
    except ValidationError as exc:
        raise HTTPException(status_code=422, detail=exc.errors(include_url=False)) from exc


@app.post("/api/v1/episodes/render-form")
async def render_episode_form(
    request: Request, _: None = Depends(require_token)
) -> dict:
    """同步渲染整集，接受表单编码的 payload_json（Dify 推荐）。"""
    episode = await _episode_request_from_raw(request)
    async with _render_slot:
        job = render.new_job(episode)
        job = await render.run_episode(job)
    return with_urls(job)


@app.post("/api/v1/episodes/jobs")
async def create_episode_job(
    request: EpisodeRequest, _: None = Depends(require_token)
) -> dict:
    """异步创建整集渲染任务，交给本地持久队列。"""
    job = render.new_job(request)
    await job_queue.enqueue(job.id)
    return with_urls(job)


@app.get("/api/v1/episodes/jobs")
async def list_jobs(
    limit: int = Query(default=12, ge=1, le=100),
    _: None = Depends(require_token),
) -> dict:
    return {"jobs": [with_urls(job) for job in store.list_recent(limit)]}


@app.get("/api/v1/episodes/jobs/{job_id}")
async def get_job(job_id: str, _: None = Depends(require_token)) -> dict:
    job = store.load(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="任务不存在")
    return with_urls(job)


@app.post("/api/v1/episodes/jobs/{job_id}/retry")
async def retry_job(job_id: str, _: None = Depends(require_token)) -> dict:
    """重新排队整集；逐镜头自动重试已在渲染内部完成。"""
    job = store.load(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="任务不存在")
    if job.status == "running":
        raise HTTPException(status_code=409, detail="任务正在运行，不能重复提交")

    job.status = "queued"
    job.progress = 0
    job.message = "重新排队"
    job.error = None
    job.video_path = None
    job.cover_path = None
    job.shots = []
    job.duration = 0
    store.save(job)
    await job_queue.enqueue(job.id)
    return with_urls(job)


@app.delete("/api/v1/episodes/jobs/{job_id}")
async def delete_job(job_id: str, _: None = Depends(require_token)) -> dict:
    """删除作品：任务目录 + 成片 + 封面。运行/排队中的任务不能删除。"""
    job = store.load(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="任务不存在")
    if job.status in {"running", "queued"}:
        raise HTTPException(status_code=409, detail="任务正在运行或排队，不能删除")
    if not store.delete(job_id):
        raise HTTPException(status_code=404, detail="任务文件不存在")
    return {"deleted": job_id}


@app.get("/api/v1/characters")
async def list_characters(_: None = Depends(require_token)) -> dict:
    return {"characters": [card.model_dump() for card in character_lib.load_all()]}


@app.put("/api/v1/characters")
async def upsert_character(card: CharacterCard, _: None = Depends(require_token)) -> dict:
    saved = character_lib.upsert(card)
    return {"character": saved.model_dump()}


@app.post("/api/v1/characters/import")
async def import_characters(cards: list[CharacterCard], _: None = Depends(require_token)) -> dict:
    saved = [character_lib.upsert(card).model_dump() for card in cards]
    return {"characters": saved, "count": len(saved)}


@app.delete("/api/v1/characters/{name}")
async def delete_character(name: str, _: None = Depends(require_token)) -> dict:
    if not character_lib.delete(name):
        raise HTTPException(status_code=404, detail="角色不存在")
    return {"deleted": name}


@app.post("/api/v1/uploads/image")
async def upload_image(payload: ImageUploadRequest, _: None = Depends(require_token)) -> dict:
    """接收前端 Base64 图片，保存到 data/uploads，返回本地 /files URL。"""
    match = re.match(
        r"^data:(image/(?:png|jpeg|jpg));base64,(.+)$",
        payload.data.strip(),
        flags=re.DOTALL,
    )
    if not match:
        raise HTTPException(status_code=400, detail="只支持 PNG / JPG 图片")
    _mime, encoded = match.groups()
    try:
        raw = base64.b64decode(encoded, validate=False)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(status_code=400, detail="图片 Base64 解码失败") from exc
    if not raw:
        raise HTTPException(status_code=400, detail="图片内容为空")
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="单张图片不能超过 5MB")

    try:
        with Image.open(io.BytesIO(raw)) as source:
            if source.width * source.height > 40_000_000:
                raise HTTPException(status_code=413, detail="图片尺寸过大，最多 4000 万像素")
            image = ImageOps.exif_transpose(source)
            if image.mode in {"RGBA", "LA", "P"}:
                rgba = image.convert("RGBA")
                background = Image.new("RGB", rgba.size, (255, 255, 255))
                background.paste(rgba, mask=rgba.getchannel("A"))
                image = background
            else:
                image = image.convert("RGB")
            image.thumbnail((1600, 1600), Image.Resampling.LANCZOS)
            width, height = image.size
            buffer = io.BytesIO()
            image.save(buffer, format="JPEG", quality=88, optimize=True, progressive=True)
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(status_code=400, detail="图片解码失败，请换一张 PNG/JPG") from exc

    processed = buffer.getvalue()
    directory = config.DATA_DIR / "uploads"
    directory.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.jpg"
    (directory / filename).write_bytes(processed)

    url = f"/files/uploads/{filename}"
    return {
        "url": url,
        "public_url": f"{config.PUBLIC_BASE_URL}{url}",
        "size": len(processed),
        "width": width,
        "height": height,
        "content_type": "image/jpeg",
    }


@app.post("/api/v1/shots/render")
async def render_shot(
    request: ShotRenderRequest, _: None = Depends(require_token)
) -> dict:
    """渲染单个镜头，供 Dify 迭代节点或调试使用。"""
    try:
        async with _render_slot:
            result = await render.render_single_shot(request)
    except ProviderError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    result["video_url"] = f"/files/{result['video_path']}"
    result["preview_url"] = f"{config.PUBLIC_BASE_URL}{result['video_url']}"
    result["cover_url"] = f"/files/{result['cover_path']}"
    return result


def _cards(jobs: list[EpisodeJob]) -> str:
    if not jobs:
        return (
            '<div class="empty">还没有作品。填写故事创意后点击「生成样片」，'
            "第一次会自动使用 Mock 占位画面。</div>"
        )

    chunks: list[str] = []
    for job in jobs:
        status_text = {
            "succeeded": "已完成",
            "failed": "失败",
            "running": "渲染中",
            "queued": "排队中",
        }.get(job.status, job.status)
        raw_title = (job.request or {}).get("title") or job.id
        title = html.escape(str(raw_title))

        media = ""
        if job.status == "succeeded" and job.video_path:
            src = f"/files/{job.video_path}"
            poster = f' poster="/files/{job.cover_path}"' if job.cover_path else ""
            media = (
                f'<video src="{src}"{poster} controls preload="metadata" playsinline></video>'
                f'<div class="actions"><a href="{src}" download>下载 MP4</a>'
                f'<span>{job.duration:.1f}s · {len(job.shots)} 个镜头</span>'
                f'<button class="del-btn" data-delete-job="{html.escape(job.id)}">删除</button></div>'
            )
        elif job.status == "failed":
            message = html.escape((job.error or "未知错误")[:300])
            media = (
                f'<div class="error">{message}</div>'
                f'<div class="actions"><span></span>'
                f'<button class="del-btn" data-delete-job="{html.escape(job.id)}">删除</button></div>'
            )
        else:
            media = (
                f'<div class="progress"><div style="width:{job.progress}%"></div></div>'
                f'<div class="muted">{html.escape(job.message or status_text)} · {job.progress}%</div>'
            )

        chunks.append(
            f'<article class="card"><div class="card-head"><h3>{title}</h3>'
            f'<span class="badge {job.status}">{status_text}</span></div>{media}'
            f'<div class="meta">{html.escape(job.id)}</div></article>'
        )
    return "\n".join(chunks)


@app.get("/characters", response_class=HTMLResponse)
async def characters_page() -> str:
    return CHARACTER_TEMPLATE_PATH.read_text(encoding="utf-8")


@app.get("/", response_class=HTMLResponse)
async def dashboard() -> str:
    template = TEMPLATE_PATH.read_text(encoding="utf-8")
    return (
        template.replace("{{CARDS}}", _cards(store.list_recent(12)))
        .replace("{{PUBLIC_BASE_URL}}", config.PUBLIC_BASE_URL)
        .replace("{{DIFY_URL}}", config.DIFY_URL)
        .replace("{{PROVIDERS}}", "".join(
            f'<option value="{html.escape(p["name"])}">{html.escape(p["label"])}'
            f'{"（未配置）" if not p["configured"] else ""}</option>'
            for p in list_providers()
        ))
    )
