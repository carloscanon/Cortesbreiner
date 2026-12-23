'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function AppLayoutWrapper({
  children,
  sidebar,
  navbar
}: {
  children: React.ReactNode;
  sidebar: React.ReactNode;
  navbar: React.ReactNode;
}) {
  const pathname = usePathname();
  const [modernCards, setModernCards] = useState(false);

  useEffect(() => {
    supabase
      .from('company_params')
      .select('value')
      .eq('name', 'quality_modern_view')
      .maybeSingle()
      .then(({ data }) => {
        setModernCards(data?.value === 'true');
      });

    const onSwitchChange = (e: Event) => {
      const detail = (e as CustomEvent<boolean>).detail;
      setModernCards(Boolean(detail));
    };
    window.addEventListener('quality-modern-view-changed', onSwitchChange);
    return () => window.removeEventListener('quality-modern-view-changed', onSwitchChange);
  }, []);

  // Completely isolate /scanner, /pos/remote-scanner, and /shop (which has its own Command Center shell)
  if (pathname?.startsWith('/scanner') || pathname?.startsWith('/pos/remote-scanner') || pathname?.startsWith('/shop')) {
    return <>{children}</>;
  }

  return (
    <div className={`app-container ${modernCards ? 'modern-erp-cards' : ''}`}>
      {sidebar}
      <main className="main-content">
        {navbar}
        {children}
      </main>
    </div>
  );
}
