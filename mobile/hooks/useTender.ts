/**
 * useTender hook — manages fetching and caching tender data.
 */

import { useState, useEffect, useCallback } from 'react';
import { getTender, getTenders } from '../lib/api';
import type { Tender } from '../lib/types';

interface UseTenderReturn {
  tender: Tender | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

interface UseTendersReturn {
  tenders: Tender[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/** Fetch a single tender by ID */
export function useTender(tenderId: string | undefined): UseTenderReturn {
  const [tender, setTender] = useState<Tender | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTender = useCallback(async () => {
    if (!tenderId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await getTender(tenderId);
      if (response.success) {
        setTender(response.data);
      } else {
        setError(response.error || 'Failed to fetch tender');
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to fetch tender';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [tenderId]);

  useEffect(() => {
    fetchTender();
  }, [fetchTender]);

  return { tender, loading, error, refetch: fetchTender };
}

/** Fetch all tenders */
export function useTenders(): UseTendersReturn {
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchTenders = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await getTenders();
      if (response.success) {
        setTenders(response.data);
      } else {
        setError(response.error || 'Failed to fetch tenders');
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to fetch tenders';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTenders();
  }, [fetchTenders]);

  return { tenders, loading, error, refetch: fetchTenders };
}
