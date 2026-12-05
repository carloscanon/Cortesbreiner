'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MapPin, Globe2, ArrowRight } from 'lucide-react';

export interface GeoItem {
  city: string;
  province: string;
  count: number;
  revenue: number;
}

const CITY_COORDS: Record<string, { x: number; y: number }> = {
  bogota: { x: 152, y: 175 },
  medellin: { x: 118, y: 138 },
  cali: { x: 96, y: 215 },
  barranquilla: { x: 134, y: 42 },
  cartagena: { x: 118, y: 52 },
  santa_marta: { x: 148, y: 36 },
  bucaramanga: { x: 168, y: 116 },
  cucuta: { x: 185, y: 98 },
  pereira: { x: 114, y: 168 },
  manizales: { x: 120, y: 160 },
  armenia: { x: 114, y: 178 },
  ibague: { x: 126, y: 185 },
  villavicencio: { x: 168, y: 192 },
  neiva: { x: 124, y: 224 },
  pasto: { x: 84, y: 274 },
  popayan: { x: 94, y: 242 },
  monteria: { x: 112, y: 80 },
  valledupar: { x: 164, y: 54 },
  tunja: { x: 162, y: 154 },
  sincelejo: { x: 120, y: 70 },
  antioquia: { x: 118, y: 138 },
  cundinamarca: { x: 152, y: 175 },
  valle: { x: 96, y: 215 },
  atlantico: { x: 134, y: 42 },
  bolivar: { x: 118, y: 52 },
  santander: { x: 168, y: 116 },
};

function normalizeKey(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

function getCoords(item: GeoItem): { x: number; y: number } {
  const cKey = normalizeKey(item.city);
  if (CITY_COORDS[cKey]) return CITY_COORDS[cKey];
  const pKey = normalizeKey(item.province);
  if (CITY_COORDS[pKey]) return CITY_COORDS[pKey];
  // Deterministic fallback inside central Colombia
  let hash = 0;
  for (let i = 0; i < cKey.length; i++) hash = (hash * 31 + cKey.charCodeAt(i)) % 1000;
  return { x: 105 + (hash % 80), y: 110 + ((hash * 7) % 120) };
}

export default function ColombiaSalesMap({ geoSummary }: { geoSummary: GeoItem[] }) {
  const [hovered, setHovered] = useState<GeoItem | null>(null);

  const totalOrders = geoSummary.reduce((acc, g) => acc + g.count, 0);
  const maxCount = Math.max(1, ...geoSummary.map(g => g.count));
  const topList = geoSummary.slice(0, 8);

  return (
    <div style={{ backgroundColor: 'white', borderRadius: '16px', padding: '1.15rem 1.25rem', border: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.9rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Globe2 size={17} color="#80082E" />
          <div>
            <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '900', color: '#0f172a' }}>
              Alcance Nacional en Colombia
            </h2>
            <p style={{ margin: 0, fontSize: '0.72rem', color: '#64748b' }}>
              Distribución geográfica de pedidos por ciudad y departamento
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: '800', color: '#80082E', backgroundColor: '#fff1f2', padding: '0.25rem 0.65rem', borderRadius: '999px' }}>
            {geoSummary.length} {geoSummary.length === 1 ? 'ciudad' : 'ciudades'} con ventas
          </span>
          <Link
            href="/shop/geocommerce"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.32rem 0.75rem',
              borderRadius: '999px',
              backgroundColor: '#80082E',
              color: 'white',
              fontSize: '0.72rem',
              fontWeight: '800',
              textDecoration: 'none'
            }}
          >
            Abrir GeoCommerce <ArrowRight size={12} />
          </Link>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 280px) 1fr', gap: '1.1rem', alignItems: 'center' }}>
        {/* Stylized Colombia SVG Map */}
        <div style={{ position: 'relative', backgroundColor: '#f8fafc', borderRadius: '14px', padding: '0.75rem', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'center' }}>
          <svg viewBox="0 0 300 360" style={{ width: '100%', maxWidth: '240px', height: 'auto' }}>
            {/* Stylized Colombia silhouette */}
            <path
              d="M142,20 L168,26 L186,44 L178,66 L196,86 L204,114 L236,128 L254,158 L244,196 L220,218 L216,256 L194,282 L174,316 L154,344 L132,318 L118,286 L92,282 L72,258 L76,222 L88,184 L82,146 L94,108 L108,74 L126,42 Z"
              fill="#fce7f3"
              stroke="#be185d"
              strokeOpacity="0.35"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {geoSummary.map(item => {
              const { x, y } = getCoords(item);
              const r = 4.5 + (item.count / maxCount) * 8.5;
              const isHov = hovered?.city === item.city && hovered?.province === item.province;
              return (
                <g
                  key={`${item.city}-${item.province}`}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHovered(item)}
                  onMouseLeave={() => setHovered(null)}
                >
                  <circle cx={x} cy={y} r={r + 4} fill="#e11d48" fillOpacity={isHov ? 0.28 : 0.14} />
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill={isHov ? '#80082E' : '#e11d48'}
                    stroke="#ffffff"
                    strokeWidth="1.8"
                  />
                </g>
              );
            })}
          </svg>

          {hovered && (
            <div
              style={{
                position: 'absolute',
                bottom: '0.6rem',
                left: '0.6rem',
                right: '0.6rem',
                backgroundColor: '#0f172a',
                color: 'white',
                borderRadius: '10px',
                padding: '0.45rem 0.65rem',
                fontSize: '0.72rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                boxShadow: '0 6px 16px rgba(15,23,42,0.25)'
              }}
            >
              <span style={{ fontWeight: '800' }}>{hovered.city}</span>
              <span style={{ color: '#fda4af', fontWeight: '800' }}>
                {hovered.count} ped. • COP ${Number(hovered.revenue || 0).toLocaleString('es-CO')}
              </span>
            </div>
          )}
        </div>

        {/* Ranked City / Region Breakdown */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {topList.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.78rem', backgroundColor: '#f8fafc', borderRadius: '12px' }}>
              Aún no hay pedidos con ciudad registrada. Sincroniza tus pedidos de Shopify para visualizar el alcance en Colombia.
            </div>
          ) : (
            topList.map((item, idx) => {
              const pct = totalOrders > 0 ? Math.round((item.count / totalOrders) * 100) : 0;
              return (
                <div
                  key={`${item.city}-${item.province}`}
                  onMouseEnter={() => setHovered(item)}
                  onMouseLeave={() => setHovered(null)}
                  style={{
                    padding: '0.5rem 0.7rem',
                    borderRadius: '10px',
                    backgroundColor: hovered?.city === item.city ? '#fff1f2' : '#f8fafc',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.28rem',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: '800', color: '#0f172a' }}>
                      <MapPin size={13} color="#e11d48" />
                      {idx + 1}. {item.city}
                      {item.province && item.province !== item.city && (
                        <span style={{ fontWeight: '600', color: '#64748b', fontSize: '0.7rem' }}>({item.province})</span>
                      )}
                    </span>
                    <span style={{ fontWeight: '800', color: '#0f172a' }}>
                      {item.count} <span style={{ color: '#64748b', fontWeight: '600' }}>({pct}%)</span> • COP ${Number(item.revenue || 0).toLocaleString('es-CO')}
                    </span>
                  </div>
                  <div style={{ width: '100%', height: '5px', backgroundColor: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${Math.max(4, pct)}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #80082E 0%, #e11d48 100%)',
                        borderRadius: '999px'
                      }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
