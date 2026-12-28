# RealityLens

**RealityLens** is an AI-powered computer vision platform that detects objects and tracks motion in real time using YOLO11 and ONNX Runtime Web.

Analyze videos, monitor live camera feeds, explore interactive motion graphs, and compare annotated frames with privacy-first, on-device processing and optional cloud synchronization powered by Neon PostgreSQL.

[`computer-vision`](https://github.com/topics/computer-vision) [`object-detection`](https://github.com/topics/object-detection) [`motion-detection`](https://github.com/topics/motion-detection) [`video-analysis`](https://github.com/topics/video-analysis) [`yolo11`](https://github.com/topics/yolo11) [`onnxruntime-web`](https://github.com/topics/onnxruntime-web) [`real-time`](https://github.com/topics/real-time) [`webassembly`](https://github.com/topics/webassembly) [`postgresql`](https://github.com/topics/postgresql)

[Try the live demo with six sample videos](https://realitylens-pocket-61bc.botanicalstoat1024.chatgpt.site/)

## Review a video

1. Choose a clip in **Library**, import a file or open **Live camera**.
2. Choose **Moving only** to filter overlays. The activity chart measures changes between frames, including camera movement.
3. Jump to a highlight, add a timestamped note or save the visible frame as a PNG.
4. Use **Compare** to inspect two saved frames. Use **Export JSON** to keep a copy of the detections and notes.

## Run locally

The frontend is static. From the repository root run the following command and open [localhost on port 8000](http://localhost:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory frontend/dist
```

Use localhost or HTTPS for camera access. Local analysis works without a database. The production API only accepts the configured web origin in browsers. To use your own API, set the public HTTPS endpoint in `frontend/dist/cloud-config.js` and configure the matching frontend origin on the server. Set `apiOrigin` to an empty string to hide cloud sync.

## Tests

Use Node.js 24 and npm. These commands run the frontend suite and exercise the API with an in-memory PostgreSQL database.

```sh
node --test --test-isolation=none frontend/tests/*.test.mjs
cd backend
npm ci
npm test
```

## Cloud sync and deployment

Cloud sync is optional. The app sends notes, stars, timestamps and opaque file identifiers to the Render API for storage in Neon Postgres when enabled. Media files stay on your device. The access key belongs to the browser profile. Export notes before clearing browser storage.

The [live API](https://realitylens-api-p8nk.onrender.com/healthz) runs on Render in Ohio. Its first request after inactivity can take about a minute. The [backend guide](backend/README.md) covers setup, database migration and verification. The [Render Blueprint](render.yaml) points at the same API code in `backend/`. Keep database connection strings in server secrets.

## Credits

See [third-party notices](frontend/dist/NOTICE.txt), the [model license](frontend/dist/AGPL-3.0.txt), and the [font licenses](frontend/dist/fonts/).
