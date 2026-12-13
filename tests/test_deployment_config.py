"""Validate Vercel deployment config, entrypoints, environment templates, production flags, and build output."""

import importlib
import json
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def test_vercel_and_project_files_exist_and_valid():
    vercel_file = ROOT_DIR / "vercel.json"
    assert vercel_file.exists()
    cfg = json.loads(vercel_file.read_text(encoding="utf-8"))

    assert cfg["outputDirectory"] == "frontend/dist"
    assert "api/index.py" in cfg["functions"]
    sources = [r["source"] for r in cfg["rewrites"]]
    assert "/api/(.*)" in sources
    spa_rule = next(r["source"] for r in cfg["rewrites"] if r["destination"] == "/index.html")
    assert "products/" in spa_rule
    assert "assets/" in spa_rule

    assert (ROOT_DIR / "api" / "index.py").exists()
    assert (ROOT_DIR / "api" / "requirements.txt").exists()
    assert (ROOT_DIR / "requirements.txt").exists()
    assert (ROOT_DIR / ".env.example").exists()
    assert (ROOT_DIR / ".gitignore").exists()
    assert (ROOT_DIR / "README.md").exists()
    assert (ROOT_DIR / "frontend" / "dist" / "index.html").exists()
    assert (ROOT_DIR / "frontend" / "dist" / "products" / "beverages.svg").exists()

    gitignore = (ROOT_DIR / ".gitignore").read_text(encoding="utf-8")
    for required_ignore in (".env", ".env.local", ".vercel/", "*.zip"):
        assert required_ignore in gitignore


def test_production_debug_disabled_and_health_response(monkeypatch):
    import backend.config as cfg_mod
    import backend.app as app_mod

    monkeypatch.setenv("FLASK_ENV", "production")
    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.setenv("JWT_SECRET", "a" * 64)

    try:
        importlib.reload(cfg_mod)
        importlib.reload(app_mod)
        prod_app = app_mod.create_app()
        assert prod_app.debug is False
        with prod_app.test_client() as c:
            res = c.get("/api/health")
            assert res.status_code == 200
            body = res.get_json()
            assert body["status"] == "ok"
            assert body["debug"] is False
            assert body["environment"] == "production"
            assert body["jwt_configured"] is True
    finally:
        monkeypatch.delenv("VERCEL", raising=False)
        monkeypatch.setenv("FLASK_ENV", "development")
        importlib.reload(cfg_mod)
        importlib.reload(app_mod)
