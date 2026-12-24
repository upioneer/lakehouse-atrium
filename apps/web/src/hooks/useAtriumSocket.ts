import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AtriumSnapshot,
  HorizonConfig,
  SimulatePresetName,
  UpdateApiIntegrationsInput,
  UpdateSettingsInput,
  UpsertProfileInput,
  UpsertSecurityCameraInput
} from '@lakehouse/core';

export interface BurnInShiftState {
  dx: number;
  dy: number;
  cyclePct: number;
}

function computeBurnInShift(nowMs: number): BurnInShiftState {
  const periodMs = 720_000; // 12 minutes
  const phase = (nowMs % periodMs) / periodMs;
  const angle = phase * Math.PI * 2;
  return {
    dx: Number((Math.sin(angle) * 2).toFixed(2)),
    dy: Number((Math.sin(angle * 2) * 1.6).toFixed(2)),
    cyclePct: Math.round(phase * 100)
  };
}

export function useAtriumSocket() {
  const [snapshot, setSnapshot] = useState<AtriumSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [burnIn, setBurnIn] = useState<BurnInShiftState>(() =>
    computeBurnInShift(Date.now())
  );

  const retryRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let active = true;

    const fetchInitial = async () => {
      try {
        const res = await fetch('/api/state');
        if (res.ok && active) {
          const data = (await res.json()) as AtriumSnapshot;
          setSnapshot(data);
        }
      } catch {
        // WebSocket reconnect will populate state when server comes up.
      }
    };

    const connect = () => {
      if (!active) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws/display`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!active) return;
        retryRef.current = 0;
        setConnected(true);
      };

      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            payload?: AtriumSnapshot;
          };
          if (msg.type === 'snapshot' && msg.payload) {
            setSnapshot(msg.payload);
          }
        } catch {
          // Ignore malformed payloads
        }
      };

      ws.onclose = () => {
        if (!active) return;
        setConnected(false);
        const delay = Math.min(8000, 600 * 2 ** retryRef.current);
        retryRef.current += 1;
        timerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    void fetchInitial();
    connect();

    const burnInHandle = window.setInterval(() => {
      setBurnIn(computeBurnInShift(Date.now()));
    }, 3000);

    return () => {
      active = false;
      window.clearInterval(burnInHandle);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const invokeCapability = useCallback(
    async (
      id: string,
      payload: Record<string, unknown> = {},
      surface = 'dev-drawer'
    ) => {
      const res = await fetch(`/api/capabilities/${id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Atrium-Surface': surface
        },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        throw new Error(`Capability '${id}' failed with HTTP ${res.status}`);
      }
      const data = (await res.json()) as { snapshot?: AtriumSnapshot };
      if (data.snapshot) {
        setSnapshot(data.snapshot);
      }
      return data;
    },
    []
  );

  const applyPreset = useCallback(async (preset: SimulatePresetName) => {
    const res = await fetch('/api/sim/preset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preset })
    });
    if (!res.ok) {
      throw new Error(`Preset '${preset}' failed with HTTP ${res.status}`);
    }
    const data = (await res.json()) as { snapshot?: AtriumSnapshot };
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
    return data;
  }, []);

  const uploadHorizon = useCallback(
    async (horizon: Omit<HorizonConfig, 'updatedAt'>) => {
      const res = await fetch('/api/horizon/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(horizon)
      });
      if (!res.ok) {
        throw new Error(`Horizon upload failed with HTTP ${res.status}`);
      }
      const data = (await res.json()) as { snapshot?: AtriumSnapshot };
      if (data.snapshot) {
        setSnapshot(data.snapshot);
      }
      return data;
    },
    []
  );

  const updateSettings = useCallback(async (patch: UpdateSettingsInput) => {
    const res = await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    if (!res.ok) {
      throw new Error(`Settings update failed with HTTP ${res.status}`);
    }
    const data = (await res.json()) as { snapshot?: AtriumSnapshot };
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
    return data;
  }, []);

  const updateIntegrations = useCallback(
    async (patch: UpdateApiIntegrationsInput) => {
      const res = await fetch('/api/integrations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      if (!res.ok) {
        throw new Error(`Integrations update failed with HTTP ${res.status}`);
      }
      const data = (await res.json()) as { snapshot?: AtriumSnapshot };
      if (data.snapshot) {
        setSnapshot(data.snapshot);
      }
      return data;
    },
    []
  );

  const upsertProfile = useCallback(
    async (id: string, payload: UpsertProfileInput) => {
      const res = await fetch(`/api/profiles/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        throw new Error(`Profile save failed with HTTP ${res.status}`);
      }
      const data = (await res.json()) as { snapshot?: AtriumSnapshot };
      if (data.snapshot) {
        setSnapshot(data.snapshot);
      }
      return data;
    },
    []
  );

  const upsertCamera = useCallback(
    async (id: string, payload: UpsertSecurityCameraInput) => {
      const res = await fetch(`/api/cameras/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        throw new Error(`Camera save failed with HTTP ${res.status}`);
      }
      const data = (await res.json()) as { snapshot?: AtriumSnapshot };
      if (data.snapshot) {
        setSnapshot(data.snapshot);
      }
      return data;
    },
    []
  );

  const deleteCamera = useCallback(async (id: string) => {
    const res = await fetch(`/api/cameras/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      throw new Error(`Camera delete failed with HTTP ${res.status}`);
    }
    const data = (await res.json()) as { snapshot?: AtriumSnapshot };
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
    return data;
  }, []);

  const deleteProfile = useCallback(async (id: string) => {
    const res = await fetch(`/api/profiles/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      throw new Error(`Profile delete failed with HTTP ${res.status}`);
    }
    const data = (await res.json()) as { snapshot?: AtriumSnapshot };
    if (data.snapshot) {
      setSnapshot(data.snapshot);
    }
    return data;
  }, []);

  return {
    snapshot,
    connected,
    burnIn,
    invokeCapability,
    applyPreset,
    uploadHorizon,
    updateSettings,
    updateIntegrations,
    upsertCamera,
    deleteCamera,
    upsertProfile,
    deleteProfile
  };
}
