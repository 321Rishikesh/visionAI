import json
import os
from threading import Lock

class Publisher:
    def __init__(self):
        self.producer = None
        self.lock = Lock()
    def publish(self, event):
        if os.getenv("KAFKA_ENABLED", "true").lower() == "false":
            return
        from kafka import KafkaProducer
        with self.lock:
            if self.producer is None:
                kafka_options = {
                    "bootstrap_servers": os.getenv("KAFKA_BROKERS", "localhost:9092").split(","),
                    "value_serializer": lambda value: json.dumps(value).encode(),
                    "acks": "all", "retries": 3, "request_timeout_ms": 15000,
                    "max_block_ms": 10000,
                }
                if os.getenv("KAFKA_SSL", "false").lower() == "true":
                    kafka_options.update({
                        "security_protocol": "SASL_SSL",
                        "sasl_mechanism": os.getenv("KAFKA_SASL_MECHANISM", "PLAIN"),
                        "sasl_plain_username": os.getenv("KAFKA_USERNAME"),
                        "sasl_plain_password": os.getenv("KAFKA_PASSWORD"),
                    })
                self.producer = KafkaProducer(**kafka_options)
            producer = self.producer
        producer.send(os.getenv("KAFKA_TOPIC", "visiontrack.detections"),
                      key=event["id"].encode(), value=event).get(timeout=20)
