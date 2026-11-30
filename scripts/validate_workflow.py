"""开发期校验：解析 Dify DSL，并试运行其中的代码节点。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent

SAMPLE_LLM = """```json
{
  "title": "明天的录音",
  "characters": [
    {
      "name": "林晚",
      "appearance": "28岁东亚女性，黑色齐肩短发，右眉尾浅疤，深灰风衣白衬衫",
      "voice": "zh-CN-XiaoxiaoNeural"
    }
  ],
  "shots": [
    {
      "id": 1,
      "duration": 5,
      "character": "林晚",
      "subtitle": "这支录音笔，来自三年后。",
      "prompt": "28岁女性，黑色齐肩短发，深灰风衣，雨夜天台，中景推近"
    },
    {
      "id": 2,
      "duration": 4,
      "character": "林晚",
      "subtitle": "里面录着明天的声音。",
      "prompt": "特写，手指按下播放键，冷蓝侧光"
    }
  ]
}
```"""

FAKE_RESPONSE = {
    "status": "succeeded",
    "duration": 32.0,
    "preview_url": "http://localhost:8000/files/out/demo.mp4",
    "cover_preview_url": "http://localhost:8000/files/out/demo.jpg",
    "request": {"title": "明天的录音"},
    "shots": [{}, {}, {}],
}


def load(path: Path) -> dict:
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def node(doc: dict, node_id: str) -> dict:
    for item in doc["workflow"]["graph"]["nodes"]:
        if item["id"] == node_id:
            return item
    raise KeyError(node_id)


def run(node_data: dict, fn_name: str, *args, **kwargs):
    namespace: dict = {}
    exec(compile(node_data["code"], "<dify-node>", "exec"), namespace)
    return namespace[fn_name](*args, **kwargs)


def check_graph(doc: dict) -> None:
    nodes = doc["workflow"]["graph"]["nodes"]
    ids = {item["id"] for item in nodes}
    for edge in doc["workflow"]["graph"]["edges"]:
        assert edge["source"] in ids, edge
        assert edge["target"] in ids, edge
    assert ids, "empty graph"


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")

    full_path = ROOT / "dify" / "漫剧视频工作流.yml"
    zero_path = ROOT / "dify" / "漫剧视频工作流-零模型版.yml"

    full = load(full_path)
    zero = load(zero_path)
    check_graph(full)
    check_graph(zero)

    parsed = run(node(full, "parse")["data"], "main", SAMPLE_LLM, "国漫厚涂", "mock", "zh-CN-XiaoxiaoNeural", "45", "https://example.com/ref.png")
    payload = json.loads(parsed["payload_json"])
    assert parsed["shot_count"] == 2
    assert payload["shots"][0]["subtitle"].startswith("这支")
    assert payload["reference_image"] == "https://example.com/ref.png"
    assert payload["character_bible"][0]["name"] == "林晚"
    assert payload["shots"][0]["prompt"].startswith("28岁东亚女性")
    assert payload["shots"][0]["voice"] == "zh-CN-XiaoxiaoNeural"
    print("[OK] parse:", parsed["shot_count"], "shots,", payload["title"], ", ref image + character ok")

    parsed_empty = run(
        node(full, "parse")["data"], "main", SAMPLE_LLM, "", "", "", "", None
    )
    assert json.loads(parsed_empty["payload_json"])["reference_image"] is None
    print("[OK] parse: empty optional inputs ok")

    formatted = run(node(full, "format")["data"], "main", json.dumps(FAKE_RESPONSE, ensure_ascii=False), 200)
    assert formatted["video_url"].endswith(".mp4")
    assert "32.0" in formatted["answer"]
    print("[OK] format:", formatted["answer"].splitlines()[0])

    built = run(node(zero, "build")["data"], "main", "雨夜录音笔", "", "", "", None)
    zero_payload = json.loads(built["payload_json"])
    assert zero_payload["target_seconds"] == 45
    assert zero_payload["provider"] == "mock"
    assert zero_payload["reference_image"] is None
    print("[OK] zero-model build:", zero_payload["target_seconds"], "seconds, empty optionals ok")

    print("ALL_DSL_CHECKS_PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
