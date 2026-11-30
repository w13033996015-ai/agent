"""本地假视频 API：模拟 Ark / Kling 的异步任务协议，用于离线验证适配器。"""
from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse

ROOT = Path(__file__).resolve().parent.parent
_VIDEOS = sorted((ROOT / "data" / "out").glob("*.mp4"))
if not _VIDEOS:
    raise SystemExit("没有可用的测试视频，请先在 data/out 生成一条样片")
VIDEO = _VIDEOS[-1]

app = FastAPI(title="Fake Video API")
_state = {"ark": 0, "kling": 0, "zhipu": 0}


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "video": VIDEO.name}


@app.post("/contents/generations/tasks")
async def ark_create() -> dict:
    _state["ark"] = 0
    return {"id": "ark_task_1"}


@app.get("/contents/generations/tasks/{task_id}")
async def ark_query(task_id: str) -> dict:
    _state["ark"] += 1
    if _state["ark"] < 2:
        return {"id": task_id, "status": "running"}
    return {
        "id": task_id,
        "status": "succeeded",
        "content": {"video_url": "http://127.0.0.1:8100/files/fake.mp4"},
    }


@app.post("/v1/videos/text2video")
async def kling_create() -> dict:
    _state["kling"] = 0
    return {
        "code": 0,
        "message": "SUCCESS",
        "data": {"task_id": "kling_task_1", "task_status": "submitted"},
    }


@app.get("/v1/videos/text2video/{task_id}")
async def kling_query(task_id: str) -> dict:
    _state["kling"] += 1
    if _state["kling"] < 2:
        return {"code": 0, "message": "SUCCESS", "data": {"task_id": task_id, "task_status": "processing"}}
    return {
        "code": 0,
        "message": "SUCCESS",
        "data": {
            "task_id": task_id,
            "task_status": "succeed",
            "task_result": {
                "videos": [{"id": "v1", "url": "http://127.0.0.1:8100/files/fake.mp4", "duration": "5"}]
            },
        },
    }


@app.get("/files/fake.mp4")
async def fake_video() -> FileResponse:
    return FileResponse(VIDEO, media_type="video/mp4")


@app.post("/paas/v4/videos/generations")
async def zhipu_create() -> dict:
    _state["zhipu"] = 0
    return {"model": "cogvideox-flash", "id": "zhipu_task_1", "task_status": "PROCESSING"}


@app.get("/paas/v4/async-result/{task_id}")
async def zhipu_query(task_id: str) -> dict:
    _state["zhipu"] += 1
    if _state["zhipu"] < 2:
        return {"model": "cogvideox-flash", "task_status": "PROCESSING"}
    return {
        "model": "cogvideox-flash",
        "task_status": "SUCCESS",
        "video_result": [
            {
                "url": "http://127.0.0.1:8100/files/fake.mp4",
                "cover_image_url": "http://127.0.0.1:8100/files/fake.jpg",
            }
        ],
    }
