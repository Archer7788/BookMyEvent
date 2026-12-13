import { useEffect, useState } from 'react';
import { ApiError, requestErrorMessage, requestJson } from './api';

type ResourceState<T> = { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; message: string };

export interface ProtectedPageProps {
  token: string;
  onSessionExpired: () => void;
}

export function useApiResource<T>(path: string, { token, onSessionExpired }: ProtectedPageProps) {
  const [state, setState] = useState<ResourceState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    setState({ status: 'loading' });
    requestJson<T>(path, { token, signal: request.signal })
      .then((data) => {
        if (!request.signal.aborted) setState({ status: 'ready', data });
      })
      .catch((error: unknown) => {
        if (request.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) {
          onSessionExpired();
          return;
        }
        setState({ status: 'error', message: requestErrorMessage(error) });
      });
    return () => request.abort();
  }, [path, token, onSessionExpired, attempt]);

  return { state, reload: () => setAttempt((value) => value + 1) };
}
