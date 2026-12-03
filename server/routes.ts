import express from 'express';
import multer from 'multer';
import os from 'os';
import type { Server as SocketIOServer } from 'socket.io';
import type { Storage } from './storage.js';
import { importScriptBuffer } from './importers.js';
import { htmlToDocxBuffer, htmlToPlainText } from './exporters.js';
import type { NetworkInfo } from '../shared/types.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
});

export function getLanAddresses(): string[] {
  const nets = os.networkInterfaces();
  const addresses: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return addresses;
}

export function createApiRouter(storage: Storage, io: SocketIOServer, port: number) {
  const router = express.Router();

  const requirePin: express.RequestHandler = (req, res, next) => {
    const pin = (req.headers['x-studio-pin'] as string | undefined) ?? undefined;
    if (!storage.verifyPin(pin)) {
      res.status(401).json({ error: 'PIN_REQUIRED' });
      return;
    }
    next();
  };

  // Network info for QR pairing
  router.get('/network-info', (_req, res) => {
    const addresses = getLanAddresses();
    const primaryHost = addresses[0] ?? 'localhost';
    const info: NetworkInfo = {
      port,
      addresses,
      primaryUrl: `http://${primaryHost}:${port}`,
    };
    res.json(info);
  });

  // Auth / PIN verification
  router.post('/auth/verify-pin', (req, res) => {
    const { pin } = req.body as { pin?: string };
    const valid = storage.verifyPin(pin);
    res.json({ valid });
  });

  // ---------- SCRIPTS ----------

  router.get('/scripts', (_req, res) => {
    res.json(storage.listScripts());
  });

  router.get('/scripts/:id', (req, res) => {
    const doc = storage.getScript(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Script not found' });
      return;
    }
    res.json(doc);
  });

  router.post('/scripts', requirePin, (req, res) => {
    const { title, contentHtml } = req.body as { title?: string; contentHtml?: string };
    const doc = storage.createScript(title ?? 'Untitled Script', contentHtml ?? '<p></p>');
    io.emit('scripts:listChanged');
    res.status(201).json(doc);
  });

  router.put('/scripts/:id', requirePin, (req, res) => {
    const { title, contentHtml } = req.body as { title?: string; contentHtml?: string };
    const updated = storage.updateScript(String(req.params.id), { title, contentHtml });
    if (!updated) {
      res.status(404).json({ error: 'Script not found' });
      return;
    }
    io.to(`script:${updated.id}`).emit('script:updated', updated);
    io.emit('scripts:listChanged');
    res.json(updated);
  });

  router.delete('/scripts/:id', requirePin, (req, res) => {
    const ok = storage.deleteScript(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Script not found' });
      return;
    }
    io.emit('scripts:listChanged');
    io.emit('rundowns:listChanged');
    res.json({ ok: true });
  });

  // Import (.docx, .txt, .md, .pdf, .rtf)
  router.post('/scripts/import', requirePin, upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'No file uploaded' });
        return;
      }
      const { title, contentHtml } = await importScriptBuffer(
        req.file.buffer,
        req.file.originalname
      );
      const doc = storage.createScript(title, contentHtml);
      io.emit('scripts:listChanged');
      res.status(201).json(doc);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Import failed';
      res.status(400).json({ error: message });
    }
  });

  // Export (.txt or .docx)
  router.get('/scripts/:id/export', async (req, res) => {
    const doc = storage.getScript(req.params.id);
    if (!doc) {
      res.status(404).json({ error: 'Script not found' });
      return;
    }
    const format = String(req.query.format || 'txt').toLowerCase();
    const safeName = doc.title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'script';

    if (format === 'docx') {
      const buffer = await htmlToDocxBuffer(doc.title, doc.contentHtml);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.docx"`);
      res.send(buffer);
      return;
    }

    const txt = `${doc.title}\n${'='.repeat(doc.title.length)}\n\n${htmlToPlainText(doc.contentHtml)}\n`;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.txt"`);
    res.send(txt);
  });

  // ---------- RUNDOWNS ----------

  router.get('/rundowns', (_req, res) => {
    res.json(storage.listRundowns());
  });

  router.post('/rundowns', requirePin, (req, res) => {
    const { title, scriptIds } = req.body as { title?: string; scriptIds?: string[] };
    const rundown = storage.createRundown(title ?? 'New Rundown', scriptIds ?? []);
    io.emit('rundowns:listChanged');
    res.status(201).json(rundown);
  });

  router.put('/rundowns/:id', requirePin, (req, res) => {
    const { title, scriptIds } = req.body as { title?: string; scriptIds?: string[] };
    const updated = storage.updateRundown(String(req.params.id), { title, scriptIds });
    if (!updated) {
      res.status(404).json({ error: 'Rundown not found' });
      return;
    }
    io.emit('rundowns:listChanged');
    res.json(updated);
  });

  router.delete('/rundowns/:id', requirePin, (req, res) => {
    const ok = storage.deleteRundown(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Rundown not found' });
      return;
    }
    io.emit('rundowns:listChanged');
    res.json({ ok: true });
  });

  // ---------- SETTINGS ----------

  router.get('/settings', (_req, res) => {
    res.json(storage.getPublicSettings());
  });

  router.put('/settings', requirePin, (req, res) => {
    const updated = storage.updateSettings(req.body);
    io.emit('display:settings', updated.display);
    io.emit('settings:updated', storage.getPublicSettings());
    res.json(storage.getPublicSettings());
  });

  return router;
}
