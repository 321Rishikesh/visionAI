import json
import os
from threading import Lock

class Publisher:
    def __init__(self):
        self.producer = None
        self.lock = Lock()
    def publish(self, event):
        from kafka import KafkaProducer
        with self.lock:
            if self.producer is None:
                self.producer = KafkaProducer(
                    bootstrap_servers=os.getenv("KAFKA_BROKERS", "localhost:9092").split(","),
                    value_serializer=lambda value: json.dumps(value).encode(),
                    acks="all", retries=3, request_timeout_ms=15000,
                    max_block_ms=10000)
            producer = self.producer
        producer.send(os.getenv("KAFKA_TOPIC", "visiontrack.detections"),
                      key=event["id"].encode(), value=event).get(timeout=20)
