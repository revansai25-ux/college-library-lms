import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function FinesTab({ role, activeMemberId, notify, onDataChanged }) {
  const [fines, setFines] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');

  const loadFines = async () => {
    try {
      const params = {};
      if (statusFilter) params.payment_status = statusFilter;
      if (role === 'member' && activeMemberId) params.member_id = activeMemberId;
      const rows = await api.getFines(params);
      setFines(rows);
    } catch (err) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadFines();
  }, [statusFilter, role, activeMemberId]);

  const handlePay = async (fineId) => {
    try {
      await api.payFine(fineId);
      notify('success', `Fine #${fineId} marked as PAID (paid_on = CURRENT_DATE).`);
      await loadFines();
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleWaive = async (fineId) => {
    try {
      await api.waiveFine(fineId);
      notify('success', `Fine #${fineId} marked as WAIVED.`);
      await loadFines();
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">
            {role === 'member' ? 'My Overdue Fines (`FINE`)' : 'Fine Register & Settlement (`FINE` — 1 : 0..1 with `LOAN`)'}
          </h2>
          <p className="card-subtitle">
            Automatically inserted by trigger `trg_generate_overdue_fine` at Rs. 10.00/day upon
            late return. Check constraint enforces `paid_on IS NOT NULL` iff `payment_status = 'PAID'`.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          {['', 'UNPAID', 'PAID', 'WAIVED'].map((st) => (
            <button
              key={st}
              className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setStatusFilter(st)}
            >
              {st || 'All Fines'}
            </button>
          ))}
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Fine #</th>
              <th>Loan & Copy</th>
              <th>Member</th>
              <th>Due vs Returned</th>
              <th>Amount (Rs. 10/d)</th>
              <th>Payment Status</th>
              {role === 'librarian' && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {fines.map((f) => (
              <tr key={f.fine_id}>
                <td>
                  <strong>#{f.fine_id}</strong>
                </td>
                <td>
                  <strong>{f.title}</strong>
                  <div className="muted">
                    Loan #{f.loan_id} · Copy #{f.copy_id}
                  </div>
                </td>
                <td>
                  {f.member_name}
                  <div className="muted">
                    #{f.member_id} · {f.department}
                  </div>
                </td>
                <td>
                  <div>Due: {f.due_date}</div>
                  <div>
                    Ret: {f.return_date} <span className="muted">({f.days_late}d late)</span>
                  </div>
                </td>
                <td>
                  <strong>Rs. {Number(f.amount).toFixed(2)}</strong>
                </td>
                <td>
                  {f.payment_status === 'UNPAID' && <span className="badge badge-red">UNPAID</span>}
                  {f.payment_status === 'PAID' && (
                    <div>
                      <span className="badge badge-green">PAID</span>
                      <div className="muted" style={{ fontSize: '0.73rem' }}>
                        on {f.paid_on}
                      </div>
                    </div>
                  )}
                  {f.payment_status === 'WAIVED' && (
                    <span className="badge badge-slate">WAIVED</span>
                  )}
                </td>
                {role === 'librarian' && (
                  <td>
                    {f.payment_status === 'UNPAID' ? (
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          className="btn btn-success btn-sm"
                          onClick={() => handlePay(f.fine_id)}
                        >
                          Mark Paid
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleWaive(f.fine_id)}
                        >
                          Waive
                        </button>
                      </div>
                    ) : (
                      <span className="muted">Settled</span>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {fines.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  No fine records match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
