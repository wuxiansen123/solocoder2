from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Depends
import json
from ..auth import get_current_user
from ..asr_service import get_asr_provider

router = APIRouter()


class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[str, WebSocket] = {}

    async def connect(self, websocket: WebSocket, user_id: str):
        await websocket.accept()
        self.active_connections[user_id] = websocket

    def disconnect(self, user_id: str):
        if user_id in self.active_connections:
            del self.active_connections[user_id]

    async def send_message(self, user_id: str, message: dict):
        if user_id in self.active_connections:
            await self.active_connections[user_id].send_text(json.dumps(message, ensure_ascii=False))


manager = ConnectionManager()


@router.websocket("/ws/audio/{user_id}")
async def websocket_audio_endpoint(websocket: WebSocket, user_id: str):
    await manager.connect(websocket, user_id)
    
    audio_buffer = b""
    asr_provider = get_asr_provider()
    
    try:
        while True:
            data = await websocket.receive()
            
            if "bytes" in data:
                audio_buffer += data["bytes"]
                
                if len(audio_buffer) >= 32000:
                    transcript = await asr_provider.transcribe(audio_buffer)
                    
                    if transcript:
                        await manager.send_message(user_id, {
                            "type": "transcript",
                            "content": transcript
                        })
                    
                    audio_buffer = b""
            
            elif "text" in data:
                message = json.loads(data["text"])
                
                if message.get("type") == "stop":
                    if audio_buffer:
                        transcript = await asr_provider.transcribe(audio_buffer)
                        
                        await manager.send_message(user_id, {
                            "type": "final_transcript",
                            "content": transcript
                        })
                    
                    break
    
    except WebSocketDisconnect:
        manager.disconnect(user_id)
    except Exception as e:
        print(f"WebSocket error: {e}")
        manager.disconnect(user_id)
