"""Compare the default editor's three Chromium canvases with the local renderer."""

import base64
import io
import re
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

from app.protocol import parse
from app.rendering import AnimationRenderer

req = parse(Path(__file__).with_name("example.json").read_text())
images = re.findall(r"data:image/png;base64,([A-Za-z0-9+/=]+)", Path(sys.argv[1]).read_text())
for word, source in zip(req.words, images, strict=True):
    canvas = (
        Image.open(io.BytesIO(base64.b64decode(source)))
        .convert("RGBA")
        .resize((100, 100), Image.Resampling.LANCZOS)
    )
    rendered = AnimationRenderer(word, req.style, req.animation).frame(0)

    def flatten(image):
        return Image.alpha_composite(Image.new("RGBA", image.size, "white"), image).convert("RGB")

    delta = ImageStat.Stat(ImageChops.difference(flatten(canvas), flatten(rendered))).mean
    print(word, delta)
    if max(delta) > 12:
        raise ValueError("preview mismatch")
