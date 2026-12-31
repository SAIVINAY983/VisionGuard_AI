"""Evidence storage abstraction supporting local filesystem and Supabase Storage (private buckets)."""

from __future__ import annotations

import json
import logging
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import Optional
from uuid import uuid4

logger = logging.getLogger("visionguard.storage")

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".mp4"}
SAFE_KEY_RE = re.compile(r"^[a-zA-Z0-9._\-/]+$")


class StorageValidationError(ValueError):
    """Raised when an evidence upload or key fails validation."""


def validate_object_key(raw_key: str) -> str:
    cleaned = raw_key.replace("\\", "/").lstrip("/")
    if not cleaned or ".." in cleaned.split("/") or not SAFE_KEY_RE.match(cleaned):
        raise StorageValidationError("Invalid evidence object key")
    ext = Path(cleaned).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise StorageValidationError(f"Unsupported evidence extension '{ext}'")
    return cleaned


@dataclass(frozen=True)
class StoredEvidence:
    backend: str
    object_key: str
    size_bytes: int
    content_type: str


class EvidenceStorageBackend(ABC):
    backend_name: str = "base"

    @abstractmethod
    def upload_bytes(
        self,
        object_key: str,
        data: bytes,
        content_type: str,
    ) -> StoredEvidence:
        """Persist evidence bytes under a validated unique object key."""

    @abstractmethod
    def get_signed_url(self, object_key: str, ttl_seconds: int = 300) -> Optional[str]:
        """Return a short-lived signed URL for private cloud objects, or None for local."""

    @abstractmethod
    def delete_object(self, object_key: str) -> bool:
        """Delete an object by key."""

    @abstractmethod
    def cleanup_older_than(self, retention_days: int) -> int:
        """Remove expired evidence objects according to retention policy."""


