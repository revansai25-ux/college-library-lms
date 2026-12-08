import React, { useEffect, useState } from 'react';
import { api } from '../api';

export default function SuppliersTab({ role, notify, onDataChanged }) {
  const [suppliers, setSuppliers] = useState([]);
  const [supplies, setSupplies] = useState([]);
  const [books, setBooks] = useState([]);

  const [newSupplier, setNewSupplier] = useState({
    name: '',
    contact_number: '',
    email: '',
    address: '',
  });

  const [newSupply, setNewSupply] = useState({
    supplier_id: '',
    isbn: '',
    unit_cost: 650,
    quantity: 2,
    create_copies: true,
    shelf_location: 'RACK-NEW-S1',
  });

  const loadData = async () => {
    try {
      const [supRows, supplyRows, bookRows] = await Promise.all([
        api.getSuppliers(),
        api.getSupplies(),
        api.getBooks(),
      ]);
      setSuppliers(supRows);
      setSupplies(supplyRows);
      setBooks(bookRows);
      setNewSupply((prev) => ({
        ...prev,
        supplier_id: prev.supplier_id || (supRows[0]?.supplier_id ?? ''),
        isbn: prev.isbn || (bookRows[0]?.isbn ?? ''),
      }));
    } catch (err) {
      notify('error', err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddSupplier = async (e) => {
    e.preventDefault();
    try {
      const created = await api.createSupplier(newSupplier);
      notify('success', `Added Supplier #${created.supplier_id} (${created.name}).`);
      setNewSupplier({ name: '', contact_number: '', email: '', address: '' });
      await loadData();
    } catch (err) {
      notify('error', err.message);
    }
  };

  const handleAddSupply = async (e) => {
    e.preventDefault();
    try {
      const res = await api.createSupply({
        ...newSupply,
        supplier_id: Number(newSupply.supplier_id),
        unit_cost: Number(newSupply.unit_cost),
        quantity: Number(newSupply.quantity),
      });
      notify(
        'success',
        `Recorded supply batch (${res.supply.quantity} units of ${res.supply.isbn})${
          res.created_copies.length
            ? ` and generated ${res.created_copies.length} physical BOOK_COPY row(s)!`
            : '.'
        }`
      );
      await loadData();
      onDataChanged?.();
    } catch (err) {
      notify('error', err.message);
    }
  };

  return (
    <div>
      {role === 'librarian' && (
        <div className="two-col">
          <div className="card">
            <h3 className="card-title">Add Vendor (`SUPPLIER`)</h3>
            <p className="card-subtitle" style={{ marginBottom: '0.8rem' }}>
              Stores library vendor contact details with `UNIQUE` email constraint.
            </p>
            <form onSubmit={handleAddSupplier} className="form-grid">
              <div className="field">
                <label>Supplier Name</label>
                <input
                  required
                  placeholder="Universal Book Distributors"
                  value={newSupplier.name}
                  onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Contact Number</label>
                <input
                  required
                  placeholder="+91-80-22223333"
                  value={newSupplier.contact_number}
                  onChange={(e) =>
                    setNewSupplier({ ...newSupplier, contact_number: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Email</label>
                <input
                  required
                  type="email"
                  placeholder="orders@ubd.example.in"
                  value={newSupplier.email}
                  onChange={(e) => setNewSupplier({ ...newSupplier, email: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Address</label>
                <input
                  required
                  placeholder="MG Road, Bengaluru"
                  value={newSupplier.address}
                  onChange={(e) => setNewSupplier({ ...newSupplier, address: e.target.value })}
                />
              </div>
              <div className="field">
                <button type="submit" className="btn btn-primary">
                  + Save Supplier
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3 className="card-title">Record Procurement Batch (`SUPPLY`)</h3>
            <p className="card-subtitle" style={{ marginBottom: '0.8rem' }}>
              Composite PK `(supplier_id, isbn, supply_date)` with `CHECK (quantity &gt; 0, unit_cost &gt; 0)`.
            </p>
            <form onSubmit={handleAddSupply} className="form-grid">
              <div className="field">
                <label>Supplier</label>
                <select
                  required
                  value={newSupply.supplier_id}
                  onChange={(e) => setNewSupply({ ...newSupply, supplier_id: e.target.value })}
                >
                  {suppliers.map((s) => (
                    <option key={s.supplier_id} value={s.supplier_id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Book Title</label>
                <select
                  required
                  value={newSupply.isbn}
                  onChange={(e) => setNewSupply({ ...newSupply, isbn: e.target.value })}
                >
                  {books.map((b) => (
                    <option key={b.isbn} value={b.isbn}>
                      {b.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Unit Cost (Rs.)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={newSupply.unit_cost}
                  onChange={(e) => setNewSupply({ ...newSupply, unit_cost: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Quantity</label>
                <input
                  type="number"
                  required
                  value={newSupply.quantity}
                  onChange={(e) => setNewSupply({ ...newSupply, quantity: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Shelf for Auto-Copies</label>
                <input
                  value={newSupply.shelf_location}
                  onChange={(e) => setNewSupply({ ...newSupply, shelf_location: e.target.value })}
                />
              </div>
              <div className="field" style={{ justifyContent: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <input
                    type="checkbox"
                    checked={newSupply.create_copies}
                    onChange={(e) =>
                      setNewSupply({ ...newSupply, create_copies: e.target.checked })
                    }
                  />
                  Auto-create physical copies
                </label>
                <button type="submit" className="btn btn-primary" style={{ marginTop: '0.35rem' }}>
                  Record Supply
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="card">
        <h2 className="card-title" style={{ marginBottom: '0.75rem' }}>
          Registered Suppliers (`SUPPLIER` Summary)
        </h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID & Name</th>
                <th>Contact & Email</th>
                <th>Address</th>
                <th>Batches</th>
                <th>Units Supplied</th>
                <th>Total Spend</th>
              </tr>
            </thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.supplier_id}>
                  <td>
                    <strong>
                      #{s.supplier_id} {s.name}
                    </strong>
                  </td>
                  <td>
                    {s.contact_number}
                    <div className="muted">{s.email}</div>
                  </td>
                  <td>{s.address}</td>
                  <td>{s.supply_batches}</td>
                  <td>{s.total_units_supplied}</td>
                  <td>
                    <strong>Rs. {Number(s.total_spend).toFixed(2)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h2 className="card-title" style={{ marginBottom: '0.75rem' }}>
          Supplier Catalog & Stock History (`SUPPLY`)
        </h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Supply Date</th>
                <th>Supplier</th>
                <th>Book Title & ISBN</th>
                <th>Unit Cost</th>
                <th>Quantity</th>
                <th>Total Cost</th>
              </tr>
            </thead>
            <tbody>
              {supplies.map((sp, idx) => (
                <tr key={`${sp.supplier_id}-${sp.isbn}-${sp.supply_date}-${idx}`}>
                  <td>{sp.supply_date}</td>
                  <td>{sp.supplier_name}</td>
                  <td>
                    <strong>{sp.book_title}</strong>
                    <div className="muted">
                      <code>{sp.isbn}</code>
                    </div>
                  </td>
                  <td>Rs. {Number(sp.unit_cost).toFixed(2)}</td>
                  <td>{sp.quantity}</td>
                  <td>
                    <strong>Rs. {Number(sp.total_cost).toFixed(2)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
