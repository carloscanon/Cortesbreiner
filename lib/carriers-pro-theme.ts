export interface CarriersProThemeConfig {
  defaultMode: 'dark' | 'light';
  darkText: string;
  darkSubText: string;
  darkLineColor: string;
  darkButtonBg: string;
  darkButtonText: string;
  lightText: string;
  lightSubText: string;
  lightLineColor: string;
  accentColor: string;
}

export const DEFAULT_CARRIERS_PRO_THEME: CarriersProThemeConfig = {
  defaultMode: 'dark',
  darkText: '#FFFFFF',
  darkSubText: '#F1F5F9',
  darkLineColor: '#FFFFFF',
  darkButtonBg: '#FFFFFF',
  darkButtonText: '#0F172A',
  lightText: '#0F172A',
  lightSubText: '#334155',
  lightLineColor: '#CBD5E1',
  accentColor: '#FF5A6E',
};
