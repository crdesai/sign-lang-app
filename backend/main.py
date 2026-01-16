from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import mediapipe as mp
import cv2
import numpy as np
import base64
import json
from typing import List, Dict, Any
import logging

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Sign Language Hand Tracking API")

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],  # Next.js dev server
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize MediaPipe Hands
mp_hands = mp.solutions.hands
hands = mp_hands.Hands(
    static_image_mode=False,
    max_num_hands=2,
    min_detection_confidence=0.7,
    min_tracking_confidence=0.5,
    model_complexity=1
)


def process_frame(image_data: str) -> Dict[str, Any]:
    """
    Process a base64 encoded image frame and detect hands.

    Args:
        image_data: Base64 encoded image string

    Returns:
        Dictionary containing detected hands with landmarks
    """
    try:
        # Remove the data URL prefix if present
        if ',' in image_data:
            image_data = image_data.split(',')[1]

        # Decode base64 image
        image_bytes = base64.b64decode(image_data)
        nparr = np.frombuffer(image_bytes, np.uint8)
        image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

        if image is None:
            return {"hands": [], "error": "Failed to decode image"}

        # Convert BGR to RGB
        image_rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)

        # Process the image with MediaPipe
        results = hands.process(image_rgb)

        # Format the results
        hands_data = []

        if results.multi_hand_landmarks and results.multi_handedness:
            for hand_landmarks, handedness in zip(
                results.multi_hand_landmarks,
                results.multi_handedness
            ):
                # Extract keypoints
                keypoints = []
                for landmark in hand_landmarks.landmark:
                    keypoints.append({
                        "x": landmark.x * image.shape[1],  # Convert to pixel coordinates
                        "y": landmark.y * image.shape[0],
                        "z": landmark.z,
                        "visibility": landmark.visibility if hasattr(landmark, 'visibility') else 1.0
                    })

                # Get handedness info
                hand_label = handedness.classification[0].label
                hand_score = handedness.classification[0].score

                hands_data.append({
                    "keypoints": keypoints,
                    "handedness": hand_label,
                    "score": hand_score
                })

        return {"hands": hands_data}

    except Exception as e:
        logger.error(f"Error processing frame: {str(e)}")
        return {"hands": [], "error": str(e)}


@app.get("/")
async def root():
    """Health check endpoint"""
    return {"status": "ok", "message": "Hand Tracking API is running"}


@app.get("/health")
async def health():
    """Detailed health check"""
    return {
        "status": "healthy",
        "mediapipe_version": mp.__version__,
        "hands_initialized": hands is not None
    }


@app.websocket("/ws/hand-tracking")
async def websocket_hand_tracking(websocket: WebSocket):
    """
    WebSocket endpoint for real-time hand tracking.
    Receives base64 encoded frames and returns hand landmarks.
    """
    await websocket.accept()
    logger.info("WebSocket connection established")

    try:
        while True:
            # Receive frame data
            data = await websocket.receive_text()

            # Process the frame
            result = process_frame(data)

            # Send back the results
            await websocket.send_json(result)

    except WebSocketDisconnect:
        logger.info("WebSocket disconnected")
    except Exception as e:
        logger.error(f"WebSocket error: {str(e)}")
        try:
            await websocket.close()
        except:
            pass


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, log_level="info")
