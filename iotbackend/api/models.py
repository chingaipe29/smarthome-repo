from django.db import models

# Create your models here.
from django.db import models

class SensorData(models.Model):
    temperature = models.FloatField()
    humidity = models.FloatField()
    timestamp = models.DateTimeField(auto_now_add=True)

class BulbState(models.Model):
    is_on = models.BooleanField(default=False)

class AuthEvent(models.Model):
    AUTH_TYPES = [('rfid', 'RFID'), ('keypad', 'Keypad')]
    type = models.CharField(max_length=10, choices=AUTH_TYPES)
    value = models.CharField(max_length=100)
    result = models.CharField(max_length=10)  # e.g., GRANTED / DENIED / SCANNED
    device_id = models.CharField(max_length=50)
    timestamp = models.DateTimeField(auto_now_add=True)

class AuthorizedKeypadCode(models.Model):
    code = models.CharField(max_length=20)

class AuthorizedRFIDTag(models.Model):
    tag_uid = models.CharField(max_length=50)