"""Model profile management, atomic switching, warm-up, and rollback."""

from __future__ import annotations

import asyncio
import hashlib
import json
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import numpy as np

from ml.inference.base import BasePPEInferenceEngine
from ml.inference.factory import create_inference_engine
from app.config import Settings

PROFILE_TO_MODEL: dict[str, str] = {
    "performance": "v1_yolo11n_25ep",
    "balanced": "v2_yolo11n_60ep",
    "accuracy": "v3_yolo11s_40ep",
}

MODEL_TO_PROFILE: dict[str, str] = {v: k for k, v in PROFILE_TO_MODEL.items()}


def _sha256_prefix(path: Path) -> Optional[str]:
    if not path.exists():
        return None
    h = hashlib.sha256()
    with path.open("rb") as fh:
        while chunk := fh.read(1024 * 1024):
            h.update(chunk)
    return h.hexdigest()


class ModelBusyError(RuntimeError):
    """Raised when active inference jobs prevent safe model switching."""


class ModelManager:
    """Manages a single active inference engine with atomic swap and rollback."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._lock = asyncio.Lock()
        self.manifest = self._load_manifest()
        self.active_model_id: str = self._resolve_initial_model_id()
        self.previous_model_id: Optional[str] = self.manifest.get("fallback_model")
        self.loaded_at: str = datetime.now(timezone.utc).isoformat()
        self.last_warmup_ms: float = 0.0
        self._sha_cache: dict[str, Optional[str]] = {}

    def _load_manifest(self) -> dict[str, Any]:
        p = Path(self.settings.model_manifest_path)
        if not p.exists():
            return {
                "active_model": "v2_yolo11n_60ep",
                "fallback_model": "v1_yolo11n_25ep",
                "models": {},
            }
        return json.loads(p.read_text(encoding="utf-8"))

    def _resolve_initial_model_id(self) -> str:
        profile = self.settings.default_model_profile.lower().strip()
        if profile in PROFILE_TO_MODEL:
            return PROFILE_TO_MODEL[profile]
        return str(self.manifest.get("active_model", "v2_yolo11n_60ep"))

    def resolve_target(self, profile_or_model: str) -> str:
        key = profile_or_model.strip()
        low = key.lower()
        if low in PROFILE_TO_MODEL:
            return PROFILE_TO_MODEL[low]
        models = self.manifest.get("models", {})
        if key in models:
            return key
        raise ValueError(f"Unknown model profile or version '{profile_or_model}'")

    def _resolve_model_file(self, raw_path: str) -> Path:
        candidate = Path(raw_path)
        if candidate.exists():
            return candidate
        # Support Docker mount (/app/models/...) where manifest paths start with ml/models/
        manifest_dir = Path(self.settings.model_manifest_path).parent
        rel = raw_path.replace("\\", "/")
        if rel.startswith("ml/models/"):
            rel = rel[len("ml/models/") :]
        alt = manifest_dir / rel
        if alt.exists():
            return alt
        return candidate

    def _get_model_path(self, model_id: str) -> Path:
        models = self.manifest.get("models", {})
        entry = models.get(model_id)
        if entry:
            path_key = "onnx_path" if self.settings.inference_backend == "onnx" else "pt_path"
            candidate = self._resolve_model_file(entry[path_key])
            if candidate.exists():
                return candidate
            raise FileNotFoundError(
                f"Model '{model_id}' ({path_key}) is not available in this deployment. "
                f"Only downloaded profiles can be activated."
            )
        # Fallback to configured default path if manifest entry missing
        fallback = Path(
            self.settings.onnx_model_path
            if self.settings.inference_backend == "onnx"
            else self.settings.pt_model_path
        )
        return fallback

    def load_and_warmup(self, model_id: str) -> tuple[BasePPEInferenceEngine, float]:
        model_path = self._get_model_path(model_id)
        if not model_path.exists():
            raise FileNotFoundError(f"Model weights not found at {model_path}")

        engine = create_inference_engine(
            backend=self.settings.inference_backend,
            model_path=str(model_path),
            conf_threshold=self.settings.confidence_threshold,
            iou_threshold=self.settings.iou_threshold,
            intra_op_num_threads=self.settings.onnx_intra_op_threads,
            inter_op_num_threads=self.settings.onnx_inter_op_threads,
        )
        t0 = time.perf_counter()
        dummy = np.zeros((640, 640, 3), dtype=np.uint8)
        engine.predict_image(dummy)
        warmup_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return engine, warmup_ms

    def initialize_sync(self) -> BasePPEInferenceEngine:
        engine, warmup_ms = self.load_and_warmup(self.active_model_id)
        self.last_warmup_ms = warmup_ms
        self.loaded_at = datetime.now(timezone.utc).isoformat()
        return engine

    def list_profiles(self) -> dict[str, Any]:
        self.manifest = self._load_manifest()
        models = self.manifest.get("models", {})
        profiles = []
        for profile_name, model_id in PROFILE_TO_MODEL.items():
            entry = models.get(model_id, {})
            onnx_p = self._resolve_model_file(entry.get("onnx_path", self.settings.onnx_model_path))
            pt_p = self._resolve_model_file(entry.get("pt_path", self.settings.pt_model_path))
            target_p = onnx_p if self.settings.inference_backend == "onnx" else pt_p
            if str(target_p) not in self._sha_cache:
                self._sha_cache[str(target_p)] = _sha256_prefix(target_p)
            profiles.append(
                {
                    "profile": profile_name,
                    "model_id": model_id,
                    "architecture": entry.get("architecture", "unknown"),
                    "epochs": entry.get("epochs"),
                    "available": target_p.exists(),
                    "onnx_available": onnx_p.exists(),
                    "pt_available": pt_p.exists(),
                    "onnx_size_mb": round(onnx_p.stat().st_size / (1024 * 1024), 3)
                    if onnx_p.exists()
                    else None,
                    "sha256": self._sha_cache[str(target_p)],
                    "val_metrics": entry.get("val_metrics", {}),
                    "cpu_benchmark": entry.get("cpu_benchmark", {}),
                    "active": model_id == self.active_model_id,
                }
            )
        return {
            "active_model": self.active_model_id,
            "active_profile": MODEL_TO_PROFILE.get(self.active_model_id, "custom"),
            "previous_model": self.previous_model_id,
            "fallback_model": self.manifest.get("fallback_model", "v1_yolo11n_25ep"),
            "loaded_at": self.loaded_at,
            "last_warmup_ms": self.last_warmup_ms,
            "profiles": profiles,
        }

    async def switch_model(
        self,
        target: str,
        state_obj: Any,
    ) -> dict[str, Any]:
        target_model_id = self.resolve_target(target)
        async with self._lock:
            # Prevent corrupting active video jobs
            if state_obj.job_manager is not None:
                active_jobs = [
                    j
                    for j in state_obj.job_manager.jobs.values()
                    if (j.get("status") if isinstance(j, dict) else getattr(j, "status", None))
                    in {"QUEUED", "PROCESSING"}
                ]
                if active_jobs:
                    raise ModelBusyError(
                        f"Cannot switch model while {len(active_jobs)} video job(s) are active"
                    )

            loop = asyncio.get_running_loop()
            new_engine, warmup_ms = await loop.run_in_executor(
                None, lambda: self.load_and_warmup(target_model_id)
            )

            old_engine = state_obj.engine
            prev_id = self.active_model_id

            # Atomic reference swap
            state_obj.engine = new_engine
            if state_obj.job_manager is not None:
                state_obj.job_manager.engine = new_engine
            if state_obj.stream_manager is not None:
                state_obj.stream_manager.engine = new_engine
                # Reset per-camera ByteTrack state cleanly for the new model
                for stream in state_obj.stream_manager._streams.values():
                    stream._tracker.tracks.clear()
                    stream._tracker.next_id = 1
                    stream.active_tracks = 0

            self.previous_model_id = prev_id if prev_id != target_model_id else self.previous_model_id
            self.active_model_id = target_model_id
            self.last_warmup_ms = warmup_ms
            self.loaded_at = datetime.now(timezone.utc).isoformat()
            del old_engine

            return {
                "switched": True,
                "previous_model": self.previous_model_id,
                "active_model": self.active_model_id,
                "active_profile": MODEL_TO_PROFILE.get(self.active_model_id, "custom"),
                "warmup_ms": warmup_ms,
                "loaded_at": self.loaded_at,
            }

    async def rollback(self, state_obj: Any) -> dict[str, Any]:
        target = self.previous_model_id or str(
            self.manifest.get("fallback_model", "v1_yolo11n_25ep")
        )
        res = await self.switch_model(target, state_obj)
        res["rollback"] = True
        return res
