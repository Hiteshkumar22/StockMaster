import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function exportReportToPdf(report, businessName = 'StockMaster') {
  const doc = new jsPDF({ orientation: report.columns.length > 7 ? 'landscape' : 'portrait' });

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(`${businessName} — ${report.title}`, 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Date Range: ${report.start_date} to ${report.end_date}  |  Generated: ${new Date().toLocaleString()}`,
    14,
    25
  );

  const summaryItems = Object.entries(report.summary || {}).map(
    ([key, value]) => `${key.replace(/_/g, ' ').toUpperCase()}: ${value}`
  );
  if (summaryItems.length > 0) {
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    doc.text(summaryItems.join('   •   '), 14, 32);
  }

  const head = [report.columns.map((col) => col.replace(/_/g, ' ').toUpperCase())];
  const body = (report.rows || []).map((row) =>
    report.columns.map((col) => String(row[col] ?? ''))
  );

  autoTable(doc, {
    startY: 38,
    head,
    body,
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`stockmaster_${report.type}_report.pdf`);
}
