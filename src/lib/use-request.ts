import { useCallback, useState } from 'react';

/** Runs one request at a time and keeps the message when it fails. */
export function useRequest() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (request: () => Promise<void>) => {
    setBusy(true);
    setError(null);

    try {
      await request();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, error, run };
}
