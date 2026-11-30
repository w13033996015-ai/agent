"""没有 LLM 时也能出片的示例分镜。"""
from __future__ import annotations

from gateway.models import ShotSpec

_SCENES = [
    (
        "雨夜城市天台，霓虹灯倒映在积水里，主角撑伞站在楼顶边缘，风衣被风吹起，远景，电影感构图，竖屏",
        "这座城市，从来不缺秘密。",
    ),
    (
        "雨夜特写，主角摘下兜帽，雨水沿发梢滑落，眼神坚定，背景是虚化的霓虹招牌，浅景深",
        "但我没想到，第一个秘密来自我自己。",
    ),
    (
        "老旧电梯门缓缓打开，暖黄色灯光洒进昏暗走廊，主角走入画面，中景，轻微仰拍",
        "凌晨两点，那扇门又开了。",
    ),
    (
        "昏暗房间桌面近景，一张旧照片、一支录音笔，主角的手指按下播放键，台灯侧光",
        "录音笔里，是我三年前的声音。",
    ),
    (
        "过肩镜头，对面坐着神秘人，只露出半张脸，烟雾在台灯光里缭绕，压抑构图",
        "「你终于来了。」他说。",
    ),
    (
        "主角猛然起身，椅子向后倒地，窗外闪电照亮整间屋子，动作镜头，动态模糊",
        "这一次，我不会再逃。",
    ),
    (
        "主角推门走入雨中，镜头快速拉远，城市灯火在雨幕里渐渐模糊，结尾远景",
        "雨停之前，我要找到答案。",
    ),
    (
        "清晨的第一缕光穿过百叶窗，落在主角侧脸上，桌上摊开的档案被风吹动，安静收尾",
        "有些真相，只能自己去找。",
    ),
]


def demo_storyboard(idea: str = "", style: str = "国漫厚涂", target_seconds: int = 45) -> list[ShotSpec]:
    """按目标时长生成 4~8 个镜头，方便零配置跑通链路。"""
    count = max(4, min(8, round(target_seconds / 6)))
    idea_note = f"，故事主题：{idea.strip()[:40]}" if idea.strip() else ""
    shots: list[ShotSpec] = []

    for index in range(count):
        scene, subtitle = _SCENES[index % len(_SCENES)]
        shots.append(
            ShotSpec(
                id=str(index + 1),
                prompt=f"{scene}，{style}风格，人物造型统一，画面干净，无文字{idea_note}",
                subtitle=subtitle,
                duration=5.0 if target_seconds / count >= 5 else 4.0,
                character="主角",
            )
        )
    return shots
