"""The API description the frontend's types are generated from.

    python -m app.openapi      # writes frontend/openapi.json

Needs no settings or database. tests/test_openapi.py fails when the file is out of date.
"""

import json
from pathlib import Path

from app.config import Settings
from app.main import create_app

TARGET = Path(__file__).parents[2] / "frontend" / "openapi.json"


def render() -> str:
    settings = Settings(
        mongo_url="mongodb://unused",
        db_name="unused",
        jwt_secret="x" * 32,  # nothing is signed here
        cors_origins=["http://localhost"],
        _env_file=None,
    )
    schema = create_app(settings, connect_db=False).openapi()
    return json.dumps(schema, indent=2, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    TARGET.write_text(render(), encoding="utf-8", newline="\n")
    print(f"wrote {TARGET}")
