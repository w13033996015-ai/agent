from __future__ import annotations

import asyncio
import logging
import secrets
from datetime import datetime
from pathlib import Path

from gateway import config, media, mock_art, store, tts
from gateway import characters as character_lib
from gateway.models import EpisodeJob, EpisodeRequest, ShotRenderRequest, ShotSpec
from gateway.providers import ProviderError, RenderContext, get_provider

logger = logging.getLogger(__name__)

INTRO_SECONDS = 2.0


async def _generate_with_retry(
    provider,
    shot: ShotSpec,
    ctx: RenderContext,
    output: Path,
    index: int,
    total: int,
    job: EpisodeJob | None = None,
) -> int:
    """逐镜头重试；返回尝试次数。真实模型常见 429/5xx/超时都会在这里恢复。"""
    last_error: Exception | None = None
    for attempt in range(1, config.SHOT_MAX_ATTEMPTS + 1):
        try:
            await provider.generate(shot, ctx, output, index=index, total=total)
            return attempt
        except Exception as exc:  # noqa: BLE001 - 需要按 provider 的错误类型判断是否重试
            last_error = exc
            retryable = not isinstance(exc, ProviderError) or exc.retryable
            logger.warning(
                "镜头 %s 第 %s/%s 次生成失败（retryable=%s）：%s",
                index + 1,
                attempt,
                config.SHOT_MAX_ATTEMPTS,
                retryable,
                exc,
            )
            if attempt >= config.SHOT_MAX_ATTEMPTS or not retryable:
                setattr(exc, "attempts", attempt)
                raise
            if job is not None:
                _progress(
                    job,
                    job.progress,
                    f"镜头 {index + 1} 第 {attempt} 次失败，{config.SHOT_RETRY_BACKOFF:.0f}s 后重试",
                )
            await asyncio.sleep(config.SHOT_RETRY_BACKOFF * attempt)
    if last_error is not None:
        raise last_error
    raise ProviderError(f"镜头 {index + 1} 生成失败")


def new_job(request: EpisodeRequest) -> EpisodeJob:
    job_id = datetime.now().strftime("%Y%m%d_%H%M%S_") + secrets.token_hex(3)
    job = EpisodeJob(
        id=job_id,
        status="queued",
        message="任务已创建",
        request=request.model_dump(exclude={"payload_json"}),
    )
    directory = store.job_dir(job_id)
    (directory / "work").mkdir(parents=True, exist_ok=True)
    store.save(job)
    return job


def _progress(job: EpisodeJob, value: int, message: str) -> None:
    job.progress = max(0, min(99, value))
    job.message = message
    store.save(job)


def _resolve_bgm(value: str | None) -> Path | None:
    if not value:
        return None
    candidate = Path(value).expanduser()
    if not candidate.is_absolute():
        root_candidate = config.ROOT_DIR / candidate
        bgm_candidate = config.BGM_DIR / candidate
        candidate = root_candidate if root_candidate.exists() else bgm_candidate
    return candidate if candidate.exists() else None


