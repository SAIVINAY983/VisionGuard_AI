"""Configurable per-camera / per-zone safety rule engine."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional


@dataclass
class SafetyRuleConfig:
    rule_id: str
    camera_id: Optional[str] = None
    industrial_zone: Optional[str] = None
    helmet_required: bool = True
    vest_required: bool = True
    restricted_zone_enabled: bool = True
    max_occupancy: Optional[int] = None  # Experimental tracked-person estimate
    persistent_duration_sec: float = 0.5
    confidence_threshold: float = 0.35
    cooldown_seconds: float = 30.0
    severity: str = "HIGH"


class SafetyRuleEngine:
    """Stores and evaluates configurable safety rules per camera."""

    def __init__(self) -> None:
        self._rules_by_camera: dict[str, SafetyRuleConfig] = {}
        self.default_rule = SafetyRuleConfig(rule_id="default")

    def set_rule(self, camera_id: str, rule: SafetyRuleConfig) -> None:
        self._rules_by_camera[camera_id] = rule

    def get_rule(self, camera_id: str) -> SafetyRuleConfig:
        return self._rules_by_camera.get(camera_id, self.default_rule)

    def active_violation_classes(self, camera_id: str) -> frozenset[str]:
        rule = self.get_rule(camera_id)
        classes: set[str] = set()
        if rule.helmet_required:
            classes.add("no_helmet")
        if rule.vest_required:
            classes.add("no_vest")
        return frozenset(classes)
