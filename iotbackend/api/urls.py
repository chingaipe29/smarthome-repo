from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import SensorDataViewSet, BulbStateViewSet, toggle_bulb
from . import views
from .views import recognize_face

router = DefaultRouter()
router.register(r'sensor-data', SensorDataViewSet)
router.register(r'bulb', BulbStateViewSet)

urlpatterns = [
    path('', include(router.urls)),
    path('toggle/', toggle_bulb),
    path('check-auth/', views.check_auth, name='check_auth'),
    path('set-keypad-password/', views.set_keypad_password),
     path('face-check/', recognize_face)
]
