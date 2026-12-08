import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function LoansTab({
  role,
  activeMemberId,
  activeLibrarianId,
  members,
  librarians,
  notify,
  onDataChanged,
}) {
  const [loans, setLoans] = useState([]);
  const [copies, setCopies] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [returnDates, setReturnDates] = useState({});

  const [checkoutForm, setCheckoutForm] = useState({
    copy_id: '',
    member_id: activeMemberId || '',
    librarian_id: activeLibrarianId || '',
    loan_days: 14,
  });

  const loadData = async () => {
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (role === 'member' && activeMemberId) params.member_id = activeMemberId;

      const [loanRows, copyRows] = await Promise.all([
        api.getLoans(params),
        api.getCopies(),
      ]);
      setLoans(loanRows);
      setCopies(copyRows);

      if (!checkoutForm.copy_id && copyRows.length > 0) {
        const firstAvail = copyRows.find((c) => c.derived_status === 'AVAILABLE');
        setCheckoutForm((prev) => ({
          ...prev,
          copy_id: firstAvail ? firstAvail.copy_id : copyRows[0].copy_id,
          member_id: prev.member_id || activeMemberId || (members[0]?.member_id ?? ''),
          librarian_id:
            prev.librarian_id || activeLibrarianId || (librarians[0]?.librarian_id ?? ''),
        }));
      }
    } catch (err) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter, role, activeMemberId]);

  const handleCheckout = async (e) => {
    e.preventDefault();
    try {
      const created = await api.checkoutLoan({
        copy_id: Number(checkoutForm.copy_id),
        member_id: Number(checkoutForm.member_id),
        librarian_id: Number(checkoutForm.librarian_id),
        loan_days: Number(checkoutForm.loan_days) || 14,
      });
      notify(
        'success',
        `Issued Copy #${created.copy_id} to Member #${created.member_id} (Loan #${created.loan_id}, due ${created.due_date}). Any active reservation on this title was auto-fulfilled by trigger!`
      );
      await loadData();
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleReturn = async (loanId) => {
    try {
      const chosenDate = returnDates[loanId] || undefined;
      const res = await api.returnLoan(loanId, chosenDate ? { return_date: chosenDate } : {});
      notify('success', res.message);
      await loadData();
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleRenew = async (loanId) => {
    try {
      const res = await api.renewLoan(loanId, { extend_days: 7 });
      notify('success', res.message);
      await loadData();
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  return (
    <div>
      {role === 'librarian' && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Loan Checkout (`LOAN` + Assertion & Fulfillment Triggers)</h2>
              <p className="card-subtitle">
                14-day default loan. Try selecting an `[ON_LOAN]` or `[DAMAGED]` copy to see PostgreSQL
                constraint (`uq_active_loan_per_copy`) and trigger (`trg_enforce_loan_assertions`) validation!
              </p>
            </div>
          </div>
          <form onSubmit={handleCheckout}>
            <div className="form-grid">
              <div className="field" style={{ gridColumn: 'span 2' }}>
                <label>Physical Copy (`BOOK_COPY`)</label>
                <select
                  required
                  value={checkoutForm.copy_id}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, copy_id: e.target.value })}
                >
                  {copies.map((c) => (
                    <option key={c.copy_id} value={c.copy_id}>
                      Copy #{c.copy_id} [{c.derived_status}] — {c.title} (Copy {c.copy_number},{' '}
                      {c.shelf_location})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Borrowing Member (`MEMBER`)</label>
                <select
                  required
                  value={checkoutForm.member_id}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, member_id: e.target.value })}
                >
                  {members.map((m) => (
                    <option key={m.member_id} value={m.member_id}>
                      #{m.member_id} {m.name} ({m.department})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Issuing Librarian (`LIBRARIAN`)</label>
                <select
                  required
                  value={checkoutForm.librarian_id}
                  onChange={(e) =>
                    setCheckoutForm({ ...checkoutForm, librarian_id: e.target.value })
                  }
                >
                  {librarians.map((lib) => (
                    <option key={lib.librarian_id} value={lib.librarian_id}>
                      #{lib.librarian_id} {lib.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Loan Period (Days)</label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={checkoutForm.loan_days}
                  onChange={(e) => setCheckoutForm({ ...checkoutForm, loan_days: e.target.value })}
                />
              </div>

              <div className="field" style={{ justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary">
                  Issue Physical Copy
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              {role === 'member' ? 'My Borrowed Books & Loan History' : 'Circulation Register (`LOAN` & Weak Entity `LOAN_RENEWAL`)'}
            </h2>
            <p className="card-subtitle">
              Returning an overdue loan fires PostgreSQL trigger `trg_generate_overdue_fine` (Rs. 10/day).
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem' }}>
            {[
              { value: '', label: 'All Loans' },
              { value: 'active', label: 'Active' },
              { value: 'overdue', label: 'Overdue Only' },
              { value: 'returned', label: 'Returned' },
            ].map((tab) => (
              <button
                key={tab.value}
                className={`btn btn-sm ${
                  statusFilter === tab.value ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={() => setStatusFilter(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Loan #</th>
                <th>Copy & Book Title</th>
                <th>Member</th>
                <th>Issue / Due / Return</th>
                <th>Weak Entity Renewals</th>
                <th>Status & Triggered Fine</th>
                {role === 'librarian' && <th>Circulation Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loans.map((l) => (
                <tr key={l.loan_id}>
                  <td>
                    <strong>#{l.loan_id}</strong>
                  </td>
                  <td>
                    <strong>{l.title}</strong>
                    <div className="muted">
                      Copy #{l.copy_id} (Copy {l.copy_number} · <code>{l.shelf_location}</code>)
                    </div>
                  </td>
                  <td>
                    {l.member_name}
                    <div className="muted">
                      #{l.member_id} · {l.member_department}
                    </div>
                  </td>
                  <td>
                    <div>Issued: {l.issue_date}</div>
                    <div>
                      Due: <strong>{l.due_date}</strong>
                    </div>
                    {l.return_date && <div>Returned: {l.return_date}</div>}
                  </td>
                  <td>
                    <span className="badge badge-slate">{l.renewal_count} / 2 renewals</span>
                    {l.renewal_count > 0 && (
                      <div className="muted" style={{ fontSize: '0.73rem', marginTop: '2px' }}>
                        Last extended to {l.due_date}
                      </div>
                    )}
                  </td>
                  <td>
                    {l.loan_status === 'ACTIVE' && <span className="badge badge-green">ACTIVE</span>}
                    {l.loan_status === 'OVERDUE' && (
                      <div>
                        <span className="badge badge-red">OVERDUE ({l.days_overdue}d)</span>
                        <div className="muted" style={{ fontSize: '0.73rem' }}>
                          Est. fine: Rs. {(l.days_overdue * 10).toFixed(2)}
                        </div>
                      </div>
                    )}
                    {l.loan_status === 'RETURNED' && (
                      <span className="badge badge-slate">RETURNED</span>
                    )}
                    {l.fine_id && (
                      <div style={{ marginTop: '4px' }}>
                        <span
                          className={`badge ${
                            l.fine_status === 'PAID' ? 'badge-green' : 'badge-amber'
                          }`}
                        >
                          Fine #{l.fine_id}: Rs. {Number(l.fine_amount).toFixed(2)} ({l.fine_status})
                        </span>
                      </div>
                    )}
                  </td>
                  {role === 'librarian' && (
                    <td>
                      {!l.return_date ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                            <input
                              type="date"
                              title="Optional return date (leave blank for today, or pick a date past due_date to demo fine trigger)"
                              value={returnDates[l.loan_id] || ''}
                              onChange={(e) =>
                                setReturnDates({ ...returnDates, [l.loan_id]: e.target.value })
                              }
                              style={{ padding: '0.22rem 0.4rem', fontSize: '0.76rem' }}
                            />
                            <button
                              className="btn btn-success btn-sm"
                              onClick={() => handleReturn(l.loan_id)}
                            >
                              Return
                            </button>
                          </div>
                          <button
                            className="btn btn-secondary btn-sm"
                            disabled={l.renewal_count >= 2}
                            onClick={() => handleRenew(l.loan_id)}
                          >
                            Renew +7d (Weak Entity)
                          </button>
                        </div>
                      ) : (
                        <span className="muted">Completed</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {loans.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">
                    No loans match the selected filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
