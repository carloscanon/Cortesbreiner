export interface DivipolaCity {
  code: string;
  name: string;
  department: string;
  deptCode: string;
  lat: number;
  lng: number;
  svgX: number;
  svgY: number;
  aliases?: string[];
}

export interface NormalizedGeo {
  matched: boolean;
  divipolaCode: string | null;
  city: string;
  department: string;
  deptCode: string | null;
  lat: number | null;
  lng: number | null;
  svgX: number;
  svgY: number;
}

export const COLOMBIA_DEPARTMENTS: Array<{ code: string; name: string; aliases?: string[] }> = [
  { code: '11', name: 'Bogotá D.C.', aliases: ['bogota', 'bogota d c', 'distrito capital', 'santafe de bogota'] },
  { code: '05', name: 'Antioquia' },
  { code: '76', name: 'Valle del Cauca', aliases: ['valle'] },
  { code: '08', name: 'Atlántico', aliases: ['atlantico'] },
  { code: '13', name: 'Bolívar', aliases: ['bolivar'] },
  { code: '68', name: 'Santander' },
  { code: '25', name: 'Cundinamarca' },
  { code: '66', name: 'Risaralda' },
  { code: '17', name: 'Caldas' },
  { code: '63', name: 'Quindío', aliases: ['quindio'] },
  { code: '73', name: 'Tolima' },
  { code: '47', name: 'Magdalena' },
  { code: '54', name: 'Norte de Santander' },
  { code: '50', name: 'Meta' },
  { code: '41', name: 'Huila' },
  { code: '52', name: 'Nariño', aliases: ['narino'] },
  { code: '19', name: 'Cauca' },
  { code: '23', name: 'Córdoba', aliases: ['cordoba'] },
  { code: '20', name: 'Cesar' },
  { code: '15', name: 'Boyacá', aliases: ['boyaca'] },
  { code: '70', name: 'Sucre' },
  { code: '44', name: 'La Guajira', aliases: ['guajira'] },
  { code: '85', name: 'Casanare' },
  { code: '18', name: 'Caquetá', aliases: ['caqueta'] },
  { code: '27', name: 'Chocó', aliases: ['choco'] },
  { code: '86', name: 'Putumayo' },
  { code: '81', name: 'Arauca' },
  { code: '88', name: 'San Andrés y Providencia', aliases: ['san andres'] },
  { code: '91', name: 'Amazonas' },
  { code: '95', name: 'Guaviare' },
  { code: '94', name: 'Guainía', aliases: ['guainia'] },
  { code: '97', name: 'Vaupés', aliases: ['vaupes'] },
  { code: '99', name: 'Vichada' },
];

