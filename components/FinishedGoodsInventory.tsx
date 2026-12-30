'use client';

import React, { useState, useEffect, useMemo, Fragment } from 'react';
import { supabase } from '@/lib/supabase';
import {
  Package, Search, Plus, MoveHorizontal, X, Loader2,
  TrendingUp, TrendingDown, CheckCircle2, Clock, AlertTriangle,
  MapPin, Eye, FileText, ArrowRight, Download, Upload, RefreshCw, Barcode, QrCode,
  Printer, Calendar, History, Tag, FileSpreadsheet, Layers, PieChart, BarChart3, RotateCcw, Layers3, Building2, Trash2
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { revertQualityApprovalFromInventory } from '@/lib/finished-goods-sync';
import GeneralInventorySubmodule from '@/components/inventory/GeneralInventorySubmodule';
import ConsolidatedStockSubmodule from '@/components/inventory/ConsolidatedStockSubmodule';
import AuditManagerDashboard from '@/components/audit/AuditManagerDashboard';
import AuditGunScannerView from '@/components/audit/AuditGunScannerView';
import AuditReconciliationModal from '@/components/audit/AuditReconciliationModal';

// Componente de código de barras usando bwip-js (estándar industrial ISO/IEC)
// Renderiza en canvas oculto y exporta como <img> (data:image/png) para impresión confiable y offline
function BarcodeCanvas({ text, type, height, garmentId }: { text: string; type: string; height: number; garmentId?: string }) {
  const [imgSrc, setImgSrc] = useState<string>('');

  useEffect(() => {
    if (!text) return;

    let isMounted = true;
    const canvas = document.createElement('canvas');
    const isQr = type === 'qr';
    const bcid = isQr ? 'qrcode' : (type === 'code39' ? 'code39' : 'code128');
    const encodetext = type === 'code39'
      ? text.toUpperCase().replace(/[^0-9A-Z\-\. ]/g, '')
      : text;

    import('bwip-js').then((bwipjs) => {
      try {
        if (isQr) {
          bwipjs.toCanvas(canvas, {
            bcid: 'qrcode',
            text: encodetext,
            scale: 3,
            paddingleft: 2,
            paddingright: 2,
            paddingtop: 2,
            paddingbottom: 2,
            backgroundcolor: 'ffffff',
            barcolor: '000000',
          });
        } else {
          bwipjs.toCanvas(canvas, {
            bcid,
            text: encodetext,
            scale: 4,
            height: 14,
            includetext: false,
            paddingleft: 8,
            paddingright: 8,
            paddingtop: 2,
            paddingbottom: 2,
            backgroundcolor: 'ffffff',
            barcolor: '000000',
          });
        }
        if (isMounted) {
          setImgSrc(canvas.toDataURL('image/png'));
        }
      } catch (e) {
        console.error('bwip-js error:', e);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [text, type, height]);

  if (!imgSrc) {
    return <div style={{ height: `${type === 'qr' ? height * 1.6 : height}px`, width: '100%' }} />;
  }

  const isQr = type === 'qr';
  return (
    <img
      src={imgSrc}
      alt={text}
      data-barcode-garment-id={garmentId}
      style={{
        width: isQr ? `${height * 1.6}px` : undefined,
        maxWidth: '100%',
        height: `${isQr ? height * 1.6 : height}px`,
        display: 'block',
        margin: '0 auto',
        objectFit: 'contain',
        imageRendering: 'crisp-edges',
        WebkitPrintColorAdjust: 'exact',
        printColorAdjust: 'exact'
      }}
    />
  );
}

type TabType = 'dashboard' | 'general_inventory' | 'audit_control' | 'consolidated_stock' | 'stock' | 'item_locator' | 'reference_locator' | 'kardex' | 'transfers' | 'locations' | 'initial_load' | 'historical_inventory';

function isSameWarehouse(item: any, w: any) {
  if (!item) return false;
  if (!w || w === 'all' || w.id === 'all') return true;
  
  // Coincidencia estricta por ID de base de datos
  const itemWhId = item.warehouse_id || item.warehouses?.id;
  const targetWhId = w.id || w._id;

  if (itemWhId && targetWhId) {
    return String(itemWhId) === String(targetWhId);
  }

  // Si el ítem no tiene ID pero sí un nombre de bodega exacto
  if (!itemWhId && item.warehouses?.nombre_bodega && w.nombre_bodega) {
    return item.warehouses.nombre_bodega.trim().toLowerCase() === w.nombre_bodega.trim().toLowerCase();
  }
  
  return false;
}

export default function FinishedGoodsInventory() {
  const { user, profile } = useAuth();
  const roleNameStr = (profile?.roles?.name || profile?.role?.name || profile?.role_id || '').toLowerCase();
  const isSuperAdmin = roleNameStr.includes('super') || user?.email?.toLowerCase().includes('admin') || profile?.role_id === 'superadmin' || profile?.role_id === '919e9d20-54fe-4e89-845f-0292c3af3d2e';
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');

  // Masters
  const [products, setProducts] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);
  const [sizes, setSizes] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [fabrics, setFabrics] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [stores, setStores] = useState<any[]>([]);

  // State
  const [loading, setLoading] = useState(true);
  const [stock, setStock] = useState<any[]>([]);
  const [kardex, setKardex] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);

  // SuperAdmin Revert Modal state
  const [showRevertModal, setShowRevertModal] = useState(false);
  const [recentApprovedInspections, setRecentApprovedInspections] = useState<any[]>([]);
  const [selectedInspectionId, setSelectedInspectionId] = useState<string>('');
  const [revertReason, setRevertReason] = useState<string>('Ingreso erróneo de cantidad / prendas en calidad');
  const [targetStage, setTargetStage] = useState<number>(1);
  const [executingRevert, setExecutingRevert] = useState(false);

  // Unit details modal state
  const [showUnitDetailModal, setShowUnitDetailModal] = useState(false);
  const [selectedStockItemForDetail, setSelectedStockItemForDetail] = useState<any>(null);
  const [unitGarments, setUnitGarments] = useState<any[]>([]);
  const [loadingUnits, setLoadingUnits] = useState(false);

  // Warehouse items listing modal (20 by 20 pagination)
  const [showWarehouseItemsModal, setShowWarehouseItemsModal] = useState(false);
  const [selectedWarehouseForModal, setSelectedWarehouseForModal] = useState<any>(null);
  const [warehouseModalPage, setWarehouseModalPage] = useState<number>(1);
  const [warehouseModalSearch, setWarehouseModalSearch] = useState<string>('');
  const [warehouseModalResolvedGarment, setWarehouseModalResolvedGarment] = useState<any | null>(null);
  const [loadingWarehouseModalBarcode, setLoadingWarehouseModalBarcode] = useState<boolean>(false);

  // Inter-Warehouse Transfer Reception Scanner Modal
  const [showReceiveTransferModal, setShowReceiveTransferModal] = useState(false);
  const [activeReceivingTransfer, setActiveReceivingTransfer] = useState<any>(null);
  const [scannedReceivingBarcodes, setScannedReceivingBarcodes] = useState<Set<string>>(new Set());
  const [scannedReceivingItemsMap, setScannedReceivingItemsMap] = useState<Record<string, number>>({});
  const [receivingNotes, setReceivingNotes] = useState<string>('');
  const [isProcessingReceipt, setIsProcessingReceipt] = useState<boolean>(false);

  // Inter-Warehouse Transfer Detail & PDF Modal
  const [showTransferDetailModal, setShowTransferDetailModal] = useState(false);
  const [selectedTransferForDetail, setSelectedTransferForDetail] = useState<any>(null);
  const [exportingTransferExcelId, setExportingTransferExcelId] = useState<string | null>(null);

  // Modal y filtros para Reporte Consolidado Macro de Traslados por Bodega y Rango de Fechas
  const [showMacroTransferModal, setShowMacroTransferModal] = useState(false);
  const [macroDestWarehouseId, setMacroDestWarehouseId] = useState<string>('');
  const [macroTransferDateFrom, setMacroTransferDateFrom] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().slice(0, 10);
  });
  const [macroTransferDateTo, setMacroTransferDateTo] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().slice(0, 10);
  });
  const [isExportingMacroTransfer, setIsExportingMacroTransfer] = useState(false);

  const handlePrintTransferPDF = (tx: any) => {
    const printWin = window.open('', '_blank');
    if (!printWin) {
      alert('Por favor permita ventanas emergentes (popups) para exportar el comprobante PDF.');
      return;
    }

    const items = tx.finished_goods_transfer_items || [];
    const totalUnits = items.reduce((acc: number, it: any) => acc + (Number(it.cantidad) || 0), 0);

    // Agrupar jerárquicamente: Prenda -> Color -> Talla (estilo Tabla Dinámica de la imagen)
    const grouped: Record<string, { total: number; colors: Record<string, { total: number; sizes: Record<string, number> }> }> = {};

    items.forEach((it: any) => {
      // Si el ítem tiene desglose real por códigos de barras (ej. SM y LXL mezclados en el mismo ítem), usar ese desglose exacto
      if (Array.isArray(it.resolved_garments_breakdown) && it.resolved_garments_breakdown.length > 0) {
        it.resolved_garments_breakdown.forEach((b: any) => {
          const prodName = b.reference_name || it.resolved_display_name || it.products?.nombre_producto || 'Prenda';
          const colorName = b.color_name || it.resolved_color_name || it.colors?.nombre_color || 'Estándar';
          const sizeCode = b.size_code || it.resolved_size_code || it.sizes?.codigo_talla || 'ST';
          const qty = Number(b.cantidad) || 0;

          if (!grouped[prodName]) grouped[prodName] = { total: 0, colors: {} };
          grouped[prodName].total += qty;
          if (!grouped[prodName].colors[colorName]) grouped[prodName].colors[colorName] = { total: 0, sizes: {} };
          grouped[prodName].colors[colorName].total += qty;
          grouped[prodName].colors[colorName].sizes[sizeCode] = (grouped[prodName].colors[colorName].sizes[sizeCode] || 0) + qty;
        });
      } else {
        const prodName = it.resolved_display_name || it.products?.nombre_producto || it.products?.codigo_referencia || 'Prenda';
        const colorName = it.resolved_color_name || it.colors?.nombre_color || 'Estándar';
        const sizeCode = it.resolved_size_code || it.sizes?.codigo_talla || 'ST';
        const qty = Number(it.cantidad) || 0;

        if (!grouped[prodName]) grouped[prodName] = { total: 0, colors: {} };
        grouped[prodName].total += qty;

        if (!grouped[prodName].colors[colorName]) grouped[prodName].colors[colorName] = { total: 0, sizes: {} };
        grouped[prodName].colors[colorName].total += qty;

        grouped[prodName].colors[colorName].sizes[sizeCode] = (grouped[prodName].colors[colorName].sizes[sizeCode] || 0) + qty;
      }
    });

    const itemsHtml = Object.entries(grouped)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([prodName, prodData]) => {
        const prodRow = `
          <tr style="background-color: #f1f5f9; border-top: 1.5px solid #94a3b8; border-bottom: 1px solid #cbd5e1;">
            <td style="padding: 7px 12px; font-weight: 900; color: #0f172a; font-size: 13px;">${prodName}</td>
            <td style="padding: 7px 12px; text-align: right; font-weight: 900; color: #0f172a; font-size: 13px;">${prodData.total}</td>
          </tr>
        `;

        const colorRows = Object.entries(prodData.colors)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([colorName, colorData]) => {
            const cRow = `
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 5px 12px 5px 28px; font-weight: 800; color: #1e293b; font-size: 12px;">${colorName}</td>
                <td style="padding: 5px 12px; text-align: right; font-weight: 800; color: #1e293b; font-size: 12px;">${colorData.total}</td>
              </tr>
            `;

            const sizeRows = Object.entries(colorData.sizes)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([sizeCode, sizeQty]) => `
                <tr style="border-bottom: 1px solid #f8fafc;">
                  <td style="padding: 4px 12px 4px 48px; font-weight: 500; color: #475569; font-size: 11.5px;">${sizeCode}</td>
                  <td style="padding: 4px 12px; text-align: right; font-weight: 600; color: #334155; font-size: 11.5px;">${sizeQty}</td>
                </tr>
              `).join('');

            return cRow + sizeRows;
          }).join('');

        return prodRow + colorRows;
      }).join('');

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Comprobante de Traslado TR-${tx.consecutive || tx.id?.slice(0, 6)} - Cortes Breiner</title>
          <meta charset="utf-8" />
          <style>
            @page {
              size: letter;
              margin: 15mm;
            }
            body {
              font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              color: #1e293b;
              margin: 0;
              padding: 0;
              background: #fff;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              border-bottom: 3px solid #0f172a;
              padding-bottom: 15px;
              margin-bottom: 20px;
            }
            .brand-title {
              font-size: 24px;
              font-weight: 900;
              letter-spacing: -0.5px;
              color: #0f172a;
              margin: 0;
            }
            .brand-subtitle {
              font-size: 12px;
              color: #64748b;
              font-weight: 700;
              margin-top: 2px;
            }
            .tx-badge {
              text-align: right;
            }
            .tx-num {
              font-size: 22px;
              font-weight: 900;
              color: #2563eb;
              margin: 0;
            }
            .tx-date {
              font-size: 12px;
              color: #64748b;
              font-weight: 600;
            }
            .info-grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 15px;
              margin-bottom: 25px;
              background-color: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 10px;
              padding: 15px;
            }
            .info-block label {
              display: block;
              font-size: 10px;
              font-weight: 800;
              text-transform: uppercase;
              color: #64748b;
              letter-spacing: 0.5px;
              margin-bottom: 3px;
            }
            .info-block span {
              font-size: 14px;
              font-weight: 800;
              color: #0f172a;
            }
            .table-container {
              margin-bottom: 30px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
            }
            th {
              background-color: #f1f5f9;
              color: #475569;
              font-size: 11px;
              font-weight: 800;
              text-transform: uppercase;
              padding: 10px 12px;
              border-bottom: 2px solid #cbd5e1;
            }
            .summary-box {
              display: flex;
              justify-content: flex-end;
              margin-bottom: 40px;
            }
            .summary-card {
              background: #0f172a;
              color: white;
              padding: 12px 25px;
              border-radius: 8px;
              display: flex;
              gap: 20px;
              align-items: center;
            }
            .summary-card label {
              font-size: 12px;
              font-weight: 700;
              text-transform: uppercase;
            }
            .summary-card val {
              font-size: 22px;
              font-weight: 900;
              color: #38bdf8;
            }
            .signatures {
              margin-top: 60px;
              display: flex;
              justify-content: space-between;
              gap: 40px;
            }
            .signature-box {
              flex: 1;
              border-top: 2px dashed #94a3b8;
              padding-top: 8px;
              text-align: center;
            }
            .signature-box p {
              margin: 0;
              font-size: 12px;
              font-weight: 800;
              color: #334155;
            }
            .signature-box span {
              font-size: 10px;
              color: #64748b;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <h1 class="brand-title">CORTES BREINER</h1>
              <div class="brand-subtitle">COMPROBANTE OFICIAL DE TRASLADO INTER-BODEGA</div>
            </div>
            <div class="tx-badge">
              <div class="tx-num">TR-${tx.consecutive || tx.id?.slice(0, 6)}</div>
              <div class="tx-date">Fecha: ${new Date(tx.created_at).toLocaleString('es-CO')}</div>
            </div>
          </div>

          <div class="info-grid">
            <div class="info-block">
              <label>Bodega Origen (Despacho)</label>
              <span>${tx.orig?.nombre_bodega || '—'}</span>
            </div>
            <div class="info-block">
              <label>Bodega Destino (Recepción)</label>
              <span>${tx.dest?.nombre_bodega || '—'}</span>
            </div>
            <div class="info-block">
              <label>Solicitado / Responsable</label>
              <span>${tx.usuario || 'Sistema'}</span>
            </div>
            <div class="info-block">
              <label>Estado del Traslado</label>
              <span>${tx.estado}</span>
            </div>
            ${tx.observaciones ? `
              <div class="info-block" style="grid-column: span 2;">
                <label>Observaciones / Notas</label>
                <span style="font-size: 12px; font-weight: 500; color: #475569;">${tx.observaciones}</span>
              </div>
            ` : ''}
          </div>

          <div class="table-container">
            <table>
              <thead>
                <tr>
                  <th style="text-align: left;">Prenda / Color / Talla</th>
                  <th style="text-align: right;">Cantidad</th>
                </tr>
              </thead>
              <tbody>
                ${itemsHtml}
              </tbody>
              <tfoot>
                <tr style="background-color: #e2e8f0; border-top: 2px solid #0f172a;">
                  <td style="padding: 10px 12px; font-weight: 900; color: #0f172a; font-size: 13px;">Total general</td>
                  <td style="padding: 10px 12px; text-align: right; font-weight: 950; color: #0f172a; font-size: 15px;">${totalUnits}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div class="summary-box">
            <div class="summary-card">
              <label>Total Prendas Despachadas:</label>
              <val>${totalUnits} Uds</val>
            </div>
          </div>

          <div class="signatures">
            <div class="signature-box">
              <p>Despachado por (Firma)</p>
              <span>Entregado en Bodega Origen</span>
            </div>
            <div class="signature-box">
              <p>Recibido por (Firma)</p>
              <span>Conforme en Bodega Destino</span>
            </div>
          </div>

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `;

    printWin.document.open();
    printWin.document.write(htmlContent);
    printWin.document.close();
  };

  const handleDownloadTransferExcel = async (tx: any) => {
    if (!tx) return;
    setExportingTransferExcelId(tx.id);
    try {
      const XLSX = await import('xlsx');
      const items = tx.finished_goods_transfer_items || [];
      const txCode = `TR-${tx.consecutive || tx.id?.slice(0, 6)}`;
      const txDate = tx.created_at ? new Date(tx.created_at).toLocaleString('es-CO') : '—';
      const origName = tx.orig?.nombre_bodega || '—';
      const destName = tx.dest?.nombre_bodega || '—';
      const totalUnits = items.reduce((acc: number, it: any) => acc + (Number(it.cantidad) || 0), 0);

      // Consultar en BD los detalles exactos por código de barras para enriquecer referencia, talla y color
      const txBarcodes: string[] = [];
      items.forEach((it: any) => {
        if (Array.isArray(it.barcodes)) {
          it.barcodes.forEach((bc: any) => {
            const clean = String(bc || '').trim();
            if (clean) txBarcodes.push(clean);
          });
        }
      });

      const garmentByBarcode: Record<string, { reference_name?: string; color_name?: string; size_code?: string }> = {};
      if (txBarcodes.length > 0) {
        const uniqueBarcodes = Array.from(new Set(txBarcodes));
        const chunkSize = 200;
        for (let i = 0; i < uniqueBarcodes.length; i += chunkSize) {
          const chunk = uniqueBarcodes.slice(i, i + chunkSize);
          const { data: garmentsData } = await supabase
            .from('individual_garments')
            .select('barcode, reference_name, color_name, size_code')
            .in('barcode', chunk);

          (garmentsData || []).forEach((g: any) => {
            if (g.barcode) {
              garmentByBarcode[String(g.barcode).trim().toUpperCase()] = {
                reference_name: g.reference_name,
                color_name: g.color_name,
                size_code: g.size_code
              };
            }
          });
        }
      }

      // ── HOJA 1: Resumen por Referencia / Talla / Color ──
      const summaryRows: any[][] = [
        ['COMPROBANTE DE TRASLADO INTER-BODEGA - CORTES BREINER'],
        ['Consecutivo', txCode, 'Fecha', txDate],
        ['Bodega Origen', origName, 'Bodega Destino', destName],
        ['Estado', tx.estado || '—', 'Responsable', tx.usuario || 'Sistema'],
        ['Observaciones', tx.observaciones || '—', 'Total Prendas', totalUnits],
        [],
        ['#', 'Código Referencia', 'Producto / Referencia', 'Color', 'Talla', 'Cantidad', 'Códigos de Barras']
      ];

      items.forEach((it: any, index: number) => {
        const barcodesArr: string[] = Array.isArray(it.barcodes)
          ? it.barcodes.map((b: any) => String(b || '').trim()).filter(Boolean)
          : [];
        const firstGarment = barcodesArr.length > 0 ? garmentByBarcode[barcodesArr[0].toUpperCase()] : undefined;

        const refCode = String(it.products?.codigo_referencia || 'N/A');
        const prodName = it.resolved_display_name || firstGarment?.reference_name || it.products?.nombre_producto || 'Prenda';
        const colorName = it.colors?.nombre_color || firstGarment?.color_name || 'N/A';
        const sizeCode = it.sizes?.codigo_talla || firstGarment?.size_code || 'N/A';
        const qty = Number(it.cantidad) || 0;
        const barcodesStr = barcodesArr.length > 0 ? barcodesArr.join(', ') : 'N/A (Lote Global)';

        summaryRows.push([
          index + 1,
          refCode,
          prodName,
          colorName,
          sizeCode,
          qty,
          barcodesStr
        ]);
      });

      summaryRows.push(['', '', '', '', 'TOTAL PRENDAS', totalUnits, '']);

      const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
      // Forzar texto en Código Referencia (col B) y Códigos de Barras (col G) para evitar notación científica
      for (let r = 7; r < summaryRows.length - 1; r++) {
        const refCell = wsSummary[XLSX.utils.encode_cell({ r, c: 1 })];
        if (refCell) { refCell.t = 's'; refCell.z = '@'; }
        const bcCell = wsSummary[XLSX.utils.encode_cell({ r, c: 6 })];
        if (bcCell) { bcCell.t = 's'; bcCell.z = '@'; }
      }
      wsSummary['!cols'] = [
        { wch: 6 },
        { wch: 20 },
        { wch: 36 },
        { wch: 18 },
        { wch: 12 },
        { wch: 12 },
        { wch: 48 }
      ];

      // ── HOJA 2: Detalle Unidad por Unidad (Referencia, Talla, Color y Código de Barras) ──
      const detailRows: any[][] = [
        [
          '#',
          'Consecutivo',
          'Fecha',
          'Bodega Origen',
          'Bodega Destino',
          'Estado',
          'Código Referencia',
          'Producto / Referencia',
          'Color',
          'Talla',
          'Cantidad',
          'Código de Barras'
        ]
      ];

      let detailIndex = 1;
      let detailTotalQty = 0;

      items.forEach((it: any) => {
        const barcodesArr: string[] = Array.isArray(it.barcodes)
          ? it.barcodes.map((b: any) => String(b || '').trim()).filter(Boolean)
          : [];
        const itemQty = Number(it.cantidad) || 0;
        const baseRefCode = String(it.products?.codigo_referencia || 'N/A');
        const baseProdName = it.resolved_display_name || it.products?.nombre_producto || 'Prenda';
        const baseColor = it.colors?.nombre_color || 'N/A';
        const baseSize = it.sizes?.codigo_talla || 'N/A';

        if (barcodesArr.length > 0) {
          barcodesArr.forEach((bc) => {
            const g = garmentByBarcode[bc.toUpperCase()];
            detailRows.push([
              detailIndex++,
              txCode,
              txDate,
              origName,
              destName,
              tx.estado || '—',
              baseRefCode,
              g?.reference_name || baseProdName,
              it.colors?.nombre_color || g?.color_name || baseColor,
              it.sizes?.codigo_talla || g?.size_code || baseSize,
              1,
              bc
            ]);
            detailTotalQty += 1;
          });

          if (itemQty > barcodesArr.length) {
            const remainder = itemQty - barcodesArr.length;
            detailRows.push([
              detailIndex++,
              txCode,
              txDate,
              origName,
              destName,
              tx.estado || '—',
              baseRefCode,
              baseProdName,
              baseColor,
              baseSize,
              remainder,
              'Sin código de barras individual'
            ]);
            detailTotalQty += remainder;
          }
        } else {
          detailRows.push([
            detailIndex++,
            txCode,
            txDate,
            origName,
            destName,
            tx.estado || '—',
            baseRefCode,
            baseProdName,
            baseColor,
            baseSize,
            itemQty,
            'N/A (Lote Global)'
          ]);
          detailTotalQty += itemQty;
        }
      });

      detailRows.push(['', '', '', '', '', '', '', '', '', 'TOTAL PRENDAS', detailTotalQty, '']);

      const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
      // Forzar texto en Código Referencia (col G, idx 6) y Código de Barras (col L, idx 11)
      for (let r = 1; r < detailRows.length - 1; r++) {
        const refCell = wsDetail[XLSX.utils.encode_cell({ r, c: 6 })];
        if (refCell) { refCell.t = 's'; refCell.z = '@'; }
        const bcCell = wsDetail[XLSX.utils.encode_cell({ r, c: 11 })];
        if (bcCell) { bcCell.t = 's'; bcCell.z = '@'; }
      }
      wsDetail['!cols'] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 20 },
        { wch: 24 },
        { wch: 24 },
        { wch: 14 },
        { wch: 18 },
        { wch: 36 },
        { wch: 18 },
        { wch: 12 },
        { wch: 12 },
        { wch: 28 }
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen Referencias');
      XLSX.utils.book_append_sheet(wb, wsDetail, 'Detalle Codigos Barras');

      const safeDate = tx.created_at ? new Date(tx.created_at).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
      const filename = `Traslado_${txCode}_${safeDate}.xlsx`;
      
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('Error al exportar traslado a Excel:', err);
      alert('Error al generar el Excel del traslado: ' + (err?.message || err));
    } finally {
      setExportingTransferExcelId(null);
    }
  };

  const handleExportMacroTransfersByDayAndWarehouse = async () => {
    if (!macroDestWarehouseId) {
      alert('Por favor selecciona la bodega de destino.');
      return;
    }
    if (!macroTransferDateFrom || !macroTransferDateTo) {
      alert('Por favor selecciona el rango de fechas (Desde y Hasta).');
      return;
    }
    if (macroTransferDateFrom > macroTransferDateTo) {
      alert('La fecha "Desde" no puede ser mayor que la fecha "Hasta".');
      return;
    }

    setIsExportingMacroTransfer(true);
    try {
      const XLSX = await import('xlsx');
      const destWh = warehouses.find(w => String(w.id) === String(macroDestWarehouseId));
      const destWhName = destWh?.nombre_bodega || 'Bodega';

      // Definir rango de fechas amplio por diferencia horaria UTC-5
      const fromDt = new Date(`${macroTransferDateFrom}T00:00:00.000Z`);
      const toDt = new Date(`${macroTransferDateTo}T23:59:59.999Z`);
      toDt.setHours(toDt.getHours() + 6);
      const startDateStr = fromDt.toISOString();
      const endDateStr = toDt.toISOString();

      // Consultar todos los traslados que tuvieron como destino esta bodega en la fecha indicada
      const { data: dbTransfers, error: fetchErr } = await supabase
        .from('finished_goods_transfers')
        .select(`
          *,
          orig:warehouses!finished_goods_transfers_warehouse_orig_id_fkey (nombre_bodega),
          dest:warehouses!finished_goods_transfers_warehouse_dest_id_fkey (nombre_bodega),
          finished_goods_transfer_items (
            *,
            products (nombre_producto, codigo_referencia),
            colors (nombre_color),
            sizes (codigo_talla)
          )
        `)
        .eq('warehouse_dest_id', macroDestWarehouseId)
        .gte('created_at', startDateStr)
        .lte('created_at', endDateStr)
        .order('created_at', { ascending: true });

      if (fetchErr) throw fetchErr;

      // Filtrar en memoria por rango de fechas en zona horaria local
      let targetTransfers = (dbTransfers || []).filter((tx: any) => {
        if (!tx.created_at) return false;
        const localDate = new Date(tx.created_at).toLocaleDateString('en-CA'); // YYYY-MM-DD
        return localDate >= macroTransferDateFrom && localDate <= macroTransferDateTo;
      });

      if (targetTransfers.length === 0) {
        alert(`No se encontraron traslados hacia la bodega "${destWhName}" entre ${macroTransferDateFrom} y ${macroTransferDateTo}.`);
        setIsExportingMacroTransfer(false);
        return;
      }

      // Recopilar todos los códigos de barras
      const allBarcodes: string[] = [];
      targetTransfers.forEach((tx: any) => {
        (tx.finished_goods_transfer_items || []).forEach((it: any) => {
          if (Array.isArray(it.barcodes)) {
            it.barcodes.forEach((b: any) => {
              const clean = String(b || '').trim();
              if (clean) allBarcodes.push(clean);
            });
          }
        });
      });

      const garmentMap: Record<string, { reference_name?: string; color_name?: string; size_code?: string }> = {};
      if (allBarcodes.length > 0) {
        const uniqueBarcodes = Array.from(new Set(allBarcodes));
        const chunkSize = 200;
        for (let i = 0; i < uniqueBarcodes.length; i += chunkSize) {
          const chunk = uniqueBarcodes.slice(i, i + chunkSize);
          const { data: gData } = await supabase
            .from('individual_garments')
            .select('barcode, reference_name, color_name, size_code')
            .in('barcode', chunk);

          (gData || []).forEach((g: any) => {
            if (g.barcode) {
              garmentMap[String(g.barcode).trim().toUpperCase()] = {
                reference_name: g.reference_name,
                color_name: g.color_name,
                size_code: g.size_code
              };
            }
          });
        }
      }

      // ─────────────────────────────────────────────────────────────
      // HOJA 1: CONSOLIDADO (Agrupado por Referencia, Color y Talla)
      // ─────────────────────────────────────────────────────────────
      // Estructura de consolidación
      type ConsolidatedRow = {
        refCode: string;
        prodName: string;
        colorName: string;
        sizeCode: string;
        totalQty: number;
        transferCodes: Set<string>;
        origins: Set<string>;
        barcodes: string[];
      };

      const consolidatedMap: Record<string, ConsolidatedRow> = {};
      let macroGrandTotalUnits = 0;

      targetTransfers.forEach((tx: any) => {
        const txCode = `TR-${tx.consecutive || tx.id?.slice(0, 6)}`;
        const origName = tx.orig?.nombre_bodega || 'Origen';

        (tx.finished_goods_transfer_items || []).forEach((it: any) => {
          const barcodesArr: string[] = Array.isArray(it.barcodes)
            ? it.barcodes.map((b: any) => String(b || '').trim()).filter(Boolean)
            : [];
          const firstG = barcodesArr.length > 0 ? garmentMap[barcodesArr[0].toUpperCase()] : undefined;

          const refCode = String(it.products?.codigo_referencia || 'N/A');
          const prodName = it.resolved_display_name || firstG?.reference_name || it.products?.nombre_producto || 'Prenda';
          const colorName = it.colors?.nombre_color || firstG?.color_name || 'N/A';
          const sizeCode = it.sizes?.codigo_talla || firstG?.size_code || 'N/A';
          const qty = Number(it.cantidad) || 0;

          macroGrandTotalUnits += qty;

          const groupKey = `${refCode.trim().toUpperCase()}_${colorName.trim().toUpperCase()}_${sizeCode.trim().toUpperCase()}`;

          if (!consolidatedMap[groupKey]) {
            consolidatedMap[groupKey] = {
              refCode,
              prodName,
              colorName,
              sizeCode,
              totalQty: 0,
              transferCodes: new Set<string>(),
              origins: new Set<string>(),
              barcodes: []
            };
          }

          consolidatedMap[groupKey].totalQty += qty;
          consolidatedMap[groupKey].transferCodes.add(txCode);
          consolidatedMap[groupKey].origins.add(origName);
          if (barcodesArr.length > 0) {
            consolidatedMap[groupKey].barcodes.push(...barcodesArr);
          }
        });
      });

      const sheet1Rows: any[][] = [
        ['INFORME CONSOLIDADO DE TRASLADOS HACIA BODEGA'],
        ['Bodega Destino', destWhName, 'Rango de Fechas', `${macroTransferDateFrom} a ${macroTransferDateTo}`],
        ['Total Traslados', targetTransfers.length, 'Total Prendas Despachadas', macroGrandTotalUnits],
        ['Generado el', new Date().toLocaleString('es-CO'), 'Usuario', profile?.nombre || user?.email || 'Sistema'],
        [],
        ['#', 'Código Referencia', 'Producto / Referencia', 'Color', 'Talla', 'Cantidad Consolidada', 'Traslados Incluidos', 'Bodegas de Origen']
      ];

      const sortedConsolidated = Object.values(consolidatedMap).sort((a, b) => {
        if (a.refCode < b.refCode) return -1;
        if (a.refCode > b.refCode) return 1;
        return a.sizeCode.localeCompare(b.sizeCode);
      });

      sortedConsolidated.forEach((item, idx) => {
        sheet1Rows.push([
          idx + 1,
          item.refCode,
          item.prodName,
          item.colorName,
          item.sizeCode,
          item.totalQty,
          Array.from(item.transferCodes).join(', '),
          Array.from(item.origins).join(', ')
        ]);
      });

      sheet1Rows.push(['', '', '', '', 'TOTAL GENERAL CONSOLIDADO', macroGrandTotalUnits, '', '']);

      const wsConsolidado = XLSX.utils.aoa_to_sheet(sheet1Rows);
      // Forzar formato texto en Código Referencia (col B)
      for (let r = 6; r < sheet1Rows.length - 1; r++) {
        const refCell = wsConsolidado[XLSX.utils.encode_cell({ r, c: 1 })];
        if (refCell) { refCell.t = 's'; refCell.z = '@'; }
      }
      wsConsolidado['!cols'] = [
        { wch: 6 },
        { wch: 20 },
        { wch: 38 },
        { wch: 20 },
        { wch: 12 },
        { wch: 22 },
        { wch: 30 },
        { wch: 30 }
      ];

      // ─────────────────────────────────────────────────────────────
      // HOJA 2: DISCRIMINADO (Detallado por prenda y código de barras)
      // ─────────────────────────────────────────────────────────────
      const sheet2Rows: any[][] = [
        [
          '#',
          'Consecutivo Traslado',
          'Fecha / Hora',
          'Bodega Origen',
          'Bodega Destino',
          'Estado',
          'Código Referencia',
          'Producto / Referencia',
          'Color',
          'Talla',
          'Cantidad',
          'Código de Barras',
          'Responsable'
        ]
      ];

      let discIndex = 1;
      let discTotalUnits = 0;

      targetTransfers.forEach((tx: any) => {
        const txCode = `TR-${tx.consecutive || tx.id?.slice(0, 6)}`;
        const txDateTime = tx.created_at ? new Date(tx.created_at).toLocaleString('es-CO') : `${macroTransferDateFrom} - ${macroTransferDateTo}`;
        const origName = tx.orig?.nombre_bodega || '—';
        const usuario = tx.usuario || 'Sistema';

        (tx.finished_goods_transfer_items || []).forEach((it: any) => {
          const barcodesArr: string[] = Array.isArray(it.barcodes)
            ? it.barcodes.map((b: any) => String(b || '').trim()).filter(Boolean)
            : [];
          const itemQty = Number(it.cantidad) || 0;
          const baseRefCode = String(it.products?.codigo_referencia || 'N/A');
          const baseProdName = it.resolved_display_name || it.products?.nombre_producto || 'Prenda';
          const baseColor = it.colors?.nombre_color || 'N/A';
          const baseSize = it.sizes?.codigo_talla || 'N/A';

          if (barcodesArr.length > 0) {
            barcodesArr.forEach((bc) => {
              const g = garmentMap[bc.toUpperCase()];
              sheet2Rows.push([
                discIndex++,
                txCode,
                txDateTime,
                origName,
                destWhName,
                tx.estado || '—',
                baseRefCode,
                g?.reference_name || baseProdName,
                it.colors?.nombre_color || g?.color_name || baseColor,
                it.sizes?.codigo_talla || g?.size_code || baseSize,
                1,
                bc,
                usuario
              ]);
              discTotalUnits += 1;
            });

            if (itemQty > barcodesArr.length) {
              const remainder = itemQty - barcodesArr.length;
              sheet2Rows.push([
                discIndex++,
                txCode,
                txDateTime,
                origName,
                destWhName,
                tx.estado || '—',
                baseRefCode,
                baseProdName,
                baseColor,
                baseSize,
                remainder,
                'Sin código individual',
                usuario
              ]);
              discTotalUnits += remainder;
            }
          } else {
            sheet2Rows.push([
              discIndex++,
              txCode,
              txDateTime,
              origName,
              destWhName,
              tx.estado || '—',
              baseRefCode,
              baseProdName,
              baseColor,
              baseSize,
              itemQty,
              'N/A (Lote Global)',
              usuario
            ]);
            discTotalUnits += itemQty;
          }
        });
      });

      sheet2Rows.push(['', '', '', '', '', '', '', '', '', 'TOTAL PRENDAS DISCRIMINADAS', discTotalUnits, '', '']);

      const wsDiscriminado = XLSX.utils.aoa_to_sheet(sheet2Rows);
      // Forzar formato texto en Código Referencia (col G, idx 6) y Código de Barras (col L, idx 11)
      for (let r = 1; r < sheet2Rows.length - 1; r++) {
        const refCell = wsDiscriminado[XLSX.utils.encode_cell({ r, c: 6 })];
        if (refCell) { refCell.t = 's'; refCell.z = '@'; }
        const bcCell = wsDiscriminado[XLSX.utils.encode_cell({ r, c: 11 })];
        if (bcCell) { bcCell.t = 's'; bcCell.z = '@'; }
      }
      wsDiscriminado['!cols'] = [
        { wch: 6 },
        { wch: 20 },
        { wch: 20 },
        { wch: 22 },
        { wch: 22 },
        { wch: 14 },
        { wch: 18 },
        { wch: 36 },
        { wch: 18 },
        { wch: 12 },
        { wch: 12 },
        { wch: 28 },
        { wch: 20 }
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, wsConsolidado, 'Consolidado');
      XLSX.utils.book_append_sheet(wb, wsDiscriminado, 'Discriminado');

      const cleanWh = destWhName.toLowerCase().replace(/[^a-z0-9]/g, '_');
      const macroFilename = `Reporte_Traslados_${cleanWh}_${macroTransferDateFrom}_a_${macroTransferDateTo}.xlsx`;

      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = macroFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setShowMacroTransferModal(false);
    } catch (err: any) {
      console.error('Error al exportar macro de traslados:', err);
      alert('Error al generar el reporte de traslados en Excel: ' + (err?.message || err));
    } finally {
      setIsExportingMacroTransfer(false);
    }
  };

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterWarehouse, setFilterWarehouse] = useState('');
  const [filterColor, setFilterColor] = useState('');
  const [filterSize, setFilterSize] = useState('');
  const [filterAlert, setFilterAlert] = useState('all');
  const [showAllMasterProducts, setShowAllMasterProducts] = useState(false);

  // Modals
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);

  // Form states
  const [locationForm, setLocationForm] = useState({ warehouse_id: '', pasillo: '', estanteria: '', nivel: '', posicion: '' });
  const [adjustmentForm, setAdjustmentForm] = useState({ stock_id: '', product_id: '', color_id: '', fabric_id: '', size_id: '', warehouse_id: '', type: 'Ajuste positivo', cantidad: 1, observaciones: '' });
  const [transferForm, setTransferForm] = useState({ warehouse_orig_id: '', warehouse_dest_id: '', items: [] as any[], observaciones: '' });
  
  // Initial load assistant
  const [rawPaste, setRawPaste] = useState('');
  const [parsedData, setParsedData] = useState<any[]>([]);
  const [importing, setImporting] = useState(false);

  // Breiner Audit States
  const [activeAuditScannerSession, setActiveAuditScannerSession] = useState<any>(null);
  const [activeAuditReconciliationSession, setActiveAuditReconciliationSession] = useState<any>(null);

  // Loading flags
  const [savingLocation, setSavingLocation] = useState(false);
  const [savingAdjustment, setSavingAdjustment] = useState(false);
  const [savingTransfer, setSavingTransfer] = useState(false);

  // Historical Inventory States
  const [histWarehouseId, setHistWarehouseId] = useState('');
  const [histDocName, setHistDocName] = useState('Inventario Histórico ' + new Date().toLocaleDateString('es-CO'));
  const [histProduct, setHistProduct] = useState('');
  const [histColor, setHistColor] = useState('');
  const [histSize, setHistSize] = useState('');
  const [histQty, setHistQty] = useState<number>(1);
  const [histNotes, setHistNotes] = useState('');
  const [histCountedList, setHistCountedList] = useState<any[]>([]);
  const [histSuccessGarments, setHistSuccessGarments] = useState<any[]>([]);
  const [histProcessing, setHistProcessing] = useState(false);
  const [showHistLabelsModal, setShowHistLabelsModal] = useState(false);

  // Histórico de Lotes y Reimpresión de Etiquetas
  const [histBatches, setHistBatches] = useState<any[]>([]);
  const [loadingHistBatches, setLoadingHistBatches] = useState(false);
  const [histSearchTerm, setHistSearchTerm] = useState('');
  const [histPage, setHistPage] = useState(1);
  const [histTotalCount, setHistTotalCount] = useState(0);
  const [histFilterWarehouse, setHistFilterWarehouse] = useState('');
  const histPageSize = 10;

  // Buscador de productos UX para registro histórico
  const [histProdSearchQuery, setHistProdSearchQuery] = useState('');
  const [showHistProdDropdown, setShowHistProdDropdown] = useState(false);

  const [resolvedBarcodeRef, setResolvedBarcodeRef] = useState<string | null>(null);
  const [resolvedBarcodeColorId, setResolvedBarcodeColorId] = useState<string | null>(null);
  const [resolvedBarcodeSizeId, setResolvedBarcodeSizeId] = useState<string | null>(null);

  const [locatorSearch, setLocatorSearch] = useState('');
  const [locatorResults, setLocatorResults] = useState<any[]>([]);
  const [locatorLoading, setLocatorLoading] = useState(false);
  const [locatorSearched, setLocatorSearched] = useState(false);

  // Localizador de Referencias por Categoría & Bodega State
  const [refLocatorCategory, setRefLocatorCategory] = useState<string>('');
  const [refLocatorSearch, setRefLocatorSearch] = useState<string>('');
  const [refLocatorWarehouse, setRefLocatorWarehouse] = useState<string>('');
  const [refLocatorExpandedKey, setRefLocatorExpandedKey] = useState<string | null>(null);

  // Memo para Localizador de Referencias por Categoría y Bodega
  const referenceLocatorData = useMemo(() => {
    const refMap: Record<string, {
      refCode: string;
      productName: string;
      categoryName: string;
      price: number;
      totalUnits: number;
      byWarehouse: Record<string, number>;
      variants: Array<{
        colorName: string;
        sizeCode: string;
        warehouseName: string;
        warehouseId: string;
        qty: number;
      }>;
    }> = {};

    (stock || []).forEach(st => {
      const prod = st.products;
      const refCode = (prod?.codigo_referencia || 'SIN-REF').toUpperCase().trim();
      const prodName = prod?.nombre_producto || refCode;
      const catName = prod?.categories?.categoria || prod?.categoria || categories.find(c => String(c.id).toLowerCase() === String(prod?.category_id).toLowerCase())?.categoria || 'Sin Categoría';
      const price = prod?.precio || 0;
      const qty = Number(st.cantidad_disponible || 0);

      // Filtro por Categoría
      if (refLocatorCategory && refLocatorCategory !== 'all') {
        if (catName.toLowerCase() !== refLocatorCategory.toLowerCase()) return;
      }

      // Filtro por Bodega
      const whId = st.warehouse_id || st.warehouses?.id;
      if (refLocatorWarehouse && refLocatorWarehouse !== 'all') {
        if (whId !== refLocatorWarehouse) return;
      }

      // Filtro de búsqueda (código de referencia, nombre producto, color, talla)
      if (refLocatorSearch.trim()) {
        const q = refLocatorSearch.trim().toLowerCase();
        const colorStr = (st.colors?.nombre_color || '').toLowerCase();
        const sizeStr = (st.sizes?.codigo_talla || '').toLowerCase();
        const matches = refCode.toLowerCase().includes(q) ||
          prodName.toLowerCase().includes(q) ||
          catName.toLowerCase().includes(q) ||
          colorStr.includes(q) ||
          sizeStr.includes(q);
        if (!matches) return;
      }

      const refKey = `${refCode}___${prodName}`;

      if (!refMap[refKey]) {
        refMap[refKey] = {
          refCode,
          productName: prodName,
          categoryName: catName,
          price,
          totalUnits: 0,
          byWarehouse: {},
          variants: []
        };
      }

      refMap[refKey].totalUnits += qty;
      if (whId) {
        refMap[refKey].byWarehouse[whId] = (refMap[refKey].byWarehouse[whId] || 0) + qty;
      }

      refMap[refKey].variants.push({
        colorName: st.colors?.nombre_color || '—',
        sizeCode: st.sizes?.codigo_talla || 'ST',
        warehouseName: st.warehouses?.nombre_bodega || 'Bodega Asignada',
        warehouseId: whId,
        qty
      });
    });

    const refList = Object.values(refMap);

    const categoryWarehouseTotals: Record<string, number> = {};
    let categoryTotalGarments = 0;

    refList.forEach(r => {
      categoryTotalGarments += r.totalUnits;
      Object.entries(r.byWarehouse).forEach(([wId, q]) => {
        categoryWarehouseTotals[wId] = (categoryWarehouseTotals[wId] || 0) + q;
      });
    });

    return {
      refList,
      categoryWarehouseTotals,
      categoryTotalGarments
    };
  }, [stock, refLocatorCategory, refLocatorWarehouse, refLocatorSearch]);

  const executeLocatorSearch = async (e?: any) => {
    if (e) e.preventDefault();
    if (!locatorSearch.trim()) return;
    setLocatorLoading(true);
    setLocatorSearched(true);
    try {
      const isBarcode = /^\d+$/.test(locatorSearch.trim()) && locatorSearch.trim().length >= 6;
      
      let query = supabase
        .from('individual_garments')
        .select(`
          *,
          warehouses (id, nombre_bodega),
          stores (id, nombre, codigo),
          sewing_orders (id, product_id, confeccion_code)
        `)
        .order('created_at', { ascending: false })
        .limit(200);

      if (isBarcode) {
        query = query.eq('barcode', locatorSearch.trim());
      } else {
        const term = locatorSearch.trim().replace(/,/g, ' ');
        query = query.or(`reference_name.ilike.%${term}%,color_name.ilike.%${term}%`);
      }

      const { data, error } = await query;
      if (error) throw error;
      setLocatorResults(data || []);
    } catch (err: any) {
      console.error('Locator search error:', err);
      alert('Error en la búsqueda de la prenda: ' + err.message);
    } finally {
      setLocatorLoading(false);
    }
  };

  useEffect(() => {
    if (searchQuery.trim().length >= 8 && /^\d+$/.test(searchQuery.trim())) {
      const lookupBarcode = async () => {
        const { data } = await supabase
          .from('individual_garments')
          .select('reference_name, color_name, size_code')
          .eq('barcode', searchQuery.trim())
          .limit(1)
          .single();
        if (data?.reference_name) {
          setResolvedBarcodeRef(data.reference_name);
          const colorFound = colors.find(c =>
            c.nombre_color?.toLowerCase() === data.color_name?.toLowerCase() ||
            c.name?.toLowerCase() === data.color_name?.toLowerCase()
          ) || colors.find(c =>
            data.color_name && c.nombre_color?.toLowerCase().includes(data.color_name.toLowerCase())
          );
          const sizeFound = sizes.find(s => s.codigo_talla?.toLowerCase() === data.size_code?.toLowerCase());
          setResolvedBarcodeColorId(colorFound?.id || null);
          setResolvedBarcodeSizeId(sizeFound?.id || null);
        } else {
          setResolvedBarcodeRef(null);
          setResolvedBarcodeColorId(null);
          setResolvedBarcodeSizeId(null);
        }
      };
      lookupBarcode();
    } else {
      setResolvedBarcodeRef(null);
      setResolvedBarcodeColorId(null);
      setResolvedBarcodeSizeId(null);
    }
  }, [searchQuery, colors, sizes]);

  // Lookup barcode in warehouse items modal
  useEffect(() => {
    const term = warehouseModalSearch.trim();
    if (!term || term.length < 6) {
      setWarehouseModalResolvedGarment(null);
      return;
    }

    const isBarcodeQuery = /^\d+$/.test(term);
    if (isBarcodeQuery) {
      setLoadingWarehouseModalBarcode(true);
      const lookupBarcodeInModal = async () => {
        try {
          const { data } = await supabase
            .from('individual_garments')
            .select(`
              *,
              warehouses (id, nombre_bodega),
              stores (id, nombre, codigo)
            `)
            .eq('barcode', term)
            .limit(1)
            .maybeSingle();

          if (data) {
            setWarehouseModalResolvedGarment(data);
          } else {
            const { data: partialData } = await supabase
              .from('individual_garments')
              .select(`
                *,
                warehouses (id, nombre_bodega),
                stores (id, nombre, codigo)
              `)
              .ilike('barcode', `%${term}%`)
              .limit(1)
              .maybeSingle();
            setWarehouseModalResolvedGarment(partialData || null);
          }
        } catch (err) {
          console.error('Error looking up barcode in warehouse modal:', err);
          setWarehouseModalResolvedGarment(null);
        } finally {
          setLoadingWarehouseModalBarcode(false);
        }
      };
      lookupBarcodeInModal();
    } else {
      setWarehouseModalResolvedGarment(null);
    }
  }, [warehouseModalSearch]);

  const displayProducts = useMemo(() => {
    return (products || [])
      .filter(p => p.estado !== 'inactivo')
      .sort((a, b) => (a.nombre_producto || '').localeCompare(b.nombre_producto || ''));
  }, [products]);

  const filteredHistProducts = useMemo(() => {
    if (!histProdSearchQuery.trim()) return displayProducts.slice(0, 35);
    const q = histProdSearchQuery.toLowerCase().trim();
    return displayProducts.filter(p => {
      const name = (p.nombre_producto || p.name || '').toLowerCase();
      const ref = (p.codigo_referencia || '').toLowerCase();
      return name.includes(q) || ref.includes(q);
    }).slice(0, 35);
  }, [displayProducts, histProdSearchQuery]);

  const fetchHistoricalBatches = async (page = 1) => {
    setLoadingHistBatches(true);
    try {
      let query = supabase
        .from('view_historical_batches')
        .select('*', { count: 'exact' });
        
      if (histSearchTerm.trim()) {
        query = query.ilike('doc_name', `%${histSearchTerm.trim()}%`);
      }
      if (histFilterWarehouse) {
        query = query.eq('warehouse_id', histFilterWarehouse);
      }
      
      const from = (page - 1) * histPageSize;
      const to = from + histPageSize - 1;
      
      const { data, count, error } = await query
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) {
        console.error('Error fetching historical batches:', error);
        return;
      }

      setHistBatches(data || []);
      setHistTotalCount(count || 0);
      setHistPage(page);
    } catch (err) {
      console.error('Error fetching historical batches:', err);
    } finally {
      setLoadingHistBatches(false);
    }
  };

  const [histSubTab, setHistSubTab] = useState<'dashboard' | 'counted_form' | 'batches_list'>('dashboard');

  // Re-fetch when page or filters change
  useEffect(() => {
    if (activeTab === 'historical_inventory' && histSubTab === 'batches_list') {
      fetchHistoricalBatches(histPage);
    }
  }, [histPage, histFilterWarehouse, histSubTab, activeTab]);

  const [transfersPage, setTransfersPage] = useState(1);
  const [transfersSearchQuery, setTransfersSearchQuery] = useState('');


  const exportHistoricalReportToExcel = () => {
    if (!histBatches || histBatches.length === 0) {
      alert('No hay lotes históricos registrados para exportar.');
      return;
    }

    const BOM = '\uFEFF';

    // 1. Resumen por Lotes
    const headersLotes = ['Lote / Documento', 'Fecha de Registro', 'Total Etiquetas/Prendas', 'Referencias Contenidas'];
    const rowsLotes = histBatches.map(b => {
      const summaryStr = Object.entries(b.summary || {}).map(([ref, count]) => `${ref}: ${count}`).join(' | ');
      const dateFormatted = b.createdAt ? new Date(b.createdAt).toLocaleString('es-CO') : 'Sin Fecha';
      return [
        b.docName,
        dateFormatted,
        b.garments?.length || 0,
        summaryStr
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';');
    });

    // 2. Resumen Consolidado por Categoría y Producto
    const catMap: Record<string, { categoryName: string; refCode: string; prodName: string; totalGarments: number }> = {};

    histBatches.forEach(b => {
      (b.garments || []).forEach((g: any) => {
        const prod = products.find(p => p.id === g.product_id || p.codigo_referencia === g.reference_name);
        const catObj = categories.find(c => c.id === prod?.category_id);
        const catName = catObj?.categoria || prod?.categoria || 'Sin Categoría';
        const refCode = g.reference_name || prod?.codigo_referencia || 'Desconocido';
        const prodName = prod?.nombre_producto || refCode;
        const key = `${catName}___${refCode}`;

        if (!catMap[key]) {
          catMap[key] = {
            categoryName: catName,
            refCode,
            prodName,
            totalGarments: 0
          };
        }
        catMap[key].totalGarments += 1;
      });
    });

    const headersCat = ['Categoría', 'Código Referencia', 'Nombre Producto', 'Total Prendas / Etiquetas'];
    const rowsCat = Object.values(catMap).map(item => {
      return [
        item.categoryName,
        item.refCode,
        item.prodName,
        item.totalGarments
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';');
    });

    // 3. Detalle Individual de Etiquetas
    const headersDetalle = ['ID Prenda', 'Código de Barras', 'Lote / Documento', 'Referencia', 'Nombre Producto', 'Categoría', 'Color', 'Talla', 'Fecha Creación'];
    const allGarmentRows: string[] = [];

    histBatches.forEach(b => {
      (b.garments || []).forEach((g: any) => {
        const prod = products.find(p => p.id === g.product_id || p.codigo_referencia === g.reference_name);
        const catObj = categories.find(c => c.id === prod?.category_id);
        const catName = catObj?.categoria || prod?.categoria || 'Sin Categoría';
        const refCode = g.reference_name || prod?.codigo_referencia || 'Desconocido';
        const prodName = prod?.nombre_producto || refCode;
        const dateFormatted = g.created_at ? new Date(g.created_at).toLocaleString('es-CO') : '';

        const row = [
          g.id || '',
          g.barcode || '',
          g.historical_doc || b.docName || 'Inventario Histórico',
          refCode,
          prodName,
          catName,
          g.color_name || '—',
          g.size_code || '—',
          dateFormatted
        ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';');

        allGarmentRows.push(row);
      });
    });

    const csvContent = BOM +
      '=== INFORME CONSOLIDADO DE LOTES DE ETIQUETAS ===\n' +
      headersLotes.join(';') + '\n' +
      rowsLotes.join('\n') + '\n\n' +
      '=== CONSOLIDADO POR CATEGORÍA Y PRODUCTO ===\n' +
      headersCat.join(';') + '\n' +
      rowsCat.join('\n') + '\n\n' +
      '=== DETALLE COMPLETO DE ETIQUETAS GENERADAS ===\n' +
      headersDetalle.join(';') + '\n' +
      allGarmentRows.join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `informe_lotes_etiquetas_historico_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportKardexToExcel = () => {
    if (!kardex || kardex.length === 0) {
      alert('No hay movimientos en el Kardex para exportar.');
      return;
    }

    const BOM = '\uFEFF';
    const headers = [
      'Fecha / Hora',
      'Tipo Movimiento',
      'Documento Origen',
      'Código Referencia',
      'Nombre Producto',
      'Categoría',
      'Color / Tela',
      'Talla',
      'Cantidad',
      'Saldo Anterior',
      'Saldo Nuevo',
      'Bodega',
      'Usuario',
      'Observaciones'
    ];

    const rows = kardex.map(mov => {
      const dateStr = mov.created_at ? new Date(mov.created_at).toLocaleString('es-CO') : '';
      const catName = mov.products?.categories?.categoria || mov.products?.categoria || 'Sin Categoría';
      const colorTela = mov.colors?.nombre_color || mov.fabrics?.nombre_tela || '—';
      const warehouseName = mov.warehouse_dest?.nombre_bodega || mov.warehouse_orig?.nombre_bodega || '—';
      const isPositive = mov.tipo_movimiento.toLowerCase().includes('ingreso') || mov.tipo_movimiento.toLowerCase().includes('positivo') || mov.tipo_movimiento.toLowerCase().includes('entrada') || mov.tipo_movimiento.toLowerCase().includes('devolucion');
      const formattedQty = isPositive ? `+${mov.cantidad}` : `-${mov.cantidad}`;

      return [
        dateStr,
        mov.tipo_movimiento || '',
        mov.documento_origen || '',
        mov.products?.codigo_referencia || '',
        mov.products?.nombre_producto || '',
        catName,
        colorTela,
        mov.sizes?.codigo_talla || '',
        formattedQty,
        mov.saldo_anterior ?? '',
        mov.saldo_nuevo ?? '',
        warehouseName,
        mov.usuario || '',
        mov.observaciones || ''
      ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';');
    });

    const csvContent = BOM + [headers.join(';'), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kardex_historial_movimientos_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Exportar Plano Único de Inventario por Bodega (Excel / CSV)
  const [showExportWarehouseModal, setShowExportWarehouseModal] = useState(false);
  const [selectedExportWarehouseId, setSelectedExportWarehouseId] = useState('');
  const [exportingWarehouseFlat, setExportingWarehouseFlat] = useState(false);

  const handleExportWarehouseFlatReport = async () => {
    if (!selectedExportWarehouseId) {
      alert('Por favor selecciona una bodega para exportar el plano.');
      return;
    }

    setExportingWarehouseFlat(true);
    try {
      const targetWh = warehouses.find(w => w.id === selectedExportWarehouseId);
      const whName = targetWh?.nombre_bodega || 'Bodega';

      // 1. Consultar existencias de stock de la bodega seleccionada
      const whStock = stock.filter(s => isSameWarehouse(s, targetWh));

      // 2. Consultar prendas individuales con stickers/código de barras asociadas a esta bodega o por referencias de stock
      let individualGarments = await fetchAllPages(
        supabase
          .from('individual_garments')
          .select('*')
          .eq('warehouse_id', selectedExportWarehouseId)
          .neq('status', 'vendido')
          .neq('status', 'en_transito'),
        100000
      );

      // Si por alguna razón individual_garments conserva las prendas con warehouse_id nulo/diferente, traer por las referencias activas de stock
      if (!individualGarments || individualGarments.length === 0) {
        const refNames = Array.from(new Set(whStock.map(s => s.products?.codigo_referencia || s.products?.nombre_producto).filter(Boolean)));
        if (refNames.length > 0) {
          const { data: fallbackGarms } = await supabase
            .from('individual_garments')
            .select('*')
            .in('reference_name', refNames)
            .neq('status', 'vendido')
            .neq('status', 'en_transito')
            .limit(10000);
          individualGarments = fallbackGarms || [];
        }
      }

      // 3. Consultar traslados recibidos o destinados a esta bodega para identificar prendas que llegaron de traslados
      const { data: incomingTransfers } = await supabase
        .from('finished_goods_transfers')
        .select(`
          id,
          consecutive,
          estado,
          warehouse_orig_id,
          warehouse_dest_id,
          created_at,
          updated_at,
          observaciones,
          orig:warehouses!finished_goods_transfers_warehouse_orig_id_fkey (nombre_bodega),
          finished_goods_transfer_items (
            id,
            product_id,
            color_id,
            size_id,
            cantidad,
            barcodes
          )
        `)
        .eq('warehouse_dest_id', selectedExportWarehouseId)
        .order('created_at', { ascending: false });

      // Mapa de trazabilidad por código de barras / SKU
      interface TransferGarmentInfo {
        llegoDeTraslado: string;
        fechaLlegadaTraslado: string;
        documentoTraslado: string;
        bodegaOrigenTraslado: string;
      }

      const transferByBarcode = new Map<string, TransferGarmentInfo>();
      const transferBySku = new Map<string, TransferGarmentInfo>();

      (incomingTransfers || []).forEach((tx: any) => {
        const docCode = `TR-${String(tx.consecutive || 0).padStart(4, '0')}`;
        const origName = tx.orig?.nombre_bodega || 'Bodega Origen';
        const transferDateRaw = tx.updated_at || tx.created_at;
        const transferDate = transferDateRaw ? new Date(transferDateRaw).toLocaleString('es-CO') : '—';

        const info: TransferGarmentInfo = {
          llegoDeTraslado: 'SÍ',
          fechaLlegadaTraslado: transferDate,
          documentoTraslado: docCode,
          bodegaOrigenTraslado: origName
        };

        (tx.finished_goods_transfer_items || []).forEach((item: any) => {
          // Si el traslado especifica códigos de barras exactos
          if (Array.isArray(item.barcodes)) {
            item.barcodes.forEach((bc: string) => {
              if (bc && !transferByBarcode.has(String(bc).trim())) {
                transferByBarcode.set(String(bc).trim(), info);
              }
            });
          }

          // Indexar también por clave SKU (producto + color + talla) para prendas/stock consolidados
          const skuKey = `${item.product_id}_${item.color_id || 'null'}_${item.size_id || 'null'}`;
          if (!transferBySku.has(skuKey)) {
            transferBySku.set(skuKey, info);
          }
        });
      });

      // Map origin source for each stock item by querying recent Kardex movements for this warehouse
      const { data: whKardex } = await supabase
        .from('finished_goods_kardex')
        .select('product_id, size_id, color_id, tipo_movimiento, documento_origen, observaciones, created_at, warehouse_orig_id')
        .or(`warehouse_dest_id.eq.${selectedExportWarehouseId},warehouse_orig_id.eq.${selectedExportWarehouseId}`)
        .order('created_at', { ascending: false });

      // Create lookup map for stock origin y traslados detectados por Kardex
      const originSourceMap: Record<string, string> = {};
      const kardexTransferMap: Record<string, TransferGarmentInfo> = {};

      (whKardex || []).forEach((k: any) => {
        const key = `${k.product_id}_${k.color_id || 'null'}_${k.size_id}`;
        const movLower = (k.tipo_movimiento || '').toLowerCase();
        const docLower = (k.documento_origen || '').toLowerCase();
        const obsLower = (k.observaciones || '').toLowerCase();

        const isTransfer = movLower.includes('traslado') || movLower.includes('transferencia') || docLower.includes('transferencia') || docLower.includes('tr-');

        if (isTransfer && !kardexTransferMap[key]) {
          const origWh = warehouses.find(w => w.id === k.warehouse_orig_id);
          kardexTransferMap[key] = {
            llegoDeTraslado: 'SÍ',
            fechaLlegadaTraslado: k.created_at ? new Date(k.created_at).toLocaleString('es-CO') : '—',
            documentoTraslado: k.documento_origen || 'TR-KARDEX',
            bodegaOrigenTraslado: origWh?.nombre_bodega || 'Bodega Origen'
          };
        }

        if (!originSourceMap[key]) {
          if (isTransfer) {
            originSourceMap[key] = 'Traslado Inter-Bodega';
          } else if (movLower.includes('calidad') || docLower.includes('inspección') || docLower.includes('calidad') || obsLower.includes('calidad')) {
            originSourceMap[key] = 'Ingreso de Calidad';
          } else if (movLower.includes('inicial') || movLower.includes('histórico') || docLower.includes('históric') || docLower.includes('asistente') || obsLower.includes('historico') || obsLower.includes('etiqueta')) {
            originSourceMap[key] = 'Carga Histórica / Lote Inicial';
          } else if (movLower.includes('ajuste')) {
            originSourceMap[key] = 'Ajuste Manual de Inventario';
          } else {
            originSourceMap[key] = k.tipo_movimiento || 'Ingreso Regular';
          }
        }
      });

      // Create lookup maps for fast and flexible matching of individual garments
      const norm = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const usedGarmentIds = new Set<string>();

      const BOM = '\uFEFF';
      const headers = [
        'ID Prenda / Serial',
        'barcode',
        'etiqueta',
        'Bodega',
        'Código Referencia',
        'Nombre Producto',
        'Categoría',
        'Color',
        'Talla',
        'Cantidad Disponible',
        'Estado Prenda',
        'Origen / Canal de Ingreso',
        '¿Llegó de Traslado?',
        'Fecha Llegada Traslado',
        'Documento Traslado',
        'Bodega Origen Traslado',
        'Fecha Registro'
      ];

      const rows: string[] = [];

      if (individualGarments && individualGarments.length > 0) {
        // Mapear exactamente 1 fila por cada prenda física real registrada en la bodega
        individualGarments.forEach((g: any) => {
          const gRefNorm = norm(g.reference_name);
          const matchedProd = products.find((p: any) => {
            const pCode = norm(p.codigo_referencia);
            const pName = norm(p.nombre_producto);
            return (pCode && (gRefNorm === pCode || gRefNorm.includes(pCode))) ||
                   (pName && (gRefNorm === pName || gRefNorm.includes(pName) || pName.includes(gRefNorm)));
          });

          const refCode = matchedProd?.codigo_referencia || g.reference_name || 'SIN-REF';
          const prodName = matchedProd?.nombre_producto || g.reference_name || 'Prenda';
          const catName = matchedProd?.categories?.categoria || matchedProd?.categoria || 'General';
          const colorDisplay = g.color_name || '—';
          const sizeDisplay = g.size_code || 'ST';
          const statusVal = g.status || 'Aprobada';

          // Verificar si esta prenda específica llegó de traslado (por barcode o por SKU/Kardex)
          const gBarcode = String(g.barcode || '').trim();
          let transferInfo = transferByBarcode.get(gBarcode);

          if (!transferInfo && matchedProd) {
            // Buscar por skuKey
            const matchedColor = colors.find((c: any) => norm(c.nombre_color) === norm(g.color_name));
            const matchedSize = sizes.find((s: any) => norm(s.codigo_talla) === norm(g.size_code) || norm(s.nombre_talla) === norm(g.size_code));
            const skuKey = `${matchedProd.id}_${matchedColor?.id || 'null'}_${matchedSize?.id || 'null'}`;
            transferInfo = transferBySku.get(skuKey) || kardexTransferMap[skuKey];
          }

          const llegoTraslado = transferInfo ? transferInfo.llegoDeTraslado : 'NO';
          const fechaTraslado = transferInfo ? transferInfo.fechaLlegadaTraslado : '—';
          const docTraslado = transferInfo ? transferInfo.documentoTraslado : '—';
          const bodegaOrigen = transferInfo ? transferInfo.bodegaOrigenTraslado : '—';

          const canalIngreso = transferInfo 
            ? `Traslado Inter-Bodega (${transferInfo.documentoTraslado})` 
            : (g.historical_doc || (g.is_historical ? 'Carga Histórica / Lote Inicial' : 'Ingreso Regular / Calidad'));
          const fechaReg = g.created_at ? new Date(g.created_at).toLocaleString('es-CO') : '';

          rows.push([
            g.id,
            g.barcode,
            g.barcode,
            whName,
            refCode,
            prodName,
            catName,
            colorDisplay,
            sizeDisplay,
            1, // Cada fila representa exactamente 1 unidad física
            statusVal,
            canalIngreso,
            llegoTraslado,
            fechaTraslado,
            docTraslado,
            bodegaOrigen,
            fechaReg
          ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';'));
        });
      } else {
        // Fallback para bodegas sin registro 1-a-1 en individual_garments: expandir existencias de finished_goods_stock
        whStock.forEach((st: any) => {
          const prod = st.products;
          const refCode = prod?.codigo_referencia || '';
          const prodName = prod?.nombre_producto || refCode || 'Producto';
          const catName = prod?.categories?.categoria || prod?.categoria || categories.find(c => String(c.id).toLowerCase() === String(prod?.category_id).toLowerCase())?.categoria || 'Sin Categoría';
          const key = `${st.product_id}_${st.color_id || 'null'}_${st.size_id}`;
          const transferInfo = transferBySku.get(key) || kardexTransferMap[key];

          const llegoTraslado = transferInfo ? transferInfo.llegoDeTraslado : 'NO';
          const fechaTraslado = transferInfo ? transferInfo.fechaLlegadaTraslado : '—';
          const docTraslado = transferInfo ? transferInfo.documentoTraslado : '—';
          const bodegaOrigen = transferInfo ? transferInfo.bodegaOrigenTraslado : '—';

          const canalIngreso = transferInfo 
            ? `Traslado Inter-Bodega (${transferInfo.documentoTraslado})` 
            : (originSourceMap[key] || 'Ingreso Regular / Calidad');
          const totalQty = Math.max(0, Number(st.cantidad_disponible || 0));

          for (let i = 0; i < totalQty; i++) {
            rows.push([
              st.id,
              refCode || '',
              '',
              whName,
              refCode,
              prodName,
              catName,
              st.colors?.nombre_color || '—',
              st.sizes?.codigo_talla || 'ST',
              1,
              'Disponible en Stock',
              canalIngreso,
              llegoTraslado,
              fechaTraslado,
              docTraslado,
              bodegaOrigen,
              st.created_at ? new Date(st.created_at).toLocaleString('es-CO') : ''
            ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';'));
          }
        });
      }

      if (rows.length === 0) {
        alert(`La bodega "${whName}" actualmente no cuenta con prendas ni existencias registradas.`);
        setExportingWarehouseFlat(false);
        return;
      }

      const csvContent = BOM + [headers.join(';'), ...rows].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const cleanWhName = whName.toLowerCase().replace(/[^a-z0-9]/g, '_');
      a.download = `plano_inventario_${cleanWhName}_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);

      setShowExportWarehouseModal(false);
      setSelectedExportWarehouseId('');
    } catch (err: any) {
      console.error('Error al exportar plano de bodega:', err);
      alert('Error al generar plano: ' + err.message);
    } finally {
      setExportingWarehouseFlat(false);
    }
  };

  const [stickerConfig, setStickerConfig] = useState({
    monochromeMode: false,
    headerText: 'CORTES BREINER',
    stickerWidthMm: 50,
    stickerHeightMm: 80,
    columnsPerRow: 3,
    gapMm: 2,
    headerFontSize: 14,
    refFontSize: 15,
    refFontWeight: '900',
    barcodeHeight: 55,
    barcodeLineWidth: 2,
    barcodeFontSize: 13,
    barcodeType: 'code128',
    sizeFontSize: 16,
    sizeBgColor: '#0f172a'
  });

  const handleAddHistItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!histProduct) return alert('Selecciona un producto.');
    if (!histSize) return alert('Selecciona una talla.');
    if (histQty <= 0) return alert('La cantidad debe ser mayor a 0.');
    if (!histWarehouseId) return alert('Selecciona una bodega de destino.');

    const selectedProd = products.find(p => p.id === histProduct);
    const selectedColor = colors.find(c => c.id === histColor);
    const selectedSize = sizes.find(s => s.id === histSize);

    const newItem = {
      id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 9),
      productId: histProduct,
      productRef: selectedProd?.codigo_referencia || '',
      productName: selectedProd?.nombre_producto || selectedProd?.name || 'Desconocido',
      colorId: histColor || null,
      colorName: selectedColor?.nombre_color || '-',
      sizeId: histSize,
      sizeCode: selectedSize?.codigo_talla || 'ST',
      qty: histQty,
      notes: histNotes
    };

    setHistCountedList([newItem, ...histCountedList]);
    setHistQty(1);
    setHistNotes('');
  };

  const handleRemoveHistItem = (id: string) => {
    setHistCountedList(histCountedList.filter(item => item.id !== id));
  };

  const handleProcessHistLoad = async () => {
    if (histCountedList.length === 0) {
      alert('Debes agregar al menos una referencia al conteo.');
      return;
    }
    if (!histWarehouseId) {
      alert('Debes seleccionar la bodega destino antes de procesar el inventario.');
      return;
    }

    const totalQty = histCountedList.reduce((sum, item) => sum + item.qty, 0);
    const selectedWhName = warehouses.find(w => w.id === histWarehouseId)?.nombre_bodega || 'la bodega seleccionada';

    if (!confirm(`¿Confirmas la carga de este inventario histórico?\n\n  Se generarán ${totalQty} códigos individuales.\n  Se alimentará ${selectedWhName}.\n  Se registrarán los ingresos correspondientes en el Kardex.`)) {
      return;
    }

    setHistProcessing(true);
    try {
      const res = await fetch('/api/inventory/historical-load', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: histCountedList,
          docName: histDocName,
          warehouseId: histWarehouseId,
          userEmail: user?.email || 'Sistema'
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al procesar inventario histórico.');

      alert(`✅ CARGA EXITOSA:\n\n• Se crearon ${data.createdCount} prendas individuales con códigos de barras.\n• El stock consolidado fue actualizado en ${selectedWhName}.`);
      setHistSuccessGarments(data.garments || []);
      setHistCountedList([]);
      setShowHistLabelsModal(true);
      await fetchStock();
      await fetchKardex();
      await fetchHistoricalBatches();
    } catch (err: any) {
      console.error(err);
      alert('❌ Error al cargar inventario: ' + err.message);
    } finally {
      setHistProcessing(false);
    }
  };

  const handlePrintHistLabels = () => {
    const cols = stickerConfig.columnsPerRow || 3;
    const wMm = stickerConfig.stickerWidthMm || 50;
    const hMm = stickerConfig.stickerHeightMm || 80;
    const gapMm = stickerConfig.gapMm ?? 2;
    const pageWMm = (wMm * cols) + (gapMm * (cols - 1));

    const rows: any[][] = [];
    for (let i = 0; i < histSuccessGarments.length; i += cols) {
      rows.push(histSuccessGarments.slice(i, i + cols));
    }

    const barcodeImages: Record<string, string> = {};
    histSuccessGarments.forEach((g: any) => {
      const imgEl = document.querySelector(`#hist-barcode-container-${g.barcode} img`);
      if (imgEl) {
        barcodeImages[g.barcode] = (imgEl as HTMLImageElement).src;
      }
    });

    const rowsHtml = rows.map(rowGarments => {
      const cardsHtml = rowGarments.map((g: any, idx: number) => {
        const imgSrc = barcodeImages[g.barcode] || '';
        const refName = (g.reference_name || 'Referencia').replace(/\s*\[.*?\]/g, '').trim();
        const marginRight = (idx < rowGarments.length - 1) ? `margin-right:${gapMm}mm;` : '';
        const headerColor = stickerConfig.monochromeMode ? '#000000' : '#80082E';
        const colorTextColor = stickerConfig.monochromeMode ? '#000000' : '#64748b';
        const sizeBg = stickerConfig.monochromeMode ? '#000000' : (stickerConfig.sizeBgColor || '#0f172a');
        return `
          <div class="card" style="${marginRight}">
            <div class="top">
              <span style="font-size:${stickerConfig.headerFontSize}px;font-weight:900;color:${headerColor};">
                ${stickerConfig.headerText || 'CORTES BREINER'}
              </span>
            </div>
            <div class="mid">
              <span style="font-size:${stickerConfig.refFontSize}px;font-weight:${stickerConfig.refFontWeight};color:#000000;text-align:center;">
                ${refName}
              </span>
              ${g.color_name ? `<span style="font-size:${Math.max(10, stickerConfig.refFontSize - 3)}px;color:${colorTextColor};">${g.color_name}</span>` : ''}
              ${imgSrc ? `<img src="${imgSrc}" style="max-width:90%;height:auto;" />` : ''}
              <span style="font-size:${stickerConfig.barcodeFontSize || 12}px;font-family:monospace;letter-spacing:0.12em;font-weight:900;">
                ${g.barcode || '00420001'}
              </span>
            </div>
            <div class="bot">
              <span style="font-size:${stickerConfig.sizeFontSize}px;font-weight:900;background:${sizeBg};color:white;padding:1px 8px;border-radius:3px;">
                ${g.size_code || 'S/T'}
              </span>
            </div>
          </div>`;
      }).join('');
      return `<div class="row">${cardsHtml}</div>`;
    }).join('');

    const printWindow = window.open('', '_blank');
    if (!printWindow) return alert('Por favor habilita las ventanas emergentes para imprimir.');

    const htmlContent = `<!DOCTYPE html>
<html>
<head>
  <title>Impresión de Etiquetas de Inventario Histórico</title>
  <style>
    @media print {
      @page {
        size: ${pageWMm}mm ${hMm}mm;
        margin: 0;
      }
      body { margin: 0; }
    }
    body {
      background: #f1f5f9;
      font-family: system-ui, -apple-system, sans-serif;
      margin: 10px;
    }
    .page-container {
      display: flex;
      flex-direction: column;
      gap: ${gapMm}mm;
    }
    .row {
      display: flex;
      width: ${pageWMm}mm;
      height: ${hMm}mm;
      box-sizing: border-box;
      page-break-after: always;
      background: white;
    }
    .card {
      width: ${wMm}mm;
      height: ${hMm}mm;
      box-sizing: border-box;
      padding: 3.5mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: 1px dashed #cbd5e1;
      background: white;
    }
    @media print {
      body { background: white; margin: 0; }
      .card { border: none; }
    }
    .top {
      text-align: center;
      border-bottom: 1.5px solid #000;
      padding-bottom: 1mm;
      margin-bottom: 1mm;
    }
    .mid {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      flex: 1;
      gap: 1.2mm;
    }
    .bot {
      display: flex;
      justify-content: center;
      border-top: 1.5px solid #000;
      padding-top: 1mm;
      margin-top: 1mm;
    }
  </style>
</head>
<body>
  <div class="page-container">
    ${rowsHtml}
  </div>
  <script>
    window.onload = function() {
      window.print();
      setTimeout(function() { window.close(); }, 500);
    };
  </script>
</body>
</html>`;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  // Conteo Sincrónico Físico por Bodega en Tiempo Real (Actualización cada minuto)
  const [physicalCounts, setPhysicalCounts] = useState<Record<string, number>>({});
  const [lastSyncTime, setLastSyncTime] = useState<Date>(new Date());
  const [isSyncingPhysical, setIsSyncingPhysical] = useState<boolean>(false);

  const fetchPhysicalWarehouseCounts = async (whList?: any[]) => {
    setIsSyncingPhysical(true);
    try {
      const list = (whList && whList.length > 0) ? whList : warehouses;
      if (!list || list.length === 0) return;

      const countsMap: Record<string, number> = {};
      await Promise.all(
        list.map(async (w: any) => {
          const { count, error } = await supabase
            .from('individual_garments')
            .select('id', { count: 'exact', head: true })
            .eq('warehouse_id', w.id)
            .neq('status', 'vendido')
            .neq('status', 'en_transito');

          if (!error && typeof count === 'number') {
            countsMap[w.id] = count;
          }
        })
      );
      setPhysicalCounts(countsMap);
      setLastSyncTime(new Date());
    } catch (err) {
      console.error('Error fetching physical counts:', err);
    } finally {
      setIsSyncingPhysical(false);
    }
  };

  useEffect(() => {
    supabase.from('company_params').select('*').eq('name', 'print_sticker_config').maybeSingle().then(({ data }) => {
      if (data && data.value) {
        try {
          const parsed = JSON.parse(data.value);
          setStickerConfig(prev => ({ ...prev, ...parsed }));
        } catch (e) {}
      }
    });
    fetchMasters().then((masters) => {
      fetchStock();
      fetchKardex();
      fetchTransfers();
      fetchHistoricalBatches();
      if (masters?.warehouses) {
        fetchPhysicalWarehouseCounts(masters.warehouses);
      }
    });
  }, []);

  // Sincronización periódica moderada de stock cuando la pestaña está visible
  useEffect(() => {
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchStock();
      }
    }, 120000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (activeTab === 'historical_inventory') {
      fetchHistoricalBatches();
    }
  }, [activeTab]);

  const fetchRecentApprovedInspections = async () => {
    try {
      const { data, error } = await supabase
        .from('quality_inspections')
        .select(`
          *,
          orders (id, consecutive, client_name),
          sewing_orders (id, confeccion_code, products (nombre_producto, codigo_referencia))
        `)
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) throw error;
      setRecentApprovedInspections(data || []);
    } catch (err: any) {
      console.error('Error fetching quality inspections for revert:', err);
    }
  };

  const openRevertModal = async () => {
    await fetchRecentApprovedInspections();
    setShowRevertModal(true);
  };

  const handleExecuteInventoryRevert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInspectionId) {
      alert('Por favor selecciona la orden / inspección a revertir.');
      return;
    }

    const selectedIns = recentApprovedInspections.find(i => i.id === selectedInspectionId);
    const orderCode = selectedIns?.sewing_orders?.confeccion_code || (selectedIns?.orders?.consecutive ? `OC-${selectedIns.orders.consecutive.toString().padStart(4, '0')}` : selectedInspectionId);

    if (!confirm(`⚠️ ¿Confirmas revertir el ingreso a inventario de la inspección/lote ${orderCode}?\n\n• Se descontarán las prendas ingresadas al inventario.\n• Se registrará la reversión en el Kardex.\n• La inspección se moverá a la Etapa ${targetStage} de Calidad para que pueda corregirse.`)) {
      return;
    }

    setExecutingRevert(true);
    try {
      // 1. Revertir inventario físico y Kardex
      await revertQualityApprovalFromInventory(selectedInspectionId);

      // 2. Actualizar la inspección de calidad al stage seleccionado para reingreso/corrección
      const newStatus = targetStage === 1 ? 'En Proceso' : targetStage === 2 ? 'Reproceso' : targetStage === 3 ? 'Empacado' : 'En Proceso';
      await supabase
        .from('quality_inspections')
        .update({
          current_stage: targetStage,
          status: newStatus,
          closed_at: null,
          pago_status: 'Pendiente de aprobación financiera',
          updated_at: new Date().toISOString()
        })
        .eq('id', selectedInspectionId);

      alert(`✅ REVERSIÓN EXITOSA:\n\n• El inventario de la orden ${orderCode} fue devuelto y descontado correctamente.\n• Se registró la reversión en el Kardex.\n• La orden fue enviada a Calidad (Etapa ${targetStage}) para su reingreso.`);

      setShowRevertModal(false);
      setSelectedInspectionId('');
      await fetchStock();
      await fetchKardex();
    } catch (err: any) {
      console.error('Error executing inventory revert:', err);
      alert('❌ Error al revertir inventario: ' + err.message);
    } finally {
      setExecutingRevert(false);
    }
  };

  const handleOpenUnitDetails = async (item: any) => {
    setSelectedStockItemForDetail(item);
    setShowUnitDetailModal(true);
    setLoadingUnits(true);
    try {
      const refName = item.products?.nombre_producto || item.products?.name || item.products?.codigo_referencia || '';
      const colorName = item.colors?.nombre_color || '';
      const sizeCode = item.sizes?.codigo_talla || '';

      let query = supabase
        .from('individual_garments')
        .select(`
          *,
          quality_inspections (
            id, status, created_at,
            sewing_orders (id, confeccion_code),
            orders (id, internal_code, consecutive)
          )
        `)
        .order('created_at', { ascending: false });

      if (item.warehouse_id) {
        query = query.eq('warehouse_id', item.warehouse_id);
      }
      query = query.neq('status', 'vendido').neq('status', 'en_transito');

      if (refName) {
        query = query.ilike('reference_name', `%${refName.replace(/\s*\[.*?\]/g, '').trim()}%`);
      }
      if (sizeCode) {
        query = query.eq('size_code', sizeCode);
      }
      if (colorName && colorName !== '—') {
        query = query.eq('color_name', colorName);
      }

      const { data, error } = await query;
      if (error) throw error;
      
      let finalGarments = data || [];
      // Acotar exactamente a la cantidad real disponible en stock
      if (item.cantidad_disponible > 0 && finalGarments.length > item.cantidad_disponible) {
        finalGarments = finalGarments.slice(0, item.cantidad_disponible);
      }

      setUnitGarments(finalGarments);
    } catch (err: any) {
      console.error('Error fetching unit details:', err);
    } finally {
      setLoadingUnits(false);
    }
  };

  const fetchAllPages = async (queryBuilder: any, maxRecords = 50000) => {
    let allData: any[] = [];
    let page = 0;
    const pageSize = 1000;
    while (true) {
      const { data, error } = await queryBuilder.range(page * pageSize, (page + 1) * pageSize - 1);
      if (error || !data || data.length === 0) break;
      allData = allData.concat(data);
      if (data.length < pageSize || allData.length >= maxRecords) break;
      page++;
    }
    return allData;
  };

  const fetchMasters = async () => {
    setLoading(true);
    try {
      const [p, cRes, sRes, wRes, locRes, fabRes, catRes, stRes] = await Promise.all([
        fetchAllPages(supabase.from('products').select('id, nombre_producto, codigo_referencia, precio, categoria, category_id').neq('estado', 'inactivo')),
        supabase.from('colors').select('*'),
        supabase.from('sizes').select('*').order('orden_visual', { ascending: true }),
        supabase.from('warehouses').select('*').eq('estado', 'activo'),
        supabase.from('warehouse_locations').select('*'),
        supabase.from('fabrics').select('id, nombre_tela, codigo_tela').order('nombre_tela', { ascending: true }),
        supabase.from('categories').select('*'),
        supabase.from('stores').select('*')
      ]);

      const c = cRes.data || [];
      const s = sRes.data || [];
      const w = wRes.data || [];
      const loc = locRes.data || [];
      const fab = fabRes.data || [];
      const cat = catRes.data || [];
      const st = stRes.data || [];

      setProducts(p || []);
      setColors(c);
      setSizes(s);
      setWarehouses(w);
      setLocations(loc);
      setFabrics(fab);
      setCategories(cat);
      setStores(st);
      return { products: p, colors: c, sizes: s, warehouses: w, locations: loc, fabrics: fab, categories: cat, stores: st };
    } catch (err) {
      console.error('Error fetching masters:', err);
    } finally {
      setLoading(false);
    }
  };

  const [stockOrderMap, setStockOrderMap] = useState<Record<string, string>>({});

  const fetchStock = async () => {
    try {
      const stockData = await fetchAllPages(
        supabase
          .from('finished_goods_stock')
          .select(`
            id, warehouse_id, location_id, product_id, color_id, size_id, fabric_id,
            cantidad_disponible, cantidad_reservada, cantidad_en_transito, stock_minimo, stock_maximo,
            created_at, updated_at,
            products (id, nombre_producto, codigo_referencia, precio, categoria, category_id, categories (id, categoria)),
            colors (id, nombre_color, hex_color),
            fabrics:fabric_id (id, nombre_tela, codigo_tela),
            sizes (id, codigo_talla),
            warehouses (id, nombre_bodega),
            warehouse_locations (id, pasillo, estanteria, nivel, posicion)
          `)
      );

      setStock(stockData || []);

      // Resolver mapeo de Orden de Ingreso limpia por combinación SKU (limitado a las 100 más recientes)
      try {
        const { data: garmsData } = await supabase
          .from('individual_garments')
          .select(`
            reference_name, color_name, size_code,
            quality_inspections (
              id,
              sewing_orders (confeccion_code),
              orders (internal_code, consecutive)
            )
          `)
          .not('quality_inspection_id', 'is', null)
          .order('created_at', { ascending: false })
          .limit(100);

        const orderMap: Record<string, string> = {};

        if (garmsData && garmsData.length > 0) {
          for (const g of garmsData) {
            const ins: any = Array.isArray(g.quality_inspections) ? g.quality_inspections[0] : g.quality_inspections;
            const code = ins?.sewing_orders?.confeccion_code ||
              ins?.orders?.internal_code ||
              (ins?.orders?.consecutive ? `OC-${ins.orders.consecutive.toString().padStart(4, '0')}` : null);

            if (!code) continue;

            const refKey = (g.reference_name || '').replace(/\s*\[.*?\]/g, '').trim().toUpperCase();
            const colorKey = (g.color_name || '—').trim().toUpperCase();
            const sizeKey = (g.size_code || '').trim().toUpperCase();

            const key = `${refKey}___${colorKey}___${sizeKey}`;
            if (!orderMap[key]) {
              orderMap[key] = code;
            }
          }
        }

        // Fallback desde Kardex reciente con resolución de ID a código limpio (limitado a los 150 más recientes)
        const { data: kardexMovs } = await supabase
          .from('finished_goods_kardex')
          .select(`
            product_id, color_id, size_id, warehouse_dest_id, documento_origen,
            products (codigo_referencia, nombre_producto),
            colors (nombre_color),
            sizes (codigo_talla)
          `)
          .order('created_at', { ascending: false })
          .limit(150);

        if (kardexMovs) {
          // Extraer IDs de inspecciones para consultar sus códigos limpios
          const inspIdsToFetch: string[] = [];
          for (const k of kardexMovs) {
            if (k.documento_origen && k.documento_origen.startsWith('Inspección #')) {
              const uuid = k.documento_origen.replace('Inspección #', '').trim();
              if (uuid.length > 20) inspIdsToFetch.push(uuid);
            }
          }

          let inspCodeMap: Record<string, string> = {};
          if (inspIdsToFetch.length > 0) {
            const { data: inspDetails } = await supabase
              .from('quality_inspections')
              .select(`
                id,
                sewing_orders (confeccion_code),
                orders (internal_code, consecutive)
              `)
              .in('id', Array.from(new Set(inspIdsToFetch)));

            if (inspDetails) {
              inspDetails.forEach((ins: any) => {
                const cleanCode = ins.sewing_orders?.confeccion_code ||
                  ins.orders?.internal_code ||
                  (ins.orders?.consecutive ? `OC-${ins.orders.consecutive.toString().padStart(4, '0')}` : null);
                if (cleanCode) {
                  inspCodeMap[ins.id] = cleanCode;
                }
              });
            }
          }

          for (const k of kardexMovs) {
            if (!k.documento_origen) continue;
            let displayCode = k.documento_origen;
            if (k.documento_origen.startsWith('Inspección #')) {
              const uuid = k.documento_origen.replace('Inspección #', '').trim();
              if (inspCodeMap[uuid]) {
                displayCode = inspCodeMap[uuid];
              } else {
                continue;
              }
            }

            const stockKey = `${k.product_id}_${k.color_id || 'null'}_${k.size_id}_${k.warehouse_dest_id}`;
            if (!orderMap[stockKey]) {
              orderMap[stockKey] = displayCode;
            }
          }
        }

        setStockOrderMap(orderMap);
      } catch (errK) {
        console.error('Error resolving stock orders mapping:', errK);
      }
    } catch (err) {
      console.error('Error fetching stock:', err);
    }
  };

  const fetchKardex = async () => {
    try {
      const { data, error } = await supabase
        .from('finished_goods_kardex')
        .select(`
          id, created_at, tipo_movimiento, cantidad, saldo_anterior, saldo_nuevo, documento_origen, usuario, observaciones,
          product_id, color_id, size_id, warehouse_orig_id, warehouse_dest_id,
          products (id, nombre_producto, codigo_referencia, categoria, category_id, categories (id, categoria)),
          colors (id, nombre_color),
          fabrics:fabric_id (id, nombre_tela),
          sizes (id, codigo_talla),
          warehouse_orig:warehouses!finished_goods_kardex_warehouse_orig_id_fkey (nombre_bodega),
          warehouse_dest:warehouses!finished_goods_kardex_warehouse_dest_id_fkey (nombre_bodega)
        `)
        .order('created_at', { ascending: false })
        .limit(150);

      if (error) throw error;
      setKardex(data || []);
    } catch (err: any) {
      console.warn('Aviso al cargar kardex:', err?.message || err);
    }
  };

  const fetchTransfers = async () => {
    try {
      const { data, error } = await supabase
        .from('finished_goods_transfers')
        .select(`
          *,
          orig:warehouses!finished_goods_transfers_warehouse_orig_id_fkey (nombre_bodega),
          dest:warehouses!finished_goods_transfers_warehouse_dest_id_fkey (nombre_bodega),
          finished_goods_transfer_items (
            *,
            products (nombre_producto, codigo_referencia),
            colors (nombre_color),
            sizes (codigo_talla)
          )
        `)
        .order('created_at', { ascending: false })
        .limit(300);

      if (error) throw error;

      // Para que cargue al instante, solo resolvemos barcodes de los 25 traslados más recientes en paralelo
      const recentBarcodesSet = new Set<string>();
      (data || []).slice(0, 25).forEach((tx: any) => {
        (tx.finished_goods_transfer_items || []).forEach((it: any) => {
          if (it.barcodes && Array.isArray(it.barcodes)) {
            it.barcodes.forEach((bc: string) => {
              if (bc) recentBarcodesSet.add(String(bc).trim());
            });
          }
        });
      });
      const allBarcodes = Array.from(recentBarcodesSet);

      let barcodeGarmentMap: Record<string, string> = {};
      let barcodeColorMap: Record<string, string> = {};
      let barcodeSizeMap: Record<string, string> = {};
      if (allBarcodes.length > 0) {
        const chunks: string[][] = [];
        for (let i = 0; i < allBarcodes.length; i += 300) {
          chunks.push(allBarcodes.slice(i, i + 300));
        }
        const results = await Promise.all(
          chunks.map(chunk =>
            supabase
              .from('individual_garments')
              .select('barcode, reference_name, color_name, size_code')
              .in('barcode', chunk)
          )
        );
        results.forEach(({ data: garments }) => {
          (garments || []).forEach((g: any) => {
            if (g.barcode) {
              const key = g.barcode.trim().toUpperCase();
              if (g.reference_name) barcodeGarmentMap[key] = g.reference_name;
              if (g.color_name) barcodeColorMap[key] = g.color_name;
              if (g.size_code) barcodeSizeMap[key] = g.size_code;
            }
          });
        });
      }

      // Attach exact reference_name, color_name, size_code to transfer items
      const enrichedTransfers = (data || []).map((tx: any) => ({
        ...tx,
        finished_goods_transfer_items: (tx.finished_goods_transfer_items || []).map((it: any) => {
          let resolvedName = it.products?.nombre_producto;
          let resolvedColor = it.colors?.nombre_color;
          let resolvedSize = it.sizes?.codigo_talla;
          const breakdownMap = new Map<string, { reference_name: string; color_name: string; size_code: string; cantidad: number }>();

          if (it.barcodes && it.barcodes.length > 0) {
            it.barcodes.forEach((bc: string) => {
              const bcKey = String(bc || '').trim().toUpperCase();
              const bRef = barcodeGarmentMap[bcKey] || it.products?.nombre_producto || it.products?.codigo_referencia || 'Prenda';
              const bCol = barcodeColorMap[bcKey] || it.colors?.nombre_color || 'Estándar';
              const bSz = barcodeSizeMap[bcKey] || it.sizes?.codigo_talla || 'ST';

              if (!resolvedName && barcodeGarmentMap[bcKey]) resolvedName = barcodeGarmentMap[bcKey];
              if (barcodeColorMap[bcKey]) resolvedColor = barcodeColorMap[bcKey];
              if (barcodeSizeMap[bcKey]) resolvedSize = barcodeSizeMap[bcKey];

              const bKey = `${bRef}__${bCol}__${bSz}`;
              if (!breakdownMap.has(bKey)) {
                breakdownMap.set(bKey, { reference_name: bRef, color_name: bCol, size_code: bSz, cantidad: 0 });
              }
              breakdownMap.get(bKey)!.cantidad += 1;
            });
          }

          return {
            ...it,
            resolved_display_name: resolvedName || it.products?.nombre_producto || it.products?.codigo_referencia || 'Prenda Única / Lote Histórico',
            resolved_color_name: resolvedColor || it.colors?.nombre_color || 'Estándar',
            resolved_size_code: resolvedSize || it.sizes?.codigo_talla || 'ST',
            resolved_garments_breakdown: Array.from(breakdownMap.values())
          };
        })
      }));

      setTransfers(enrichedTransfers);
    } catch (err) {
      console.error('Error fetching transfers:', err);
    }
  };

  // Quick stats - Conteo sincrónico físico por bodega (excluyendo tránsito/confección)
  const availableStockList = useMemo(() => {
    return stock.filter(item => {
      const whName = (item.warehouses?.nombre_bodega || item.nombre_bodega || '').toLowerCase();
      return !whName.includes('transito') && !whName.includes('confeccion');
    });
  }, [stock]);

  // Total de prendas físicas disponibles sincrónico
  const totalGarments = useMemo(() => {
    let sum = 0;
    const activeWhs = warehouses.filter(w => {
      const wName = (w.nombre_bodega || '').toLowerCase();
      return !wName.includes('transito') && !wName.includes('confeccion');
    });

    activeWhs.forEach(w => {
      if (physicalCounts[w.id] !== undefined && physicalCounts[w.id] > 0) {
        sum += physicalCounts[w.id];
      } else {
        const whStock = stock.filter(s => isSameWarehouse(s, w));
        sum += whStock.reduce((acc, s) => acc + (s.cantidad_disponible || 0), 0);
      }
    });

    return sum > 0 ? sum : availableStockList.reduce((acc, item) => acc + (item.cantidad_disponible || 0), 0);
  }, [warehouses, physicalCounts, stock, availableStockList]);

  // Total de prendas en tránsito (Bodega Tránsito + Traslados inter-bodega)
  const transitTotal = useMemo(() => {
    let sum = 0;
    const transitWhs = warehouses.filter(w => {
      const wName = (w.nombre_bodega || '').toLowerCase();
      return wName.includes('transito') || wName.includes('confeccion');
    });

    transitWhs.forEach(w => {
      if (physicalCounts[w.id] !== undefined && physicalCounts[w.id] > 0) {
        sum += physicalCounts[w.id];
      } else {
        const whStock = stock.filter(s => isSameWarehouse(s, w));
        sum += whStock.reduce((acc, s) => acc + (s.cantidad_disponible || 0), 0);
      }
    });

    const pendingTxQty = transfers
      .filter(t => t.estado === 'Pendiente' || t.estado === 'EN_TRANSITO')
      .reduce((sum, t) => sum + (t.finished_goods_transfer_items || []).reduce((s: number, i: any) => s + Number(i.cantidad || 0), 0), 0);

    return sum > 0 ? sum : pendingTxQty;
  }, [warehouses, physicalCounts, stock, transfers]);

  const totalReserved = availableStockList.reduce((sum, item) => sum + (item.cantidad_reservada || 0), 0);

  const totalValue = useMemo(() => {
    let sum = 0;
    const activeWhs = warehouses.filter(w => {
      const wName = (w.nombre_bodega || '').toLowerCase();
      return !wName.includes('transito') && !wName.includes('confeccion');
    });

    activeWhs.forEach(w => {
      const whStock = stock.filter(s => isSameWarehouse(s, w));
      const hasPhysical = physicalCounts[w.id] !== undefined && physicalCounts[w.id] > 0;
      const whQty = hasPhysical ? physicalCounts[w.id] : whStock.reduce((acc, s) => acc + (s.cantidad_disponible || 0), 0);
      const avgPrice = whStock.length > 0 
        ? (whStock.reduce((acc, s) => acc + (s.products?.precio || 0), 0) / whStock.length)
        : 50000;
      
      const whVal = whStock.reduce((acc, s) => acc + ((s.cantidad_disponible || 0) * (s.products?.precio || 0)), 0);
      sum += (whVal > 0 && Math.abs(whStock.reduce((acc, s) => acc + (s.cantidad_disponible || 0), 0) - whQty) < 50) ? whVal : (whQty * avgPrice);
    });

    return sum > 0 ? sum : availableStockList.reduce((acc, item) => acc + ((item.cantidad_disponible || 0) * (item.products?.precio || 0)), 0);
  }, [warehouses, physicalCounts, stock, availableStockList]);
  
  const activeRefsCount = new Set(availableStockList.map(item => item.product_id)).size;
  const criticalItems = availableStockList.filter(item => item.cantidad_disponible <= (item.stock_minimo || 0) && item.stock_minimo > 0);
  
  const todayStart = new Date();
  todayStart.setHours(0,0,0,0);
  const entriesToday = kardex
    .filter(k => new Date(k.created_at) >= todayStart && (
      k.tipo_movimiento.toLowerCase().includes('ingreso') ||
      k.tipo_movimiento.toLowerCase().includes('positivo')
    ))
    .reduce((sum, k) => sum + k.cantidad, 0);
  const exitsToday = kardex
    .filter(k => new Date(k.created_at) >= todayStart && (
      k.tipo_movimiento.toLowerCase().includes('salida') ||
      k.tipo_movimiento.toLowerCase().includes('negativo') ||
      k.tipo_movimiento.toLowerCase().includes('despacho') ||
      k.tipo_movimiento.toLowerCase().includes('baja')
    ))
    .reduce((sum, k) => sum + k.cantidad, 0);

  // Filters stock
  const filteredStock = stock.filter(item => {
    const ref = item.products?.codigo_referencia || '';
    const name = item.products?.nombre_producto || '';
    const cat = (item.products?.categories?.categoria || item.products?.categoria || categories.find(c => String(c.id).toLowerCase() === String(item.products?.category_id).toLowerCase())?.categoria || '');
    const color = item.colors?.nombre_color || '';
    const size = item.sizes?.codigo_talla || '';
    const wh = item.warehouses?.nombre_bodega || '';
    
    let matchesSearch = false;
    if (resolvedBarcodeRef) {
      matchesSearch = (
        ref.toLowerCase() === resolvedBarcodeRef.toLowerCase() ||
        name.toLowerCase() === resolvedBarcodeRef.toLowerCase()
      );
      if (resolvedBarcodeColorId) matchesSearch = matchesSearch && item.color_id === resolvedBarcodeColorId;
      if (resolvedBarcodeSizeId) matchesSearch = matchesSearch && item.size_id === resolvedBarcodeSizeId;
    } else {
      matchesSearch = 
        ref.toLowerCase().includes(searchQuery.toLowerCase()) ||
        name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        cat.toLowerCase().includes(searchQuery.toLowerCase()) ||
        color.toLowerCase().includes(searchQuery.toLowerCase()) ||
        size.toLowerCase().includes(searchQuery.toLowerCase()) ||
        wh.toLowerCase().includes(searchQuery.toLowerCase());
    }
      
    const matchesWarehouse = filterWarehouse 
      ? isSameWarehouse(item, warehouses.find(w => w.id === filterWarehouse))
      : true;
    const matchesColor = filterColor ? item.color_id === filterColor : true;
    const matchesSize = filterSize ? item.size_id === filterSize : true;
    
    const matchesAlert = filterAlert === 'critical' 
      ? item.cantidad_disponible <= (item.stock_minimo || 0) && item.stock_minimo > 0
      : filterAlert === 'over' 
      ? item.cantidad_disponible >= (item.stock_maximo || 999999) && item.stock_maximo > 0
      : true;

    return matchesSearch && matchesWarehouse && matchesColor && matchesSize && matchesAlert;
  });

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLocation(true);
    try {
      const { error } = await supabase
        .from('warehouse_locations')
        .insert([locationForm]);
      if (error) throw error;
      
      setLocationForm({ warehouse_id: '', pasillo: '', estanteria: '', nivel: '', posicion: '' });
      setShowLocationModal(false);
      await fetchMasters();
    } catch (err: any) {
      alert('Error al guardar ubicación: ' + err.message);
    } finally {
      setSavingLocation(false);
    }
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAdjustment(true);
    try {
      const { stock_id, product_id, color_id, size_id, warehouse_id, type, cantidad, observaciones } = adjustmentForm;
      const isPositive = type === 'Ajuste positivo';
      const adjQty = isPositive ? Number(cantidad) : -Number(cantidad);

      let targetStockId = stock_id;
      let finalProductId = product_id;
      let finalColorId = color_id;
      let finalSizeId = size_id;
      let finalWarehouseId = warehouse_id;

      if (stock_id) {
        const item = stock.find(s => s.id === stock_id);
        if (item) {
          finalProductId = item.product_id;
          finalColorId = item.color_id;
          finalSizeId = item.size_id;
          finalWarehouseId = item.warehouse_id;
        }
      }

      // 1. Fetch current stock — discriminar por color_id Y fabric_id para que cada color/tela sea una fila distinta
      let stockQuery = supabase
        .from('finished_goods_stock')
        .select('*')
        .eq('warehouse_id', finalWarehouseId)
        .eq('product_id', finalProductId)
        .eq('size_id', finalSizeId);

      if (finalColorId) {
        stockQuery = stockQuery.eq('color_id', finalColorId);
      } else {
        stockQuery = stockQuery.is('color_id', null);
      }

      const finalFabricId = adjustmentForm.fabric_id || null;
      if (finalFabricId) {
        stockQuery = stockQuery.eq('fabric_id', finalFabricId);
      } else {
        stockQuery = stockQuery.is('fabric_id', null);
      }

      const { data: stockRecords } = await stockQuery.limit(1);
      const existingRecord = stockRecords?.[0];
      const saldoAnterior = existingRecord ? Number(existingRecord.cantidad_disponible) : 0;
      const saldoNuevo = saldoAnterior + adjQty;

      if (saldoNuevo < 0) {
        throw new Error('El saldo del inventario no puede ser negativo.');
      }

      if (existingRecord) {
        await supabase
          .from('finished_goods_stock')
          .update({ cantidad_disponible: saldoNuevo, updated_at: new Date().toISOString() })
          .eq('id', existingRecord.id);
      } else {
        await supabase
          .from('finished_goods_stock')
          .insert({
            warehouse_id: finalWarehouseId,
            product_id: finalProductId,
            color_id: finalColorId || null,
            fabric_id: finalFabricId || null,
            size_id: finalSizeId,
            cantidad_disponible: saldoNuevo
          });
      }

      // 2. Add to Kardex
      await supabase
        .from('finished_goods_kardex')
        .insert({
          product_id: finalProductId,
          color_id: finalColorId || null,
          fabric_id: finalFabricId || null,
          size_id: finalSizeId,
          tipo_movimiento: type,
          cantidad: Number(cantidad),
          saldo_anterior: saldoAnterior,
          saldo_nuevo: saldoNuevo,
          warehouse_dest_id: isPositive ? finalWarehouseId : null,
          warehouse_orig_id: isPositive ? null : finalWarehouseId,
          usuario: user?.email || 'Admin',
          observaciones: observaciones || 'Ajuste manual de inventario'
        });

      setShowAdjustmentModal(false);
      setAdjustmentForm({ stock_id: '', product_id: '', color_id: '', fabric_id: '', size_id: '', warehouse_id: '', type: 'Ajuste positivo', cantidad: 1, observaciones: '' });
      await fetchStock();
      await fetchKardex();
    } catch (err: any) {
      alert('Error en ajuste: ' + err.message);
    } finally {
      setSavingAdjustment(false);
    }
  };

  const handleSaveTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (transferForm.items.length === 0) return alert('Debes agregar al menos una referencia para transferir.');
    setSavingTransfer(true);
    try {
      // 1. Create transfer record in Pendiente state with collision-safe consecutive resolution
      let newTransfer: any = null;
      const initialPayload: any = {
        warehouse_orig_id: transferForm.warehouse_orig_id,
        warehouse_dest_id: transferForm.warehouse_dest_id,
        estado: 'Pendiente', // Starts as Pendiente (Requesting)
        usuario: user?.email || 'Usuario',
        observaciones: transferForm.observaciones
      };

      const { data: createdTx, error: txErr } = await supabase
        .from('finished_goods_transfers')
        .insert([initialPayload])
        .select()
        .single();

      if (txErr) {
        // If unique constraint violation on consecutive (e.g. sequence lagged behind manual inserts)
        if (txErr.code === '23505' || txErr.message?.includes('consecutive') || txErr.details?.includes('consecutive')) {
          console.warn('Colisión detectada en consecutive de transferencias. Resolviendo consecutivo más alto y reintentando...');
          const { data: maxRow } = await supabase
            .from('finished_goods_transfers')
            .select('consecutive')
            .order('consecutive', { ascending: false })
            .limit(1);

          const safeConsecutive = ((maxRow?.[0]?.consecutive) || 0) + 1;
          const { data: retryTx, error: retryErr } = await supabase
            .from('finished_goods_transfers')
            .insert([{ ...initialPayload, consecutive: safeConsecutive }])
            .select()
            .single();

          if (retryErr) throw retryErr;
          newTransfer = retryTx;
        } else {
          throw txErr;
        }
      } else {
        newTransfer = createdTx;
      }

      // 2. Register items & update origin stock (deducting origin immediately)
      for (const item of transferForm.items) {
        let finalProductId = item.product_id;
        
        if (!finalProductId && item.nameLabel) {
          const nameClean = item.nameLabel.trim().toUpperCase();
          const matchByName = products.find(p =>
            (p.codigo_referencia && p.codigo_referencia.trim().toUpperCase() === nameClean) ||
            (p.nombre_producto && p.nombre_producto.trim().toUpperCase() === nameClean) ||
            (p.nombre_producto && nameClean.includes(p.nombre_producto.trim().toUpperCase())) ||
            (p.codigo_referencia && nameClean.includes(p.codigo_referencia.trim().toUpperCase()))
          );
          if (matchByName) finalProductId = matchByName.id;
        }

        // If still no product_id found in products master, try matching with any product that isn't arbitrary, or keep null/valid
        if (!finalProductId) {
          const matchedRef = products.find(p => item.nameLabel && p.nombre_producto && item.nameLabel.toLowerCase().includes(p.nombre_producto.toLowerCase()));
          if (matchedRef) finalProductId = matchedRef.id;
        }

        const finalColorId = item.color_id || colors[0]?.id || null;
        const finalSizeId = item.size_id || sizes[0]?.id || '';

        const insertPayload: any = {
          transfer_id: newTransfer.id,
          product_id: finalProductId || products[0]?.id || '',
          color_id: finalColorId,
          size_id: finalSizeId,
          cantidad: Number(item.cantidad)
        };

        // Option: add barcodes if available
        if (item.barcodes || item.barcode) {
          insertPayload.barcodes = item.barcodes || (item.barcode ? [item.barcode] : []);
        }

        const { error: itemErr } = await supabase
          .from('finished_goods_transfer_items')
          .insert(insertPayload);

        if (itemErr) {
          console.error('Error al guardar ítem de transferencia:', itemErr);
          // If error is about missing barcodes column, retry without barcodes field
          if (itemErr.message?.includes('barcodes') || itemErr.details?.includes('barcodes')) {
            delete insertPayload.barcodes;
            const { error: retryErr } = await supabase
              .from('finished_goods_transfer_items')
              .insert(insertPayload);
            if (retryErr) throw retryErr;
          } else {
            throw itemErr;
          }
        }

        const targetProductId = finalProductId || item.product_id || products[0]?.id || '';
        const targetColorId = finalColorId;
        const targetSizeId = finalSizeId || item.size_id || sizes[0]?.id || '';

        // Deduct from origin stock (finished_goods_stock)
        let origQuery = supabase
          .from('finished_goods_stock')
          .select('*')
          .eq('warehouse_id', transferForm.warehouse_orig_id)
          .eq('product_id', targetProductId);

        if (targetSizeId) {
          origQuery = origQuery.eq('size_id', targetSizeId);
        }

        if (targetColorId) {
          origQuery = origQuery.eq('color_id', targetColorId);
        }

        let { data: origStock } = await origQuery.limit(1);

        if (!origStock || origStock.length === 0) {
          const { data: fallbackStock } = await supabase
            .from('finished_goods_stock')
            .select('*')
            .eq('warehouse_id', transferForm.warehouse_orig_id)
            .eq('product_id', targetProductId)
            .limit(1);
          origStock = fallbackStock;
        }

        const currentOrigQty = origStock?.[0] ? Number(origStock[0].cantidad_disponible) : 0;
        if (origStock?.[0]) {
          const newQty = Math.max(0, currentOrigQty - Number(item.cantidad));
          const { error: updErr } = await supabase
            .from('finished_goods_stock')
            .update({ cantidad_disponible: newQty })
            .eq('id', origStock[0].id);
          if (updErr) throw new Error('Error al actualizar existencias de origen: ' + updErr.message);
        }

        // Also update individual garments status to en_transito if barcodes scanned OR matched by reference/warehouse
        if (item.barcodes && item.barcodes.length > 0) {
          await supabase
            .from('individual_garments')
            .update({ status: 'en_transito' })
            .in('barcode', item.barcodes);
        } else {
          // If no specific barcodes scanned, update N garments of THIS product/reference from origin warehouse to en_transito
          const targetRefName = products.find(p => p.id === targetProductId)?.codigo_referencia;
          
          let garmsQuery = supabase
            .from('individual_garments')
            .select('id')
            .eq('warehouse_id', transferForm.warehouse_orig_id)
            .neq('status', 'vendido')
            .neq('status', 'en_transito');

          if (targetProductId) {
            garmsQuery = garmsQuery.or(`product_id.eq.${targetProductId}${targetRefName ? `,reference_name.ilike.%${targetRefName}%` : ''}`);
          }

          const { data: garmsToTransit } = await garmsQuery.limit(Number(item.cantidad));

          if (garmsToTransit && garmsToTransit.length > 0) {
            await supabase
              .from('individual_garments')
              .update({ status: 'en_transito' })
              .in('id', garmsToTransit.map(g => g.id));
          }
        }

        // Kardex Orig (Salida en Tránsito)
        await supabase.from('finished_goods_kardex').insert({
          product_id: targetProductId,
          color_id: item.color_id || null,
          size_id: item.size_id,
          tipo_movimiento: 'Transferencia (Salida)',
          cantidad: Number(item.cantidad),
          saldo_anterior: currentOrigQty,
          saldo_nuevo: currentOrigQty - Number(item.cantidad),
          warehouse_orig_id: transferForm.warehouse_orig_id,
          warehouse_dest_id: transferForm.warehouse_dest_id,
          documento_origen: `Transferencia #${newTransfer.consecutive || newTransfer.id.slice(0,6)}`,
          usuario: user?.email || 'Usuario',
          observaciones: 'Transferencia despachada (Pendiente de recepción)'
        });
      }

      setShowTransferModal(false);
      setTransferForm({ warehouse_orig_id: '', warehouse_dest_id: '', items: [] as any[], observaciones: '' });
      await fetchStock();
      await fetchKardex();
      await fetchTransfers();
      alert('✓ Solicitud de transferencia enviada. Las prendas salieron de la bodega origen y quedaron en Tránsito.');
    } catch (err: any) {
      alert('Error en transferencia: ' + err.message);
    } finally {
      setSavingTransfer(false);
    }
  };

  const handleAcceptTransfer = async (tx: any) => {
    if (!confirm(`¿Confirmas la recepción y aceptación de la transferencia TR-${tx.consecutive}? Se ingresarán los productos al stock.`)) return;
    try {
      // 1. Update transfer status
      await supabase
        .from('finished_goods_transfers')
        .update({ estado: 'Recibida' })
        .eq('id', tx.id);

      // 2. Add stock to destination
      for (const item of tx.finished_goods_transfer_items) {
        let destQuery = supabase
          .from('finished_goods_stock')
          .select('*')
          .eq('warehouse_id', tx.warehouse_dest_id)
          .eq('product_id', item.product_id);

        if (item.size_id) destQuery = destQuery.eq('size_id', item.size_id);
        if (item.color_id) destQuery = destQuery.eq('color_id', item.color_id);

        let { data: destStock } = await destQuery.limit(1);

        if (!destStock || destStock.length === 0) {
          const { data: fallbackDest } = await supabase
            .from('finished_goods_stock')
            .select('*')
            .eq('warehouse_id', tx.warehouse_dest_id)
            .eq('product_id', item.product_id)
            .limit(1);
          destStock = fallbackDest;
        }

        const currentDestQty = destStock?.[0] ? Number(destStock[0].cantidad_disponible || 0) : 0;
        if (destStock?.[0]) {
          const { error: destUpdErr } = await supabase
            .from('finished_goods_stock')
            .update({ cantidad_disponible: currentDestQty + Number(item.cantidad) })
            .eq('id', destStock[0].id);
          if (destUpdErr) throw new Error('Error al ingresar existencias en destino: ' + destUpdErr.message);
        } else {
          const { error: destInsErr } = await supabase
            .from('finished_goods_stock')
            .insert({
              warehouse_id: tx.warehouse_dest_id,
              product_id: item.product_id,
              color_id: item.color_id || null,
              size_id: item.size_id || sizes[0]?.id || '',
              cantidad_disponible: Number(item.cantidad)
            });
          if (destInsErr) throw new Error('Error al crear registro de existencias en destino: ' + destInsErr.message);
        }

        // When transfer is confirmed and accepted, update individual garment barcodes and status to destination warehouse
        if (item.barcodes && item.barcodes.length > 0) {
          await supabase
            .from('individual_garments')
            .update({
              warehouse_id: tx.warehouse_dest_id,
              status: 'Aprobada'
            })
            .in('barcode', item.barcodes);
        } else {
          // If no specific barcodes, reassign N garments in transit of THIS product to destination warehouse
          const targetRefName = products.find(p => p.id === item.product_id)?.codigo_referencia;

          let transitQuery = supabase
            .from('individual_garments')
            .select('id')
            .eq('status', 'en_transito');

          if (tx.warehouse_orig_id) {
            transitQuery = transitQuery.eq('warehouse_id', tx.warehouse_orig_id);
          }

          if (item.product_id) {
            transitQuery = transitQuery.or(`product_id.eq.${item.product_id}${targetRefName ? `,reference_name.ilike.%${targetRefName}%` : ''}`);
          } else if (targetRefName) {
            transitQuery = transitQuery.ilike('reference_name', `%${targetRefName}%`);
          }

          const { data: garmsInTransit } = await transitQuery.limit(Number(item.cantidad));

          if (garmsInTransit && garmsInTransit.length > 0) {
            await supabase
              .from('individual_garments')
              .update({
                warehouse_id: tx.warehouse_dest_id,
                status: 'Aprobada',
                updated_at: new Date().toISOString()
              })
              .in('id', garmsInTransit.map(g => g.id));
          }
        }

        // Check if there is a store linked to this destination warehouse, and sync it to the POS store_inventory
        const { data: linkedStores } = await supabase
          .from('stores')
          .select('id')
          .or(`bodega_asociada_id.eq.${tx.warehouse_dest_id},id.eq.${tx.warehouse_dest_id}`);

        if (linkedStores && linkedStores.length > 0) {
          for (const store of linkedStores) {
            let storeQuery = supabase
              .from('store_inventory')
              .select('*')
              .eq('store_id', store.id)
              .eq('product_id', item.product_id)
              .eq('size_id', item.size_id);

            if (item.color_id) {
              storeQuery = storeQuery.eq('color_id', item.color_id);
            } else {
              storeQuery = storeQuery.is('color_id', null);
            }

            let { data: storeStock } = await storeQuery.limit(1);

            if (!storeStock || storeStock.length === 0) {
              const { data: fallbackStore } = await supabase
                .from('store_inventory')
                .select('*')
                .eq('store_id', store.id)
                .eq('product_id', item.product_id)
                .limit(1);
              storeStock = fallbackStore;
            }

            const currentStoreQty = storeStock?.[0] ? Number(storeStock[0].cantidad_disponible) : 0;
            if (storeStock?.[0]) {
              await supabase
                .from('store_inventory')
                .update({ cantidad_disponible: currentStoreQty + Number(item.cantidad) })
                .eq('id', storeStock[0].id);
            } else {
              await supabase
                .from('store_inventory')
                .insert({
                  store_id: store.id,
                  product_id: item.product_id,
                  color_id: item.color_id || null,
                  size_id: item.size_id,
                  cantidad_disponible: Number(item.cantidad)
                });
            }
          }
        }

        // Kardex Dest
        await supabase.from('finished_goods_kardex').insert({
          product_id: item.product_id,
          color_id: item.color_id || null,
          size_id: item.size_id,
          tipo_movimiento: 'Transferencia (Entrada)',
          cantidad: Number(item.cantidad),
          saldo_anterior: currentDestQty,
          saldo_nuevo: currentDestQty + Number(item.cantidad),
          warehouse_orig_id: tx.warehouse_orig_id,
          warehouse_dest_id: tx.warehouse_dest_id,
          documento_origen: `Transferencia #${tx.consecutive}`,
          usuario: user?.email || 'Usuario',
          observaciones: 'Transferencia recibida y aceptada'
        });
      }

      await fetchStock();
      await fetchKardex();
      await fetchTransfers();
      alert('✓ Transferencia aceptada con éxito y stock ingresado.');
    } catch (err: any) {
      alert('Error al aceptar transferencia: ' + err.message);
    }
  };

  const handleRevertTransfer = async (tx: any) => {
    const reason = prompt(`⚠️ REVERSIÓN DE TRASLADO (SOLO SUPERADMIN)\n\n¿Estás seguro de reversar el traslado TR-${tx.consecutive || tx.id?.slice(0, 6)}?\n\n• Se reintegrarán las prendas a la Bodega Origen (${tx.orig?.nombre_bodega || 'Origen'}).\n• Se descontarán de la Bodega Destino (${tx.dest?.nombre_bodega || 'Destino'}).\n• El estado del traslado cambiará a 'Cancelada'.\n\nMotivo de reversión:`, 'Reversión autorizada por SuperAdmin');
    if (reason === null) return;

    try {
      // 1. Revert stock changes for each transfer item
      for (const item of (tx.finished_goods_transfer_items || [])) {
        const qty = Number(item.cantidad || 0);
        if (qty <= 0) continue;

        // Re-add stock to origin warehouse
        let origQuery = supabase
          .from('finished_goods_stock')
          .select('*')
          .eq('warehouse_id', tx.warehouse_orig_id)
          .eq('product_id', item.product_id)
          .eq('size_id', item.size_id)
          .is('location_id', null);

        if (item.color_id) origQuery = origQuery.eq('color_id', item.color_id);
        else origQuery = origQuery.is('color_id', null);

        const { data: origStock } = await origQuery.limit(1);
        const currentOrigQty = origStock?.[0] ? Number(origStock[0].cantidad_disponible) : 0;

        if (origStock?.[0]) {
          await supabase
            .from('finished_goods_stock')
            .update({ cantidad_disponible: currentOrigQty + qty })
            .eq('id', origStock[0].id);
        } else {
          await supabase.from('finished_goods_stock').insert({
            warehouse_id: tx.warehouse_orig_id,
            product_id: item.product_id,
            color_id: item.color_id || null,
            size_id: item.size_id,
            cantidad_disponible: qty
          });
        }

        // Deduct from destination warehouse if transfer was already received
        if (tx.estado === 'Recibida') {
          let destQuery = supabase
            .from('finished_goods_stock')
            .select('*')
            .eq('warehouse_id', tx.warehouse_dest_id)
            .eq('product_id', item.product_id)
            .eq('size_id', item.size_id)
            .is('location_id', null);

          if (item.color_id) destQuery = destQuery.eq('color_id', item.color_id);
          else destQuery = destQuery.is('color_id', null);

          const { data: destStock } = await destQuery.limit(1);
          if (destStock?.[0]) {
            const currentDestQty = Number(destStock[0].cantidad_disponible || 0);
            await supabase
              .from('finished_goods_stock')
              .update({ cantidad_disponible: Math.max(0, currentDestQty - qty) })
              .eq('id', destStock[0].id);
          }
        }

        // Return barcode stickers to origin warehouse
        if (item.barcodes && item.barcodes.length > 0) {
          await supabase
            .from('individual_garments')
            .update({ warehouse_id: tx.warehouse_orig_id, status: 'Aprobada', updated_at: new Date().toISOString() })
            .in('barcode', item.barcodes);
        }

        // Register Kardex Reversion movement
        await supabase.from('finished_goods_kardex').insert({
          product_id: item.product_id,
          color_id: item.color_id || null,
          size_id: item.size_id,
          tipo_movimiento: 'Reversión Traslado',
          cantidad: qty,
          saldo_anterior: currentOrigQty,
          saldo_nuevo: currentOrigQty + qty,
          warehouse_orig_id: tx.warehouse_dest_id,
          warehouse_orig_dest: tx.warehouse_orig_id,
          documento_origen: `Reversión TR-${tx.consecutive || tx.id?.slice(0, 6)}`,
          usuario: user?.email || 'SuperAdmin',
          observaciones: `Reversión SuperAdmin: ${reason}`
        });
      }

      // 2. Mark transfer status as Cancelada with audit log
      await supabase
        .from('finished_goods_transfers')
        .update({
          estado: 'Cancelada',
          observaciones: (tx.observaciones || '') + ` | REVERTIDO por SuperAdmin (${user?.email || 'Admin'}): ${reason}`
        })
        .eq('id', tx.id);

      alert(`✅ Traslado TR-${tx.consecutive || tx.id?.slice(0, 6)} reversado exitosamente. Las existencias retornaron a la bodega de origen.`);
      await fetchStock();
      await fetchKardex();
      await fetchTransfers();
    } catch (err: any) {
      alert('❌ Error al reversar traslado: ' + err.message);
    }
  };

  const handleParsePaste = () => {
    try {
      const rows = rawPaste.split('\n').filter(r => r.trim());
      const parsed: any[] = [];
      
      const sizeMap = new Map(sizes?.map(s => [s.codigo_talla.toUpperCase().trim(), s.id]));
      const colorMap = new Map(colors?.map(c => [c.nombre_color.toUpperCase().trim(), c.id]));
      const productMap = new Map();
      products?.forEach(p => {
        if (p.nombre_producto) productMap.set(p.nombre_producto.toUpperCase().trim(), p.id);
        if (p.codigo_referencia) productMap.set(p.codigo_referencia.toUpperCase().trim(), p.id);
      });
      const warehouseMap = new Map(warehouses?.map(w => [w.nombre_bodega.toUpperCase().trim(), w.id]));

      rows.forEach((r, index) => {
        // Split by tabs or commas
        const cols = r.split(/\t|,/);
        if (cols.length < 5) return; // Expecting: Ref/Prod, Color, Talla, Cantidad, Bodega
        
        const refNameInput = cols[0]?.trim();
        const colorInput = cols[1]?.trim();
        const sizeInput = cols[2]?.trim();
        const qtyInput = Number(cols[3]?.trim()) || 0;
        const whInput = cols[4]?.trim();

        const productId = productMap.get(refNameInput.toUpperCase());
        const colorId = colorMap.get(colorInput.toUpperCase()) || null;
        const sizeId = sizeMap.get(sizeInput.toUpperCase());
        const warehouseId = warehouseMap.get(whInput.toUpperCase());

        parsed.push({
          rowNum: index + 1,
          rawRef: refNameInput,
          rawColor: colorInput,
          rawSize: sizeInput,
          qty: qtyInput,
          rawWh: whInput,
          productId,
          colorId,
          sizeId,
          warehouseId,
          valid: !!(productId && sizeId && warehouseId && qtyInput > 0)
        });
      });

      setParsedData(parsed);
    } catch (err: any) {
      alert('Error al analizar texto: ' + err.message);
    }
  };

  const handleImportData = async () => {
    const validRows = parsedData.filter(d => d.valid);
    if (validRows.length === 0) return alert('No hay filas válidas para importar.');
    setImporting(true);
    try {
      for (const item of validRows) {
        // Consultar stock discriminando color_id
        let importQuery = supabase
          .from('finished_goods_stock')
          .select('*')
          .eq('warehouse_id', item.warehouseId)
          .eq('product_id', item.productId)
          .eq('size_id', item.sizeId)
          .is('location_id', null);

        if (item.colorId) {
          importQuery = importQuery.eq('color_id', item.colorId);
        } else {
          importQuery = importQuery.is('color_id', null);
        }

        const { data: stockRecords } = await importQuery.limit(1);

        const existingStock = stockRecords?.[0];
        const saldoAnterior = existingStock ? Number(existingStock.cantidad_disponible) : 0;
        const saldoNuevo = saldoAnterior + item.qty;

        if (existingStock) {
          await supabase
            .from('finished_goods_stock')
            .update({ cantidad_disponible: saldoNuevo, updated_at: new Date().toISOString() })
            .eq('id', existingStock.id);
        } else {
          await supabase
            .from('finished_goods_stock')
            .insert({
              warehouse_id: item.warehouseId,
              product_id: item.productId,
              color_id: item.colorId || null,
              size_id: item.sizeId,
              cantidad_disponible: item.qty
            });
        }

        // Kardex
        await supabase.from('finished_goods_kardex').insert({
          product_id: item.productId,
          color_id: item.colorId || null,
          size_id: item.sizeId,
          tipo_movimiento: 'Carga Inicial',
          cantidad: item.qty,
          saldo_anterior: saldoAnterior,
          saldo_nuevo: saldoNuevo,
          warehouse_dest_id: item.warehouseId,
          documento_origen: 'Asistente Carga Inicial',
          usuario: user?.email || 'Sistema',
          observaciones: 'Importación masiva inicial de inventario histórico'
        });
      }

      alert('¡Importación completada con éxito!');
      setParsedData([]);
      setRawPaste('');
      setActiveTab('stock');
      await fetchStock();
      await fetchKardex();
    } catch (err: any) {
      alert('Error en importación: ' + err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#80082E', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Inventario Corporativo
          </span>
          <h1 style={{ fontSize: '1.75rem', fontWeight: '950', margin: '0.25rem 0 0', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ padding: '0.5rem', backgroundColor: '#80082E', borderRadius: '12px', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Package size={24} />
            </div>
            Inventario de Producto Terminado
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
            Control exclusivo de prendas terminadas, bodegas, kardex de trazabilidad y traslados.
          </p>
        </div>
        
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          {/* Botón de Actualización Global */}
          <button
            className="btn"
            onClick={async () => {
              await fetchMasters();
              await fetchStock();
              await fetchKardex();
              await fetchTransfers();
              await fetchPhysicalWarehouseCounts();
              await fetchHistoricalBatches();
            }}
            disabled={isSyncingPhysical}
            style={{
              border: '1.5px solid #2563eb',
              backgroundColor: '#eff6ff',
              color: '#1d4ed8',
              fontWeight: '900',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              cursor: isSyncingPhysical ? 'not-allowed' : 'pointer'
            }}
          >
            <RefreshCw size={16} className={isSyncingPhysical ? "animate-spin" : ""} />
            {isSyncingPhysical ? 'Actualizando...' : '🔄 Actualizar Inventario'}
          </button>
          {/* Botón de Reversión exclusivo para SuperAdmin o usuarios habilitados */}
          <button
            className="btn"
            onClick={openRevertModal}
            style={{
              border: '1.5px solid #dc2626',
              backgroundColor: '#fef2f2',
              color: '#dc2626',
              fontWeight: '900',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}
          >
            <RefreshCw size={16} /> ↩️ Revertir a Calidad (SuperAdmin)
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => setShowExportWarehouseModal(true)}
            style={{
              border: '1.5px solid #10b981',
              backgroundColor: '#ecfdf5',
              color: '#047857',
              fontWeight: '900',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem'
            }}
          >
            <Download size={16} /> 📊 Descargar Plano por Bodega
          </button>
          <button className="btn btn-primary" onClick={() => setShowAdjustmentModal(true)}>
            <Plus size={18} /> Ajustar Inventario
          </button>
          <button className="btn" style={{ border: '1px solid var(--border)', backgroundColor: 'white' }} onClick={() => setShowTransferModal(true)}>
            <MoveHorizontal size={18} /> Nueva Transferencia
          </button>
        </div>
      </div>

      {/* High-Visibility Navigation Bar (No Scroll, Responsive Wrap) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', backgroundColor: '#f8fafc', padding: '0.65rem 0.85rem', borderRadius: '16px', border: '1.5px solid #cbd5e1' }}>
        {[
          { id: 'dashboard', label: 'Panel Resumen', badge: null },
          { id: 'audit_control', label: 'Auditoría y Control', badge: 'En Vivo' },
          { id: 'general_inventory', label: 'Inventario General', badge: null },
          ...(isSuperAdmin ? [{ id: 'consolidated_stock', label: 'Stock Único (SuperAdmin)', badge: '🔒' }] : []),
          { id: 'stock', label: 'Existencias por SKU', badge: null },
          { id: 'item_locator', label: 'Localizador de Prenda', badge: null },
          ...(isSuperAdmin ? [{ id: 'reference_locator', label: 'Categorías (SuperAdmin)', badge: '🔒' }] : []),
          ...(isSuperAdmin ? [{ id: 'kardex', label: 'Kardex Historial (SuperAdmin)', badge: '🔒' }] : []),
          { id: 'transfers', label: 'Traslados', badge: transfers.filter(t => t.estado === 'Pendiente').length > 0 ? `${transfers.filter(t => t.estado === 'Pendiente').length}` : null },
          { id: 'historical_inventory', label: 'Inventario Histórico', badge: null }
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id as TabType)}
            style={{
              padding: '0.55rem 0.9rem',
              fontWeight: activeTab === t.id ? '950' : '750',
              fontSize: '0.82rem',
              borderRadius: '10px',
              border: activeTab === t.id ? '2px solid #80082E' : '1px solid #cbd5e1',
              color: activeTab === t.id ? 'white' : '#334155',
              backgroundColor: activeTab === t.id ? '#80082E' : 'white',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              boxShadow: activeTab === t.id ? '0 4px 10px rgba(128, 8, 46, 0.2)' : 'none',
              transition: 'all 0.15s ease-in-out'
            }}
          >
            <span>{t.label}</span>
            {t.badge && (
              <span style={{
                fontSize: '0.65rem',
                fontWeight: '900',
                padding: '0.1rem 0.45rem',
                borderRadius: '6px',
                backgroundColor: activeTab === t.id ? 'rgba(255,255,255,0.25)' : '#fee2e2',
                color: activeTab === t.id ? 'white' : '#dc2626'
              }}>
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB CONTENTS */}

      {/* 0. AUDITORÍA Y CONTROL BREINER */}
      {activeTab === 'audit_control' && (
        activeAuditScannerSession ? (
          <AuditGunScannerView
            session={activeAuditScannerSession}
            userEmail={user?.email || 'Sistema'}
            onBack={() => setActiveAuditScannerSession(null)}
            onRefreshData={async () => {
              await fetchStock();
              await fetchKardex();
            }}
          />
        ) : (
          <AuditManagerDashboard
            warehouses={warehouses}
            categories={categories}
            user={user}
            profile={profile}
            onOpenScanner={(session) => setActiveAuditScannerSession(session)}
            onOpenReconciliation={(session) => setActiveAuditReconciliationSession(session)}
          />
        )
      )}

      {/* Modal Reconciliación */}
      {activeAuditReconciliationSession && (
        <AuditReconciliationModal
          session={activeAuditReconciliationSession}
          userEmail={user?.email || 'Sistema'}
          onClose={() => setActiveAuditReconciliationSession(null)}
          onRefreshData={async () => {
            await fetchStock();
            await fetchKardex();
          }}
        />
      )}

      {/* 0.1 INVENTARIO GENERAL */}
      {activeTab === 'general_inventory' && (
        <GeneralInventorySubmodule
          products={products}
          stock={stock}
          kardex={kardex}
          warehouses={warehouses}
          colors={colors}
          sizes={sizes}
          categories={categories}
          user={user}
          profile={profile}
          isAdmin={isSuperAdmin}
          onRefreshData={async () => {
            await fetchStock();
            await fetchKardex();
          }}
        />
      )}

      {/* 0.5. STOCK CONSOLIDADO (SIN REPETICIONES) */}
      {activeTab === 'consolidated_stock' && (
        <ConsolidatedStockSubmodule
          stock={stock}
          products={products}
          colors={colors}
          sizes={sizes}
          warehouses={warehouses}
          categories={categories}
          stockOrderMap={stockOrderMap}
          onOpenUnitDetails={handleOpenUnitDetails}
          onOpenAdjustment={(item) => {
            setAdjustmentForm({
              stock_id: item.id,
              product_id: item.product_id,
              color_id: item.color_id,
              fabric_id: item.fabric_id || '',
              size_id: item.size_id,
              warehouse_id: item.warehouse_id,
              type: 'Ajuste positivo',
              cantidad: 1,
              observaciones: ''
            });
            setShowAdjustmentModal(true);
          }}
        />
      )}

      {/* 1. DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          {/* Executive Metrics Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' }}>
            {[
              { label: 'Total Prendas Disponibles', value: `${totalGarments.toLocaleString()} uds`, subText: `${totalReserved} reservadas`, color: 'var(--primary)', icon: Package },
              { label: 'Prendas en Tránsito', value: `${transitTotal.toLocaleString()} uds`, subText: 'Bodega Tránsito / Despachos', color: '#f59e0b', icon: MoveHorizontal },
              { label: 'Valor Total Inventario', value: `$${totalValue.toLocaleString('es-CO')}`, subText: 'Calculado a precio venta', color: '#10b981', icon: TrendingUp },
              { label: 'Referencias Activas', value: `${activeRefsCount} SKU`, subText: 'En stock disponible', color: '#6366f1', icon: Barcode },
              { label: 'Entradas de Hoy', value: `+${entriesToday} uds`, subText: 'Aprobaciones y ajustes', color: '#3b82f6', icon: CheckCircle2 },
              { label: 'Salidas de Hoy', value: `-${exitsToday} uds`, subText: 'Despachos y bajas', color: '#ef4444', icon: TrendingDown },
              { label: 'Stock Crítico / Alertas', value: `${criticalItems.length} refs`, subText: 'Bajo el mínimo', color: '#f59e0b', icon: AlertTriangle }
            ].map((k, i) => (
              <div key={i} className="card" style={{ padding: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem', border: '1px solid var(--border)', borderRadius: '16px', backgroundColor: 'white' }}>
                <div style={{ padding: '0.75rem', backgroundColor: `${k.color}12`, color: k.color, borderRadius: '12px', flexShrink: 0 }}>
                  <k.icon size={24} />
                </div>
                <div>
                  <p style={{ fontSize: '0.68rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', margin: 0 }}>{k.label}</p>
                  <h3 style={{ fontSize: '1.4rem', fontWeight: '950', margin: '0.15rem 0', color: '#0f172a' }}>{k.value}</h3>
                  <p style={{ fontSize: '0.7rem', color: '#64748b', margin: 0 }}>{k.subText}</p>
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.5rem' }}>
            {/* Bodega list & occupancy */}
            <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <h3 style={{ fontSize: '1rem', fontWeight: '900', color: '#0f172a', margin: 0 }}>Distribución Física por Bodega</h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', color: '#059669', fontWeight: '800', backgroundColor: '#ecfdf5', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10b981', display: 'inline-block' }} />
                      Conteo Sincrónico (Auto 1 min)
                    </span>
                    <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                      Última sinc: {lastSyncTime.toLocaleTimeString('es-CO')}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isSyncingPhysical}
                  onClick={() => {
                    fetchStock();
                    fetchKardex();
                    fetchTransfers();
                    fetchPhysicalWarehouseCounts();
                  }}
                  style={{
                    padding: '0.35rem 0.75rem',
                    fontSize: '0.75rem',
                    fontWeight: '800',
                    backgroundColor: '#f8fafc',
                    color: '#334155',
                    border: '1.5px solid #cbd5e1',
                    borderRadius: '8px',
                    cursor: isSyncingPhysical ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}
                >
                  <RefreshCw size={13} className={isSyncingPhysical ? "animate-spin" : ""} />
                  {isSyncingPhysical ? 'Sincronizando...' : 'Sincronizar Ahora'}
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {warehouses.filter(w => {
                  const wName = (w.nombre_bodega || '').toLowerCase();
                  return !wName.includes('transito') && !wName.includes('confeccion');
                }).map(w => {
                  const whStock = stock.filter(s => isSameWarehouse(s, w));
                  const hasPhysical = physicalCounts[w.id] !== undefined && physicalCounts[w.id] > 0;
                  const qty = hasPhysical ? physicalCounts[w.id] : whStock.reduce((sum, item) => sum + (item.cantidad_disponible || 0), 0);
                  const avgPrice = whStock.length > 0 ? (whStock.reduce((acc, s) => acc + (s.products?.precio || 0), 0) / whStock.length) : 50000;
                  const value = whStock.reduce((sum, item) => sum + (item.cantidad_disponible * (item.products?.precio || 0)), 0) || (qty * avgPrice);
                  const percentage = totalGarments > 0 ? (qty / totalGarments) * 100 : 0;
                  
                  return (
                    <div key={w.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.75rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.875rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontWeight: '800', color: '#0f172a' }}>{w.nombre_bodega} ({w.tipo})</span>
                          <span style={{
                            fontSize: '0.68rem',
                            fontWeight: '900',
                            padding: '0.12rem 0.45rem',
                            borderRadius: '6px',
                            backgroundColor: hasPhysical ? '#ecfdf5' : '#f1f5f9',
                            color: hasPhysical ? '#059669' : '#64748b'
                          }}>
                            {hasPhysical ? '🏷️ Físico 1-a-1' : '📦 Stock'}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <span style={{ fontWeight: '700', color: '#334155' }}>
                            <strong style={{ color: '#0f172a', fontWeight: '950' }}>{qty.toLocaleString()} uds</strong> / ${value.toLocaleString('es-CO')}
                          </span>
                          <button
                            onClick={() => {
                              setSelectedWarehouseForModal(w);
                              setWarehouseModalPage(1);
                              setWarehouseModalSearch('');
                              setShowWarehouseItemsModal(true);
                            }}
                            style={{
                              padding: '0.25rem 0.65rem',
                              fontSize: '0.72rem',
                              fontWeight: '900',
                              backgroundColor: '#e0e7ff',
                              color: '#4338ca',
                              border: 'none',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.3rem'
                            }}
                          >
                            <Eye size={12} /> Ver Contenido (20 en 20)
                          </button>
                          <button
                            type="button"
                            title={`Eliminar bodega ${w.nombre_bodega} y todas sus prendas`}
                            onClick={async () => {
                              const ok = window.confirm(
                                `⚠️ ACCIÓN IRREVERSIBLE:\n\n¿Eliminar la bodega "${w.nombre_bodega}" junto con TODAS sus ${qty.toLocaleString()} prendas registradas?`
                              );
                              if (!ok) return;
                              try {
                                const res = await fetch('/api/super-admin/warehouses', {
                                  method: 'DELETE',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ warehouseId: w.id }),
                                });
                                const data = await res.json();
                                if (!data.ok) throw new Error(data.error || 'No se pudo eliminar la bodega');
                                setWarehouses((prev: any[]) => prev.filter((item) => item.id !== w.id));
                                alert(`✓ Bodega "${w.nombre_bodega}" eliminada junto con ${data.deletedGarments} prendas.`);
                              } catch (err: any) {
                                alert('Error eliminando bodega: ' + err.message);
                              }
                            }}
                            style={{
                              padding: '0.25rem 0.6rem',
                              fontSize: '0.72rem',
                              fontWeight: '900',
                              backgroundColor: '#fee2e2',
                              color: '#b91c1c',
                              border: '1px solid #fecaca',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}
                          >
                            🗑️ Eliminar
                          </button>
                        </div>
                      </div>
                      <div style={{ width: '100%', height: '8px', backgroundColor: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                        <div style={{ width: `${percentage}%`, height: '100%', backgroundColor: 'var(--primary)', borderRadius: '4px' }} />
                      </div>
                    </div>
                  );
                })}

                {/* Fila Especial: Bodega / Mercancía en Tránsito (Traslados Pendientes) */}
                {(() => {
                  const pendingTransitQty = transfers
                    .filter(t => t.estado === 'Pendiente' || t.estado === 'EN_TRANSITO')
                    .reduce((sum, t) => sum + (t.finished_goods_transfer_items || []).reduce((s: number, i: any) => s + Number(i.cantidad || 0), 0), 0);
                  
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', borderBottom: '1px dashed #f59e0b', paddingBottom: '0.75rem', backgroundColor: '#fffbeb', padding: '0.65rem', borderRadius: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.875rem' }}>
                        <span style={{ fontWeight: '900', color: '#b45309', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <MoveHorizontal size={16} /> Bodega Tránsito (Traslados Inter-Bodega)
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <span style={{ fontWeight: '900', color: '#d97706' }}>{pendingTransitQty.toLocaleString()} uds en tránsito</span>
                          <button
                            onClick={() => setActiveTab('transfers')}
                            style={{
                              padding: '0.25rem 0.65rem',
                              fontSize: '0.72rem',
                              fontWeight: '900',
                              backgroundColor: '#fef3c7',
                              color: '#b45309',
                              border: '1px solid #fde68a',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.3rem'
                            }}
                          >
                            <Eye size={12} /> Ver Traslados
                          </button>
                        </div>
                      </div>
                      <div style={{ width: '100%', height: '8px', backgroundColor: '#fef3c7', borderRadius: '4px', overflow: 'hidden' }}>
                        <div style={{ width: `${totalGarments > 0 ? (pendingTransitQty / totalGarments) * 100 : 0}%`, height: '100%', backgroundColor: '#f59e0b', borderRadius: '4px' }} />
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Recurrent stock alerts */}
            <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: '900', color: '#0f172a', marginBottom: '1rem' }}>Alertas de Agotamiento</h3>
              {criticalItems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 0', color: '#64748b' }}>
                  <CheckCircle2 size={36} style={{ color: '#10b981', marginBottom: '0.5rem' }} />
                  <p style={{ fontSize: '0.85rem', fontWeight: '600' }}>Sin alertas de stock crítico.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '300px', overflowY: 'auto' }}>
                  {criticalItems.map(item => (
                    <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem', backgroundColor: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '10px' }}>
                      <AlertTriangle size={18} style={{ color: '#d97706', flexShrink: 0 }} />
                      <div style={{ flex: 1 }}>
                        <p style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0f172a', margin: 0 }}>{item.products?.nombre_producto}</p>
                        <p style={{ fontSize: '0.7rem', color: '#64748b', margin: 0 }}>Talla: {item.sizes?.codigo_talla} | Color: {item.colors?.nombre_color || '—'}</p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontSize: '0.85rem', fontWeight: '900', color: '#dc2626', margin: 0 }}>{item.cantidad_disponible} uds</p>
                        <p style={{ fontSize: '0.65rem', color: '#64748b', margin: 0 }}>Mín: {item.stock_minimo}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. STOCK / EXISTENCIAS */}
      {activeTab === 'stock' && (
        <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
          {/* Filters bar */}
          <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid var(--border)', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
              <Search size={16} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Buscar por referencia, producto, color o bodega..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{ width: '100%', padding: '0.65rem 1rem 0.65rem 2.5rem', borderRadius: '10px', border: '1.5px solid var(--border)', fontSize: '0.85rem' }}
              />
            </div>
            
            <select
              value={filterWarehouse}
              onChange={e => setFilterWarehouse(e.target.value)}
              style={{ padding: '0.65rem', borderRadius: '10px', border: '1.5px solid var(--border)', fontSize: '0.85rem', minWidth: '150px' }}
            >
              <option value="">Todas las Bodegas</option>
              {warehouses.map(w => <option key={w.id} value={w.id}>{w.nombre_bodega}</option>)}
            </select>

            <select
              value={filterColor}
              onChange={e => setFilterColor(e.target.value)}
              style={{ padding: '0.65rem', borderRadius: '10px', border: '1.5px solid var(--border)', fontSize: '0.85rem', minWidth: '130px' }}
            >
              <option value="">Todos los Colores</option>
              {colors.map(c => <option key={c.id} value={c.id}>{c.nombre_color}</option>)}
            </select>

            <select
              value={filterSize}
              onChange={e => setFilterSize(e.target.value)}
              style={{ padding: '0.65rem', borderRadius: '10px', border: '1.5px solid var(--border)', fontSize: '0.85rem', minWidth: '110px' }}
            >
              <option value="">Todas las Tallas</option>
              {sizes.map(s => <option key={s.id} value={s.id}>{s.codigo_talla}</option>)}
            </select>

            <div style={{ display: 'flex', gap: '0.25rem', border: '1px solid var(--border)', borderRadius: '10px', padding: '0.2rem', backgroundColor: '#f1f5f9' }}>
              <button onClick={() => setFilterAlert('all')} style={{ padding: '0.4rem 0.75rem', fontSize: '0.75rem', fontWeight: '700', borderRadius: '8px', border: 'none', cursor: 'pointer', backgroundColor: filterAlert === 'all' ? 'white' : 'transparent', color: filterAlert === 'all' ? 'var(--primary)' : 'var(--text-muted)' }}>Todos</button>
              <button onClick={() => setFilterAlert('critical')} style={{ padding: '0.4rem 0.75rem', fontSize: '0.75rem', fontWeight: '700', borderRadius: '8px', border: 'none', cursor: 'pointer', backgroundColor: filterAlert === 'critical' ? 'white' : 'transparent', color: filterAlert === 'critical' ? '#b45309' : 'var(--text-muted)' }}>Crítico</button>
              <button onClick={() => setFilterAlert('over')} style={{ padding: '0.4rem 0.75rem', fontSize: '0.75rem', fontWeight: '700', borderRadius: '8px', border: 'none', cursor: 'pointer', backgroundColor: filterAlert === 'over' ? 'white' : 'transparent', color: filterAlert === 'over' ? '#0f766e' : 'var(--text-muted)' }}>Sobre-stock</button>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', fontWeight: '800', color: showAllMasterProducts ? '#334155' : '#80082E', cursor: 'pointer', backgroundColor: showAllMasterProducts ? '#f1f5f9' : '#fff1f2', padding: '0.5rem 0.85rem', borderRadius: '10px', border: `1.5px solid ${showAllMasterProducts ? '#cbd5e1' : '#fecdd3'}`, transition: 'all 0.2s', marginLeft: 'auto' }}>
              <input
                type="checkbox"
                checked={showAllMasterProducts}
                onChange={e => setShowAllMasterProducts(e.target.checked)}
                style={{ accentColor: '#80082E', width: '16px', height: '16px', cursor: 'pointer' }}
              />
              <span>Ver todo el maestro de productos (sin filtrar por "Premium")</span>
            </label>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                  {['Referencia', 'Orden de Ingreso', 'Producto', 'Color', 'Categoría', 'Bodega', 'Talla', 'Disponible', 'Reservado', 'En Tránsito', 'Stock Mín / Máx', 'Estado/Alerta', 'Acciones'].map(h => (
                    <th key={h} style={{ padding: '1rem 1.5rem', fontWeight: '800', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredStock.length === 0 ? (
                  <tr>
                    <td colSpan={13} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                      No se encontraron existencias con los filtros aplicados.
                    </td>
                  </tr>
                ) : (
                  filteredStock.map(item => {
                    const isCritical = item.cantidad_disponible <= (item.stock_minimo || 0) && item.stock_minimo > 0;
                    const isOver = item.cantidad_disponible >= (item.stock_maximo || 999999) && item.stock_maximo > 0;
                    
                    const stockKey = `${item.product_id}_${item.color_id || 'null'}_${item.size_id}_${item.warehouse_id}`;
                    
                    const refNameKey = (item.products?.nombre_producto || item.products?.codigo_referencia || '').replace(/\s*\[.*?\]/g, '').trim().toUpperCase();
                    const colorNameKey = (item.colors?.nombre_color || item.fabrics?.nombre_tela || '—').trim().toUpperCase();
                    const sizeCodeKey = (item.sizes?.codigo_talla || '').trim().toUpperCase();
                    const refKey = `${refNameKey}___${colorNameKey}___${sizeCodeKey}`;
                    
                    const linkedOrder = stockOrderMap[refKey] || stockOrderMap[stockKey] || '—';

                    return (
                      <tr key={item.id} style={{ borderBottom: '1px solid var(--border)', transition: 'background-color 0.2s' }}>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '800', color: 'var(--primary)' }}>{item.products?.codigo_referencia || '—'}</td>
                        <td style={{ padding: '1rem 1.5rem' }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            padding: '0.25rem 0.65rem',
                            borderRadius: '6px',
                            fontSize: '0.78rem',
                            fontWeight: '850',
                            backgroundColor: linkedOrder !== '—' ? '#fdf2f4' : '#f8fafc',
                            color: linkedOrder !== '—' ? '#80082E' : '#94a3b8',
                            border: `1px solid ${linkedOrder !== '—' ? '#fecdd3' : '#e2e8f0'}`
                          }}>
                            📦 {linkedOrder}
                          </span>
                        </td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '800', color: '#0f172a' }}>{item.products?.nombre_producto || '—'}</td>
                        <td style={{ padding: '1rem 1.5rem' }}>
                          {(() => {
                            const colorObj = item.colors;
                            let colorName = colorObj?.nombre_color;
                            let hexColor = colorObj?.hex_color;

                            if (!colorName && item.products?.nombre_producto) {
                              const nameUpper = item.products.nombre_producto.toUpperCase();
                              const matchedColor = colors.find(c => {
                                const cName = c.nombre_color?.toUpperCase().trim();
                                return cName && cName.length >= 3 && (nameUpper.includes(' ' + cName + ' ') || nameUpper.endsWith(' ' + cName));
                              });
                              if (matchedColor) {
                                colorName = matchedColor.nombre_color;
                                hexColor = matchedColor.hex_color;
                              }
                            }

                            return (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: '700' }}>
                                <span style={{ width: '14px', height: '14px', borderRadius: '50%', backgroundColor: hexColor || '#94a3b8', border: '1.5px solid var(--border)', flexShrink: 0 }} />
                                {colorName || item.fabrics?.nombre_tela || 'Sin Especificar'}
                              </span>
                            );
                          })()}
                        </td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '700', color: '#475569' }}>
                          {item.products?.categories?.categoria || item.products?.categoria || '—'}
                        </td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '700' }}>{item.warehouses?.nombre_bodega || '—'}</td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '700' }}>{item.sizes?.codigo_talla}</td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '950', fontSize: '1rem' }}>{item.cantidad_disponible}</td>
                        <td style={{ padding: '1rem 1.5rem', color: '#64748b' }}>{item.cantidad_reservada}</td>
                        <td style={{ padding: '1rem 1.5rem', color: '#3b82f6' }}>{item.cantidad_en_transito}</td>
                        <td style={{ padding: '1rem 1.5rem' }}>
                          <span style={{ color: '#64748b' }}>{item.stock_minimo || '—'} / {item.stock_maximo || '—'}</span>
                        </td>
                        <td style={{ padding: '1rem 1.5rem' }}>
                          {isCritical ? (
                            <span style={{ padding: '0.25rem 0.5rem', backgroundColor: '#fef3c7', color: '#b45309', borderRadius: '6px', fontSize: '0.7rem', fontWeight: '800' }}>STOCK CRÍTICO</span>
                          ) : isOver ? (
                            <span style={{ padding: '0.25rem 0.5rem', backgroundColor: '#ccfbf1', color: '#0f766e', borderRadius: '6px', fontSize: '0.7rem', fontWeight: '800' }}>SOBRE-STOCK</span>
                          ) : (
                            <span style={{ padding: '0.25rem 0.5rem', backgroundColor: '#d1fae5', color: '#065f46', borderRadius: '6px', fontSize: '0.7rem', fontWeight: '800' }}>SALDO SALUDABLE</span>
                          )}
                        </td>
                        <td style={{ padding: '1rem 1.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <button
                            onClick={() => handleOpenUnitDetails(item)}
                            className="btn"
                            style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem', border: '1.5px solid #6366f1', backgroundColor: '#eef2ff', color: '#4338ca', fontWeight: '800' }}
                          >
                            👁️ Ver Unidades
                          </button>
                          <button
                            onClick={() => {
                              setAdjustmentForm({
                                stock_id: item.id,
                                product_id: item.product_id,
                                color_id: item.color_id,
                                fabric_id: item.fabric_id || '',
                                size_id: item.size_id,
                                warehouse_id: item.warehouse_id,
                                type: 'Ajuste positivo',
                                cantidad: 1,
                                observaciones: ''
                              });
                              setShowAdjustmentModal(true);
                            }}
                            className="btn"
                            style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem', border: '1px solid var(--border)', backgroundColor: 'white' }}
                          >
                            Ajustar
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LOCALIZADOR DE PRENDA ÚNICA */}
      {activeTab === 'item_locator' && (
        <div className="card" style={{ padding: '2rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)', minHeight: '60vh' }}>
          <div style={{ maxWidth: '700px', margin: '0 auto', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }}>
              <div style={{ width: '64px', height: '64px', backgroundColor: '#fff0f3', borderRadius: '16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Search size={32} style={{ color: '#80082E' }} />
              </div>
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: '900', color: '#0f172a', marginBottom: '0.5rem' }}>Localizador de Prenda Única</h2>
            <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: '2rem' }}>Escanea un código de barras, o ingresa la referencia para localizar las unidades físicas exactas, su estado y su bodega/local asignado.</p>
            
            <form onSubmit={executeLocatorSearch} style={{ display: 'flex', gap: '0.75rem', marginBottom: '2rem' }}>
              <input
                type="text"
                placeholder="Escanea el código de barras o escribe la referencia..."
                value={locatorSearch}
                onChange={e => setLocatorSearch(e.target.value)}
                style={{ flex: 1, padding: '0.85rem 1.25rem', borderRadius: '12px', border: '2px solid #cbd5e1', fontSize: '1.1rem', textAlign: 'center', fontWeight: '800' }}
                autoFocus
              />
              <button type="submit" disabled={locatorLoading} style={{ padding: '0 2rem', borderRadius: '12px', backgroundColor: '#80082E', color: 'white', border: 'none', fontWeight: '900', cursor: 'pointer', fontSize: '1rem', transition: 'background 0.2s' }}>
                {locatorLoading ? 'Buscando...' : 'Localizar'}
              </button>
            </form>

            {locatorSearched && !locatorLoading && locatorResults.length === 0 && (
              <div style={{ padding: '2rem', backgroundColor: '#f8fafc', borderRadius: '12px', color: '#64748b', fontWeight: '700' }}>
                No se encontraron prendas con ese código de barras o referencia.
              </div>
            )}

            {locatorResults.length > 0 && (
              <div style={{ textAlign: 'left' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: '900', margin: 0, color: '#0f172a' }}>Resultados ({locatorResults.length})</h3>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {locatorResults.map(g => {
                    const matchedProduct = (g.sewing_orders?.product_id ? products.find(p => p.id === g.sewing_orders.product_id) : null) || products.find(p => {
                      const pRef = (p.codigo_referencia || '').toLowerCase().trim();
                      const pName = (p.nombre_producto || p.name || '').toLowerCase().trim();
                      const gRef = (g.reference_name || '').toLowerCase().trim();
                      if (!gRef) return false;
                      return pRef === gRef || pName === gRef || gRef === pRef || gRef === pName || (pRef.length >= 3 && gRef.includes(pRef)) || (pName.length >= 3 && gRef.includes(pName));
                    });

                    const matchedCategory = categories.find(c => c.id === matchedProduct?.category_id);
                    const categoryName = matchedProduct?.categories?.categoria || matchedCategory?.categoria || matchedProduct?.categoria || 'Sin Categoría';
                    const refCode = matchedProduct?.codigo_referencia || '—';
                    const prodName = matchedProduct?.nombre_producto || g.reference_name || 'Sin Referencia';

                    return (
                      <div key={g.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', padding: '1.25rem', backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                              <h4 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '950', color: '#80082E' }}>{prodName}</h4>
                              <span style={{ backgroundColor: '#e0e7ff', color: '#3730a3', fontSize: '0.72rem', fontWeight: '900', padding: '0.2rem 0.6rem', borderRadius: '6px', border: '1px solid #c7d2fe' }}>
                                Ref: {refCode}
                              </span>
                              <span style={{ backgroundColor: '#f3e8ff', color: '#6b21a8', fontSize: '0.72rem', fontWeight: '900', padding: '0.2rem 0.6rem', borderRadius: '6px', border: '1px solid #e9d5ff' }}>
                                📁 {categoryName}
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginTop: '0.35rem' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: '800', color: '#334155' }}>Talla: <strong>{g.size_code || 'N/A'}</strong></span>
                              <span style={{ color: '#cbd5e1' }}>•</span>
                              <span style={{ fontSize: '0.82rem', fontWeight: '800', color: '#334155' }}>Color: <strong>{g.color_name || 'N/A'}</strong></span>
                              {g.historical_doc && (
                                <>
                                  <span style={{ color: '#cbd5e1' }}>•</span>
                                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>Doc: {g.historical_doc}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                            {(() => {
                              const isRestored = 
                                (g.defect_checklist && typeof g.defect_checklist === 'object' && g.defect_checklist.is_sold === false) ||
                                (typeof g.notes === 'string' && g.notes.toLowerCase().includes('restaurada por nota cr'));
                              const isSold = !isRestored && (
                                g.status === 'Vendido' || 
                                g.status === 'vendido' ||
                                (g.defect_checklist && typeof g.defect_checklist === 'object' && (
                                  g.defect_checklist.is_sold === true ||
                                  Boolean(g.defect_checklist.sale_id) ||
                                  Boolean(g.defect_checklist.sold_at)
                                )) ||
                                (typeof g.notes === 'string' && g.notes.toLowerCase().includes('vendid')) ||
                                (!g.warehouse_id && !g.store_id && typeof g.notes === 'string' && g.notes.toLowerCase().includes('pos'))
                              );
                              return (
                                <>
                                  <span style={{ 
                                    fontSize: '0.78rem', 
                                    fontWeight: '950', 
                                    backgroundColor: isSold ? '#fef2f2' : '#f0fdf4', 
                                    color: isSold ? '#dc2626' : '#16a34a', 
                                    padding: '0.25rem 0.65rem', 
                                    borderRadius: '6px',
                                    border: isSold ? '1px solid #fecaca' : '1px solid #bbf7d0'
                                  }}>
                                    {isSold ? 'Vendido' : (g.status || 'Disponible')}
                                  </span>
                                  {isSold && (
                                    <span style={{ fontSize: '0.68rem', color: '#b91c1c', fontWeight: '800' }}>
                                      Fuera de bodega
                                    </span>
                                  )}
                                </>
                              );
                            })()}
                            <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: '700' }}>
                              Ingresó: {new Date(g.created_at).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                        <div style={{ borderTop: '1px dashed #cbd5e1', margin: '0.25rem 0' }}></div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', fontSize: '0.8rem' }}>
                          <div>
                            <span style={{ color: '#94a3b8', display: 'block', fontSize: '0.65rem', fontWeight: '800', textTransform: 'uppercase' }}>Ubicación Actual</span>
                            {(() => {
                              const isRestored = 
                                (g.defect_checklist && typeof g.defect_checklist === 'object' && g.defect_checklist.is_sold === false) ||
                                (typeof g.notes === 'string' && g.notes.toLowerCase().includes('restaurada por nota cr'));
                              const isSold = !isRestored && (
                                g.status === 'Vendido' || 
                                g.status === 'vendido' ||
                                (g.defect_checklist && typeof g.defect_checklist === 'object' && (
                                  g.defect_checklist.is_sold === true ||
                                  Boolean(g.defect_checklist.sale_id) ||
                                  Boolean(g.defect_checklist.sold_at)
                                )) ||
                                (typeof g.notes === 'string' && g.notes.toLowerCase().includes('vendid')) ||
                                (!g.warehouse_id && !g.store_id && typeof g.notes === 'string' && g.notes.toLowerCase().includes('pos'))
                              );
                              if (isSold) {
                                return (
                                  <strong style={{ color: '#dc2626', display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.2rem' }}>
                                    <Package size={14} style={{ color: '#dc2626' }} />
                                    Vendido (Cliente / Fuera de bodega)
                                  </strong>
                                );
                              }
                              return (
                                <>
                                  <strong style={{ color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.2rem' }}>
                                    <Package size={14} style={{ color: '#80082E' }} />
                                    Bodega: {g.warehouses?.nombre_bodega || warehouses.find(w => w.id === g.warehouse_id)?.nombre_bodega || (g.warehouse_id ? 'Bodega Asignada' : 'Sin Bodega')}
                                  </strong>
                                  {g.store_id && (
                                    <strong style={{ color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.2rem' }}>
                                      <Package size={14} style={{ color: '#0ea5e9' }} />
                                      Local / Tienda: {g.stores?.nombre || stores.find(s => s.id === g.store_id)?.nombre || g.store_id}
                                    </strong>
                                  )}
                                  {!g.warehouse_id && !g.store_id && (
                                    <strong style={{ color: '#94a3b8', display: 'block', marginTop: '0.2rem' }}>En Tránsito / Fábrica</strong>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                          <div>
                            <span style={{ color: '#94a3b8', display: 'block', fontSize: '0.65rem', fontWeight: '800', textTransform: 'uppercase' }}>Código de Barras / ID Único</span>
                            <span style={{ fontFamily: 'monospace', fontWeight: '900', color: '#0f172a', backgroundColor: '#e2e8f0', padding: '0.2rem 0.5rem', borderRadius: '5px', fontSize: '0.85rem', display: 'inline-block', marginTop: '0.2rem' }}>
                              {g.barcode || g.id.slice(0, 10)}
                            </span>
                          </div>
                          <div>
                            <span style={{ color: '#94a3b8', display: 'block', fontSize: '0.65rem', fontWeight: '800', textTransform: 'uppercase' }}>Categoría / Línea</span>
                            <span style={{ fontWeight: '800', color: '#475569', display: 'block', marginTop: '0.2rem' }}>
                              {categoryName}
                            </span>
                          </div>
                          <div>
                            <span style={{ color: '#94a3b8', display: 'block', fontSize: '0.65rem', fontWeight: '800', textTransform: 'uppercase' }}>Código Referencia (SKU)</span>
                            <span style={{ fontWeight: '800', color: '#4338ca', display: 'block', marginTop: '0.2rem' }}>
                              {refCode}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LOCALIZADOR DE REFERENCIAS POR CATEGORÍA Y BODEGA */}
      {activeTab === 'reference_locator' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Tarjeta de Encabezado y Filtros */}
          <div className="card" style={{ padding: '1.5rem 1.75rem', borderRadius: '18px', backgroundColor: 'white', border: '1px solid var(--border)', boxShadow: '0 4px 14px rgba(0,0,0,0.03)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <div style={{ width: '42px', height: '42px', borderRadius: '12px', backgroundColor: '#fff0f3', color: '#80082E', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Layers3 size={22} />
                  </div>
                  <div>
                    <h2 style={{ fontSize: '1.25rem', fontWeight: '950', color: '#0f172a', margin: 0 }}>
                      Localizador de Referencias por Categoría & Bodega
                    </h2>
                    <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0.15rem 0 0' }}>
                      Filtra por categoría o busca referencias para consultar cuántas prendas físicas hay disponibles en cada bodega.
                    </p>
                  </div>
                </div>
              </div>

              {(refLocatorCategory || refLocatorWarehouse || refLocatorSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setRefLocatorCategory('');
                    setRefLocatorWarehouse('');
                    setRefLocatorSearch('');
                  }}
                  style={{ padding: '0.45rem 0.9rem', borderRadius: '10px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#475569', fontSize: '0.78rem', fontWeight: '800', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <RotateCcw size={14} /> Limpiar Filtros
                </button>
              )}
            </div>

            {/* Fila de Filtros Avanzados */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', alignItems: 'center' }}>
              {/* Buscador */}
              <div style={{ position: 'relative' }}>
                <Search size={16} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Buscar por referencia, nombre o color..."
                  value={refLocatorSearch}
                  onChange={e => setRefLocatorSearch(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem 0.85rem 0.65rem 2.4rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', fontWeight: '600' }}
                />
              </div>

              {/* Selector de Categoría */}
              <div>
                <select
                  value={refLocatorCategory}
                  onChange={e => setRefLocatorCategory(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', fontWeight: '800', backgroundColor: 'white' }}
                >
                  <option value="">📁 Todas las Categorías ({categories.length})</option>
                  {categories.map((cat: any) => (
                    <option key={cat.id} value={cat.categoria}>📁 {cat.categoria}</option>
                  ))}
                </select>
              </div>

              {/* Selector de Bodega */}
              <div>
                <select
                  value={refLocatorWarehouse}
                  onChange={e => setRefLocatorWarehouse(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', fontWeight: '800', backgroundColor: 'white' }}
                >
                  <option value="">🏛️ Todas las Bodegas ({warehouses.length})</option>
                  {warehouses.map((w: any) => (
                    <option key={w.id} value={w.id}>🏛️ {w.nombre_bodega}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Banner Resumen KPI por Bodega para la Categoría */}
          <div className="card" style={{ padding: '1.25rem 1.5rem', borderRadius: '18px', backgroundColor: '#f8fafc', border: '1.5px solid #e2e8f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h3 style={{ fontSize: '0.9rem', fontWeight: '950', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Building2 size={18} style={{ color: '#80082E' }} />
                Disponibilidad de Prendas por Bodega {refLocatorCategory ? `para Categoría "${refLocatorCategory}"` : 'General'}
              </h3>
              <span style={{ fontSize: '0.82rem', fontWeight: '950', backgroundColor: '#80082E', color: 'white', padding: '0.25rem 0.75rem', borderRadius: '8px' }}>
                Total: {referenceLocatorData.categoryTotalGarments.toLocaleString('es-CO')} prendas
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
              {warehouses.map((w: any) => {
                const qty = referenceLocatorData.categoryWarehouseTotals[w.id] || 0;
                const hasStock = qty > 0;
                return (
                  <div
                    key={w.id}
                    style={{
                      padding: '0.75rem 1rem',
                      borderRadius: '12px',
                      backgroundColor: hasStock ? 'white' : '#f1f5f9',
                      border: `1.5px solid ${hasStock ? '#cbd5e1' : '#e2e8f0'}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      boxShadow: hasStock ? '0 2px 6px rgba(0,0,0,0.03)' : 'none'
                    }}
                  >
                    <div>
                      <span style={{ fontSize: '0.72rem', fontWeight: '800', color: hasStock ? '#80082E' : '#64748b', display: 'block' }}>{w.nombre_bodega}</span>
                      <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>{w.ciudad || 'Colombia'}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.95rem', fontWeight: '950', color: hasStock ? '#10b981' : '#94a3b8' }}>
                        {qty.toLocaleString('es-CO')}
                      </span>
                      <button
                        type="button"
                        title={`Eliminar bodega ${w.nombre_bodega} y todas sus prendas`}
                        onClick={async () => {
                          const ok = window.confirm(
                            `⚠️ ACCIÓN IRREVERSIBLE:\n\n¿Eliminar la bodega "${w.nombre_bodega}" junto con TODAS sus prendas registradas en inventario?`
                          );
                          if (!ok) return;
                          try {
                            const res = await fetch('/api/super-admin/warehouses', {
                              method: 'DELETE',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ warehouseId: w.id }),
                            });
                            const data = await res.json();
                            if (!data.ok) throw new Error(data.error || 'No se pudo eliminar la bodega');
                            setWarehouses((prev: any[]) => prev.filter((item) => item.id !== w.id));
                            alert(`✓ Bodega "${w.nombre_bodega}" eliminada junto con ${data.deletedGarments} prendas.`);
                          } catch (err: any) {
                            alert('Error eliminando bodega: ' + err.message);
                          }
                        }}
                        style={{
                          backgroundColor: '#fee2e2',
                          color: '#b91c1c',
                          border: '1px solid #fecaca',
                          borderRadius: '6px',
                          padding: '0.2rem 0.45rem',
                          fontSize: '0.72rem',
                          fontWeight: '900',
                          cursor: 'pointer',
                        }}
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tabla de Referencias Encontradas */}
          <div className="card" style={{ padding: 0, borderRadius: '18px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
            <div style={{ padding: '1rem 1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '0.9rem', fontWeight: '950', color: '#0f172a', margin: 0 }}>
                Referencias Encontradas ({referenceLocatorData.refList.length})
              </h3>
              <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '700' }}>
                Desglose en matriz por cada bodega de la empresa
              </span>
            </div>

            {referenceLocatorData.refList.length === 0 ? (
              <div style={{ padding: '4rem 1rem', textAlign: 'center', color: '#64748b' }}>
                <Package size={40} style={{ color: '#cbd5e1', marginBottom: '0.5rem' }} />
                <p style={{ fontWeight: '800', margin: 0, fontSize: '0.95rem' }}>No se encontraron referencias con los filtros seleccionados.</p>
                <p style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.25rem' }}>Intenta cambiar la categoría o el término de búsqueda.</p>
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                      <th style={{ padding: '0.85rem 1.25rem', fontWeight: '900', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase' }}>Referencia</th>
                      <th style={{ padding: '0.85rem 1.25rem', fontWeight: '900', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase' }}>Producto & Categoría</th>
                      {warehouses.map((w: any) => (
                        <th key={w.id} style={{ padding: '0.85rem 0.85rem', fontWeight: '900', color: '#475569', fontSize: '0.72rem', textTransform: 'uppercase', textAlign: 'center' }}>
                          {w.nombre_bodega.replace('Bodega ', '')}
                        </th>
                      ))}
                      <th style={{ padding: '0.85rem 1.25rem', fontWeight: '900', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase', textAlign: 'right' }}>Total Prendas</th>
                      <th style={{ padding: '0.85rem 1rem', fontWeight: '900', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase', textAlign: 'center' }}>Detalle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {referenceLocatorData.refList.map(ref => {
                      const isExpanded = refLocatorExpandedKey === ref.refCode;
                      return (
                        <Fragment key={ref.refCode}>
                          <tr style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: isExpanded ? '#fff1f2' : 'transparent', transition: 'background 0.15s' }}>
                            <td style={{ padding: '0.85rem 1.25rem', fontWeight: '950', color: '#80082E', fontSize: '0.9rem' }}>
                              {ref.refCode}
                            </td>
                            <td style={{ padding: '0.85rem 1.25rem' }}>
                              <div style={{ fontWeight: '900', color: '#0f172a' }}>{ref.productName}</div>
                              <span style={{ fontSize: '0.7rem', fontWeight: '800', backgroundColor: '#f3e8ff', color: '#6b21a8', padding: '0.15rem 0.5rem', borderRadius: '6px', border: '1px solid #e9d5ff', display: 'inline-block', marginTop: '0.2rem' }}>
                                📁 {ref.categoryName}
                              </span>
                            </td>

                            {/* Columnas por cada Bodega */}
                            {warehouses.map((w: any) => {
                              const qty = ref.byWarehouse[w.id] || 0;
                              return (
                                <td key={w.id} style={{ padding: '0.85rem', textAlign: 'center' }}>
                                  {qty > 0 ? (
                                    <span style={{ fontWeight: '950', color: '#059669', backgroundColor: '#d1fae5', padding: '0.25rem 0.6rem', borderRadius: '8px', fontSize: '0.82rem' }}>
                                      {qty}
                                    </span>
                                  ) : (
                                    <span style={{ color: '#cbd5e1', fontSize: '0.8rem' }}>0</span>
                                  )}
                                </td>
                              );
                            })}

                            <td style={{ padding: '0.85rem 1.25rem', textAlign: 'right', fontWeight: '950', fontSize: '1rem', color: '#80082E' }}>
                              {ref.totalUnits.toLocaleString('es-CO')}
                            </td>

                            <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                              <button
                                type="button"
                                onClick={() => setRefLocatorExpandedKey(isExpanded ? null : ref.refCode)}
                                style={{
                                  padding: '0.4rem 0.75rem',
                                  fontSize: '0.75rem',
                                  fontWeight: '800',
                                  borderRadius: '8px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: isExpanded ? '#80082E' : 'white',
                                  color: isExpanded ? 'white' : '#334155',
                                  cursor: 'pointer'
                                }}
                              >
                                {isExpanded ? 'Ocultar' : 'Ver Tallas/Colores'}
                              </button>
                            </td>
                          </tr>

                          {/* Sub-tabla Desglose Talla y Color */}
                          {isExpanded && (
                            <tr>
                              <td colSpan={warehouses.length + 4} style={{ padding: '1rem 1.5rem', backgroundColor: '#fff8f8', borderBottom: '2px solid #fecdd3' }}>
                                <div style={{ fontWeight: '900', fontSize: '0.82rem', color: '#80082E', marginBottom: '0.6rem' }}>
                                  🔍 Desglose por Talla, Color y Bodega para {ref.refCode} - {ref.productName}:
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.65rem' }}>
                                  {ref.variants.map((v, idx) => (
                                    <div key={idx} style={{ backgroundColor: 'white', padding: '0.6rem 0.85rem', borderRadius: '8px', border: '1px solid #fecdd3', fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <div>
                                        <span style={{ fontWeight: '800', color: '#334155' }}>Talla {v.sizeCode}</span> • <span style={{ color: '#64748b' }}>{v.colorName}</span>
                                        <span style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block' }}>{v.warehouseName}</span>
                                      </div>
                                      <span style={{ fontWeight: '950', color: '#80082E', backgroundColor: '#fff1f2', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                                        {v.qty} uds
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. KARDEX */}
      {activeTab === 'kardex' && (
        <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
          <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h3 style={{ fontSize: '0.9rem', fontWeight: '900', color: '#0f172a', margin: 0 }}>Historial de Movimientos de Producto Terminado</h3>
              <p style={{ fontSize: '0.74rem', color: '#64748b', margin: '0.15rem 0 0' }}>Registro cronológico de ingresos, salidas, ajustes y cargas históricas.</p>
            </div>
            <button
              type="button"
              onClick={exportKardexToExcel}
              style={{
                backgroundColor: '#16a34a',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                padding: '0.5rem 1.1rem',
                fontSize: '0.78rem',
                fontWeight: '900',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                boxShadow: '0 2px 4px rgba(22, 163, 74, 0.2)'
              }}
            >
              <FileSpreadsheet size={16} /> Exportar Kardex a Excel (.csv)
            </button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                  {['Fecha / Hora', 'Movimiento', 'Documento', 'Referencia', 'Producto', 'Categoría', 'Color', 'Talla', 'Cant.', 'Saldo Ant. ➔ Nuevo', 'Bodega', 'Usuario'].map(h => (
                    <th key={h} style={{ padding: '1rem 1.5rem', fontWeight: '800', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {kardex.length === 0 ? (
                  <tr>
                    <td colSpan={12} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                      El Kardex no registra movimientos aún.
                    </td>
                  </tr>
                ) : (
                  kardex.map(mov => {
                    const isPositive = mov.tipo_movimiento.toLowerCase().includes('ingreso') || mov.tipo_movimiento.toLowerCase().includes('positivo') || mov.tipo_movimiento.toLowerCase().includes('entrada') || mov.tipo_movimiento.toLowerCase().includes('devolucion');
                    
                    return (
                      <tr key={mov.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '1rem 1.5rem', color: '#64748b' }}>{new Date(mov.created_at).toLocaleString('es-CO')}</td>
                        <td style={{ padding: '1rem 1.5rem' }}>
                          <span style={{
                            padding: '0.25rem 0.5rem',
                            borderRadius: '6px',
                            fontSize: '0.75rem',
                            fontWeight: '800',
                            backgroundColor: isPositive ? '#d1fae5' : '#fee2e2',
                            color: isPositive ? '#065f46' : '#991b1b'
                          }}>
                            {mov.tipo_movimiento}
                          </span>
                        </td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '700' }}>
                          {mov.documento_origen ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              padding: '0.2rem 0.65rem',
                              borderRadius: '6px',
                              fontSize: '0.78rem',
                              fontWeight: '850',
                              backgroundColor: '#fdf2f4',
                              color: '#80082E',
                              border: '1px solid #fecdd3'
                            }}>
                              📦 {mov.documento_origen}
                            </span>
                          ) : '—'}
                        </td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '800', color: 'var(--primary)' }}>{mov.products?.codigo_referencia || '—'}</td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '800', color: '#0f172a' }}>{mov.products?.nombre_producto || '—'}</td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '700', color: '#475569' }}>
                          {mov.products?.categories?.categoria || mov.products?.categoria || '—'}
                        </td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '600' }}>{mov.colors?.nombre_color || mov.fabrics?.nombre_tela || '—'}</td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '700' }}>{mov.sizes?.codigo_talla}</td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '950', fontSize: '0.95rem', color: isPositive ? '#16a34a' : '#dc2626' }}>
                          {isPositive ? `+${mov.cantidad}` : `-${mov.cantidad}`}
                        </td>
                        <td style={{ padding: '1rem 1.5rem', fontWeight: '600' }}>
                          <span style={{ color: '#64748b' }}>{mov.saldo_anterior}</span>
                          <span style={{ margin: '0 0.4rem', color: '#94a3b8' }}>➔</span>
                          <span style={{ color: '#0f172a', fontWeight: '700' }}>{mov.saldo_nuevo}</span>
                        </td>
                        <td style={{ padding: '1rem 1.5rem' }}>
                          {mov.warehouse_dest?.nombre_bodega || mov.warehouse_orig?.nombre_bodega || '—'}
                        </td>
                        <td style={{ padding: '1rem 1.5rem', color: '#64748b' }}>{mov.usuario}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. TRANSFERS */}
      {activeTab === 'transfers' && (
        <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
          <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h3 style={{ fontSize: '0.9rem', fontWeight: '900', color: '#0f172a', margin: 0 }}>Historial de Transferencias Inter-Bodega</h3>
              <p style={{ fontSize: '0.74rem', color: '#64748b', margin: '0.15rem 0 0' }}>Trazabilidad y remisiones oficiales entre bodegas de producto terminado.</p>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setShowMacroTransferModal(true)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '8px',
                  backgroundColor: '#15803d',
                  color: 'white',
                  border: 'none',
                  fontWeight: '900',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  boxShadow: '0 2px 4px rgba(21, 128, 61, 0.25)'
                }}
              >
                <FileSpreadsheet size={16} /> 📊 Descargar Consolidado Macro (Excel)
              </button>

              <div style={{ position: 'relative' }}>
                <Search size={16} style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Buscar traslado..."
                  value={transfersSearchQuery}
                  onChange={e => { setTransfersSearchQuery(e.target.value); setTransfersPage(1); }}
                  style={{
                    padding: '0.5rem 1rem 0.5rem 2.2rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.8rem',
                    width: '260px'
                  }}
                />
              </div>
            </div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                  {['Consecutivo', 'Bodega Origen', 'Bodega Destino', 'Estado', 'Solicitado por', 'Fecha', 'Observaciones / Novedades', 'Resumen', 'Acciones'].map(h => (
                    <th key={h} style={{ padding: '1rem 1.5rem', fontWeight: '800', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const query = transfersSearchQuery.toLowerCase();
                  const filteredTransfers = transfers.filter(tx => 
                    tx.consecutive?.toString().includes(query) ||
                    tx.orig?.nombre_bodega?.toLowerCase().includes(query) ||
                    tx.dest?.nombre_bodega?.toLowerCase().includes(query) ||
                    tx.estado?.toLowerCase().includes(query) ||
                    tx.usuario?.toLowerCase().includes(query) ||
                    tx.observaciones?.toLowerCase().includes(query)
                  );

                  const pageSize = 10;
                  const startIndex = (transfersPage - 1) * pageSize;
                  const paginatedTransfers = filteredTransfers.slice(startIndex, startIndex + pageSize);
                  const totalPages = Math.ceil(filteredTransfers.length / pageSize);

                  if (filteredTransfers.length === 0) {
                    return (
                      <tr>
                        <td colSpan={9} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                          No se encontraron solicitudes de transferencia con esos términos.
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <>
                      {paginatedTransfers.map(tx => (
                        <tr key={tx.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '1rem 1.5rem', fontWeight: '800', color: 'var(--primary)' }}>TR-{tx.consecutive}</td>
                          <td style={{ padding: '1rem 1.5rem', fontWeight: '700' }}>{tx.orig?.nombre_bodega}</td>
                          <td style={{ padding: '1rem 1.5rem', fontWeight: '700' }}>{tx.dest?.nombre_bodega}</td>
                          <td style={{ padding: '1rem 1.5rem' }}>
                            {tx.estado === 'Pendiente' ? (
                              <button
                                onClick={() => {
                                  setActiveReceivingTransfer(tx);
                                  setScannedReceivingBarcodes(new Set());
                                  setScannedReceivingItemsMap({});
                                  setReceivingNotes('');
                                  setShowReceiveTransferModal(true);
                                }}
                                style={{
                                  padding: '0.45rem 0.9rem',
                                  borderRadius: '8px',
                                  backgroundColor: '#10b981',
                                  color: 'white',
                                  border: 'none',
                                  fontWeight: '900',
                                  fontSize: '0.78rem',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  boxShadow: '0 4px 6px -1px rgba(16, 185, 129, 0.25)'
                                }}
                              >
                                <Barcode size={15} /> 🔍 Escanear y Recibir
                              </button>
                            ) : (
                              <span style={{
                                padding: '0.25rem 0.5rem',
                                borderRadius: '6px',
                                fontSize: '0.7rem',
                                fontWeight: '800',
                                backgroundColor: tx.estado === 'Recibida' ? '#d1fae5' : '#fee2e2',
                                color: tx.estado === 'Recibida' ? '#065f46' : '#991b1b'
                              }}>
                                {tx.estado}
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '1rem 1.5rem', color: '#64748b' }}>{tx.usuario}</td>
                          <td style={{ padding: '1rem 1.5rem', color: '#64748b' }}>{new Date(tx.created_at).toLocaleDateString()}</td>
                          <td style={{ padding: '1rem 1.5rem', maxWidth: '240px' }}>
                            {tx.observaciones ? (
                              tx.observaciones.includes('Recepción:') ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                                  <span style={{ fontSize: '0.78rem', color: '#334155', fontWeight: '500' }}>
                                    {tx.observaciones.split('| Recepción:')[0]}
                                  </span>
                                  <span style={{
                                    fontSize: '0.7rem',
                                    padding: '0.2rem 0.5rem',
                                    borderRadius: '6px',
                                    backgroundColor: '#fef3c7',
                                    color: '#92400e',
                                    border: '1px solid #fde68a',
                                    fontWeight: '800',
                                    display: 'inline-block'
                                  }}>
                                    📣 Recepción: {tx.observaciones.split('| Recepción:')[1]}
                                  </span>
                                </div>
                              ) : (
                                <span style={{ fontSize: '0.8rem', color: '#475569' }}>{tx.observaciones}</span>
                              )
                            ) : (
                              <span style={{ color: '#94a3b8' }}>—</span>
                            )}
                          </td>
                          <td style={{ padding: '1rem 1.5rem', minWidth: '130px' }}>
                            <span style={{ fontWeight: '800', color: '#0f172a' }}>
                              {tx.finished_goods_transfer_items?.length || 0} Ítems/Lotes
                            </span>
                            <br />
                            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '600' }}>
                              ({tx.finished_goods_transfer_items?.reduce((acc: number, item: any) => acc + (item.cantidad || 0), 0) || 0} prendas en total)
                            </span>
                          </td>
                          <td style={{ padding: '1rem 1.5rem' }}>
                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                              <button
                                onClick={() => {
                                  setSelectedTransferForDetail(tx);
                                  setShowTransferDetailModal(true);
                                }}
                                title="Ver detalle completo de productos en Modal"
                                style={{
                                  padding: '0.45rem 0.8rem',
                                  borderRadius: '8px',
                                  backgroundColor: '#f1f5f9',
                                  color: '#334155',
                                  border: '1.5px solid #cbd5e1',
                                  fontWeight: '800',
                                  fontSize: '0.75rem',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.3rem'
                                }}
                              >
                                <Eye size={14} /> Detalle
                              </button>
                              <button
                                onClick={() => handlePrintTransferPDF(tx)}
                                title="Imprimir / Exportar Comprobante PDF"
                                style={{
                                  padding: '0.45rem 0.8rem',
                                  borderRadius: '8px',
                                  backgroundColor: '#0f172a',
                                  color: 'white',
                                  border: 'none',
                                  fontWeight: '800',
                                  fontSize: '0.75rem',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.3rem'
                                }}
                              >
                                <Printer size={14} /> PDF
                              </button>
                              {isSuperAdmin && tx.estado !== 'Cancelada' && (
                                <button
                                  onClick={() => handleRevertTransfer(tx)}
                                  title="Reversar traslado (SuperAdmin)"
                                  style={{
                                    padding: '0.45rem 0.8rem',
                                    borderRadius: '8px',
                                    backgroundColor: '#fee2e2',
                                    color: '#991b1b',
                                    border: '1px solid #fca5a5',
                                    fontWeight: '800',
                                    fontSize: '0.75rem',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.3rem'
                                  }}
                                >
                                  <RotateCcw size={14} /> Reversar
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                      
                      {/* Controles de paginación */}
                      {totalPages > 1 && (
                        <tr>
                          <td colSpan={9} style={{ padding: '1rem 1.5rem', backgroundColor: '#f8fafc', borderTop: '2px solid var(--border)' }}>
                            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '1rem' }}>
                              <span style={{ fontSize: '0.8rem', fontWeight: '700', color: '#64748b' }}>
                                Página {transfersPage} de {totalPages} ({transfers.length} totales)
                              </span>
                              <div style={{ display: 'flex', gap: '0.4rem' }}>
                                <button
                                  onClick={() => setTransfersPage(p => Math.max(1, p - 1))}
                                  disabled={transfersPage === 1}
                                  style={{
                                    padding: '0.4rem 0.9rem',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: transfersPage === 1 ? '#f1f5f9' : 'white',
                                    cursor: transfersPage === 1 ? 'not-allowed' : 'pointer',
                                    fontWeight: '700',
                                    color: transfersPage === 1 ? '#94a3b8' : '#334155'
                                  }}
                                >
                                  Anterior
                                </button>
                                <button
                                  onClick={() => setTransfersPage(p => Math.min(totalPages, p + 1))}
                                  disabled={transfersPage === totalPages}
                                  style={{
                                    padding: '0.4rem 0.9rem',
                                    borderRadius: '6px',
                                    border: '1px solid #cbd5e1',
                                    backgroundColor: transfersPage === totalPages ? '#f1f5f9' : 'white',
                                    cursor: transfersPage === totalPages ? 'not-allowed' : 'pointer',
                                    fontWeight: '700',
                                    color: transfersPage === totalPages ? '#94a3b8' : '#334155'
                                  }}
                                >
                                  Siguiente
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. LOCATIONS */}
      {activeTab === 'locations' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '1.5rem' }}>
          {/* Create location card */}
          <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: '900', color: '#0f172a', marginBottom: '1.25rem' }}>Nueva Ubicación Interna</h3>
            <form onSubmit={handleSaveLocation} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Seleccionar Bodega</label>
                <select
                  required
                  value={locationForm.warehouse_id}
                  onChange={e => setLocationForm({ ...locationForm, warehouse_id: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <option value="">Seleccionar...</option>
                  {warehouses.map(w => <option key={w.id} value={w.id}>{w.nombre_bodega}</option>)}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Pasillo</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Pasillo A"
                  value={locationForm.pasillo}
                  onChange={e => setLocationForm({ ...locationForm, pasillo: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Estantería</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Estante 3"
                  value={locationForm.estanteria}
                  onChange={e => setLocationForm({ ...locationForm, estanteria: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Nivel</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Nivel 2"
                  value={locationForm.nivel}
                  onChange={e => setLocationForm({ ...locationForm, nivel: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Posición</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Posición B"
                  value={locationForm.posicion}
                  onChange={e => setLocationForm({ ...locationForm, posicion: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <button type="submit" disabled={savingLocation} className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                {savingLocation ? <Loader2 size={16} className="animate-spin" /> : 'Registrar Ubicación'}
              </button>
            </form>
          </div>

          {/* Locations list */}
          <div className="card" style={{ padding: 0, borderRadius: '16px', overflow: 'hidden', backgroundColor: 'white', border: '1px solid var(--border)' }}>
            <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid var(--border)' }}>
              <h3 style={{ fontSize: '0.9rem', fontWeight: '900', color: '#0f172a', margin: 0 }}>Ubicaciones Internas Registradas</h3>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ borderBottom: '2.5px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                    {['Bodega', 'Pasillo', 'Estantería', 'Nivel', 'Posición', 'Fecha Creación'].map(h => (
                      <th key={h} style={{ padding: '1rem 1.5rem', fontWeight: '800', color: '#475569', fontSize: '0.75rem', textTransform: 'uppercase' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {locations.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                        No se han configurado ubicaciones internas aún.
                      </td>
                    </tr>
                  ) : (
                    locations.map(loc => {
                      const wh = warehouses.find(w => w.id === loc.warehouse_id);
                      return (
                        <tr key={loc.id} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '1rem 1.5rem', fontWeight: '800' }}>{wh?.nombre_bodega || '—'}</td>
                          <td style={{ padding: '1rem 1.5rem', fontWeight: '600' }}>{loc.pasillo}</td>
                          <td style={{ padding: '1rem 1.5rem', fontWeight: '600' }}>{loc.estanteria}</td>
                          <td style={{ padding: '1rem 1.5rem', fontWeight: '600' }}>{loc.nivel}</td>
                          <td style={{ padding: '1rem 1.5rem', fontWeight: '700' }}>{loc.posicion}</td>
                          <td style={{ padding: '1rem 1.5rem', color: '#64748b' }}>{new Date(loc.created_at).toLocaleDateString()}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 6. INITIAL LOAD ASSISTANT */}
      {activeTab === 'initial_load' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: '900', color: '#0f172a', marginBottom: '0.5rem' }}>Asistente de Carga Masiva de Saldo Inicial</h3>
            <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '1.25rem' }}>
              Copia y pega celdas desde un archivo Excel. La tabla debe tener exactamente 5 columnas en este orden: <br />
              <strong>[Nombre Producto/Referencia]</strong>, <strong>[Nombre Color]</strong>, <strong>[Código Talla]</strong>, <strong>[Cantidad]</strong>, <strong>[Nombre Bodega]</strong>
            </p>
            
            <textarea
              rows={8}
              placeholder="Camisa Corta&#9;NEGRO&#9;XL&#9;150&#9;Bodega Transito&#9;&#10;Pantalón Classic&#9;AZUL&#9;M&#9;80&#9;Bodega Principal"
              value={rawPaste}
              onChange={e => setRawPaste(e.target.value)}
              style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.85rem', fontFamily: 'monospace', marginBottom: '1rem' }}
            />
            
            <button className="btn btn-primary" onClick={handleParsePaste}>
              <Upload size={16} /> Previsualizar Carga
            </button>
          </div>

          {parsedData.length > 0 && (
            <div className="card" style={{ padding: '1.5rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '900', color: '#0f172a', margin: 0 }}>Previsualización y Validación</h3>
                <button className="btn btn-primary" disabled={importing} onClick={handleImportData}>
                  {importing ? <Loader2 size={16} className="animate-spin" /> : 'Confirmar e Importar al Inventario'}
                </button>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)', textAlign: 'left', backgroundColor: '#f8fafc' }}>
                      {['Fila', 'Producto/Ref', 'Color', 'Talla', 'Cant.', 'Bodega', 'Estado de Validación'].map(h => (
                        <th key={h} style={{ padding: '0.6rem 1rem', fontWeight: '800', color: '#475569', fontSize: '0.75rem' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {parsedData.map((row, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border)', backgroundColor: row.valid ? 'transparent' : '#fef2f2' }}>
                        <td style={{ padding: '0.6rem 1rem' }}>{row.rowNum}</td>
                        <td style={{ padding: '0.6rem 1rem', fontWeight: '700' }}>{row.rawRef} {row.productId ? '✓' : '❌ (No existe)'}</td>
                        <td style={{ padding: '0.6rem 1rem' }}>{row.rawColor} {row.colorId ? '✓' : '⚠️ (Sin color)'}</td>
                        <td style={{ padding: '0.6rem 1rem', fontWeight: '700' }}>{row.rawSize} {row.sizeId ? '✓' : '❌ (Talla inválida)'}</td>
                        <td style={{ padding: '0.6rem 1rem', fontWeight: '800' }}>{row.qty}</td>
                        <td style={{ padding: '0.6rem 1rem' }}>{row.rawWh} {row.warehouseId ? '✓' : '❌ (Bodega inválida)'}</td>
                        <td style={{ padding: '0.6rem 1rem' }}>
                          {row.valid ? (
                            <span style={{ color: '#16a34a', fontWeight: '700' }}>Válido</span>
                          ) : (
                            <span style={{ color: '#dc2626', fontWeight: '700' }}>Rechazado (Corrige los datos)</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. HISTORICAL INVENTORY ASSISTANT */}
      {activeTab === 'historical_inventory' && (() => {
        // Aggregated data calculation for Tablero Inicial
        const allHistGarments = histBatches.flatMap(b => b.garments || []);
        const totalHistGarments = allHistGarments.length;

        const categoryAggMap: Record<string, { categoryName: string; count: number; productsSet: Set<string> }> = {};
        const productAggMap: Record<string, { refCode: string; prodName: string; categoryName: string; count: number }> = {};

        allHistGarments.forEach((g: any) => {
          const prod = products.find(p => p.id === g.product_id || p.codigo_referencia === g.reference_name);
          const catObj = categories.find(c => c.id === prod?.category_id);
          const catName = catObj?.categoria || prod?.categoria || 'Sin Categoría';
          const refCode = g.reference_name || prod?.codigo_referencia || 'Desconocido';
          const prodName = prod?.nombre_producto || refCode;

          if (!categoryAggMap[catName]) {
            categoryAggMap[catName] = { categoryName: catName, count: 0, productsSet: new Set() };
          }
          categoryAggMap[catName].count += 1;
          categoryAggMap[catName].productsSet.add(refCode);

          if (!productAggMap[refCode]) {
            productAggMap[refCode] = { refCode, prodName, categoryName: catName, count: 0 };
          }
          productAggMap[refCode].count += 1;
        });

        const categoryList = Object.values(categoryAggMap).sort((a, b) => b.count - a.count);
        const productList = Object.values(productAggMap).sort((a, b) => b.count - a.count);
        const totalDistinctProducts = productList.length;
        const totalDistinctCategories = categoryList.length;

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            
            {/* BARRA DE NAVEGACIÓN Y EXPORTADOR EXCEL DE INVENTARIO HISTÓRICO */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', padding: '0.6rem 0.8rem', borderRadius: '14px', border: '1px solid var(--border)', flexWrap: 'wrap', gap: '0.6rem' }}>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setHistSubTab('dashboard')}
                  style={{
                    padding: '0.55rem 1.1rem',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: histSubTab === 'dashboard' ? '#80082E' : 'transparent',
                    color: histSubTab === 'dashboard' ? 'white' : '#64748b',
                    fontSize: '0.82rem',
                    fontWeight: '900',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    boxShadow: histSubTab === 'dashboard' ? '0 2px 4px rgba(128, 8, 46, 0.2)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <BarChart3 size={16} /> 📊 Tablero e Informe Consolidado
                </button>

                <button
                  type="button"
                  onClick={() => setHistSubTab('counted_form')}
                  style={{
                    padding: '0.55rem 1.1rem',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: histSubTab === 'counted_form' ? '#80082E' : 'transparent',
                    color: histSubTab === 'counted_form' ? 'white' : '#64748b',
                    fontSize: '0.82rem',
                    fontWeight: '900',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    boxShadow: histSubTab === 'counted_form' ? '0 2px 4px rgba(128, 8, 46, 0.2)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Plus size={16} /> 📝 Registrar Conteo de Lote
                </button>

                <button
                  type="button"
                  onClick={() => setHistSubTab('batches_list')}
                  style={{
                    padding: '0.55rem 1.1rem',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: histSubTab === 'batches_list' ? '#80082E' : 'transparent',
                    color: histSubTab === 'batches_list' ? 'white' : '#64748b',
                    fontSize: '0.82rem',
                    fontWeight: '900',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    boxShadow: histSubTab === 'batches_list' ? '0 2px 4px rgba(128, 8, 46, 0.2)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <History size={16} /> 📜 Histórico de Lotes ({histBatches.length})
                </button>
              </div>

              <button
                type="button"
                onClick={exportHistoricalReportToExcel}
                style={{
                  backgroundColor: '#16a34a',
                  color: 'white',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '0.55rem 1.15rem',
                  fontSize: '0.82rem',
                  fontWeight: '900',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  boxShadow: '0 2px 5px rgba(22, 163, 74, 0.25)'
                }}
              >
                <FileSpreadsheet size={18} /> Exportar Reporte Excel (.csv)
              </button>
            </div>

            {/* 📊 TABLERO INICIAL E INFORME CONSOLIDADO */}
            {histSubTab === 'dashboard' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                {/* Header Info */}
                <div className="card" style={{ padding: '1.75rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                    <div>
                      <h3 style={{ fontSize: '1.15rem', fontWeight: '950', color: '#0f172a', margin: '0 0 0.35rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        📊 Tablero General - Histórico de Lotes & Etiquetas Generadas
                      </h3>
                      <p style={{ fontSize: '0.8rem', color: '#64748b', margin: 0 }}>
                        Monitoreo general de prendas registradas, desglose por categorías y resumen exportable a Excel.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={exportHistoricalReportToExcel}
                      style={{
                        backgroundColor: '#ecfdf5',
                        color: '#16a34a',
                        border: '1.5px solid #a7f3d0',
                        borderRadius: '8px',
                        padding: '0.5rem 1rem',
                        fontSize: '0.78rem',
                        fontWeight: '900',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem'
                      }}
                    >
                      <FileSpreadsheet size={15} /> Descargar Informe Completo Excel
                    </button>
                  </div>

                  {/* 4 KPIs TARJETAS PRINCIPALES */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.25rem', marginTop: '1.5rem' }}>
                    <div style={{ padding: '1.25rem', borderRadius: '14px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#64748b', fontSize: '0.75rem', fontWeight: '800', textTransform: 'uppercase' }}>
                        <FileText size={16} color="#80082E" /> Total Lotes
                      </div>
                      <span style={{ fontSize: '1.8rem', fontWeight: '950', color: '#0f172a' }}>{histBatches.length}</span>
                      <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: '600' }}>Lotes registrados</span>
                    </div>

                    <div style={{ padding: '1.25rem', borderRadius: '14px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#065f46', fontSize: '0.75rem', fontWeight: '800', textTransform: 'uppercase' }}>
                        <Tag size={16} color="#059669" /> Total Etiquetas
                      </div>
                      <span style={{ fontSize: '1.8rem', fontWeight: '950', color: '#065f46' }}>{totalHistGarments.toLocaleString()}</span>
                      <span style={{ fontSize: '0.72rem', color: '#047857', fontWeight: '600' }}>Prendas individuales</span>
                    </div>

                    <div style={{ padding: '1.25rem', borderRadius: '14px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#1e40af', fontSize: '0.75rem', fontWeight: '800', textTransform: 'uppercase' }}>
                        <Package size={16} color="#2563eb" /> Productos
                      </div>
                      <span style={{ fontSize: '1.8rem', fontWeight: '950', color: '#1e3a8a' }}>{totalDistinctProducts}</span>
                      <span style={{ fontSize: '0.72rem', color: '#3b82f6', fontWeight: '600' }}>Referencias distintas</span>
                    </div>

                    <div style={{ padding: '1.25rem', borderRadius: '14px', backgroundColor: '#faf5ff', border: '1px solid #e9d5ff', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#6b21a8', fontSize: '0.75rem', fontWeight: '800', textTransform: 'uppercase' }}>
                        <Layers size={16} color="#9333ea" /> Categorías
                      </div>
                      <span style={{ fontSize: '1.8rem', fontWeight: '950', color: '#581c87' }}>{totalDistinctCategories}</span>
                      <span style={{ fontSize: '0.72rem', color: '#7e22ce', fontWeight: '600' }}>Líneas de producto</span>
                    </div>
                  </div>
                </div>

                {/* RESUMEN DE CATEGORÍAS */}
                <div className="card" style={{ padding: '1.75rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: '950', color: '#0f172a', margin: '0 0 1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    🗂️ Distribución por Categorías de Producto
                  </h3>
                  {categoryList.length === 0 ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.82rem' }}>
                      No hay prendas históricas para clasificar por categoría.
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
                      {categoryList.map((cat, cIdx) => {
                        const pct = totalHistGarments > 0 ? ((cat.count / totalHistGarments) * 100).toFixed(1) : '0';
                        return (
                          <div key={cIdx} style={{ padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: '0.88rem', fontWeight: '900', color: '#80082E' }}>{cat.categoryName}</span>
                              <span style={{ backgroundColor: '#e2e8f0', color: '#334155', fontWeight: '800', padding: '0.15rem 0.5rem', borderRadius: '6px', fontSize: '0.74rem' }}>
                                {cat.productsSet.size} refs
                              </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                              <span style={{ fontSize: '1.4rem', fontWeight: '950', color: '#0f172a' }}>{cat.count.toLocaleString()} <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: '600' }}>prendas</span></span>
                              <span style={{ fontSize: '0.85rem', fontWeight: '900', color: '#10b981' }}>{pct}%</span>
                            </div>

                            {/* Progress bar */}
                            <div style={{ width: '100%', height: '6px', backgroundColor: '#cbd5e1', borderRadius: '3px', overflow: 'hidden' }}>
                              <div style={{ width: `${pct}%`, height: '100%', backgroundColor: '#80082E', borderRadius: '3px' }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* TABLA DE PRODUCTOS / REFERENCIAS Y CANTIDADES TOTALES */}
                <div className="card" style={{ padding: '1.75rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div>
                      <h3 style={{ fontSize: '1rem', fontWeight: '950', color: '#0f172a', margin: 0 }}>
                        📋 Consolidado por Producto y Referencia ({productList.length})
                      </h3>
                      <p style={{ fontSize: '0.74rem', color: '#64748b', margin: '0.15rem 0 0' }}>
                        Resumen detallado de prendas contadas por cada referencia en el histórico.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={exportHistoricalReportToExcel}
                      style={{
                        backgroundColor: '#f1f5f9',
                        color: '#334155',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        padding: '0.4rem 0.8rem',
                        fontSize: '0.75rem',
                        fontWeight: '800',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem'
                      }}
                    >
                      <Download size={14} /> Exportar Tabla CSV
                    </button>
                  </div>

                  {productList.length === 0 ? (
                    <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.82rem' }}>
                      No hay productos registrados en el histórico.
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: '12px' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1.5px solid #cbd5e1' }}>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Código Referencia</th>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Nombre Producto</th>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Categoría</th>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569', textAlign: 'center' }}>Total Prendas</th>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569', textAlign: 'right' }}>% Participación</th>
                          </tr>
                        </thead>
                        <tbody>
                          {productList.map((prod, pIdx) => {
                            const pct = totalHistGarments > 0 ? ((prod.count / totalHistGarments) * 100).toFixed(1) : '0';
                            return (
                              <tr key={pIdx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                                <td style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#80082E' }}>{prod.refCode}</td>
                                <td style={{ padding: '0.75rem 1rem', fontWeight: '700', color: '#0f172a' }}>{prod.prodName}</td>
                                <td style={{ padding: '0.75rem 1rem', color: '#475569' }}>
                                  <span style={{ backgroundColor: '#f1f5f9', padding: '0.15rem 0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontWeight: '700', fontSize: '0.74rem' }}>
                                    {prod.categoryName}
                                  </span>
                                </td>
                                <td style={{ padding: '0.75rem 1rem', fontWeight: '900', textAlign: 'center', color: '#059669' }}>
                                  {prod.count.toLocaleString()} uds
                                </td>
                                <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: '850', color: '#334155' }}>
                                  {pct}%
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 📝 FORMULARIO DE REGISTRO DE CONTEO */}
            {histSubTab === 'counted_form' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <div className="card" style={{ padding: '1.75rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: '950', color: '#0f172a', margin: '0 0 0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    📝 Registrar Conteo de Inventario Histórico
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '0 0 1.5rem' }}>
                    Registra los productos físicos que deseas ingresar al sistema. Cada prenda recibirá un código único correlativo y se registrará como ingreso histórico en la Bodega Principal.
                  </p>

                  <form onSubmit={handleAddHistItem} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>Bodega Destino</label>
                        <select
                          required
                          value={histWarehouseId}
                          onChange={e => setHistWarehouseId(e.target.value)}
                          style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.82rem', fontWeight: '700', backgroundColor: 'white' }}
                        >
                          <option value="">Selecciona la bodega...</option>
                          {warehouses.map(w => (
                            <option key={w.id} value={w.id}>{w.nombre_bodega}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>Nombre de Documento / Lote</label>
                        <input
                          type="text"
                          required
                          value={histDocName}
                          onChange={e => setHistDocName(e.target.value)}
                          placeholder="Ej. Carga Inicial 2026"
                          style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.82rem', fontWeight: '700' }}
                        />
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid #f1f5f9', padding: '1rem 0 0' }} />

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                      {/* Buscador Ultra Rápido e Intuitivo de Producto (Combobox UX) */}
                      <div style={{ position: 'relative' }}>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>
                          🔍 Buscar Referencia / Producto ({displayProducts.length} habilitados)
                        </label>

                        {histProduct ? (
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.5rem 0.8rem',
                            backgroundColor: '#fdf2f4',
                            border: '1.5px solid #80082E',
                            borderRadius: '8px',
                            color: '#80082E',
                            fontWeight: '800',
                            fontSize: '0.82rem'
                          }}>
                            <span>
                              📦 {products.find(p => p.id === histProduct)?.nombre_producto} ({products.find(p => p.id === histProduct)?.codigo_referencia})
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setHistProduct('');
                                setHistProdSearchQuery('');
                              }}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#80082E',
                                fontWeight: '900',
                                cursor: 'pointer',
                                fontSize: '0.9rem',
                                padding: '0 0.2rem'
                              }}
                              title="Cambiar producto"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <div style={{ position: 'relative' }}>
                            <input
                              type="text"
                              value={histProdSearchQuery}
                              onFocus={() => setShowHistProdDropdown(true)}
                              onChange={e => {
                                setHistProdSearchQuery(e.target.value);
                                setShowHistProdDropdown(true);
                              }}
                              placeholder="Escribe nombre o referencia (ej. Top Lili, Body, Polo)..."
                              style={{
                                width: '100%',
                                padding: '0.6rem 0.8rem',
                                borderRadius: '8px',
                                border: '1px solid var(--border)',
                                fontSize: '0.82rem',
                                fontWeight: '700'
                              }}
                            />

                            {showHistProdDropdown && (
                              <div style={{
                                position: 'absolute',
                                top: '100%',
                                left: 0,
                                right: 0,
                                backgroundColor: 'white',
                                border: '1px solid #cbd5e1',
                                borderRadius: '10px',
                                boxShadow: '0 10px 25px -5px rgba(0,0,0,0.15)',
                                zIndex: 50,
                                maxHeight: '240px',
                                overflowY: 'auto',
                                marginTop: '0.3rem'
                              }}>
                                {filteredHistProducts.length === 0 ? (
                                  <div style={{ padding: '0.75rem 1rem', fontSize: '0.8rem', color: '#64748b', fontStyle: 'italic' }}>
                                    No se encontraron productos activos con esa búsqueda.
                                  </div>
                                ) : (
                                  filteredHistProducts.map(p => (
                                    <div
                                      key={p.id}
                                      onClick={() => {
                                        setHistProduct(p.id);
                                        setShowHistProdDropdown(false);
                                        setHistProdSearchQuery('');
                                      }}
                                      style={{
                                        padding: '0.6rem 0.9rem',
                                        fontSize: '0.81rem',
                                        fontWeight: '700',
                                        color: '#0f172a',
                                        borderBottom: '1px solid #f1f5f9',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        transition: 'background 0.15s'
                                      }}
                                      onMouseEnter={e => e.currentTarget.style.backgroundColor = '#fdf2f4'}
                                      onMouseLeave={e => e.currentTarget.style.backgroundColor = 'white'}
                                    >
                                      <span>{p.nombre_producto}</span>
                                      <span style={{ fontSize: '0.7rem', padding: '0.1rem 0.4rem', backgroundColor: '#e2e8f0', borderRadius: '4px', color: '#475569' }}>
                                        {p.codigo_referencia}
                                      </span>
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>Color</label>
                        <select
                          value={histColor}
                          onChange={e => setHistColor(e.target.value)}
                          style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.82rem', fontWeight: '700', cursor: 'pointer' }}
                        >
                          <option value="">Ninguno / Sin color</option>
                          {colors.map(c => <option key={c.id} value={c.id}>{c.nombre_color}</option>)}
                        </select>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>Talla</label>
                        <select
                          value={histSize}
                          onChange={e => setHistSize(e.target.value)}
                          style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.82rem', fontWeight: '700', cursor: 'pointer' }}
                        >
                          <option value="">Seleccionar...</option>
                          {sizes.map(s => <option key={s.id} value={s.id}>{s.codigo_talla}</option>)}
                        </select>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>Cantidad Física Contada</label>
                        <input
                          type="number"
                          min={1}
                          value={histQty}
                          onChange={e => setHistQty(Math.max(1, parseInt(e.target.value) || 0))}
                          style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.82rem', fontWeight: '700' }}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>Notas / Observaciones del Conteo</label>
                      <input
                        type="text"
                        value={histNotes}
                        onChange={e => setHistNotes(e.target.value)}
                        placeholder="Ej. Caja 1 - Saldo del año pasado"
                        style={{ width: '100%', padding: '0.6rem 0.8rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.82rem', fontWeight: '700' }}
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="submit" className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '900' }}>
                        <Plus size={16} /> Agregar al Conteo
                      </button>
                    </div>
                  </form>
                </div>

                {/* List of Counted Items */}
                <div className="card" style={{ padding: '1.75rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <h3 style={{ fontSize: '1rem', fontWeight: '950', color: '#0f172a', margin: 0 }}>📋 Referencias Agregadas ({histCountedList.length})</h3>
                      <p style={{ fontSize: '0.74rem', color: '#64748b', margin: '0.15rem 0 0' }}>Lista de productos pendientes por ingresar a base de datos.</p>
                    </div>
                    
                    {histCountedList.length > 0 && (
                      <button
                        type="button"
                        onClick={handleProcessHistLoad}
                        disabled={histProcessing}
                        style={{
                          backgroundColor: '#10b981',
                          color: 'white',
                          border: 'none',
                          borderRadius: '8px',
                          padding: '0.6rem 1.5rem',
                          fontSize: '0.8rem',
                          fontWeight: '900',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          boxShadow: '0 4px 6px -1px rgba(16, 185, 129, 0.2)'
                        }}
                      >
                        {histProcessing ? (
                          <>
                            <Loader2 size={16} className="animate-spin" /> Procesando Carga...
                          </>
                        ) : (
                          <>
                            ⚡ Guardar y Generar Códigos ({histCountedList.reduce((sum, item) => sum + item.qty, 0)} uds)
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {histCountedList.length === 0 ? (
                    <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b', border: '1.5px dashed #cbd5e1', borderRadius: '12px' }}>
                      <Package size={36} style={{ opacity: 0.4, marginBottom: '0.5rem' }} />
                      <p style={{ margin: 0, fontWeight: '700', fontSize: '0.85rem' }}>No hay referencias agregadas al conteo.</p>
                      <p style={{ fontSize: '0.74rem', color: '#94a3b8', margin: '0.2rem 0 0' }}>Usa el formulario superior para relacionar los productos físicos que tienes.</p>
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: '12px' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1.5px solid #cbd5e1' }}>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Referencia</th>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Color</th>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Talla</th>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569', textAlign: 'center' }}>Cantidad</th>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Observaciones</th>
                            <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569', textAlign: 'right' }}>Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {histCountedList.map((item) => (
                            <tr key={item.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                              <td style={{ padding: '0.75rem 1rem', fontWeight: '800', color: '#80082E' }}>{item.productName} ({item.productRef})</td>
                              <td style={{ padding: '0.75rem 1rem', fontWeight: '700', color: '#334155' }}>{item.colorName}</td>
                              <td style={{ padding: '0.75rem 1rem', fontWeight: '900' }}>
                                <span style={{ backgroundColor: '#f1f5f9', padding: '0.15rem 0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}>{item.sizeCode}</span>
                              </td>
                              <td style={{ padding: '0.75rem 1rem', fontWeight: '850', textAlign: 'center', fontSize: '0.9rem', color: '#0f172a' }}>{item.qty} uds</td>
                              <td style={{ padding: '0.75rem 1rem', color: '#64748b' }}>{item.notes || '—'}</td>
                              <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveHistItem(item.id)}
                                  style={{
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#ef4444',
                                    fontWeight: '800',
                                    cursor: 'pointer',
                                    fontSize: '0.78rem'
                                  }}
                                >
                                  Quitar
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 📜 HISTÓRICO DE LOTES Y ETIQUETAS GENERADAS */}
            {histSubTab === 'batches_list' && (
              <div className="card" style={{ padding: '1.75rem', borderRadius: '16px', backgroundColor: 'white', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: '950', color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      📜 Histórico de Lotes de Etiquetas Generadas
                    </h3>
                    <p style={{ fontSize: '0.76rem', color: '#64748b', margin: '0.2rem 0 0' }}>
                      Consulta los conjuntos de etiquetas creados en cargas históricas y reimprímelos cuando lo necesites.
                    </p>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <select
                      value={histFilterWarehouse}
                      onChange={e => setHistFilterWarehouse(e.target.value)}
                      style={{ padding: '0.45rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.78rem', fontWeight: '600' }}
                    >
                      <option value="">Todas las bodegas</option>
                      {warehouses.map(w => (
                        <option key={w.id} value={w.id}>{w.nombre_bodega}</option>
                      ))}
                    </select>

                    <div style={{ position: 'relative', width: '240px' }}>
                      <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="text"
                        value={histSearchTerm}
                        onChange={e => setHistSearchTerm(e.target.value)}
                        placeholder="Buscar lote o ref..."
                        style={{ width: '100%', padding: '0.45rem 0.6rem 0.45rem 2rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.78rem', fontWeight: '600' }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => fetchHistoricalBatches(histPage)}
                      disabled={loadingHistBatches}
                      title="Actualizar histórico"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '0.5rem',
                        borderRadius: '8px',
                        border: '1px solid var(--border)',
                        backgroundColor: '#f8fafc',
                        color: '#475569',
                        cursor: 'pointer'
                      }}
                    >
                      <RefreshCw size={16} className={loadingHistBatches ? 'animate-spin' : ''} />
                    </button>
                  </div>
                </div>

                {loadingHistBatches ? (
                  <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                    <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
                    <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: '700' }}>Cargando lotes históricos...</p>
                  </div>
                ) : histBatches.length === 0 ? (
                  <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b', border: '1.5px dashed #cbd5e1', borderRadius: '12px' }}>
                    <History size={32} style={{ opacity: 0.4, marginBottom: '0.5rem' }} />
                    <p style={{ margin: 0, fontWeight: '700', fontSize: '0.85rem' }}>No hay lotes históricos de etiquetas registrados.</p>
                    <p style={{ fontSize: '0.74rem', color: '#94a3b8', margin: '0.2rem 0 0' }}>Al guardar inventario histórico se guardarán automáticamente aquí para su reimpresión.</p>
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: '12px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1.5px solid #cbd5e1' }}>
                          <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Nombre de Documento / Lote</th>
                          <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Bodega Destino</th>
                          <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Fecha de Registro</th>
                          <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569', textAlign: 'center' }}>Total Prendas</th>
                          <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569' }}>Referencias Incluidas</th>
                          <th style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#475569', textAlign: 'right' }}>Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {histBatches.map((batch, idx) => {
                          const dateFormatted = new Date(batch.created_at).toLocaleString('es-CO', {
                            year: 'numeric', month: '2-digit', day: '2-digit',
                            hour: '2-digit', minute: '2-digit'
                          });

                          const summaryEntries = Object.entries(batch.summary || {});

                          return (
                            <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                              <td style={{ padding: '0.75rem 1rem', fontWeight: '900', color: '#0f172a' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                  <FileText size={15} color="#80082E" />
                                  {batch.doc_name}
                                </div>
                              </td>
                              <td style={{ padding: '0.75rem 1rem', color: '#475569', fontSize: '0.78rem', fontWeight: '600' }}>
                                {batch.nombre_bodega || 'N/A'}
                              </td>
                              <td style={{ padding: '0.75rem 1rem', color: '#475569', fontSize: '0.78rem', fontWeight: '600' }}>
                                {dateFormatted}
                              </td>
                              <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                <span style={{ backgroundColor: '#ecfdf5', color: '#065f46', fontWeight: '900', padding: '0.2rem 0.6rem', borderRadius: '6px', fontSize: '0.8rem', border: '1px solid #a7f3d0' }}>
                                  🏷️ {batch.total_garments} etiquetas
                                </span>
                              </td>
                              <td style={{ padding: '0.75rem 1rem' }}>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                  {summaryEntries.map(([refName, count], sIdx) => (
                                    <span key={sIdx} style={{ backgroundColor: '#f1f5f9', color: '#334155', fontSize: '0.72rem', fontWeight: '700', padding: '0.15rem 0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}>
                                      {refName} ({count as number})
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setLoadingHistBatches(true);
                                    try {
                                      const { data: gData } = await supabase
                                        .from('individual_garments')
                                        .select('*')
                                        .eq('historical_doc', batch.doc_name)
                                        .eq('is_historical', true);
                                      setHistSuccessGarments(gData || []);
                                      setShowHistLabelsModal(true);
                                    } catch(err) {
                                      console.error(err);
                                    } finally {
                                      setLoadingHistBatches(false);
                                    }
                                  }}
                                  style={{
                                    backgroundColor: '#80082E',
                                    color: 'white',
                                    border: 'none',
                                    borderRadius: '8px',
                                    padding: '0.45rem 0.9rem',
                                    fontSize: '0.76rem',
                                    fontWeight: '900',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.4rem',
                                    boxShadow: '0 2px 4px rgba(128, 8, 46, 0.15)'
                                  }}
                                >
                                  <Printer size={14} /> Reimprimir Etiquetas
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
                {histBatches.length > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', padding: '0.5rem 0' }}>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '700' }}>
                      Mostrando {(histPage - 1) * histPageSize + 1} a {Math.min(histPage * histPageSize, histTotalCount)} de {histTotalCount} lotes
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        disabled={histPage <= 1}
                        onClick={() => setHistPage(p => Math.max(1, p - 1))}
                        style={{
                          padding: '0.45rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white',
                          fontWeight: '800', fontSize: '0.78rem', cursor: histPage <= 1 ? 'not-allowed' : 'pointer', opacity: histPage <= 1 ? 0.5 : 1
                        }}
                      >
                        ← Anterior
                      </button>
                      <button
                        disabled={histPage * histPageSize >= histTotalCount}
                        onClick={() => setHistPage(p => p + 1)}
                        style={{
                          padding: '0.45rem 1rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: 'white',
                          fontWeight: '800', fontSize: '0.78rem', cursor: histPage * histPageSize >= histTotalCount ? 'not-allowed' : 'pointer', opacity: histPage * histPageSize >= histTotalCount ? 0.5 : 1
                        }}
                      >
                        Siguiente →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>
        );
      })()}

      {/* ADJUSTMENT MODAL */}
      {showAdjustmentModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: '90%', maxWidth: '500px', padding: '2rem', backgroundColor: 'white', borderRadius: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
              <h3 style={{ margin: 0, fontWeight: '900' }}>Ajustar Inventario Manual</h3>
              <button onClick={() => setShowAdjustmentModal(false)} style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSaveAdjustment} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {!adjustmentForm.stock_id ? (
                <>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Bodega</label>
                    <select
                      required
                      value={adjustmentForm.warehouse_id}
                      onChange={e => setAdjustmentForm({ ...adjustmentForm, warehouse_id: e.target.value })}
                      style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                    >
                      <option value="">Seleccionar...</option>
                      {warehouses.map(w => <option key={w.id} value={w.id}>{w.nombre_bodega}</option>)}
                    </select>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', margin: 0 }}>Referencia / Producto</label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.72rem', fontWeight: '700', color: '#80082E', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={showAllMasterProducts}
                          onChange={e => setShowAllMasterProducts(e.target.checked)}
                          style={{ accentColor: '#80082E', cursor: 'pointer' }}
                        />
                        <span>Ver todo el maestro</span>
                      </label>
                    </div>
                    <select
                      required
                      value={adjustmentForm.product_id}
                      onChange={e => setAdjustmentForm({ ...adjustmentForm, product_id: e.target.value })}
                      style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                    >
                      <option value="">Seleccionar...</option>
                      {displayProducts.map(p => <option key={p.id} value={p.id}>{p.nombre_producto} ({p.codigo_referencia})</option>)}
                    </select>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Color</label>
                      <select
                        value={adjustmentForm.color_id}
                        onChange={e => setAdjustmentForm({ ...adjustmentForm, color_id: e.target.value, fabric_id: '' })}
                        style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                      >
                        <option value="">Ninguno</option>
                        {colors.map(c => <option key={c.id} value={c.id}>{c.nombre_color}</option>)}
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Talla</label>
                      <select
                        required
                        value={adjustmentForm.size_id}
                        onChange={e => setAdjustmentForm({ ...adjustmentForm, size_id: e.target.value })}
                        style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                      >
                        <option value="">Seleccionar...</option>
                        {sizes.map(s => <option key={s.id} value={s.id}>{s.codigo_talla}</option>)}
                      </select>
                    </div>
                  </div>
                </>
              ) : (
                <div style={{ padding: '0.75rem', backgroundColor: '#f8fafc', borderRadius: '8px', fontSize: '0.85rem' }}>
                  <strong>Ajustando SKU:</strong> {products.find(p => p.id === adjustmentForm.product_id)?.nombre_producto} | {colors.find(c => c.id === adjustmentForm.color_id)?.nombre_color || '—'} | {sizes.find(s => s.id === adjustmentForm.size_id)?.codigo_talla}
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Tipo Ajuste</label>
                <select
                  value={adjustmentForm.type}
                  onChange={e => setAdjustmentForm({ ...adjustmentForm, type: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                >
                  <option value="Ajuste positivo">Ingreso (Ajuste positivo)</option>
                  <option value="Ajuste negativo">Salida (Ajuste negativo)</option>
                  <option value="Baja por deterioro">Baja por deterioro</option>
                  <option value="Corrección de inventario">Corrección de saldo</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Cantidad (prendas)</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={adjustmentForm.cantidad}
                  onChange={e => setAdjustmentForm({ ...adjustmentForm, cantidad: Number(e.target.value) })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '0.4rem' }}>Observaciones</label>
                <input
                  type="text"
                  required
                  placeholder="Detalle el motivo del ajuste"
                  value={adjustmentForm.observaciones}
                  onChange={e => setAdjustmentForm({ ...adjustmentForm, observaciones: e.target.value })}
                  style={{ width: '100%', padding: '0.625rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.875rem' }}
                />
              </div>

              <button type="submit" disabled={savingAdjustment} className="btn btn-primary" style={{ width: '100%', marginTop: '0.5rem' }}>
                {savingAdjustment ? <Loader2 size={16} className="animate-spin" /> : 'Confirmar Ajuste'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TRANSFER MODAL CON PISTOLA LECTORA HIGH-SPEED UX */}
      {showTransferModal && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15,23,42,0.75)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: '1rem' }}>
          <div className="card" style={{ width: '95%', maxWidth: '850px', backgroundColor: 'white', borderRadius: '20px', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '90vh', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)' }}>
            
            {/* Header */}
            <div style={{ padding: '1.25rem 1.75rem', backgroundColor: '#0f172a', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ backgroundColor: '#6366f1', padding: '0.5rem', borderRadius: '10px', color: 'white' }}>
                  <Barcode size={22} />
                </div>
                <div>
                  <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#818cf8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    MODO PISTOLA LECTORA / INTER-BODEGA
                  </span>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '950' }}>Nueva Transferencia Inter-Bodega</h3>
                </div>
              </div>
              <button onClick={() => setShowTransferModal(false)} style={{ border: 'none', backgroundColor: 'rgba(255,255,255,0.1)', color: 'white', padding: '0.4rem', borderRadius: '8px', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            
            <form onSubmit={handleSaveTransfer} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', padding: '1.5rem', overflowY: 'auto', flex: 1 }}>
              
              {/* Origin & Destination Warehouse Selectors */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.35rem' }}>
                    📍 Bodega Origen (Despacho)
                  </label>
                  <select
                    required
                    value={transferForm.warehouse_orig_id}
                    onChange={e => setTransferForm({ ...transferForm, warehouse_orig_id: e.target.value })}
                    style={{ width: '100%', padding: '0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.88rem', fontWeight: '800' }}
                  >
                    <option value="">Seleccionar Origen...</option>
                    {warehouses.map(w => <option key={w.id} value={w.id}>{w.nombre_bodega}</option>)}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.35rem' }}>
                    🎯 Bodega Destino (Recepción)
                  </label>
                  <select
                    required
                    value={transferForm.warehouse_dest_id}
                    onChange={e => setTransferForm({ ...transferForm, warehouse_dest_id: e.target.value })}
                    style={{ width: '100%', padding: '0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.88rem', fontWeight: '800' }}
                  >
                    <option value="">Seleccionar Destino...</option>
                    {warehouses.map(w => <option key={w.id} value={w.id}>{w.nombre_bodega}</option>)}
                  </select>
                </div>
              </div>

              {/* High-Speed Barcode Gun Scanner Input Bar */}
              <div style={{ backgroundColor: '#1e293b', padding: '1rem', borderRadius: '14px', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <Barcode size={22} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#818cf8' }} />
                  <input
                    type="text"
                    placeholder="🔍 ESCANEAR CÓDIGO DE BARRAS / SKU (Pistola Lectora USB/Bluetooth)..."
                    autoFocus
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const inputVal = (e.currentTarget.value || '').trim();
                        if (!inputVal) return;
                        if (!transferForm.warehouse_orig_id) {
                          alert('Por favor selecciona primero la Bodega Origen.');
                          return;
                        }

                        const codeClean = inputVal.toUpperCase();
                        e.currentTarget.value = '';

                        // Helper to extract category name cleanly (e.g. "Body Lilo Premium Azul" -> "Body Lilo")
                        const extractCategory = (garmentObj: any, prodObj: any) => {
                          if (prodObj?.categories?.categoria) return prodObj.categories.categoria;
                          if (prodObj?.category_id) {
                            const f = categories.find(c => c.id === prodObj.category_id);
                            if (f?.categoria) return f.categoria;
                          }
                          if (prodObj?.categoria) return prodObj.categoria;

                          const fullText = `${prodObj?.nombre_producto || ''} ${garmentObj?.reference_name || ''}`.trim().toLowerCase();
                          if (fullText && categories.length > 0) {
                            const sorted = [...categories].sort((a, b) => (b.categoria?.length || 0) - (a.categoria?.length || 0));
                            const m = sorted.find(c => c.categoria && fullText.includes(c.categoria.toLowerCase()));
                            if (m?.categoria) return m.categoria;
                          }

                          const raw = prodObj?.nombre_producto || garmentObj?.reference_name || 'Prenda';
                          const cleaned = raw.replace(/\s+(premium|azul|verde|negro|blanco|rojo|cafe|café|camel|rosado|gris|amarillo|lila|beige|sm|s\/m|lxl|l\/xl|s|m|l|xl|unica|u)\b/gi, '').trim();
                          return cleaned || raw;
                        };

                        // 1. Strictly look up 1-to-1 barcode sticker in `individual_garments` database
                        const { data: garment } = await supabase
                          .from('individual_garments')
                          .select('*')
                          .eq('barcode', codeClean)
                          .maybeSingle();

                        if (garment) {
                          // Check if this exact barcode sticker has already been scanned in this transfer
                          const alreadyScanned = transferForm.items.some(i => i.barcodes && i.barcodes.includes(codeClean));
                          if (alreadyScanned) {
                            alert(`ℹ️ La prenda única con ID / Código de Barras ${codeClean} ya fue agregada al traslado.`);
                            return;
                          }

                          // Resolve product_id if null by checking reference_name against products master
                          let resolvedProductId = garment.product_id;
                          let matchedProd = resolvedProductId ? products.find(p => p.id === resolvedProductId) : null;

                          if (!matchedProd && garment.reference_name) {
                            const refClean = garment.reference_name.trim().toUpperCase();
                            matchedProd = products.find(p =>
                              (p.codigo_referencia && p.codigo_referencia.trim().toUpperCase() === refClean) ||
                              (p.nombre_producto && p.nombre_producto.trim().toUpperCase() === refClean)
                            );
                            if (matchedProd) {
                              resolvedProductId = matchedProd.id;
                            }
                          }

                          // Strict Category resolution (e.g., "Body Lilo")
                          const resolvedCategory = extractCategory(garment, matchedProd);

                          // Resolve color_id and size_id if available to preserve stock integrity
                          let resolvedColorId = garment.color_id || colors[0]?.id || null;
                          let resolvedSizeId = garment.size_id || sizes[0]?.id || null;

                          // Group strictly by Category
                          const existingIdx = transferForm.items.findIndex(i =>
                            (i.categoryLabel || i.nameLabel || '').trim().toLowerCase() === resolvedCategory.trim().toLowerCase()
                          );

                          if (existingIdx >= 0) {
                            const items = [...transferForm.items];
                            items[existingIdx].cantidad += 1;
                            items[existingIdx].barcodes = [...(items[existingIdx].barcodes || []), codeClean];
                            if (!items[existingIdx].subItems) items[existingIdx].subItems = [];
                            items[existingIdx].subItems.push({
                              garment_id: garment.id,
                              barcode: codeClean,
                              product_id: resolvedProductId || matchedProd?.id || null,
                              color_id: resolvedColorId,
                              size_id: resolvedSizeId
                            });
                            setTransferForm({ ...transferForm, items });
                          } else {
                            const items = [{
                              product_id: resolvedProductId || matchedProd?.id || products[0]?.id || null,
                              color_id: resolvedColorId,
                              size_id: resolvedSizeId,
                              cantidad: 1,
                              barcodes: [codeClean],
                              codeLabel: codeClean,
                              categoryLabel: resolvedCategory,
                              nameLabel: resolvedCategory,
                              subItems: [{
                                garment_id: garment.id,
                                barcode: codeClean,
                                product_id: resolvedProductId || matchedProd?.id || null,
                                color_id: resolvedColorId,
                                size_id: resolvedSizeId
                              }]
                            }, ...transferForm.items];
                            setTransferForm({ ...transferForm, items });
                          }
                          return;
                        }

                        // 2. If not found in individual_garments, check products catalog by SKU / barcode reference
                        const { data: prod } = await supabase
                          .from('products')
                          .select('*, categories(*)')
                          .or(`codigo_referencia.ilike.${codeClean},nombre_producto.ilike.%${codeClean}%`)
                          .limit(1)
                          .maybeSingle();
                        
                        if (prod) {
                          const resolvedCategory = extractCategory(null, prod);

                          const existingIdx = transferForm.items.findIndex(i =>
                            (i.categoryLabel || i.nameLabel || '').trim().toLowerCase() === resolvedCategory.trim().toLowerCase()
                          );

                          if (existingIdx >= 0) {
                            const items = [...transferForm.items];
                            items[existingIdx].cantidad += 1;
                            if (!items[existingIdx].barcodes) items[existingIdx].barcodes = [];
                            items[existingIdx].barcodes.push(codeClean);
                            setTransferForm({ ...transferForm, items });
                          } else {
                            const items = [{
                              product_id: prod.id,
                              color_id: colors[0]?.id || null,
                              size_id: sizes[0]?.id || null,
                              cantidad: 1,
                              barcodes: [codeClean],
                              codeLabel: codeClean,
                              categoryLabel: resolvedCategory,
                              nameLabel: resolvedCategory
                            }, ...transferForm.items];
                            setTransferForm({ ...transferForm, items });
                          }
                          return;
                        }

                        alert(`⚠️ Código de Barras ID Único no encontrado: ${codeClean}`);
                      }
                    }}
                    style={{
                      width: '100%', padding: '0.75rem 1rem 0.75rem 3.2rem', borderRadius: '10px',
                      border: '2px solid #6366f1', backgroundColor: '#0f172a', color: 'white',
                      fontSize: '0.92rem', fontWeight: '800', letterSpacing: '0.04em'
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const firstCat = categories[0]?.categoria || products[0]?.nombre_producto || 'Categoría General';
                    const matchedProd = products.find(p => p.categories?.categoria === firstCat || p.nombre_producto === firstCat) || products[0];
                    setTransferForm({
                      ...transferForm,
                      items: [{
                        product_id: matchedProd?.id || '',
                        color_id: colors[0]?.id || null,
                        size_id: sizes[0]?.id || null,
                        cantidad: 1,
                        categoryLabel: firstCat,
                        nameLabel: firstCat,
                        barcodes: []
                      }, ...transferForm.items]
                    });
                  }}
                  style={{ padding: '0.75rem 1.25rem', backgroundColor: '#4338ca', color: 'white', border: 'none', borderRadius: '10px', fontWeight: '900', fontSize: '0.82rem', cursor: 'pointer', whiteSpace: 'nowrap' }}
                >
                  + Manual
                </button>
              </div>

              {/* Items List Table */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1, minHeight: '180px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: '900', color: '#0f172a' }}>
                    PRENDAS PISTOLEADAS / SELECCIONADAS ({transferForm.items.reduce((s, i) => s + (i.cantidad || 0), 0)} UNIDADES)
                  </span>
                </div>

                {transferForm.items.length === 0 ? (
                  <div style={{ border: '2px dashed #cbd5e1', borderRadius: '12px', padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                    <Barcode size={36} style={{ opacity: 0.3, marginBottom: '0.5rem' }} />
                    <p style={{ margin: 0, fontWeight: '800', fontSize: '0.9rem', color: '#475569' }}>
                      Pistolea el código de barras de las prendas o presiona (+ Manual)
                    </p>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.75rem', color: '#94a3b8' }}>
                      Cada escaneo agrupará automáticamente por su categoría (ej: Body Lilo) incrementando la cantidad total sin mostrar color ni tallas.
                    </p>
                  </div>
                ) : (
                  <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden', overflowY: 'auto', maxHeight: '250px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                      <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontWeight: '800', color: '#475569' }}>
                        <tr>
                          <th style={{ padding: '0.75rem 1rem' }}>Categoría / Referencia</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Cantidad de Prendas</th>
                          <th style={{ padding: '0.75rem 1rem', textAlign: 'center', width: '80px' }}>Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transferForm.items.map((item, index) => {
                          return (
                            <tr key={index} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '0.65rem 1rem' }}>
                                {item.nameLabel ? (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                                    <span style={{ fontWeight: '900', color: '#0f172a', fontSize: '0.9rem' }}>
                                      {item.categoryLabel || item.nameLabel}
                                    </span>
                                    {item.barcodes && item.barcodes.length > 0 && (
                                      <span style={{ fontSize: '0.7rem', color: '#6366f1', fontWeight: '700' }}>
                                        {item.barcodes.length} {item.barcodes.length === 1 ? 'prenda escaneada' : 'prendas escaneadas'}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <select
                                    required
                                    value={item.categoryLabel || item.product_id || ''}
                                    onChange={e => {
                                      const selVal = e.target.value;
                                      const items = [...transferForm.items];
                                      const selCat = categories.find(c => c.id === selVal || c.categoria === selVal);
                                      const selProd = products.find(p => p.id === selVal);
                                      const catName = selCat?.categoria || selProd?.categories?.categoria || selProd?.categoria || selProd?.nombre_producto || selVal;
                                      items[index].product_id = selProd?.id || null;
                                      items[index].categoryLabel = catName;
                                      items[index].nameLabel = catName;
                                      setTransferForm({ ...transferForm, items });
                                    }}
                                    style={{ width: '100%', padding: '0.5rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontWeight: '800' }}
                                  >
                                    <option value="">Seleccionar Categoría / Referencia...</option>
                                    {categories.map(c => (
                                      <option key={c.id} value={c.categoria}>{c.categoria}</option>
                                    ))}
                                    {products.filter(p => !categories.some(c => c.categoria === p.nombre_producto)).map(p => (
                                      <option key={p.id} value={p.id}>{p.nombre_producto}</option>
                                    ))}
                                  </select>
                                )}
                              </td>

                              <td style={{ padding: '0.65rem 1rem', textAlign: 'center' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const items = [...transferForm.items];
                                      items[index].cantidad = Math.max(1, items[index].cantidad - 1);
                                      setTransferForm({ ...transferForm, items });
                                    }}
                                    style={{ padding: '0.25rem 0.6rem', backgroundColor: '#fee2e2', color: '#dc2626', border: 'none', borderRadius: '6px', fontWeight: '900', cursor: 'pointer' }}
                                  >
                                    -
                                  </button>
                                  <input
                                    type="number"
                                    min="1"
                                    required
                                    value={item.cantidad}
                                    onChange={e => {
                                      const items = [...transferForm.items];
                                      items[index].cantidad = Math.max(1, Number(e.target.value));
                                      setTransferForm({ ...transferForm, items });
                                    }}
                                    style={{ width: '60px', padding: '0.4rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '900', textAlign: 'center' }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const items = [...transferForm.items];
                                      items[index].cantidad += 1;
                                      setTransferForm({ ...transferForm, items });
                                    }}
                                    style={{ padding: '0.25rem 0.6rem', backgroundColor: '#e0e7ff', color: '#4338ca', border: 'none', borderRadius: '6px', fontWeight: '900', cursor: 'pointer' }}
                                  >
                                    +
                                  </button>
                                </div>
                              </td>

                              <td style={{ padding: '0.65rem 1rem', textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const items = transferForm.items.filter((_, i) => i !== index);
                                    setTransferForm({ ...transferForm, items });
                                  }}
                                  style={{ border: 'none', backgroundColor: '#fef2f2', color: '#ef4444', padding: '0.4rem 0.6rem', borderRadius: '8px', cursor: 'pointer' }}
                                  title="Eliminar"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.3rem' }}>
                  Observaciones / Motivo del Traslado
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Reabastecimiento urgente de tienda o despacho entre bodegas..."
                  value={transferForm.observaciones}
                  onChange={e => setTransferForm({ ...transferForm, observaciones: e.target.value })}
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  style={{ padding: '0.75rem 1.5rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.82rem', fontWeight: '800', cursor: 'pointer' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingTransfer || transferForm.items.length === 0}
                  className="btn btn-primary"
                  style={{ padding: '0.75rem 1.75rem', fontWeight: '950', fontSize: '0.9rem', borderRadius: '10px', backgroundColor: '#6366f1', display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  {savingTransfer ? <Loader2 size={16} className="animate-spin" /> : '🚀 Confirmar y Despachar Traslado'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* 🚨 MODAL REVERSIÓN A CALIDAD PARA SUPERADMINISTRADOR */}
      {showRevertModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ backgroundColor: 'white', borderRadius: '16px', maxWidth: '620px', width: '100%', padding: '1.75rem', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', display: 'flex', flexDirection: 'column', gap: '1.25rem', border: '2px solid #dc2626' }}>
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <span style={{ fontSize: '0.65rem', fontWeight: 950, color: '#dc2626', backgroundColor: '#fef2f2', border: '1px solid #fca5a5', padding: '0.15rem 0.6rem', borderRadius: '20px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  🚨 EXCLUSIVO SUPERADMINISTRADOR
                </span>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 950, color: '#0f172a', margin: '0.35rem 0 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <RefreshCw className="animate-spin-slow" size={20} color="#dc2626" />
                  Revertir Ingreso de Inventario a Calidad
                </h3>
                <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '0.2rem 0 0' }}>
                  Descuenta automáticamente del inventario físico y Kardex las prendas ingresadas por error y regresa la orden al módulo de Calidad para su corrección.
                </p>
              </div>
              <button onClick={() => setShowRevertModal(false)} style={{ border: 'none', background: 'none', fontSize: '1.25rem', color: '#94a3b8', cursor: 'pointer' }}>✕</button>
            </div>

            <form onSubmit={handleExecuteInventoryRevert} style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '800', color: '#0f172a', marginBottom: '0.4rem' }}>
                  1. Selecciona la Orden / Inspección a Revertir:
                </label>
                <select
                  required
                  value={selectedInspectionId}
                  onChange={e => setSelectedInspectionId(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem', fontWeight: '700', backgroundColor: '#f8fafc', color: '#0f172a' }}
                >
                  <option value="">-- Seleccionar Orden o Inspección reciente --</option>
                  {recentApprovedInspections.map(ins => {
                    const code = ins.sewing_orders?.confeccion_code || (ins.orders?.consecutive ? `OC-${ins.orders.consecutive.toString().padStart(4, '0')}` : 'Sin código');
                    const prodName = ins.sewing_orders?.products?.nombre_producto || ins.sewing_orders?.products?.codigo_referencia || '';
                    const dateStr = new Date(ins.created_at).toLocaleDateString('es-CO');
                    return (
                      <option key={ins.id} value={ins.id}>
                        {code} — {prodName} ({ins.status} | Etapa {ins.current_stage || 4} | {dateStr})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '800', color: '#0f172a', marginBottom: '0.4rem' }}>
                  2. Etapa de Destino en Calidad:
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                  {[
                    { stage: 1, title: 'Etapa 1: Recepción', desc: 'Revisión desde cero' },
                    { stage: 2, title: 'Etapa 2: Reproceso', desc: 'Arreglos de prendas' },
                    { stage: 3, title: 'Etapa 3: Empaque', desc: 'Empaque y etiquetas' },
                  ].map(s => (
                    <button
                      key={s.stage}
                      type="button"
                      onClick={() => setTargetStage(s.stage)}
                      style={{
                        padding: '0.65rem 0.5rem',
                        borderRadius: '8px',
                        border: `2px solid ${targetStage === s.stage ? '#dc2626' : '#cbd5e1'}`,
                        backgroundColor: targetStage === s.stage ? '#fef2f2' : 'white',
                        color: targetStage === s.stage ? '#991b1b' : '#334155',
                        textAlign: 'center',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    >
                      <strong style={{ display: 'block', fontSize: '0.78rem' }}>{s.title}</strong>
                      <span style={{ fontSize: '0.68rem', color: '#64748b' }}>{s.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '800', color: '#0f172a', marginBottom: '0.4rem' }}>
                  3. Motivo de la Reversión (para Auditoría):
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Las cantidades ingresadas no coinciden con las empacadas reales..."
                  value={revertReason}
                  onChange={e => setRevertReason(e.target.value)}
                  style={{ width: '100%', padding: '0.65rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ backgroundColor: '#fff7ed', border: '1px solid #ffedd5', padding: '0.75rem 1rem', borderRadius: '8px', fontSize: '0.75rem', color: '#9a3412' }}>
                💡 <strong>Efecto Automático:</strong> El sistema calculará las prendas aprobadas de este lote, las descontará del stock disponible de la bodega correspondiente y registrará un movimiento de salida tipo <em>Reversión / Deshacer por SuperAdmin</em> en el Kardex.
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
                <button
                  type="button"
                  onClick={() => setShowRevertModal(false)}
                  disabled={executingRevert}
                  style={{ padding: '0.55rem 1.25rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={executingRevert || !selectedInspectionId}
                  style={{
                    padding: '0.55rem 1.5rem',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#dc2626',
                    color: 'white',
                    fontSize: '0.8rem',
                    fontWeight: '900',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    opacity: (!selectedInspectionId || executingRevert) ? 0.6 : 1
                  }}
                >
                  {executingRevert ? <Loader2 className="animate-spin" size={16} /> : '⚠️ Confirmar Reversión e Inventario'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* 🏷️ MODAL DETALLE DE UNIDADES ÚNICAS POR REFERENCIA */}
      {showUnitDetailModal && selectedStockItemForDetail && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1150, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ backgroundColor: 'white', borderRadius: '16px', maxWidth: '750px', width: '100%', maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
            
            {/* Modal Header */}
            <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1.5px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '0.68rem', fontWeight: 900, color: '#4338ca', backgroundColor: '#eef2ff', padding: '0.15rem 0.6rem', borderRadius: '20px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  🏷️ DETALLE DE PRENDAS ÚNICAS
                </span>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 950, color: '#0f172a', margin: '0.25rem 0 0' }}>
                  {selectedStockItemForDetail.products?.codigo_referencia || '—'} — {selectedStockItemForDetail.products?.nombre_producto || '—'}
                </h3>
                <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0.1rem 0 0' }}>
                  Color: <strong>{selectedStockItemForDetail.colors?.nombre_color || '—'}</strong> | Talla: <strong>{selectedStockItemForDetail.sizes?.codigo_talla || '—'}</strong> | Bodega: <strong>{selectedStockItemForDetail.warehouses?.nombre_bodega || '—'}</strong> ({unitGarments.length} unidades registradas)
                </p>
              </div>
              <button onClick={() => setShowUnitDetailModal(false)} style={{ border: 'none', background: 'none', fontSize: '1.25rem', color: '#94a3b8', cursor: 'pointer' }}>✕</button>
            </div>

            {/* Modal Content / Table */}
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', flex: 1, backgroundColor: '#f8fafc' }}>
              {loadingUnits ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                  <Loader2 size={24} className="animate-spin" />
                  <span>Cargando unidades físicas e identificadores únicos...</span>
                </div>
              ) : unitGarments.length === 0 ? (
                <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                  <Package size={36} style={{ opacity: 0.4, marginBottom: '0.5rem' }} />
                  <p style={{ margin: 0, fontWeight: 700 }}>No se encontraron prendas físicas unitarias con ID único para esta combinación.</p>
                  <p style={{ fontSize: '0.75rem', color: '#94a3b8', margin: '0.2rem 0 0' }}>Las prendas de producción reciente generarán automáticamente su código numérico único de 10 dígitos al aprobar inspección en Calidad.</p>
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e2e8f0', textAlign: 'left', backgroundColor: '#edf2f7' }}>
                      <th style={{ padding: '0.6rem 1rem', fontWeight: 800, color: '#475569' }}>ID Único (Código de Barras)</th>
                      <th style={{ padding: '0.6rem 1rem', fontWeight: 800, color: '#475569' }}>Orden de Ingreso</th>
                      <th style={{ padding: '0.6rem 1rem', fontWeight: 800, color: '#475569' }}>Estado</th>
                      <th style={{ padding: '0.6rem 1rem', fontWeight: 800, color: '#475569' }}>Ubicación / Origen</th>
                      <th style={{ padding: '0.6rem 1rem', fontWeight: 800, color: '#475569' }}>Fecha Registro</th>
                      {isSuperAdmin && (
                        <th style={{ padding: '0.6rem 1rem', fontWeight: 800, color: '#dc2626', textAlign: 'right' }}>Acciones (SuperAdmin)</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {unitGarments.map((g: any) => {
                      const isHist = g.is_historical;
                      const qualityCode = g.quality_inspections?.sewing_orders?.confeccion_code ||
                        g.quality_inspections?.orders?.internal_code ||
                        (g.quality_inspections?.orders?.consecutive ? `OC-${g.quality_inspections.orders.consecutive.toString().padStart(4, '0')}` : null);
                      
                      const docLabel = isHist
                        ? (g.historical_doc || 'Inventario Histórico')
                        : (qualityCode || g.notes || 'Carga Inicial');

                      const badgeBg = isHist ? '#eff6ff' : qualityCode ? '#fdf2f4' : '#f8fafc';
                      const badgeColor = isHist ? '#1e40af' : qualityCode ? '#80082E' : '#475569';
                      const badgeBorder = isHist ? '#bfdbfe' : qualityCode ? '#fecdd3' : '#cbd5e1';

                      return (
                        <tr key={g.id} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: 'white' }}>
                          <td style={{ padding: '0.65rem 1rem', fontWeight: 950, fontFamily: 'monospace', fontSize: '0.9rem', color: '#0f172a' }}>
                            <span style={{ backgroundColor: '#f1f5f9', padding: '0.2rem 0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}>
                              {g.barcode}
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 1rem' }}>
                            <span style={{ fontWeight: 900, color: badgeColor, backgroundColor: badgeBg, padding: '0.2rem 0.65rem', borderRadius: '6px', fontSize: '0.78rem', border: `1px solid ${badgeBorder}` }}>
                              📦 {docLabel}
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 1rem' }}>
                            <span style={{
                              padding: '0.2rem 0.55rem',
                              borderRadius: '12px',
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              backgroundColor: g.status === 'Aprobada' || g.status === 'Disponible' ? '#d1fae5' : g.status === 'Vendido' ? '#dbeafe' : '#fee2e2',
                              color: g.status === 'Aprobada' || g.status === 'Disponible' ? '#065f46' : g.status === 'Vendido' ? '#1e40af' : '#991b1b'
                            }}>
                              {g.status || 'Disponible'}
                            </span>
                          </td>
                          <td style={{ padding: '0.65rem 1rem', color: '#475569', fontWeight: 700 }}>
                            {warehouses.find(w => w.id === g.warehouse_id)?.nombre_bodega || selectedStockItemForDetail.warehouses?.nombre_bodega || 'Bodega Principal'}
                          </td>
                          <td style={{ padding: '0.65rem 1rem', color: '#64748b', fontSize: '0.75rem' }}>
                            {new Date(g.created_at).toLocaleDateString('es-CO')}
                          </td>
                          {isSuperAdmin && (
                            <td style={{ padding: '0.65rem 1rem', textAlign: 'right' }}>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!confirm(`⚠️ ACCIÓN SUPERADMINISTRADOR:\n\n¿Estás seguro de eliminar la prenda ${g.barcode}?\n\n• Se eliminará la unidad física.\n• Se descontará 1 unidad del stock de la bodega.\n• Se revertirá el saldo y registrará la salida en el Kardex.`)) return;

                                  try {
                                    // 1. Eliminar prenda individual
                                    const { error: delErr } = await supabase.from('individual_garments').delete().eq('id', g.id);
                                    if (delErr) throw delErr;

                                    // 2. Descontar del stock consolidado
                                    if (selectedStockItemForDetail?.id) {
                                      const newQty = Math.max(0, (selectedStockItemForDetail.cantidad_disponible || 1) - 1);
                                      await supabase.from('finished_goods_stock')
                                        .update({ cantidad_disponible: newQty, updated_at: new Date().toISOString() })
                                        .eq('id', selectedStockItemForDetail.id);

                                      // 3. Registrar Kardex de Reversión
                                      await supabase.from('finished_goods_kardex').insert({
                                        product_id: selectedStockItemForDetail.product_id,
                                        color_id: selectedStockItemForDetail.color_id || null,
                                        fabric_id: selectedStockItemForDetail.fabric_id || null,
                                        size_id: selectedStockItemForDetail.size_id,
                                        tipo_movimiento: 'Eliminación Histórica (SuperAdmin)',
                                        cantidad: 1,
                                        stock_anterior: selectedStockItemForDetail.cantidad_disponible,
                                        stock_nuevo: newQty,
                                        warehouse_dest_id: selectedStockItemForDetail.warehouse_id,
                                        documento_origen: g.historical_doc || 'Reversión SuperAdmin',
                                        usuario_email: user?.email || 'SuperAdmin',
                                        observaciones: `Eliminación individual de prenda código ${g.barcode}`
                                      });
                                    }

                                    alert(`✅ Prenda ${g.barcode} eliminada e inventario revertido correctamente.`);
                                    setUnitGarments(prev => prev.filter(item => item.id !== g.id));
                                    await fetchStock();
                                    await fetchKardex();
                                  } catch (err: any) {
                                    alert('Error al eliminar prenda: ' + err.message);
                                  }
                                }}
                                style={{
                                  padding: '0.25rem 0.55rem',
                                  borderRadius: '6px',
                                  fontSize: '0.72rem',
                                  fontWeight: '800',
                                  backgroundColor: '#fee2e2',
                                  color: '#dc2626',
                                  border: '1px solid #fca5a5',
                                  cursor: 'pointer'
                                }}
                              >
                                🗑️ Eliminar y Reversar
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '1rem 1.5rem', borderTop: '1.5px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                💡 Cada prenda física posee su propio número de 10 dígitos escaneable mediante lector láser o 2D.
              </span>
              <button
                type="button"
                onClick={() => setShowUnitDetailModal(false)}
                style={{ fontSize: '0.8rem', padding: '0.5rem 1.25rem', border: '1.5px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', backgroundColor: 'white', fontWeight: 700 }}
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 🏷️ MODAL PARA IMPRIMIR ETIQUETAS DE INVENTARIO HISTÓRICO */}
      {showHistLabelsModal && histSuccessGarments.length > 0 && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.85)', zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', backdropFilter: 'blur(8px)' }}>
          <div style={{ backgroundColor: 'white', borderRadius: '20px', maxWidth: '780px', width: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden' }}>
            
            {/* Modal Header */}
            <div style={{ padding: '1.25rem 2rem', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <div>
                <span style={{ fontSize: '0.65rem', fontWeight: '800', opacity: 0.9, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Proceso Exitoso</span>
                <h3 style={{ fontSize: '1.2rem', fontWeight: '950', color: 'white', margin: '0.15rem 0 0' }}>🏷️ Imprimir Etiquetas de Lote Histórico</h3>
              </div>
              <button type="button" onClick={() => setShowHistLabelsModal(false)} style={{ border: 'none', background: 'rgba(255,255,255,0.2)', fontSize: '1rem', color: 'white', cursor: 'pointer', borderRadius: '8px', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>✕</button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '2rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1.5rem', backgroundColor: '#f8fafc' }}>
              <div style={{ padding: '1rem 1.25rem', backgroundColor: '#ecfdf5', borderRadius: '12px', border: '1px solid #a7f3d0', color: '#065f46', fontSize: '0.8rem', fontWeight: '700' }}>
                ✓ Se han cargado exitosamente {histSuccessGarments.length} prendas. A continuación puedes previsualizar y generar los archivos de impresión.
              </div>

              {/* Grid of Garments and canvas generator */}
              <div style={{ display: 'none' }}>
                {histSuccessGarments.map((g: any) => (
                  <div key={g.barcode} id={`hist-barcode-container-${g.barcode}`}>
                    <BarcodeCanvas text={g.barcode} type={stickerConfig.barcodeType || 'code128'} height={stickerConfig.barcodeHeight || 55} garmentId={g.barcode} />
                  </div>
                ))}
              </div>

              {/* Table of new barcodes */}
              <div style={{ backgroundColor: 'white', borderRadius: '16px', border: '1.5px solid #e2e8f0', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1.5px solid #cbd5e1' }}>
                      <th style={{ padding: '0.75rem 1.25rem', fontWeight: '900', color: '#475569' }}>Código Único</th>
                      <th style={{ padding: '0.75rem 1.25rem', fontWeight: '900', color: '#475569' }}>Producto</th>
                      <th style={{ padding: '0.75rem 1.25rem', fontWeight: '900', color: '#475569' }}>Color</th>
                      <th style={{ padding: '0.75rem 1.25rem', fontWeight: '900', color: '#475569', textAlign: 'center' }}>Talla</th>
                    </tr>
                  </thead>
                  <tbody>
                    {histSuccessGarments.map((g: any) => (
                      <tr key={g.barcode} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '0.6rem 1.25rem', fontWeight: '950', fontFamily: 'monospace', color: '#0f172a' }}>{g.barcode}</td>
                        <td style={{ padding: '0.6rem 1.25rem', fontWeight: '750', color: '#334155' }}>{g.reference_name}</td>
                        <td style={{ padding: '0.6rem 1.25rem', color: '#475569' }}>{g.color_name}</td>
                        <td style={{ padding: '0.6rem 1.25rem', fontWeight: '850', textAlign: 'center' }}>
                          <span style={{ backgroundColor: '#f1f5f9', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>{g.size_code}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Footer / print triggers */}
            <div style={{ padding: '1.25rem 2rem', borderTop: '1.5px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f1f5f9' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569' }}>Barras:</span>
                <select
                  value={stickerConfig.barcodeType || 'code128'}
                  onChange={e => setStickerConfig({ ...stickerConfig, barcodeType: e.target.value })}
                  style={{ padding: '0.4rem 0.75rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.75rem', fontWeight: '700', backgroundColor: 'white' }}
                >
                  <option value="code128">CODE 128 — Universal</option>
                  <option value="code39">CODE 39 — Alfanumérico</option>
                  <option value="qr">QR 2D</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem' }}>
                <button
                  type="button"
                  onClick={() => setShowHistLabelsModal(false)}
                  style={{ padding: '0.6rem 1.5rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', backgroundColor: 'white', fontSize: '0.8rem', fontWeight: '800', cursor: 'pointer' }}
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={handlePrintHistLabels}
                  style={{ padding: '0.6rem 1.75rem', borderRadius: '8px', border: 'none', backgroundColor: '#10b981', color: 'white', fontSize: '0.8rem', fontWeight: '900', cursor: 'pointer', boxShadow: '0 4px 6px -1px rgba(16, 185, 129, 0.2)' }}
                >
                  🖨️ Generar PDF e Imprimir
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* 🏬 MODAL LISTADO DE CONTENIDO POR BODEGA (PAGINACIÓN 20 EN 20) */}
      {showWarehouseItemsModal && selectedWarehouseForModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1150, padding: '1rem' }}>
          <div className="card" style={{ width: '95%', maxWidth: '850px', backgroundColor: 'white', borderRadius: '20px', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '85vh', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)' }}>
            
            {/* Header */}
            <div style={{ padding: '1.25rem 1.75rem', backgroundColor: '#0f172a', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#818cf8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  INVENTARIO FÍSICO POR BODEGA
                </span>
                <h3 style={{ margin: '0.15rem 0 0 0', fontSize: '1.25rem', fontWeight: '950' }}>
                  🏬 {selectedWarehouseForModal.nombre_bodega} ({selectedWarehouseForModal.tipo || 'Bodega'})
                </h3>
              </div>
              <button onClick={() => setShowWarehouseItemsModal(false)} style={{ border: 'none', backgroundColor: 'rgba(255,255,255,0.1)', color: 'white', padding: '0.4rem', borderRadius: '8px', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            {/* Filter Search Bar */}
            <div style={{ padding: '1rem 1.5rem', backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={18} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="🔍 Buscar por código de barras / etiqueta de prenda, referencia, producto, color o talla..."
                  value={warehouseModalSearch}
                  onChange={e => {
                    setWarehouseModalSearch(e.target.value);
                    setWarehouseModalPage(1);
                  }}
                  style={{ width: '100%', padding: '0.6rem 2.8rem 0.6rem 2.8rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem' }}
                />
                {loadingWarehouseModalBarcode && (
                  <Loader2 size={16} className="animate-spin" style={{ position: 'absolute', right: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: '#6366f1' }} />
                )}
              </div>
            </div>

            {/* Resolved Garment Banner (when scanning/typing a barcode) */}
            {warehouseModalResolvedGarment && (
              <div style={{
                margin: '1rem 1.5rem 0',
                padding: '0.85rem 1.25rem',
                borderRadius: '12px',
                backgroundColor: isSameWarehouse({ warehouse_id: warehouseModalResolvedGarment.warehouse_id }, selectedWarehouseForModal) ? '#ecfdf5' : '#fef2f2',
                border: `1.5px solid ${isSameWarehouse({ warehouse_id: warehouseModalResolvedGarment.warehouse_id }, selectedWarehouseForModal) ? '#a7f3d0' : '#fca5a5'}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '1rem',
                flexWrap: 'wrap'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.92rem', fontWeight: '950', color: '#0f172a' }}>
                      🏷️ Prenda Escaneada: <code style={{ backgroundColor: 'rgba(0,0,0,0.06)', padding: '0.15rem 0.4rem', borderRadius: '4px' }}>{warehouseModalResolvedGarment.barcode}</code>
                    </span>
                    <span style={{ fontSize: '0.82rem', fontWeight: '800', color: '#4338ca' }}>
                      ({warehouseModalResolvedGarment.reference_name || 'Sin Referencia'})
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: '0.25rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <span>Color: <strong>{warehouseModalResolvedGarment.color_name || 'N/A'}</strong></span>
                    <span>Talla: <strong>{warehouseModalResolvedGarment.size_code || 'N/A'}</strong></span>
                    <span>Estado: <strong style={{ color: warehouseModalResolvedGarment.status === 'Vendido' ? '#dc2626' : '#059669' }}>{warehouseModalResolvedGarment.status || 'Aprobada'}</strong></span>
                  </div>
                </div>
                <div>
                  {isSameWarehouse({ warehouse_id: warehouseModalResolvedGarment.warehouse_id }, selectedWarehouseForModal) ? (
                    <span style={{ backgroundColor: '#10b981', color: 'white', padding: '0.35rem 0.75rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '900', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      ✅ Presente en esta Bodega
                    </span>
                  ) : (
                    <span style={{ backgroundColor: '#ef4444', color: 'white', padding: '0.35rem 0.75rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '900', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      ⚠️ Registrada en: {warehouseModalResolvedGarment.warehouses?.nombre_bodega || warehouseModalResolvedGarment.stores?.nombre || 'Otra ubicación'}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Content Table */}
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', flex: 1 }}>
              {(() => {
                const whItems = stock.filter(s => {
                  if (!isSameWarehouse(s, selectedWarehouseForModal)) return false;

                  if (warehouseModalResolvedGarment) {
                    const g = warehouseModalResolvedGarment;
                    const gRef = (g.reference_name || '').toLowerCase().trim();
                    const pRef = (s.products?.codigo_referencia || '').toLowerCase().trim();
                    const pName = (s.products?.nombre_producto || '').toLowerCase().trim();
                    
                    const matchesRef = gRef ? (pRef === gRef || pName === gRef || pRef.includes(gRef) || gRef.includes(pRef) || pName.includes(gRef) || gRef.includes(pName)) : true;
                    
                    const gColor = (g.color_name || '').toLowerCase().trim();
                    const sColor = (s.colors?.nombre_color || '').toLowerCase().trim();
                    const matchesColor = g.color_id ? s.color_id === g.color_id : (gColor ? (sColor === gColor || sColor.includes(gColor) || gColor.includes(sColor)) : true);

                    const gSize = (g.size_code || '').toLowerCase().trim();
                    const sSize = (s.sizes?.codigo_talla || '').toLowerCase().trim();
                    const matchesSize = g.size_id ? s.size_id === g.size_id : (gSize ? sSize === gSize : true);

                    return matchesRef && matchesColor && matchesSize;
                  }

                  if (!warehouseModalSearch.trim()) return true;

                  const search = warehouseModalSearch.toLowerCase().trim();
                  return (
                    (s.products?.nombre_producto || '').toLowerCase().includes(search) ||
                    (s.products?.codigo_referencia || '').toLowerCase().includes(search) ||
                    (s.colors?.nombre_color || '').toLowerCase().includes(search) ||
                    (s.sizes?.codigo_talla || '').toLowerCase().includes(search)
                  );
                });

                const pageSize = 20;
                const totalPages = Math.ceil(whItems.length / pageSize) || 1;
                const currentPageItems = whItems.slice((warehouseModalPage - 1) * pageSize, warehouseModalPage * pageSize);

                if (whItems.length === 0) {
                  return (
                    <div style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
                      <Package size={40} style={{ opacity: 0.4, marginBottom: '0.5rem' }} />
                      <p style={{ margin: 0, fontWeight: '800', color: '#475569' }}>
                        {warehouseModalResolvedGarment 
                          ? `La prenda escaneada (${warehouseModalResolvedGarment.barcode}) no tiene existencias registradas en ${selectedWarehouseForModal.nombre_bodega}.`
                          : 'No se encontraron prendas físicas con los criterios de búsqueda en esta bodega.'}
                      </p>
                    </div>
                  );
                }

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: '800', color: '#64748b' }}>
                      <span>Mostrando {currentPageItems.length} de {whItems.length} existencias encontradas</span>
                      <span>Página {warehouseModalPage} de {totalPages}</span>
                    </div>

                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                        <thead style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', fontWeight: '800', color: '#475569' }}>
                          <tr>
                            <th style={{ padding: '0.65rem 1rem' }}>Referencia / SKU</th>
                            <th style={{ padding: '0.65rem 1rem' }}>Producto</th>
                            <th style={{ padding: '0.65rem 1rem' }}>Color</th>
                            <th style={{ padding: '0.65rem 1rem', textAlign: 'center' }}>Talla</th>
                            <th style={{ padding: '0.65rem 1rem', textAlign: 'right' }}>Cantidad Disponible</th>
                            <th style={{ padding: '0.65rem 1rem', textAlign: 'center' }}>Prendas Físicas</th>
                          </tr>
                        </thead>
                        <tbody>
                          {currentPageItems.map(item => (
                            <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '0.65rem 1rem', fontWeight: '800', color: '#4338ca' }}>
                                {item.products?.codigo_referencia || '—'}
                              </td>
                              <td style={{ padding: '0.65rem 1rem', fontWeight: '800', color: '#0f172a' }}>
                                {item.products?.nombre_producto || '—'}
                              </td>
                              <td style={{ padding: '0.65rem 1rem', color: '#475569' }}>
                                {item.colors?.nombre_color || '—'}
                              </td>
                              <td style={{ padding: '0.65rem 1rem', textAlign: 'center', fontWeight: '900' }}>
                                <span style={{ backgroundColor: '#0f172a', color: 'white', padding: '0.15rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem' }}>
                                  {item.sizes?.codigo_talla || 'ST'}
                                </span>
                              </td>
                              <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: '950', fontSize: '0.95rem', color: '#059669' }}>
                                {item.cantidad_disponible} uds
                              </td>
                              <td style={{ padding: '0.65rem 1rem', textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => handleOpenUnitDetails(item)}
                                  style={{
                                    padding: '0.25rem 0.65rem',
                                    fontSize: '0.72rem',
                                    fontWeight: '800',
                                    backgroundColor: '#f1f5f9',
                                    color: '#334155',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: '6px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.3rem'
                                  }}
                                >
                                  <Eye size={12} /> Ver Códigos
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination Controls */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem' }}>
                      <button
                        disabled={warehouseModalPage <= 1}
                        onClick={() => setWarehouseModalPage(p => Math.max(1, p - 1))}
                        style={{ padding: '0.45rem 1rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', backgroundColor: 'white', fontWeight: '800', fontSize: '0.78rem', cursor: warehouseModalPage <= 1 ? 'not-allowed' : 'pointer', opacity: warehouseModalPage <= 1 ? 0.5 : 1 }}
                      >
                        ← Anterior (20)
                      </button>
                      <span style={{ fontSize: '0.8rem', fontWeight: '800', color: '#334155' }}>
                        Página {warehouseModalPage} de {totalPages}
                      </span>
                      <button
                        disabled={warehouseModalPage >= totalPages}
                        onClick={() => setWarehouseModalPage(p => Math.min(totalPages, p + 1))}
                        style={{ padding: '0.45rem 1rem', borderRadius: '8px', border: '1.5px solid #cbd5e1', backgroundColor: 'white', fontWeight: '800', fontSize: '0.78rem', cursor: warehouseModalPage >= totalPages ? 'not-allowed' : 'pointer', opacity: warehouseModalPage >= totalPages ? 0.5 : 1 }}
                      >
                        Siguiente (20) →
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Footer */}
            <div style={{ padding: '1rem 1.5rem', backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setShowWarehouseItemsModal(false)}
                style={{ padding: '0.55rem 1.5rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', backgroundColor: 'white', fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer' }}
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 📦 MODAL RECEPCIÓN Y CONCILIACIÓN DE TRASLADO CON PISTOLA LECTORA */}
      {showReceiveTransferModal && activeReceivingTransfer && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.8)', backdropFilter: 'blur(6px)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1200, padding: '1rem' }}>
          <div className="card" style={{ width: '95%', maxWidth: '880px', backgroundColor: 'white', borderRadius: '20px', overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '90vh', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)' }}>
            
            {/* Header */}
            <div style={{ padding: '1.25rem 1.75rem', backgroundColor: '#0f172a', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ backgroundColor: '#10b981', padding: '0.5rem', borderRadius: '10px', color: 'white' }}>
                  <Barcode size={22} />
                </div>
                <div>
                  <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#34d399', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    RECEPCIÓN DE TRASLADO EN TRÁNSITO — TR-{activeReceivingTransfer.consecutive || activeReceivingTransfer.id?.slice(0, 6)}
                  </span>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '950' }}>
                    De {activeReceivingTransfer.orig?.nombre_bodega} ➔ Hacia {activeReceivingTransfer.dest?.nombre_bodega}
                  </h3>
                </div>
              </div>
              <button onClick={() => setShowReceiveTransferModal(false)} style={{ border: 'none', backgroundColor: 'rgba(255,255,255,0.1)', color: 'white', padding: '0.4rem', borderRadius: '8px', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            {/* Scanner Input Area */}
            <div style={{ padding: '1.25rem 1.5rem', backgroundColor: '#1e293b', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Barcode size={22} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: '#34d399' }} />
                <input
                  type="text"
                  placeholder="🔍 ESCANEAR CÓDIGO DE BARRAS / ID ÚNICO DE PRENDA QUE LLEGA..."
                  autoFocus
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const codeInput = (e.currentTarget.value || '').trim().toUpperCase();
                      if (!codeInput) return;
                      e.currentTarget.value = '';

                      // 1. Check if barcode is already scanned
                      if (scannedReceivingBarcodes.has(codeInput)) {
                        alert(`ℹ️ El código ${codeInput} ya fue escaneado en este proceso de recepción.`);
                        return;
                      }

                      // 2. Lookup barcode in individual_garments to resolve item
                      const { data: garment } = await supabase
                        .from('individual_garments')
                        .select('*')
                        .eq('barcode', codeInput)
                        .maybeSingle();

                      let matchedItemId = null;
                      if (garment) {
                        const gRef = (garment.reference_name || '').trim().toUpperCase();
                        const matchedItem = activeReceivingTransfer.finished_goods_transfer_items?.find((ti: any) => {
                          const pRef = (ti.products?.codigo_referencia || '').trim().toUpperCase();
                          const pName = (ti.products?.nombre_producto || '').trim().toUpperCase();
                          
                          const matchesProduct = garment.product_id ? ti.product_id === garment.product_id : false;
                          const matchesRefName = gRef ? (pRef === gRef || pName === gRef || pRef.includes(gRef) || gRef.includes(pRef)) : false;
                          const matchesColor = garment.color_id ? ti.color_id === garment.color_id : true;
                          const matchesSize = garment.size_id ? ti.size_id === garment.size_id : true;

                          return (matchesProduct || matchesRefName) && matchesColor && matchesSize;
                        });
                        if (matchedItem) matchedItemId = matchedItem.id;
                      }

                      // 3. Fallback check by reference code or product name in transfer items
                      if (!matchedItemId) {
                        const matchedItem = activeReceivingTransfer.finished_goods_transfer_items?.find((ti: any) => {
                          const pRef = (ti.products?.codigo_referencia || '').trim().toUpperCase();
                          const pName = (ti.products?.nombre_producto || '').trim().toUpperCase();
                          return pRef === codeInput || pName === codeInput || pRef.includes(codeInput) || pName.includes(codeInput) || ti.barcodes?.includes(codeInput);
                        });
                        if (matchedItem) matchedItemId = matchedItem.id;
                      }

                      // 4. Fallback if single item in transfer
                      if (!matchedItemId && activeReceivingTransfer.finished_goods_transfer_items?.length === 1) {
                        matchedItemId = activeReceivingTransfer.finished_goods_transfer_items[0].id;
                      }

                      if (!matchedItemId) {
                        alert(`⚠️ El código escaneado (${codeInput}) no pertenece a ningún producto registrado en este despacho.`);
                        return;
                      }

                      const newBarcodes = new Set(scannedReceivingBarcodes);
                      newBarcodes.add(codeInput);
                      setScannedReceivingBarcodes(newBarcodes);

                      const newMap = { ...scannedReceivingItemsMap };
                      newMap[matchedItemId] = (newMap[matchedItemId] || 0) + 1;
                      setScannedReceivingItemsMap(newMap);
                    }
                  }}
                  style={{
                    width: '100%', padding: '0.75rem 1rem 0.75rem 3.2rem', borderRadius: '10px',
                    border: '2px solid #10b981', backgroundColor: '#0f172a', color: 'white',
                    fontSize: '0.92rem', fontWeight: '800', letterSpacing: '0.04em'
                  }}
                />
              </div>
            </div>

            {/* Reconciliation Comparison Table */}
            <div style={{ padding: '1.25rem 1.5rem', overflowY: 'auto', flex: 1, backgroundColor: '#f8fafc' }}>
              {(() => {
                const transferItems = activeReceivingTransfer.finished_goods_transfer_items || [];
                const totalDespachado = transferItems.reduce((s: number, i: any) => s + Number(i.cantidad || 0), 0);
                const totalLlegado = scannedReceivingBarcodes.size || Object.values(scannedReceivingItemsMap).reduce((s: number, v: number) => s + v, 0);
                const faltanteTotal = Math.max(0, totalDespachado - totalLlegado);

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                    
                    {/* Summary Cards */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
                      <div style={{ padding: '1rem', backgroundColor: 'white', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                        <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase' }}>DESPACHADO DESDE ORIGEN</span>
                        <h4 style={{ margin: '0.2rem 0 0 0', fontSize: '1.3rem', fontWeight: '950', color: '#0f172a' }}>{totalDespachado} uds</h4>
                      </div>

                      <div style={{ padding: '1rem', backgroundColor: '#ecfdf5', borderRadius: '12px', border: '1px solid #a7f3d0' }}>
                        <span style={{ fontSize: '0.68rem', fontWeight: '900', color: '#047857', textTransform: 'uppercase' }}>FÍSICAMENTE ESCANEADO / LLEGADO</span>
                        <h4 style={{ margin: '0.2rem 0 0 0', fontSize: '1.3rem', fontWeight: '950', color: '#059669' }}>{totalLlegado} uds</h4>
                      </div>

                      <div style={{ padding: '1rem', backgroundColor: faltanteTotal > 0 ? '#fef2f2' : '#f0f9ff', borderRadius: '12px', border: `1px solid ${faltanteTotal > 0 ? '#fca5a5' : '#bae6fd'}` }}>
                        <span style={{ fontSize: '0.68rem', fontWeight: '900', color: faltanteTotal > 0 ? '#dc2626' : '#0284c7', textTransform: 'uppercase' }}>
                          {faltanteTotal > 0 ? '⚠️ FALTANTES EN RECEPCIÓN' : '✅ RECEPCIÓN COMPLETA'}
                        </span>
                        <h4 style={{ margin: '0.2rem 0 0 0', fontSize: '1.3rem', fontWeight: '950', color: faltanteTotal > 0 ? '#b91c1c' : '#0369a1' }}>
                          {faltanteTotal > 0 ? `-${faltanteTotal} uds` : '0 Faltantes'}
                        </h4>
                      </div>
                    </div>

                    {/* Table */}
                    <div style={{ border: '1px solid #cbd5e1', borderRadius: '14px', overflow: 'hidden', backgroundColor: 'white' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                        <thead style={{ backgroundColor: '#f1f5f9', borderBottom: '2px solid #cbd5e1', fontWeight: '800', color: '#475569' }}>
                          <tr>
                            <th style={{ padding: '0.75rem 1rem' }}>Producto / Referencia</th>
                            <th style={{ padding: '0.75rem 1rem' }}>Color / Talla</th>
                            <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Despachado</th>
                            <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Recibido (Escaneado)</th>
                            <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Diferencia / Faltante</th>
                          </tr>
                        </thead>
                        <tbody>
                          {transferItems.map((item: any) => {
                            const cantidadDespachada = Number(item.cantidad || 0);
                            const cantidadEscaneada = scannedReceivingItemsMap[item.id] || 0;
                            const diff = cantidadEscaneada - cantidadDespachada;

                            return (
                              <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: diff < 0 ? '#fef2f2' : 'white' }}>
                                <td style={{ padding: '0.75rem 1rem', fontWeight: '800', color: '#0f172a' }}>
                                  {item.resolved_display_name || item.products?.nombre_producto || item.products?.codigo_referencia || item.nameLabel || item.reference_name || 'Prenda en Traslado'}
                                </td>
                                <td style={{ padding: '0.75rem 1rem', color: '#475569' }}>
                                  {item.colors?.nombre_color || '—'} | <span style={{ fontWeight: '900', color: '#0f172a' }}>{item.sizes?.codigo_talla || 'ST'}</span>
                                </td>
                                <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: '800', color: '#475569' }}>
                                  {cantidadDespachada} uds
                                </td>
                                <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: '950', fontSize: '0.95rem', color: '#059669' }}>
                                  {cantidadEscaneada} uds
                                </td>
                                <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: '950', color: diff < 0 ? '#dc2626' : '#059669' }}>
                                  {diff < 0 ? `-${Math.abs(diff)} Faltantes` : '0 (OK)'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Receipt Observations Input */}
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: '#334155', marginBottom: '0.3rem' }}>
                        Observaciones de Recepción / Novedad de Despacho
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: Se recibieron prendas completas según escaneo físico..."
                        value={receivingNotes}
                        onChange={e => setReceivingNotes(e.target.value)}
                        style={{ width: '100%', padding: '0.65rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.85rem' }}
                      />
                    </div>

                  </div>
                );
              })()}
            </div>

            {/* Footer Triggers */}
            <div style={{ padding: '1.25rem 1.75rem', backgroundColor: '#f8fafc', borderTop: '1.5px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setShowReceiveTransferModal(false)}
                style={{ padding: '0.7rem 1.5rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', backgroundColor: 'white', fontWeight: '800', fontSize: '0.82rem', cursor: 'pointer' }}
              >
                Cancelar
              </button>

              <button
                type="button"
                disabled={isProcessingReceipt || scannedReceivingBarcodes.size === 0}
                onClick={async () => {
                  if (!confirm(`¿Confirmas finalizar la recepción de este traslado?\n\n• Se ingresarán al stock de destino exactamente las prendas escaneadas.\n• Los faltantes quedarán registrados en la novedad del despacho.`)) return;

                  setIsProcessingReceipt(true);
                  try {
                    const tx = activeReceivingTransfer;

                    // 1. Update transfer state to Recibida
                    await supabase
                      .from('finished_goods_transfers')
                      .update({
                        estado: 'Recibida',
                        observaciones: (tx.observaciones || '') + ` | Recepción: ${receivingNotes || 'Mercancía escaneada y recibida'}`
                      })
                      .eq('id', tx.id);

                    // 2. Ingest scanned items to destination stock
                    for (const item of (tx.finished_goods_transfer_items || [])) {
                      const qtyReceived = scannedReceivingItemsMap[item.id] || 0;
                      if (qtyReceived <= 0) continue;

                      let destQuery = supabase
                        .from('finished_goods_stock')
                        .select('*')
                        .eq('warehouse_id', tx.warehouse_dest_id)
                        .eq('product_id', item.product_id);

                      if (item.size_id) destQuery = destQuery.eq('size_id', item.size_id);
                      if (item.color_id) destQuery = destQuery.eq('color_id', item.color_id);

                      let { data: destStock } = await destQuery.limit(1);

                      if (!destStock || destStock.length === 0) {
                        const { data: fallbackDest } = await supabase
                          .from('finished_goods_stock')
                          .select('*')
                          .eq('warehouse_id', tx.warehouse_dest_id)
                          .eq('product_id', item.product_id)
                          .limit(1);
                        destStock = fallbackDest;
                      }

                      const currentDestQty = destStock?.[0] ? Number(destStock[0].cantidad_disponible || 0) : 0;

                      if (destStock?.[0]) {
                        const { error: mUpdErr } = await supabase
                          .from('finished_goods_stock')
                          .update({ cantidad_disponible: currentDestQty + qtyReceived })
                          .eq('id', destStock[0].id);
                        if (mUpdErr) throw new Error('Error al ingresar existencias en destino: ' + mUpdErr.message);
                      } else {
                        const { error: mInsErr } = await supabase
                          .from('finished_goods_stock')
                          .insert({
                            warehouse_id: tx.warehouse_dest_id,
                            product_id: item.product_id,
                            color_id: item.color_id || null,
                            size_id: item.size_id || sizes[0]?.id || '',
                            cantidad_disponible: qtyReceived
                          });
                        if (mInsErr) throw new Error('Error al crear existencias en destino: ' + mInsErr.message);
                      }

                      // Check if there is a store linked to this destination warehouse, and sync it to the POS store_inventory
                      const { data: linkedStores } = await supabase
                        .from('stores')
                        .select('id')
                        .eq('bodega_asociada_id', tx.warehouse_dest_id);

                      if (linkedStores && linkedStores.length > 0) {
                        for (const store of linkedStores) {
                          let storeQuery = supabase
                            .from('store_inventory')
                            .select('*')
                            .eq('store_id', store.id)
                            .eq('product_id', item.product_id)
                            .eq('size_id', item.size_id);

                          if (item.color_id) {
                            storeQuery = storeQuery.eq('color_id', item.color_id);
                          } else {
                            storeQuery = storeQuery.is('color_id', null);
                          }

                          const { data: storeStock } = await storeQuery.limit(1);

                          const currentStoreQty = storeStock?.[0] ? Number(storeStock[0].cantidad_disponible) : 0;
                          if (storeStock?.[0]) {
                            await supabase
                              .from('store_inventory')
                              .update({ cantidad_disponible: currentStoreQty + qtyReceived })
                              .eq('id', storeStock[0].id);
                          } else {
                            await supabase
                              .from('store_inventory')
                              .insert({
                                store_id: store.id,
                                product_id: item.product_id,
                                color_id: item.color_id || null,
                                size_id: item.size_id,
                                cantidad_disponible: qtyReceived
                              });
                          }
                        }
                      }

                      // Kardex entry
                      await supabase.from('finished_goods_kardex').insert({
                        product_id: item.product_id,
                        color_id: item.color_id || null,
                        size_id: item.size_id,
                        tipo_movimiento: 'Transferencia (Entrada)',
                        cantidad: qtyReceived,
                        saldo_anterior: currentDestQty,
                        saldo_nuevo: currentDestQty + qtyReceived,
                        warehouse_orig_id: tx.warehouse_orig_id,
                        warehouse_dest_id: tx.warehouse_dest_id,
                        documento_origen: `Transferencia #${tx.consecutive || tx.id?.slice(0, 6)}`,
                        usuario: user?.email || 'Usuario',
                        observaciones: `Recepción física escaneada (${qtyReceived} recibidos de ${item.cantidad} despachados)`
                      });
                    }

                    // 3. Update individual garments locations and status for scanned barcodes and transfer item barcodes
                    const barcodesToUpdate = new Set<string>(Array.from(scannedReceivingBarcodes));
                    (tx.finished_goods_transfer_items || []).forEach((it: any) => {
                      if (it.barcodes && Array.isArray(it.barcodes)) {
                        it.barcodes.forEach((b: string) => barcodesToUpdate.add(b));
                      }
                    });

                    if (barcodesToUpdate.size > 0) {
                      await supabase
                        .from('individual_garments')
                        .update({
                          warehouse_id: tx.warehouse_dest_id,
                          status: 'Aprobada',
                          updated_at: new Date().toISOString()
                        })
                        .in('barcode', Array.from(barcodesToUpdate));
                    }

                    alert('✅ ¡Recepción completada con éxito! Las prendas escaneadas fueron ingresadas al inventario de la bodega destino.');
                    setShowReceiveTransferModal(false);
                    await fetchStock();
                    await fetchKardex();
                    await fetchTransfers();
                  } catch (err: any) {
                    alert('❌ Error al procesar recepción: ' + err.message);
                  } finally {
                    setIsProcessingReceipt(false);
                  }
                }}
                className="btn btn-primary"
                style={{
                  padding: '0.75rem 1.75rem',
                  fontWeight: '950',
                  fontSize: '0.9rem',
                  borderRadius: '10px',
                  backgroundColor: '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  opacity: scannedReceivingBarcodes.size === 0 ? 0.5 : 1
                }}
              >
                {isProcessingReceipt ? <Loader2 size={16} className="animate-spin" /> : '✅ Finalizar Recepción e Ingresar a Stock'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 8. TRANSFER DETAIL MODAL */}
      {showTransferDetailModal && selectedTransferForDetail && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '1rem'
        }}>
          <div style={{
            backgroundColor: 'white',
            borderRadius: '20px',
            maxWidth: '900px',
            width: '100%',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
            border: '1px solid #cbd5e1'
          }}>
            {/* Header */}
            <div style={{
              padding: '1.25rem 1.75rem',
              backgroundColor: '#0f172a',
              color: 'white',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{ padding: '0.6rem', borderRadius: '12px', backgroundColor: 'rgba(255, 255, 255, 0.1)', color: '#38bdf8' }}>
                  <Package size={22} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '900', color: 'white', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    Detalle del Traslado TR-{selectedTransferForDetail.consecutive || selectedTransferForDetail.id?.slice(0, 6)}
                    <span style={{
                      fontSize: '0.75rem',
                      padding: '0.2rem 0.6rem',
                      borderRadius: '6px',
                      backgroundColor: selectedTransferForDetail.estado === 'Recibida' ? '#10b981' : '#f59e0b',
                      color: 'white',
                      fontWeight: '800'
                    }}>
                      {selectedTransferForDetail.estado}
                    </span>
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
                    Fecha: {new Date(selectedTransferForDetail.created_at).toLocaleString('es-CO')} | Solicitado por: {selectedTransferForDetail.usuario || 'Sistema'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowTransferDetailModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0.4rem', borderRadius: '8px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Content Body */}
            <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Warehouse info banner */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '1rem',
                backgroundColor: '#f8fafc',
                padding: '1.25rem',
                borderRadius: '14px',
                border: '1.5px solid #e2e8f0'
              }}>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: '800', textTransform: 'uppercase', color: '#64748b', display: 'block' }}>Bodega Origen</span>
                  <strong style={{ fontSize: '1.05rem', color: '#0f172a' }}>{selectedTransferForDetail.orig?.nombre_bodega || '—'}</strong>
                </div>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: '800', textTransform: 'uppercase', color: '#64748b', display: 'block' }}>Bodega Destino</span>
                  <strong style={{ fontSize: '1.05rem', color: '#2563eb' }}>{selectedTransferForDetail.dest?.nombre_bodega || '—'}</strong>
                </div>
                {selectedTransferForDetail.observaciones && (
                  <div style={{ gridColumn: 'span 2', borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem', marginTop: '0.25rem' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: '800', textTransform: 'uppercase', color: '#64748b', display: 'block' }}>Observaciones</span>
                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#334155', fontStyle: 'italic' }}>{selectedTransferForDetail.observaciones}</p>
                  </div>
                )}
              </div>

              {/* Items List Table */}
              <div>
                <h4 style={{ fontSize: '0.9rem', fontWeight: '900', color: '#0f172a', marginBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Ítems y Productos Incluidos ({selectedTransferForDetail.finished_goods_transfer_items?.length || 0})</span>
                  <span style={{ fontSize: '0.8rem', color: '#2563eb', fontWeight: '800' }}>
                    Total: {selectedTransferForDetail.finished_goods_transfer_items?.reduce((a: number, b: any) => a + (Number(b.cantidad) || 0), 0)} Uds
                  </span>
                </h4>

                <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f1f5f9', textAlign: 'left', borderBottom: '1.5px solid #cbd5e1' }}>
                        <th style={{ padding: '0.75rem 1rem', fontWeight: '800', color: '#0f172a' }}>ID Único / Código de Barras</th>
                        <th style={{ padding: '0.75rem 1rem', fontWeight: '800', color: '#475569' }}>Producto / Referencia</th>
                        <th style={{ padding: '0.75rem 1rem', fontWeight: '800', color: '#475569' }}>Color</th>
                        <th style={{ padding: '0.75rem 1rem', fontWeight: '800', color: '#475569', textAlign: 'center' }}>Talla</th>
                        <th style={{ padding: '0.75rem 1rem', fontWeight: '800', color: '#475569', textAlign: 'right' }}>Cantidad</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedTransferForDetail.finished_goods_transfer_items?.map((item: any) => (
                        <tr key={item.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '0.75rem 1rem' }}>
                            {item.barcodes && item.barcodes.length > 0 ? (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', maxWidth: '280px' }}>
                                {item.barcodes.map((bc: string) => (
                                  <span key={bc} style={{
                                    fontFamily: 'monospace',
                                    fontSize: '0.75rem',
                                    backgroundColor: '#eff6ff',
                                    color: '#1d4ed8',
                                    border: '1.5px solid #93c5fd',
                                    padding: '0.15rem 0.5rem',
                                    borderRadius: '6px',
                                    fontWeight: '900'
                                  }}>
                                    🏷️ {bc}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '0.75rem' }}>N/A (Lote Global)</span>
                            )}
                          </td>
                          <td style={{ padding: '0.75rem 1rem' }}>
                            <strong style={{ color: '#0f172a', display: 'block' }}>{item.resolved_display_name || item.products?.nombre_producto || 'Prenda'}</strong>
                            <span style={{ fontSize: '0.72rem', color: '#64748b' }}>Ref: {item.products?.codigo_referencia || 'N/A'}</span>
                          </td>
                          <td style={{ padding: '0.75rem 1rem', fontWeight: '700', color: '#334155' }}>
                            {item.resolved_color_name || item.colors?.nombre_color || 'N/A'}
                          </td>
                          <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                            <span style={{ backgroundColor: '#f1f5f9', padding: '0.2rem 0.5rem', borderRadius: '6px', fontWeight: '800', fontSize: '0.75rem' }}>
                              {item.resolved_size_code || item.sizes?.codigo_talla || 'N/A'}
                            </span>
                          </td>
                          <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontWeight: '900', color: '#0f172a', fontSize: '0.9rem' }}>
                            {item.cantidad} uds
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div style={{ padding: '1.25rem 1.75rem', backgroundColor: '#f8fafc', borderTop: '1.5px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => handlePrintTransferPDF(selectedTransferForDetail)}
                  style={{
                    padding: '0.65rem 1.25rem',
                    borderRadius: '10px',
                    backgroundColor: '#0f172a',
                    color: 'white',
                    border: 'none',
                    fontWeight: '800',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem'
                  }}
                >
                  <Printer size={16} /> Imprimir Comprobante PDF
                </button>

                {isSuperAdmin && selectedTransferForDetail.estado !== 'Cancelada' && (
                  <button
                    type="button"
                    onClick={async () => {
                      setShowTransferDetailModal(false);
                      await handleRevertTransfer(selectedTransferForDetail);
                    }}
                    style={{
                      padding: '0.65rem 1.25rem',
                      borderRadius: '10px',
                      backgroundColor: '#fee2e2',
                      color: '#991b1b',
                      border: '1.5px solid #fca5a5',
                      fontWeight: '800',
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem'
                    }}
                  >
                    <RotateCcw size={16} /> Reversar Traslado (SuperAdmin)
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowTransferDetailModal(false)}
                style={{
                  padding: '0.65rem 1.5rem',
                  borderRadius: '10px',
                  border: '1.5px solid #cbd5e1',
                  backgroundColor: 'white',
                  fontWeight: '800',
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Exportar Plano por Bodega */}
      {showExportWarehouseModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(4px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '1rem'
        }}>
          <div style={{
            backgroundColor: 'white', borderRadius: '20px', width: '100%', maxWidth: '480px',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', overflow: 'hidden', border: '1px solid #e2e8f0'
          }}>
            <div style={{
              padding: '1.25rem 1.5rem', backgroundColor: '#0f172a', color: 'white',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <FileSpreadsheet size={22} style={{ color: '#10b981' }} />
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: '900', margin: 0 }}>Descargar Plano Excel por Bodega</h3>
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Reporte de etiquetas, referencias, colores y tallas</span>
                </div>
              </div>
              <button
                onClick={() => setShowExportWarehouseModal(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '0.2rem' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>
                  Selecciona la Bodega o Tienda:
                </label>
                <select
                  value={selectedExportWarehouseId}
                  onChange={e => setSelectedExportWarehouseId(e.target.value)}
                  style={{
                    width: '100%', padding: '0.75rem', borderRadius: '10px',
                    border: '1.5px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '700', backgroundColor: 'white'
                  }}
                >
                  <option value="">-- Seleccionar Bodega --</option>
                  {warehouses.map(w => (
                    <option key={w.id} value={w.id}>{w.nombre_bodega} ({w.tipo || 'Almacenamiento'})</option>
                  ))}
                </select>
              </div>

              <div style={{
                backgroundColor: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '12px',
                border: '1px solid #e2e8f0', fontSize: '0.78rem', color: '#64748b'
              }}>
                ℹ️ <strong>El archivo generado (.CSV / Excel) incluirá:</strong>
                <ul style={{ margin: '0.3rem 0 0 1.2rem', padding: 0 }}>
                  <li>ID de Prenda y Código de Barras Único (Sticker)</li>
                  <li>Nombre de la Bodega seleccionada</li>
                  <li>Código de Referencia y Nombre de Producto</li>
                  <li>Categoría de la prenda</li>
                  <li>Color y Talla asignados</li>
                  <li>Cantidad total disponible y fecha de registro</li>
                  <li><strong>Trazabilidad de Traslados:</strong> ¿Llegó de Traslado (SÍ/NO), Fecha, Código de Traslado y Bodega Origen</li>
                </ul>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowExportWarehouseModal(false)}
                  style={{
                    padding: '0.65rem 1.25rem', borderRadius: '10px', border: '1.5px solid #cbd5e1',
                    backgroundColor: 'white', fontWeight: '800', fontSize: '0.85rem', cursor: 'pointer'
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!selectedExportWarehouseId || exportingWarehouseFlat}
                  onClick={handleExportWarehouseFlatReport}
                  style={{
                    padding: '0.65rem 1.5rem', borderRadius: '10px', border: 'none',
                    backgroundColor: '#10b981', color: 'white', fontWeight: '950', fontSize: '0.85rem',
                    cursor: selectedExportWarehouseId && !exportingWarehouseFlat ? 'pointer' : 'not-allowed',
                    opacity: selectedExportWarehouseId && !exportingWarehouseFlat ? 1 : 0.6,
                    display: 'flex', alignItems: 'center', gap: '0.5rem'
                  }}
                >
                  <Download size={16} /> {exportingWarehouseFlat ? 'Generando...' : 'Descargar Plano (.CSV)'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 10. MODAL REPORTE MACRO DE TRASLADOS POR DÍA Y BODEGA */}
      {showMacroTransferModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(4px)',
          zIndex: 9999,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '1rem'
        }}>
          <div style={{
            backgroundColor: 'white',
            borderRadius: '20px',
            maxWidth: '540px',
            width: '100%',
            overflow: 'hidden',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
            border: '1px solid #cbd5e1'
          }}>
            <div style={{
              padding: '1.25rem 1.5rem',
              backgroundColor: '#15803d',
              color: 'white',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <FileSpreadsheet size={22} />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '900', color: 'white' }}>
                  Consolidado Macro de Traslados (Excel)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMacroTransferModal(false)}
                style={{ background: 'none', border: 'none', color: '#bbf7d0', cursor: 'pointer', padding: '0.2rem' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>
                  Bodega Destino:
                </label>
                <select
                  value={macroDestWarehouseId}
                  onChange={e => setMacroDestWarehouseId(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.7rem 0.85rem',
                    borderRadius: '10px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.88rem',
                    fontWeight: '700',
                    backgroundColor: 'white'
                  }}
                >
                  <option value="">-- Seleccionar Bodega Destino --</option>
                  {warehouses.map(w => (
                    <option key={w.id} value={w.id}>{w.nombre_bodega} ({w.tipo || 'Almacenamiento'})</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>
                    Fecha Desde:
                  </label>
                  <input
                    type="date"
                    value={macroTransferDateFrom}
                    onChange={e => setMacroTransferDateFrom(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.7rem 0.85rem',
                      borderRadius: '10px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '0.88rem',
                      fontWeight: '700',
                      backgroundColor: 'white'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '800', color: '#334155', marginBottom: '0.4rem' }}>
                    Fecha Hasta:
                  </label>
                  <input
                    type="date"
                    value={macroTransferDateTo}
                    onChange={e => setMacroTransferDateTo(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.7rem 0.85rem',
                      borderRadius: '10px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '0.88rem',
                      fontWeight: '700',
                      backgroundColor: 'white'
                    }}
                  />
                </div>
              </div>

              <div style={{
                backgroundColor: '#f0fdf4',
                padding: '0.9rem 1rem',
                borderRadius: '12px',
                border: '1.5px solid #bbf7d0',
                fontSize: '0.8rem',
                color: '#166534'
              }}>
                <div style={{ fontWeight: '800', marginBottom: '0.3rem' }}>
                  📑 Estructura del libro Excel (.xlsx):
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div>
                    <strong>Hoja 1 (Consolidado):</strong> Agrupado por referencia, color y talla con las cantidades totales despachadas hacia la bodega ese día.
                  </div>
                  <div>
                    <strong>Hoja 2 (Discriminado):</strong> Desglose detallado prenda por prenda con sus códigos de barras individuales (stickers), consecutivos de traslado y origen.
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowMacroTransferModal(false)}
                  style={{
                    padding: '0.65rem 1.25rem',
                    borderRadius: '10px',
                    border: '1.5px solid #cbd5e1',
                    backgroundColor: 'white',
                    fontWeight: '800',
                    fontSize: '0.85rem',
                    cursor: 'pointer'
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!macroDestWarehouseId || !macroTransferDateFrom || !macroTransferDateTo || isExportingMacroTransfer}
                  onClick={handleExportMacroTransfersByDayAndWarehouse}
                  style={{
                    padding: '0.65rem 1.5rem',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#15803d',
                    color: 'white',
                    fontWeight: '900',
                    fontSize: '0.85rem',
                    cursor: (!macroDestWarehouseId || !macroTransferDateFrom || !macroTransferDateTo || isExportingMacroTransfer) ? 'not-allowed' : 'pointer',
                    opacity: (!macroDestWarehouseId || !macroTransferDateFrom || !macroTransferDateTo || isExportingMacroTransfer) ? 0.6 : 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    boxShadow: '0 2px 4px rgba(21, 128, 61, 0.25)'
                  }}
                >
                  {isExportingMacroTransfer ? (
                    <>
                      <Loader2 size={16} className="animate-spin" /> Generando Macro...
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet size={16} /> Descargar Libro Excel
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

