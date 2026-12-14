import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { SidebarNav } from './SidebarNav';
import { MobileHeader } from './MobileHeader';
import { useAuth } from '../../auth/AuthProvider';

export function AdminShell() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const { logout } = useAuth();

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleLogout = () => {
    logout().catch(console.error);
  };

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 z-50 bg-primary text-white px-4 py-2 rounded-md font-medium shadow-lg"
      >
        Skip to content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block h-full shrink-0">
        <SidebarNav onLogout={handleLogout} />
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative">
        {/* Top Shell Header */}
        <MobileHeader onLogout={handleLogout} />
        {!isOnline && (
          <div className="bg-warning/20 border-b border-warning text-warning-strong px-4 py-2 flex items-center justify-center gap-2 text-sm font-medium z-10 shrink-0">
            <WifiOff className="h-4 w-4" />
            You are currently offline. Some features may be unavailable.
          </div>
        )}

        <main
          id="main-content"
          className="flex-1 overflow-y-auto p-6 outline-none"
          tabIndex={-1}
        >
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
