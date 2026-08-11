import { useState, useEffect, useRef } from 'react';

export function usePolling(fetchFn, intervalMs = 15000, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [error, setError] = useState(null);
  const isMounted = useRef(true);

  const execute = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const res = await fetchFn();
      if (isMounted.current) {
        setData(res);
        setLastUpdated(new Date());
        setError(null);
      }
    } catch (err) {
      if (isMounted.current) {
        setError(err);
      }
    } finally {
      if (isMounted.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    isMounted.current = true;
    execute(true);

    const timer = setInterval(() => {
      execute(false); // 静默刷新不抖动
    }, intervalMs);

    return () => {
      isMounted.current = false;
      clearInterval(timer);
    };
  }, deps);

  return { data, loading, lastUpdated, error, refresh: () => execute(true) };
}
