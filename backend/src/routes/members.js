const express = require('express');
const { pool, query, clientQuery, mapDbError } = require('../db');

const router = express.Router();

// GET /api/members - List all members with their multivalued phone numbers & active loan/fine counts
router.get('/', async (req, res) => {
  const { search = '', department = '' } = req.query;
  try {
    const params = [];
    const conditions = [];

    if (search.trim()) {
      params.push(`%${search.trim()}%`);
      const idx = params.length;
      conditions.push(`(m.name ILIKE $${idx} OR m.email ILIKE $${idx})`);
    }
    if (department.trim()) {
      params.push(department.trim());
      conditions.push(`m.department = $${params.length}`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT
        m.member_id,
        m.name,
        m.email,
        m.department,
        m.joined_on,
        COALESCE(
          ARRAY_AGG(DISTINCT mp.phone_number) FILTER (WHERE mp.phone_number IS NOT NULL),
          '{}'
        ) AS phone_numbers,
        COUNT(DISTINCT l.loan_id) FILTER (WHERE l.return_date IS NULL) AS active_loans,
        COALESCE(
          (
            SELECT SUM(f.amount)
            FROM fine f
            JOIN loan lf ON lf.loan_id = f.loan_id
            WHERE lf.member_id = m.member_id AND f.payment_status = 'UNPAID'
          ),
          0
        ) AS unpaid_fine_total
      FROM member m
      LEFT JOIN member_phone mp ON mp.member_id = m.member_id
      LEFT JOIN loan l          ON l.member_id = m.member_id
      ${whereClause}
      GROUP BY m.member_id
      ORDER BY m.member_id ASC
    `;

    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/members/:memberId - Full member profile + SQL Table-Valued Function summary
router.get('/:memberId', async (req, res) => {
  const memberId = Number(req.params.memberId);
  try {
    const memberRes = await query('SELECT * FROM member WHERE member_id = $1', [memberId]);
    if (memberRes.rowCount === 0) {
      return res.status(404).json({ error: `Member #${memberId} not found.` });
    }

    const [phonesRes, summaryFnRes, loansRes, reservationsRes, finesRes] = await Promise.all([
      query(
        'SELECT phone_number FROM member_phone WHERE member_id = $1 ORDER BY phone_number',
        [memberId]
      ),
      query('SELECT * FROM fn_member_borrowing_summary($1)', [memberId]),
      query(
        `SELECT
           l.loan_id,
           l.copy_id,
           bc.copy_number,
           b.isbn,
           b.title,
           lib.name AS librarian_name,
           l.issue_date,
           l.due_date,
           l.return_date,
           (SELECT COUNT(*) FROM loan_renewal lr WHERE lr.loan_id = l.loan_id) AS renewal_count,
           CASE
             WHEN l.return_date IS NOT NULL THEN 'RETURNED'
             WHEN l.due_date < CURRENT_DATE THEN 'OVERDUE'
             ELSE 'ACTIVE'
           END AS loan_status,
           f.fine_id,
           f.amount AS fine_amount,
           f.payment_status AS fine_status
         FROM loan l
         JOIN book_copy bc  ON bc.copy_id = l.copy_id
         JOIN book b        ON b.isbn = bc.isbn
         JOIN librarian lib ON lib.librarian_id = l.librarian_id
         LEFT JOIN fine f   ON f.loan_id = l.loan_id
         WHERE l.member_id = $1
         ORDER BY l.issue_date DESC, l.loan_id DESC`,
        [memberId]
      ),
      query(
        `SELECT
           r.reservation_id,
           r.isbn,
           b.title,
           r.reservation_date,
           r.status
         FROM reservation r
         JOIN book b ON b.isbn = r.isbn
         WHERE r.member_id = $1
         ORDER BY r.reservation_date DESC, r.reservation_id DESC`,
        [memberId]
      ),
      query(
        `SELECT
           f.fine_id,
           f.loan_id,
           b.isbn,
           b.title,
           l.issue_date,
           l.due_date,
           l.return_date,
           f.amount,
           f.payment_status,
           f.paid_on
         FROM fine f
         JOIN loan l       ON l.loan_id = f.loan_id
         JOIN book_copy bc ON bc.copy_id = l.copy_id
         JOIN book b       ON b.isbn = bc.isbn
         WHERE l.member_id = $1
         ORDER BY f.fine_id DESC`,
        [memberId]
      ),
    ]);

    res.json({
      ...memberRes.rows[0],
      summary_udf: summaryFnRes.rows[0] || null,
      phone_numbers: phonesRes.rows.map((r) => r.phone_number),
      loans: loansRes.rows,
      reservations: reservationsRes.rows,
      fines: finesRes.rows,
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/members - Register a new member along with multivalued phone numbers
router.post('/', async (req, res) => {
  const { name, email, department, phone_numbers = [] } = req.body;
  if (!name?.trim() || !email?.trim() || !department?.trim()) {
    return res.status(400).json({ error: 'Member name, email, and department are required.' });
  }

  const client = await pool.connect();
  try {
    await clientQuery(client, 'BEGIN');
    const memberRes = await clientQuery(
      client,
      `INSERT INTO member (name, email, department)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name.trim(), email.trim().toLowerCase(), department.trim()]
    );
    const created = memberRes.rows[0];

    const cleanPhones = [
      ...new Set(
        (Array.isArray(phone_numbers) ? phone_numbers : [phone_numbers])
          .map((p) => String(p || '').trim())
          .filter(Boolean)
      ),
    ];

    for (const phone of cleanPhones) {
      await clientQuery(
        client,
        'INSERT INTO member_phone (member_id, phone_number) VALUES ($1, $2)',
        [created.member_id, phone]
      );
    }

    await clientQuery(client, 'COMMIT');
    res.status(201).json({ ...created, phone_numbers: cleanPhones });
  } catch (err) {
    await client.query('ROLLBACK');
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  } finally {
    client.release();
  }
});

// PUT /api/members/:memberId - UPDATE DML on MEMBER
router.put('/:memberId', async (req, res) => {
  const memberId = Number(req.params.memberId);
  const { name, email, department } = req.body;
  if (!name?.trim() || !email?.trim() || !department?.trim()) {
    return res.status(400).json({ error: 'Name, email, and department are required.' });
  }
  try {
    const result = await query(
      `UPDATE member
       SET name       = $1,
           email      = $2,
           department = $3
       WHERE member_id = $4
       RETURNING *`,
      [name.trim(), email.trim().toLowerCase(), department.trim(), memberId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: `Member #${memberId} not found.` });
    }
    res.json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// DELETE /api/members/:memberId - Demonstrates ON DELETE CASCADE (MEMBER_PHONE) vs RESTRICT (LOAN/RESERVATION)
router.delete('/:memberId', async (req, res) => {
  const memberId = Number(req.params.memberId);
  try {
    const phoneCountRes = await query(
      'SELECT COUNT(*) AS cnt FROM member_phone WHERE member_id = $1',
      [memberId]
    );
    const phoneCount = Number(phoneCountRes.rows[0]?.cnt || 0);

    const delRes = await query(
      'DELETE FROM member WHERE member_id = $1 RETURNING member_id, name',
      [memberId]
    );
    if (delRes.rowCount === 0) {
      return res.status(404).json({ error: `Member #${memberId} not found.` });
    }

    res.json({
      deleted: delRes.rows[0],
      cascaded_phones: phoneCount,
      message: `Deleted Member #${memberId} (${delRes.rows[0].name}) and automatically deleted ${phoneCount} dependent row(s) in MEMBER_PHONE via ON DELETE CASCADE.`,
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/members/:memberId/phones - Add phone number to MEMBER_PHONE (1NF multivalued mapping)
router.post('/:memberId/phones', async (req, res) => {
  const memberId = Number(req.params.memberId);
  const { phone_number } = req.body;
  if (!phone_number?.trim()) {
    return res.status(400).json({ error: 'Phone number is required.' });
  }
  try {
    const result = await query(
      `INSERT INTO member_phone (member_id, phone_number)
       VALUES ($1, $2)
       RETURNING *`,
      [memberId, phone_number.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// DELETE /api/members/:memberId/phones/:phone
router.delete('/:memberId/phones/:phone', async (req, res) => {
  const memberId = Number(req.params.memberId);
  const phone = req.params.phone;
  try {
    const result = await query(
      `DELETE FROM member_phone
       WHERE member_id = $1 AND phone_number = $2
       RETURNING *`,
      [memberId, phone]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Phone record not found for member.' });
    }
    res.json({ deleted: result.rows[0] });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

module.exports = router;
