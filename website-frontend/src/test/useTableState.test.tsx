import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { useTableState } from '../hooks/useTableState';

describe('useTableState', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <MemoryRouter initialEntries={['/']}>{children}</MemoryRouter>
  );

  it('initializes with default values', () => {
    const { result } = renderHook(() => useTableState(), { wrapper });

    expect(result.current.page).toBe(1);
    expect(result.current.limit).toBe(10);
    expect(result.current.search).toBe('');
    expect(result.current.debouncedSearch).toBe('');
    expect(result.current.filters).toEqual({});
  });

  it('reads initial state from URL', () => {
    const urlWrapper = ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter initialEntries={['/?page=2&limit=20&search=test&status=active']}>{children}</MemoryRouter>
    );

    const { result } = renderHook(() => useTableState(), { wrapper: urlWrapper });

    expect(result.current.page).toBe(2);
    expect(result.current.limit).toBe(20);
    expect(result.current.search).toBe('test');
    expect(result.current.filters).toEqual({ status: 'active' });
  });

  it('updates page and limit', () => {
    const { result } = renderHook(() => useTableState(), { wrapper });

    act(() => {
      result.current.setPage(3);
    });
    expect(result.current.page).toBe(3);

    act(() => {
      result.current.setLimit(50);
    });
    expect(result.current.limit).toBe(50);
    // Setting limit resets page to 1
    expect(result.current.page).toBe(1);
  });

  it('debounces search and resets page', () => {
    const urlWrapper = ({ children }: { children: React.ReactNode }) => (
      <MemoryRouter initialEntries={['/?page=2']}>{children}</MemoryRouter>
    );
    const { result } = renderHook(() => useTableState(), { wrapper: urlWrapper });

    act(() => {
      result.current.setSearch('hello');
    });

    // Immediate state update for input
    expect(result.current.search).toBe('hello');
    // URL not updated yet
    expect(result.current.debouncedSearch).toBe('');
    expect(result.current.page).toBe(2);

    act(() => {
      vi.advanceTimersByTime(400);
    });

    // After debounce
    expect(result.current.debouncedSearch).toBe('hello');
    expect(result.current.page).toBe(1); // Page reset to 1
  });

  it('updates and clears filters', () => {
    const { result } = renderHook(() => useTableState(), { wrapper });

    act(() => {
      result.current.setFilters({ category: 'electronics', empty: '' });
    });

    expect(result.current.filters).toEqual({ category: 'electronics' });

    act(() => {
      result.current.clearFilters();
    });

    expect(result.current.filters).toEqual({});
  });
});
