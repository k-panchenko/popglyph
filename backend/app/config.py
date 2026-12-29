from pathlib import Path
from typing import Literal

from pydantic import Field, HttpUrl, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")
    bot_token: SecretStr
    mini_app_url: HttpUrl
    allowed_user_ids: str = ""
    data_dir: Path = Path("data")
    max_concurrent_jobs: int = Field(default=2, ge=1, le=8)
    log_level: Literal["INFO", "WARNING", "DEBUG", "ERROR"] = "INFO"

    @field_validator("mini_app_url")
    @classmethod
    def https(cls, url: HttpUrl) -> HttpUrl:
        if url.scheme != "https" or url.fragment:
            raise ValueError("HTTPS URL without fragment required")
        return url

    @field_validator("allowed_user_ids")
    @classmethod
    def ids(cls, value: str) -> str:
        if value and not all(s.strip().isdecimal() for s in value.split(",")):
            raise ValueError("expected comma separated IDs")
        return value

    def allows(self, uid: int) -> bool:
        return not self.allowed_user_ids or uid in map(int, self.allowed_user_ids.split(","))
