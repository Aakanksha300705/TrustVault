import { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Menu, Search, Palette } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { useAuth } from '../features/auth/AuthContext';
import { EndUserChatbot } from './EndUserChatbot';
import { BRAND_NAME, UI_THEMES, applyThemeClass, getStoredThemeClass } from '../config/branding';

const pageTitleMap = {
  '/': 'Dashboard',
  '/dashboard': 'Dashboard',
  '/profile': 'My Profile',
  '/consents': 'Consent Management',
  '/rights-requests': 'Rights Requests',
  '/data-discovery': 'Data Discovery',
  '/data-flow': 'Data Flow Map',
  '/breach-risk': 'Breach Risk',
  '/audit-logs': 'Audit Logs',
  '/integrations': 'Partner Integrations',
  '/rollback': 'Rollback Center',
  '/my-activity': 'My Activity'
};

const quickActionsByRole = {
  end_user: [
    { label: 'My Profile', path: '/profile' },
    { label: 'My Requests', path: '/rights-requests' },
    { label: 'Data Flow Map', path: '/data-flow' }
  ],
  admin: [
    { label: 'Data Discovery', path: '/data-discovery' },
    { label: 'Consents', path: '/consents' },
    { label: 'Integrations', path: '/integrations' },
    { label: 'Breach Risk', path: '/breach-risk' }
  ],
  data_officer: [
    { label: 'Data Discovery', path: '/data-discovery' },
    { label: 'Consents', path: '/consents' },
    { label: 'Integrations', path: '/integrations' },
    { label: 'Audit Logs', path: '/audit-logs' }
  ]
};

const initials = (name = '') =>
  String(name)
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const AppLayout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [uiTheme, setUiTheme] = useState(() => getStoredThemeClass());

  const pageTitle = useMemo(() => pageTitleMap[location.pathname] || BRAND_NAME, [location.pathname]);
  const quickActions = quickActionsByRole[user?.role] || [];

  useEffect(() => {
    applyThemeClass(uiTheme);
  }, [uiTheme]);

  const toggleTheme = () => {
    setUiTheme((current) => (current === UI_THEMES.trustvault ? UI_THEMES.classic : UI_THEMES.trustvault));
  };

  const onLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-ds-bg md:flex">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_8%_12%,rgba(37,99,235,0.14),transparent_28%),radial-gradient(circle_at_90%_8%,rgba(59,130,246,0.12),transparent_30%)]" />
      <Sidebar user={user} onLogout={onLogout} mobileOpen={mobileMenuOpen} onCloseMobile={() => setMobileMenuOpen(false)} />
      {mobileMenuOpen ? <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setMobileMenuOpen(false)} /> : null}

      <main className="flex-1 page-enter">
        <header className="sticky top-0 z-20 mb-6 flex h-16 items-center justify-between border-b border-ds-border bg-[#080d1a]/95 px-4 backdrop-blur-sm md:px-6" style={{ boxShadow: 'inset 0 -1px 0 rgba(59,130,246,0.25)' }}>
          <div>
            <div className="flex items-center gap-3">
              <button className="md:hidden rounded-lg border border-ds-border bg-ds-secondary p-2 text-slate-200" onClick={() => setMobileMenuOpen(true)}>
                <Menu className="h-4 w-4" />
              </button>
              <h2 className="text-lg font-semibold text-slate-100">{pageTitle}</h2>
            </div>
            <p className="text-xs text-slate-500">{BRAND_NAME} / {pageTitle}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              className="rounded-lg border border-ds-border bg-ds-secondary px-2 py-1.5 text-xs text-slate-300 hover:border-ds-accent2 hover:text-ds-accentLight"
              onClick={toggleTheme}
              title={uiTheme === UI_THEMES.trustvault ? 'Switch to Classic UI' : 'Switch to TrustVault UI'}
            >
              <span className="inline-flex items-center gap-1">
                <Palette className="h-3.5 w-3.5" />
                {uiTheme === UI_THEMES.trustvault ? 'Classic UI' : 'TrustVault UI'}
              </span>
            </button>
            <button className="h-9 w-9 rounded-lg border border-ds-border bg-ds-secondary text-slate-300 hover:border-ds-accent2 hover:text-ds-accentLight">
              <Search className="mx-auto h-4 w-4" />
            </button>
            <button className="relative h-9 w-9 rounded-lg border border-ds-border bg-ds-secondary text-slate-300 hover:border-ds-accent2 hover:text-ds-accentLight">
              <Bell className="mx-auto h-4 w-4" />
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-ds-accent2" />
            </button>
            <div className="flex items-center gap-2 rounded-lg border border-ds-border bg-ds-secondary px-2 py-1 text-xs text-slate-300">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-ds-accent to-ds-accentLight text-[11px] font-bold text-white">
                {initials(user?.fullName)}
              </span>
              <span className="hidden md:inline">{user?.fullName}</span>
            </div>
          </div>
        </header>
        <div className="mx-auto w-full max-w-[1500px] p-4 pt-0 md:p-6 md:pt-0">
          {quickActions.length ? (
            <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-ds-border bg-ds-card/60 px-3 py-2">
              <span className="text-xs font-medium text-slate-400">Quick Actions:</span>
              {quickActions.map((action) => {
                const active = location.pathname === action.path;
                return (
                  <button
                    key={action.path}
                    className={`rounded-full px-3 py-1 text-xs ${active ? 'bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white' : 'bg-ds-secondary text-slate-300 hover:bg-ds-cardHover'}`}
                    onClick={() => navigate(action.path)}
                  >
                    {action.label}
                  </button>
                );
              })}
            </div>
          ) : null}
          <Outlet />
        </div>
        {user?.role === 'end_user' ? <EndUserChatbot /> : null}
      </main>
    </div>
  );
};
