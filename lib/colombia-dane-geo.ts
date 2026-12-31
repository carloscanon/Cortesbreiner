export interface DaneGeoPoint {
  code: string;
  city: string;
  lat: number;
  lng: number;
}

export const COLOMBIA_DANE_COORDS: DaneGeoPoint[] = [
  { code: '11001000', city: 'BOGOTA', lat: 4.60971, lng: -74.08175 },
  { code: '25754000', city: 'SOACHA', lat: 4.57937, lng: -74.21682 },
  { code: '25758000', city: 'SOPO', lat: 4.90694, lng: -73.94083 },
  { code: '25151000', city: 'CAQUEZA', lat: 4.40556, lng: -73.94861 },
  { code: '15299000', city: 'GARAGOA', lat: 5.0825, lng: -73.36333 },
  { code: '41551000', city: 'PITALITO', lat: 1.85371, lng: -76.05071 },
  { code: '05001000', city: 'MEDELLIN', lat: 6.2442, lng: -75.58121 },
  { code: '76001000', city: 'CALI', lat: 3.45165, lng: -76.53199 },
  { code: '08001000', city: 'BARRANQUILLA', lat: 10.96854, lng: -74.78132 },
  { code: '68001000', city: 'BUCARAMANGA', lat: 7.12539, lng: -73.1198 },
  { code: '25175000', city: 'CHIA', lat: 4.86157, lng: -74.03252 },
  { code: '25286000', city: 'FUNZA', lat: 4.71638, lng: -74.21194 },
  { code: '25473000', city: 'MOSQUERA', lat: 4.70592, lng: -74.23021 },
  { code: '25430000', city: 'MADRID', lat: 4.73245, lng: -74.26419 },
  { code: '25899000', city: 'ZIPAQUIRA', lat: 5.02209, lng: -74.00481 },
  { code: '13001000', city: 'CARTAGENA', lat: 10.39105, lng: -75.47943 },
  { code: '66001000', city: 'PEREIRA', lat: 4.81333, lng: -75.69611 },
  { code: '17001000', city: 'MANIZALES', lat: 5.06889, lng: -75.51738 },
  { code: '73001000', city: 'IBAGUE', lat: 4.43889, lng: -75.23222 },
  { code: '50001000', city: 'VILLAVICENCIO', lat: 4.142, lng: -73.62664 },
];

export function resolveDaneGeo(cityOrCode?: string | null): DaneGeoPoint {
  const raw = String(cityOrCode || '').trim().toUpperCase();
  if (!raw) return COLOMBIA_DANE_COORDS[0];

  const byCode = COLOMBIA_DANE_COORDS.find((d) => d.code === raw);
  if (byCode) return byCode;

  const cleanCity = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split('(')[0]
    .trim();

  const byCity = COLOMBIA_DANE_COORDS.find(
    (d) => cleanCity.includes(d.city) || d.city.includes(cleanCity)
  );
  if (byCity) return byCity;

  return COLOMBIA_DANE_COORDS[0];
}

export function interpolatePositionByStage(
  origin: DaneGeoPoint,
  dest: DaneGeoPoint,
  statusOrStage?: string | number | null
): { lat: number; lng: number; progress: number } {
  const s = String(statusOrStage || '').toLowerCase();
  let progress = 0.15;

  if (s === '8' || s.includes('entregada') || s === 'delivered') progress = 1.0;
  else if (s === '6' || s.includes('distribuci')) progress = 0.86;
  else if (s === '5' || s.includes('terminal destino')) progress = 0.72;
  else if (s === '3' || s.includes('transporte') || s === 'dispatched' || s === 'in_transit') progress = 0.52;
  else if (s === '2' || s.includes('terminal origen')) progress = 0.34;
  else if (s === '1' || s.includes('recogida')) progress = 0.2;
  else if (s === '15' || s.includes('remitente') || s === 'label_created') progress = 0.08;

  // Si origen y destino son la misma ciudad (ej. Bogotá -> Bogotá), desplazar levemente para visualizar ruta urbana
  const samePoint = Math.abs(origin.lat - dest.lat) < 0.002 && Math.abs(origin.lng - dest.lng) < 0.002;
  const effDestLat = samePoint ? dest.lat + 0.055 : dest.lat;
  const effDestLng = samePoint ? dest.lng - 0.045 : dest.lng;

  return {
    lat: origin.lat + (effDestLat - origin.lat) * progress,
    lng: origin.lng + (effDestLng - origin.lng) * progress,
    progress,
  };
}
