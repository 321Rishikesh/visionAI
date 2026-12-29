# VisionTrack AI

A beginner-friendly, event-driven computer vision monitoring console. Run object detection on an uploaded image, a sampled video file, or webcam frames; inspect bounding boxes, confidence, counts, latency and stored event history. Built for a B.Tech portfolio aligned with distributed systems and computer vision roles.

## Quick start (Windows 10/11, VS Code)

1. Install Git, VS Code, and Docker Desktop (WSL 2 backend). Start Docker Desktop; use Linux containers. First setup requires internet and several GB of free disk space. CPU is supported; no GPU required.
2. Extract the ZIP, open the **VisionTrack-AI** folder in VS Code, then Terminal > New Terminal (PowerShell).
3. Run:

```powershell
Copy-Item .env.example .env
docker compose config
docker compose up --build -d
docker compose ps
docker compose logs -f
```

4. Once services start, open **http://localhost:8080** in Chrome/Edge. Click **Upload media** and choose your own JPG/PNG image containing everyday objects. First detection downloads YOLO11n pretrained weights and may take longer; monitor `docker compose logs -f inference`. Wait for the preview and MongoDB history entry. No placeholder detections are shown.
5. Try a short MP4 (H.264) or WebM, then Webcam (allow permission). Pause/resume or clear the source. The webcam only works on secure origins (localhost qualifies). **Clear** stops camera tracks; Pause stops inference but keeps the camera allocated.
6. Stop services without deleting history: `docker compose down`. To delete local data intentionally: `docker compose down -v` (irreversible).

See [Windows setup](docs/WINDOWS_SETUP.md), [Architecture](docs/ARCHITECTURE.md), [Custom training](docs/TRAINING.md), [Interview preparation](docs/INTERVIEW.md), and [Verification](docs/TESTING.md).

## Render deployment

The repository includes [render.yaml](render.yaml) for a split deployment: a backend web service, a protected FastAPI inference web service, and a static frontend. Render does not run this local Docker Compose file as one production unit. The Render Blueprint disables Kafka and stores authenticated detection events directly in MongoDB, so only MongoDB Atlas is required for the first deployment. In the Render dashboard, set the secret variables marked `sync: false`: `JWT_SECRET`, `MONGO_URL`, `INFERENCE_URL`, `INFERENCE_TOKEN`, `FRONTEND_URL`, and `VITE_API_URL`.

Use the Render internal hostname for `INFERENCE_URL` (for example, `http://visiontrack-inference:8000`), the public backend URL for `VITE_API_URL`, and the public frontend URL for `FRONTEND_URL`. The backend listens on Render's `PORT` automatically; local Compose continues to use port 3000 by default.

## Features
- OpenCV decodes compressed browser frames; YOLO returns class labels, confidence and bounding boxes.
- Inputs: image file, video file (sampled in-browser), live webcam; no entire video stored or uploaded. Browser transmits compressed JPEG frames to an HTTP endpoint.
- Python FastAPI inference worker, PyTorch default weights, optional exported ONNX Runtime model.
- NestJS API gateway, Apache Kafka topic, MongoDB idempotent event history, Socket.IO live updates and reconnect history refresh.
- Responsive React/TypeScript console with class distribution, detection details and recent event table.
- Dataset label validation, YOLO fine-tuning, ONNX export and actual latency measurement scripts.
- Docker Compose and GitHub Actions build/unit checks.

## Project layout
```
VisionTrack-AI/
  inference/       Python API + detector + Kafka producer + training and tests
  backend/         NestJS proxy, Kafka consumer, MongoDB persistence, WebSocket gateway
  frontend/        React / Vite dashboard, Nginx proxy
  models/          Local weights (ignored by Git)
  docs/            Setup, architecture, training, testing, interview guide
  compose.yaml     One-command stack
  .env.example     Local configuration
```

## Authentication and tenant isolation
- The dashboard requires registration or login. Passwords are bcrypt-hashed in MongoDB; the browser receives only an HTTP-only, same-site JWT session cookie.
- State-changing requests use a CSRF double-submit token. Detection history and Socket.IO events are filtered by the verified session user, and the browser cannot choose an arbitrary user ID.
- Set a strong `JWT_SECRET` in `.env`; never commit `.env` or share the secret. This project remains intended for local development. Use HTTPS, a managed secret store, stricter proxy headers and a production session/revocation strategy before internet exposure.
- Single broker/consumer, single inference process; model access serialized. Kafka demonstrates event-driven communication, not proven high availability or horizontal scalability.
- Per-frame counts are not unique tracked individuals. Browser samples frames after previous inference finishes. No identity recognition, persistent tracking, or real-time FPS guarantee.
- Only detection metadata is persisted; historical image reconstructions are not available. MongoDB stores each frame event, including empty frames. History UI displays up to 100 events.
- Custom training, inference accuracy and latency depend on your dataset and hardware. No trained custom weights, training scores, demo footage or benchmark metrics are included.
- Pretrained YOLO weights and Ultralytics software have their own licensing terms (including AGPL-3.0 or commercial licensing options); review them before redistribution or commercial use. MongoDB, Kafka and all other dependencies retain their own licenses. This repository does not redistribute model weights or datasets.
- Use only footage you have permission to process. Webcam frames travel to the local inference service. Delete metadata when no longer needed.

## GitHub
After running and understanding the project:
```powershell
git init
git add .
git commit -m "Build VisionTrack AI computer vision monitoring prototype"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/visiontrack-ai.git
git push -u origin main
```
Create an empty repository first. No API keys are needed. Do not commit footage, datasets, custom weights or .env. Add your real screenshots and measured results after testing.
