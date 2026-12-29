import logging
import os
import cv2
import numpy as np
from fastapi import FastAPI, Request, HTTPException
from starlette.concurrency import run_in_threadpool
from .detector import Detector
from .publisher import Publisher

app = FastAPI(title="VisionTrack inference")
detector, publisher = Detector(), Publisher()
log = logging.getLogger(__name__)
MAX_BYTES = 5 * 1024 * 1024

@app.get("/health")
def health():
    return {"status": "up", "modelLoaded": detector.model is not None}

@app.post("/detect")
async def detect(request: Request, source: str = "image"):
    expected_token = os.getenv("INFERENCE_TOKEN")
    if expected_token and request.headers.get("x-inference-token") != expected_token:
        raise HTTPException(403, "Invalid inference service token")
    if source not in {"image", "video", "webcam"}:
        raise HTTPException(400, "Invalid source")
    if request.headers.get("content-type", "").split(";")[0] not in {"image/jpeg", "image/png"}:
        raise HTTPException(415, "Expected JPEG or PNG")
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "Frame is too large")
    try:
        frame = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    except cv2.error:
        frame = None
    if frame is None or frame.size == 0:
        raise HTTPException(400, "Could not decode image")
    if frame.shape[0] * frame.shape[1] > 16_000_000:
        raise HTTPException(413, "Image resolution too large")
    user_id = request.headers.get("x-user-id")
    if not user_id:
        raise HTTPException(401, "Authenticated user is required")
    try:
        event = await run_in_threadpool(detector.detect, frame, source)
        event["userId"] = user_id
    except Exception:
        log.exception("Inference failed")
        raise HTTPException(503, "Model unavailable; inspect inference logs")
    # Avoid returning false success: require Kafka acknowledgement.
    try:
        await run_in_threadpool(publisher.publish, event)
    except Exception:
        log.exception("Kafka publication failed")
        raise HTTPException(503, "Event could not be published; try again")
    return event
