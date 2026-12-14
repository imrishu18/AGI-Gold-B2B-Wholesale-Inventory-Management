import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { useLeaveWarning } from '../hooks/useLeaveWarning';

describe('useLeaveWarning', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('adds beforeunload listener when dirty', () => {
    const addEventListenerSpy = vi.spyOn(window, 'addEventListener');
    const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener');

    const { unmount } = renderHook(({ isDirty }) => useLeaveWarning(isDirty), {
      initialProps: { isDirty: true },
    });

    expect(addEventListenerSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function));

    // Simulate beforeunload event
    const event = new Event('beforeunload') as BeforeUnloadEvent;
    // JSDOM does not fully implement BeforeUnloadEvent, so we mock it
    let preventDefaultCalled = false;
    event.preventDefault = () => { preventDefaultCalled = true; };

    window.dispatchEvent(event);

    expect(preventDefaultCalled).toBe(true);

    // Test cleanup on unmount
    unmount();
    expect(removeEventListenerSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function));
  });

  it('does not block unload when not dirty', () => {
    renderHook(() => useLeaveWarning(false));

    const event = new Event('beforeunload') as BeforeUnloadEvent;
    let preventDefaultCalled = false;
    event.preventDefault = () => { preventDefaultCalled = true; };

    window.dispatchEvent(event);

    expect(preventDefaultCalled).toBe(false);
  });
});
