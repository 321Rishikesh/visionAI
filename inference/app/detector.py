import os
import time
from pathlib import Path
from threading import Lock
from .events import normalize_detection, build_event

class Detector:
    """Owns one lazy-loaded model. Serialize inference because predictor state is mutable."""
    def __init__(self):
        self.path = os.getenv("MODEL_PATH", "yolo11n.pt")
        self.conf = float(os.getenv("CONFIDENCE", "0.35"))
        self.size = int(os.getenv("IMAGE_SIZE", "640"))
        self.model = None
        self.lock = Lock()

    def load(self):
        from ultralytics import YOLO
        if self.model is None:
            path = Path(self.path)
            # Default weights download on first use; explicit custom weights must exist.
            if not path.exists() and path.name == "yolo11n.pt":
                path.parent.mkdir(parents=True, exist_ok=True)
                downloaded = YOLO("yolo11n.pt")
                if path.parent != Path(".") and Path("yolo11n.pt").exists():
                    import shutil
                    shutil.copy2("yolo11n.pt", path)
                self.model = downloaded
            else:
                if not path.exists():
                    raise FileNotFoundError(f"Place model at {path}")
                self.model = YOLO(str(path), task="detect")
        return self.model

    def detect(self, frame, source):
        height, width = frame.shape[:2]
        with self.lock:
            model = self.load()
            start = time.perf_counter()
            result = model.predict(frame, imgsz=self.size, conf=self.conf, device="cpu", verbose=False)[0]
            latency = (time.perf_counter() - start) * 1000
            detections = []
            for b in result.boxes:
                label = result.names[int(b.cls.item())]
                detections.append(normalize_detection(label, float(b.conf.item()), b.xyxy[0].tolist(), width, height))
        return build_event(detections, source, width, height, latency, Path(self.path).name)
