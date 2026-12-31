'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Plus, Minus, Crosshair, Radio, Navigation } from 'lucide-react';

export interface MapShipmentItem {
  trackingNumber: string;
  orderNumber?: string | null;
  destinatario?: string | null;
  ciudad?: string | null;
  origen?: string | null;
  estadoActual?: string | null;
  status?: string;
  origin_lat: number;
  origin_lng: number;
  dest_lat: number;
  dest_lng: number;
  current_lat: number;
  current_lng: number;
  progress: number;
  createdAt?: string;
}

interface LiveShipmentMapProps {
  guides: MapShipmentItem[];
  selectedGuide: MapShipmentItem | null;
  corridor: string;
  theme?: 'dark' | 'light';
  onCorridorChange: (c: string) => void;
  onSelectGuide: (g: MapShipmentItem) => void;
  onInspectEvidence?: (trackingNumber: string) => void;
}

export function LiveShipmentMap({
  guides,
  selectedGuide,
  corridor,
  theme = 'dark',
  onCorridorChange,
  onSelectGuide,
  onInspectEvidence,
}: LiveShipmentMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const [tilesLoaded, setTilesLoaded] = useState(false);

  const active = selectedGuide || guides[0] || null;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [4.62, -74.08],
      zoom: 11,
      zoomControl: false,
      attributionControl: false,
    });

    const tileLayer = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      { maxZoom: 19 }
    );
    tileLayer.on('load', () => setTilesLoaded(true));
    tileLayer.addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // Dibujar nodos secundarios de otras guías del corredor
    for (const g of guides.slice(0, 15)) {
      if (active && g.trackingNumber === active.trackingNumber) continue;
      const dot = L.circleMarker([g.current_lat, g.current_lng], {
        radius: 5,
        color: '#80082E',
        fillColor: '#FF5A6E',
        fillOpacity: 0.55,
        weight: 1.5,
      });
      dot.bindTooltip(`${g.trackingNumber} · ${g.destinatario || g.ciudad || 'Envío'}`, {
        direction: 'top',
      });
      dot.on('click', () => onSelectGuide(g));
      dot.addTo(group);
    }

    if (!active) return;

    const origLatLng: [number, number] = [active.origin_lat, active.origin_lng];
    const destLatLng: [number, number] = [active.dest_lat, active.dest_lng];
    const currLatLng: [number, number] = [active.current_lat, active.current_lng];

    // Curva cuadrática simulada mediante punto medio desplazado
    const midLat = (origLatLng[0] + destLatLng[0]) / 2 + 0.015;
    const midLng = (origLatLng[1] + destLatLng[1]) / 2 - 0.012;

    const routeLine = L.polyline([origLatLng, [midLat, midLng], destLatLng], {
      color: '#FF5A6E',
      weight: 3,
      opacity: 0.85,
      dashArray: '8 8',
      className: 'brainer-animated-route',
    });
    routeLine.addTo(group);

    // Marcador Terminal Origen
    const originMarker = L.circleMarker(origLatLng, {
      radius: 7,
      color: '#F43F5E',
      fillColor: '#80082E',
      fillOpacity: 0.95,
      weight: 2,
    }).addTo(group);
    originMarker.bindPopup(
      `<div style="font-family:sans-serif;min-width:170px;color:#0f172a;">
        <div style="font-weight:900;color:#80082E;margin-bottom:3px;">Terminal Origen</div>
        <div style="font-size:12px;"><strong>${active.origen || 'BOGOTA(CUN)'}</strong></div>
        <div style="font-size:11px;color:#475569;">Guía ${active.trackingNumber}</div>
      </div>`
    );

    // Marcador Destino
    const destMarker = L.circleMarker(destLatLng, {
      radius: 7,
      color: '#10B981',
      fillColor: '#065F46',
      fillOpacity: 0.95,
      weight: 2,
    }).addTo(group);
    destMarker.bindPopup(
      `<div style="font-family:sans-serif;min-width:180px;color:#0f172a;">
        <div style="font-weight:900;color:#065F46;margin-bottom:3px;">Destino</div>
        <div style="font-size:12px;"><strong>${active.destinatario || 'Cliente'}</strong></div>
        <div style="font-size:11px;color:#475569;">${active.ciudad || 'Destino'}</div>
      </div>`
    );

    // Marcador Vehículo en Tránsito con halo radar pulsante
    const vehicleIcon = L.divIcon({
      className: 'brainer-vehicle-marker',
      html: `
        <div style="position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;">
          <span style="position:absolute;inset:0;border-radius:999px;background:rgba(255,90,110,0.45);animation:brainerRadar 1.8s infinite ease-out;"></span>
          <span style="position:relative;width:16px;height:16px;border-radius:999px;background:#FF5A6E;border:2.5px solid #fff;box-shadow:0 0 12px #FF5A6E;"></span>
        </div>
      `,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });

    const vehicleMarker = L.marker(currLatLng, { icon: vehicleIcon }).addTo(group);
    const popupHtml = `
      <div style="font-family:sans-serif;min-width:190px;color:#0f172a;">
        <div style="font-weight:900;color:#80082E;margin-bottom:3px;">Punto Actual · ${active.trackingNumber}</div>
        <div style="font-size:12px;font-weight:700;">${active.estadoActual || active.status || 'En tránsito'}</div>
        <div style="font-size:11px;color:#475569;margin-top:2px;">${active.ciudad || 'Colombia'} · Avance ${Math.round((active.progress || 0) * 100)}%</div>
      </div>
    `;
    vehicleMarker.bindPopup(popupHtml);
    if (onInspectEvidence) {
      vehicleMarker.on('dblclick', () => onInspectEvidence(active.trackingNumber));
    }

    const bounds = L.latLngBounds([origLatLng, currLatLng, destLatLng]);
    map.fitBounds(bounds, { padding: [45, 45], maxZoom: 12 });
  }, [active, guides, onSelectGuide, onInspectEvidence]);

  const handleCenterVehicle = () => {
    if (!mapRef.current || !active) return;
    mapRef.current.setView([active.current_lat, active.current_lng], 12, { animate: true });
  };

  return (
    <div
      style={{
        position: 'relative',
        borderRadius: '14px',
        overflow: 'hidden',
        border: '1px solid rgba(255, 90, 110, 0.22)',
        backgroundColor: '#0E0A0C',
        minHeight: '340px',
        height: '100%',
      }}
    >
      <style>{`
        @keyframes brainerRadar {
          0% { transform: scale(0.7); opacity: 0.9; }
          100% { transform: scale(2.1); opacity: 0; }
        }
        @keyframes brainerDash {
          to { stroke-dashoffset: -32; }
        }
        .brainer-animated-route {
          animation: brainerDash 1.4s linear infinite;
        }
        ${
          theme === 'dark'
            ? `.leaflet-tile-pane { filter: invert(100%) hue-rotate(180deg) brightness(90%) contrast(95%) saturate(75%); }`
            : `.leaflet-tile-pane { filter: none; }`
        }
      `}</style>

      {/* Skeleton mientras cargan tiles */}
      {!tilesLoaded && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 5,
            background: 'linear-gradient(135deg, #140E11 0%, #1F1218 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#FDA4AF',
            fontSize: '0.78rem',
            fontWeight: 700,
          }}
        >
          Cargando mapa satelital oscuro...
        </div>
      )}

      {/* Barra superior flotante */}
      <div
        style={{
          position: 'absolute',
          top: '10px',
          left: '10px',
          right: '10px',
          zIndex: 400,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.4rem',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            pointerEvents: 'auto',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.3rem 0.65rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(20, 14, 17, 0.85)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(255, 90, 110, 0.35)',
            color: '#FFE4E6',
            fontSize: '0.7rem',
            fontWeight: 800,
          }}
        >
          <Radio size={12} color="#FF5A6E" />
          <span>● En Movimiento</span>
          {active && (
            <span style={{ color: '#FDA4AF' }}>
              · {active.trackingNumber}
            </span>
          )}
        </div>

        <div
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            gap: '0.25rem',
            backgroundColor: 'rgba(20, 14, 17, 0.85)',
            backdropFilter: 'blur(8px)',
            padding: '0.2rem',
            borderRadius: '8px',
            border: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          {[
            { id: 'all', label: 'Todos' },
            { id: 'bogota-soacha', label: 'Bog–Soacha' },
            { id: 'bogota-sopo', label: 'Bog–Sopó' },
            { id: 'nacional', label: 'Nacional' },
          ].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onCorridorChange(c.id)}
              style={{
                padding: '0.22rem 0.5rem',
                borderRadius: '6px',
                border: 'none',
                fontSize: '0.66rem',
                fontWeight: 700,
                cursor: 'pointer',
                backgroundColor: corridor === c.id ? '#80082E' : 'transparent',
                color: corridor === c.id ? '#FFFFFF' : '#CBD5E1',
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Controles de Zoom + Centrar */}
      <div
        style={{
          position: 'absolute',
          bottom: '12px',
          right: '12px',
          zIndex: 400,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.35rem',
        }}
      >
        <button
          type="button"
          title="Acercar"
          onClick={() => mapRef.current?.zoomIn()}
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '8px',
            border: '1px solid rgba(255,255,255,0.15)',
            backgroundColor: 'rgba(20, 14, 17, 0.88)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Plus size={14} />
        </button>
        <button
          type="button"
          title="Alejar"
          onClick={() => mapRef.current?.zoomOut()}
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '8px',
            border: '1px solid rgba(255,255,255,0.15)',
            backgroundColor: 'rgba(20, 14, 17, 0.88)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          title="Centrar en vehículo"
          onClick={handleCenterVehicle}
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '8px',
            border: '1px solid rgba(255, 90, 110, 0.45)',
            backgroundColor: 'rgba(128, 8, 46, 0.9)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Crosshair size={14} />
        </button>
      </div>

      {/* Info inferior izquierda */}
      {active && (
        <div
          style={{
            position: 'absolute',
            bottom: '12px',
            left: '12px',
            zIndex: 400,
            padding: '0.45rem 0.7rem',
            borderRadius: '9px',
            backgroundColor: 'rgba(20, 14, 17, 0.88)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(255,255,255,0.1)',
            color: '#E2E8F0',
            fontSize: '0.7rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <Navigation size={12} color="#FF5A6E" />
          <span>
            <strong>{active.origen || 'BOGOTA'}</strong> ➔ <strong>{active.ciudad || 'Destino'}</strong>
          </span>
        </div>
      )}

      <div ref={containerRef} style={{ width: '100%', height: '100%', minHeight: '340px' }} />
    </div>
  );
}
