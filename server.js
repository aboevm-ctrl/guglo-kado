// --- Сервер для игры "Гуглохъадо" на WebSocket ---
const WebSocket = require('ws');

const wss = new WebSocket.Server({ port: process.env.PORT || 8080 });
const rooms = {};

console.log("Сервер запущен и готов принимать подключения...");

function broadcastToRoom(roomId, data, excludeId) {
    const room = rooms[roomId];
    if (!room) return;
    const message = JSON.stringify(data);
    const clients = [...Object.values(room.players), room.host];
    clients.forEach(client => {
        if (client && client.id !== excludeId && client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
}

wss.on('connection', (ws) => {
    ws.id = Math.random().toString(36).substr(2, 9);
    console.log(`Новый клиент подключился: ${ws.id}`);

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            const { type, payload } = data;
            const roomId = ws.roomId;

            if (type === 'createRoom') {
                const newRoomId = payload.roomId.toUpperCase();
                rooms[newRoomId] = { host: ws, players: {}, gameState: {} };
                ws.roomId = newRoomId;
                console.log(`Ведущий ${ws.id} создал комнату ${newRoomId}`);
                return;
            }
            
            if (type === 'joinRoom') {
                const { roomId, playerInfo } = payload;
                const targetRoomId = roomId.toUpperCase();
                if (rooms[targetRoomId]) {
                    ws.roomId = targetRoomId;
                    rooms[targetRoomId].players[ws.id] = ws;
                    broadcastToRoom(targetRoomId, { type: 'playerJoined', payload: playerInfo }, null);
                    console.log(`Игрок ${playerInfo.name} (${ws.id}) присоединился к комнате ${targetRoomId}`);
                } else {
                    ws.send(JSON.stringify({ type: 'error', payload: { message: 'Комната не найдена' } }));
                }
                return;
            }

            if (roomId && rooms[roomId]) {
                broadcastToRoom(roomId, data, ws.id);
            }

        } catch (error) {
            console.error("Ошибка обработки сообщения: ", error);
        }
    });

    ws.on('close', () => {
        console.log(`Клиент ${ws.id} отключился.`);
        const roomId = ws.roomId;
        if (roomId && rooms[roomId]) {
            if (rooms[roomId].host === ws) {
                console.log(`Ведущий покинул комнату ${roomId}. Комната закрывается.`);
                broadcastToRoom(roomId, { type: 'hostLeft' }, null);
                delete rooms[roomId];
            } else if (rooms[roomId].players[ws.id]) {
                delete rooms[roomId].players[ws.id];
                broadcastToRoom(roomId, { type: 'playerLeft', payload: { id: ws.id } }, null);
                console.log(`Игрок ${ws.id} покинул комнату ${roomId}`);
            }
        }
    });
});
