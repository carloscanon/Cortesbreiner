'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';

export function useBrainer2() {
  const [breiner2, setBreiner2] = useState(false);
  useEffect(() => {
    supabase
      .from('company_params')
      .select('value')
      .eq('name', 'quality_modern_view')
      .maybeSingle()
      .then(({ data }) => {
        setBreiner2(data?.value === 'true');
      });
    const onSwitchChange = (e: Event) => setBreiner2(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener('quality-modern-view-changed', onSwitchChange);
    return () => {
      window.removeEventListener('quality-modern-view-changed', onSwitchChange);
    };
  }, []);
  return breiner2;
}

interface BrainerHeroBannerProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  actions?: React.ReactNode;
}

export default function BrainerHeroBanner({ title, subtitle, icon, actions }: BrainerHeroBannerProps) {
  const [bannerCfg, setBannerCfg] = useState({ bannerBrightness: 1.52, bannerHue: 0, bannerTint: '#2a0416' });

  useEffect(() => {
    supabase
      .from('company_params')
      .select('value')
      .eq('name', 'brainer2_banner_config')
      .maybeSingle()
      .then(({ data }) => {
        if (data?.value) {
          try { setBannerCfg(prev => ({ ...prev, ...JSON.parse(data.value) })); } catch (e) {}
        }
      });
    const onCfgChange = (e: Event) => {
      const detail = (e as CustomEvent<any>).detail;
      if (detail) setBannerCfg(prev => ({ ...prev, ...detail }));
    };
    window.addEventListener('brainer2-banner-config-changed', onCfgChange);
    return () => window.removeEventListener('brainer2-banner-config-changed', onCfgChange);
  }, []);

  const hexToRgba = (hex: string, alpha: number) => {
    const clean = (hex || '#2a0416').replace('#', '');
    const r = parseInt(clean.substring(0, 2), 16) || 42;
    const g = parseInt(clean.substring(2, 4), 16) || 4;
    const b = parseInt(clean.substring(4, 6), 16) || 22;
    return `rgba(${r},${g},${b},${alpha})`;
  };

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: '1rem',
      padding: '1.35rem 1.75rem',
      borderRadius: '18px',
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: bannerCfg.bannerTint,
      boxShadow: '0 10px 28px rgba(72, 4, 34, 0.28)',
      border: '1px solid rgba(255,255,255,0.16)'
    }}>
      <div style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: `linear-gradient(90deg, ${hexToRgba(bannerCfg.bannerTint, 0.84)} 0%, ${hexToRgba(bannerCfg.bannerTint, 0.22)} 38%, ${hexToRgba(bannerCfg.bannerTint, 0.04)} 56%, ${hexToRgba(bannerCfg.bannerTint, 0.45)} 100%), url(/images/textile-fashion-bg.jpg)`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        filter: `brightness(${bannerCfg.bannerBrightness}) contrast(1.22) saturate(1.35) hue-rotate(${bannerCfg.bannerHue}deg)`,
        pointerEvents: 'none',
        zIndex: 0
      }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', position: 'relative', zIndex: 1 }}>
        <div style={{
          width: '54px',
          height: '54px',
          background: 'linear-gradient(135deg, #f43f5e 0%, #db2777 50%, #be185d 100%)',
          borderRadius: '14px',
          color: 'white',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 6px 16px rgba(219, 39, 119, 0.4)',
          flexShrink: 0
        }}>
          {icon}
        </div>
        <div>
          <h1 style={{ fontSize: '1.65rem', fontWeight: '900', margin: 0, color: 'white', letterSpacing: '-0.02em' }}>
            {title}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.85)', fontSize: '0.86rem', margin: '0.15rem 0 0', fontWeight: '500' }}>
            {subtitle}
          </p>
        </div>
      </div>
      {actions && (
        <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', position: 'relative', zIndex: 1 }}>
          {actions}
        </div>
      )}
    </div>
  );
}
