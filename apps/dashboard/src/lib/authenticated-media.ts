import { useEffect, useState } from 'react';
import { api } from './api';

type AuthenticatedMediaState = {
  blobUrl: string;
  isLoading: boolean;
  hasError: boolean;
};

export function useAuthenticatedMediaBlob(path: string): AuthenticatedMediaState {
  const [blobUrl, setBlobUrl] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    if (!path) {
      setBlobUrl('');
      setIsLoading(false);
      setHasError(false);
      return;
    }

    const controller = new AbortController();
    let active = true;
    let objectUrl: string | null = null;

    setBlobUrl('');
    setIsLoading(true);
    setHasError(false);

    void api
      .get(path, {
        responseType: 'blob',
        signal: controller.signal,
      })
      .then((response) => {
        if (!active) {
          return;
        }

        objectUrl = URL.createObjectURL(response.data as Blob);
        setBlobUrl(objectUrl);
        setIsLoading(false);
      })
      .catch(() => {
        if (!active || controller.signal.aborted) {
          return;
        }

        setBlobUrl('');
        setIsLoading(false);
        setHasError(true);
      });

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [path]);

  return {
    blobUrl,
    isLoading,
    hasError,
  };
}
