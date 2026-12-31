import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, Socket } from 'socket.io-client';
import { ENV } from '../config/env';
import { useAuth } from '../context/AuthContext';
import type { ViolationRecord } from '../types/api';

export function useViolationsSocket() {
  const queryClient = useQueryClient();
  const { token } = useAuth();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<ViolationRecord | null>(null);

  useEffect(() => {
    const base = ENV.wsUrl ? `${ENV.wsUrl}/ws` : '/ws';
    const socket: Socket = io(base, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      auth: token ? { token } : undefined,
      reconnectionAttempts: 10,
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));

    socket.on('violation.created', (payload: ViolationRecord) => {
      setLastEvent(payload);
      queryClient.invalidateQueries({ queryKey: ['violations'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    });

    socket.on('violation.updated', (payload: ViolationRecord) => {
      setLastEvent(payload);
      queryClient.invalidateQueries({ queryKey: ['violations'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    });

    return () => {
      socket.disconnect();
    };
  }, [queryClient, token]);

  return { connected, lastEvent };
}
