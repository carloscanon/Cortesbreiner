export type ActiveItemStyle =
  | 'pill'
  | 'solid'
  | 'left_bar'
  | 'outline'
  | 'gradient'
  | 'underline'
  | 'translucent'
  | 'glow';

export type DensityLevel = 'compact' | 'standard' | 'comfortable';

export interface StyleTokens {
  bgPrimary: string;
  bgSecondary: string;
  headerBg: string;
  footerBg: string;
  textPrimary: string;
  textSecondary: string;
  categoryColor: string;
  iconColor: string;
  borderColor: string;
  activeBg: string;
  activeText: string;
  activeIcon: string;
  hoverBg: string;
  hoverText: string;
  indicatorColor: string;
  badgeBg: string;
  badgeText: string;
  fontFamily: string;
  fontSize: number;
  secondaryFontSize: number;
  fontWeight: number;
  expandedWidth: number;
  collapsedWidth: number;
  itemHeight: number;
  borderRadius: number;
  density: DensityLevel;
  activeStyle: ActiveItemStyle;
  portalTitle: string;
  portalSubtitle: string;
  showLogo: boolean;
}

export interface StyleTemplate {
  id: string;
  name: string;
  description: string;
  category: 'Corporativo' | 'Oscuro' | 'Claro' | 'Accesibilidad' | 'Personalizado';
  isProtected: boolean;
  version: string;
  updatedAt: string;
  tokens: StyleTokens;
}

// --- WCAG 2.2 AA Smart Contrast Engine ---
function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#000000').replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(fg: string, bg: string): number {
  const l1 = getRelativeLuminance(fg);
  const l2 = getRelativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ContrastReport {
  textOnBg: number;
  secondaryOnBg: number;
  activeTextOnActiveBg: number;
  hoverTextOnHoverBg: number;
  isValidAA: boolean;
  warnings: string[];
}

export function evaluateContrast(tokens: StyleTokens): ContrastReport {
  const textOnBg = getContrastRatio(tokens.textPrimary, tokens.bgPrimary);
  const secondaryOnBg = getContrastRatio(tokens.textSecondary, tokens.bgPrimary);
  const activeTextOnActiveBg = getContrastRatio(tokens.activeText, tokens.activeBg);
  const hoverTextOnHoverBg = getContrastRatio(tokens.hoverText, tokens.hoverBg);

  const warnings: string[] = [];
  if (textOnBg < 4.5) warnings.push(`Texto principal sobre fondo (${textOnBg}:1) requiere mínimo 4.5:1 (WCAG AA).`);
  if (secondaryOnBg < 3.0) warnings.push(`Texto secundario sobre fondo (${secondaryOnBg}:1) requiere mínimo 3.0:1.`);
  if (activeTextOnActiveBg < 4.5) warnings.push(`Texto seleccionado sobre fondo activo (${activeTextOnActiveBg}:1) requiere mínimo 4.5:1.`);

  return {
    textOnBg,
    secondaryOnBg,
    activeTextOnActiveBg,
    hoverTextOnHoverBg,
    isValidAA: textOnBg >= 4.5 && activeTextOnActiveBg >= 4.5,
    warnings
  };
}

export function optimizeContrast(tokens: StyleTokens): StyleTokens {
  const next = { ...tokens };
  const bgLum = getRelativeLuminance(next.bgPrimary);
  const isDarkBg = bgLum < 0.35;

  if (getContrastRatio(next.textPrimary, next.bgPrimary) < 4.5) {
    next.textPrimary = isDarkBg ? '#f8fafc' : '#0f172a';
  }
  if (getContrastRatio(next.textSecondary, next.bgPrimary) < 3.5) {
    next.textSecondary = isDarkBg ? '#cbd5e1' : '#475569';
  }
  if (getContrastRatio(next.iconColor, next.bgPrimary) < 3.0) {
    next.iconColor = isDarkBg ? '#e2e8f0' : '#334155';
  }

  const activeLum = getRelativeLuminance(next.activeBg);
  if (getContrastRatio(next.activeText, next.activeBg) < 4.5) {
    next.activeText = activeLum < 0.35 ? '#ffffff' : '#0f172a';
    next.activeIcon = next.activeText;
  }

  return next;
}

const BASE_DEFAULTS = {
  fontFamily: 'Inter, system-ui, sans-serif',
  fontSize: 13,
  secondaryFontSize: 11,
  fontWeight: 600,
  expandedWidth: 256,
  collapsedWidth: 74,
  itemHeight: 38,
  borderRadius: 10,
  density: 'standard' as DensityLevel,
  activeStyle: 'pill' as ActiveItemStyle,
  portalTitle: 'Brainer SHOP',
  portalSubtitle: 'Command Center',
  showLogo: true,
};

