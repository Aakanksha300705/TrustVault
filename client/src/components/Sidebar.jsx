import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  LayoutGrid,
  UserCircle2,
  Database,
  Network,
  ShieldCheck,
  FileText,
  FileSearch,
  AlertTriangle,
  ClipboardList,
  Link,
  RotateCcw,
  Clock3,
  LogOut
} from 'lucide-react';
import { TrustVaultLogo } from './TrustVaultLogo';
import { BRAND_NAME } from '../config/branding';

const managerItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/data-discovery', label: 'Data Discovery', icon: Database },
  { to: '/data-flow', label: 'Data Flow Map', icon: Network },
  { to: '/consents', label: 'Consents', icon: ShieldCheck },
  { to: '/rights-requests', label: 'Rights Requests', icon: FileSearch },
  { to: '/breach-risk', label: 'Breach Risk', icon: AlertTriangle },
  { to: '/audit-logs', label: 'Audit Logs', icon: ClipboardList },
  { to: '/integrations', label: 'Partner Integrations', icon: Link },
  { to: '/rollback', label: '↩️ Rollback Center', icon: RotateCcw }
];

const endUserItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutGrid },
  { to: '/profile', label: 'My Profile', icon: UserCircle2 },
  { to: '/consents', label: 'My Consents', icon: ShieldCheck },
  { to: '/rights-requests', label: 'My Requests', icon: FileText },
  { to: '/data-flow', label: 'Data Flow Map', icon: Network },
  { to: '/my-activity', label: 'My Activity', icon: Clock3 }
];

export const Sidebar = ({ user, onLogout, mobileOpen = false, onCloseMobile }) => {
  const isEndUser = user?.role === 'end_user';
  const isAdmin = user?.role === 'admin';
  const items = isEndUser ? endUserItems : managerItems.filter((item) => (item.to === '/rollback' ? isAdmin : true));

  const roleClass =
    user?.role === 'admin'
      ? 'bg-gradient-to-r from-ds-accent to-ds-accentLight text-white'
      : user?.role === 'data_officer'
        ? 'bg-gradient-to-r from-teal-600 to-emerald-500 text-white'
        : 'bg-gradient-to-r from-slate-600 to-slate-500 text-white';

  const initials = String(user?.fullName || '')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-ds-border bg-[#080d1a] transition-transform md:static md:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="px-5 pb-3 pt-5">
        <div className="flex items-center gap-2 text-xl font-bold text-slate-100">
          <TrustVaultLogo size={32} className="shadow-[0_8px_24px_rgba(14,165,233,0.25)]" />
          <span className="bg-[linear-gradient(135deg,#c4b5fd,#67e8f9)] bg-clip-text text-transparent">{BRAND_NAME}</span>
        </div>
        <div className="mt-3 h-px w-full bg-gradient-to-r from-ds-accent/80 via-ds-accentLight/60 to-transparent" />
      </div>

      <nav className="flex-1 px-2 py-2">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => onCloseMobile?.()}
              className={({ isActive }) =>
                `mb-1.5 ml-2 mr-2 flex h-11 items-center gap-2 rounded-[10px] px-4 text-sm transition-all ${
                  isActive
                    ? 'border-l-[3px] border-ds-accent2 bg-[linear-gradient(135deg,rgba(37,99,235,0.34),rgba(96,165,250,0.16))] text-slate-100 shadow-[inset_0_0_0_1px_rgba(59,130,246,0.25)]'
                    : isEndUser
                      ? 'text-[#64748b] hover:bg-[linear-gradient(135deg,rgba(26,34,52,0.95),rgba(29,78,216,0.12))] hover:text-[#94a3b8]'
                      : 'text-[#64748b] hover:bg-[linear-gradient(135deg,rgba(26,34,52,0.95),rgba(29,78,216,0.12))] hover:text-[#94a3b8]'
                }`
              }
            >
              <Icon className="h-[18px] w-[18px]" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-auto border-t border-ds-border p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-ds-accent to-ds-accentLight text-xs font-semibold text-white shadow-[0_6px_14px_rgba(37,99,235,0.35)]">
            {initials}
          </div>
          <div>
            <p className="text-sm font-medium text-slate-100">{user?.fullName}</p>
            <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${roleClass}`}>
              {user?.role}
            </span>
          </div>
        </div>
        <button
          onClick={onLogout}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-ds-border bg-ds-secondary px-3 py-2 text-sm text-slate-100 transition hover:border-ds-accent2 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </div>
    </aside>
  );
};
