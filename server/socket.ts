import type { Server, Socket } from 'socket.io';
import type {
  ConnectedDevice,
  DeviceRole,
  DisplaySettings,
  PlaybackState,
} from '../shared/types.js';
import { computeCurrentProgress, computeElapsedMs } from '../shared/scriptUtils.js';
import type { Storage } from './storage.js';

export function setupSocketServer(io: Server, storage: Storage) {
  const devices = new Map<string, ConnectedDevice>();
  const playbackStates = new Map<string, PlaybackState>();

  function getOrCreatePlayback(scriptId: string): PlaybackState {
    let state = playbackStates.get(scriptId);
    if (!state) {
      state = {
        scriptId,
        rundownId: null,
        isPlaying: false,
        direction: 1,
        speed: 3.0,
        anchorProgress: 0,
        anchorServerTime: Date.now(),
        countdownUntil: null,
        elapsedBaseMs: 0,
        elapsedStartServerTime: null,
      };
      playbackStates.set(scriptId, state);
    }
    return state;
  }

  function getWordCount(scriptId: string): number {
    return storage.getScript(scriptId)?.wordCount ?? 100;
  }

  function snapshotPlayback(state: PlaybackState): PlaybackState {
    const now = Date.now();
    const wordCount = getWordCount(state.scriptId);
    const currentProg = computeCurrentProgress(state, wordCount, now);
    const currentElapsed = computeElapsedMs(state, now);
    return {
      ...state,
      anchorProgress: currentProg,
      anchorServerTime: now,
      elapsedBaseMs: currentElapsed,
      elapsedStartServerTime: state.isPlaying ? now : null,
      countdownUntil:
        state.countdownUntil && state.countdownUntil > now ? state.countdownUntil : null,
    };
  }

  function broadcastDevices() {
    io.emit('devices:list', Array.from(devices.values()));
  }

  function isAuthorized(socket: Socket, pin?: string): boolean {
    const provided = pin ?? (socket.handshake.auth?.pin as string | undefined);
    return storage.verifyPin(provided);
  }

  io.on('connection', (socket) => {
    // Clock synchronization ping
    socket.on('time:ping', (clientTime: number, cb?: (res: { clientTime: number; serverTime: number }) => void) => {
      if (typeof cb === 'function') {
        cb({ clientTime, serverTime: Date.now() });
      }
    });

    // Join a script session with a role
    socket.on(
      'session:join',
      (
        payload: {
          scriptId: string;
          role: DeviceRole;
          name?: string;
          mirrorH?: boolean;
          mirrorV?: boolean;
          touchLocked?: boolean;
          pin?: string;
        },
        cb?: (res: {
          ok: boolean;
          error?: string;
          playback?: PlaybackState;
          displaySettings?: DisplaySettings;
          devices?: ConnectedDevice[];
        }) => void
      ) => {
        const { scriptId, role } = payload;

        // If PIN is enabled, controllers (operator/remote) must be authorized
        if (role !== 'display' && !isAuthorized(socket, payload.pin)) {
          if (typeof cb === 'function') {
            cb({ ok: false, error: 'PIN_REQUIRED' });
          }
          return;
        }

        // Leave previous script rooms
        for (const room of socket.rooms) {
          if (room.startsWith('script:')) {
            socket.leave(room);
          }
        }

        socket.join(`script:${scriptId}`);

        const device: ConnectedDevice = {
          socketId: socket.id,
          name:
            payload.name?.trim() ||
            (role === 'operator'
              ? 'Operator PC'
              : role === 'display'
                ? 'Prompter Display'
                : 'Handheld Remote'),
          role,
          scriptId,
          mirrorH: Boolean(payload.mirrorH),
          mirrorV: Boolean(payload.mirrorV),
          touchLocked: Boolean(payload.touchLocked),
          connectedAt: new Date().toISOString(),
        };
        devices.set(socket.id, device);
        broadcastDevices();

        const playback = snapshotPlayback(getOrCreatePlayback(scriptId));
        playbackStates.set(scriptId, playback);

        if (typeof cb === 'function') {
          cb({
            ok: true,
            playback,
            displaySettings: storage.getPublicSettings().display,
            devices: Array.from(devices.values()),
          });
        }
      }
    );

    // Update own device status (e.g. local mirror/lock toggle on iPad)
    socket.on(
      'device:status',
      (patch: { name?: string; mirrorH?: boolean; mirrorV?: boolean; touchLocked?: boolean }) => {
        const dev = devices.get(socket.id);
        if (!dev) return;
        Object.assign(dev, patch);
        broadcastDevices();
      }
    );

    // Operator remotely toggles a Display device's mirror or touch lock
    socket.on(
      'device:remoteCommand',
      (payload: {
        targetSocketId: string;
        mirrorH?: boolean;
        mirrorV?: boolean;
        touchLocked?: boolean;
        pin?: string;
      }) => {
        if (!isAuthorized(socket, payload.pin)) {
          socket.emit('auth:required');
          return;
        }
        const target = devices.get(payload.targetSocketId);
        if (!target) return;
        if (payload.mirrorH !== undefined) target.mirrorH = payload.mirrorH;
        if (payload.mirrorV !== undefined) target.mirrorV = payload.mirrorV;
        if (payload.touchLocked !== undefined) target.touchLocked = payload.touchLocked;
        io.to(payload.targetSocketId).emit('device:applyCommand', {
          mirrorH: target.mirrorH,
          mirrorV: target.mirrorV,
          touchLocked: target.touchLocked,
        });
        broadcastDevices();
      }
    );

    // Playback mutations (Operator or Handheld Remote)
    socket.on(
      'playback:command',
      (payload: {
        scriptId: string;
        action:
          | 'play'
          | 'pause'
          | 'toggle'
          | 'speed'
          | 'direction'
          | 'seek'
          | 'nudge'
          | 'reset'
          | 'countdown'
          | 'jumpCue';
        speed?: number;
        direction?: 1 | -1;
        progress?: number;
        delta?: number;
        cueId?: string;
        rundownId?: string | null;
        pin?: string;
      }) => {
        if (!isAuthorized(socket, payload.pin)) {
          socket.emit('auth:required');
          return;
        }

        const { scriptId, action } = payload;
        let state = snapshotPlayback(getOrCreatePlayback(scriptId));
        const now = Date.now();

        if (payload.rundownId !== undefined) {
          state.rundownId = payload.rundownId;
        }

        switch (action) {
          case 'play':
            state.isPlaying = true;
            state.anchorServerTime = now;
            state.elapsedStartServerTime = now;
            state.countdownUntil = null;
            break;
          case 'pause':
            state.isPlaying = false;
            state.elapsedStartServerTime = null;
            state.countdownUntil = null;
            break;
          case 'toggle':
            if (state.isPlaying) {
              state.isPlaying = false;
              state.elapsedStartServerTime = null;
              state.countdownUntil = null;
            } else {
              state.isPlaying = true;
              state.anchorServerTime = now;
              state.elapsedStartServerTime = now;
              state.countdownUntil = null;
            }
            break;
          case 'speed':
            if (typeof payload.speed === 'number') {
              state.speed = Math.min(12, Math.max(0.25, Math.round(payload.speed * 100) / 100));
            }
            break;
          case 'direction':
            state.direction = payload.direction ?? (state.direction === 1 ? -1 : 1);
            break;
          case 'seek':
            if (typeof payload.progress === 'number') {
              state.anchorProgress = Math.min(1, Math.max(0, payload.progress));
              state.anchorServerTime = now;
            }
            break;
          case 'nudge':
            if (typeof payload.delta === 'number') {
              state.anchorProgress = Math.min(1, Math.max(0, state.anchorProgress + payload.delta));
              state.anchorServerTime = now;
            }
            break;
          case 'reset':
            state.isPlaying = false;
            state.anchorProgress = 0;
            state.anchorServerTime = now;
            state.countdownUntil = null;
            state.elapsedBaseMs = 0;
            state.elapsedStartServerTime = null;
            state.direction = 1;
            break;
          case 'countdown':
            state.isPlaying = true;
            state.direction = 1;
            state.countdownUntil = now + 3000;
            state.anchorServerTime = now + 3000;
            state.elapsedStartServerTime = now + 3000;
            break;
          case 'jumpCue':
            if (payload.cueId) {
              const doc = storage.getScript(scriptId);
              const cue = doc?.cues.find((c) => c.id === payload.cueId);
              if (cue) {
                state.anchorProgress = cue.positionHint;
                state.anchorServerTime = now;
              }
              // Emit explicit cue jump so displays with DOM element can scroll directly to exact element!
              io.to(`script:${scriptId}`).emit('playback:jumpCue', {
                scriptId,
                cueId: payload.cueId,
              });
            }
            break;
        }

        playbackStates.set(scriptId, state);
        io.to(`script:${scriptId}`).emit('playback:state', state);
      }
    );

    // Live script editing while prompting
    socket.on(
      'script:liveUpdate',
      (payload: { scriptId: string; title?: string; contentHtml: string; pin?: string }) => {
        if (!isAuthorized(socket, payload.pin)) {
          socket.emit('auth:required');
          return;
        }
        const updated = storage.updateScript(payload.scriptId, {
          title: payload.title,
          contentHtml: payload.contentHtml,
        });
        if (!updated) return;
        socket.to(`script:${payload.scriptId}`).emit('script:updated', updated);
        io.emit('scripts:listChanged');
      }
    );

    // Synced display settings update (typography, theme, eye-line)
    socket.on(
      'display:updateSettings',
      (payload: { settings: Partial<DisplaySettings>; pin?: string }) => {
        if (!isAuthorized(socket, payload.pin)) {
          socket.emit('auth:required');
          return;
        }
        const saved = storage.updateSettings({ display: payload.settings as DisplaySettings });
        io.emit('display:settings', saved.display);
      }
    );

    // Switch all connected devices on a script room to another script (e.g. Rundown Next/Prev)
    socket.on(
      'rundown:switchScript',
      (payload: { fromScriptId: string; toScriptId: string; rundownId?: string; pin?: string }) => {
        if (!isAuthorized(socket, payload.pin)) {
          socket.emit('auth:required');
          return;
        }
        io.to(`script:${payload.fromScriptId}`).emit('session:redirectScript', {
          toScriptId: payload.toScriptId,
          rundownId: payload.rundownId ?? null,
        });
      }
    );

    socket.on('disconnect', () => {
      if (devices.delete(socket.id)) {
        broadcastDevices();
      }
    });
  });

  return {
    getPlaybackState: (scriptId: string) => snapshotPlayback(getOrCreatePlayback(scriptId)),
    getDevices: () => Array.from(devices.values()),
  };
}
