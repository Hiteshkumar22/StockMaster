import { useState } from 'react';
import { HelpCircle, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export function PageGuide({
  purpose,
  who,
  actionHint,
  resultHint,
  nextStepLabel,
  nextStepTo,
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className="card no-print"
      style={{
        marginBottom: 18,
        padding: '12px 16px',
        background: 'var(--bg-surface)',
        borderLeft: '4px solid var(--primary)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.88rem' }}>
          <HelpCircle size={17} color="var(--primary)" style={{ flexShrink: 0 }} />
          <span>
            <strong>How this works:</strong> {purpose}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {nextStepLabel && nextStepTo && (
            <Link to={nextStepTo} className="btn btn-secondary btn-sm">
              Next: {nextStepLabel} <ArrowRight size={13} />
            </Link>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? (
              <>
                Hide Guide <ChevronUp size={14} />
              </>
            ) : (
              <>
                Step Guide <ChevronDown size={14} />
              </>
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div
          className="grid-3"
          style={{
            marginTop: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--border-color)',
            fontSize: '0.83rem',
            color: 'var(--text-secondary)',
            gap: 12,
          }}
        >
          <div>
            <strong style={{ color: 'var(--text-primary)' }}>Who can use it:</strong>
            <div>{who}</div>
          </div>
          <div>
            <strong style={{ color: 'var(--text-primary)' }}>What happens on action:</strong>
            <div>{actionHint}</div>
          </div>
          <div>
            <strong style={{ color: 'var(--text-primary)' }}>Where to see the result:</strong>
            <div>{resultHint}</div>
          </div>
        </div>
      )}
    </div>
  );
}

const TERM_DEFINITIONS = {
  SKU: 'Stock Keeping Unit — a unique product code (like BEV-CC-750) used to identify each item.',
  MOQ: 'Minimum Order Quantity — the smallest number of units a supplier requires per order.',
  COGS: 'Cost of Goods Sold — how much the shopkeeper paid to buy the items that were sold.',
  WAC: 'Weighted Average Cost — updates product purchase cost fairly when new stock arrives at a different price.',
};

export function TermHint({ term }) {
  return (
    <span
      title={TERM_DEFINITIONS[term] || term}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 3,
        borderBottom: '1px dotted var(--text-muted)',
        cursor: 'help',
      }}
    >
      {term}
    </span>
  );
}
