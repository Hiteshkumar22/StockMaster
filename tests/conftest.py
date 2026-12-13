"""Pytest fixtures providing isolated mongomock database and Flask test client."""

import sys
from pathlib import Path
import mongomock
import pytest

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.app import create_app  # noqa: E402
from backend.database import init_db  # noqa: E402


@pytest.fixture()
def mock_db():
    """Create a fresh in-memory MongoDB database for each test."""
    client = mongomock.MongoClient()
    db = client["stockmaster_test"]
    init_db(db, custom_client=client)
    yield db


@pytest.fixture()
def client(mock_db, monkeypatch):
    """Return a Flask test client wired to the isolated mongomock database."""
    from backend.config import Config

    monkeypatch.setattr(Config, "ALLOW_DEMO_MODE", True)
    app = create_app()
    app.config["TESTING"] = True
    with app.test_client() as test_client:
        yield test_client


@pytest.fixture()
def auth_headers(client):
    """Register a fresh business + Admin user and return Authorization header + metadata."""
    res = client.post(
        "/api/auth/register",
        json={
            "name": "Test Admin",
            "email": "admin@teststore.com",
            "password": "Password123",
            "business_name": "Test Store Pvt Ltd",
            "phone": "+91 9876543210",
        },
    )
    assert res.status_code == 201
    data = res.get_json()
    return {
        "headers": {"Authorization": f"Bearer {data['token']}"},
        "user": data["user"],
        "business": data["business"],
    }
