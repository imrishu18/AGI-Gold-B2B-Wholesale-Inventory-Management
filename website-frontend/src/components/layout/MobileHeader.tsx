import { useState } from 'react';
import { Menu } from 'lucide-react';
import { IconButton } from '../common/IconButton';
import { Dialog } from '../feedback/Dialog';
import { SidebarNav } from './SidebarNav';
import { NotificationBell } from '../../features/notifications/NotificationBell';
import agiGoldLogo from '../../assets/branding/agi-gold.png';

export interface MobileHeaderProps {
  onLogout?: () => void;
}

export function MobileHeader({ onLogout }: MobileHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="flex items-center justify-between h-16 px-4 md:px-6 border-b border-border-default bg-surface sticky top-0 z-20 shrink-0">
      <div className="flex items-center gap-3">
        <div className="lg:hidden">
          <IconButton
            icon={<Menu className="h-6 w-6" />}
            aria-label="Open navigation menu"
            onClick={() => setMenuOpen(true)}
            variant="ghost"
          />
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          <img src={agiGoldLogo} alt="AGI Gold" className="h-6 object-contain" />
          <h1 className="text-lg font-semibold text-text-primary">AGI Gold</h1>
        </div>
        <span className="text-sm font-medium text-text-secondary hidden lg:inline">Admin Workspace</span>
      </div>

      <div className="flex items-center gap-3">
        <NotificationBell />
      </div>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen} title="" position="left-drawer">
        <SidebarNav onLogout={onLogout} onNavigate={() => setMenuOpen(false)} />
      </Dialog>
    </header>
  );
}
