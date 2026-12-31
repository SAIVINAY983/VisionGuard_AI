"""Phase 7 tests: ModelManager switching/rollback, DNS/IPv6 SSRF, and evidence JWT auth."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import socket
import sys
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[3]
SERVICE_DIR = Path(__file__).resolve().parents[1]
for p in (str(REPO_ROOT), str(SERVICE_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from app import main as main_mod
from app.main import app, state
from app.model_manager import ModelBusyError, ModelManager
from app.stream_manager import validate_source_config


def _sign_jwt(payload: dict, secret: str) -> str:
    h = base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()).rstrip(b"=").decode()
    p = base64.urlsafe_b64encode(json.dumps(payload).encode()).rstrip(b"=").decode()
    sig = hmac.new(secret.encode(), f"{h}.{p}".encode(), hashlib.sha256).digest()
    s = base64.urlsafe_b64encode(sig).rstrip(b"=").decode()
    return f"{h}.{p}.{s}"


def test_rtsp_dns_ssrf_blocks_ipv4_and_ipv6(monkeypatch: pytest.MonkeyPatch) -> None:
    # Literal IPv6 loopback / IPv4-mapped IPv6
    with pytest.raises(ValueError):
        validate_source_config("rtsp", "rtsp://[::1]:554/stream")
    with pytest.raises(ValueError):
        validate_source_config("rtsp", "rtsp://[::ffff:127.0.0.1]:554/stream")

    # Hostname resolving via DNS to private IPv4 (10.0.0.5)
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *_args, **_kwargs: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("10.0.0.5", 554))],
    )
    with pytest.raises(ValueError, match="Blocked unsafe resolved RTSP IP"):
        validate_source_config("rtsp", "rtsp://evil-rebind.example.com:554/live", allow_private_rtsp=False)

    # Hostname resolving to public IP succeeds
    monkeypatch.setattr(
        socket,
        "getaddrinfo",
        lambda *_args, **_kwargs: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 554))],
    )
    validate_source_config("rtsp", "rtsp://public-cam.example.com:554/live", allow_private_rtsp=False)


def test_evidence_jwt_enforcement(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    ev_dir = tmp_path / "evidence"
    ev_dir.mkdir()
    (ev_dir / "sample.jpg").write_bytes(b"\xff\xd8\xff\xd9")

    monkeypatch.setattr(main_mod.settings, "evidence_dir", str(ev_dir))
    monkeypatch.setattr(main_mod.settings, "evidence_auth_required", True)
    monkeypatch.setattr(main_mod.settings, "jwt_secret", "test-secret")

    with TestClient(app) as client:
        r_unauth = client.get("/evidence/sample.jpg")
        assert r_unauth.status_code == 401

        bad_tok = _sign_jwt({"sub": 1, "exp": time.time() - 10}, "test-secret")
        r_exp = client.get(f"/evidence/sample.jpg?token={bad_tok}")
        assert r_exp.status_code == 401

        good_tok = _sign_jwt({"sub": 1, "exp": time.time() + 300}, "test-secret")
        r_ok = client.get("/evidence/sample.jpg", headers={"Authorization": f"Bearer {good_tok}"})
        assert r_ok.status_code == 200


@pytest.mark.anyio
async def test_model_manager_profiles_switch_busy_guard_and_rollback() -> None:
    with TestClient(app):
        assert state.model_manager is not None
        profs = state.model_manager.list_profiles()
        assert profs["active_model"] == "v2_yolo11n_60ep"
        assert {p["profile"] for p in profs["profiles"]} == {"performance", "balanced", "accuracy"}

        # Switch to performance (v1)
        res = await state.model_manager.switch_model("performance", state)
        assert res["active_model"] == "v1_yolo11n_25ep"
        assert res["previous_model"] == "v2_yolo11n_60ep"

        # Active video job blocks switch
        state.job_manager.jobs["busy-1"] = {"status": "PROCESSING"}
        try:
            with pytest.raises(ModelBusyError):
                await state.model_manager.switch_model("balanced", state)
        finally:
            state.job_manager.jobs.pop("busy-1", None)

        # Rollback back to v2
        rb = await state.model_manager.rollback(state)
        assert rb["rollback"] is True
        assert rb["active_model"] == "v2_yolo11n_60ep"


def test_direct_fastapi_model_switch_requires_admin_jwt(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(main_mod.settings, "model_auth_required", True)
    monkeypatch.setattr(main_mod.settings, "jwt_secret", "test-secret")
    op_tok = _sign_jwt({"sub": 3, "role": "OPERATOR", "exp": time.time() + 300}, "test-secret")
    adm_tok = _sign_jwt({"sub": 1, "role": "ADMIN", "exp": time.time() + 300}, "test-secret")

    with TestClient(app) as client:
        assert client.post("/model/switch", json={"profile_or_model": "performance"}).status_code == 401
        assert (
            client.post(
                "/model/switch",
                json={"profile_or_model": "performance"},
                headers={"Authorization": f"Bearer {op_tok}"},
            ).status_code
            == 403
        )
        r_ok = client.post(
            "/model/switch",
            json={"profile_or_model": "performance"},
            headers={"Authorization": f"Bearer {adm_tok}"},
        )
        assert r_ok.status_code == 200
        assert r_ok.json()["active_model"] == "v1_yolo11n_25ep"
        r_rb = client.post("/model/rollback", headers={"Authorization": f"Bearer {adm_tok}"})
        assert r_rb.status_code == 200
        assert r_rb.json()["active_model"] == "v2_yolo11n_60ep"
