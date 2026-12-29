# Custom model training, annotation and ONNX

The default COCO-pretrained YOLO11n detects common objects; it is not a model you trained. To obtain genuine custom model experience, collect photos you own or have permission to use (e.g. cups and bottles), then follow the steps below. Keep your dataset out of Git.

## 1. Collect and annotate
- Capture varied lighting, viewpoints, backgrounds and empty scenes. For learning, start with 50–100 labeled images; this is not a quality guarantee.
- Open a CVAT instance or another YOLO-compatible annotation tool. Create labels bottle and cup in that exact order; draw tight rectangles around each visible object. Review errors, missing annotations and inconsistent class IDs.
- Export YOLO detection format (not segmentation). Separate images by recording/session into train and val sets to avoid leakage from adjacent frames; optionally create independent test set.
- Arrange as:

```
datasets/custom/
  images/train/a.jpg
  labels/train/a.txt
  images/val/b.jpg
  labels/val/b.txt
```

YOLO label: class_id center_x center_y width height, normalized to 0..1. Example for an illustrative box: `0 0.50 0.50 0.20 0.30`. Negative images require empty label files for the provided validator.

## 2. Validate, train, evaluate
From root PowerShell using the venv in WINDOWS_SETUP:
```powershell
Copy-Item inference/training/data.example.yaml inference/training/data.yaml
```
Edit the copied YAML path to your actual absolute dataset root with forward slashes. Keep your own dataset paths private.
```powershell
.\.venv\Scripts\python.exe inference/training/validate_dataset.py datasets/custom --classes 2
.\.venv\Scripts\python.exe inference/training/train.py --data inference/training/data.yaml --epochs 20 --batch 4 --device cpu
```
The validator checks labels, missing pairs, bounds, empty train/val positives and exact file duplicates; manual review is still required. Ultralytics handles resizing, letterboxing, augmentation and batching. Training starts from pretrained weights (transfer learning). If CPU is too slow, use a GPU environment, install CUDA-compatible PyTorch and set --device 0.

Review output directory printed by trainer (usually runs/visiontrack/custom; later runs may use numbered folders). Inspect results.csv, confusion matrix and PR curves. Record mAP50, mAP50-95, precision, recall, dataset split and hardware from actual runs, not guessed numbers. Evaluate independent test data when available.

## 3. Export
Replace path with actual best.pt (or export default downloaded weights for baseline).
```powershell
.\.venv\Scripts\python.exe inference/training/export_onnx.py --weights runs/visiontrack/custom/weights/best.pt --imgsz 640
Copy-Item runs/visiontrack/custom/weights/best.onnx models/custom.onnx
```
Edit .env: MODEL_PATH=/models/custom.onnx and IMAGE_SIZE=640. Run `docker compose up -d --force-recreate inference`. Verify model name in dashboard. Ultralytics uses ONNX Runtime as backend for .onnx inference; export verifies the ORT CPU session. No guarantee of speedup.

## 4. Benchmark
```powershell
.\.venv\Scripts\python.exe inference/training/benchmark.py --pt runs/visiontrack/custom/weights/best.pt --onnx models/custom.onnx --images datasets/custom/images/val --runs 3
```
Compare mean and median on same CPU, images, size, confidence threshold and warmup. This is predict latency, not pure kernel latency or service FPS. Confirm prediction quality after export; don't claim optimization if measured result is worse. Record actual measurements separately.
