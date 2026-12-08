const express = require('express');
const { query, mapDbError } = require('../db');

const router = express.Router();

// GET /api/circulation/librarians
router.get('/librarians', async (_req, res) => {
  try {
    const result = await query('SELECT * FROM librarian ORDER BY librarian_id ASC');
    res.json(result.rows);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/circulation/librarians
router.post('/librarians', async (req, res) => {
  const { name, email, phone } = req.body;
  if (!name?.trim() || !email?.trim()) {
    return res.status(400).json({ error: 'Librarian name and email are required.' });
  }
  try {
    const result = await query(
      `INSERT INTO librarian (name, email, phone)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name.trim(), email.trim().toLowerCase(), phone?.trim() || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/circulation/loans
router.get('/loans', async (req, res) => {
  const { status = '', member_id = '' } = req.query;
  try {
    const params = [];
    const conditions = [];

    if (member_id) {
      params.push(Number(member_id));
      conditions.push(`l.member_id = $${params.length}`);
    }

    if (status === 'active') {
      conditions.push('l.return_date IS NULL');
    } else if (status === 'overdue') {
      conditions.push('l.return_date IS NULL AND l.due_date < CURRENT_DATE');
    } else if (status === 'returned') {
      conditions.push('l.return_date IS NOT NULL');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT
        l.loan_id,
        l.copy_id,
        bc.copy_number,
        bc.shelf_location,
        b.isbn,
        b.title,
        l.member_id,
        m.name AS member_name,
        m.department AS member_department,
        l.librarian_id,
        lib.name AS librarian_name,
        l.issue_date,
        l.due_date,
        l.return_date,
        CASE
          WHEN l.return_date IS NOT NULL THEN 'RETURNED'
          WHEN l.due_date < CURRENT_DATE THEN 'OVERDUE'
          ELSE 'ACTIVE'
        END AS loan_status,
        CASE
          WHEN l.return_date IS NULL AND l.due_date < CURRENT_DATE
            THEN (CURRENT_DATE - l.due_date)
          WHEN l.return_date IS NOT NULL AND l.return_date > l.due_date
            THEN (l.return_date - l.due_date)
          ELSE 0
        END AS days_overdue,
        f.fine_id,
        f.amount AS fine_amount,
        f.payment_status AS fine_status,
        COALESCE(ren.renewal_count, 0) AS renewal_count,
        COALESCE(ren.renewals, '[]'::json) AS renewals
      FROM loan l
      JOIN book_copy bc  ON bc.copy_id = l.copy_id
      JOIN book b        ON b.isbn = bc.isbn
      JOIN member m      ON m.member_id = l.member_id
      JOIN librarian lib ON lib.librarian_id = l.librarian_id
      LEFT JOIN fine f   ON f.loan_id = l.loan_id
      LEFT JOIN (
        SELECT
          lr.loan_id,
          COUNT(*) AS renewal_count,
          JSON_AGG(
            JSON_BUILD_OBJECT(
              'renewal_no', lr.renewal_no,
              'renewed_on', lr.renewed_on,
              'previous_due_date', lr.previous_due_date,
              'new_due_date', lr.new_due_date
            ) ORDER BY lr.renewal_no
          ) AS renewals
        FROM loan_renewal lr
        GROUP BY lr.loan_id
      ) ren ON ren.loan_id = l.loan_id
      ${whereClause}
      ORDER BY
        CASE WHEN l.return_date IS NULL THEN 0 ELSE 1 END ASC,
        l.due_date ASC,
        l.loan_id DESC
    `;

    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/circulation/loans - Invokes Stored Procedure CALL sp_issue_book(...)
router.post('/loans', async (req, res) => {
  const { copy_id, member_id, librarian_id, loan_days = 14 } = req.body;
  if (!copy_id || !member_id || !librarian_id) {
    return res.status(400).json({
      error: 'Physical copy ID, member ID, and issuing librarian ID are required.',
    });
  }

  try {
    const procRes = await query(
      'CALL sp_issue_book($1::INT, $2::INT, $3::INT, $4::INT, NULL, NULL)',
      [
        Number(copy_id),
        Number(member_id),
        Number(librarian_id),
        Number(loan_days) || 14,
      ]
    );

    const outRow = procRes.rows[0];
    const loanRes = await query('SELECT * FROM loan WHERE loan_id = $1', [
      outRow.p_loan_id,
    ]);
    res.status(201).json(loanRes.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/circulation/loans/:loanId/return - Invokes Stored Procedure CALL sp_return_book(...)
router.post('/loans/:loanId/return', async (req, res) => {
  const loanId = Number(req.params.loanId);
  const { return_date } = req.body || {};

  try {
    const existing = await query('SELECT * FROM loan WHERE loan_id = $1', [loanId]);
    if (existing.rowCount === 0) {
      return res.status(404).json({ error: `Loan #${loanId} not found.` });
    }
    if (existing.rows[0].return_date) {
      return res.status(409).json({ error: `Loan #${loanId} has already been returned.` });
    }

    await query('CALL sp_return_book($1::INT, $2::DATE, NULL, NULL)', [
      loanId,
      return_date || null,
    ]);

    const updated = await query('SELECT * FROM loan WHERE loan_id = $1', [loanId]);
    const fineRes = await query('SELECT * FROM fine WHERE loan_id = $1', [loanId]);

    res.json({
      loan: updated.rows[0],
      triggered_fine: fineRes.rows[0] || null,
      message: fineRes.rowCount
        ? `CALL sp_return_book completed! Trigger trg_generate_overdue_fine created Fine #${fineRes.rows[0].fine_id} of Rs. ${fineRes.rows[0].amount}.`
        : 'CALL sp_return_book completed! Book returned on time — no fine incurred.',
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/circulation/loans/:loanId/renew - Insert Weak Entity LOAN_RENEWAL (+7 days)
router.post('/loans/:loanId/renew', async (req, res) => {
  const loanId = Number(req.params.loanId);
  const { extend_days = 7 } = req.body || {};

  try {
    const loanRes = await query('SELECT * FROM loan WHERE loan_id = $1', [loanId]);
    if (loanRes.rowCount === 0) {
      return res.status(404).json({ error: `Loan #${loanId} not found.` });
    }
    const loan = loanRes.rows[0];
    if (loan.return_date) {
      return res.status(409).json({ error: 'Returned loans cannot be renewed.' });
    }

    const countRes = await query(
      'SELECT COALESCE(MAX(renewal_no), 0) + 1 AS next_no FROM loan_renewal WHERE loan_id = $1',
      [loanId]
    );
    const nextRenewalNo = Number(countRes.rows[0].next_no);

    const renewalRes = await query(
      `INSERT INTO loan_renewal (loan_id, renewal_no, renewed_on, previous_due_date, new_due_date)
       VALUES ($1, $2, CURRENT_DATE, $3::DATE, ($3::DATE + ($4::INT)))
       RETURNING *`,
      [loanId, nextRenewalNo, loan.due_date, Number(extend_days) || 7]
    );

    res.status(201).json({
      renewal: renewalRes.rows[0],
      message: `Renewal #${nextRenewalNo} recorded (Weak Entity LOAN_RENEWAL); due date extended to ${renewalRes.rows[0].new_due_date}.`,
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/circulation/reservations - Includes FIFO Waitlist Position per ISBN
router.get('/reservations', async (req, res) => {
  const { status = '', member_id = '' } = req.query;
  try {
    const params = [];
    const conditions = [];

    if (status) {
      params.push(status);
      conditions.push(`sub.status = $${params.length}`);
    }
    if (member_id) {
      params.push(Number(member_id));
      conditions.push(`sub.member_id = $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT *
      FROM (
        SELECT
          r.reservation_id,
          r.member_id,
          m.name AS member_name,
          m.department,
          r.isbn,
          cs.title,
          cs.available_copies,
          cs.total_copies,
          r.reservation_date,
          r.status,
          CASE
            WHEN r.status = 'ACTIVE' THEN
              ROW_NUMBER() OVER (
                PARTITION BY r.isbn, r.status
                ORDER BY r.reservation_date ASC, r.reservation_id ASC
              )
            ELSE NULL
          END AS fifo_position
        FROM reservation r
        JOIN member m           ON m.member_id = r.member_id
        JOIN catalog_summary cs ON cs.isbn = r.isbn
      ) sub
      ${whereClause}
      ORDER BY
        CASE WHEN sub.status = 'ACTIVE' THEN 0 ELSE 1 END ASC,
        sub.isbn ASC,
        sub.fifo_position ASC NULLS LAST,
        sub.reservation_date DESC
    `;
    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/circulation/reservations - Reserve a book title (1 ACTIVE per member+isbn)
router.post('/reservations', async (req, res) => {
  const { member_id, isbn } = req.body;
  if (!member_id || !isbn?.trim()) {
    return res.status(400).json({ error: 'Member ID and Book ISBN are required.' });
  }
  try {
    const result = await query(
      `INSERT INTO reservation (member_id, isbn, reservation_date, status)
       VALUES ($1, $2, CURRENT_DATE, 'ACTIVE')
       RETURNING *`,
      [Number(member_id), isbn.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// PATCH /api/circulation/reservations/:reservationId - Cancel or Fulfill a reservation
router.patch('/reservations/:reservationId', async (req, res) => {
  const reservationId = Number(req.params.reservationId);
  const { status } = req.body;
  if (!['ACTIVE', 'FULFILLED', 'CANCELLED'].includes(status)) {
    return res.status(400).json({ error: 'Invalid reservation status.' });
  }
  try {
    const result = await query(
      `UPDATE reservation
       SET status = $1
       WHERE reservation_id = $2
       RETURNING *`,
      [status, reservationId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Reservation not found.' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

module.exports = router;
