from __future__ import annotations

import asyncio
import re
import subprocess
import sys
from pathlib import Path

from gateway import config


def _creation_flags() -> int:
    return getattr(subprocess, "CREATE_NO_WINDOW", 0) if sys.platform == "win32" else 0


async def run_ffmpeg(args: list[str], timeout: int | None = None) -> None:
    exe = config.ffmpeg_exe()
    command = [exe, "-hide_banner", "-loglevel", "error", "-y", *args]
    process = await asyncio.create_subprocess_exec(
        *command,
        stdout=asyncio.subprocess.DEVNULL,
        stderr=asyncio.subprocess.PIPE,
        creationflags=_creation_flags(),
    )
    try:
        _, stderr = await asyncio.wait_for(
            process.communicate(), timeout=timeout or config.RENDER_TIMEOUT
        )
    except TimeoutError:
        process.kill()
        await process.wait()
        raise RuntimeError(f"FFmpeg 执行超时（>{timeout or config.RENDER_TIMEOUT}s）")

    if process.returncode != 0:
        detail = stderr.decode("utf-8", errors="replace").strip()[-1600:]
        raise RuntimeError(f"FFmpeg 执行失败：{detail or process.returncode}")


def probe_duration(path: Path) -> float:
    try:
        from mutagen import File as MutagenFile

        media = MutagenFile(str(path))
        if media is not None and media.info is not None:
            length = float(getattr(media.info, "length", 0))
            if length > 0:
                return round(length, 3)
    except Exception:
        pass

    exe = config.ffmpeg_exe()
    try:
        result = subprocess.run(
            [exe, "-hide_banner", "-i", str(path)],
            capture_output=True,
            check=False,
            timeout=30,
            creationflags=_creation_flags(),
        )
        text = result.stderr.decode("utf-8", errors="replace")
        match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", text)
        if match:
            hours, minutes, seconds = match.groups()
            return round(int(hours) * 3600 + int(minutes) * 60 + float(seconds), 3)
    except Exception:
        pass

    raise RuntimeError(f"无法读取媒体时长：{path.name}")


def write_concat_list(paths: list[Path], list_path: Path) -> Path:
    lines = []
    for path in paths:
        resolved = str(path.resolve()).replace("\\", "/").replace("'", "'\\''")
        lines.append(f"file '{resolved}'")
    list_path.parent.mkdir(parents=True, exist_ok=True)
    list_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return list_path


async def image_to_clip(
    image: Path,
    output: Path,
    width: int,
    height: int,
    duration: float,
    fps: int,
    motion: int = 0,
    fade: float = 0.0,
) -> Path:
    """把静态图做成轻微推拉镜头。"""
    if motion % 2 == 0:
        zoom = "min(1.10,1.0+0.00055*on)"
    else:
        zoom = "max(1.0,1.10-0.00055*on)"

    fade_filter = ""
    if fade > 0:
        fade = min(fade, duration / 3)
        fade_filter = (
            f",fade=t=in:st=0:d={fade:.2f},"
            f"fade=t=out:st={max(0.0, duration - fade):.2f}:d={fade:.2f}"
        )

    filters = (
        f"scale={width * 2}:{height * 2}:force_original_aspect_ratio=increase,"
        f"crop={width * 2}:{height * 2},"
        f"zoompan=z='{zoom}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={width}x{height}:fps={fps},"
        f"format=yuv420p{fade_filter}"
    )

    await run_ffmpeg(
        [
            "-loop",
            "1",
            "-i",
            str(image),
            "-vf",
            filters,
            "-t",
            f"{duration:.3f}",
            "-r",
            str(fps),
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "22",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "-an",
            str(output),
        ]
    )
    return output


async def normalize_clip(
    source: Path,
    output: Path,
    width: int,
    height: int,
    duration: float,
    fps: int,
    subtitle_png: Path | None = None,
) -> Path:
    """统一分辨率、帧率与时长；可选叠加字幕 PNG。"""
    common = (
        f"scale={width}:{height}:force_original_aspect_ratio=increase,"
        f"crop={width}:{height},setsar=1,fps={fps},"
        "tpad=stop_mode=clone:stop_duration=30"
    )

    if subtitle_png:
        filter_complex = (
            f"[0:v]{common},format=rgba[base];"
            "[base][1:v]overlay=0:0:format=auto,format=yuv420p[v]"
        )
        args = [
            "-stream_loop",
            "-1",
            "-i",
            str(source),
            "-loop",
            "1",
            "-i",
            str(subtitle_png),
            "-filter_complex",
            filter_complex,
            "-map",
            "[v]",
        ]
    else:
        args = [
            "-stream_loop",
            "-1",
            "-i",
            str(source),
            "-vf",
            f"{common},format=yuv420p",
        ]

    args += [
        "-t",
        f"{duration:.3f}",
        "-r",
        str(fps),
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "22",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-an",
        str(output),
    ]
    await run_ffmpeg(args)
    return output


async def silence_wav(output: Path, duration: float) -> Path:
    await run_ffmpeg(
        [
            "-f",
            "lavfi",
            "-i",
            "anullsrc=r=48000:cl=stereo",
            "-t",
            f"{duration:.3f}",
            "-c:a",
            "pcm_s16le",
            str(output),
        ]
    )
    return output


async def audio_to_wav(source: Path, output: Path, duration: float) -> Path:
    await run_ffmpeg(
        [
            "-i",
            str(source),
            "-af",
            "apad",
            "-t",
            f"{duration:.3f}",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(output),
        ]
    )
    return output


async def concat_audio(paths: list[Path], output: Path, workdir: Path) -> Path:
    if not paths:
        raise RuntimeError("没有可拼接的音频")
    list_file = write_concat_list(paths, workdir / "audio_concat.txt")
    await run_ffmpeg(
        [
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(list_file),
            "-c:a",
            "pcm_s16le",
            str(output),
        ]
    )
    return output


async def concat_videos(paths: list[Path], output: Path, workdir: Path) -> Path:
    if not paths:
        raise RuntimeError("没有可拼接的视频")
    list_file = write_concat_list(paths, workdir / "video_concat.txt")
    await run_ffmpeg(
        [
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(list_file),
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            str(output),
        ]
    )
    return output


async def mix_bgm(voice_wav: Path, bgm: Path, output: Path, total_duration: float) -> Path:
    await run_ffmpeg(
        [
            "-i",
            str(voice_wav),
            "-stream_loop",
            "-1",
            "-i",
            str(bgm),
            "-filter_complex",
            (
                f"[1:a]volume=0.12,atrim=0:{total_duration:.3f},asetpts=N/SR/TB[bg];"
                "[0:a][bg]amix=inputs=2:duration=first:normalize=0[a]"
            ),
            "-map",
            "[a]",
            "-c:a",
            "pcm_s16le",
            str(output),
        ]
    )
    return output


async def mux(video: Path, audio: Path, output: Path) -> Path:
    await run_ffmpeg(
        [
            "-i",
            str(video),
            "-i",
            str(audio),
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-shortest",
            "-movflags",
            "+faststart",
            str(output),
        ]
    )
    return output


async def extract_cover(video: Path, output: Path, at: float = 1.0) -> Path:
    await run_ffmpeg(
        [
            "-ss",
            f"{at:.3f}",
            "-i",
            str(video),
            "-frames:v",
            "1",
            "-q:v",
            "3",
            str(output),
        ]
    )
    return output
