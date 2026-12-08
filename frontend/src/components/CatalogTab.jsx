import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function CatalogTab({ role, activeMemberId, notify, onDataChanged }) {
  const [books, setBooks] = useState([]);
  const [meta, setMeta] = useState({ publishers: [], categories: [], authors: [] });
  const [search, setSearch] = useState('');
  const [searchMode, setSearchMode] = useState('ilike'); // 'ilike' | 'fts'
  const [categoryId, setCategoryId] = useState('');
  const [availability, setAvailability] = useState('');
  const [selectedIsbn, setSelectedIsbn] = useState('');
  const [bookDetail, setBookDetail] = useState(null);
  const [showAddBook, setShowAddBook] = useState(false);
  const [editingBook, setEditingBook] = useState(null);

  const [newBook, setNewBook] = useState({
    isbn: '',
    title: '',
    edition: '1st Edition',
    publication_year: 2024,
    language: 'English',
    publisher_id: '',
    category_id: '',
    selectedAuthors: [],
    initial_copies: 2,
    shelf_location: 'RACK-A3-S1',
  });
  const [quickAuthor, setQuickAuthor] = useState('');

  const [newCopy, setNewCopy] = useState({
    shelf_location: 'RACK-A1-S2',
    condition: 'NEW',
  });

  const loadMetaAndBooks = async () => {
    try {
      const [metaData, bookRows] = await Promise.all([
        api.getCatalogMeta(),
        api.getBooks({
          search,
          category_id: categoryId,
          availability,
          search_mode: searchMode,
        }),
      ]);
      setMeta(metaData);
      setBooks(bookRows);
      if (!selectedIsbn && bookRows.length > 0) {
        setSelectedIsbn(bookRows[0].isbn);
      } else if (
        selectedIsbn &&
        !bookRows.some((b) => b.isbn === selectedIsbn) &&
        bookRows.length > 0
      ) {
        setSelectedIsbn(bookRows[0].isbn);
      }
    } catch (err) {
      notify('error', err.message);
    }
  };

  const loadBookDetail = async (isbn) => {
    if (!isbn) {
      setBookDetail(null);
      return;
    }
    try {
      const detail = await api.getBookDetail(isbn);
      setBookDetail(detail);
      setEditingBook(null);
    } catch (err) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadMetaAndBooks();
  }, [search, searchMode, categoryId, availability]);

  useEffect(() => {
    if (selectedIsbn) {
      loadBookDetail(selectedIsbn);
    }
  }, [selectedIsbn]);

  const handleReserve = async (isbn) => {
    try {
      await api.createReservation({ member_id: activeMemberId, isbn });
      notify('success', `Active reservation placed on ISBN ${isbn} for Member #${activeMemberId}.`);
      await loadMetaAndBooks();
      await loadBookDetail(isbn);
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleCreateAuthor = async () => {
    if (!quickAuthor.trim()) return;
    try {
      const created = await api.createAuthor({ name: quickAuthor.trim() });
      setQuickAuthor('');
      const metaData = await api.getCatalogMeta();
      setMeta(metaData);
      setNewBook((prev) => ({
        ...prev,
        selectedAuthors: [...prev.selectedAuthors, created.author_id],
      }));
      notify('success', `Added author "${created.name}".`);
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleCreateBook = async (e) => {
    e.preventDefault();
    try {
      const created = await api.createBook({
        ...newBook,
        author_ids: newBook.selectedAuthors,
      });
      notify('success', `Created book "${created.title}" (${created.isbn}).`);
      setShowAddBook(false);
      setNewBook({
        isbn: '',
        title: '',
        edition: '1st Edition',
        publication_year: 2024,
        language: 'English',
        publisher_id: '',
        category_id: '',
        selectedAuthors: [],
        initial_copies: 2,
        shelf_location: 'RACK-A3-S1',
      });
      await loadMetaAndBooks();
      setSelectedIsbn(created.isbn);
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const startEditingBook = () => {
    if (!bookDetail) return;
    setEditingBook({
      title: bookDetail.title,
      edition: bookDetail.edition,
      publication_year: bookDetail.publication_year,
      language: bookDetail.language || 'English',
      publisher_id: bookDetail.publisher_id,
      category_id: bookDetail.category_id,
      author_ids: (bookDetail.author_list || []).map((a) => a.author_id),
    });
  };

  const handleUpdateBook = async (e) => {
    e.preventDefault();
    if (!bookDetail || !editingBook) return;
    try {
      await api.updateBook(bookDetail.isbn, editingBook);
      notify('success', `Updated BOOK metadata & BOOK_AUTHOR links for ISBN ${bookDetail.isbn}.`);
      setEditingBook(null);
      await loadMetaAndBooks();
      await loadBookDetail(bookDetail.isbn);
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleDeleteBook = async (isbn) => {
    try {
      const res = await api.deleteBook(isbn);
      notify('success', res.message);
      setSelectedIsbn('');
      setBookDetail(null);
      await loadMetaAndBooks();
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleAddCopy = async (e) => {
    e.preventDefault();
    if (!selectedIsbn) return;
    try {
      const copy = await api.createCopy({
        isbn: selectedIsbn,
        shelf_location: newCopy.shelf_location,
        condition: newCopy.condition,
      });
      notify('success', `Added Physical Copy #${copy.copy_id} (Copy No. ${copy.copy_number}).`);
      await loadMetaAndBooks();
      await loadBookDetail(selectedIsbn);
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleConditionChange = async (copyId, condition) => {
    try {
      await api.updateCopy(copyId, { condition });
      notify('success', `Updated Copy #${copyId} condition to ${condition}.`);
      await loadMetaAndBooks();
      await loadBookDetail(selectedIsbn);
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleDeleteCopy = async (copyId) => {
    try {
      const res = await api.deleteCopy(copyId);
      notify('success', res.message);
      await loadMetaAndBooks();
      await loadBookDetail(selectedIsbn);
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  return (
    <div>
      {role === 'librarian' && showAddBook && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Add New Bibliographic Title (BOOK + BOOK_AUTHOR + BOOK_COPY)</h3>
              <p className="card-subtitle">
                Set Initial Physical Copies to 0 if you want to demo `DELETE FROM book` (`ON DELETE CASCADE` on `BOOK_AUTHOR`), or &gt; 0 to demo `ON DELETE RESTRICT` via `BOOK_COPY`!
              </p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={() => setShowAddBook(false)}>
              Close
            </button>
          </div>
          <form onSubmit={handleCreateBook}>
            <div className="form-grid">
              <div className="field">
                <label>ISBN (Primary Key)</label>
                <input
                  required
                  placeholder="978-0132350884"
                  value={newBook.isbn}
                  onChange={(e) => setNewBook({ ...newBook, isbn: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Title</label>
                <input
                  required
                  placeholder="Clean Architecture"
                  value={newBook.title}
                  onChange={(e) => setNewBook({ ...newBook, title: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Edition</label>
                <input
                  value={newBook.edition}
                  onChange={(e) => setNewBook({ ...newBook, edition: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Publication Year</label>
                <input
                  type="number"
                  required
                  value={newBook.publication_year}
                  onChange={(e) => setNewBook({ ...newBook, publication_year: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Language (ALTER TABLE col)</label>
                <select
                  value={newBook.language}
                  onChange={(e) => setNewBook({ ...newBook, language: e.target.value })}
                >
                  <option value="English">English</option>
                  <option value="Kannada">Kannada</option>
                  <option value="Hindi">Hindi</option>
                  <option value="German">German</option>
                  <option value="French">French</option>
                </select>
              </div>
              <div className="field">
                <label>Publisher (FK)</label>
                <select
                  required
                  value={newBook.publisher_id}
                  onChange={(e) => setNewBook({ ...newBook, publisher_id: e.target.value })}
                >
                  <option value="">Select publisher...</option>
                  {meta.publishers.map((p) => (
                    <option key={p.publisher_id} value={p.publisher_id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Category (FK)</label>
                <select
                  required
                  value={newBook.category_id}
                  onChange={(e) => setNewBook({ ...newBook, category_id: e.target.value })}
                >
                  <option value="">Select category...</option>
                  {meta.categories.map((c) => (
                    <option key={c.category_id} value={c.category_id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Initial Physical Copies</label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  value={newBook.initial_copies}
                  onChange={(e) => setNewBook({ ...newBook, initial_copies: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Initial Shelf Location</label>
                <input
                  value={newBook.shelf_location}
                  onChange={(e) => setNewBook({ ...newBook, shelf_location: e.target.value })}
                />
              </div>
            </div>

            <div style={{ marginTop: '0.85rem' }} className="two-col">
              <div className="field">
                <label>Authors (M:N via BOOK_AUTHOR — hold Ctrl/Cmd to multi-select)</label>
                <select
                  multiple
                  size={4}
                  value={newBook.selectedAuthors}
                  onChange={(e) =>
                    setNewBook({
                      ...newBook,
                      selectedAuthors: Array.from(e.target.selectedOptions, (o) => Number(o.value)),
                    })
                  }
                >
                  {meta.authors.map((a) => (
                    <option key={a.author_id} value={a.author_id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Quick-Add New Author</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    placeholder="e.g. Robert C. Martin"
                    value={quickAuthor}
                    onChange={(e) => setQuickAuthor(e.target.value)}
                  />
                  <button type="button" className="btn btn-secondary" onClick={handleCreateAuthor}>
                    + Author
                  </button>
                </div>
                <div style={{ marginTop: '0.9rem' }}>
                  <button type="submit" className="btn btn-primary">
                    Save Book Title & Generate Copies
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      <div className="split-grid">
        {/* Left pane: Catalog Search backed by catalog_summary VIEW + optional GIN FTS */}
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Library Catalog (`catalog_summary` View)</h2>
              <p className="card-subtitle">
                Supports both `ILIKE` substring matching and `GIN` Full-Text Search (`idx_book_fts_gin`).
              </p>
            </div>
            {role === 'librarian' && !showAddBook && (
              <button className="btn btn-primary btn-sm" onClick={() => setShowAddBook(true)}>
                + Add Book Title
              </button>
            )}
          </div>

          <div className="filter-bar">
            <input
              style={{ flex: '1 1 200px' }}
              placeholder={
                searchMode === 'fts'
                  ? 'Full-Text GIN Search (e.g. Database OR Algorithms)...'
                  : 'Search ISBN, title, author, publisher...'
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              value={searchMode}
              onChange={(e) => setSearchMode(e.target.value)}
              title="Toggle between ILIKE and GIN Full-Text Index search"
            >
              <option value="ilike">Mode: ILIKE</option>
              <option value="fts">Mode: GIN FTS</option>
            </select>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">All Categories</option>
              {meta.categories.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select value={availability} onChange={(e) => setAvailability(e.target.value)}>
              <option value="">Any Stock</option>
              <option value="available">Available (&gt; 0)</option>
              <option value="unavailable">0 Available</option>
            </select>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Title & Authors</th>
                  <th>Category</th>
                  <th>Copies (Avail / Total)</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {books.map((b) => (
                  <tr
                    key={b.isbn}
                    className={`clickable-row ${selectedIsbn === b.isbn ? 'selected-row' : ''}`}
                    onClick={() => setSelectedIsbn(b.isbn)}
                  >
                    <td>
                      <strong>{b.title}</strong>
                      <div className="muted">
                        {b.authors} · {b.edition} ({b.publication_year}) · <code>{b.isbn}</code>
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-indigo">{b.category_name}</span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          b.available_copies > 0 ? 'badge-green' : 'badge-red'
                        }`}
                      >
                        {b.available_copies} / {b.total_copies} available
                      </span>
                      {b.active_reservations > 0 && (
                        <div className="muted" style={{ fontSize: '0.74rem', marginTop: '2px' }}>
                          {b.active_reservations} in FIFO waitlist
                        </div>
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleReserve(b.isbn)}
                        title={`Reserve title as Member #${activeMemberId}`}
                      >
                        Reserve
                      </button>
                    </td>
                  </tr>
                ))}
                {books.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      No matching titles found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right pane: Book Details, UPDATE/DELETE CRUD & Physical Copies */}
        <div className="card">
          {bookDetail ? (
            <>
              <div className="card-header">
                <div>
                  <span className="badge badge-indigo">{bookDetail.category_name}</span>{' '}
                  <span className="badge badge-slate">{bookDetail.language || 'English'}</span>
                  <h3 className="card-title" style={{ marginTop: '0.35rem' }}>
                    {bookDetail.title}
                  </h3>
                  <p className="card-subtitle">
                    ISBN: <code>{bookDetail.isbn}</code> · {bookDetail.publisher_name} (
                    {bookDetail.publication_year})
                  </p>
                  <p className="card-subtitle">Authors: {bookDetail.authors}</p>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => handleReserve(bookDetail.isbn)}
                  >
                    Reserve (#{activeMemberId})
                  </button>
                  {role === 'librarian' && (
                    <>
                      <button className="btn btn-secondary btn-sm" onClick={startEditingBook}>
                        Edit Title
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDeleteBook(bookDetail.isbn)}
                        title="Demonstrates ON DELETE RESTRICT if copies/supplies exist, or ON DELETE CASCADE on BOOK_AUTHOR"
                      >
                        Delete Title
                      </button>
                    </>
                  )}
                </div>
              </div>

              {role === 'librarian' && editingBook && (
                <form
                  onSubmit={handleUpdateBook}
                  style={{
                    background: 'var(--surface-alt)',
                    padding: '0.85rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    marginBottom: '0.9rem',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.83rem', marginBottom: '0.5rem' }}>
                    Edit Book Metadata (`UPDATE book` + `BOOK_AUTHOR`)
                  </div>
                  <div className="form-grid">
                    <div className="field">
                      <label>Title</label>
                      <input
                        required
                        value={editingBook.title}
                        onChange={(e) =>
                          setEditingBook({ ...editingBook, title: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Edition</label>
                      <input
                        value={editingBook.edition}
                        onChange={(e) =>
                          setEditingBook({ ...editingBook, edition: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Year</label>
                      <input
                        type="number"
                        required
                        value={editingBook.publication_year}
                        onChange={(e) =>
                          setEditingBook({
                            ...editingBook,
                            publication_year: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Language</label>
                      <select
                        value={editingBook.language}
                        onChange={(e) =>
                          setEditingBook({ ...editingBook, language: e.target.value })
                        }
                      >
                        {['English', 'Kannada', 'Hindi', 'German', 'French'].map((l) => (
                          <option key={l} value={l}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>Publisher</label>
                      <select
                        value={editingBook.publisher_id}
                        onChange={(e) =>
                          setEditingBook({ ...editingBook, publisher_id: e.target.value })
                        }
                      >
                        {meta.publishers.map((p) => (
                          <option key={p.publisher_id} value={p.publisher_id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>Category</label>
                      <select
                        value={editingBook.category_id}
                        onChange={(e) =>
                          setEditingBook({ ...editingBook, category_id: e.target.value })
                        }
                      >
                        {meta.categories.map((c) => (
                          <option key={c.category_id} value={c.category_id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.65rem' }}>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save Changes
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setEditingBook(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <h4 style={{ margin: '0.75rem 0 0.45rem', fontSize: '0.9rem' }}>
                Physical Copies (`BOOK_COPY` — {bookDetail.copies.length} total)
              </h4>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Copy ID</th>
                      <th>Shelf</th>
                      <th>Condition</th>
                      <th>Derived Status</th>
                      {role === 'librarian' && <th>Delete</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {bookDetail.copies.map((cp) => (
                      <tr key={cp.copy_id}>
                        <td>
                          <strong>#{cp.copy_id}</strong>{' '}
                          <span className="muted">(Copy {cp.copy_number})</span>
                        </td>
                        <td>
                          <code>{cp.shelf_location}</code>
                        </td>
                        <td>
                          {role === 'librarian' ? (
                            <select
                              value={cp.condition}
                              onChange={(e) => handleConditionChange(cp.copy_id, e.target.value)}
                              style={{ padding: '0.2rem 0.4rem', fontSize: '0.78rem' }}
                            >
                              {['NEW', 'GOOD', 'FAIR', 'WORN', 'DAMAGED'].map((cond) => (
                                <option key={cond} value={cond}>
                                  {cond}
                                </option>
                              ))}
                            </select>
                          ) : (
                            cp.condition
                          )}
                        </td>
                        <td>
                          {cp.derived_status === 'AVAILABLE' && (
                            <span className="badge badge-green">AVAILABLE</span>
                          )}
                          {cp.derived_status === 'ON_LOAN' && (
                            <div>
                              <span className="badge badge-amber">ON LOAN</span>
                              <div className="muted" style={{ fontSize: '0.73rem' }}>
                                {cp.borrower_name} (due {cp.active_due_date})
                              </div>
                            </div>
                          )}
                          {cp.derived_status === 'DAMAGED' && (
                            <span className="badge badge-red">DAMAGED (Blocked)</span>
                          )}
                        </td>
                        {role === 'librarian' && (
                          <td>
                            <button
                              className="btn btn-danger btn-sm"
                              title="Delete physical copy (demonstrates ON DELETE RESTRICT if copy has loan history)"
                              onClick={() => handleDeleteCopy(cp.copy_id)}
                            >
                              ×
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {bookDetail.reservations?.some((r) => r.status === 'ACTIVE') && (
                <div style={{ marginTop: '0.8rem' }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.3rem' }}>
                    Active FIFO Reservation Queue (Protected by `trg_enforce_loan_assertions`):
                  </div>
                  {bookDetail.reservations
                    .filter((r) => r.status === 'ACTIVE')
                    .map((r) => (
                      <span
                        key={r.reservation_id}
                        className="badge badge-indigo"
                        style={{ marginRight: '0.4rem' }}
                      >
                        Queue #{r.queue_position}: {r.member_name} (#{r.member_id})
                      </span>
                    ))}
                </div>
              )}

              {role === 'librarian' && (
                <form
                  onSubmit={handleAddCopy}
                  style={{
                    marginTop: '0.95rem',
                    paddingTop: '0.85rem',
                    borderTop: '1px solid var(--border)',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.55rem',
                    alignItems: 'flex-end',
                  }}
                >
                  <div className="field">
                    <label>New Copy Shelf</label>
                    <input
                      required
                      value={newCopy.shelf_location}
                      onChange={(e) => setNewCopy({ ...newCopy, shelf_location: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Condition</label>
                    <select
                      value={newCopy.condition}
                      onChange={(e) => setNewCopy({ ...newCopy, condition: e.target.value })}
                    >
                      <option value="NEW">NEW</option>
                      <option value="GOOD">GOOD</option>
                      <option value="FAIR">FAIR</option>
                    </select>
                  </div>
                  <button type="submit" className="btn btn-secondary">
                    + Add Physical Copy
                  </button>
                </form>
              )}
            </>
          ) : (
            <p className="muted">Select a book from the catalog to inspect its physical copies.</p>
          )}
        </div>
      </div>
    </div>
  );
}
