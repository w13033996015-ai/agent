from __future__ import annotations

import os
import shutil
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")


def _env(name: str, default: str = "") -> str:
    value = os.getenv(name)
    return value.strip() if value and value.strip() else default


def _env_int(name: str, default: int) -> int:
    try:
        return int(_env(name, str(default)))
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    try:
        return float(_env(name, str(default)))
    except ValueError:
        return default


DATA_DIR = ROOT_DIR / "data"
JOBS_DIR = DATA_DIR / "jobs"
OUT_DIR = DATA_DIR / "out"
ASSETS_DIR = ROOT_DIR / "assets"
BGM_DIR = ASSETS_DIR / "bgm"

for _path in (DATA_DIR, JOBS_DIR, OUT_DIR, ASSETS_DIR, BGM_DIR):
    _path.mkdir(parents=True, exist_ok=True)

PUBLIC_BASE_URL = _env("PUBLIC_BASE_URL", "http://localhost:8000").rstrip("/")
DIFY_URL = _env("DIFY_URL", "http://localhost").rstrip("/")
GATEWAY_TOKEN = _env("GATEWAY_TOKEN")

DEFAULT_QUALITY = _env("RENDER_QUALITY", "preview").lower()
DEFAULT_FPS = _env_int("RENDER_FPS", 24)
SHOT_CONCURRENCY = max(1, _env_int("SHOT_CONCURRENCY", 2))
MAX_SHOTS = max(1, _env_int("MAX_SHOTS", 20))
RENDER_TIMEOUT = _env_int("RENDER_TIMEOUT", 900)
SHOT_MAX_ATTEMPTS = max(1, _env_int("SHOT_MAX_ATTEMPTS", 3))
SHOT_RETRY_BACKOFF = max(0.0, _env_float("SHOT_RETRY_BACKOFF", 2.0))
MOCK_ASYNC_DELAY = max(0.0, _env_float("MOCK_ASYNC_DELAY", 1.5))
MOCK_ASYNC_FAIL_ATTEMPTS = max(0, _env_int("MOCK_ASYNC_FAIL_ATTEMPTS", 0))

ENABLE_TTS = _env("ENABLE_TTS", "true").lower() not in {"0", "false", "no", "off"}
TTS_VOICE = _env("TTS_VOICE", "zh-CN-XiaoxiaoNeural")
TTS_RATE = _env("TTS_RATE", "+0%")
TTS_TIMEOUT = max(5, _env_int("TTS_TIMEOUT", 25))

DEFAULT_PROVIDER = _env("DEFAULT_PROVIDER", "mock").lower()

# ===== OpenCode Go（给 Dify 做 OpenAI 兼容转发）=====
OPENCODE_API_KEY = _env("OPENCODE_API_KEY")
OPENCODE_BASE_URL = _env(
    "OPENCODE_BASE_URL", "https://opencode.ai/inference/go/openai/v1"
).rstrip("/")
OPENCODE_MODEL = _env("OPENCODE_MODEL", "deepseek-v4.1-flash")
OPENCODE_SESSION = _env("OPENCODE_SESSION", "ses_manju_local")
OPENCODE_TIMEOUT = max(30, _env_int("OPENCODE_TIMEOUT", 600))

ARK_API_KEY = _env("ARK_API_KEY")
ARK_BASE_URL = _env("ARK_BASE_URL", "https://ark.cn-beijing.volces.com/api/v3").rstrip("/")
ARK_VIDEO_MODEL = _env("ARK_VIDEO_MODEL", "doubao-seedance-1-0-pro-250528")

KLING_ACCESS_KEY = _env("KLING_ACCESS_KEY")
KLING_SECRET_KEY = _env("KLING_SECRET_KEY")
KLING_MODEL = _env("KLING_MODEL", "kling-v2-1")
KLING_MODE = _env("KLING_MODE", "std")

# ===== 智谱 CogVideoX-Flash（免费视频模型）=====
ZHIPU_API_KEY = _env("ZHIPU_API_KEY")
ZHIPU_BASE_URL = _env("ZHIPU_BASE_URL", "https://open.bigmodel.cn/api/paas/v4").rstrip("/")
ZHIPU_VIDEO_MODEL = _env("ZHIPU_VIDEO_MODEL", "cogvideox-flash")

_ffmpeg_cache: str | None = None


def ffmpeg_exe() -> str:
    """优先使用系统 FFmpeg，其次使用 imageio-ffmpeg 自带的二进制。"""
    global _ffmpeg_cache
    if _ffmpeg_cache:
        return _ffmpeg_cache

    configured = _env("FFMPEG_BIN")
    if configured and Path(configured).expanduser().exists():
        _ffmpeg_cache = str(Path(configured).expanduser())
        return _ffmpeg_cache

    found = shutil.which("ffmpeg")
    if found:
        _ffmpeg_cache = found
        return _ffmpeg_cache

    try:
        import imageio_ffmpeg

        _ffmpeg_cache = imageio_ffmpeg.get_ffmpeg_exe()
        return _ffmpeg_cache
    except Exception as exc:  # pragma: no cover - 仅在缺依赖时触发
        raise RuntimeError(
            "未找到 FFmpeg。请安装 FFmpeg，或执行 pip install imageio-ffmpeg。"
        ) from exc


def resolution(aspect_ratio: str, quality: str = "preview") -> tuple[int, int]:
    """按画幅与清晰度返回偶数宽高。"""
    width = 1080 if quality == "high" else 720
    ratio = (aspect_ratio or "9:16").replace("：", ":").strip()

    if ratio == "16:9":
        size = (width, round(width * 9 / 16))
    elif ratio == "1:1":
        size = (width, width)
    else:
        size = (width, round(width * 16 / 9))

    return tuple(max(2, int(v) // 2 * 2) for v in size)  # type: ignore[return-value]
