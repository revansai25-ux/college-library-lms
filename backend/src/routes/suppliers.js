const express = require('express');
const { pool, query, mapDbError } = require('../db');

const router = express.Router();

// GET /api/suppliers - List suppliers with procurement aggregates
router.get('/', async (_req, res) => {
  try {
    const result = await query(`
      SELECT
        s.supplier_id,
        s.name,
        s.contact_number,
        s.email,
        s.address,
        COUNT(sp.isbn) AS supply_batches,
        COALESCE(SUM(sp.quantity), 0) AS total_units_supplied,
        COALESCE(SUM(sp.quantity * sp.unit_cost), 0)::NUMERIC(12, 2) AS total_spend
      FROM supplier s
      LEFT JOIN supply sp ON sp.supplier_id = s.supplier_id
      GROUP BY s.supplier_id
      ORDER BY s.supplier_id ASC
    `);
    res.json(result.rows);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/suppliers - Create a new supplier
router.post('/', async (req, res) => {
  const { name, contact_number, email, address } = req.body;
  if (!name?.trim() || !contact_number?.trim() || !email?.trim() || !address?.trim()) {
    return res.status(400).json({
      error: 'Supplier name, contact number, email, and address are all required.',
    });
  }
  try {
    const result = await query(
      `INSERT INTO supplier (name, contact_number, email, address)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name.trim(), contact_number.trim(), email.trim().toLowerCase(), address.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/suppliers/supplies - Full supplier catalog & procurement history
router.get('/supplies', async (_req, res) => {
  try {
    const result = await query(`
      SELECT
        sp.supplier_id,
        s.name AS supplier_name,
        sp.isbn,
        b.title AS book_title,
        sp.supply_date,
        sp.unit_cost,
        sp.quantity,
        ROUND(sp.unit_cost * sp.quantity, 2) AS total_cost
      FROM supply sp
      JOIN supplier s ON s.supplier_id = sp.supplier_id
      JOIN book b     ON b.isbn = sp.isbn
      ORDER BY sp.supply_date DESC, s.name ASC
    `);
    res.json(result.rows);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/suppliers/supplies - Record a supply batch (and optionally add physical copies)
router.post('/supplies', async (req, res) => {
  const {
    supplier_id,
    isbn,
    supply_date,
    unit_cost,
    quantity,
    create_copies = false,
    shelf_location = 'RACK-NEW-S1',
  } = req.body;

  if (!supplier_id || !isbn?.trim() || unit_cost === undefined || quantity === undefined) {
    return res.status(400).json({
      error: 'Supplier, ISBN, unit cost, and quantity are required.',
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const supplyRes = await client.query(
      `INSERT INTO supply (supplier_id, isbn, supply_date, unit_cost, quantity)
       VALUES ($1, $2, COALESCE($3::DATE, CURRENT_DATE), $4, $5)
       RETURNING *`,
      [
        Number(supplier_id),
        isbn.trim(),
        supply_date || null,
        Number(unit_cost),
        Number(quantity),
      ]
    );

    const createdCopies = [];
    if (create_copies && Number(quantity) > 0) {
      const maxRes = await client.query(
        'SELECT COALESCE(MAX(copy_number), 0) AS max_num FROM book_copy WHERE isbn = $1',
        [isbn.trim()]
      );
      let nextNum = Number(maxRes.rows[0].max_num) + 1;
      const count = Math.min(25, Number(quantity));
      for (let i = 0; i < count; i += 1) {
        const copyRes = await client.query(
          `INSERT INTO book_copy (isbn, copy_number, shelf_location, condition)
           VALUES ($1, $2, $3, 'NEW')
           RETURNING *`,
          [isbn.trim(), nextNum + i, shelf_location.trim() || 'RACK-NEW-S1']
        );
        createdCopies.push(copyRes.rows[0]);
      }
    }

    await client.query('COMMIT');
    res.status(201).json({
      supply: supplyRes.rows[0],
      created_copies: createdCopies,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  } finally {
    client.release();
  }
});

module.exports = router;
