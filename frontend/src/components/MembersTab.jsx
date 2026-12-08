import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function MembersTab({
  role,
  activeMemberId,
  notify,
  onMembersUpdated,
}) {
  const [members, setMembers] = useState([]);
  const [selectedId, setSelectedId] = useState(activeMemberId || 1);
  const [profile, setProfile] = useState(null);
  const [editingMember, setEditingMember] = useState(null);
  const [newPhone, setNewPhone] = useState('');
  const [newMember, setNewMember] = useState({
    name: '',
    email: '',
    department: 'CSE',
    phonesText: '',
  });

  const loadMembers = async () => {
    try {
      const rows = await api.getMembers();
      setMembers(rows);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const loadProfile = async (id) => {
    if (!id) return;
    try {
      const detail = await api.getMemberDetail(id);
      setProfile(detail);
      setEditingMember(null);
    } catch (err) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadMembers();
  }, []);

  useEffect(() => {
    if (role === 'member' && activeMemberId) {
      setSelectedId(activeMemberId);
    }
  }, [role, activeMemberId]);

  useEffect(() => {
    if (selectedId) {
      loadProfile(selectedId);
    }
  }, [selectedId]);

  const handleCreateMember = async (e) => {
    e.preventDefault();
    try {
      const phones = newMember.phonesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const created = await api.createMember({
        name: newMember.name,
        email: newMember.email,
        department: newMember.department,
        phone_numbers: phones,
      });
      notify('success', `Registered Member #${created.member_id} (${created.name}).`);
      setNewMember({ name: '', email: '', department: 'CSE', phonesText: '' });
      await loadMembers();
      setSelectedId(created.member_id);
      onMembersUpdated?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleUpdateMember = async (e) => {
    e.preventDefault();
    if (!profile || !editingMember) return;
    try {
      const updated = await api.updateMember(profile.member_id, editingMember);
      notify('success', `Updated Member #${updated.member_id} (${updated.name}).`);
      setEditingMember(null);
      await loadMembers();
      await loadProfile(profile.member_id);
      onMembersUpdated?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleDeleteMember = async (memberId) => {
    try {
      const res = await api.deleteMember(memberId);
      notify('success', res.message);
      const remaining = await api.getMembers();
      setMembers(remaining);
      if (remaining.length > 0) {
        setSelectedId(remaining[0].member_id);
      } else {
        setProfile(null);
      }
      onMembersUpdated?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleAddPhone = async (e) => {
    e.preventDefault();
    if (!newPhone.trim() || !selectedId) return;
    try {
      await api.addMemberPhone(selectedId, newPhone.trim());
      setNewPhone('');
      notify('success', 'Added phone tuple to MEMBER_PHONE (1NF multivalued attribute relation).');
      await loadMembers();
      await loadProfile(selectedId);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleRemovePhone = async (phone) => {
    try {
      await api.deleteMemberPhone(selectedId, phone);
      notify('success', `Removed phone ${phone} from MEMBER_PHONE.`);
      await loadMembers();
      await loadProfile(selectedId);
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
              <h2 className="card-title">Register Library Member (`MEMBER` + `MEMBER_PHONE`)</h2>
              <p className="card-subtitle">
                Register a member with 2+ phones and 0 loans, then click <strong>Delete Member</strong>{' '}
                to demonstrate `ON DELETE CASCADE` on `MEMBER_PHONE` (vs `ON DELETE RESTRICT` on members with loans)!
              </p>
            </div>
          </div>
          <form onSubmit={handleCreateMember}>
            <div className="form-grid">
              <div className="field">
                <label>Full Name</label>
                <input
                  required
                  placeholder="Meera Krishnan"
                  value={newMember.name}
                  onChange={(e) => setNewMember({ ...newMember, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>College Email (`UNIQUE`)</label>
                <input
                  required
                  type="email"
                  placeholder="meera.k@student.college.edu.in"
                  value={newMember.email}
                  onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Department</label>
                <input
                  required
                  value={newMember.department}
                  onChange={(e) => setNewMember({ ...newMember, department: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Phone Numbers (comma-separated)</label>
                <input
                  placeholder="+91-9845012345, +91-8022334455"
                  value={newMember.phonesText}
                  onChange={(e) => setNewMember({ ...newMember, phonesText: e.target.value })}
                />
              </div>
              <div className="field" style={{ justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary">
                  Register Member
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <div className={role === 'librarian' ? 'split-grid' : ''}>
        {role === 'librarian' && (
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: '0.75rem' }}>
              Member Directory ({members.length})
            </h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>ID & Name</th>
                    <th>Dept</th>
                    <th>Phones (`MEMBER_PHONE`)</th>
                    <th>Active Loans</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr
                      key={m.member_id}
                      className={`clickable-row ${
                        selectedId === m.member_id ? 'selected-row' : ''
                      }`}
                      onClick={() => setSelectedId(m.member_id)}
                    >
                      <td>
                        <strong>
                          #{m.member_id} {m.name}
                        </strong>
                        <div className="muted">{m.email}</div>
                      </td>
                      <td>
                        <span className="badge badge-indigo">{m.department}</span>
                      </td>
                      <td>
                        {m.phone_numbers.length > 0
                          ? m.phone_numbers.join(', ')
                          : 'No phone recorded'}
                      </td>
                      <td>
                        <span className="badge badge-slate">{m.active_loans} active</span>
                        {m.unpaid_fine_total > 0 && (
                          <div style={{ marginTop: '3px' }}>
                            <span className="badge badge-red">
                              Rs. {Number(m.unpaid_fine_total).toFixed(2)} unpaid
                            </span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Member Detail, SQL Function Summary, Edit/Delete CRUD & Multivalued Phones */}
        <div className="card">
          {profile ? (
            <>
              <div className="card-header">
                <div>
                  <span className="badge badge-indigo">{profile.department}</span>
                  <h3 className="card-title" style={{ marginTop: '0.35rem' }}>
                    #{profile.member_id} {profile.name}
                  </h3>
                  <p className="card-subtitle">
                    {profile.email} · Joined {profile.joined_on}
                  </p>
                </div>
                {role === 'librarian' && (
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        setEditingMember({
                          name: profile.name,
                          email: profile.email,
                          department: profile.department,
                        })
                      }
                    >
                      Edit Member
                    </button>
                    <button
                      className="btn btn-danger btn-sm"
                      title="Demonstrates ON DELETE RESTRICT (if loans/reservations exist) vs ON DELETE CASCADE (deletes MEMBER_PHONE rows)"
                      onClick={() => handleDeleteMember(profile.member_id)}
                    >
                      Delete Member
                    </button>
                  </div>
                )}
              </div>

              {profile.summary_udf && (
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.45rem',
                    marginBottom: '0.85rem',
                  }}
                >
                  <span className="badge badge-slate">
                    UDF Total Loans: {profile.summary_udf.total_loans}
                  </span>
                  <span className="badge badge-green">
                    Active: {profile.summary_udf.active_loans}
                  </span>
                  <span className="badge badge-indigo">
                    Active Holds: {profile.summary_udf.active_reservations}
                  </span>
                  <span className="badge badge-amber">
                    Paid Fines: Rs. {Number(profile.summary_udf.paid_fines_total).toFixed(0)}
                  </span>
                  <span className="badge badge-red">
                    Unpaid Fines: Rs. {Number(profile.summary_udf.unpaid_fines_total).toFixed(0)}
                  </span>
                </div>
              )}

              {role === 'librarian' && editingMember && (
                <form
                  onSubmit={handleUpdateMember}
                  style={{
                    background: 'var(--surface-alt)',
                    padding: '0.8rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    marginBottom: '0.85rem',
                  }}
                >
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                    Edit Member (`UPDATE member`)
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label>Name</label>
                      <input
                        required
                        value={editingMember.name}
                        onChange={(e) =>
                          setEditingMember({ ...editingMember, name: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Email</label>
                      <input
                        type="email"
                        required
                        value={editingMember.email}
                        onChange={(e) =>
                          setEditingMember({ ...editingMember, email: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Department</label>
                      <input
                        required
                        value={editingMember.department}
                        onChange={(e) =>
                          setEditingMember({ ...editingMember, department: e.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.55rem' }}>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save Member
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setEditingMember(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div
                style={{
                  background: 'var(--surface-alt)',
                  padding: '0.8rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  marginBottom: '1rem',
                }}
              >
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Multivalued Phone Numbers (`MEMBER_PHONE` 1NF Table — `ON DELETE CASCADE`)
                </div>
                <div>
                  {profile.phone_numbers.map((ph) => (
                    <span key={ph} className="phone-chip">
                      {ph}
                      <button
                        type="button"
                        title="Delete phone row"
                        onClick={() => handleRemovePhone(ph)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {profile.phone_numbers.length === 0 && (
                    <span className="muted">No phone numbers stored.</span>
                  )}
                </div>
                <form
                  onSubmit={handleAddPhone}
                  style={{ display: 'flex', gap: '0.45rem', marginTop: '0.55rem' }}
                >
                  <input
                    placeholder="+91-9900112233"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                  />
                  <button type="submit" className="btn btn-secondary btn-sm">
                    + Add Phone
                  </button>
                </form>
              </div>

              <h4 style={{ margin: '0.7rem 0 0.4rem', fontSize: '0.88rem' }}>
                Member Loans ({profile.loans.length})
              </h4>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Loan</th>
                      <th>Book (Copy)</th>
                      <th>Due / Return</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.loans.map((l) => (
                      <tr key={l.loan_id}>
                        <td>#{l.loan_id}</td>
                        <td>
                          {l.title} <span className="muted">(Copy #{l.copy_id})</span>
                        </td>
                        <td>
                          Due {l.due_date}
                          {l.return_date && <div className="muted">Ret {l.return_date}</div>}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              l.loan_status === 'OVERDUE'
                                ? 'badge-red'
                                : l.loan_status === 'ACTIVE'
                                ? 'badge-green'
                                : 'badge-slate'
                            }`}
                          >
                            {l.loan_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {profile.loans.length === 0 && (
                      <tr>
                        <td colSpan={4} className="muted">
                          No loans recorded for this member.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="muted">Select a member to view details.</p>
          )}
        </div>
      </div>
    </div>
  );
}
