# Build report

Actual checks performed in the build environment:
- Python unittest discovery: 5 tests passed (event creation, normalization, invalid input, empty detections, dataset validation).
- Python compileall for app and training: passed.
- NestJS: TypeScript build passed; 3 Node tests passed.
- React: TypeScript check and Vite production build passed.
- Compose and CI YAML: parsed successfully with PyYAML. This does not validate actual Docker runtime.
- npm package locks generated for both Node services.

Not verified:
- Docker engine was unavailable, so the complete Compose stack and Kafka/MongoDB integration were not started.
- Browser rendering check could not start because the Chromium binary was missing. Responsive layout was implemented in CSS but visual/camera interaction testing remains local.
- Actual YOLO weights, inference, custom training, ONNX export/benchmarking and camera permissions were not exercised. No metrics or sample predictions are claimed.

Follow TESTING.md on your own machine before making performance or production-readiness claims.
