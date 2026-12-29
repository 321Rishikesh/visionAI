from collections import Counter
from datetime import datetime, timezone
from uuid import uuid4
import math

def normalize_detection(label, confidence, box, width, height):
    if width <= 0 or height <= 0 or len(box) != 4 or not all(math.isfinite(float(v)) for v in [confidence, *box]):
        raise ValueError("Invalid detection")
    clamp = lambda n: round(max(0.0, min(1.0, n)), 5)
    x1, y1, x2, y2 = box
    return {"label": str(label), "confidence": clamp(confidence),
            "box": [clamp(x1 / width), clamp(y1 / height), clamp(x2 / width), clamp(y2 / height)]}

def build_event(detections, source, width, height, latency_ms, model):
    return {"id": str(uuid4()), "timestamp": datetime.now(timezone.utc).isoformat(),
            "source": source, "width": width, "height": height,
            "model": model, "latencyMs": round(latency_ms, 2),
            "count": len(detections), "counts": dict(Counter(d["label"] for d in detections)),
            "detections": detections}
