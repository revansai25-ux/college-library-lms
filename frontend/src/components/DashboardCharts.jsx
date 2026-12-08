import React from 'react';

export default function DashboardCharts({ analytics }) {
  if (!analytics) return null;

  const { categories = [], loans = {}, fines = {} } = analytics;
  const maxCatVal = Math.max(
    1,
    ...categories.map((c) => Math.max(Number(c.copies || 0), Number(c.total_borrows || 0)))
  );

  const loanSegments = [
    { label: 'Active (On-Time)', val: Number(loans.active_on_time || 0), color: '#10b981' },
    { label: 'Active (Overdue)', val: Number(loans.active_overdue || 0), color: '#ef4444' },
    { label: 'Returned On-Time', val: Number(loans.returned_on_time || 0), color: '#6366f1' },
    { label: 'Returned Late', val: Number(loans.returned_late || 0), color: '#f59e0b' },
  ];
  const totalLoans = Math.max(
    1,
    loanSegments.reduce((acc, s) => acc + s.val, 0)
  );

  const fineSegments = [
    { label: 'Paid', val: Number(fines.paid_amount || 0), color: '#10b981' },
    { label: 'Unpaid', val: Number(fines.unpaid_amount || 0), color: '#ef4444' },
    { label: 'Waived', val: Number(fines.waived_amount || 0), color: '#94a3b8' },
  ];
  const totalFines = Math.max(
    1,
    fineSegments.reduce((acc, s) => acc + s.val, 0)
  );

  return (
    <section className="charts-grid">
      {/* Chart 1: Category Stock vs Borrowing Volume */}
      <div className="card" style={{ marginBottom: 0 }}>
        <h3 className="card-title" style={{ fontSize: '0.92rem', marginBottom: '0.65rem' }}>
          Physical Stock vs. Borrowings by Category (`GROUP BY`)
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {categories.map((cat) => {
            const copyPct = Math.round((Number(cat.copies || 0) / maxCatVal) * 100);
            const borrowPct = Math.round((Number(cat.total_borrows || 0) / maxCatVal) * 100);
            return (
              <div key={cat.category}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.77rem',
                    marginBottom: '2px',
                  }}
                >
                  <strong>{cat.category}</strong>
                  <span className="muted">
                    {cat.copies} copies · {cat.total_borrows} borrows
                  </span>
                </div>
                <div className="mini-bars">
                  <div
                    className="mini-bar copies"
                    style={{ width: `${Math.max(copyPct, 4)}%` }}
                    title={`${cat.copies} physical copies`}
                  />
                  <div
                    className="mini-bar borrows"
                    style={{ width: `${Math.max(borrowPct, 4)}%` }}
                    title={`${cat.total_borrows} historical/active borrows`}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: '1rem', marginTop: '0.6rem', fontSize: '0.74rem' }}>
          <span>
            <span className="legend-dot" style={{ background: '#818cf8' }} /> Physical Copies
          </span>
          <span>
            <span className="legend-dot" style={{ background: '#312e81' }} /> Total Loans
          </span>
        </div>
      </div>

      {/* Chart 2: Circulation & Fine Distribution */}
      <div className="card" style={{ marginBottom: 0 }}>
        <h3 className="card-title" style={{ fontSize: '0.92rem', marginBottom: '0.65rem' }}>
          Circulation Health & Fine Revenue Breakdown
        </h3>

        <div style={{ fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.3rem' }}>
          Loans Distribution ({loanSegments.reduce((a, b) => a + b.val, 0)} total)
        </div>
        <div className="stacked-bar">
          {loanSegments.map((seg) =>
            seg.val > 0 ? (
              <div
                key={seg.label}
                style={{
                  width: `${(seg.val / totalLoans) * 100}%`,
                  background: seg.color,
                }}
                title={`${seg.label}: ${seg.val}`}
              />
            ) : null
          )}
        </div>
        <div className="legend-wrap">
          {loanSegments.map((seg) => (
            <span key={seg.label}>
              <span className="legend-dot" style={{ background: seg.color }} />
              {seg.label}: <strong>{seg.val}</strong>
            </span>
          ))}
        </div>

        <div
          style={{
            fontSize: '0.78rem',
            fontWeight: 600,
            marginTop: '0.85rem',
            marginBottom: '0.3rem',
          }}
        >
          Overdue Fine Assessment (Rs.{' '}
          {fineSegments.reduce((a, b) => a + b.val, 0).toFixed(2)} total)
        </div>
        <div className="stacked-bar">
          {fineSegments.map((seg) =>
            seg.val > 0 ? (
              <div
                key={seg.label}
                style={{
                  width: `${(seg.val / totalFines) * 100}%`,
                  background: seg.color,
                }}
                title={`${seg.label}: Rs. ${seg.val}`}
              />
            ) : null
          )}
        </div>
        <div className="legend-wrap">
          {fineSegments.map((seg) => (
            <span key={seg.label}>
              <span className="legend-dot" style={{ background: seg.color }} />
              {seg.label}: <strong>Rs. {seg.val.toFixed(0)}</strong>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
