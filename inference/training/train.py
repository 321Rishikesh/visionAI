import argparse
from pathlib import Path
from ultralytics import YOLO

parser=argparse.ArgumentParser(description="Fine-tune a pretrained YOLO detection model")
parser.add_argument("--data",type=Path,required=True)
parser.add_argument("--weights",default="yolo11n.pt")
parser.add_argument("--epochs",type=int,default=20)
parser.add_argument("--imgsz",type=int,default=640)
parser.add_argument("--batch",type=int,default=4)
parser.add_argument("--device",default="cpu")
parser.add_argument("--project",default="runs/visiontrack")
args=parser.parse_args()
if not args.data.is_file():
    parser.error("Provide an existing dataset YAML file")
model=YOLO(args.weights)
model.train(data=str(args.data.resolve()),epochs=args.epochs,imgsz=args.imgsz,batch=args.batch,
            device=args.device,project=args.project,name="custom",seed=42,workers=0)
print("Run saved at:",model.trainer.save_dir)
print("Inspect results.csv and validation plots; use weights/best.pt for deployment.")
