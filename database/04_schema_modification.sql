-- ============================================================================
-- LIBRARY MANAGEMENT SYSTEM (DBMS MINI PROJECT - MODULES 1 TO 4)
-- Script 04: Safe Schema Modification (Unit 3 - ALTER TABLE)
-- ============================================================================

-- Example 1: Safely add a 'language' column to BOOK with a sensible DEFAULT
-- Using IF NOT EXISTS + DEFAULT ensures existing tuples and queries do not break.
ALTER TABLE book
    ADD COLUMN IF NOT EXISTS language VARCHAR(30) NOT NULL DEFAULT 'English';

-- Example 2: Add a named CHECK constraint validating supported catalog languages
ALTER TABLE book
    DROP CONSTRAINT IF EXISTS chk_book_language_valid;

ALTER TABLE book
    ADD CONSTRAINT chk_book_language_valid
    CHECK (language IN ('English', 'Kannada', 'Hindi', 'German', 'French'));

-- Refresh catalog_summary view so the new column is exposed cleanly to applications
CREATE OR REPLACE VIEW catalog_summary AS
SELECT
    b.isbn,
    b.title,
    b.edition,
    b.publication_year,
    b.publisher_id,
    p.name AS publisher_name,
    b.category_id,
    c.name AS category_name,
    COALESCE(auth.authors, 'Unknown Author') AS authors,
    COALESCE(cp.total_copies, 0) AS total_copies,
    COALESCE(cp.available_count, 0) AS available_copies,
    COALESCE(res.active_reservations, 0) AS active_reservations,
    b.language
FROM book b
JOIN publisher p ON p.publisher_id = b.publisher_id
JOIN category c  ON c.category_id = b.category_id
LEFT JOIN (
    SELECT
        ba.isbn,
        STRING_AGG(a.name, ', ' ORDER BY a.name) AS authors
    FROM book_author ba
    JOIN author a ON a.author_id = ba.author_id
    GROUP BY ba.isbn
) auth ON auth.isbn = b.isbn
LEFT JOIN (
    SELECT
        bc.isbn,
        COUNT(*) AS total_copies,
        COUNT(*) FILTER (
            WHERE bc.condition <> 'DAMAGED'
              AND NOT EXISTS (
                  SELECT 1 FROM loan l
                  WHERE l.copy_id = bc.copy_id AND l.return_date IS NULL
              )
        ) AS available_count
    FROM book_copy bc
    GROUP BY bc.isbn
) cp ON cp.isbn = b.isbn
LEFT JOIN (
    SELECT
        r.isbn,
        COUNT(*) AS active_reservations
    FROM reservation r
    WHERE r.status = 'ACTIVE'
    GROUP BY r.isbn
) res ON res.isbn = b.isbn;

-- Also add helpful operational indexes for production & query optimization
CREATE INDEX IF NOT EXISTS idx_book_category_id   ON book (category_id);
CREATE INDEX IF NOT EXISTS idx_book_publisher_id  ON book (publisher_id);
CREATE INDEX IF NOT EXISTS idx_copy_isbn          ON book_copy (isbn);
CREATE INDEX IF NOT EXISTS idx_loan_member_id     ON loan (member_id);
CREATE INDEX IF NOT EXISTS idx_loan_due_active    ON loan (due_date) WHERE return_date IS NULL;
CREATE INDEX IF NOT EXISTS idx_reservation_isbn   ON reservation (isbn);

-- Full-Text Search GIN Index on BOOK for fast tsvector catalog search optimization
CREATE INDEX IF NOT EXISTS idx_book_fts_gin
    ON book
    USING GIN (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(edition, '')));

