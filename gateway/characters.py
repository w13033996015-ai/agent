"""角色卡：跨镜头复用外观、参考图、负面词与配音音色。"""
from __future__ import annotations

import json
import logging
import threading
import zlib
from pathlib import Path

from gateway import config
from gateway.models import CharacterCard, ShotSpec

logger = logging.getLogger(__name__)

_FILE: Path = config.ASSETS_DIR / "characters.json"
_LOCK = threading.RLock()


def _read_raw() -> list[dict]:
    if not _FILE.exists():
        return []
    try:
        data = json.loads(_FILE.read_text(encoding="utf-8"))
    except Exception as exc:
        logger.warning("读取角色库失败：%s", exc)
        return []
    if isinstance(data, dict):
        data = data.get("characters", [])
    return data if isinstance(data, list) else []


def load_all() -> list[CharacterCard]:
    cards: list[CharacterCard] = []
    for item in _read_raw():
        try:
            cards.append(CharacterCard.model_validate(item))
        except Exception as exc:
            logger.warning("跳过无效角色卡：%s", exc)
    return cards


def _save_all(cards: list[CharacterCard]) -> None:
    payload = {"characters": [card.model_dump() for card in cards]}
    tmp = _FILE.with_suffix(".json.tmp")
    with _LOCK:
        _FILE.parent.mkdir(parents=True, exist_ok=True)
        tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(_FILE)


def upsert(card: CharacterCard) -> CharacterCard:
    with _LOCK:
        cards = load_all()
        target = card.name.casefold()
        for index, existing in enumerate(cards):
            if existing.name.casefold() == target:
                cards[index] = card
                break
        else:
            cards.append(card)
        _save_all(cards)
    return card


def delete(name: str) -> bool:
    with _LOCK:
        cards = load_all()
        target = name.strip().casefold()
        remaining = [card for card in cards if card.name.casefold() != target]
        if len(remaining) == len(cards):
            return False
        _save_all(remaining)
    return True


def merge_cards(*groups: list[CharacterCard]) -> list[CharacterCard]:
    """按名字合并，后面的组覆盖前面的非空字段。

    调用方用参数顺序表达优先级：`resolve_for_episode` 把本地角色库放在后面，
    因此人工维护的一致性短语、外观、音色、负面词会覆盖 LLM 生成值；
    参考图取并集，并优先使用本地图。
    """
    merged: dict[str, CharacterCard] = {}
    for group in groups:
        for card in group:
            key = card.name.casefold()
            base = merged.get(key)
            if base is None:
                merged[key] = card
                continue
            aliases = list(dict.fromkeys([*base.aliases, *card.aliases]))
            images = list(
                dict.fromkeys([*(card.reference_images or []), *(base.reference_images or [])])
            )[:6]
            merged[key] = base.model_copy(
                update={
                    "aliases": aliases,
                    "consistency_token": card.consistency_token or base.consistency_token,
                    "appearance": card.appearance or base.appearance,
                    "reference_image": images[0] if images else None,
                    "reference_images": images,
                    "voice": card.voice or base.voice,
                    "negative_prompt": card.negative_prompt or base.negative_prompt,
                    "description": card.description or base.description,
                }
            )
    return list(merged.values())


def _index(cards: list[CharacterCard]) -> dict[str, CharacterCard]:
    index: dict[str, CharacterCard] = {}
    for card in cards:
        index[card.name.casefold()] = card
        for alias in card.aliases:
            index[alias.casefold()] = card
    return index


def stable_seed(name: str) -> int:
    return zlib.crc32(name.encode("utf-8")) & 0x7FFFFFFF


def _match(card_index: dict[str, CharacterCard], cards: list[CharacterCard], shot: ShotSpec) -> CharacterCard | None:
    name = (shot.character or "").strip().casefold()
    if name and name in card_index:
        return card_index[name]

    # 没有显式角色名时，尝试从 prompt 里识别唯一角色
    candidates = [
        card
        for card in cards
        if card.name.casefold() in shot.prompt.casefold()
        or any(alias.casefold() in shot.prompt.casefold() for alias in card.aliases)
    ]
    return candidates[0] if len(candidates) == 1 else None


def apply_to_shots(
    shots: list[ShotSpec],
    cards: list[CharacterCard],
    *,
    use_library: bool = True,
) -> list[CharacterCard]:
    """把角色卡注入镜头，返回本集实际使用的角色。"""
    if not cards:
        return []

    card_index = _index(cards)
    used: dict[str, CharacterCard] = {}

    for shot in shots:
        card = _match(card_index, cards, shot)
        if card is None:
            continue

        used[card.name] = card
        token = card.consistency_token or card.appearance
        if token and token.casefold() not in shot.prompt.casefold():
            shot.prompt = f"{token}，{shot.prompt}"

        if card.reference_image and not shot.reference_image:
            shot.reference_image = card.reference_image
        if card.reference_images and not shot.reference_images:
            shot.reference_images = list(card.reference_images)
        if card.negative_prompt and not shot.negative_prompt:
            shot.negative_prompt = card.negative_prompt
        if card.voice and not shot.voice:
            shot.voice = card.voice
        if shot.seed is None:
            shot.seed = stable_seed(card.name)

    return list(used.values())


def strip_injected_tokens(
    shots: list[ShotSpec],
    generated_cards: list[CharacterCard],
    resolved_cards: list[CharacterCard],
) -> None:
    """移除 Dify 解析节点已经拼到镜头开头的 LLM 外观短语。

    Dify 的 parse 节点会先做一次角色前缀注入，网关随后还会用本地角色卡
    注入一次。如果本地卡提供了自己的短语，就先把 Dify 的那一份去掉，
    避免同一镜头出现两段相似描述、挤占视频模型的 prompt 长度。
    """
    generated = {
        card.name.casefold(): card.consistency_token.strip()
        for card in generated_cards
        if card.consistency_token.strip()
    }
    if not generated:
        return

    local_index = _index(resolved_cards)
    for shot in shots:
        key = (shot.character or "").strip().casefold()
        local = local_index.get(key)
        if local is None:
            continue
        local_token = (local.consistency_token or local.appearance).strip()
        if not local_token:
            continue

        token = generated.get(local.name.casefold()) or generated.get(key)
        if not token or token.casefold() == local_token.casefold():
            continue

        for separator in ("，", ",", " "):
            prefix = token + separator
            if shot.prompt.startswith(prefix):
                shot.prompt = shot.prompt[len(prefix) :].lstrip()
                break
        else:
            if shot.prompt.startswith(token):
                shot.prompt = shot.prompt[len(token) :].lstrip("，,。 ")


def resolve_for_episode(cards_from_request: list[CharacterCard], use_library: bool) -> list[CharacterCard]:
    library = load_all() if use_library else []
    # 本地角色库由人工维护，优先级高于 Dify/LLM 生成的角色；
    # Dify 只用于补全本地没有填写的字段。
    merged = merge_cards(cards_from_request, library)
    if not library:
        return merged

    # 如果本地卡只填了「详细外观」而没填「一致性短语」，不要让 Dify 的
    # 短语把本地外观顶掉；保留空短语，让 apply_to_shots 用详细外观兜底。
    library_index = _index(library)
    for card in merged:
        local = library_index.get(card.name.casefold())
        if local and local.appearance and not local.consistency_token:
            card.consistency_token = ""
    return merged


__all__ = [
    "apply_to_shots",
    "delete",
    "load_all",
    "merge_cards",
    "resolve_for_episode",
    "stable_seed",
    "strip_injected_tokens",
    "upsert",
]
