from __future__ import annotations

import uuid

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import DEV_SECRET, Settings
from app.main import app, request_windows
from app.spa import mount_frontend

client = TestClient(app)


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    request_windows.clear()
    yield
    request_windows.clear()


def test_production_refuses_default_or_weak_secret():
    with pytest.raises(ValidationError):
        Settings(environment="production", auth_secret_key=DEV_SECRET)
    with pytest.raises(ValidationError):
        Settings(environment="production", auth_secret_key="short-secret")
    with pytest.raises(ValidationError):
        Settings(
            environment="production",
            auth_secret_key="change-this-to-a-random-48-character-secret-before-production",
        )
    strong = Settings(environment="production", auth_secret_key="x" * 48)
    assert strong.is_production


def test_cors_origins_accept_comma_separated_env_value():
    parsed = Settings(cors_origins="https://a.example, https://b.example")
    assert parsed.cors_origins == ["https://a.example", "https://b.example"]


def test_security_headers_request_id_and_no_store():
    res = client.get("/api/health", headers={"X-Request-ID": "trace-123"})
    assert res.status_code == 200
    assert res.headers["X-Request-ID"] == "trace-123"
    assert res.headers["X-Content-Type-Options"] == "nosniff"
    assert res.headers["X-Frame-Options"] == "DENY"
    assert "frame-ancestors 'none'" in res.headers["Content-Security-Policy"]
    assert res.headers["Cache-Control"] == "no-store"
    assert res.json()["version"] == "2.1.0"


def test_readiness_probe_checks_database():
    res = client.get("/api/ready")
    assert res.status_code == 200
    assert res.json()["checks"]["database"] is True


def test_oversized_request_body_rejected():
    res = client.post(
        "/api/financials/unit-economics",
        content=b"{}",
        headers={"Content-Type": "application/json", "Content-Length": "5000000"},
    )
    assert res.status_code == 413


def test_login_brute_force_is_rate_limited():
    payload = {"email": "nobody@campus.edu", "password": "wrong-password"}
    statuses = [client.post("/api/auth/login", json=payload).status_code for _ in range(12)]
    assert statuses[0] == 401
    assert statuses[-1] == 429


def test_guest_workspaces_are_isolated_and_seeded():
    guest_a = {"X-Workspace-Key": f"guest-{uuid.uuid4().hex}"}
    guest_b = {"X-Workspace-Key": f"guest-{uuid.uuid4().hex}"}

    ventures_a = client.get("/api/ventures", headers=guest_a).json()
    assert len(ventures_a) == 1 and ventures_a[0]["name"] == "Campus Bites"
    venture_id = ventures_a[0]["id"]

    tx = client.post(
        "/api/transactions",
        json={
            "venture_id": venture_id,
            "description": "Guest A private sale",
            "category": "Sales",
            "transaction_type": "sale",
            "amount": 100,
            "payment_status": "paid",
        },
        headers=guest_a,
    )
    assert tx.status_code == 201

    ventures_b = client.get("/api/ventures", headers=guest_b).json()
    assert ventures_b[0]["id"] != venture_id
    assert client.get(f"/api/ventures/{venture_id}/transactions", headers=guest_b).status_code == 404
    shared_demo = client.get("/api/ventures", headers={"X-Workspace-Key": "demo"}).json()
    assert all(v["id"] != venture_id for v in shared_demo)


def test_single_port_spa_serving(tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>FirstRupee SPA</html>", encoding="utf-8")
    (dist / "assets" / "app-abc123.js").write_text("console.log(1)", encoding="utf-8")
    (dist / "favicon.svg").write_text("<svg/>", encoding="utf-8")
    (tmp_path / "secret.txt").write_text("top secret", encoding="utf-8")

    spa_app = FastAPI()

    @spa_app.get("/api/ping")
    def ping() -> dict:
        return {"ok": True}

    assert mount_frontend(spa_app, dist) is True
    spa = TestClient(spa_app)

    assert spa.get("/api/ping").json() == {"ok": True}
    assert "FirstRupee SPA" in spa.get("/").text
    deep_link = spa.get("/dashboard/risk")
    assert "FirstRupee SPA" in deep_link.text
    assert deep_link.headers["Cache-Control"] == "no-cache"
    asset = spa.get("/assets/app-abc123.js")
    assert asset.status_code == 200
    assert "immutable" in asset.headers["Cache-Control"]
    assert spa.get("/favicon.svg").text == "<svg/>"
    assert spa.get("/api/missing").status_code == 404
    assert "top secret" not in spa.get("/..%2Fsecret.txt").text


def test_frontend_mount_skipped_without_build(tmp_path):
    assert mount_frontend(FastAPI(), tmp_path / "missing") is False
