import { NavLink } from 'react-router-dom';
import { Image, Box, Users, ShoppingCart, UserCheck, LogOut } from 'lucide-react';
import agiGoldLogo from '../../assets/branding/agi-gold.png';

export interface SidebarNavProps {
  onLogout?: () => void;
  onNavigate?: () => void;
}

export function SidebarNav({ onLogout, onNavigate }: SidebarNavProps) {
  const items = [
    { label: 'Banners', path: '/banners', icon: Image },
    { label: 'Products', path: '/products', icon: Box },
    { label: 'Customers', path: '/customers', icon: Users },
    { label: 'Orders', path: '/orders', icon: ShoppingCart },
    { label: 'Salespersons', path: '/salespersons', icon: UserCheck },
  ];

  return (
    <div className="flex h-full flex-col bg-surface border-r border-border-default w-64">
      <div className="p-6">
        <div className="flex items-center gap-3">
          <img src={agiGoldLogo} alt="AGI Gold" className="h-8 object-contain" />
          <h2 className="text-xl font-bold text-text-primary truncate">AGI Gold</h2>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-4 space-y-1">
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-primary/10 text-primary'
                  : 'text-text-secondary hover:bg-slate-100 hover:text-text-primary'
              }`
            }
          >
            <item.icon className="h-5 w-5" />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="p-4 border-t border-border-default">
        <button
          onClick={onLogout}
          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-danger hover:bg-danger/10 transition-colors"
        >
          <LogOut className="h-5 w-5" />
          Logout
        </button>
      </div>
    </div>
  );
}
