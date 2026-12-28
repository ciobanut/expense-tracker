from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str  # read from the DATABASE_URL env var


settings = Settings()
