import fs from 'node:fs';
import { Server, WebSocketTransport } from 'colyseus';
import express from 'express';
import { loadConfig } from './platform/config';
import { cryptoRandom } from './platform/crypto-random';
import { ROOM_NAME } from './table-room/messages';
import { createTableRoom } from './table-room/table-room';

const config = loadConfig(process.env);

const server = new Server({
  transport: new WebSocketTransport({ maxPayload: config.MAX_MESSAGE_BYTES }),
  express: (app) => {
    app.get('/health', (_req, res) => res.json({ status: 'ok' }));
    if (fs.existsSync(config.CLIENT_DIST)) app.use(express.static(config.CLIENT_DIST));
  },
});
server.define(ROOM_NAME, createTableRoom({ random: cryptoRandom, reconnectSeconds: config.RECONNECT_SECONDS }));

await server.listen(config.PORT);
console.log(`Tabletop server listening on port ${config.PORT}`);
