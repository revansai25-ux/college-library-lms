-- ============================================================================
-- LIBRARY MANAGEMENT SYSTEM (DBMS MINI PROJECT - MODULES 1 TO 4)
-- Script 05: SQL Query Evidence & Relational Algebra Translations (Units 2 & 3)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SECTION 1: BASIC RETRIEVAL (SELECT, WHERE, ORDER BY, DISTINCT)
-- Relational Algebra: \pi_{department}(MEMBER)  and  \sigma_{publication_year >= 2019}(BOOK)
-- ----------------------------------------------------------------------------

-- Q1.1: List distinct academic departments represented among library members
SELECT DISTINCT department
FROM member
ORDER BY department ASC;

-- Q1.2: Retrieve books published in or after 2019 ordered newest first
SELECT isbn, title, edition, publication_year
FROM book
WHERE publication_year >= 2019
ORDER BY publication_year DESC, title ASC;

-- ----------------------------------------------------------------------------
-- SECTION 2: MULTI-TABLE JOINS (INNER JOIN & LEFT OUTER JOIN)
-- Relational Algebra: BOOK \bowtie BOOK_AUTHOR \bowtie AUTHOR
-- ----------------------------------------------------------------------------

-- Q2.1: Books joined with their authors, publisher, and subject category
SELECT
    b.isbn,
    b.title,
    a.name AS author_name,
    p.name AS publisher_name,
    c.name AS category_name
FROM book b
JOIN book_author ba ON ba.isbn = b.isbn
JOIN author a       ON a.author_id = ba.author_id
JOIN publisher p    ON p.publisher_id = b.publisher_id
JOIN category c     ON c.category_id = b.category_id
ORDER BY b.title, a.name;

-- Q2.2: Full loan circulation register with member, physical copy, title, and librarian
SELECT
    l.loan_id,
    m.name AS member_name,
    m.department,
    b.title AS book_title,
    bc.copy_id,
    bc.shelf_location,
    lib.name AS issued_by,
    l.issue_date,
    l.due_date,
    l.return_date
FROM loan l
JOIN member m      ON m.member_id = l.member_id
JOIN book_copy bc  ON bc.copy_id = l.copy_id
JOIN book b        ON b.isbn = bc.isbn
JOIN librarian lib ON lib.librarian_id = l.librarian_id
ORDER BY l.issue_date DESC;

-- Q2.3: Active and historical reservations with title and member details
SELECT
    r.reservation_id,
    r.reservation_date,
    r.status,
    m.name AS member_name,
    b.isbn,
    b.title
FROM reservation r
JOIN member m ON m.member_id = r.member_id
JOIN book b   ON b.isbn = r.isbn
ORDER BY r.reservation_date DESC;

-- ----------------------------------------------------------------------------
-- SECTION 3: RELATIONAL ALGEBRA SET OPERATIONS (UNION, INTERSECT, EXCEPT)
-- ----------------------------------------------------------------------------

-- Q3.1: Set Intersection (\cap) - Members who currently have BOTH an active loan AND an active reservation
SELECT member_id FROM loan WHERE return_date IS NULL
INTERSECT
SELECT member_id FROM reservation WHERE status = 'ACTIVE';

-- Q3.2: Set Difference (-) - Registered books that have NEVER been reserved
SELECT isbn, title FROM book
EXCEPT
SELECT b.isbn, b.title
FROM book b
JOIN reservation r ON r.isbn = b.isbn;

-- ----------------------------------------------------------------------------
-- SECTION 4: AGGREGATE QUERIES WITH GROUP BY AND HAVING
-- ----------------------------------------------------------------------------

-- Q4.1: Physical copy count and healthy copy count per title
SELECT
    b.isbn,
    b.title,
    COUNT(bc.copy_id) AS total_copies,
    COUNT(bc.copy_id) FILTER (WHERE bc.condition <> 'DAMAGED') AS serviceable_copies
FROM book b
LEFT JOIN book_copy bc ON bc.isbn = b.isbn
GROUP BY b.isbn, b.title
ORDER BY total_copies DESC, b.title;

-- Q4.2: Borrowing volume per member (filtering members with >= 2 historical/active loans via HAVING)
SELECT
    m.member_id,
    m.name,
    m.department,
    COUNT(l.loan_id) AS total_loans,
    COUNT(l.loan_id) FILTER (WHERE l.return_date IS NULL) AS active_loans
FROM member m
JOIN loan l ON l.member_id = m.member_id
GROUP BY m.member_id, m.name, m.department
HAVING COUNT(l.loan_id) >= 2
ORDER BY total_loans DESC;

-- Q4.3: Fine revenue summary grouped by payment_status
SELECT
    payment_status,
    COUNT(fine_id) AS fine_count,
    SUM(amount) AS total_amount,
    ROUND(AVG(amount), 2) AS avg_fine
