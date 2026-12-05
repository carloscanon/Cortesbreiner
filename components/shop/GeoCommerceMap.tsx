'use client';

import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import {
  ZoomIn, ZoomOut, RotateCcw, Maximize2, Minimize2,
  Sun, Moon, Flame
} from 'lucide-react';

export type MetricKey =
  | 'sales'
  | 'orders'
  | 'units'
  | 'collected'
  | 'avgTicket'
  | 'uniqueCustomers'
  | 'pendingDispatch'
  | 'dispatched'
  | 'returnedUnits';

export interface GeoCityMetric {
  key: string;
  divipolaCode: string | null;
  matched: boolean;
  city: string;
  department: string;
  deptCode: string | null;
  lat: number | null;
  lng: number | null;
  svgX: number;
  svgY: number;
  orders: number;
  units: number;
  sales: number;
  collected: number;
  pendingPayment: number;
  avgTicket: number;
  sharePct: number;
  uniqueCustomers: number;
  pendingDispatch: number;
  dispatched: number;
  returnedUnits: number;
}

export const METRIC_LABELS: Record<MetricKey, string> = {
  sales: 'Valor total de ventas (COP)',
  orders: 'Cantidad de pedidos',
  units: 'Prendas vendidas',
  collected: 'Dinero recaudado (COP)',
  avgTicket: 'Ticket promedio (COP)',
  uniqueCustomers: 'Clientes únicos',
  pendingDispatch: 'Pendientes de despacho',
  dispatched: 'Pedidos despachados',
  returnedUnits: 'Prendas devueltas / novedad',
};

export function formatMetricValue(val: number, metric: MetricKey): string {
  if (metric === 'sales' || metric === 'collected' || metric === 'avgTicket') {
    return `COP $${Number(val || 0).toLocaleString('es-CO')}`;
  }
  return Number(val || 0).toLocaleString('es-CO');
}

const COLOMBIA_CENTER: [number, number] = [4.5709, -74.2973];
const COLOMBIA_ZOOM = 5;