export const DIVIPOLA_CITIES: DivipolaCity[] = [
  { code: '11001', name: 'Bogotá D.C.', department: 'Bogotá D.C.', deptCode: '11', lat: 4.711, lng: -74.0721, svgX: 152, svgY: 175, aliases: ['bogota', 'bogota dc', 'bogota d c', 'santafe de bogota'] },
  { code: '05001', name: 'Medellín', department: 'Antioquia', deptCode: '05', lat: 6.2442, lng: -75.5812, svgX: 118, svgY: 138, aliases: ['medellin'] },
  { code: '76001', name: 'Cali', department: 'Valle del Cauca', deptCode: '76', lat: 3.4516, lng: -76.532, svgX: 96, svgY: 215, aliases: ['santiago de cali'] },
  { code: '08001', name: 'Barranquilla', department: 'Atlántico', deptCode: '08', lat: 10.9685, lng: -74.7813, svgX: 134, svgY: 42 },
  { code: '13001', name: 'Cartagena', department: 'Bolívar', deptCode: '13', lat: 10.391, lng: -75.4794, svgX: 118, svgY: 52, aliases: ['cartagena de indias'] },
  { code: '68001', name: 'Bucaramanga', department: 'Santander', deptCode: '68', lat: 7.1193, lng: -73.1227, svgX: 168, svgY: 116 },
  { code: '66001', name: 'Pereira', department: 'Risaralda', deptCode: '66', lat: 4.8133, lng: -75.6961, svgX: 114, svgY: 168 },
  { code: '47001', name: 'Santa Marta', department: 'Magdalena', deptCode: '47', lat: 11.2408, lng: -74.199, svgX: 148, svgY: 36 },
  { code: '54001', name: 'Cúcuta', department: 'Norte de Santander', deptCode: '54', lat: 7.8939, lng: -72.5078, svgX: 185, svgY: 98, aliases: ['cucuta', 'san jose de cucuta'] },
  { code: '73001', name: 'Ibagué', department: 'Tolima', deptCode: '73', lat: 4.4389, lng: -75.2322, svgX: 126, svgY: 185, aliases: ['ibague'] },
  { code: '17001', name: 'Manizales', department: 'Caldas', deptCode: '17', lat: 5.0703, lng: -75.5138, svgX: 120, svgY: 160 },
  { code: '63001', name: 'Armenia', department: 'Quindío', deptCode: '63', lat: 4.5339, lng: -75.6811, svgX: 114, svgY: 178 },
  { code: '50001', name: 'Villavicencio', department: 'Meta', deptCode: '50', lat: 4.142, lng: -73.6266, svgX: 168, svgY: 192 },
  { code: '41001', name: 'Neiva', department: 'Huila', deptCode: '41', lat: 2.9273, lng: -75.2819, svgX: 124, svgY: 224 },
  { code: '52001', name: 'Pasto', department: 'Nariño', deptCode: '52', lat: 1.2136, lng: -77.2811, svgX: 84, svgY: 274, aliases: ['san juan de pasto'] },
  { code: '19001', name: 'Popayán', department: 'Cauca', deptCode: '19', lat: 2.4448, lng: -76.6147, svgX: 94, svgY: 242, aliases: ['popayan'] },
  { code: '23001', name: 'Montería', department: 'Córdoba', deptCode: '23', lat: 8.7479, lng: -75.8814, svgX: 112, svgY: 80, aliases: ['monteria'] },
  { code: '20001', name: 'Valledupar', department: 'Cesar', deptCode: '20', lat: 10.4631, lng: -73.2532, svgX: 164, svgY: 54 },
  { code: '15001', name: 'Tunja', department: 'Boyacá', deptCode: '15', lat: 5.5353, lng: -73.3678, svgX: 162, svgY: 154 },
  { code: '70001', name: 'Sincelejo', department: 'Sucre', deptCode: '70', lat: 9.3047, lng: -75.3978, svgX: 120, svgY: 70 },
  { code: '44001', name: 'Riohacha', department: 'La Guajira', deptCode: '44', lat: 11.5444, lng: -72.9072, svgX: 175, svgY: 28 },
  { code: '85001', name: 'Yopal', department: 'Casanare', deptCode: '85', lat: 5.3378, lng: -72.3959, svgX: 192, svgY: 162 },
  { code: '18001', name: 'Florencia', department: 'Caquetá', deptCode: '18', lat: 1.6144, lng: -75.6062, svgX: 122, svgY: 262 },
  { code: '27001', name: 'Quibdó', department: 'Chocó', deptCode: '27', lat: 5.6947, lng: -76.6611, svgX: 90, svgY: 148, aliases: ['quibdo'] },
  { code: '86001', name: 'Mocoa', department: 'Putumayo', deptCode: '86', lat: 1.1528, lng: -76.6521, svgX: 98, svgY: 278 },
  { code: '81001', name: 'Arauca', department: 'Arauca', deptCode: '81', lat: 7.0847, lng: -70.7591, svgX: 222, svgY: 120 },
  { code: '91001', name: 'Leticia', department: 'Amazonas', deptCode: '91', lat: -4.2153, lng: -69.9406, svgX: 158, svgY: 336 },
  { code: '88001', name: 'San Andrés', department: 'San Andrés y Providencia', deptCode: '88', lat: 12.5847, lng: -81.7006, svgX: 46, svgY: 36, aliases: ['san andres'] },
  // Área Metropolitana & Ciudades intermedias clave
  { code: '05266', name: 'Envigado', department: 'Antioquia', deptCode: '05', lat: 6.1759, lng: -75.5917, svgX: 118, svgY: 142 },
  { code: '05360', name: 'Itagüí', department: 'Antioquia', deptCode: '05', lat: 6.1846, lng: -75.5991, svgX: 116, svgY: 141, aliases: ['itagui'] },
  { code: '05088', name: 'Bello', department: 'Antioquia', deptCode: '05', lat: 6.3373, lng: -75.5579, svgX: 120, svgY: 134 },
  { code: '05631', name: 'Sabaneta', department: 'Antioquia', deptCode: '05', lat: 6.1515, lng: -75.6166, svgX: 117, svgY: 144 },
  { code: '05615', name: 'Rionegro', department: 'Antioquia', deptCode: '05', lat: 6.1552, lng: -75.3737, svgX: 124, svgY: 140 },
  { code: '25754', name: 'Soacha', department: 'Cundinamarca', deptCode: '25', lat: 4.5794, lng: -74.2168, svgX: 148, svgY: 180 },
  { code: '25175', name: 'Chía', department: 'Cundinamarca', deptCode: '25', lat: 4.8616, lng: -74.0586, svgX: 153, svgY: 170, aliases: ['chia'] },
  { code: '25899', name: 'Zipaquirá', department: 'Cundinamarca', deptCode: '25', lat: 5.0221, lng: -74.0048, svgX: 155, svgY: 165, aliases: ['zipaquira'] },
  { code: '68276', name: 'Floridablanca', department: 'Santander', deptCode: '68', lat: 7.0622, lng: -73.0864, svgX: 169, svgY: 119 },
  { code: '68307', name: 'Girón', department: 'Santander', deptCode: '68', lat: 7.0682, lng: -73.1698, svgX: 166, svgY: 118, aliases: ['giron'] },
  { code: '68547', name: 'Piedecuesta', department: 'Santander', deptCode: '68', lat: 6.9879, lng: -73.0494, svgX: 170, svgY: 122 },
  { code: '76520', name: 'Palmira', department: 'Valle del Cauca', deptCode: '76', lat: 3.5394, lng: -76.3036, svgX: 100, svgY: 213 },
  { code: '76834', name: 'Tuluá', department: 'Valle del Cauca', deptCode: '76', lat: 4.0847, lng: -76.1954, svgX: 103, svgY: 196, aliases: ['tulua'] },
  { code: '76364', name: 'Jamundí', department: 'Valle del Cauca', deptCode: '76', lat: 3.2607, lng: -76.535, svgX: 95, svgY: 221, aliases: ['jamundi'] },
  { code: '76892', name: 'Yumbo', department: 'Valle del Cauca', deptCode: '76', lat: 3.5823, lng: -76.4915, svgX: 96, svgY: 210 },
  { code: '08758', name: 'Soledad', department: 'Atlántico', deptCode: '08', lat: 10.9184, lng: -74.7646, svgX: 135, svgY: 45 },
  { code: '66170', name: 'Dosquebradas', department: 'Risaralda', deptCode: '66', lat: 4.8364, lng: -75.6722, svgX: 115, svgY: 166 },
];

