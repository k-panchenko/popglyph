import json
import re
import unicodedata
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

SHARED = Path(__file__).resolve().parents[2] / "shared"
GLYPHS = json.loads((SHARED / "glyphs.json").read_text())
Color = Annotated[str, Field(pattern=r"^#[a-fA-F0-9]{6}$")]
Unit = Annotated[float, Field(ge=0, le=1)]
SPACE = re.compile(r"[\s\ufeff]+")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Stroke(Strict):
    enabled: bool
    width: int = Field(ge=0, le=5)
    color: Color


class Shadow(Strict):
    enabled: bool


class Style(Strict):
    font: Literal["default-bold", "rubik"]
    uppercase: bool
    color: Color
    stroke: Stroke
    shadow: Shadow
    padding: int = Field(ge=0, le=14)
    glow: bool = False
    gradient: bool = False
    endColor: Color = "#ff428a"
    x: Literal["left", "center", "right"] = "center"
    y: Literal["top", "center", "bottom"] = "center"


class Animation(Strict):
    type: Literal["none", "pulse", "shake", "bounce", "rainbow", "glow", "fade"]
    duration: float = Field(ge=0.5, le=3, multiple_of=0.1)
    fps: int = Field(ge=10, le=30)
    intensity: Unit


class Request(Strict):
    version: Literal[1]
    action: Literal["generate_emoji_pack"]
    text: str = Field(min_length=1, max_length=240)
    style: Style
    animation: Animation

    @property
    def words(self) -> list[str]:
        return [s for s in SPACE.split(unicodedata.normalize("NFC", self.text)) if s]

    @model_validator(mode="after")
    def check_words(self):
        if not 1 <= len(self.words) <= 12 or any(len(w) > 32 for w in self.words):
            raise ValueError("word limits")
        text = "".join(self.words)
        if self.style.uppercase:
            text = text.upper()
        if any(c not in GLYPHS[self.style.font] for c in text):
            raise ValueError("unsupported glyph")
        return self


def parse(raw: str) -> Request:
    if len(raw.encode()) > 4096:
        raise ValueError("payload too large")
    obj = json.loads(raw)
    if not isinstance(obj, dict) or type(obj.get("version")) is not int:
        raise ValueError("version")
    req = Request.model_validate(obj)
    req.text.encode()
    return req


def schema() -> dict:
    return Request.model_json_schema()


if __name__ == "__main__":
    (SHARED / "schemas/request.json").write_text(json.dumps(schema(), indent=2) + "\n")
