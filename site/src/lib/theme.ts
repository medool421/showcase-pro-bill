// Theme choice: Salle (dark) is the default; a visitor can switch to Jour (light), and the choice is kept on
// their device. Colours match `surface` in tokens.css; they tint the browser's own interface (address bar).
export type Theme = 'dark' | 'light';
export const THEME_KEY = 'ub-theme';
export const THEME_COLORS: Record<Theme, string> = { dark: '#100e0b', light: '#f8f5ef' };
export const themeLabel = (current: Theme) => (current === 'light' ? 'Passer en affichage sombre' : 'Passer en affichage clair');
