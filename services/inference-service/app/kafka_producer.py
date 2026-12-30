"""Apache Kafka producer with retries, graceful shutdown, and dead-letter routing."""

from __future__ import annotations

import json
import logging
import time
from typing import Any, Optional

from pydantic import BaseModel

logger = logging.getLogger("visionguard.kafka")


class VisionGuardKafkaProducer:
    """Produces versioned JSON events to Kafka topics with retry and DLQ fallback."""

    def __init__(
        self,
        brokers: str,
        enabled: bool = True,
        retries: int = 3,
        dead_letter_topic: str = "visionguard.dead-letter",
    ) -> None:
        self.brokers = brokers
        self.enabled = enabled
        self.retries = max(1, int(retries))
        self.dead_letter_topic = dead_letter_topic
        self._producer: Any = None
        self.published_count = 0
        self.failed_count = 0

        if self.enabled:
            from confluent_kafka import Producer

            self._producer = Producer(
                {
                    "bootstrap.servers": self.brokers,
                    "acks": "all",
                    "enable.idempotence": True,
                    "retries": self.retries,
                    "linger.ms": 5,
                }
            )
            logger.info("Kafka producer initialized for brokers=%s", self.brokers)

    def publish(self, topic: str, key: str, event: BaseModel | dict[str, Any]) -> bool:
        """Serialize and publish an event with retries; route permanent failures to DLQ."""
        if not self.enabled or self._producer is None:
            return False

        try:
            payload = (
                event.model_dump_json()
                if isinstance(event, BaseModel)
                else json.dumps(event)
            )
        except Exception as exc:
            self.failed_count += 1
            logger.error("Event serialization failed for topic=%s: %s", topic, exc)
            self._send_dead_letter(topic, key, str(event), str(exc))
            return False

        last_err: Optional[Exception] = None
        for attempt in range(1, self.retries + 1):
            try:
                self._producer.produce(
                    topic=topic,
                    key=key.encode("utf-8"),
                    value=payload.encode("utf-8"),
                    on_delivery=self._on_delivery,
                )
                self._producer.poll(0)
                self.published_count += 1
                return True
            except BufferError as exc:
                last_err = exc
                self._producer.poll(0.1 * attempt)
            except Exception as exc:
                last_err = exc
                time.sleep(0.05 * attempt)

        self.failed_count += 1
        logger.error("Failed to publish to topic=%s after %d attempts: %s", topic, self.retries, last_err)
        self._send_dead_letter(topic, key, payload, str(last_err))
        return False

    def _send_dead_letter(
        self, original_topic: str, key: str, raw_payload: str, error: str
    ) -> None:
        if not self.enabled or self._producer is None:
            return
        dlq_envelope = json.dumps(
            {
                "original_topic": original_topic,
                "key": key,
                "error": error,
                "payload": raw_payload,
            }
        )
        try:
            self._producer.produce(
                topic=self.dead_letter_topic,
                key=key.encode("utf-8"),
                value=dlq_envelope.encode("utf-8"),
            )
            self._producer.poll(0)
        except Exception as exc:
            logger.error("Dead-letter publish also failed: %s", exc)

    @staticmethod
    def _on_delivery(err: Any, msg: Any) -> None:
        if err is not None:
            logger.error("Kafka delivery error on topic=%s: %s", msg.topic(), err)

    def flush_and_close(self, timeout: float = 5.0) -> None:
        """Flush pending messages during graceful shutdown."""
        if self._producer is not None:
            remaining = self._producer.flush(timeout)
            if remaining > 0:
                logger.warning("Kafka producer closed with %d unflushed messages", remaining)
            self._producer = None
