import asyncio
import os
import signal
import sys
import tempfile
from pathlib import Path

from PIL import Image

from .protocol import Request
from .rendering import AnimationRenderer
from .video import encode


def render(req: Request, directory: Path) -> None:
    renderer = AnimationRenderer(req.text, req.style, req.animation)
    png = directory / "image.png"
    renderer.frame(0).save(png)
    with Image.open(png) as img:
        img.load()
        if (
            img.size != (100, 100)
            or img.mode != "RGBA"
            or img.getchannel("A").getextrema()[0] != 0
            or not img.getbbox()
        ):
            raise ValueError("invalid PNG")
    if req.animation.type != "none":
        encode(renderer, directory / "image.webm")


async def generate(req: Request, target: Path) -> None:
    target.parent.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        proc = await asyncio.create_subprocess_exec(
            sys.executable,
            "-m",
            "app.worker",
            tmp,
            stdin=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            start_new_session=True,
        )
        try:
            _, diagnostic = await asyncio.wait_for(
                proc.communicate(req.model_dump_json().encode()), timeout=45
            )
        finally:
            if proc.returncode is None:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                await proc.wait()
        if proc.returncode:
            # Worker stderr is never logged verbatim, it may include user input.
            if b"FileNotFoundError" in diagnostic:
                raise FileNotFoundError("renderer dependency missing")
            raise RuntimeError("render failed")
        (Path(tmp) / "image.png").replace(target.with_suffix(".png"))
        if target.suffix == ".webm":
            (Path(tmp) / "image.webm").replace(target)


if __name__ == "__main__":
    render(Request.model_validate_json(sys.stdin.buffer.read()), Path(sys.argv[1]))
