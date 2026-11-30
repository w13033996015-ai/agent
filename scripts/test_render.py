from __future__ import annotations

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from gateway import render
from gateway.models import EpisodeRequest


REQUEST = {
    "title": "渲染自测",
    "idea": "雨夜录音笔",
    "style": "国漫厚涂",
    "provider": "mock",
    "quality": "preview",
    "tts": False,
    "intro": True,
    "shots": [
        {
            "id": "1",
            "prompt": "28岁女性，黑色齐肩短发，深灰风衣，雨夜天台，远景缓慢推近，冷蓝侧光，国漫厚涂，竖屏9:16",
            "subtitle": "这支录音笔，来自三年后。",
            "duration": 4,
        },
        {
            "id": "2",
            "prompt": "特写，手指按下录音笔播放键，雨水沿发梢滑落，浅景深，暖色霓虹反光，国漫厚涂，竖屏9:16",
            "subtitle": "里面录着，明天的声音。",
            "duration": 4,
        },
    ],
}


async def main() -> int:
    request = EpisodeRequest.model_validate(REQUEST)
    job = render.new_job(request)
    job = await render.run_episode(job)
    print("STATUS:", job.status)
    print("ERROR:", job.error)
    print("VIDEO:", job.video_path)
    print("COVER:", job.cover_path)
    print("DURATION:", job.duration)
    print("SHOTS:", len(job.shots))
    return 0 if job.status == "succeeded" else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
