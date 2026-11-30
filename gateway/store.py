from __future__ import annotations

import json
import re
import shutil
import threading
from pathlib import Path

from gateway import config
from gateway.models import EpisodeJob, now_iso

_lock = threading.RLock()
_JOB_ID_RE = re.compile(r"^[A-Za-z0-9_-]{6,80}$")


def valid_job_id(job_id: str) -> bool:
    return bool(job_id and _JOB_ID_RE.fullmatch(job_id))


def job_dir(job_id: str) -> Path:
    if not valid_job_id(job_id):
        raise ValueError("非法任务 ID")
    return config.JOBS_DIR / job_id


def save(job: EpisodeJob) -> EpisodeJob:
    job.updated_at = now_iso()
    directory = job_dir(job.id)
    directory.mkdir(parents=True, exist_ok=True)
    target = directory / "job.json"
    temp = directory / "job.json.tmp"
    payload = json.dumps(job.model_dump(), ensure_ascii=False, indent=2)
    with _lock:
        temp.write_text(payload, encoding="utf-8")
        temp.replace(target)
    return job


def load(job_id: str) -> EpisodeJob | None:
    if not valid_job_id(job_id):
        return None
    path = config.JOBS_DIR / job_id / "job.json"
    if not path.exists():
        return None
    try:
        return EpisodeJob.model_validate_json(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def delete(job_id: str) -> bool:
    """删除任务目录、成片和封面。运行中的任务由 API 层拦截。"""
    if not valid_job_id(job_id):
        return False
    directory = config.JOBS_DIR / job_id
    if not directory.exists():
        return False
    shutil.rmtree(directory, ignore_errors=True)
    for suffix in (".mp4", ".jpg"):
        path = config.OUT_DIR / f"{job_id}{suffix}"
        try:
            path.unlink()
        except FileNotFoundError:
            pass
    return True


def list_recent(limit: int = 12) -> list[EpisodeJob]:
    return list_all(limit)


def list_all(limit: int = 1000) -> list[EpisodeJob]:
    jobs: list[EpisodeJob] = []
    for directory in config.JOBS_DIR.iterdir() if config.JOBS_DIR.exists() else []:
        if not directory.is_dir():
            continue
        path = directory / "job.json"
        if not path.exists():
            continue
        try:
            jobs.append(EpisodeJob.model_validate_json(path.read_text(encoding="utf-8")))
        except Exception:
            continue
    jobs.sort(key=lambda item: item.updated_at, reverse=True)
    return jobs[:limit]