export function normalizeGeoText(str: string): string {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeGeoLocation(rawCity?: string | null, rawProvince?: string | null): NormalizedGeo {
  const cNorm = normalizeGeoText(rawCity || '');
  const pNorm = normalizeGeoText(rawProvince || '');

  // 1. Exact or alias match on city
  for (const c of DIVIPOLA_CITIES) {
    const nameNorm = normalizeGeoText(c.name);
    if (cNorm === nameNorm || (c.aliases && c.aliases.some(a => normalizeGeoText(a) === cNorm))) {
      return {
        matched: true,
        divipolaCode: c.code,
        city: c.name,
        department: c.department,
        deptCode: c.deptCode,
        lat: c.lat,
        lng: c.lng,
        svgX: c.svgX,
        svgY: c.svgY
      };
    }
  }

  // 2. Partial match on city (e.g., "Bogota, Colombia")
  if (cNorm) {
    for (const c of DIVIPOLA_CITIES) {
      const nameNorm = normalizeGeoText(c.name);
      if (cNorm.includes(nameNorm) || nameNorm.includes(cNorm)) {
        return {
          matched: true,
          divipolaCode: c.code,
          city: c.name,
          department: c.department,
          deptCode: c.deptCode,
          lat: c.lat,
          lng: c.lng,
          svgX: c.svgX,
          svgY: c.svgY
        };
      }
    }
  }

  // 3. Match department only
  const matchedDept = COLOMBIA_DEPARTMENTS.find(d => {
    const dNorm = normalizeGeoText(d.name);
    return pNorm === dNorm || (d.aliases && d.aliases.some(a => normalizeGeoText(a) === pNorm));
  });

  return {
    matched: false,
    divipolaCode: null,
    city: (rawCity || rawProvince || 'Sin ubicación').trim(),
    department: matchedDept ? matchedDept.name : (rawProvince || 'Sin homologar').trim(),
    deptCode: matchedDept ? matchedDept.code : null,
    lat: null,
    lng: null,
    svgX: 150,
    svgY: 175
  };
}
