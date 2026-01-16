# Hand Tracking Backend

Python FastAPI backend for real-time hand tracking using MediaPipe.

## Setup

1. Create a virtual environment:
```bash
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

2. Install dependencies:
```bash
pip install -r requirements.txt
```

3. Run the server:
```bash
python main.py
```

Or using uvicorn directly:
```bash
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## API Endpoints

- `GET /` - Health check
- `GET /health` - Detailed health status
- `WebSocket /ws/hand-tracking` - Real-time hand tracking endpoint

## WebSocket Protocol

Send base64 encoded image frames to `/ws/hand-tracking` and receive JSON responses with detected hand landmarks:

```json
{
  "hands": [
    {
      "keypoints": [
        {"x": 123.4, "y": 456.7, "z": 0.1, "visibility": 1.0},
        ...
      ],
      "handedness": "Left",
      "score": 0.98
    }
  ]
}
```
