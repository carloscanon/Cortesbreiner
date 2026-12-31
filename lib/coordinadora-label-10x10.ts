'use client';

import bwipjs from 'bwip-js';

export interface Label10x10Data {
  guia: string;
  unidad?: string;
  remitenteNombre?: string;
  remitenteDireccion?: string;
  remitenteCiudad?: string;
  remitenteTel?: string;
  remitentePostal?: string;
  destNombre?: string;
  destDireccion?: string;
  destCiudad?: string;
  destTel?: string;
  fecha?: string;
  referencia?: string;
  observaciones?: string;
  tipoServicio?: string;
  origenCodigo?: string;
  origenSigla?: string;
  destinoCodigo?: string;
  zonaHub?: string;
  equipoReparto?: string;
}

function escapeHtml(val: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildLabelHtml(data: Label10x10Data): string {
  const cleanGuia = String(data.guia || '').split('.')[0].trim();
  const unitCode = `${cleanGuia}.1`;

  let barcodeSvg = '';
  let qrSvg = '';
  try {
    const b = bwipjs as any;
    barcodeSvg = b.toSVG({
      bcid: 'code128',
      text: unitCode,
      scale: 2,
      height: 11,
      includetext: false,
    });
    qrSvg = b.toSVG({
      bcid: 'qrcode',
      text: `https://coordinadora.com/rastreo/rastreo-de-guia/detalle-de-envios/?guia=${cleanGuia}`,
      scale: 3,
    });
  } catch (err) {
    console.error('Error generando códigos bwip-js:', err);
  }

  const fecha = data.fecha || new Date().toISOString().slice(0, 10);
  const ref = data.referencia || '';
  const obs =
    data.observaciones ||
    (ref ? `${ref} · Envío Coordinadora` : 'Envío Coordinadora');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Rótulo 10x10 · ${escapeHtml(unitCode)}</title>
  <style>
    @page {
      size: 100mm 100mm;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 1.5mm;
      width: 100mm;
      height: 98mm;
      max-height: 98mm;
      overflow: hidden;
      font-family: Arial, Helvetica, sans-serif;
      background: #ffffff;
      color: #000000;
    }
    .label {
      width: 100%;
      height: 95mm;
      border: 1.5px solid #000;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .row {
      display: flex;
      border-bottom: 1.5px solid #000;
    }
    .row:last-child {
      border-bottom: none;
    }
    .header-left {
      width: 44%;
      padding: 1mm 2mm;
      border-right: 1.5px solid #000;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 900;
      font-style: italic;
      font-size: 11pt;
      letter-spacing: -0.3px;
    }
    .oo {
      color: #0066cc;
    }
    .header-mid {
      width: 36%;
      padding: 1mm 2mm;
      border-right: 1.5px solid #000;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .header-mid .lbl {
      font-size: 6.8pt;
      font-weight: 800;
    }
    .header-mid .val {
      font-size: 10pt;
      font-weight: 900;
      line-height: 1.1;
    }
    .header-right {
      width: 20%;
      padding: 1mm 1.5mm;
      text-align: center;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .header-right .lbl {
      font-size: 6.2pt;
      font-weight: 800;
    }
    .header-right .val {
      font-size: 10pt;
      font-weight: 900;
    }
    .barcode-row {
      height: 15.5mm;
    }
    .barcode-box {
      width: 80%;
      border-right: 1.5px solid #000;
      padding: 1mm 3mm;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .barcode-box svg {
      width: 100%;
      height: 12mm;
    }
    .svc-col {
      width: 20%;
      display: flex;
      flex-direction: column;
    }
    .svc-top {
      height: 45%;
      border-bottom: 1.5px solid #000;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 9.5pt;
      font-weight: 900;
    }
    .svc-bot {
      height: 55%;
      background: #000;
      color: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 8pt;
      font-weight: 900;
    }
    .block {
      padding: 1.2mm 2mm;
      border-bottom: 1.5px solid #000;
      font-size: 7.2pt;
      line-height: 1.22;
    }
    .block .title {
      font-weight: 900;
      font-size: 8.2pt;
    }
    .banner {
      background: #000;
      color: #fff;
      text-align: center;
      font-weight: 900;
      font-size: 8.5pt;
      padding: 0.8mm 0;
      border-bottom: 1.5px solid #000;
    }
    .footer-grid {
      flex: 1;
      display: flex;
      min-height: 0;
    }
    .f-col1 {
      width: 16%;
      border-right: 1.5px solid #000;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 1mm;
      font-weight: 900;
    }
    .f-col2 {
      width: 28%;
      border-right: 1.5px solid #000;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1mm;
    }
    .f-col2 svg {
      width: 17mm;
      height: 17mm;
    }
    .f-col3 {
      width: 30%;
      border-right: 1.5px solid #000;
      display: flex;
      flex-direction: column;
    }
    .f-col3-top {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      border-bottom: 1.5px solid #000;
    }
    .f-col3-bot {
      padding: 0.8mm;
      text-align: center;
      font-size: 7.2pt;
      font-weight: 800;
    }
    .f-col4 {
      width: 26%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-around;
      padding: 0.8mm;
      text-align: center;
    }
    .big-num {
      font-size: 14.5pt;
      font-weight: 900;
      line-height: 1;
    }
    .sub-lbl {
      font-size: 6.8pt;
      font-weight: 800;
    }
  </style>
</head>
<body>
  <div class="label">
    <div class="row">
      <div class="header-left">C<span class="oo">OO</span>RDINADORA</div>
      <div class="header-mid">
        <span class="lbl">GUIA:</span>
        <span class="val">${escapeHtml(unitCode)}</span>
      </div>
      <div class="header-right">
        <span class="lbl">UNIDAD</span>
        <span class="val">${escapeHtml(data.unidad || '1/1')}</span>
      </div>
    </div>

    <div class="row barcode-row">
      <div class="barcode-box">${barcodeSvg}</div>
      <div class="svc-col">
        <div class="svc-top">AS</div>
        <div class="svc-bot">PAQ 1-2</div>
      </div>
    </div>

    <div class="block">
      <div><span class="title">DE:</span> ${escapeHtml(data.remitenteNombre || 'Brainer Shop S.A.S')}</div>
      <div>${escapeHtml(data.remitenteDireccion || 'CLL 1 B #38-48')}</div>
      <div style="margin-top:1mm;font-size:6.6pt;">
        ${escapeHtml(data.remitenteCiudad || 'BOGOTA (CUN)')} TEL ${escapeHtml(data.remitenteTel || '3213767611')} Z.POSTAL ${escapeHtml(data.remitentePostal || '110931')}
      </div>
    </div>

    <div class="block">
      <div><span class="title">PARA:</span> ${escapeHtml(data.destNombre || 'Destinatario')}</div>
      <div>${escapeHtml(data.destDireccion || 'Sin dirección')}</div>
      <div style="margin-top:1mm;display:flex;justify-content:space-between;font-weight:800;font-size:7pt;">
        <span>${escapeHtml(data.destCiudad || 'BOGOTA (CUN)')}${data.destTel ? ` TEL ${escapeHtml(data.destTel)}` : ''}</span>
        <span>Fecha: ${escapeHtml(fecha)}</span>
      </div>
    </div>

    <div class="block">
      <div class="title">Observaciones Cliente:</div>
      <div>${escapeHtml(obs)}</div>
      <div style="margin-top:0.8mm;font-size:7pt;">
        <strong>Ref:</strong> ${escapeHtml(ref || '—')} &nbsp;&nbsp; ${escapeHtml(unitCode)}
      </div>
    </div>

    <div class="banner">${escapeHtml(data.tipoServicio || 'Recaudos Contra Entrega')}</div>

    <div class="footer-grid">
      <div class="f-col1">
        <span class="sub-lbl">Origen</span>
        <span style="font-size:12pt;">${escapeHtml(data.origenCodigo || '1')}</span>
        <span style="font-size:9.5pt;">${escapeHtml(data.origenSigla || 'BOG')}</span>
      </div>
      <div class="f-col2">${qrSvg}</div>
      <div class="f-col3">
        <div class="f-col3-top">
          <span class="sub-lbl">Destino</span>
          <span class="big-num">${escapeHtml(data.destinoCodigo || '1X')}</span>
        </div>
        <div class="f-col3-bot">Vecino Coordi</div>
      </div>
      <div class="f-col4">
        <div>
          <div class="sub-lbl">Zona Hub</div>
          <div class="big-num">${escapeHtml(data.zonaHub || '453')}</div>
        </div>
        <div>
          <div class="sub-lbl">Equipo Reparto</div>
          <div class="big-num">${escapeHtml(data.equipoReparto || '098')}</div>
        </div>
      </div>
    </div>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`;
}

export async function openCoordinadoraLabel10x10Pdf(data: Label10x10Data) {
  const w = window.open('', '_blank', 'width=520,height=560');
  if (!w) {
    alert('Permite las ventanas emergentes para descargar/imprimir el rótulo 10x10 PDF.');
    return;
  }

  let enriched: Label10x10Data = { ...data };
  const cleanGuia = String(data.guia || '').split('.')[0].trim();

  // Si falta dirección, teléfono o ciudad, consultar /tracking en vivo para completarlo antes de renderizar
  if (!enriched.destDireccion || !enriched.destTel || !enriched.destCiudad) {
    w.document.open();
    w.document.write('<p style="font-family:sans-serif;padding:20px;">Cargando datos completos de la guía...</p>');
    w.document.close();
    try {
      const res = await fetch('/api/shop/carriers/coordinadora/tracking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guia: cleanGuia }),
      });
      const json = await res.json();
      const g = json?.data?.data?.guias_consultadas?.[0];
      if (g) {
        enriched = {
          ...enriched,
          destNombre: enriched.destNombre && enriched.destNombre !== 'Destinatario' ? enriched.destNombre : g.destinatario || enriched.destNombre,
          destDireccion: enriched.destDireccion || g.direccion || '',
          destTel: enriched.destTel || g.celular || '',
          destCiudad: enriched.destCiudad || g.destino || '',
          referencia: enriched.referencia || g.referencia || '',
        };
      }
    } catch {
      // Continuar con los datos ya disponibles
    }
  }

  const html = buildLabelHtml(enriched);
  w.document.open();
  w.document.write(html);
  w.document.close();
}
