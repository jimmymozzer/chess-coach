import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './config';
import type { Area, Feel, Log, MenuItem, NewLog, PrevWeek } from './types';
import { weekStart } from './week';

export type SyncStatus = 'needcode' | 'checking' | 'live' | 'offline';

const CODE_KEY = 'chess-coach-code';
const POLL_MS = 15000;
const WRONG_CODE = "That code didn't match.";
export const SAVE_FAILED = "That didn't save. Check your connection and try again.";
export const REMOVE_FAILED = "That didn't come off. Check your connection and try again.";

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });

function lsGet(k: string): string | null {
  try { return localStorage.getItem(k); } catch { return null; }
}
function lsSet(k: string, v: string | null) {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* storage unavailable */ }
}

const isBadCode = (e: unknown) => String((e as { message?: unknown })?.message ?? '').includes('wrong code');

interface State { menu: MenuItem[]; logs: Log[]; prevWeeks: PrevWeek[] }

/* eslint-disable @typescript-eslint/no-explicit-any */
async function fetchState(code: string): Promise<State> {
  const { data, error } = await sb.rpc('coach_state', { p_code: code, p_week: weekStart(new Date()) });
  if (error) throw error;
  const d = (data ?? {}) as any;
  const menu: MenuItem[] = (d.menu ?? []).map((m: any) => ({
    taskId: String(m.task_id), core: !!m.core, position: Number(m.position), area: m.area as Area,
    title: String(m.title), detail: m.detail ?? null, url: m.url ?? null,
    minutes: Number(m.minutes), level: Number(m.level),
  }));
  const logs: Log[] = (d.logs ?? []).map((l: any) => ({
    id: String(l.id), at: String(l.at), taskId: l.task_id ?? null, minutes: Number(l.minutes),
    feel: (l.feel ?? null) as Feel | null, note: l.note ?? null, source: l.source === 'checkin' ? 'checkin' : 'app',
  }));
  const prevWeeks: PrevWeek[] = (d.prev_weeks ?? []).map((w: any) => ({
    week: String(w.week), hours: Number(w.hours),
    hardOrMissingShare: w.hard_or_missing_share == null ? null : Number(w.hard_or_missing_share),
  }));
  return { menu, logs, prevWeeks };
}

export function useCoachStore() {
  const [code, setCode] = useState<string | null>(() => lsGet(CODE_KEY));
  const [status, setStatus] = useState<SyncStatus>(code ? 'checking' : 'needcode');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [prevWeeks, setPrevWeeks] = useState<PrevWeek[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const pending = useRef(0);

  const refresh = useCallback(async (c: string) => {
    try {
      const s = await fetchState(c);
      if (pending.current === 0) { setMenu(s.menu); setLogs(s.logs); setPrevWeeks(s.prevWeeks); }
      setStatus('live');
    } catch (e) {
      if (isBadCode(e)) {
        lsSet(CODE_KEY, null); setCode(null); setStatus('needcode'); setCodeError(WRONG_CODE);
      } else setStatus('offline');
    }
  }, []);

  useEffect(() => {
    if (!code) return;
    refresh(code);
    const onVis = () => { if (document.visibilityState === 'visible') refresh(code); };
    const poll = setInterval(onVis, POLL_MS);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => {
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
    };
  }, [code, refresh]);

  const submitCode = useCallback(async (c: string) => {
    const trimmed = c.trim();
    if (!trimmed) return;
    setCodeError(null);
    try {
      await fetchState(trimmed);
      lsSet(CODE_KEY, trimmed); setCode(trimmed); setStatus('checking');
    } catch (e) {
      setStatus('needcode');
      setCodeError(isBadCode(e) ? WRONG_CODE : "Couldn't reach the server. Check your connection and try again.");
    }
  }, []);

  const log = useCallback(async (entry: NewLog): Promise<boolean> => {
    if (!code) return false;
    setNotice(null);
    const id = crypto.randomUUID();
    const optimistic: Log = { id, at: new Date().toISOString(), source: 'app', ...entry };
    setLogs((prev) => [...prev, optimistic]);
    pending.current++;
    let failed = false;
    try {
      const { error } = await sb.rpc('coach_log', {
        p_code: code, p_id: id, p_week: weekStart(new Date()), p_task: entry.taskId,
        p_minutes: entry.minutes, p_feel: entry.feel, p_note: entry.note,
      });
      failed = !!error;
    } catch { failed = true; }
    pending.current--;
    if (failed) {
      setLogs((prev) => prev.filter((l) => l.id !== id));
      setNotice(SAVE_FAILED);
      return false;
    }
    await refresh(code);
    return true;
  }, [code, refresh]);

  const unlog = useCallback(async (id: string): Promise<boolean> => {
    if (!code) return false;
    setNotice(null);
    const removed = logs.find((l) => l.id === id);
    setLogs((prev) => prev.filter((l) => l.id !== id));
    pending.current++;
    let failed = false;
    try {
      const { error } = await sb.rpc('coach_unlog', { p_code: code, p_id: id });
      failed = !!error;
    } catch { failed = true; }
    pending.current--;
    if (failed) {
      if (removed) setLogs((prev) => (prev.some((l) => l.id === id) ? prev : [...prev, removed].sort((a, b) => a.at.localeCompare(b.at))));
      setNotice(REMOVE_FAILED);
      return false;
    }
    await refresh(code);
    return true;
  }, [code, logs, refresh]);

  const clearNotice = useCallback(() => setNotice(null), []);

  return { status, codeError, submitCode, menu, logs, prevWeeks, notice, clearNotice, log, unlog };
}
