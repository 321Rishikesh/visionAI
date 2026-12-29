# Interview preparation — VisionTrack AI

## 60-second explanation (after running successfully)

My project is VisionTrack AI, a computer vision monitoring platform. Users can upload an image or video or open their webcam. The frontend sends sampled frames to a NestJS gateway, which forwards them to a Python FastAPI service. OpenCV decodes frames and YOLO detects objects with their bounding boxes and confidence scores. The result is published to Apache Kafka. A NestJS consumer stores the detection event in MongoDB and sends real-time updates to the React dashboard using WebSockets. I used Docker Compose to run the independent services together. The project also includes a custom training workflow and ONNX export to compare model inference performance. It helped me understand both computer vision and event-driven systems.

Only say you fine-tuned a model or measured improvement after personally doing it. Be honest about generated assistance and your own changes.

## Likely questions
1. **Why YOLO?** It predicts bounding boxes and classes in a single forward pass, suitable for near-real-time detection. Nano weights prioritize smaller compute.
2. **YOLO vs ResNet?** ResNet is a residual architecture often used for classification or feature extraction; YOLO is an object detector returning multiple boxes/classes.
3. **Training vs inference?** Training updates model weights using labeled examples; inference applies fixed learned weights to unseen input.
4. **What does OpenCV do here?** It decodes compressed JPEG/PNG into a BGR image array. Ultralytics handles model-size resizing/letterboxing and conversion. Browser canvas also downsizes before sending frames.
5. **What is annotation?** Bounding-box coordinates and a class label for each object. YOLO format uses normalized center and size. I validate label bounds and check splits for exact duplicates.
6. **What is transfer learning?** Fine-tune pretrained weights with task-specific labeled images rather than learning from scratch.
7. **How measure accuracy?** Precision = TP/(TP+FP), recall = TP/(TP+FN); mAP averages average precision over classes and IoU thresholds. IoU measures overlap between predicted and ground truth boxes. Use unseen validation/test data.
8. **What is NMS?** Non-maximum suppression removes redundant overlapping predictions for the same object, keeping higher-confidence candidates. Library handles postprocessing.
9. **Why ONNX?** Portable model representation. ONNX Runtime can execute it using optimized CPU kernels. Export and benchmark both on identical hardware; faster is not guaranteed.
10. **What is latency vs FPS?** Latency is time per prediction. FPS is frames processed per second. The UI includes a 350ms sampling delay and network/queue overhead, so model latency alone cannot determine actual FPS.
11. **Why FastAPI?** Simple Python HTTP service and asynchronous I/O; blocking model work is moved to a threadpool. A lock avoids concurrent access to the mutable predictor.
12. **Why NestJS?** Modules, controllers and dependency injection organize the gateway, consumer and socket service.
13. **Why Kafka instead of REST alone?** HTTP provides immediate frame output. Kafka buffers detection events so database writes and consumers can occur asynchronously.
14. **What is a topic/partition/offset?** A topic is a named log; partitions organize records; offset is a consumer position within a partition. A group shares partition consumption.
15. **How handle duplicates?** UUID per event, Mongo unique index, idempotent upsert. Retry of the same logical Kafka message doesn't duplicate its row; a new HTTP inference is a new event.
16. **What if Kafka fails?** API returns 503; it does not report success without broker ack. Production could use an outbox/retry strategy.
17. **What if MongoDB fails?** Consumer write throws rather than acknowledging the processed message. Kafka retains unprocessed events subject to broker retention; restart and recover.
18. **How handle a disconnected client?** Socket.IO reconnects and requests persisted recent history; frontend deduplicates records by ID.
19. **Why Docker?** Isolated reproducible service dependencies and internal DNS by service name.
20. **How scale?** Multiple inference workers, Kafka partitions and consumer replicas; separate consumer from gateway; Redis Socket.IO adapter, replicated brokers and monitoring. These are proposed improvements, not implemented.
21. **Why MongoDB?** Flexible document schema fits variable detection arrays; indexed timestamp query and unique event ID support recent history and idempotency.
22. **Where is OOP/DSA?** Detector and Publisher encapsulate behavior; dependency injection separates gateway and persistence. Python Counter aggregates classes; frontend Map deduplicates.
23. **Can it track unique objects across frames?** No. This version counts detections per frame only. Tracking with ByteTrack would be a future feature.
24. **Why sample video frames rather than all frames?** Avoid queue buildup on a CPU laptop; process one frame at a time, skipping frames during inference. This is live monitoring, not exhaustive video analysis.
25. **What did you personally do?** Describe the code you studied, setup you performed, tests you ran and improvements you made. Avoid claiming untested training or scalability.

## Demo sequence (3 minutes)
1. Show Docker containers and architecture diagram.
2. Upload an authorized image; explain normalized bounding boxes, confidence and latency.
3. Show the history row and open event details.
4. Upload short video or use webcam; show frame sampling and pause.
5. Restart backend (if time permits), refresh and show retained history.
6. Show custom dataset YAML, validator and training/export scripts. If you ran training, show actual results; otherwise say workflow is ready, training pending.

## Resume bullets (only after verifying)
- Developed a computer vision monitoring prototype using Python, OpenCV and YOLO, with image/video/webcam frame analysis and object-level detection metadata on a React dashboard.
- Designed event-driven microservices with FastAPI, NestJS, Apache Kafka, MongoDB and Socket.IO, using acknowledgment-based publishing, idempotent event storage and Docker Compose.
- Implemented a YOLO dataset validation, training and ONNX export workflow; benchmark results and custom training metrics should be added only after measurement.
