from pathlib import Path

import pytest

from app.protocol import parse


@pytest.fixture
def payload():
    return parse(Path(__file__).with_name("example.json").read_text())
