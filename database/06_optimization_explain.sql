-- ============================================================================
-- LIBRARY MANAGEMENT SYSTEM (DBMS MINI PROJECT - MODULES 1 TO 4)
-- Script 06: Query Optimization - Selection Pushdown & EXPLAIN Plan Comparison
-- ============================================================================

-- ----------------------------------------------------------------------------
-- PART 1: SELECTION PUSHDOWN IN RELATIONAL ALGEBRA & SQL PLANNER
-- Unoptimized Algebraic Tree:
--   \pi_{name, title, due_date}(
--       \sigma_{department='AIML' \land return_date IS NULL}(
--           (MEMBER \bowtie LOAN) \bowtie BOOK_COPY \bowtie BOOK
--       )
--   )
-- Optimized Algebraic Tree (Selection Pushdown Heuristic):
--   \pi_{name, title, due_date}(
--       (\sigma_{department='AIML'}(MEMBER) \bowtie \sigma_{return_date IS NULL}(LOAN))
--       \bowtie BOOK_COPY \bowtie BOOK
--   )
-- PostgreSQL's optimizer pushes filter predicates down to base table scans
-- before executing join operators, reducing intermediate tuple cardinality.
-- ----------------------------------------------------------------------------

EXPLAIN (ANALYZE, COSTS, VERBOSE)
SELECT m.name, b.title, l.due_date
FROM member m
JOIN loan l       ON l.member_id = m.member_id
JOIN book_copy bc ON bc.copy_id = l.copy_id
JOIN book b       ON b.isbn = bc.isbn
WHERE m.department = 'AIML'
  AND l.return_date IS NULL;

-- ----------------------------------------------------------------------------
-- PART 2: BEFORE vs AFTER INDEXING WITH EXPLAIN (ANALYZE, BUFFERS)
-- Note on DBMS Cost Estimation:
-- On tiny single-page tables (< 20 rows), a cost-based optimizer rightfully
-- picks a Seq Scan (1 heap page read) over an Index Scan (1 index page + 1 heap page).
-- To observe genuine B-Tree index speedup without polluting our clean demo data,
-- we test inside a self-contained transaction with 4,000 synthetic loan tuples
-- and ROLLBACK at the end!
-- ----------------------------------------------------------------------------

BEGIN;

-- Drop the secondary index temporarily to measure the unindexed baseline plan
DROP INDEX IF EXISTS idx_loan_member_id;
DROP INDEX IF EXISTS idx_loan_due_active;

-- Insert 4,000 synthetic historical returned loan rows to span multiple 8KB heap pages
INSERT INTO loan (copy_id, member_id, librarian_id, issue_date, due_date, return_date)
SELECT
    CASE WHEN ((g % 17) + 1) = 6 THEN 1 ELSE ((g % 17) + 1) END, -- valid non-damaged copy_ids
    ((g % 6) + 2),                      -- member_ids 2..7 (leaving member_id = 1 highly selective!)
    ((g % 2) + 1),                      -- librarian_ids 1..2
    CURRENT_DATE - 400 - (g % 300),
    CURRENT_DATE - 386 - (g % 300),
    CURRENT_DATE - 388 - (g % 300)
FROM generate_series(1, 4000) AS g;

ANALYZE loan;

-- PLAN A: BEFORE INDEX (Forced to perform a full Sequential Scan across all 4,014 rows)
EXPLAIN (ANALYZE, COSTS, BUFFERS)
SELECT loan_id, copy_id, issue_date, due_date, return_date
FROM loan
WHERE member_id = 1;

-- Create targeted B-Tree index on loan(member_id)
CREATE INDEX idx_loan_member_id ON loan (member_id);
ANALYZE loan;

-- PLAN B: AFTER INDEX (Switches from Seq Scan to Index Scan / Bitmap Index Scan!)
EXPLAIN (ANALYZE, COSTS, BUFFERS)
SELECT loan_id, copy_id, issue_date, due_date, return_date
FROM loan
WHERE member_id = 1;

-- Roll back synthetic benchmark tuples so demo seed data stays pristine
ROLLBACK;

-- Ensure production index remains in place after rollback
CREATE INDEX IF NOT EXISTS idx_loan_member_id ON loan (member_id);

-- ----------------------------------------------------------------------------
-- PART 3: FULL-TEXT SEARCH GIN INDEX vs ILIKE SEQUENTIAL SCAN ON BOOK CATALOG
-- Demonstrates why leading-wildcard ILIKE '%algorithms%' forces a Seq Scan,
-- whereas to_tsvector(...) @@ plainto_tsquery(...) leverages GIN index idx_book_fts_gin!
-- ----------------------------------------------------------------------------

BEGIN;

INSERT INTO book (isbn, title, edition, publication_year, publisher_id, category_id, language)
SELECT
    '978-999' || lpad(g::text, 7, '0'),
    'General Engineering Reference Volume ' || g,
    '1st Edition',
    2020,
    1,
    2,
    'English'
FROM generate_series(1, 2500) AS g;

ANALYZE book;

-- PLAN C1: Leading-wildcard ILIKE (Cannot use B-Tree or GIN -> forced Seq Scan over 2,508 titles)
EXPLAIN (ANALYZE, COSTS, BUFFERS)
SELECT isbn, title, edition
FROM book
WHERE title ILIKE '%Algorithms%';

-- PLAN C2: PostgreSQL Full-Text Search with GIN Index (Bitmap Index Scan on idx_book_fts_gin!)
EXPLAIN (ANALYZE, COSTS, BUFFERS)
SELECT isbn, title, edition
FROM book
WHERE to_tsvector('english', coalesce(title, '') || ' ' || coalesce(edition, ''))
      @@ plainto_tsquery('english', 'Algorithms');

ROLLBACK;

