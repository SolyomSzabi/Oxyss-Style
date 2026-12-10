import json

from app.openapi import TARGET, render


def test_the_frontend_has_the_current_api_description():
    """Run `python -m app.openapi`, then `npm run types` in frontend/, and commit both."""
    committed = json.loads(TARGET.read_text(encoding="utf-8"))
    current = json.loads(render())
    assert current["paths"] == committed["paths"]
    assert current["components"] == committed["components"]
