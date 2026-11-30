from __future__ import annotations

import json
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from gateway import config


def now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


class ShotSpec(BaseModel):
    id: str = ""
    prompt: str = Field(min_length=1, max_length=3000)
    subtitle: str = Field(default="", max_length=160)
    duration: float = 5.0
    character: str = Field(default="", max_length=120)
    negative_prompt: str = ""
    reference_image: str | None = None
    reference_images: list[str] = Field(default_factory=list)
    seed: int | None = None
    voice: str | None = None

    @field_validator("duration")
    @classmethod
    def _clamp_duration(cls, value: float) -> float:
        try:
            value = float(value)
        except (TypeError, ValueError):
            value = 5.0
        return round(max(1.5, min(12.0, value)), 2)

    @field_validator("seed")
    @classmethod
    def _normalize_seed(cls, value: int | None) -> int | None:
        if value is None:
            return None
        try:
            return max(0, min(2_147_483_647, int(value)))
        except (TypeError, ValueError):
            return None


class CharacterCard(BaseModel):
    """可复用的角色设定卡。"""

    name: str = Field(min_length=1, max_length=60)
    aliases: list[str] = Field(default_factory=list)
    consistency_token: str = Field(default="", max_length=400)
    appearance: str = Field(default="", max_length=800)
    reference_image: str | None = None
    reference_images: list[str] = Field(default_factory=list)
    voice: str | None = None
    negative_prompt: str = ""
    description: str = ""

    @model_validator(mode="after")
    def _normalize(self) -> CharacterCard:
        self.name = self.name.strip()
        self.aliases = [a.strip() for a in self.aliases if a and a.strip()]
        self.consistency_token = self.consistency_token.strip()
        self.appearance = self.appearance.strip()
        self.voice = (self.voice or "").strip() or None

        images: list[str] = []
        if self.reference_image and self.reference_image.strip():
            images.append(self.reference_image.strip())
        images.extend(item.strip() for item in self.reference_images if item and item.strip())
        self.reference_images = list(dict.fromkeys(images))[:6]
        self.reference_image = self.reference_images[0] if self.reference_images else None
        return self


class ImageUploadRequest(BaseModel):
    filename: str = ""
    data: str = Field(min_length=32)


class EpisodeRequest(BaseModel):
    title: str = ""
    idea: str = ""
    style: str = "国漫厚涂"
    aspect_ratio: str = "9:16"
    quality: str = "preview"
    provider: str = ""
    voice: str = ""
    tts: bool = True
    bgm_path: str | None = None
    reference_image: str | None = None
    character_bible: list[CharacterCard] = Field(default_factory=list)
    use_character_library: bool = True
    intro: bool = True
    target_seconds: int = 45
    shots: list[ShotSpec] = Field(default_factory=list)
    payload_json: str | None = None

    @model_validator(mode="before")
    @classmethod
    def _expand_payload_json(cls, data):
        """接受 Dify HTTP 节点传来的整段 JSON 字符串。"""
        if not isinstance(data, dict):
            return data
        raw = data.get("payload_json")
        if not raw:
            return data
        try:
            payload = json.loads(raw) if isinstance(raw, str) else raw
        except json.JSONDecodeError as exc:
            raise ValueError(f"payload_json 不是合法 JSON：{exc}") from exc
        if not isinstance(payload, dict):
            raise ValueError("payload_json 必须是一个 JSON 对象")
        return payload

    @model_validator(mode="after")
    def _normalize(self) -> EpisodeRequest:
        self.quality = self.quality if self.quality in {"preview", "high"} else config.DEFAULT_QUALITY
        self.provider = (self.provider or config.DEFAULT_PROVIDER).strip().lower()
        self.voice = (self.voice or config.TTS_VOICE).strip()
        self.style = (self.style or "国漫厚涂").strip()
        self.aspect_ratio = (self.aspect_ratio or "9:16").replace("：", ":").strip()
        if self.aspect_ratio not in {"9:16", "16:9", "1:1"}:
            self.aspect_ratio = "9:16"
        try:
            self.target_seconds = int(self.target_seconds)
        except (TypeError, ValueError):
            self.target_seconds = 45
        self.target_seconds = max(15, min(180, self.target_seconds))

        if not self.shots:
            from gateway.storyboard import demo_storyboard

            self.shots = demo_storyboard(self.idea, self.style, self.target_seconds)

        self.shots = self.shots[: config.MAX_SHOTS]
        for index, shot in enumerate(self.shots):
            if not shot.id:
                shot.id = str(index + 1)
            if not shot.prompt.strip():
                shot.prompt = f"电影感画面，第 {index + 1} 个镜头，{self.style}"
            if self.reference_image and not shot.reference_image:
                shot.reference_image = self.reference_image

        if not self.title.strip():
            idea = self.idea.strip()
            self.title = idea[:20] if idea else "雨夜回声"

        return self


class ShotRenderRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=3000)
    subtitle: str = ""
    duration: float = 5.0
    provider: str = ""
    aspect_ratio: str = "9:16"
    quality: str = "preview"
    style: str = "国漫厚涂"
    character: str = ""
    negative_prompt: str = ""
    reference_image: str | None = None
    seed: int | None = None
    voice: str | None = None

    @field_validator("duration")
    @classmethod
    def _clamp_duration(cls, value: float) -> float:
        try:
            value = float(value)
        except (TypeError, ValueError):
            value = 5.0
        return round(max(1.5, min(12.0, value)), 2)

    @model_validator(mode="after")
    def _normalize(self) -> ShotRenderRequest:
        self.provider = (self.provider or config.DEFAULT_PROVIDER).strip().lower()
        self.quality = self.quality if self.quality in {"preview", "high"} else config.DEFAULT_QUALITY
        return self


class EpisodeJob(BaseModel):
    id: str
    status: Literal["queued", "running", "succeeded", "failed"] = "queued"
    progress: int = 0
    message: str = ""
    created_at: str = Field(default_factory=now_iso)
    updated_at: str = Field(default_factory=now_iso)
    error: str | None = None
    request: dict | None = None
    shots: list[dict] = Field(default_factory=list)
    characters: list[dict] = Field(default_factory=list)
    duration: float = 0
    video_path: str | None = None
    cover_path: str | None = None
