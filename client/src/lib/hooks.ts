import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from './api';

export interface PollState<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  refresh: () => void;
}

/** Fetch `path` now, on every `mb:bump`, and every `intervalMs` (default 3 s) so all role screens stay live. */
export function usePoll<T>(path: string | null, intervalMs = 3000): PollState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState<boolean>(path !== null);
  const pathRef = useRef(path);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    const p = pathRef.current;
    if (!p || inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await api.get<T>(p);
      if (pathRef.current === p) {
        setData(res);
        setError(null);
      }
    } catch (e) {
      if (pathRef.current === p) setError(e instanceof ApiError ? e : new ApiError(0, 'Unknown error'));
    } finally {
      inFlight.current = false;
      if (pathRef.current === p) setLoading(false);
    }
  }, []);

  useEffect(() => {
    pathRef.current = path;
    setData(null);
    setError(null);
    setLoading(path !== null);
    inFlight.current = false;
    if (!path) return;
    void load();
    const id = window.setInterval(() => void load(), intervalMs);
    const onBump = (): void => void load();
    window.addEventListener('mb:bump', onBump);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('mb:bump', onBump);
    };
  }, [path, intervalMs, load]);

  return { data, error, loading, refresh: () => void load() };
}

export function useLocalStorage(key: string, initial: string | null): [string | null, (v: string | null) => void] {
  const [value, setValue] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(key) ?? initial;
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (v: string | null) => {
      setValue(v);
      try {
        if (v === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, v);
      } catch {
        /* storage may be unavailable */
      }
    },
    [key],
  );
  return [value, set];
}