export const PROTECTED_TEMPLATES: StyleTemplate[] = [
  {
    id: 'brainer-signature',
    name: 'Brainer Signature',
    description: 'Identidad corporativa original, fondo claro y acentos magenta.',
    category: 'Corporativo',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#ffffff',
      bgSecondary: '#f8fafc',
      headerBg: '#ffffff',
      footerBg: '#f8fafc',
      textPrimary: '#0f172a',
      textSecondary: '#64748b',
      categoryColor: '#94a3b8',
      iconColor: '#be185d',
      borderColor: '#e2e8f0',
      activeBg: '#be185d',
      activeText: '#ffffff',
      activeIcon: '#ffffff',
      hoverBg: '#fff1f2',
      hoverText: '#80082E',
      indicatorColor: '#be185d',
      badgeBg: '#ffe4e6',
      badgeText: '#9f1239',
    }
  },
  {
    id: 'midnight-premium',
    name: 'Midnight Premium',
    description: 'Fondo azul medianoche, textos claros y acentos magenta.',
    category: 'Oscuro',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#0b1120',
      bgSecondary: '#111827',
      headerBg: '#0b1120',
      footerBg: '#090d16',
      textPrimary: '#f1f5f9',
      textSecondary: '#94a3b8',
      categoryColor: '#64748b',
      iconColor: '#f472b6',
      borderColor: '#1e293b',
      activeBg: '#be185d',
      activeText: '#ffffff',
      activeIcon: '#ffffff',
      hoverBg: '#1e293b',
      hoverText: '#ffffff',
      indicatorColor: '#f43f5e',
      badgeBg: '#be185d',
      badgeText: '#ffffff',
    }
  },
  {
    id: 'bordeaux-luxury',
    name: 'Bordeaux Luxury',
    description: 'Fondo vino profundo, acabados elegantes y textos claros.',
    category: 'Corporativo',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#3b0416',
      bgSecondary: '#580a25',
      headerBg: '#3b0416',
      footerBg: '#2b0310',
      textPrimary: '#fff1f2',
      textSecondary: '#fda4af',
      categoryColor: '#f43f5e',
      iconColor: '#fda4af',
      borderColor: '#6b0a2d',
      activeBg: '#e11d48',
      activeText: '#ffffff',
      activeIcon: '#ffffff',
      hoverBg: '#580a25',
      hoverText: '#ffffff',
      indicatorColor: '#fb7185',
      badgeBg: '#881337',
      badgeText: '#ffffff',
    }
  },
  {
    id: 'executive-light',
    name: 'Executive Light',
    description: 'Fondo gris claro, tipografía oscura y acentos ejecutivos.',
    category: 'Claro',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#f1f5f9',
      bgSecondary: '#e2e8f0',
      headerBg: '#f8fafc',
      footerBg: '#e2e8f0',
      textPrimary: '#0f172a',
      textSecondary: '#475569',
      categoryColor: '#64748b',
      iconColor: '#2563eb',
      borderColor: '#cbd5e1',
      activeBg: '#dbeafe',
      activeText: '#1e40af',
      activeIcon: '#1d4ed8',
      hoverBg: '#e2e8f0',
      hoverText: '#0f172a',
      indicatorColor: '#2563eb',
      badgeBg: '#2563eb',
      badgeText: '#ffffff',
    }
  },
  {
    id: 'graphite-pro',
    name: 'Graphite Pro',
    description: 'Fondo grafito, diseño minimalista y elegante.',
    category: 'Oscuro',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#18181b',
      bgSecondary: '#27272a',
      headerBg: '#18181b',
      footerBg: '#09090b',
      textPrimary: '#f4f4f5',
      textSecondary: '#a1a1aa',
      categoryColor: '#71717a',
      iconColor: '#d4d4d8',
      borderColor: '#27272a',
      activeBg: '#3f3f46',
      activeText: '#ffffff',
      activeIcon: '#ffffff',
      hoverBg: '#27272a',
      hoverText: '#ffffff',
      indicatorColor: '#e4e4e7',
      badgeBg: '#52525b',
      badgeText: '#ffffff',
    }
  },
  {
    id: 'ocean-enterprise',
    name: 'Ocean Enterprise',
    description: 'Tonos azul profundo y cian corporativo.',
    category: 'Oscuro',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#082f49',
      bgSecondary: '#0c4a6e',
      headerBg: '#082f49',
      footerBg: '#062338',
      textPrimary: '#f0f9ff',
      textSecondary: '#7dd3fc',
      categoryColor: '#38bdf8',
      iconColor: '#38bdf8',
      borderColor: '#075985',
      activeBg: '#0284c7',
      activeText: '#ffffff',
      activeIcon: '#ffffff',
      hoverBg: '#0c4a6e',
      hoverText: '#ffffff',
      indicatorColor: '#38bdf8',
      badgeBg: '#0369a1',
      badgeText: '#ffffff',
    }
  },
  {
    id: 'emerald-business',
    name: 'Emerald Business',
    description: 'Tonos verde esmeralda y superficies oscuras.',
    category: 'Oscuro',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#022c22',
      bgSecondary: '#064e3b',
      headerBg: '#022c22',
      footerBg: '#021f18',
      textPrimary: '#ecfdf5',
      textSecondary: '#6ee7b7',
      categoryColor: '#34d399',
      iconColor: '#34d399',
      borderColor: '#065f46',
      activeBg: '#059669',
      activeText: '#ffffff',
      activeIcon: '#ffffff',
      hoverBg: '#064e3b',
      hoverText: '#ffffff',
      indicatorColor: '#10b981',
      badgeBg: '#047857',
      badgeText: '#ffffff',
    }
  },
  {
    id: 'minimal-pearl',
    name: 'Minimal Pearl',
    description: 'Superficies claras, tonos neutros y diseño minimalista.',
    category: 'Claro',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#fafaf9',
      bgSecondary: '#f5f5f4',
      headerBg: '#fafaf9',
      footerBg: '#f5f5f4',
      textPrimary: '#1c1917',
      textSecondary: '#78716c',
      categoryColor: '#a8a29e',
      iconColor: '#be185d',
      borderColor: '#e7e5e4',
      activeBg: '#fce7f3',
      activeText: '#9d174d',
      activeIcon: '#be185d',
      hoverBg: '#f5f5f4',
      hoverText: '#1c1917',
      indicatorColor: '#be185d',
      badgeBg: '#fbcfe8',
      badgeText: '#9d174d',
    }
  },
  {
    id: 'royal-technology',
    name: 'Royal Technology',
    description: 'Tonos morados profundos y acentos tecnológicos.',
    category: 'Oscuro',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#1e1b4b',
      bgSecondary: '#312e81',
      headerBg: '#1e1b4b',
      footerBg: '#17143a',
      textPrimary: '#eef2ff',
      textSecondary: '#a5b4fc',
      categoryColor: '#818cf8',
      iconColor: '#a78bfa',
      borderColor: '#3730a3',
      activeBg: '#6d28d9',
      activeText: '#ffffff',
      activeIcon: '#ffffff',
      hoverBg: '#312e81',
      hoverText: '#ffffff',
      indicatorColor: '#8b5cf6',
      badgeBg: '#4c1d95',
      badgeText: '#ffffff',
    }
  },
  {
    id: 'brainer-gradient',
    name: 'Brainer Gradient',
    description: 'Degradados corporativos magenta y vino, con contraste controlado.',
    category: 'Corporativo',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#4a041a',
      bgSecondary: '#80082E',
      headerBg: '#4a041a',
      footerBg: '#2e0210',
      textPrimary: '#ffffff',
      textSecondary: '#fecdd3',
      categoryColor: '#fda4af',
      iconColor: '#fecdd3',
      borderColor: '#881337',
      activeBg: '#e11d48',
      activeText: '#ffffff',
      activeIcon: '#ffffff',
      hoverBg: '#9f1239',
      hoverText: '#ffffff',
      indicatorColor: '#ffffff',
      badgeBg: '#be123c',
      badgeText: '#ffffff',
      activeStyle: 'gradient',
    }
  },
  {
    id: 'monochrome-executive',
    name: 'Monochrome Executive',
    description: 'Diseño monocromático de alta sofisticación.',
    category: 'Claro',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#ffffff',
      bgSecondary: '#f4f4f5',
      headerBg: '#ffffff',
      footerBg: '#f4f4f5',
      textPrimary: '#09090b',
      textSecondary: '#52525b',
      categoryColor: '#71717a',
      iconColor: '#18181b',
      borderColor: '#e4e4e7',
      activeBg: '#18181b',
      activeText: '#ffffff',
      activeIcon: '#ffffff',
      hoverBg: '#f4f4f5',
      hoverText: '#09090b',
      indicatorColor: '#18181b',
      badgeBg: '#27272a',
      badgeText: '#ffffff',
    }
  },
  {
    id: 'high-contrast-pro',
    name: 'High Contrast Professional',
    description: 'Plantilla optimizada para máxima legibilidad y accesibilidad WCAG.',
    category: 'Accesibilidad',
    isProtected: true,
    version: '1.0.0',
    updatedAt: '2026-12-05',
    tokens: {
      ...BASE_DEFAULTS,
      bgPrimary: '#000000',
      bgSecondary: '#111111',
      headerBg: '#000000',
      footerBg: '#000000',
      textPrimary: '#ffffff',
      textSecondary: '#fde047',
      categoryColor: '#facc15',
      iconColor: '#ffffff',
      borderColor: '#3f3f46',
      activeBg: '#facc15',
      activeText: '#000000',
      activeIcon: '#000000',
      hoverBg: '#27272a',
      hoverText: '#ffffff',
      indicatorColor: '#facc15',
      badgeBg: '#ffffff',
      badgeText: '#000000',
    }
  }
];
