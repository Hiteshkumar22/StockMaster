import { AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';

export function ConfirmDialog({ state, onClose }) {
  if (!state) return null;

  return (
    <Modal
      isOpen={Boolean(state)}
      onClose={() => onClose(false)}
      title={state.title}
      size="sm"
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onClose(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${state.tone === 'primary' ? 'btn-primary' : 'btn-danger'}`}
            onClick={() => onClose(true)}
          >
            {state.confirmLabel || 'Confirm'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
        <div
          className={`kpi-icon ${state.tone === 'primary' ? 'primary' : 'danger'}`}
          style={{ marginTop: 2 }}
        >
          <AlertTriangle size={20} />
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.93rem' }}>
          {state.message}
        </p>
      </div>
    </Modal>
  );
}
