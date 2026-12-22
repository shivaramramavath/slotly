from pydantic_settings import BaseSettings, SettingsConfigDict


class SolverSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    solver_host: str = "0.0.0.0"
    solver_port: int = 8000
    solver_log_level: str = "info"
    solver_workers: int = 1
    solver_max_time_seconds: int = 120
    solver_default_seed: int = 42
    redis_url: str = "redis://127.0.0.1:6379"
    redis_key_prefix: str = "slotly:"
    solver_bearer_token: str = ""


settings = SolverSettings()
