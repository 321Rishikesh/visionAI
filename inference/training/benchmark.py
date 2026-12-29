"""Compare end-to-end YOLO predict latency on identical images, on CPU.
Ultralytics handles preprocessing, NMS, and the ONNX Runtime execution provider.
"""
import argparse
import statistics
import time
from pathlib import Path
import cv2
from ultralytics import YOLO

parser=argparse.ArgumentParser()
parser.add_argument("--pt",required=True)
parser.add_argument("--onnx",required=True)
parser.add_argument("--images",type=Path,required=True)
parser.add_argument("--runs",type=int,default=3)
parser.add_argument("--imgsz",type=int,default=640)
args=parser.parse_args()
frames=[cv2.imread(str(p)) for p in sorted(args.images.rglob("*")) if p.suffix.lower() in {".jpg",".jpeg",".png"}]
frames=[f for f in frames if f is not None]
if not frames or args.runs<1:
    parser.error("Supply readable images and positive run count")
for path in [args.pt,args.onnx]:
    model=YOLO(path,task="detect")
    for _ in range(3):
        model.predict(frames[0],imgsz=args.imgsz,conf=.35,device="cpu",verbose=False)
    samples=[]
    for _ in range(args.runs):
        for frame in frames:
            start=time.perf_counter()
            model.predict(frame,imgsz=args.imgsz,conf=.35,device="cpu",verbose=False)
            samples.append((time.perf_counter()-start)*1000)
    print(f"{path}: N={len(samples)} mean={statistics.mean(samples):.2f}ms median={statistics.median(samples):.2f}ms")
