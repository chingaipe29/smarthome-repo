# api/consumers.py
import json
from channels.generic.websocket import AsyncWebsocketConsumer

class SensorDataConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        await self.accept()

    async def disconnect(self, close_code):
        pass

    async def receive(self, text_data):
        data = json.loads(text_data)

        # Echo the data back or handle it as needed
        await self.send(text_data=json.dumps({
            'type': 'sensor_data',
            'payload': data
        }))
