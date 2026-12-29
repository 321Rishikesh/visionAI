# Architecture

```mermaid
flowchart LR
  U[React auth + webcam / image / video] -->|HTTP-only JWT cookie + JPEG| N[NestJS gateway]
  N -->|HTTP| P[FastAPI inference]
  P --> C[OpenCV decode]
  C --> Y[YOLO PyTorch or ONNX Runtime]
  Y -->|Detection result| P
  P -->|JSON event; ack| K[Kafka]
  P -->|JSON response| N
  N -->|Boxes for same frame| U
  K -->|Consumer group| N
  N -->|Unique event ID upsert| M[(MongoDB)]
  N -->|Socket.IO event| U
  U -->|History query after reconnect| N
```

## Authentication boundary

`POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout` and `GET /api/auth/me` manage the session. Users are stored in the `users` collection with a unique lowercase email and bcrypt password hash. JWTs are signed with `JWT_SECRET` and sent as an HTTP-only cookie. A readable CSRF cookie is paired with the `X-CSRF-Token` header for register, login, logout and detection.

The authenticated NestJS request is the only source of identity. NestJS sends that verified user ID to the private FastAPI service, FastAPI adds it to the Kafka event, and the Kafka consumer stores it in MongoDB. History queries use `{ userId }`; Socket.IO clients are admitted only when their cookie verifies and join `user:<id>`. Legacy events without a user ID are intentionally ignored by the authenticated history consumer so they are never assigned to a random account.

## Why two services?
Python owns computer vision, model and OpenCV; NestJS owns API, database and real-time communication. Different dependencies can evolve independently. Kafka decouples publishing from durable storage. An HTTP response returns the exact frame prediction quickly after Kafka acknowledges; storage and WebSocket broadcast are asynchronous.

## API
- GET /api/health: gateway liveness (not dependency readiness).
- POST /api/detect?source=image|video|webcam: raw image/jpeg or image/png (max 5 MiB), returns event.
- GET /api/history?limit=30: latest events newest first; limit 1..100.
- Socket.IO default path /socket.io: event name detection.
- Internal FastAPI GET /health and POST /detect; not host published.

Example event (illustrative structure only):
```json
{"id":"generated-uuid","timestamp":"2026-01-01T12:00:00+00:00","source":"image","width":640,"height":360,"model":"yolo11n.pt","latencyMs":0,"count":1,"counts":{"cup":1},"detections":[{"label":"cup","confidence":0.9,"box":[0.1,0.2,0.5,0.8]}]}
```
Boxes are [left,top,right,bottom] normalized to [0,1]; latency is prediction call only (includes model preprocessing/postprocessing, excludes initial model download, HTTP and Kafka). Event IDs are unique per inference request, not object IDs.

## Delivery and reliability
- Kafka producer waits for broker acknowledgement; failure returns 503 rather than pretending persistence.
- Consumer writes MongoDB before committing processed offsets. Unique id index + upsert means a replay does not create another history row. This is at-least-once style, not exactly-once end-to-end. If a browser retries a request, the new inference has a new ID.
- A crash between DB insertion and socket broadcast may omit live notification; refresh/reconnect reads durable history.
- Single partition event ordering is partition-local; timestamps are UTC. Multiple sources may interleave.
- One frame in flight per browser, then 350ms delay. Video plays in real time; slow inference skips frames rather than accumulating queues. Webcam/video stop requests abort client fetch but cannot cancel already running inference/Kafka persistence.
- MongoDB and Kafka persistent local volumes. One broker/controller; no replicated failover.
- If user scale grows: dedicate separate event consumer, partition by stream ID, add consumer replicas, broker replication, rate limits, per-user quotas and authentication; use Socket.IO Redis adapter for multi-instance fan-out; add model worker pool and metrics.
- No authentication or public exposure; bound frontend to localhost. For deployment, use HTTPS, JWT, authorization and retention policy.

## OOP and DSA
Detector encapsulates model loading and prediction; Publisher encapsulates broker client; Nest EventStore owns persistence and consumption. A Counter builds per-class counts in O(n) time, a unique-indexed Mongo document avoids scanning for duplicates, frontend Map deduplicates history in O(n) before timestamp sorting (O(n log n)).
