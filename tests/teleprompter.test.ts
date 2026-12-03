import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { io as ioClient, type Socket } from 'socket.io-client';
import {
  countSpokenWords,
  extractCuesFromHtml,
  estimateRemainingSeconds,
  computeCurrentProgress,
} from '../shared/scriptUtils.js';
import { Storage } from '../server/storage.js';
import { importScriptBuffer, rtfToHtml } from '../server/importers.js';
import { htmlToDocxBuffer, htmlToPlainText } from '../server/exporters.js';
import { createTeleprompterServer } from '../server/index.js';
import type { PlaybackState, ScriptDocument } from '../shared/types.js';

describe('Script Utilities (Cues, Word Count, Timing & Scroll Math)', () => {
  it('extracts explicit cue spans and bracketed cues in order', () => {
    const html = `
      <p><span data-cue="true" data-cue-id="c1">[INTRO]</span></p>
      <p>Hello world</p>
      <p>[[CAMERA 2]]</p>
      <p>[CUE: OUTRO]</p>
    `;
    const cues = extractCuesFromHtml(html);
    expect(cues.map((c) => c.label)).toEqual(['INTRO', 'CAMERA 2', 'OUTRO']);
    expect(cues[0].id).toBe('c1');
  });

  it('excludes cue markers, speaker tags, and non-read stage notes from spoken word count', () => {
    const html = `
      <p><span data-cue="true" data-cue-id="c1">[INTRO]</span></p>
      <p><span data-speaker="true">ANCHOR 1:</span> Good evening everyone watching live tonight.</p>
      <p><span data-stage-note="true">[PAUSE 2s — GRAPHIC UP]</span></p>
      <p>Thank you [SLOW DOWN] very much.</p>
    `;
    // Spoken words: Good evening everyone watching live tonight Thank you very much = 10
    expect(countSpokenWords(html)).toBe(10);
  });

  it('estimates remaining reading time and deterministic scroll progress', () => {
    // 150 words at speed 3.0 (150 WPM) => 60s total; at 50% progress => 30s remaining
    expect(estimateRemainingSeconds(150, 0.5, 3.0)).toBe(30);

    const prog = computeCurrentProgress(
      {
        isPlaying: true,
        direction: 1,
        speed: 3.0,
        anchorProgress: 0,
        anchorServerTime: 1000,
        countdownUntil: null,
      },
      150,
      31000 // +30 seconds => 50% of 150-word script at 150 WPM
    );
    expect(prog).toBeCloseTo(0.5, 2);
  });
});

describe('File Importers & Exporters', () => {
  it('imports .txt, .md, and .rtf cleanly', async () => {
    const txt = await importScriptBuffer(Buffer.from('Line one\n\nLine two'), 'news.txt');
    expect(txt.title).toBe('news');
    expect(txt.contentHtml).toContain('<p>Line one</p>');
    expect(txt.contentHtml).toContain('<p>Line two</p>');

    const md = await importScriptBuffer(Buffer.from('# Heading\n\n**Bold** text'), 'show.md');
    expect(md.contentHtml).toContain('<h1>Heading</h1>');
    expect(md.contentHtml).toContain('<strong>Bold</strong>');

    const rtf = rtfToHtml('{\\rtf1\\ansi Hello \\b bold\\b0\\par Second line}');
    expect(rtf).toContain('<strong>bold</strong>');
    expect(rtf).toContain('Second line');
  });

  it('round-trips HTML -> .docx -> HTML and exports clean .txt', async () => {
    const html = '<p><strong>Good evening</strong> studio audience.</p><p>Welcome back!</p>';
    const docxBuf = await htmlToDocxBuffer('Test Broadcast', html);
    expect(docxBuf.length).toBeGreaterThan(500);

    const imported = await importScriptBuffer(docxBuf, 'Test_Broadcast.docx');
    expect(imported.contentHtml).toContain('Good evening');
    expect(imported.contentHtml).toContain('Welcome back!');

    const plain = htmlToPlainText(html);
    expect(plain).toContain('Good evening studio audience.');
    expect(plain).toContain('Welcome back!');
  });
});

describe('Storage Layer & Real-Time Multi-Device Socket.IO Sync', () => {
  let tmpDir: string;
  let serverObj: ReturnType<typeof createTeleprompterServer>;
  let baseUrl: string;
  const openSockets: Socket[] = [];

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teleprompter-test-'));
    serverObj = createTeleprompterServer({ dataDir: tmpDir, port: 0 });
    await new Promise<void>((resolve) => {
      serverObj.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = serverObj.httpServer.address();
    const port = typeof addr === 'object' && addr ? addr.port : 3000;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    for (const s of openSockets) s.disconnect();
    openSockets.length = 0;
    await new Promise<void>((resolve) => serverObj.io.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('seeds sample script, supports CRUD, and enforces PIN when enabled', () => {
    const storage = new Storage(tmpDir);
    const list = storage.listScripts();
    expect(list.length).toBeGreaterThanOrEqual(1);

    const created = storage.createScript('Weather Segment', '<p>Sunny skies ahead.</p>');
    expect(storage.getScript(created.id)?.title).toBe('Weather Segment');

    storage.updateSettings({ pinEnabled: true, pinCode: '4321' });
    expect(storage.verifyPin('9999')).toBe(false);
    expect(storage.verifyPin('4321')).toBe(true);
  });

  it('syncs playback, live script edits, and PIN lock across Operator, Display, and Remote', async () => {
    const scripts = serverObj.storage.listScripts();
    const scriptId = scripts[0].id;

    const connectClient = (pin?: string) =>
      new Promise<Socket>((resolve) => {
        const s = ioClient(baseUrl, { auth: { pin }, forceNew: true });
        openSockets.push(s);
        s.on('connect', () => resolve(s));
      });

    const operator = await connectClient();
    const display = await connectClient();
    const remote = await connectClient();

    await new Promise<void>((resolve) => {
      operator.emit('session:join', { scriptId, role: 'operator' }, () => resolve());
    });
    await new Promise<void>((resolve) => {
      display.emit('session:join', { scriptId, role: 'display', mirrorH: true }, () => resolve());
    });
    await new Promise<void>((resolve) => {
      remote.emit('session:join', { scriptId, role: 'remote' }, () => resolve());
    });

    // Remote sends PLAY -> Display receives playback:state with isPlaying=true
    const playbackPromise = new Promise<PlaybackState>((resolve) => {
      display.once('playback:state', resolve);
    });
    remote.emit('playback:command', { scriptId, action: 'play' });
    const state = await playbackPromise;
    expect(state.isPlaying).toBe(true);

    // Operator live-edits script -> Display receives script:updated
    const editPromise = new Promise<ScriptDocument>((resolve) => {
      display.once('script:updated', resolve);
    });
    operator.emit('script:liveUpdate', {
      scriptId,
      contentHtml: '<p>Updated live on air!</p>',
    });
    const updatedDoc = await editPromise;
    expect(updatedDoc.contentHtml).toContain('Updated live on air!');

    // Enable PIN -> unauthorized remote join is rejected with PIN_REQUIRED
    serverObj.storage.updateSettings({ pinEnabled: true, pinCode: '7777' });
    const badRemote = await connectClient('0000');
    const joinRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      badRemote.emit('session:join', { scriptId, role: 'remote', pin: '0000' }, resolve);
    });
    expect(joinRes.ok).toBe(false);
    expect(joinRes.error).toBe('PIN_REQUIRED');
  });
});
