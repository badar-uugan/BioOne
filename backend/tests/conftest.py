from app.config import settings

# LFW web photos are not webcam frames, so the face liveness check is off for the suite (module fixtures enroll
# faces before any function fixture runs). The liveness tests in test_face.py switch it back on with monkeypatch.
settings.face_liveness_threshold = 0.0
