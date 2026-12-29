# Verification

## Unit tests
Root PowerShell:
```powershell
cd inference
python -m unittest discover -s tests -v
python -m compileall -q app training
cd ../backend
npm ci
npm run build
npm test
cd ../frontend
npm ci
npm run build
```
Python pure logic tests do not require model downloads; backend tests require compiled JS.
## End-to-end checks (run locally)
- Start Compose. `docker compose ps`; check gateway and inference logs.
- Open dashboard, confirm event stream shows connected and history fetch succeeds.
- Upload your own image; verify real bounding boxes appear, confidence is 0–100%, history receives event even when count=0. Check latency/model name.
- Upload video and pause/resume. Clear source; no more frames should be sent. Start webcam and revoke/deny permission to verify error display.
- Restart backend (history remains; socket reconnects and refreshes).
- Stop Kafka only after stack starts, run a detection and check error or timeout rather than new successful record. Restore broker and retry.
- Use /api/history?limit=1 and inspect unique IDs and timestamps; restart consumer to check no duplicate same event ID.
- Test custom ONNX model with real images after export and compare quality/latency.
- Check mobile viewport and keyboard controls.
No end-to-end or model-training result is claimed without actual run evidence.

### Automated local smoke helper
Run from the project root after starting Compose, using an authorized JPEG or PNG:
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/smoke.ps1 -ImagePath "C:\Pictures\test.jpg"
```
This launches a PowerShell process with a process-scoped execution policy only, sends a real image, and checks the exact event ID appears once in persisted history. It was not run in the build environment.
