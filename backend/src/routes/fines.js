const express = require('express');
const { query, mapDbError } = require('../db');

const router = express.Router();

// GET /api/fines - List all fines with loan, book, and member details
router.get('/', async (req, res) => {
  const { payment_status = '', member_id = '' } = req.query;
  try {
    const params = [];
    const conditions = [];

    if (payment_status) {
      params.push(payment_status);
      conditions.push(`f.payment_status = $${params.length}`);
    }
    if (member_id) {
      params.push(Number(member_id));
      conditions.push(`l.member_id = $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT
        f.fine_id,
        f.loan_id,
        l.member_id,
        m.name AS member_name,
        m.email AS member_email,
        m.department,
        b.isbn,
        b.title,
        bc.copy_id,
        l.issue_date,
        l.due_date,
        l.return_date,
        (l.return_date - l.due_date) AS days_late,
        f.amount,
        f.payment_status,
        f.paid_on
      FROM fine f
      JOIN loan l       ON l.loan_id = f.loan_id
      JOIN member m     ON m.member_id = l.member_id
      JOIN book_copy bc ON bc.copy_id = l.copy_id
      JOIN book b       ON b.isbn = bc.isbn
      ${whereClause}
      ORDER BY
        CASE WHEN f.payment_status = 'UNPAID' THEN 0 ELSE 1 END ASC,
        f.fine_id DESC
    `;
    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/fines/:fineId/pay - Settle an unpaid fine
router.post('/:fineId/pay', async (req, res) => {
  const fineId = Number(req.params.fineId);
  try {
    const result = await query(
      `UPDATE fine
       SET payment_status = 'PAID',
           paid_on        = CURRENT_DATE
       WHERE fine_id = $1
       RETURNING *`,
      [fineId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: `Fine #${fineId} not found.` });
    }
    res.json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/fines/:fineId/waive - Waive an unpaid fine (librarian discretion)
router.post('/:fineId/waive', async (req, res) => {
  const fineId = Number(req.params.fineId);
  try {
    const result = await query(
      `UPDATE fine
       SET payment_status = 'WAIVED',
           paid_on        = NULL
       WHERE fine_id = $1
       RETURNING *`,
      [fineId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: `Fine #${fineId} not found.` });
    }
    res.json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

module.exports = router;
