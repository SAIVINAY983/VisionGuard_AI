"""Unit tests for the evidence storage abstraction (local + Supabase REST contract)."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(SERVICE_DIR))

from app.storage import (
    LocalEvidenceStorage,
    StorageValidationError,
    SupabaseEvidenceStorage,
    generate_unique_evidence_key,
    validate_object_key,
)


def test_validate_object_key_blocks_traversal_and_bad_ext() -> None:
    assert validate_object_key("snapshots/cam1_abc.jpg") == "snapshots/cam1_abc.jpg"
    with pytest.raises(StorageValidationError):
        validate_object_key("../etc/passwd.jpg")
    with pytest.raises(StorageValidationError):
        validate_object_key("snapshots/evil.exe")


def test_local_evidence_storage_roundtrip(tmp_path: Path) -> None:
    store = LocalEvidenceStorage(tmp_path, max_bytes=1024)
    key = generate_unique_evidence_key("snapshots", ".jpg")
    res = store.upload_bytes(key, b"\xff\xd8\xff\xe0test", "image/jpeg")
    assert res.backend == "local"
    assert (tmp_path / key).exists()
    assert store.get_signed_url(key) is None
    assert store.delete_object(key) is True
    assert not (tmp_path / key).exists()


def test_local_evidence_storage_rejects_oversize(tmp_path: Path) -> None:
    store = LocalEvidenceStorage(tmp_path, max_bytes=10)
    with pytest.raises(StorageValidationError):
        store.upload_bytes("snapshots/big.jpg", b"x" * 20, "image/jpeg")


def test_supabase_evidence_storage_upload_and_signed_url() -> None:
    store = SupabaseEvidenceStorage(
        supabase_url="https://demo.supabase.co",
        service_role_key="test-key-never-real",
        bucket="visionguard-evidence",
    )
    mock_resp = MagicMock()
    mock_resp.__enter__.return_value.read.return_value = json.dumps(
        {"signedURL": "/object/sign/visionguard-evidence/snapshots/a.jpg?token=abc"}
    ).encode("utf-8")

    with patch("urllib.request.urlopen", return_value=mock_resp) as m:
        res = store.upload_bytes("snapshots/a.jpg", b"\xff\xd8\xff\xe0", "image/jpeg")
        assert res.backend == "supabase"
        signed = store.get_signed_url("snapshots/a.jpg", ttl_seconds=120)
        assert signed == "https://demo.supabase.co/storage/v1/object/sign/visionguard-evidence/snapshots/a.jpg?token=abc"
        assert m.call_count == 2
