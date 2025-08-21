from rest_framework import viewsets
from .models import SensorData, BulbState,AuthEvent, AuthorizedKeypadCode, AuthorizedRFIDTag
from .serializers import SensorDataSerializer, BulbStateSerializer
from rest_framework.decorators import api_view
from rest_framework.response import Response
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
import json
# recognition/views.py
import base64
import numpy as np
import face_recognition
import cv2
from rest_framework.decorators import api_view
from rest_framework.response import Response
import os


class SensorDataViewSet(viewsets.ModelViewSet):
    queryset = SensorData.objects.all().order_by('-timestamp')
    serializer_class = SensorDataSerializer

class BulbStateViewSet(viewsets.ModelViewSet):
    queryset = BulbState.objects.all()
    serializer_class = BulbStateSerializer

@api_view(['POST'])
def toggle_bulb(request):
    bulb, _ = BulbState.objects.get_or_create(id=1)
    bulb.is_on = not bulb.is_on
    bulb.save()
    return Response({'status': 'bulb toggled', 'is_on': bulb.is_on})

@csrf_exempt
def check_auth(request):
    data = json.loads(request.body)
    auth_type = data.get("type")
    value = data.get("value")
    device_id = data.get("device_id")

    result = "DENIED"
    if auth_type == "keypad":
        if AuthorizedKeypadCode.objects.filter(code=value).exists():
            result = "GRANTED"
    elif auth_type == "rfid":
        value = value.strip().lower()
        if AuthorizedRFIDTag.objects.filter(tag_uid=value).exists():
            result = "GRANTED"

    AuthEvent.objects.create(type=auth_type, value=value, result=result, device_id=device_id)
    return JsonResponse({"status": result})

@api_view(['POST'])
def set_keypad_password(request):
    code = request.data.get("code")
    if code:
        AuthorizedKeypadCode.objects.all().delete()  # Optional: Allow only one code
        AuthorizedKeypadCode.objects.create(code=code)
        return Response({"status": "success", "message": "Password saved"})
    return Response({"status": "error", "message": "Missing code"}, status=400)

# Load known faces from folder
KNOWN_FACES_DIR = os.path.join(os.path.dirname(__file__), "known_faces")

def load_known_faces():
    known_encodings = []
    known_names = []

    for filename in os.listdir(KNOWN_FACES_DIR):
        if filename.endswith(".jpg") or filename.endswith(".png"):
            path = os.path.join(KNOWN_FACES_DIR, filename)
            image = face_recognition.load_image_file(path)
            encodings = face_recognition.face_encodings(image)
            if encodings:
                known_encodings.append(encodings[0])
                known_names.append(os.path.splitext(filename)[0])
    return known_encodings, known_names

known_encodings, known_names = load_known_faces()

@api_view(['POST'])
def recognize_face(request):
    base64_image = request.data.get('image')
    if not base64_image:
        return Response({'status': 'ERROR', 'message': 'No image provided'}, status=400)

    # Decode base64 image
    try:
        image_data = base64.b64decode(base64_image.split(',')[-1])
        np_arr = np.frombuffer(image_data, np.uint8)
        frame = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    except Exception as e:
        return Response({'status': 'ERROR', 'message': 'Invalid image'}, status=400)

    # Process the face
    face_locations = face_recognition.face_locations(frame)
    face_encodings = face_recognition.face_encodings(frame, face_locations)

    for face_encoding in face_encodings:
        matches = face_recognition.compare_faces(known_encodings, face_encoding, tolerance=0.5)
        if True in matches:
            matched_idx = matches.index(True)
            name = known_names[matched_idx]
            return Response({'status': 'GRANTED', 'name': name})
    
    return Response({'status': 'DENIED'})
