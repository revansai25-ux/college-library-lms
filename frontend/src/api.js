const API_BASE = import.meta.env.VITE_API_BASE || '/api';

let telemetryListener = null;
export function onApiActivity(fn) {
  telemetryListener = fn;
}

async function request(path, options = {}) {
  const skipNotify = Boolean(options.skipTelemetry);
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!skipNotify && telemetryListener) {
    telemetryListener();
  }
  if (!res.ok) {
    const err = new Error(data.error || `Request failed with status ${res.status}`);
    err.status = res.status;
    err.details = data;
    throw err;
  }
  return data;
}

export const api = {
  getDashboard: () => request('/reports/dashboard'),
  getAnalytics: () => request('/reports/analytics', { skipTelemetry: true }),
  getSqlLog: () => request('/reports/sql-log', { skipTelemetry: true }),
  clearSqlLog: () =>
    request('/reports/sql-log', { method: 'DELETE', skipTelemetry: true }),
  getAuditLog: () => request('/reports/audit-log', { skipTelemetry: true }),
  resetDemo: () => request('/reports/reset-demo', { method: 'POST' }),

  // Catalog & Copies
  getCatalogMeta: () => request('/catalog/meta'),
  getBooks: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/catalog/books${qs ? `?${qs}` : ''}`);
  },
  getBookDetail: (isbn) => request(`/catalog/books/${encodeURIComponent(isbn)}`),
  createBook: (body) =>
    request('/catalog/books', { method: 'POST', body: JSON.stringify(body) }),
  updateBook: (isbn, body) =>
    request(`/catalog/books/${encodeURIComponent(isbn)}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteBook: (isbn) =>
    request(`/catalog/books/${encodeURIComponent(isbn)}`, { method: 'DELETE' }),
  createPublisher: (body) =>
    request('/catalog/publishers', { method: 'POST', body: JSON.stringify(body) }),
  createCategory: (body) =>
    request('/catalog/categories', { method: 'POST', body: JSON.stringify(body) }),
  createAuthor: (body) =>
    request('/catalog/authors', { method: 'POST', body: JSON.stringify(body) }),
  getCopies: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/catalog/copies${qs ? `?${qs}` : ''}`);
  },
  createCopy: (body) =>
    request('/catalog/copies', { method: 'POST', body: JSON.stringify(body) }),
  updateCopy: (copyId, body) =>
    request(`/catalog/copies/${copyId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteCopy: (copyId) =>
    request(`/catalog/copies/${copyId}`, { method: 'DELETE' }),

  // Members & Multivalued Phones
  getMembers: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/members${qs ? `?${qs}` : ''}`);
  },
  getMemberDetail: (memberId) => request(`/members/${memberId}`),
  createMember: (body) =>
    request('/members', { method: 'POST', body: JSON.stringify(body) }),
  updateMember: (memberId, body) =>
    request(`/members/${memberId}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteMember: (memberId) =>
    request(`/members/${memberId}`, { method: 'DELETE' }),
  addMemberPhone: (memberId, phone_number) =>
    request(`/members/${memberId}/phones`, {
      method: 'POST',
      body: JSON.stringify({ phone_number }),
    }),
  deleteMemberPhone: (memberId, phone) =>
    request(`/members/${memberId}/phones/${encodeURIComponent(phone)}`, {
      method: 'DELETE',
    }),

  // Circulation: Librarians, Loans (Stored Procedures), Weak-Entity Renewals, FIFO Reservations
  getLibrarians: () => request('/circulation/librarians'),
  getLoans: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/circulation/loans${qs ? `?${qs}` : ''}`);
  },
  checkoutLoan: (body) =>
    request('/circulation/loans', { method: 'POST', body: JSON.stringify(body) }),
  returnLoan: (loanId, body = {}) =>
    request(`/circulation/loans/${loanId}/return`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  renewLoan: (loanId, body = {}) =>
    request(`/circulation/loans/${loanId}/renew`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getReservations: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/circulation/reservations${qs ? `?${qs}` : ''}`);
  },
  createReservation: (body) =>
    request('/circulation/reservations', { method: 'POST', body: JSON.stringify(body) }),
  updateReservation: (reservationId, status) =>
    request(`/circulation/reservations/${reservationId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  // Fines
  getFines: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/fines${qs ? `?${qs}` : ''}`);
  },
  payFine: (fineId) => request(`/fines/${fineId}/pay`, { method: 'POST' }),
  waiveFine: (fineId) => request(`/fines/${fineId}/waive`, { method: 'POST' }),

  // Suppliers & Supply
  getSuppliers: () => request('/suppliers'),
  createSupplier: (body) =>
    request('/suppliers', { method: 'POST', body: JSON.stringify(body) }),
  getSupplies: () => request('/suppliers/supplies'),
  createSupply: (body) =>
    request('/suppliers/supplies', { method: 'POST', body: JSON.stringify(body) }),

  // Reports, Relational Division & EXPLAIN
  getShowcaseReports: () => request('/reports/showcase'),
  getDivisionReport: (category_id) =>
    request(`/reports/division?category_id=${encodeURIComponent(category_id)}`),
  getExplainPlan: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/reports/explain${qs ? `?${qs}` : ''}`);
  },
};
