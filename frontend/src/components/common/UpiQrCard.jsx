import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

export function UpiQrCard({
  upiUri,
  upiId,
  recipientName,
  amount,
  isSimulatedDemo = false,
  notice,
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (!upiUri) return;
    QRCode.toDataURL(upiUri, { width: 220, margin: 2, color: { dark: '#0f172a', light: '#ffffff' } })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [upiUri]);

  return (
    <div
      style={{
        border: '1px solid var(--border-strong)',
        borderRadius: 'var(--radius-lg)',
        padding: 18,
        background: 'var(--bg-subtle)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: 10,
      }}
    >
      {isSimulatedDemo ? (
        <span className="badge badge-warning">
          <AlertTriangle size={13} /> SIMULATED DEMO QR — NOT PAYABLE
        </span>
      ) : (
        <span className="badge badge-success">
          <ShieldCheck size={13} /> DIRECT MERCHANT UPI PAYMENT
        </span>
      )}

      <div style={{ fontSize: '0.92rem', fontWeight: 700 }}>{recipientName}</div>
      <div className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
        UPI ID: {upiId}
      </div>
      <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--primary-text)' }}>
        {formatCurrency(amount)}
      </div>

      {qrDataUrl && (
        <div
          style={{
            background: '#ffffff',
            padding: 10,
            borderRadius: 12,
            border: '1px solid var(--border-color)',
            position: 'relative',
          }}
        >
          <img
            src={qrDataUrl}
            alt={`UPI QR Code for ${recipientName}`}
            style={{ width: 190, height: 190, display: 'block' }}
          />
          {isSimulatedDemo && (
            <div
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                color: '#b45309',
                marginTop: 4,
              }}
            >
              DEMO ONLY • NO REAL MONEY TRANSFER
            </div>
          )}
        </div>
      )}

      <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', maxWidth: 320 }}>
        {notice ||
          'Payments go directly to the recipient account. Always verify receipt in your UPI/bank app before confirming.'}
      </p>
    </div>
  );
}
