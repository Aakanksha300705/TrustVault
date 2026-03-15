export const BRAND_NAME = 'TrustVault';
export const BRAND_TAGLINE = 'Intelligent DPDP Compliance Workspace';

export const UI_THEME_KEY = 'trustvault-ui-theme';

export const UI_THEMES = {
  trustvault: 'trustvault-theme',
  classic: 'classic-theme'
};

const allowedThemes = new Set(Object.values(UI_THEMES));

export const getStoredThemeClass = () => {
  try {
    const stored = window.localStorage.getItem(UI_THEME_KEY);
    return allowedThemes.has(stored) ? stored : UI_THEMES.trustvault;
  } catch {
    return UI_THEMES.trustvault;
  }
};

export const applyThemeClass = (themeClass) => {
  const resolved = allowedThemes.has(themeClass) ? themeClass : UI_THEMES.trustvault;
  const body = document.body;
  body.classList.remove(UI_THEMES.trustvault, UI_THEMES.classic);
  body.classList.add(resolved);

  try {
    window.localStorage.setItem(UI_THEME_KEY, resolved);
  } catch {
    // no-op
  }

  return resolved;
};

export const getThemeLabel = (themeClass) => (themeClass === UI_THEMES.classic ? 'Classic UI' : 'TrustVault UI');
