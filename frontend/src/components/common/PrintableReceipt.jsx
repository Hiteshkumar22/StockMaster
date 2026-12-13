import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { FileDown, Printer } from 'lucide-react';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

const PAGE_STYLE_ID = 'stockmaster-print-page-style';
const PX_TO_MM = 25.4 / 96;

function formatPaymentStatusLabel(status) {
  if (status === 'paid_cash') return 'Paid (Cash)';
  if (status === 'paid_upi_confirmed') return 'Paid (UPI Confirmed)';
  return 'Paid (Card Confirmed)';
}

/**
 * Draw the receipt onto a jsPDF document and return the ending Y coordinate in mm.
 * Running once on a scratch doc lets us compute exact continuous roll length.
 */
function drawReceiptPdf(doc, { sale, currencySymbol, isReprint, paperSize }) {
  const isThermal = paperSize !== 'a4';
  const pageWidth = paperSize === '58mm' ? 58 : paperSize === '80mm' ? 80 : 210;
  const marginX = paperSize === '58mm' ? 2.5 : paperSize === '80mm' ? 3.5 : 14;
  const contentWidth = pageWidth - marginX * 2;
  const pdfCurrency = currencySymbol === '₹' ? 'Rs. ' : currencySymbol;
  const formatPdfMoney = (val) => `${pdfCurrency}${Number(val || 0).toFixed(2)}`;

  let y = isThermal ? 6 : 16;

  const drawDashedRule = () => {
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([1.2, 1.2], 0);
    doc.line(marginX, y, pageWidth - marginX, y);
    doc.setLineDashPattern([], 0);
    y += isThermal ? 3.2 : 4.5;
  };

  doc.setTextColor(0, 0, 0);

  // Shop header (bold centered)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(paperSize === '58mm' ? 10 : isThermal ? 11.5 : 16);
  const shopName = String(sale.shop_name || 'StockMaster Store').toUpperCase();
  const shopLines = doc.splitTextToSize(shopName, contentWidth);
  doc.text(shopLines, pageWidth / 2, y, { align: 'center' });
  y += shopLines.length * (isThermal ? 4.2 : 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(paperSize === '58mm' ? 7 : isThermal ? 8 : 9.5);
  if (sale.shop_address) {
    const addrLines = doc.splitTextToSize(String(sale.shop_address), contentWidth);
    doc.text(addrLines, pageWidth / 2, y, { align: 'center' });
    y += addrLines.length * (isThermal ? 3.2 : 4.2);
  }
  if (sale.shop_phone) {
    doc.text(`Tel: ${sale.shop_phone}`, pageWidth / 2, y, { align: 'center' });
    y += isThermal ? 3.4 : 4.5;
  }
  if (sale.is_simulated_demo) {
    doc.setFont('helvetica', 'bold');
    doc.text('[DEMO RECEIPT]', pageWidth / 2, y, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    y += isThermal ? 3.4 : 4.5;
  }

  y += 1;
  drawDashedRule();

  // Bill metadata
  doc.setFontSize(paperSize === '58mm' ? 7 : isThermal ? 8 : 9.5);
  const drawMetaPair = (label, value) => {
    doc.setFont('helvetica', 'bold');
    doc.text(label, marginX, y);
    doc.setFont('helvetica', 'normal');
    doc.text(String(value), pageWidth - marginX, y, { align: 'right' });
    y += isThermal ? 3.5 : 4.5;
  };

  drawMetaPair('Bill #:', `${sale.bill_number}${isReprint ? ' (REPRINT)' : ''}`);
  drawMetaPair('Date:', formatDateTime(sale.created_at));
  drawMetaPair('Cashier:', sale.cashier_name || 'Staff');
  if (sale.customer_name) {
    const cust = sale.customer_phone
      ? `${sale.customer_name} (${sale.customer_phone})`
      : sale.customer_name;
    drawMetaPair('Customer:', cust);
  }

  y += 0.5;
  drawDashedRule();

  // Line items table (black on white, fixed proportional widths, right-aligned numbers)
  const colWidths = isThermal
    ? {
        0: { cellWidth: contentWidth * 0.42, halign: 'left' },
        1: { cellWidth: contentWidth * 0.13, halign: 'right' },
        2: { cellWidth: contentWidth * 0.21, halign: 'right' },
        3: { cellWidth: contentWidth * 0.24, halign: 'right' },
      }
    : {
        0: { cellWidth: contentWidth * 0.52, halign: 'left' },
        1: { cellWidth: contentWidth * 0.12, halign: 'right' },
        2: { cellWidth: contentWidth * 0.18, halign: 'right' },
        3: { cellWidth: contentWidth * 0.18, halign: 'right' },
      };

  autoTable(doc, {
    startY: y - 1,
    margin: { left: marginX, right: marginX, top: 2, bottom: 2 },
    theme: 'plain',
    head: [['ITEM', 'QTY', 'RATE', 'AMT']],
    body: (sale.items || []).map((it) => [
      String(it.name || ''),
      String(it.quantity ?? 0),
      Number(it.selling_price || 0).toFixed(2),
      Number(it.line_total || 0).toFixed(2),
    ]),
    styles: {
      font: 'helvetica',
      fontSize: paperSize === '58mm' ? 6.6 : isThermal ? 7.6 : 9,
      textColor: [0, 0, 0],
      fillColor: [255, 255, 255],
      cellPadding: { top: 1, bottom: 1, left: 0.4, right: 0.4 },
      overflow: 'linebreak',
    },
    headStyles: {
      fontStyle: 'bold',
      fontSize: paperSize === '58mm' ? 6.4 : isThermal ? 7.4 : 9,
      textColor: [0, 0, 0],
      lineWidth: { bottom: 0.2 },
      lineColor: [0, 0, 0],
    },
    columnStyles: colWidths,
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index > 0) {
        data.cell.styles.halign = 'right';
      }
    },
  });

  y = doc.lastAutoTable.finalY + (isThermal ? 3 : 5);
  drawDashedRule();

  // Totals
  doc.setFontSize(paperSize === '58mm' ? 7.2 : isThermal ? 8.2 : 10);
  const drawTotalRow = (label, value, bold = false, fontSize = null) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    if (fontSize) doc.setFontSize(fontSize);
    doc.text(label, marginX, y);
    doc.text(value, pageWidth - marginX, y, { align: 'right' });
    y += isThermal ? 3.7 : 4.8;
  };

  drawTotalRow('Subtotal', formatPdfMoney(sale.subtotal));
  if (Number(sale.discount) > 0) {
    drawTotalRow('Discount', `-${formatPdfMoney(sale.discount)}`);
  }
  if (Number(sale.tax_amount) > 0) {
    drawTotalRow(`Tax (${sale.tax_rate}%)`, formatPdfMoney(sale.tax_amount));
  }

  y += 0.5;
  drawDashedRule();
  drawTotalRow(
    'TOTAL PAYABLE',
    formatPdfMoney(sale.total_amount),
    true,
    paperSize === '58mm' ? 9.5 : isThermal ? 11 : 12.5
  );
  y += 0.5;
  drawDashedRule();

  // Payment details
  doc.setFontSize(paperSize === '58mm' ? 7 : isThermal ? 7.8 : 9.5);
  drawMetaPair('Payment:', String(sale.payment_method || '').toUpperCase());
  drawMetaPair('Status:', formatPaymentStatusLabel(sale.payment_status));
  if (sale.payment_method === 'cash') {
    drawMetaPair('Cash Received:', formatPdfMoney(sale.cash_received));
    drawMetaPair('Change Returned:', formatPdfMoney(sale.change_returned));
  }

  y += 1.5;
  drawDashedRule();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(paperSize === '58mm' ? 7.2 : isThermal ? 8.2 : 9.5);
  doc.text('Thank you for shopping with us! Visit again.', pageWidth / 2, y + 1, {
    align: 'center',
    maxWidth: contentWidth,
  });

  return y + (isThermal ? 4 : 8);
}

