import json
import subprocess
from fractions import Fraction
from pathlib import Path

from .rendering import AnimationRenderer

LIMIT = 256 * 1024


def run(args: list[str], data: bytes | None = None) -> bytes:
    return subprocess.run(args, input=data, capture_output=True, timeout=15, check=True).stdout


def validate(path: Path, count: int) -> None:
    if path.stat().st_size > LIMIT:
        raise ValueError("video size")
    info = json.loads(
        run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)])
    )
    (stream,) = info["streams"]
    if not (
        stream["codec_name"] == "vp9"
        and stream["width"] == stream["height"] == 100
        and 0 < Fraction(stream["avg_frame_rate"]) <= 30
        and "webm" in info["format"]["format_name"]
        and 0 < float(info["format"]["duration"]) <= 3
    ):
        raise ValueError("video format")
    raw = run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-xerror",
            "-c:v",
            "libvpx-vp9",
            "-i",
            str(path),
            "-vsync",
            "0",
            "-pix_fmt",
            "rgba",
            "-f",
            "rawvideo",
            "-",
        ]
    )
    if len(raw) != count * 40000:
        raise ValueError("frame count")
    for pos in range(0, len(raw), 40000):
        alpha = raw[pos + 3 : pos + 40000 : 4]
        if min(alpha) > 5 or max(alpha) < 10:
            raise ValueError("invalid alpha")


def encode(renderer: AnimationRenderer, path: Path) -> None:
    anim = renderer.animation
    for crf, fps in [(23, anim.fps), (36, anim.fps), (44, 10)]:
        count = int(anim.duration * fps + 0.00001)
        frames = b"".join(renderer.frame(i / count).tobytes() for i in range(count))
        run(
            [
                "ffmpeg",
                "-v",
                "error",
                "-y",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgba",
                "-s",
                "100x100",
                "-r",
                str(fps),
                "-i",
                "-",
                "-an",
                "-c:v",
                "libvpx-vp9",
                "-pix_fmt",
                "yuva420p",
                "-auto-alt-ref",
                "0",
                "-threads",
                "2",
                "-b:v",
                "0",
                "-crf",
                str(crf),
                str(path),
            ],
            frames,
        )
        if path.stat().st_size <= LIMIT:
            validate(path, count)
            return
    raise ValueError("video size")
