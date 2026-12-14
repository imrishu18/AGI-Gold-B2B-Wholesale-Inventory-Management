import { useEffect } from 'react';

/**
 * Hook to warn users before leaving a page with unsaved changes.
 * 
 * @param isDirty boolean indicating if there are unsaved changes
 * @param message custom warning message (note: modern browsers ignore custom messages and show a generic one)
 */
export function useLeaveWarning(isDirty: boolean, message = 'You have unsaved changes. Are you sure you want to leave?') {
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = message;
        return message;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty, message]);
}