FROM fine
GROUP BY payment_status
ORDER BY payment_status;

-- ----------------------------------------------------------------------------
-- SECTION 5: SUBQUERIES (IN, NOT EXISTS, CORRELATED SUBQUERIES)
-- ----------------------------------------------------------------------------

-- Q5.1: Members who currently hold at least one overdue loan
SELECT m.member_id, m.name, m.email, m.department
FROM member m
WHERE m.member_id IN (
    SELECT l.member_id
    FROM loan l
    WHERE l.return_date IS NULL
      AND l.due_date < CURRENT_DATE
);

-- Q5.2: Book titles that currently have ZERO active loans across all physical copies
SELECT b.isbn, b.title, b.edition
FROM book b
WHERE NOT EXISTS (
    SELECT 1
    FROM book_copy bc
    JOIN loan l ON l.copy_id = bc.copy_id
    WHERE bc.isbn = b.isbn
      AND l.return_date IS NULL
)
ORDER BY b.title;

-- Q5.3: Correlated subquery (mirrors Syllabus Lab Program 3.v)
-- Suppliers who charged strictly more for some book than the average unit_cost of that book
SELECT DISTINCT s.supplier_id, s.name AS supplier_name, sp.isbn, b.title, sp.unit_cost
FROM supply sp
JOIN supplier s ON s.supplier_id = sp.supplier_id
JOIN book b     ON b.isbn = sp.isbn
WHERE sp.unit_cost > (
    SELECT AVG(sp2.unit_cost)
    FROM supply sp2
    WHERE sp2.isbn = sp.isbn
);

-- ----------------------------------------------------------------------------
-- SECTION 6: COMPLEX QUERIES & RELATIONAL DIVISION (\div)
-- ----------------------------------------------------------------------------

-- Q6.1: Popular Titles - Books borrowed strictly more times than the average borrows per title
WITH title_loan_counts AS (
    SELECT
        b.isbn,
        b.title,
        c.name AS category_name,
        COUNT(l.loan_id) AS borrow_count
    FROM book b
    JOIN category c        ON c.category_id = b.category_id
    LEFT JOIN book_copy bc ON bc.isbn = b.isbn
    LEFT JOIN loan l       ON l.copy_id = bc.copy_id
    GROUP BY b.isbn, b.title, c.name
)
SELECT
    isbn,
    title,
    category_name,
    borrow_count,
    ROUND((SELECT AVG(borrow_count) FROM title_loan_counts), 2) AS catalog_avg_borrows
FROM title_loan_counts
WHERE borrow_count > (SELECT AVG(borrow_count) FROM title_loan_counts)
ORDER BY borrow_count DESC, title ASC;

-- Q6.2: RELATIONAL DIVISION (\div) - Double NOT EXISTS formulation
-- Question: "Find members who have borrowed EVERY book in the 'Database Systems' category."
-- Algebra:  \pi_{member_id, isbn}(LOAN \bowtie BOOK_COPY) \div \pi_{isbn}(\sigma_{name='Database Systems'}(BOOK \bowtie CATEGORY))
SELECT m.member_id, m.name, m.email, m.department
FROM member m
WHERE EXISTS (
    SELECT 1
    FROM book b0
    JOIN category c0 ON c0.category_id = b0.category_id
    WHERE c0.name = 'Database Systems'
)
AND NOT EXISTS (
    -- There does NOT exist any book in 'Database Systems' ...
    SELECT b.isbn
    FROM book b
    JOIN category c ON c.category_id = b.category_id
    WHERE c.name = 'Database Systems'
      AND NOT EXISTS (
          -- ... that member m has NEVER borrowed (across any physical copy)
          SELECT 1
          FROM loan l
          JOIN book_copy bc ON bc.copy_id = l.copy_id
          WHERE l.member_id = m.member_id
            AND bc.isbn = b.isbn
      )
)
ORDER BY m.member_id;

-- Q6.3: RELATIONAL DIVISION (\div) on Suppliers (mirrors Syllabus Lab Program 3.ii/iii)
-- Question: "Find suppliers who have supplied EVERY book in the 'Database Systems' category."
SELECT s.supplier_id, s.name, s.email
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
);

-- ----------------------------------------------------------------------------
-- SECTION 7: TABLE-VALUED FUNCTION & TRIGGER AUDIT TRAIL (AAT WEEK 6 RUBRIC)
-- ----------------------------------------------------------------------------

-- Q7.1: Invoke table-valued function fn_member_borrowing_summary for all members
SELECT * FROM fn_member_borrowing_summary(NULL);

-- Q7.2: Inspect automatic Trigger & Stored Procedure Audit Trail
SELECT audit_id, source_name, table_name, event_type, entity_ref, details
FROM circulation_audit_log
ORDER BY audit_id DESC;

