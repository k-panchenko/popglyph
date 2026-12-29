import asyncio
import json
from pathlib import Path

import pytest
from PIL import Image, ImageChops, ImageStat

from app.protocol import SHARED, parse, schema
from app.rendering import AnimationRenderer
from app.video import validate
from app.worker import generate


def test_contract(payload):
    assert json.loads((SHARED / "schemas/request.json").read_text()) == schema()
    payload.text = "  привет\nмир\u00a0снова  е\u0308! "
    assert parse(payload.model_dump_json()).words == ["привет", "мир", "снова", "ё!"]
    raw = payload.model_dump_json()
    parse(raw.ljust(4096 - len(raw.encode()) + len(raw)))
    with pytest.raises(ValueError):
        parse(raw.ljust(4096))


@pytest.mark.parametrize(
    "change",
    [
        {"version": True},
        {"user_id": 42},
        {"action": "shell"},
        {"text": "  "},
        {"text": "a " * 13},
        {"text": "я" * 33},
        {"text": "a" * 241},
        {"style.font": "../usr"},
        {"style.color": "black"},
        {"animation.type": "exec"},
        {"animation.duration": 3.1},
        {"animation.fps": 31},
        {"animation.intensity": -1},
    ],
)
def test_bad(payload, change):
    data = payload.model_dump()
    for key, value in change.items():
        parts = key.split(".")
        (data if len(parts) == 1 else data[parts[0]])[parts[-1]] = value
    with pytest.raises(ValueError):
        parse(json.dumps(data))


@pytest.mark.parametrize(
    "word", ["Я", "й", "ДруГ!", "Äpfel", "ЁЖ?!", "W" * 32, "1+2=3", "#", "_", "..."]
)
@pytest.mark.parametrize("font", ["default-bold", "rubik"])
def test_padding(payload, word, font):
    s = payload.style
    s.font = font
    s.glow = True
    s.stroke.width = 5
    s.x = "right"
    s.y = "top"
    img = AnimationRenderer(word, s, payload.animation).frame(0)
    assert img.mode == "RGBA" and img.size == (100, 100)
    box = img.getchannel("A").point(lambda x: 255 if x > 10 else 0).getbbox()
    assert box and min(box[:2]) > 0 and max(box[2:]) < 100


@pytest.mark.parametrize("word", ["Вот", "это", "да!"])
def test_golden(payload, word):
    img = AnimationRenderer(word, payload.style, payload.animation).frame(0)
    ref = Image.open(Path(__file__).parent / "golden" / (word + ".png"))
    assert max(ImageStat.Stat(ImageChops.difference(img, ref)).mean) < 5


@pytest.mark.parametrize("kind", ["pulse", "shake", "bounce", "rainbow", "fade", "glow"])
def test_motion(payload, kind):
    payload.animation.type = kind
    r = AnimationRenderer("Я!", payload.style, payload.animation)
    assert r.frame(0).tobytes() != r.frame(0.29).tobytes()
    assert r.frame(0).tobytes() == r.frame(1).tobytes()


def test_webm(tmp_path, payload):
    payload.text = "Привет!"
    payload.animation.type = "rainbow"
    payload.animation.duration = 3
    path = tmp_path / "test.webm"
    asyncio.run(generate(payload, path))
    validate(path, 90)
    path.write_bytes(b"x" * 262145)
    with pytest.raises(ValueError):
        validate(path, 90)


def test_missing_glyph(payload):
    payload.text = "😀"
    with pytest.raises(ValueError, match="unsupported glyph"):
        parse(payload.model_dump_json())


def test_optimization(payload, monkeypatch, tmp_path):
    from app import video

    payload.animation.type = "pulse"
    payload.animation.duration = 0.5
    output = tmp_path / "test.webm"
    rates = []

    def fake_run(args, data):
        rates.append(args[args.index("-r") + 1])
        output.write_bytes(b"x" * (video.LIMIT + 1 if len(rates) < 3 else 1))

    monkeypatch.setattr(video, "run", fake_run)
    monkeypatch.setattr(video, "validate", lambda path, count: None)
    video.encode(AnimationRenderer("Да", payload.style, payload.animation), output)
    assert rates == ["30", "30", "10"]
