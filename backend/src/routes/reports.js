const fs = require('fs');
const path = require('path');
const express = require('express');
const { pool, query, getSqlLog, clearSqlLog, mapDbError } = require('../db');

const router = express.Router();

// GET /api/reports/dashboard - High-level metrics for Overview header & cards
router.get('/dashboard', async (_req, res) => {
  try {
    const statsRes = await query(`
      SELECT
        (SELECT COUNT(*) FROM book) AS total_titles,
        (SELECT COUNT(*) FROM book_copy) AS total_copies,
        (SELECT COUNT(*) FROM available_copies) AS available_copies,
        (SELECT COUNT(*) FROM loan WHERE return_date IS NULL) AS active_loans,
        (SELECT COUNT(*) FROM overdue_loans) AS overdue_loans,
        (SELECT COUNT(*) FROM reservation WHERE status = 'ACTIVE') AS active_reservations,
        (SELECT COUNT(*) FROM member) AS total_members,
        (SELECT COALESCE(SUM(amount), 0) FROM unpaid_fines) AS unpaid_fines_amount,
        (SELECT COUNT(*) FROM unpaid_fines) AS unpaid_fines_count,
        (SELECT COUNT(*) FROM circulation_audit_log) AS audit_events_count
    `);
    res.json(statsRes.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/reports/analytics - Aggregated visual chart datasets
router.get('/analytics', async (_req, res) => {
  try {
    const byCategory = await query(
      `SELECT
         c.name AS category,
         COUNT(DISTINCT b.isbn) AS titles,
         COUNT(DISTINCT bc.copy_id) AS copies,
         COUNT(l.loan_id) AS total_borrows
       FROM category c
       LEFT JOIN book b       ON b.category_id = c.category_id
       LEFT JOIN book_copy bc ON bc.isbn = b.isbn
       LEFT JOIN loan l       ON l.copy_id = bc.copy_id
       GROUP BY c.category_id, c.name
       ORDER BY total_borrows DESC, copies DESC`,
      [],
      { skipLog: true }
    );

    const loanBreakdown = await query(
      `SELECT
         COUNT(*) FILTER (WHERE return_date IS NULL AND due_date >= CURRENT_DATE) AS active_on_time,
         COUNT(*) FILTER (WHERE return_date IS NULL AND due_date < CURRENT_DATE)  AS active_overdue,
         COUNT(*) FILTER (WHERE return_date IS NOT NULL AND return_date <= due_date) AS returned_on_time,
         COUNT(*) FILTER (WHERE return_date IS NOT NULL AND return_date > due_date)  AS returned_late
       FROM loan`,
      [],
      { skipLog: true }
    );

    const fineBreakdown = await query(
      `SELECT
         COALESCE(SUM(amount) FILTER (WHERE payment_status = 'PAID'), 0)   AS paid_amount,
         COALESCE(SUM(amount) FILTER (WHERE payment_status = 'UNPAID'), 0) AS unpaid_amount,
         COALESCE(SUM(amount) FILTER (WHERE payment_status = 'WAIVED'), 0) AS waived_amount
       FROM fine`,
      [],
      { skipLog: true }
    );

    res.json({
      categories: byCategory.rows,
      loans: loanBreakdown.rows[0],
      fines: fineBreakdown.rows[0],
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/reports/sql-log & DELETE /api/reports/sql-log - Live SQL Inspector Stream
router.get('/sql-log', (_req, res) => {
  res.json(getSqlLog());
});

router.delete('/sql-log', (_req, res) => {
  clearSqlLog();
  res.json({ cleared: true });
});

// GET /api/reports/audit-log - PostgreSQL Trigger & Stored Procedure Audit Trail
router.get('/audit-log', async (_req, res) => {
  try {
    const auditRes = await query(
      `SELECT audit_id, logged_at, source_name, table_name, event_type, entity_ref, details
       FROM circulation_audit_log
       ORDER BY audit_id DESC
       LIMIT 50`,
      [],
      { skipLog: true }
    );
    res.json(auditRes.rows);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// Predefined syllabus SQL & Relational Algebra showcase queries (Units 2 & 3)
const SHOWCASE_QUERIES = [
  {
    id: 'view_available_copies',
    title: 'Available Physical Copies (SQL View)',
    moduleTag: 'Unit 3: Virtual Table (View)',
    description:
      'Queries the AVAILABLE_COPIES view, deriving availability dynamically from active loans and excluding DAMAGED stock.',
    algebra:
      "π_{copy_id, copy_number, isbn, title, shelf_location, condition}(σ_{condition ≠ 'DAMAGED'}(BOOK_COPY ▷ LOAN_{return_date IS NULL}) ⋈ BOOK)",
    sql: `SELECT copy_id, copy_number, isbn, title, category_name, shelf_location, condition
FROM available_copies
ORDER BY title ASC, copy_number ASC;`,
  },
  {
    id: 'view_overdue_loans',
    title: 'Overdue Active Loans & Estimated Fines (SQL View)',
    moduleTag: 'Unit 3: Virtual Table (View)',
    description:
      'Queries OVERDUE_LOANS to list unreturned loans past due_date with live accrued fine at Rs. 10/day.',
    algebra:
      'π_{loan_id, title, member_name, due_date, days_overdue}(σ_{return_date IS NULL ∧ due_date < CURRENT_DATE}(LOAN) ⋈ BOOK_COPY ⋈ BOOK ⋈ MEMBER)',
    sql: `SELECT loan_id, copy_id, title, member_name, department, issue_date, due_date, days_overdue, estimated_fine
FROM overdue_loans
ORDER BY days_overdue DESC;`,
  },
  {
    id: 'view_unpaid_fines',
    title: 'Unpaid Fines Register (SQL View)',
    moduleTag: 'Unit 3: Virtual Table + Trigger Output',
    description:
      'Queries UNPAID_FINES showing fines automatically inserted by trigger trg_generate_overdue_fine when overdue books were returned.',
    algebra:
      "π_{fine_id, loan_id, member_name, title, days_late, amount}(σ_{payment_status = 'UNPAID'}(FINE) ⋈ LOAN ⋈ MEMBER ⋈ BOOK_COPY ⋈ BOOK)",
    sql: `SELECT fine_id, loan_id, member_name, department, title, due_date, return_date, days_late, amount
FROM unpaid_fines
ORDER BY amount DESC;`,
  },
  {
    id: 'udf_member_summary',
    title: 'Member Borrowing Summary (Table-Valued SQL Function)',
    moduleTag: 'Unit 3 & AAT Week 6: Stored Function (UDF)',
    description:
      'Invokes table-valued function fn_member_borrowing_summary(NULL) consolidating phone counts, loans, holds, and fines.',
    algebra: 'FUNCTION fn_member_borrowing_summary(NULL) → Consolidated Member Relation',
    sql: `SELECT * FROM fn_member_borrowing_summary(NULL);`,
  },
  {
    id: 'fts_gin_catalog_search',
    title: 'Full-Text Catalog Search Using GIN Index (idx_book_fts_gin)',
    moduleTag: 'Unit 2: GIN Full-Text Index Search',
    description:
      'Matches stemmed English lexemes ("Database" OR "Algorithms") using PostgreSQL tsvector @@ tsquery backed by a GIN index.',
    algebra: "σ_{to_tsvector(title || edition) @@ to_tsquery('Database | Algorithms')}(BOOK)",
    sql: `SELECT isbn, title, edition, publication_year, language
FROM book
WHERE to_tsvector('english', coalesce(title, '') || ' ' || coalesce(edition, ''))
      @@ to_tsquery('english', 'Database | Algorithms')
ORDER BY title ASC;`,
  },
  {
    id: 'popular_books_above_avg',
    title: 'Popular Books (Borrowed More Than Catalog Average)',
    moduleTag: 'Unit 3: CTE + Aggregate Subquery',
    description:
      'Finds titles whose total borrow count across all physical copies strictly exceeds the catalog-wide average.',
    algebra:
      'T ← γ_{isbn, title; COUNT(loan_id)→cnt}(BOOK ⟕ BOOK_COPY ⟕ LOAN);  σ_{cnt > AVG(cnt)}(T)',
    sql: `WITH title_loan_counts AS (
  SELECT b.isbn, b.title, c.name AS category_name, COUNT(l.loan_id) AS borrow_count
  FROM book b
  JOIN category c        ON c.category_id = b.category_id
  LEFT JOIN book_copy bc ON bc.isbn = b.isbn
  LEFT JOIN loan l       ON l.copy_id = bc.copy_id
  GROUP BY b.isbn, b.title, c.name
)
SELECT isbn, title, category_name, borrow_count,
       ROUND((SELECT AVG(borrow_count) FROM title_loan_counts), 2) AS catalog_avg_borrows
FROM title_loan_counts
WHERE borrow_count > (SELECT AVG(borrow_count) FROM title_loan_counts)
ORDER BY borrow_count DESC, title ASC;`,
  },
  {
    id: 'division_members_dbms',
    title: 'Relational Division (÷): Members Who Borrowed EVERY Book in "Database Systems"',
    moduleTag: 'Unit 2 & 3: Relational Division (Double NOT EXISTS)',
    description:
      'Classic "for every" division query implemented via double correlated NOT EXISTS.',
    algebra:
      "π_{member_id, isbn}(LOAN ⋈ BOOK_COPY) ÷ π_{isbn}(σ_{name = 'Database Systems'}(BOOK ⋈ CATEGORY))",
    sql: `SELECT m.member_id, m.name, m.email, m.department
FROM member m
WHERE NOT EXISTS (
  SELECT b.isbn
  FROM book b
  JOIN category c ON c.category_id = b.category_id
  WHERE c.name = 'Database Systems'
    AND NOT EXISTS (
      SELECT 1
      FROM loan l
      JOIN book_copy bc ON bc.copy_id = l.copy_id
      WHERE l.member_id = m.member_id
        AND bc.isbn = b.isbn
    )
)
ORDER BY m.member_id;`,
  },
  {
    id: 'division_suppliers_dbms',
    title: 'Relational Division (÷): Suppliers Supplying EVERY "Database Systems" Book',
    moduleTag: 'Unit 2 & Lab Program 3: Supplier Division',
    description:
      'Finds vendors whose supply history covers every ISBN in the Database Systems category.',
    algebra:
      "π_{supplier_id, isbn}(SUPPLY) ÷ π_{isbn}(σ_{name = 'Database Systems'}(BOOK ⋈ CATEGORY))",
    sql: `SELECT s.supplier_id, s.name AS supplier_name, s.contact_number, s.email
FROM supplier s
WHERE NOT EXISTS (
  SELECT b.isbn
  FROM book b
  JOIN category c ON c.category_id = b.category_id
  WHERE c.name = 'Database Systems'
    AND NOT EXISTS (
      SELECT 1
      FROM supply sp
      WHERE sp.supplier_id = s.supplier_id
        AND sp.isbn = b.isbn
    )
);`,
  },
  {
    id: 'agg_fines_by_status',
    title: 'Fines Breakdown by Payment Status (GROUP BY)',
    moduleTag: 'Unit 2 & 3: Aggregate Functions & GROUP BY',
    description:
      'Aggregates fine count, total amount, and average fine across PAID, UNPAID, and WAIVED states.',
    algebra: 'γ_{payment_status; COUNT(fine_id), SUM(amount), AVG(amount)}(FINE)',
    sql: `SELECT payment_status,
       COUNT(fine_id) AS fine_count,
       SUM(amount) AS total_amount,
       ROUND(AVG(amount), 2) AS average_fine
FROM fine
GROUP BY payment_status
ORDER BY payment_status;`,
  },
  {
    id: 'having_frequent_borrowers',
    title: 'Frequent Borrowers (GROUP BY + HAVING >= 2 Loans)',
    moduleTag: 'Unit 3: GROUP BY with HAVING Clause',
    description:
      'Lists members who have borrowed at least 2 books historically or currently.',
    algebra:
      'σ_{total_loans ≥ 2}(γ_{member_id, name, department; COUNT(loan_id)→total_loans}(MEMBER ⋈ LOAN))',
    sql: `SELECT m.member_id, m.name, m.department,
       COUNT(l.loan_id) AS total_loans,
       COUNT(l.loan_id) FILTER (WHERE l.return_date IS NULL) AS active_loans
FROM member m
JOIN loan l ON l.member_id = m.member_id
GROUP BY m.member_id, m.name, m.department
HAVING COUNT(l.loan_id) >= 2
ORDER BY total_loans DESC, m.name ASC;`,
  },
  {
    id: 'subquery_idle_titles',
    title: 'Titles With Zero Active Loans (NOT EXISTS Subquery)',
    moduleTag: 'Unit 3: Correlated NOT EXISTS Subquery',
    description:
      'Finds catalog books where none of their physical copies are currently checked out.',
    algebra:
      'π_{isbn, title, edition}(BOOK) − π_{isbn, title, edition}(BOOK ⋈ BOOK_COPY ⋈ σ_{return_date IS NULL}(LOAN))',
    sql: `SELECT b.isbn, b.title, b.edition, b.language
FROM book b
WHERE NOT EXISTS (
  SELECT 1
  FROM book_copy bc
  JOIN loan l ON l.copy_id = bc.copy_id
  WHERE bc.isbn = b.isbn
    AND l.return_date IS NULL
)
ORDER BY b.title;`,
  },
  {
    id: 'supplier_above_avg_cost',
    title: 'Suppliers Charging Above-Average Cost for a Title',
    moduleTag: 'Unit 3 & Lab Program 3.v: Correlated Subquery',
    description:
      'Finds supply batches where a vendor charged strictly more than the mean unit_cost for that same ISBN.',
    algebra: 'Correlated comparison sp.unit_cost > AVG(σ_{isbn = sp.isbn}(SUPPLY).unit_cost)',
    sql: `SELECT s.supplier_id, s.name AS supplier_name, sp.isbn, b.title, sp.unit_cost, sp.quantity, sp.supply_date
FROM supply sp
JOIN supplier s ON s.supplier_id = sp.supplier_id
JOIN book b     ON b.isbn = sp.isbn
WHERE sp.unit_cost > (
  SELECT AVG(sp2.unit_cost)
  FROM supply sp2
  WHERE sp2.isbn = sp.isbn
)
ORDER BY sp.unit_cost DESC;`,
  },
];

// GET /api/reports/showcase - Execute all showcase queries sequentially on 1 warm pooled client
router.get('/showcase', async (_req, res) => {
  try {
    const results = [];
    for (const item of SHOWCASE_QUERIES) {
      const qRes = await query(item.sql);
      results.push({
        ...item,
        rowCount: qRes.rowCount,
        rows: qRes.rows,
      });
    }
    res.json(results);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/reports/division?category_id=1 - Interactive Relational Division by chosen Category
router.get('/division', async (req, res) => {
  const categoryId = Number(req.query.category_id || 1);
  try {
    const catRes = await query('SELECT * FROM category WHERE category_id = $1', [categoryId]);
    if (catRes.rowCount === 0) {
      return res.status(404).json({ error: 'Category not found.' });
    }
    const categoryName = catRes.rows[0].name;

    const booksInCat = await query(
      'SELECT isbn, title FROM book WHERE category_id = $1 ORDER BY title',
      [categoryId]
    );

    const divisionSql = `SELECT m.member_id, m.name, m.email, m.department
FROM member m
WHERE EXISTS (SELECT 1 FROM book WHERE category_id = $1)
  AND NOT EXISTS (
    SELECT b.isbn
    FROM book b
    WHERE b.category_id = $1
      AND NOT EXISTS (
        SELECT 1
        FROM loan l
        JOIN book_copy bc ON bc.copy_id = l.copy_id
        WHERE l.member_id = m.member_id
          AND bc.isbn = b.isbn
      )
  )
ORDER BY m.member_id;`;

    const membersRes = await query(divisionSql, [categoryId]);
    res.json({
      category: catRes.rows[0],
      divisor_books: booksInCat.rows,
      matching_members: membersRes.rows,
      rendered_sql: divisionSql.replace(/\$1/g, String(categoryId)),
      algebra: `π_{member_id, isbn}(LOAN ⋈ BOOK_COPY) ÷ π_{isbn}(σ_{category = '${categoryName}'}(BOOK))`,
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/reports/explain - Live PostgreSQL EXPLAIN (ANALYZE, COSTS, BUFFERS)
// Supports mode=pushdown (4-table join selection pushdown) OR mode=fts_gin (GIN Full-Text Search)
router.get('/explain', async (req, res) => {
  const mode = String(req.query.mode || 'pushdown');
  const department = String(req.query.department || 'AIML').trim();
  const term = String(req.query.term || 'Database').trim() || 'Database';

  try {
    if (mode === 'fts_gin') {
      const targetSql = `SELECT isbn, title, edition
FROM book
WHERE to_tsvector('english', coalesce(title, '') || ' ' || coalesce(edition, ''))
      @@ plainto_tsquery('english', $1)`;
      const planRes = await query(`EXPLAIN (ANALYZE, COSTS, BUFFERS) ${targetSql}`, [term]);
      return res.json({
        mode,
        term,
        sql: targetSql.replace('$1', `'${term.replace(/'/g, "''")}'`),
        plan: planRes.rows.map((r) => r['QUERY PLAN']),
      });
    }

    const targetSql = `SELECT m.name, b.title, l.due_date
FROM member m
JOIN loan l       ON l.member_id = m.member_id
JOIN book_copy bc ON bc.copy_id = l.copy_id
JOIN book b       ON b.isbn = bc.isbn
WHERE m.department = $1
  AND l.return_date IS NULL`;

    const planRes = await query(
      `EXPLAIN (ANALYZE, COSTS, BUFFERS) ${targetSql}`,
      [department]
    );

    res.json({
      mode: 'pushdown',
      department,
      sql: targetSql.replace('$1', `'${department.replace(/'/g, "''")}'`),
      plan: planRes.rows.map((r) => r['QUERY PLAN']),
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/reports/reset-demo - Re-run 01..04 SQL scripts to reset demo data cleanly
router.post('/reset-demo', async (_req, res) => {
  const client = await pool.connect();
  try {
    const dbDir = path.join(__dirname, '..', '..', '..', 'database');
    const orderedFiles = [
      '01_schema.sql',
      '02_views_and_triggers.sql',
      '03_seed_data.sql',
      '04_schema_modification.sql',
    ];
    for (const file of orderedFiles) {
      const sql = fs.readFileSync(path.join(dbDir, file), 'utf8');
      await client.query(sql);
    }
    clearSqlLog();
    res.json({
      message:
        'Database schema, views, triggers, stored procedures, GIN index, and seed data reset successfully.',
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  } finally {
    client.release();
  }
});

module.exports = router;
