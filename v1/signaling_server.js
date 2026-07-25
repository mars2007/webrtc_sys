// signaling_server.js
// 自前でシグナリングサーバを立てる場合のサンプル(Node.js + wsライブラリ)
//
// 使い方:
//   1. Node.js をインストール (https://nodejs.org/)
//   2. このファイルと同じフォルダで以下を実行:
//        npm init -y
//        npm install ws
//   3. サーバ起動:
//        node signaling_server.js
//   4. webrtc_client_custom.html をブラウザで開き、
//      "サーバのURL" 欄に ws://<サーバのIPまたはホスト名>:8080 を入力
//
// 同じ「ルーム名」を指定した2台の端末同士だけを繋ぐ、シンプルな2人用シグナリングです。
// 本番運用する場合は wss:// (TLS) 化や認証の追加を検討してください。

const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const wss = new WebSocketServer({ port: PORT });

// room名 -> Set<WebSocket>
const rooms = new Map();

wss.on('connection', (ws) => {
  let joinedRoom = null;

  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(data);
    } catch (e) {
      return;
    }

    if (msg.type === 'join') {
      joinedRoom = msg.room;
      if (!rooms.has(joinedRoom)) {
        rooms.set(joinedRoom, new Set());
      }
      const peers = rooms.get(joinedRoom);

      if (peers.size >= 2) {
        ws.send(JSON.stringify({ type: 'full' }));
        return;
      }

      peers.add(ws);
      console.log(`[join] room=${joinedRoom} members=${peers.size}`);

      // 2人目が入室したら両者に「相手が揃った」ことを通知
      if (peers.size === 2) {
        for (const peer of peers) {
          peer.send(JSON.stringify({ type: 'ready' }));
        }
      }
      return;
    }

    // offer / answer / candidate は同じルームの「もう一方」だけへ中継する
    if (['offer', 'answer', 'candidate'].includes(msg.type)) {
      const peers = rooms.get(joinedRoom);
      if (!peers) return;
      for (const peer of peers) {
        if (peer !== ws && peer.readyState === peer.OPEN) {
          peer.send(JSON.stringify(msg));
        }
      }
    }
  });

  ws.on('close', () => {
    if (joinedRoom && rooms.has(joinedRoom)) {
      const peers = rooms.get(joinedRoom);
      peers.delete(ws);
      if (peers.size === 0) {
        rooms.delete(joinedRoom);
      } else {
        for (const peer of peers) {
          peer.send(JSON.stringify({ type: 'peer-left' }));
        }
      }
      console.log(`[leave] room=${joinedRoom}`);
    }
  });
});

console.log(`シグナリングサーバ起動: ws://localhost:${PORT}`);
