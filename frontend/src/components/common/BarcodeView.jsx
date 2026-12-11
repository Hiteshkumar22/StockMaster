import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

export function BarcodeView({ value, label, height = 56, width = 1.8 }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, String(value), {
        format: 'CODE128',
        lineColor: '#0f172a',
        background: '#ffffff',
        width,
        height,
        displayValue: true,
        fontSize: 13,
        font: 'JetBrains Mono, monospace',
        margin: 8,
      });
    } catch {
      // Fallback if unsupported characters are typed while editing
    }
  }, [value, height, width]);

  if (!value) {
    return (
      <div className="barcode-box" style={{ color: 'var(--text-muted)' }}>
        No barcode value assigned
      </div>
    );
  }

  return (
    <div className="barcode-box">
      {label && (
        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0f172a' }}>
          {label}
        </div>
      )}
      <svg ref={svgRef} aria-label={`Barcode for ${value}`} />
    </div>
  );
}
