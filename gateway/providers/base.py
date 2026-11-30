from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path

from gateway.models import ShotSpec


class ProviderError(RuntimeError):
    """视频服务不可用或调用失败。"""

    def __init__(self, message: str, *, retryable: bool = False, status_code: int | None = None):
        super().__init__(message)
        self.retryable = retryable
        self.status_code = status_code


@dataclass
class RenderContext:
    job_id: str
    workdir: Path
    width: int
    height: int
    fps: int
    style: str
    title: str
    aspect_ratio: str = "9:16"


class VideoProvider(ABC):
    name: str = "base"
    label: str = "基础服务"
    note: str = ""
    supports_reference_image: bool = False
    supports_seed: bool = False

    @abstractmethod
    async def generate(
        self,
        shot: ShotSpec,
        ctx: RenderContext,
        output: Path,
        index: int = 0,
        total: int = 1,
    ) -> Path:
        raise NotImplementedError

    def configured(self) -> bool:
        return True

    def info(self) -> dict:
        return {
            "name": self.name,
            "label": self.label,
            "configured": self.configured(),
            "note": self.note,
            "supports_reference_image": self.supports_reference_image,
            "supports_seed": self.supports_seed,
        }
