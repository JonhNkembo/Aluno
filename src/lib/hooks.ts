'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Subscreve alterações em tempo real (Supabase Realtime) e chama onChange (com debounce).
 * O RLS aplica-se: cada utilizador só recebe eventos das linhas que pode ver.
 * Devolve true quando a ligação está ativa.
 */
export function useRealtimeRefresh(
  supabase: SupabaseClient,
  channelName: string,
  tables: readonly string[],
  onChange: () => void
) {
  const [live, setLive] = useState(false);
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  });

  const key = tables.join(',');
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const trigger = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => cb.current(), 400);
    };

    let channel = supabase.channel(channelName);
    key.split(',').forEach((table) => {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, trigger);
    });
    channel.subscribe((status) => setLive(status === 'SUBSCRIBED'));

    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [supabase, channelName, key]);

  return live;
}

/**
 * Fecha a sessão por inatividade: avisa durante `warnMs` antes de terminar.
 * Protege computadores partilhados na escola.
 */
export function useIdleLogout(onTimeout: () => void, idleMs = 20 * 60_000, warnMs = 60_000) {
  const last = useRef(Date.now());
  const warning = useRef(false);
  const cb = useRef(onTimeout);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    cb.current = onTimeout;
  });

  useEffect(() => {
    const bump = () => {
      if (!warning.current) last.current = Date.now();
    };
    const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));

    const id = setInterval(() => {
      const idle = Date.now() - last.current;
      if (idle >= idleMs) {
        warning.current = true;
        const remaining = idleMs + warnMs - idle;
        setSecondsLeft(Math.max(0, Math.ceil(remaining / 1000)));
        if (remaining <= 0) {
          clearInterval(id);
          cb.current();
        }
      }
    }, 1000);

    return () => {
      clearInterval(id);
      events.forEach((e) => window.removeEventListener(e, bump));
    };
  }, [idleMs, warnMs]);

  const stay = useCallback(() => {
    warning.current = false;
    last.current = Date.now();
    setSecondsLeft(null);
  }, []);

  return { secondsLeft, stay };
}