function ReceiptSheet({ sale, currencySymbol, isReprint, paperSize, sheetRef = null }) {
  return (
    <div ref={sheetRef} className={`receipt-print-area paper-${paperSize}`}>
      <div className="receipt-header">
        <div className="receipt-shop-name">{sale.shop_name || 'StockMaster Store'}</div>
        {sale.shop_address && <div className="receipt-meta">{sale.shop_address}</div>}
        {sale.shop_phone && <div className="receipt-meta">Tel: {sale.shop_phone}</div>}
        {sale.is_simulated_demo && <div className="receipt-demo-tag">[DEMO RECEIPT]</div>}
      </div>

      <hr className="receipt-divider" />

      <div className="receipt-info-grid">
        <div className="receipt-info-row">
          <strong>Bill #:</strong>
          <span className="mono">
            {sale.bill_number}
            {isReprint ? ' (REPRINT)' : ''}
          </span>
        </div>
        <div className="receipt-info-row">
          <strong>Date:</strong>
          <span>{formatDateTime(sale.created_at)}</span>
        </div>
        <div className="receipt-info-row">
          <strong>Cashier:</strong>
          <span>{sale.cashier_name || 'Staff'}</span>
        </div>
        {sale.customer_name && (
          <div className="receipt-info-row">
            <strong>Customer:</strong>
            <span>
              {sale.customer_name}
              {sale.customer_phone ? ` (${sale.customer_phone})` : ''}
            </span>
          </div>
        )}
      </div>

      <hr className="receipt-divider" />

      <table className="receipt-table">
        <colgroup>
          <col className="col-item" />
          <col className="col-qty" />
          <col className="col-rate" />
          <col className="col-amt" />
        </colgroup>
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">Qty</th>
            <th className="num">Rate</th>
            <th className="num">Amt</th>
          </tr>
        </thead>
        <tbody>
          {(sale.items || []).map((it, idx) => (
            <tr key={idx}>
              <td className="receipt-item-name">{it.name}</td>
              <td className="num">{it.quantity}</td>
              <td className="num">{Number(it.selling_price).toFixed(2)}</td>
              <td className="num amt">{Number(it.line_total).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <hr className="receipt-divider" />

      <div className="receipt-totals">
        <div>
          <span>Subtotal</span>
          <span>{formatCurrency(sale.subtotal, currencySymbol)}</span>
        </div>
        {Number(sale.discount) > 0 && (
          <div>
            <span>Discount</span>
            <span>-{formatCurrency(sale.discount, currencySymbol)}</span>
          </div>
        )}
        {Number(sale.tax_amount) > 0 && (
          <div>
            <span>Tax ({sale.tax_rate}%)</span>
            <span>{formatCurrency(sale.tax_amount, currencySymbol)}</span>
          </div>
        )}
        <div className="receipt-grand-total">
          <span>TOTAL PAYABLE</span>
          <span>{formatCurrency(sale.total_amount, currencySymbol)}</span>
        </div>
      </div>

      <div className="receipt-payment-info" style={{ marginTop: 6 }}>
        <div className="receipt-info-row">
          <strong>Payment:</strong>
          <span>{String(sale.payment_method || '').toUpperCase()}</span>
        </div>
        <div className="receipt-info-row">
          <strong>Status:</strong>
          <span>{formatPaymentStatusLabel(sale.payment_status)}</span>
        </div>
        {sale.payment_method === 'cash' && (
          <>
            <div className="receipt-info-row">
              <strong>Cash Received:</strong>
              <span>{formatCurrency(sale.cash_received, currencySymbol)}</span>
            </div>
            <div className="receipt-info-row">
              <strong>Change Returned:</strong>
              <span>{formatCurrency(sale.change_returned, currencySymbol)}</span>
            </div>
          </>
        )}
      </div>

      <hr className="receipt-divider" />
      <div className="receipt-footer">Thank you for shopping with us! Visit again.</div>
    </div>
  );
}

/**
 * Professional retail receipt supporting 80mm thermal roll (default),
 * 58mm compact thermal roll, and optional A4 invoice.
 * Dynamically computes receipt length from item count and rendered height so
 * both browser Print / Save as PDF and Save PDF produce compact roll pages.
 * Never exposes purchase cost, supplier details, or shopkeeper profit.
 */
export function PrintableReceipt({ sale, currencySymbol = '₹', isReprint = false }) {
  const [paperSize, setPaperSize] = useState('80mm'); // '80mm' | '58mm' | 'a4'
  const previewRef = useRef(null);

  const syncPrintPageRule = useCallback(() => {
    let styleEl = document.getElementById(PAGE_STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = PAGE_STYLE_ID;
      document.head.appendChild(styleEl);
    }

    if (paperSize === 'a4') {
      styleEl.textContent = '@page { size: A4 portrait; margin: 10mm; }';
      return;
    }

    const widthMm = paperSize === '58mm' ? 58 : 80;
    const itemCount = sale?.items?.length || 0;
    const minHeightMm = paperSize === '58mm' ? 75 : 85;
    let heightMm = minHeightMm + itemCount * 5.5;

    if (previewRef.current) {
      const measuredMm = Math.ceil(previewRef.current.scrollHeight * PX_TO_MM);
      const bufferMm = 5 + Math.ceil(itemCount * 0.25);
      heightMm = Math.max(minHeightMm, measuredMm + bufferMm);
    }

    styleEl.textContent = `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }`;
  }, [paperSize, sale]);

  useEffect(() => {
    if (!sale) return undefined;
    document.body.classList.add('printing-receipt');
    return () => {
      document.body.classList.remove('printing-receipt');
      const styleEl = document.getElementById(PAGE_STYLE_ID);
      if (styleEl) styleEl.remove();
    };
  }, [sale]);

  useLayoutEffect(() => {
    if (sale) syncPrintPageRule();
  }, [sale, paperSize, syncPrintPageRule]);

  if (!sale) return null;

  const handlePrint = () => {
    syncPrintPageRule();
    window.print();
  };

  const handleSavePdf = () => {
    const isThermal = paperSize !== 'a4';
    const widthMm = paperSize === '58mm' ? 58 : paperSize === '80mm' ? 80 : 210;

    if (!isThermal) {
      const a4Doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      drawReceiptPdf(a4Doc, { sale, currencySymbol, isReprint, paperSize });
      a4Doc.save(`${sale.bill_number}.pdf`);
      return;
    }

    // Pass 1: measure exact content height on an oversized thermal roll canvas
    const estimatedTall = Math.max(1200, (sale.items?.length || 0) * 24 + 240);
    const measureDoc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [widthMm, estimatedTall],
    });
    const endY = drawReceiptPdf(measureDoc, { sale, currencySymbol, isReprint, paperSize });

    // Pass 2: generate the exact roll-sized PDF without bottom empty space
    const exactHeightMm = Math.max(widthMm + 12, Math.ceil(endY + 4));
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [widthMm, exactHeightMm],
    });
    drawReceiptPdf(doc, { sale, currencySymbol, isReprint, paperSize });
    doc.save(`${sale.bill_number}.pdf`);
  };

  return (
    <div>
      <div
        className="no-print"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          marginBottom: 14,
          paddingBottom: 12,
          borderBottom: '1px solid var(--border-color)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label htmlFor="receipt-paper-size" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              Paper Roll:
            </label>
            <select
              id="receipt-paper-size"
              className="form-control"
              style={{ width: 'auto', padding: '5px 10px' }}
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value)}
            >
              <option value="80mm">80mm Thermal Roll (Default)</option>
              <option value="58mm">58mm Mini Thermal Roll</option>
              <option value="a4">A4 Full Page (Optional)</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleSavePdf}>
              <FileDown size={15} /> Save PDF
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={handlePrint}>
              <Printer size={15} /> Print Bill
            </button>
          </div>
        </div>

        <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
          Auto-sized to bill items ({paperSize === 'a4' ? 'A4' : `${paperSize} roll`}). For thermal
          printers, turn off browser headers/footers; use <strong>Save PDF</strong> for an exact
          receipt-sized PDF.
        </p>
      </div>

      {/* Screen Preview */}
      <ReceiptSheet
        sheetRef={previewRef}
        sale={sale}
        currencySymbol={currencySymbol}
        isReprint={isReprint}
        paperSize={paperSize}
      />

      {/* Dedicated Print-Only Portal so sidebar, dashboard, buttons, and modal never print */}
      {createPortal(
        <div className="receipt-print-portal" aria-hidden="true">
          <ReceiptSheet
            sale={sale}
            currencySymbol={currencySymbol}
            isReprint={isReprint}
            paperSize={paperSize}
          />
        </div>,
        document.body
      )}
    </div>
  );
}