async def _run_episode(job: EpisodeJob) -> EpisodeJob:
    request = EpisodeRequest.model_validate(job.request or {})
    directory = store.job_dir(job.id)
    workdir = directory / "work"
    workdir.mkdir(parents=True, exist_ok=True)

    width, height = config.resolution(request.aspect_ratio, request.quality)
    provider = get_provider(request.provider)
    shots = request.shots
    fps = config.DEFAULT_FPS

    available_cards = character_lib.resolve_for_episode(
        request.character_bible, request.use_character_library
    )
    character_lib.strip_injected_tokens(shots, request.character_bible, available_cards)
    used_cards = character_lib.apply_to_shots(shots, available_cards, use_library=False)
    job.characters = [card.model_dump() for card in used_cards]

    job.status = "running"
    job.error = None
    job.progress = 1
    job.message = f"准备渲染 {len(shots)} 个镜头（{width}x{height}）"
    store.save(job)

    try:
        if not provider.configured():
            raise ProviderError(f"{provider.label} 尚未配置密钥，请检查 .env。")

        ctx = RenderContext(
            job_id=job.id,
            workdir=workdir,
            width=width,
            height=height,
            fps=fps,
            style=request.style,
            title=request.title,
            aspect_ratio=request.aspect_ratio,
        )

        # 1. 配音（失败自动降级为静音）
        use_tts = bool(request.tts and config.ENABLE_TTS)
        durations: list[float] = []
        voices: list[Path | None] = []

        for index, shot in enumerate(shots):
            duration = float(shot.duration)
            voice_path: Path | None = None
            if use_tts and shot.subtitle.strip():
                candidate = workdir / f"tts_{index:02d}.mp3"
                preferred_voice = (shot.voice or request.voice).strip()
                try:
                    voiced = await asyncio.wait_for(
                        tts.synthesize(shot.subtitle, preferred_voice, candidate),
                        timeout=config.TTS_TIMEOUT,
                    )
                except TimeoutError:
                    logger.warning("配音超时（%ss），使用静音", config.TTS_TIMEOUT)
                    voiced = False
                if not voiced and preferred_voice != request.voice:
                    try:
                        voiced = await asyncio.wait_for(
                            tts.synthesize(shot.subtitle, request.voice, candidate),
                            timeout=config.TTS_TIMEOUT,
                        )
                    except TimeoutError:
                        voiced = False
                if voiced:
                    try:
                        spoken = media.probe_duration(candidate)
                        duration = max(duration, spoken + 0.45)
                        voice_path = candidate
                    except Exception as exc:
                        logger.warning("读取配音时长失败：%s", exc)
            durations.append(round(min(duration, 30.0), 3))
            voices.append(voice_path)
            _progress(job, 5 + int(20 * (index + 1) / len(shots)), f"配音 {index + 1}/{len(shots)}")

        # 2. 生成并规范化所有镜头
        semaphore = asyncio.Semaphore(config.SHOT_CONCURRENCY)
        completed = 0
        counter_lock = asyncio.Lock()

        async def build_shot(index: int, shot: ShotSpec) -> dict:
            nonlocal completed
            raw = workdir / f"raw_{index:02d}.mp4"
            clip = workdir / f"clip_{index:02d}.mp4"
            attempts = 0
            status = "succeeded"
            error: str | None = None

            try:
                async with semaphore:
                    attempts = await _generate_with_retry(
                        provider, shot, ctx, raw, index, len(shots), job=job
                    )

                    subtitle_png = None
                    if shot.subtitle.strip():
                        subtitle_png = workdir / f"subtitle_{index:02d}.png"
                        mock_art.make_subtitle_png(
                            subtitle_png,
                            shot.subtitle,
                            (width, height),
                        )

                    await media.normalize_clip(
                        source=raw,
                        output=clip,
                        width=width,
                        height=height,
                        duration=durations[index],
                        fps=fps,
                        subtitle_png=subtitle_png,
                    )
            except Exception as exc:  # noqa: BLE001 - 单镜头失败不拖垮整条时间线
                logger.exception("镜头 %s 生成失败", index + 1)
                status = "failed"
                error = str(exc)
                attempts = int(getattr(exc, "attempts", attempts or config.SHOT_MAX_ATTEMPTS))

            async with counter_lock:
                completed += 1
                _progress(
                    job,
                    25 + int(55 * completed / len(shots)),
                    f"处理镜头 {completed}/{len(shots)}",
                )

            return {
                "index": index + 1,
                "id": shot.id,
                "prompt": shot.prompt,
                "subtitle": shot.subtitle,
                "duration": durations[index],
                "provider": provider.name,
                "character": shot.character,
                "seed": shot.seed,
                "voice": shot.voice,
                "reference_image": shot.reference_image,
                "attempts": attempts,
                "clip": f"jobs/{job.id}/work/{clip.name}",
                "status": status,
                "error": error,
            }

        results = await asyncio.gather(
            *(build_shot(index, shot) for index, shot in enumerate(shots))
        )
        job.shots = sorted(results, key=lambda item: item["index"])
        failed_shots = [item for item in results if item.get("status") != "succeeded"]
        if failed_shots:
            detail = "；".join(
                f"镜头 {item['index']}：{item.get('error') or '生成失败'}" for item in failed_shots
            )
            raise ProviderError(f"{len(failed_shots)} 个镜头失败，可稍后重跑：{detail}")

        # 3. 片头
        clips: list[Path] = []
        intro_duration = INTRO_SECONDS if request.intro else 0.0
        if request.intro:
            intro_image = workdir / "intro.png"
            intro_clip = workdir / "intro.mp4"
            mock_art.make_title_image(intro_image, request.title, (width, height))
            await media.image_to_clip(
                image=intro_image,
                output=intro_clip,
                width=width,
                height=height,
                duration=intro_duration,
                fps=fps,
                motion=1,
                fade=0.35,
            )
            clips.append(intro_clip)
        clips.extend(workdir / f"clip_{index:02d}.mp4" for index in range(len(shots)))

        _progress(job, 84, "拼接视频")
        silent_video = workdir / "video_silent.mp4"
        await media.concat_videos(clips, silent_video, workdir)

        # 4. 音轨：片头静音 + 每镜头配音/静音
        audio_parts: list[Path] = []
        if request.intro:
            intro_audio = workdir / "audio_intro.wav"
            await media.silence_wav(intro_audio, intro_duration)
            audio_parts.append(intro_audio)

        for index in range(len(shots)):
            part = workdir / f"audio_{index:02d}.wav"
            if voices[index] and voices[index].exists():
                await media.audio_to_wav(voices[index], part, durations[index])  # type: ignore[arg-type]
            else:
                await media.silence_wav(part, durations[index])
            audio_parts.append(part)

        voice_track = workdir / "voice_track.wav"
        await media.concat_audio(audio_parts, voice_track, workdir)

        total_duration = round(intro_duration + sum(durations), 3)
        final_audio = voice_track
        bgm = _resolve_bgm(request.bgm_path)
        if bgm:
            _progress(job, 88, "混合背景音乐")
            mixed = workdir / "audio_mixed.wav"
            await media.mix_bgm(voice_track, bgm, mixed, total_duration)
            final_audio = mixed

        # 5. 合成成片
        _progress(job, 92, "合成成片")
        output = config.OUT_DIR / f"{job.id}.mp4"
        await media.mux(silent_video, final_audio, output)

        cover = config.OUT_DIR / f"{job.id}.jpg"
        await media.extract_cover(
            output,
            cover,
            at=min(total_duration - 0.2, intro_duration + 0.8),
        )

        job.duration = total_duration
        job.video_path = f"out/{output.name}"
        job.cover_path = f"out/{cover.name}"
        job.status = "succeeded"
        job.progress = 100
        job.message = "渲染完成"
        store.save(job)
        return job

    except asyncio.CancelledError:
        job.status = "failed"
        job.error = "任务被取消（服务重启或请求中断）"
        job.message = "任务已取消"
        job.progress = 100
        store.save(job)
        raise
    except Exception as exc:
        logger.exception("渲染失败")
        job.status = "failed"
        job.error = str(exc)
        job.message = "渲染失败"
        job.progress = 100
        store.save(job)
        return job


