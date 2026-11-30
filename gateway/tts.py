from __future__ import annotations

import logging
from pathlib import Path

from gateway import config

logger = logging.getLogger(__name__)


async def synthesize(text: str, voice: str, output: Path) -> bool:
    """Edge TTS 免费配音；失败时静默降级为无配音。"""
    text = " ".join((text or "").split())
    if not text:
        return False

    try:
        import edge_tts
    except ImportError:
        logger.warning("未安装 edge-tts，跳过配音")
        return False

    try:
        output.parent.mkdir(parents=True, exist_ok=True)
        communicate = edge_tts.Communicate(
            text,
            voice or config.TTS_VOICE,
            rate=config.TTS_RATE,
        )
        await communicate.save(str(output))
        if output.exists() and output.stat().st_size > 1024:
            return True
        logger.warning("Edge TTS 返回文件为空：%s", text[:30])
        return False
    except Exception as exc:
        logger.warning("Edge TTS 失败（将使用静音）：%s", exc)
        return False
