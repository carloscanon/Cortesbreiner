'use client';

import React from 'react';
import { usePathname } from 'next/navigation';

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

  // Completely isolate /scanner, /pos/remote-scanner, and /shop (which has its own Command Center shell)
  if (pathname?.startsWith('/scanner') || pathname?.startsWith('/pos/remote-scanner') || pathname?.startsWith('/shop')) {
    return <>{children}</>;
  }

  return (
    <div className="app-container">
      {sidebar}
      <main className="main-content">
        {navbar}
        {children}
      </main>
    </div>
  );
}
