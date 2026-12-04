from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql://paperbrain:paperbrain@db:5432/paperbrain"
    upload_dir: str = "/data/uploads"
    app_username: str = "admin"
    app_password: str = "change-me"
    cors_origins: str = "*"
    ocr_languages: str = "ita+eng+fra+deu"
    anthropic_api_key: str = ""
    claude_model: str = "claude-opus-5-5"

    class Config:
        env_file = ".env"


settings = Settings()
