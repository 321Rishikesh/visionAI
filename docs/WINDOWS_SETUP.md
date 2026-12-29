# Windows VS Code setup

## Recommended: Docker Desktop
- Install Docker Desktop with WSL 2; reboot if requested. Open Docker Desktop and wait until the engine is running.
- Extract the archive to a short path, e.g. C:\Projects\VisionTrack-AI. Open folder in VS Code. Use PowerShell.
- Run `docker --version`, `docker compose version`.
- Copy .env.example to .env: `Copy-Item .env.example .env`, then replace `JWT_SECRET` with a long random value. To use MongoDB Atlas, replace `MONGO_URL` with your complete connection URI, for example `mongodb+srv://USERNAME:PASSWORD@cluster.example.mongodb.net/visiontrack?retryWrites=true&w=majority`.
- Run `docker compose up --build -d`. First build downloads the CPU PyTorch wheel, npm packages and container images. Allow several GB disk space and time.
- `docker compose ps` shows service state; `docker compose logs -f inference backend` shows errors. Ctrl+C exits logs without stopping the stack.
- Visit http://localhost:8080. If port 8080 is busy, edit WEB_PORT=8081 in .env and run `docker compose up -d`; visit http://localhost:8081.
- Upload image first, wait for the initial weights download, then upload a short video or use webcam. Use Clear before switching sources. Look for the same event in history. On first visit, create an account; the profile menu shows the current account and logs out. A second account should see an empty history.
- `docker compose restart backend` tests persistence/reconnect; `docker compose down` stops everything.

## Render deployment

Push the repository to GitHub and create a new Render Blueprint from `render.yaml`. The Render Blueprint sets `KAFKA_ENABLED=false`, so MongoDB Atlas is enough for the first deployment; local Compose still uses Kafka by default. Set the Blueprint variables marked `sync: false`. After the services are created, set `INFERENCE_URL` on the backend to the public inference service URL, set the same random `INFERENCE_TOKEN` on both backend and inference, set `VITE_API_URL` on the frontend to the public backend URL, and set `FRONTEND_URL` on the backend to the public frontend URL. Render builds the frontend as a static site and runs the NestJS and FastAPI Dockerfiles as separate services.

## Run training directly on your computer (optional)
Install Python 3.11 (check `py -3.11 --version`). In root PowerShell:
```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -r inference/requirements.txt
```
No need to change PowerShell execution policy; call the venv Python directly. See TRAINING.md.

## Optional development hot reload
Use Docker for dependencies and inference. To run backend/frontend directly on host, expose MongoDB and Kafka only to loopback via a local override, and set Kafka advertised listener to a host-accessible address in addition to its internal listener. This is deliberately not the default setup. For simple edits, rebuild the affected service:
```powershell
docker compose up -d --build frontend
docker compose up -d --build backend
docker compose up -d --build inference
```

## Common issues
| Issue | What to check |
|---|---|
| Docker not recognized | Install/start Docker Desktop; restart VS Code |
| Kafka not healthy | Check `docker compose logs kafka`; wait for broker startup |
| Model unavailable | Check inference logs; internet access needed for pretrained weights; manually place your authorized yolo11n.pt in models if needed |
| Event could not be published | Check broker logs and topic configuration; retry frame |
| History empty | Check backend logs, MongoDB health, Kafka consumer; history refresh catches up |
| Camera permission denied | Allow camera in browser settings; use localhost, not unencrypted remote IP |
| Video playback error | Try a supported H.264 MP4 or WebM |
| Slow inference | Use nano model, small frames, CPU; lower IMAGE_SIZE to a multiple of 32, rebuild/restart. If using ONNX, match its exported input size |
| Custom weights error | Ensure filename and MODEL_PATH are correct; export at configured IMAGE_SIZE |
| Docker disk usage | Remove unnecessary Docker assets carefully; do not delete volumes if you need history |
