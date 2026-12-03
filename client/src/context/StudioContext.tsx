import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  DEFAULT_APP_SETTINGS,
  type ConnectedDevice,
  type DisplaySettings,
  type NetworkInfo,
  type PublicAppSettings,
} from '../../../shared/types';
import { api, getStoredPin, setStoredPin } from '../lib/api';

interface StudioContextValue {
  socket: Socket | null;
  connected: boolean;
  serverTimeOffset: number;
  devices: ConnectedDevice[];
  settings: PublicAppSettings;
  networkInfo: NetworkInfo | null;
  pinRequired: boolean;
  setPinRequired: (v: boolean) => void;
  submitPin: (pin: string) => Promise<boolean>;
  updateDisplaySettings: (patch: Partial<DisplaySettings>) => void;
  refreshSettings: () => Promise<void>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [serverTimeOffset, setServerTimeOffset] = useState(0);
  const [devices, setDevices] = useState<ConnectedDevice[]>([]);
  const [settings, setSettings] = useState<PublicAppSettings>({
    display: DEFAULT_APP_SETTINGS.display,
    speakers: DEFAULT_APP_SETTINGS.speakers,
    pinEnabled: false,
    keyBindings: DEFAULT_APP_SETTINGS.keyBindings,
  });
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [pinRequired, setPinRequired] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  const syncClock = useCallback((sock: Socket) => {
    const t0 = Date.now();
    sock.emit('time:ping', t0, (res: { clientTime: number; serverTime: number }) => {
      const t1 = Date.now();
      const rtt = t1 - res.clientTime;
      const estimatedServerNow = res.serverTime + rtt / 2;
      setServerTimeOffset(estimatedServerNow - t1);
    });
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const s = await api.getSettings();
      setSettings(s);
    } catch {
      // ignore initial error
    }
  }, []);

  useEffect(() => {
    refreshSettings();
    api.getNetworkInfo().then(setNetworkInfo).catch(() => {});

    const sock = io(window.location.origin, {
      auth: { pin: getStoredPin() },
      reconnection: true,
      reconnectionDelay: 800,
    });
    socketRef.current = sock;
    setSocket(sock);

    sock.on('connect', () => {
      setConnected(true);
      syncClock(sock);
    });
    sock.on('disconnect', () => {
      setConnected(false);
    });
    sock.on('devices:list', (list: ConnectedDevice[]) => {
      setDevices(list);
    });
    sock.on('display:settings', (display: DisplaySettings) => {
      setSettings((prev) => ({ ...prev, display }));
    });
    sock.on('settings:updated', (next: PublicAppSettings) => {
      setSettings(next);
    });
    sock.on('auth:required', () => {
      setPinRequired(true);
    });

    const clockInterval = window.setInterval(() => {
      if (sock.connected) syncClock(sock);
    }, 15000);

    return () => {
      window.clearInterval(clockInterval);
      sock.disconnect();
    };
  }, [refreshSettings, syncClock]);

  const submitPin = useCallback(async (pin: string) => {
    const res = await api.verifyPin(pin);
    if (res.valid) {
      setStoredPin(pin);
      if (socketRef.current) {
        socketRef.current.auth = { pin };
      }
      setPinRequired(false);
      return true;
    }
    return false;
  }, []);

  const updateDisplaySettings = useCallback((patch: Partial<DisplaySettings>) => {
    setSettings((prev) => {
      const nextDisplay = { ...prev.display, ...patch };
      socketRef.current?.emit('display:updateSettings', {
        settings: nextDisplay,
        pin: getStoredPin(),
      });
      return { ...prev, display: nextDisplay };
    });
  }, []);

  return (
    <StudioContext.Provider
      value={{
        socket,
        connected,
        serverTimeOffset,
        devices,
        settings,
        networkInfo,
        pinRequired,
        setPinRequired,
        submitPin,
        updateDisplaySettings,
        refreshSettings,
      }}
    >
      {children}
    </StudioContext.Provider>
  );
};

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used inside StudioProvider');
  return ctx;
}
