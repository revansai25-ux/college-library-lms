import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function ReservationsTab({
  role,
  activeMemberId,
  members,
  notify,
  onDataChanged,
}) {
  const [reservations, setReservations] = useState([]);
  const [books, setBooks] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [form, setForm] = useState({
    member_id: activeMemberId || '',
    isbn: '',
  });

  const loadData = async () => {
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (role === 'member' && activeMemberId) params.member_id = activeMemberId;

      const [resRows, bookRows] = await Promise.all([
        api.getReservations(params),
        api.getBooks(),
      ]);
      setReservations(resRows);
      setBooks(bookRows);

      setForm((prev) => ({
        member_id: role === 'member' ? activeMemberId : prev.member_id || activeMemberId || '',
        isbn: prev.isbn || (bookRows[0]?.isbn ?? ''),
      }));
    } catch (err) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter, role, activeMemberId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const memberId = role === 'member' ? activeMemberId : Number(form.member_id);
      const created = await api.createReservation({
        member_id: memberId,
        isbn: form.isbn,
      });
      notify(
        'success',
        `Created Reservation #${created.reservation_id} (Status: ACTIVE) on ISBN ${created.isbn}.`
      );
      await loadData();
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleStatusUpdate = async (reservationId, status) => {
    try {
      await api.updateReservation(reservationId, status);
      notify('success', `Reservation #${reservationId} marked as ${status}.`);
      await loadData();
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  return (
    <div>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Place a Title-Level Reservation (`RESERVATION` + FIFO Queue)</h2>
            <p className="card-subtitle">
              Reservations apply to `BOOK(isbn)`. Trigger `trg_enforce_loan_assertions` enforces FIFO
              waitlist priority when active holds &ge; available copies!
            </p>
          </div>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            {role === 'librarian' && (
              <div className="field">
                <label>Member</label>
                <select
                  required
                  value={form.member_id}
                  onChange={(e) => setForm({ ...form, member_id: e.target.value })}
                >
                  {members.map((m) => (
                    <option key={m.member_id} value={m.member_id}>
                      #{m.member_id} {m.name} ({m.department})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field" style={{ gridColumn: 'span 2' }}>
              <label>Book Title (ISBN)</label>
              <select
                required
                value={form.isbn}
                onChange={(e) => setForm({ ...form, isbn: e.target.value })}
              >
                {books.map((b) => (
                  <option key={b.isbn} value={b.isbn}>
                    {b.title} ({b.isbn}) — {b.available_copies}/{b.total_copies} copies available
                  </option>
                ))}
              </select>
            </div>

            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary">
                Place Reservation
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">
              {role === 'member' ? 'My Reservations & Waitlist Position' : 'Title Reservations & FIFO Waitlist Queue'}
            </h2>
            <p className="card-subtitle">
              Ordered FIFO per ISBN (`ROW_NUMBER() OVER (PARTITION BY isbn ORDER BY reservation_date, reservation_id)`).
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            {['', 'ACTIVE', 'FULFILLED', 'CANCELLED'].map((st) => (
              <button
                key={st}
                className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setStatusFilter(st)}
              >
                {st || 'All'}
              </button>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Book Title & ISBN</th>
                <th>Member</th>
                <th>Reserved On</th>
                <th>FIFO Waitlist</th>
                <th>Copy Availability</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {reservations.map((r) => (
                <tr key={r.reservation_id}>
                  <td>
                    <strong>#{r.reservation_id}</strong>
                  </td>
                  <td>
                    <strong>{r.title}</strong>
                    <div className="muted">
                      <code>{r.isbn}</code>
                    </div>
                  </td>
                  <td>
                    {r.member_name} <span className="muted">(#{r.member_id} · {r.department})</span>
                  </td>
                  <td>{r.reservation_date}</td>
                  <td>
                    {r.fifo_position ? (
                      <span
                        className={`badge ${
                          r.fifo_position === 1 ? 'badge-green' : 'badge-amber'
                        }`}
                      >
                        Queue #{r.fifo_position}
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    <span
                      className={`badge ${
                        r.available_copies > 0 ? 'badge-green' : 'badge-amber'
                      }`}
                    >
                      {r.available_copies} / {r.total_copies} available
                    </span>
                  </td>
                  <td>
                    {r.status === 'ACTIVE' && <span className="badge badge-indigo">ACTIVE</span>}
                    {r.status === 'FULFILLED' && (
                      <span className="badge badge-green">FULFILLED</span>
                    )}
                    {r.status === 'CANCELLED' && (
                      <span className="badge badge-slate">CANCELLED</span>
                    )}
                  </td>
                  <td>
                    {r.status === 'ACTIVE' ? (
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {role === 'librarian' && (
                          <button
                            className="btn btn-success btn-sm"
                            onClick={() => handleStatusUpdate(r.reservation_id, 'FULFILLED')}
                          >
                            Fulfill
                          </button>
                        )}
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => handleStatusUpdate(r.reservation_id, 'CANCELLED')}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {reservations.length === 0 && (
                <tr>
                  <td colSpan={8} className="muted">
                    No reservations found.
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
