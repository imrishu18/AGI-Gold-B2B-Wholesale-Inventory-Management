import { useSearchParams } from 'react-router-dom';
import { useCallback, useState, useEffect } from 'react';

export interface UseTableStateOptions {
  defaultLimit?: number;
}

export function useTableState<TFilters extends Record<string, string>>({
  defaultLimit = 10,
}: UseTableStateOptions = {}) {
  const [searchParams, setSearchParams] = useSearchParams();

  // Internal state for debouncing search
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');

  // Keep internal searchTerm in sync if URL changes externally
  useEffect(() => {
    const urlSearch = searchParams.get('search') || '';
    if (searchTerm !== urlSearch && !searchTerm) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSearchTerm(urlSearch);
    }
  }, [searchParams, searchTerm]);

  // Debounce logic
  useEffect(() => {
    const handler = setTimeout(() => {
      if (searchParams.get('search') !== searchTerm && (searchTerm || searchParams.has('search'))) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            if (searchTerm) {
              next.set('search', searchTerm);
            } else {
              next.delete('search');
            }
            next.set('page', '1'); // reset page on search change
            return next;
          },
          { replace: true }
        );
      }
    }, 400);
    return () => clearTimeout(handler);
  }, [searchTerm, searchParams, setSearchParams]);

  // Read current validated state from URL
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const limit = Math.max(1, parseInt(searchParams.get('limit') || String(defaultLimit), 10) || defaultLimit);
  const sort = searchParams.get('sort') || undefined;

  // We extract all keys that are NOT reserved
  const filters: Record<string, string> = {};
  searchParams.forEach((value, key) => {
    if (!['page', 'limit', 'search', 'sort'].includes(key)) {
      filters[key] = value;
    }
  });

  const setPage = useCallback(
    (newPage: number) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (newPage > 1) {
            next.set('page', String(newPage));
          } else {
            next.delete('page');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const setLimit = useCallback(
    (newLimit: number) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('limit', String(newLimit));
          next.set('page', '1'); // Reset page when limit changes
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const setFilters = useCallback(
    (newFilters: Partial<TFilters>) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(newFilters)) {
            if (value === undefined || value === null || value === '') {
              next.delete(key);
            } else {
              next.set(key, String(value));
            }
          }
          next.set('page', '1'); // Reset page when filters change
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const clearFilters = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams();
        const limitStr = prev.get('limit');
        if (limitStr) next.set('limit', limitStr);
        const sortStr = prev.get('sort');
        if (sortStr) next.set('sort', sortStr);
        return next;
      },
      { replace: true }
    );
    setSearchTerm('');
  }, [setSearchParams]);

  return {
    page,
    limit,
    search: searchTerm,
    debouncedSearch: searchParams.get('search') || '',
    sort,
    filters: filters as TFilters,
    setPage,
    setLimit,
    setSearch: setSearchTerm,
    setFilters,
    clearFilters,
  };
}
