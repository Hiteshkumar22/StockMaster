"""Validate Vercel deployment config, entrypoints, environment templates, and build output."""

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

    assert (ROOT_DIR / "api" / "index.py").exists()
    assert (ROOT_DIR / "api" / "requirements.txt").exists()
    assert (ROOT_DIR / "requirements.txt").exists()
    assert (ROOT_DIR / ".env.example").exists()
    assert (ROOT_DIR / ".gitignore").exists()
    assert (ROOT_DIR / "README.md").exists()
    assert (ROOT_DIR / "frontend" / "dist" / "index.html").exists()