_RENDER_SEMAPHORE = asyncio.Semaphore(1)


async def run_episode(job: EpisodeJob) -> EpisodeJob:
    """整集渲染入口：本地同时只跑一条，避免 FFmpeg 抢占 CPU。"""
    async with _RENDER_SEMAPHORE:
        return await _run_episode(job)


async def render_single_shot(request: ShotRenderRequest) -> dict:
    job_id = "shot_" + datetime.now().strftime("%Y%m%d_%H%M%S_") + secrets.token_hex(3)
    directory = store.job_dir(job_id)
    workdir = directory / "work"
    workdir.mkdir(parents=True, exist_ok=True)

    width, height = config.resolution(request.aspect_ratio, request.quality)
    provider = get_provider(request.provider)
    if not provider.configured():
        raise ProviderError(f"{provider.label} 尚未配置密钥，请检查 .env。")

    shot = ShotSpec(
        prompt=request.prompt,
        subtitle=request.subtitle,
        duration=request.duration,
        character=request.character,
        negative_prompt=request.negative_prompt,
        reference_image=request.reference_image,
        seed=request.seed,
        voice=request.voice,
    )
    character_lib.apply_to_shots(
        [shot],
        character_lib.resolve_for_episode([], True),
        use_library=False,
    )
    ctx = RenderContext(
        job_id=job_id,
        workdir=workdir,
        width=width,
        height=height,
        fps=config.DEFAULT_FPS,
        style=request.style,
        title="单镜头",
        aspect_ratio=request.aspect_ratio,
    )

    raw = workdir / "raw.mp4"
    clip = workdir / "clip.mp4"
    attempts = await _generate_with_retry(provider, shot, ctx, raw, 0, 1)
    subtitle_png = None
    if request.subtitle.strip():
        subtitle_png = workdir / "subtitle.png"
        mock_art.make_subtitle_png(subtitle_png, request.subtitle, (width, height))
    await media.normalize_clip(
        source=raw,
        output=clip,
        width=width,
        height=height,
        duration=request.duration,
        fps=config.DEFAULT_FPS,
        subtitle_png=subtitle_png,
    )

    cover = workdir / "cover.jpg"
    await media.extract_cover(clip, cover, at=min(0.8, request.duration / 2))

    return {
        "id": job_id,
        "status": "succeeded",
        "provider": provider.name,
        "attempts": attempts,
        "character": shot.character,
        "seed": shot.seed,
        "duration": request.duration,
        "width": width,
        "height": height,
        "video_path": f"jobs/{job_id}/work/clip.mp4",
        "cover_path": f"jobs/{job_id}/work/cover.jpg",
    }
