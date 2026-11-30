from __future__ import annotations

from gateway.providers.base import ProviderError, RenderContext, VideoProvider
from gateway.providers.kling import KlingProvider
from gateway.providers.mock import MockProvider
from gateway.providers.mock_async import MockAsyncProvider
from gateway.providers.volcengine import VolcengineProvider
from gateway.providers.zhipu import ZhipuProvider

_PROVIDERS: dict[str, VideoProvider] = {
    "mock": MockProvider(),
    "mock-async": MockAsyncProvider(),
    "zhipu": ZhipuProvider(),
    "volcengine": VolcengineProvider(),
    "kling": KlingProvider(),
}


def get_provider(name: str) -> VideoProvider:
    key = (name or "mock").strip().lower()
    provider = _PROVIDERS.get(key)
    if provider is None:
        available = "、".join(_PROVIDERS)
        raise ProviderError(f"未知视频服务「{name}」，可选：{available}")
    return provider


def list_providers() -> list[dict]:
    return [provider.info() for provider in _PROVIDERS.values()]


__all__ = [
    "ProviderError",
    "RenderContext",
    "VideoProvider",
    "get_provider",
    "list_providers",
]
