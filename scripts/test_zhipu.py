"""智谱 CogVideoX-Flash 单镜头真实出片测试。"""
from __future__ import annotations

import sys
import webbrowser

import httpx

BASE = "http://127.0.0.1:8000"


def main() -> int:
    try:
        health = httpx.get(f"{BASE}/health", timeout=10).json()
    except Exception as exc:
        print(f"网关未启动：{exc}")
        return 1

    zhipu = next((p for p in health.get("providers", []) if p["name"] == "zhipu"), None)
    if not zhipu:
        print("网关没有加载 zhipu provider，请重启网关。")
        return 1
    if not zhipu.get("configured"):
        print("ZHIPU_API_KEY 还没配置。请编辑项目根目录的 .env 填入免费 Key，然后重启网关：")
        print("  .env  ->  ZHIPU_API_KEY=xxxx.xxxx")
        print(r"  .\start.ps1")
        return 1

    payload = {
        "prompt": (
            "雨夜城市天台，一位黑短发女性撑伞站在边缘，霓虹倒映在积水里，"
            "中景缓慢推近，冷蓝光线，电影感，竖屏9:16"
        ),
        "subtitle": "真实视频测试。",
        "duration": 5,
        "provider": "zhipu",
    }

    print("提交智谱 CogVideoX-Flash 单镜头任务（免费模型，通常 1 分钟左右）...")
    try:
        response = httpx.post(f"{BASE}/api/v1/shots/render", json=payload, timeout=600)
    except Exception as exc:
        print(f"请求失败：{exc}")
        return 1

    if response.status_code >= 400:
        print(f"失败 {response.status_code}：{response.text[:1000]}")
        return 1

    data = response.json()
    print("状态：", data.get("status"))
    print("尝试次数：", data.get("attempts"))
    print("视频：", data.get("preview_url"))
    if data.get("preview_url"):
        webbrowser.open(data["preview_url"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
