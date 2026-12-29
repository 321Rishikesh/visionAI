import argparse
from ultralytics import YOLO

parser=argparse.ArgumentParser()
parser.add_argument("--weights",required=True)
parser.add_argument("--imgsz",type=int,default=640)
args=parser.parse_args()
model=YOLO(args.weights)
path=model.export(format="onnx",imgsz=args.imgsz,device="cpu",dynamic=False,simplify=False,opset=17)
import onnxruntime as ort
session=ort.InferenceSession(str(path),providers=["CPUExecutionProvider"])
print("Exported:",path)
print("ONNX Runtime providers:",session.get_providers())
print("Input:",session.get_inputs()[0].shape)