class LocalEvidenceStorage(EvidenceStorageBackend):
    backend_name = "local"

    def __init__(self, base_dir: str | Path, max_bytes: int = 25 * 1024 * 1024) -> None:
        self.base_dir = Path(base_dir).resolve()
        self.max_bytes = max_bytes
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _safe_path(self, object_key: str) -> Path:
        key = validate_object_key(object_key)
        target = (self.base_dir / key).resolve()
        if not target.is_relative_to(self.base_dir):
            raise StorageValidationError("Path traversal blocked")
        return target

    def upload_bytes(self, object_key: str, data: bytes, content_type: str) -> StoredEvidence:
        if len(data) == 0 or len(data) > self.max_bytes:
            raise StorageValidationError(
                f"Evidence size {len(data)} bytes outside allowed limit (1..{self.max_bytes})"
            )
        target = self._safe_path(object_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return StoredEvidence(
            backend=self.backend_name,
            object_key=validate_object_key(object_key),
            size_bytes=len(data),
            content_type=content_type,
        )

    def get_signed_url(self, object_key: str, ttl_seconds: int = 300) -> Optional[str]:
        _ = ttl_seconds
        validate_object_key(object_key)
        return None

    def delete_object(self, object_key: str) -> bool:
        target = self._safe_path(object_key)
        if target.exists() and target.is_file():
            target.unlink()
            return True
        return False

    def cleanup_older_than(self, retention_days: int) -> int:
        if retention_days <= 0:
            return 0
        cutoff = time.time() - (retention_days * 86400)
        removed = 0
        for p in self.base_dir.rglob("*"):
            if p.is_file() and p.suffix.lower() in ALLOWED_EXTENSIONS and p.stat().st_mtime < cutoff:
                p.unlink(missing_ok=True)
                removed += 1
        return removed


class SupabaseEvidenceStorage(EvidenceStorageBackend):
    """Supabase Storage REST adapter (private bucket, short-lived signed URLs, bounded retries)."""

    backend_name = "supabase"

    def __init__(
        self,
        supabase_url: str,
        service_role_key: str,
        bucket: str = "visionguard-evidence",
        max_bytes: int = 25 * 1024 * 1024,
        retries: int = 3,
    ) -> None:
        self.supabase_url = supabase_url.rstrip("/")
        self._service_role_key = service_role_key.strip()
        self.bucket = bucket.strip()
        self.max_bytes = max_bytes
        self.retries = max(1, int(retries))
        if not self.supabase_url or not self._service_role_key or not self.bucket:
            raise ValueError("SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_STORAGE_BUCKET are required")

    def _headers(self, content_type: Optional[str] = None) -> dict[str, str]:
        headers = {
            "Authorization": f"Bearer {self._service_role_key}",
            "apikey": self._service_role_key,
        }
        if content_type:
            headers["Content-Type"] = content_type
        return headers

    def _request_with_retry(self, req: urllib.request.Request, timeout: float = 20.0) -> bytes:
        last_err: Optional[Exception] = None
        for attempt in range(1, self.retries + 1):
            try:
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    return resp.read()
            except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError, OSError) as exc:
                last_err = exc
                if isinstance(exc, urllib.error.HTTPError) and 400 <= exc.code < 500:
                    raise
                if attempt < self.retries:
                    time.sleep(0.25 * (2 ** (attempt - 1)))
        assert last_err is not None
        raise last_err

    def upload_bytes(self, object_key: str, data: bytes, content_type: str) -> StoredEvidence:
        if len(data) == 0 or len(data) > self.max_bytes:
            raise StorageValidationError(
                f"Evidence size {len(data)} bytes outside allowed limit (1..{self.max_bytes})"
            )
        key = validate_object_key(object_key)
        encoded_key = urllib.parse.quote(key, safe="/")
        url = f"{self.supabase_url}/storage/v1/object/{self.bucket}/{encoded_key}"
        headers = self._headers(content_type)
        headers["x-upsert"] = "false"
        req = urllib.request.Request(url, data=data, headers=headers, method="POST")
        self._request_with_retry(req)
        return StoredEvidence(
            backend=self.backend_name,
            object_key=key,
            size_bytes=len(data),
            content_type=content_type,
        )

    def get_signed_url(self, object_key: str, ttl_seconds: int = 300) -> Optional[str]:
        key = validate_object_key(object_key)
        encoded_key = urllib.parse.quote(key, safe="/")
        url = f"{self.supabase_url}/storage/v1/object/sign/{self.bucket}/{encoded_key}"
        payload = json.dumps({"expiresIn": max(30, min(int(ttl_seconds), 3600))}).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=payload,
            headers=self._headers("application/json"),
            method="POST",
        )
        raw = self._request_with_retry(req)
        data = json.loads(raw.decode("utf-8"))
        signed = data.get("signedURL") or data.get("signedUrl")
        if not signed:
            return None
        if signed.startswith("http"):
            return signed
        return f"{self.supabase_url}/storage/v1{signed}"

    def delete_object(self, object_key: str) -> bool:
        key = validate_object_key(object_key)
        url = f"{self.supabase_url}/storage/v1/object/{self.bucket}"
        payload = json.dumps({"prefixes": [key]}).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=payload,
            headers=self._headers("application/json"),
            method="DELETE",
        )
        try:
            self._request_with_retry(req)
            return True
        except Exception as exc:
            logger.warning("Failed to delete Supabase object %s: %s", key, type(exc).__name__)
            return False

    def cleanup_older_than(self, retention_days: int) -> int:
        # Supabase list + age-based deletion should be run via scheduled cleanup job
        # when Supabase credentials are configured.
        _ = retention_days
        return 0


def generate_unique_evidence_key(prefix: str, extension: str) -> str:
    ext = extension if extension.startswith(".") else f".{extension}"
    ext = ext.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise StorageValidationError(f"Unsupported evidence extension '{ext}'")
    clean_prefix = re.sub(r"[^a-zA-Z0-9_-]", "", prefix) or "evidence"
    return f"{clean_prefix}/{uuid4().hex}{ext}"


def create_evidence_storage(settings: object) -> EvidenceStorageBackend:
    """Factory selecting local filesystem (default) or Supabase Storage."""
    backend = str(getattr(settings, "evidence_storage_backend", "local")).strip().lower()
    if backend == "supabase":
        url = str(getattr(settings, "supabase_url", "")).strip()
        key = str(getattr(settings, "supabase_service_role_key", "")).strip()
        bucket = str(getattr(settings, "supabase_storage_bucket", "visionguard-evidence")).strip()
        if url and key:
            logger.info("Using Supabase persistent evidence storage (bucket=%s)", bucket)
            return SupabaseEvidenceStorage(url, key, bucket=bucket)
        logger.warning("EVIDENCE_STORAGE_BACKEND=supabase requested without credentials; falling back to local")
    evidence_dir = str(getattr(settings, "evidence_dir", "data/evidence"))
    return LocalEvidenceStorage(evidence_dir)