export default function GeoCommerceMap({
  cities,
  metric,
  selectedCity,
  onSelectCity,
}: {
  cities: GeoCityMetric[];
  metric: MetricKey;
  selectedCity: GeoCityMetric | null;
  onSelectCity: (c: GeoCityMetric) => void;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);

  const [darkMode, setDarkMode] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const matchedCities = cities.filter(c => c.matched && c.lat !== null && c.lng !== null);
  const maxVal = Math.max(1, ...matchedCities.map(c => Number(c[metric] || 0)));

  // Initialize Leaflet map once
  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!mapContainerRef.current || mapInstanceRef.current) return;
      const L = (await import('leaflet')).default;
      if (!mounted || !mapContainerRef.current) return;

      const map = L.map(mapContainerRef.current, {
        center: COLOMBIA_CENTER,
        zoom: COLOMBIA_ZOOM,
        zoomControl: false,
        attributionControl: false
      });

      const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
      tileLayerRef.current = L.tileLayer(tileUrl, { maxZoom: 18 }).addTo(map);
      markersLayerRef.current = L.layerGroup().addTo(map);
      mapInstanceRef.current = map;
    })();

    return () => {
      mounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Update tile filter on darkMode toggle (no API key required)
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const pane = mapInstanceRef.current.getPane('tilePane');
    if (pane) {
      pane.style.filter = darkMode
        ? 'invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%)'
        : 'none';
    }
  }, [darkMode]);

  // Update markers when cities, metric, showHeatmap, or selectedCity change
  useEffect(() => {
    (async () => {
      if (!mapInstanceRef.current || !markersLayerRef.current) return;
      const L = (await import('leaflet')).default;
      const layer = markersLayerRef.current;
      layer.clearLayers();

      matchedCities.forEach(c => {
        if (c.lat === null || c.lng === null) return;
        const val = Number(c[metric] || 0);
        const ratio = val / maxVal;
        const radius = 6 + ratio * 16;
        const isSelected = selectedCity?.key === c.key;

        const isPaidCity = c.collected > 0 && c.collected >= c.pendingPayment;
        const markerColor = isSelected ? '#80082E' : isPaidCity ? '#10b981' : '#f59e0b';

        if (showHeatmap) {
          L.circleMarker([c.lat, c.lng], {
            radius: radius * 2.1,
            color: 'transparent',
            fillColor: markerColor,
            fillOpacity: 0.12 + ratio * 0.18,
            interactive: false
          }).addTo(layer);
        }

        const marker = L.circleMarker([c.lat, c.lng], {
          radius,
          color: '#ffffff',
          weight: isSelected ? 2.8 : 1.8,
          fillColor: markerColor,
          fillOpacity: 0.92
        });

        marker.bindTooltip(
          `<div style="font-family:sans-serif;font-size:12px;line-height:1.4;">
            <strong style="font-size:13px;">${c.city}</strong> <span style="color:#64748b;">(${c.department})</span><br/>
            Pedidos: <strong>${c.orders}</strong> • Prendas: <strong>${c.units}</strong><br/>
            Ventas: <strong>COP $${c.sales.toLocaleString('es-CO')}</strong><br/>
            Recaudado: <strong style="color:#16a34a;">COP $${c.collected.toLocaleString('es-CO')}</strong><br/>
            Participación: <strong>${c.sharePct}%</strong>
          </div>`,
          { direction: 'top', offset: [0, -radius] }
        );

        marker.on('click', () => {
          onSelectCity(c);
          mapInstanceRef.current?.flyTo([c.lat!, c.lng!], 8, { duration: 0.6 });
        });

        marker.addTo(layer);
      });
    })();
  }, [cities, metric, showHeatmap, selectedCity, maxVal, matchedCities, onSelectCity]);

  // Invalidate size when fullscreen toggles
  useEffect(() => {
    setTimeout(() => {
      mapInstanceRef.current?.invalidateSize();
    }, 120);
  }, [isFullscreen]);

  const handleReset = () => {
    mapInstanceRef.current?.flyTo(COLOMBIA_CENTER, COLOMBIA_ZOOM, { duration: 0.5 });
  };

  const textCol = darkMode ? '#f8fafc' : '#0f172a';

  return (
    <div
      style={{
        position: isFullscreen ? 'fixed' : 'relative',
        inset: isFullscreen ? 0 : undefined,
        zIndex: isFullscreen ? 60 : 1,
        backgroundColor: darkMode ? '#0b1120' : '#f8fafc',
        borderRadius: isFullscreen ? 0 : '16px',
        border: isFullscreen ? 'none' : '1px solid #e2e8f0',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        height: isFullscreen ? '100vh' : '540px',
        boxShadow: '0 8px 24px rgba(15,23,42,0.06)'
      }}
    >
      {/* Top Map Controls */}
      <div
        style={{
          position: 'absolute',
          top: '0.85rem',
          left: '0.85rem',
          right: '0.85rem',
          zIndex: 450,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          pointerEvents: 'none'
        }}
      >
        <div
          style={{
            pointerEvents: 'auto',
            backgroundColor: darkMode ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.94)',
            backdropFilter: 'blur(8px)',
            padding: '0.4rem 0.75rem',
            borderRadius: '10px',
            border: `1px solid ${darkMode ? 'rgba(255,255,255,0.12)' : '#e2e8f0'}`,
            fontSize: '0.74rem',
            fontWeight: '800',
            color: textCol
          }}
        >
          Colombia • {METRIC_LABELS[metric]}
        </div>

        <div style={{ display: 'flex', gap: '0.35rem', pointerEvents: 'auto' }}>
          {[
            { icon: Flame, title: 'Mapa de calor', active: showHeatmap, onClick: () => setShowHeatmap(v => !v) },
            { icon: darkMode ? Sun : Moon, title: darkMode ? 'Modo claro' : 'Modo oscuro', active: darkMode, onClick: () => setDarkMode(v => !v) },
            { icon: ZoomIn, title: 'Acercar', active: false, onClick: () => mapInstanceRef.current?.zoomIn() },
            { icon: ZoomOut, title: 'Alejar', active: false, onClick: () => mapInstanceRef.current?.zoomOut() },
            { icon: RotateCcw, title: 'Restablecer vista nacional', active: false, onClick: handleReset },
            { icon: isFullscreen ? Minimize2 : Maximize2, title: 'Pantalla completa', active: isFullscreen, onClick: () => setIsFullscreen(v => !v) },
          ].map((btn, i) => {
            const Icon = btn.icon;
            return (
              <button
                key={i}
                type="button"
                title={btn.title}
                onClick={btn.onClick}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  border: `1px solid ${darkMode ? 'rgba(255,255,255,0.15)' : '#cbd5e1'}`,
                  backgroundColor: btn.active ? '#80082E' : darkMode ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.94)',
                  color: btn.active ? 'white' : textCol,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <Icon size={15} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Real Leaflet Map Container */}
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%', zIndex: 1 }} />

      {/* Dynamic Intensity Legend */}
      <div
        style={{
          position: 'absolute',
          bottom: '0.85rem',
          left: '0.85rem',
          zIndex: 450,
          backgroundColor: darkMode ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.94)',
          backdropFilter: 'blur(8px)',
          padding: '0.45rem 0.75rem',
          borderRadius: '10px',
          border: `1px solid ${darkMode ? 'rgba(255,255,255,0.12)' : '#e2e8f0'}`,
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          fontSize: '0.68rem',
          fontWeight: '700',
          color: textCol
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
          <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#10b981', display: 'inline-block' }} />
          Pagado
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
          <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#f59e0b', display: 'inline-block' }} />
          Pendiente
        </span>
        <span style={{ opacity: 0.5 }}>|</span>
        <span>Máx: {formatMetricValue(maxVal, metric)}</span>
      </div>
    </div>
  );
}
