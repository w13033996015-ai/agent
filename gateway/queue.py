from __future__ import annotations

import asyncio
import logging

from gateway import render, store

logger = logging.getLogger(__name__)


class JobQueue:
    """本地持久队列：服务重启后会把 queued/running 任务重新排队。"""

    def __init__(self) -> None:
        self._queue: asyncio.Queue[str] = asyncio.Queue()
        self._worker: asyncio.Task | None = None
        self._queued: set[str] = set()

    @property
    def size(self) -> int:
        return self._queue.qsize()

    async def start(self) -> None:
        jobs = store.list_all(1000)
        for job in reversed(jobs):
            if job.status == "queued":
                await self.enqueue(job.id)
            elif job.status == "running":
                job.status = "queued"
                job.message = "服务重启，已重新排队"
                store.save(job)
                await self.enqueue(job.id)
        self._worker = asyncio.create_task(self._run(), name="manju-job-queue")
        logger.info("任务队列已启动，恢复 %s 个任务", self._queue.qsize())

    async def stop(self) -> None:
        if self._worker:
            self._worker.cancel()
            try:
                await self._worker
            except asyncio.CancelledError:
                pass
            self._worker = None

    async def enqueue(self, job_id: str) -> None:
        if job_id in self._queued:
            return
        self._queued.add(job_id)
        await self._queue.put(job_id)
        logger.info("任务入队：%s（队列 %s）", job_id, self._queue.qsize())

    async def _run(self) -> None:
        while True:
            job_id = await self._queue.get()
            try:
                job = store.load(job_id)
                if job is None or job.status not in {"queued", "running"}:
                    continue
                await render.run_episode(job)
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("队列任务失败：%s", job_id)
            finally:
                self._queued.discard(job_id)
                self._queue.task_done()


job_queue = JobQueue()
