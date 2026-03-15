import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from './AuthContext';
import { TrustVaultLogo } from '../../components/TrustVaultLogo';
import { BRAND_NAME, BRAND_TAGLINE, UI_THEMES, applyThemeClass, getStoredThemeClass } from '../../config/branding';

const roles = [
  { value: 'admin', label: 'Admin' },
  { value: 'data_officer', label: 'Data Officer' },
  { value: 'end_user', label: 'End User' }
];

export const AuthPage = () => {
  const navigate = useNavigate();
  const { login, register, loading } = useAuth();
  const [uiTheme, setUiTheme] = useState(() => getStoredThemeClass());
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({
    fullName: '',
    department: 'General',
    role: 'end_user',
    email: '',
    password: ''
  });

  useEffect(() => {
    applyThemeClass(uiTheme);
  }, [uiTheme]);

  const onSubmit = async (event) => {
    event.preventDefault();
    try {
      if (mode === 'login') {
        await login(form.email, form.password);
      } else {
        await register(form);
      }
      navigate('/');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Authentication failed');
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-ds-bg p-4">
      <div className="absolute -left-24 -top-16 h-72 w-72 rounded-full bg-blue-600/20 blur-3xl animate-pulse" />
      <div className="absolute -bottom-20 -right-12 h-80 w-80 rounded-full bg-indigo-600/20 blur-3xl animate-pulse" />

      <form onSubmit={onSubmit} className="relative z-10 w-full max-w-[420px] space-y-4 rounded-[20px] border border-ds-border bg-[rgba(17,24,39,0.8)] p-10 backdrop-blur-2xl shadow-2xl shadow-black/40">
        <button
          type="button"
          className="absolute right-4 top-4 rounded-md border border-ds-border bg-ds-secondary px-2 py-1 text-[11px] text-slate-300 hover:border-ds-accent2 hover:text-ds-accentLight"
          onClick={() => setUiTheme((current) => (current === UI_THEMES.trustvault ? UI_THEMES.classic : UI_THEMES.trustvault))}
        >
          {uiTheme === UI_THEMES.trustvault ? 'Classic UI' : 'TrustVault UI'}
        </button>

        <div className="mb-2 text-center">
          <TrustVaultLogo size={46} className="mx-auto mb-3 shadow-[0_10px_30px_rgba(14,165,233,0.3)]" />
          <h2 className="text-2xl font-semibold text-slate-100">{BRAND_NAME}</h2>
          <p className="mt-1 text-xs text-slate-400">{BRAND_TAGLINE}</p>
        </div>

        <h3 className="text-lg font-semibold text-slate-100">{mode === 'login' ? 'Sign In' : 'Create Account'}</h3>
        {mode === 'register' && (
          <>
            <input
              placeholder="Full Name"
              className="w-full px-3 py-2.5"
              value={form.fullName}
              onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
              required
            />
            <input
              placeholder="Department"
              className="w-full px-3 py-2.5"
              value={form.department}
              onChange={(e) => setForm((prev) => ({ ...prev, department: e.target.value }))}
              required
            />
            <select
              className="w-full px-3 py-2.5"
              value={form.role}
              onChange={(e) => setForm((prev) => ({ ...prev, role: e.target.value }))}
            >
              {roles.map((role) => (
                <option key={role.value} value={role.value}>
                  {role.label}
                </option>
              ))}
            </select>
          </>
        )}
        <input
          type="email"
          placeholder="Email"
          className="w-full px-3 py-2.5"
          value={form.email}
          onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
          required
        />
        <input
          type="password"
          placeholder="Password"
          className="w-full px-3 py-2.5"
          value={form.password}
          onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
          required
        />
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-[linear-gradient(135deg,#2563eb,#60a5fa)] px-4 py-2.5 font-medium text-white shadow-[0_4px_12px_rgba(37,99,235,0.3)] transition hover:translate-y-[-1px] hover:shadow-[0_4px_20px_rgba(37,99,235,0.5)] disabled:opacity-70"
        >
          {loading ? 'Please wait...' : mode === 'login' ? 'Login' : 'Register'}
        </button>
        <button
          type="button"
          className="w-full text-sm text-slate-400 transition hover:text-sky-300"
          onClick={() => setMode((prev) => (prev === 'login' ? 'register' : 'login'))}
        >
          {mode === 'login' ? 'Need an account? Register' : 'Already have an account? Login'}
        </button>
      </form>
    </div>
  );
};
