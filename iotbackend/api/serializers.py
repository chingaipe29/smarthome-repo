from rest_framework import serializers
from .models import SensorData, BulbState

class SensorDataSerializer(serializers.ModelSerializer):
    class Meta:
        model = SensorData
        fields = '__all__'

class BulbStateSerializer(serializers.ModelSerializer):
    class Meta:
        model = BulbState
        fields = '__all__'
