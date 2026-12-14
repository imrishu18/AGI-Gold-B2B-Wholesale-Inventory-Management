/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, ReactNode } from 'react';

interface RecoveryState {
  email: string | null;
  resetToken: string | null;
  setEmail: (email: string) => void;
  setResetToken: (token: string) => void;
  clear: () => void;
}

const RecoveryContext = createContext<RecoveryState | undefined>(undefined);

export function RecoveryProvider({ children }: { children: ReactNode }) {
  const [email, setEmail] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);

  const clear = () => {
    setEmail(null);
    setResetToken(null);
  };

  return (
    <RecoveryContext.Provider value={{ email, resetToken, setEmail, setResetToken, clear }}>
      {children}
    </RecoveryContext.Provider>
  );
}

export function useRecovery() {
  const context = useContext(RecoveryContext);
  if (context === undefined) {
    throw new Error('useRecovery must be used within a RecoveryProvider');
  }
  return context;
}
