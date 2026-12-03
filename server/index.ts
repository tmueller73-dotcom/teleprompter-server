import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { Storage } from './storage.js';
import { createApiRouter, getLanAddresses } from './routes.js';
import { setupSocketServer } from './socket.js';

export function createTeleprompterServer(options?: { dataDir?: string; port?: number }) {
  const port = options?.port ?? Number(process.env.PORT || 3000);
  const app = express();
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] },
  });

  const storage = new Storage(options?.dataDir);

  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  app.use('/api', createApiRouter(storage, io, port));

  const socketController = setupSocketServer(io, storage);

  // Serve built frontend in production
  const clientDist = path.resolve(process.cwd(), 'dist', 'client');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return { app, httpServer, io, storage, socketController, port };
}

// Start server when run directly
const isMain =
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isMain) {
  const { httpServer, port } = createTeleprompterServer();
  httpServer.listen(port, '0.0.0.0', () => {
    const ips = getLanAddresses();
    console.log('\n================================================');
    console.log('  STUDIO TELEPROMPTER SERVER RUNNING');
    console.log('================================================');
    console.log(`  Local PC:   http://localhost:${port}`);
    if (ips.length > 0) {
      for (const ip of ips) {
        console.log(`  LAN / iPad: http://${ip}:${port}`);
      }
    } else {
      console.log('  LAN / iPad: (No active LAN IPv4 address found)');
    }
    console.log('================================================\n');
  });
}
