-- ============================================================================
-- LIBRARY MANAGEMENT SYSTEM (DBMS MINI PROJECT - MODULES 1 TO 4)
-- Script 02: Views, Assertions-via-Triggers, Triggers, Procedures & Functions
-- Fine Policy: 14-day standard loan, Rs. 10.00 per overdue day upon return
-- Waitlist Policy: FIFO reservation queue protection when active holds >= available copies
-- ============================================================================

DROP PROCEDURE IF EXISTS sp_issue_book CASCADE;
DROP PROCEDURE IF EXISTS sp_return_book CASCADE;
DROP FUNCTION IF EXISTS fn_member_borrowing_summary CASCADE;

-- ============================================================================
-- PART A: VIRTUAL TABLES (VIEWS)
-- Demonstrates Three-Schema Architecture (External Views) & Derived Attributes
-- ============================================================================

-- View 1: AVAILABLE_COPIES
CREATE OR REPLACE VIEW available_copies AS
SELECT
    bc.copy_id,
    bc.copy_number,
    bc.isbn,
    b.title,
    b.edition,
    c.name AS category_name,
    p.name AS publisher_name,
    bc.shelf_location,
    bc.condition
FROM book_copy bc
JOIN book b      ON b.isbn = bc.isbn
JOIN category c  ON c.category_id = b.category_id
JOIN publisher p ON p.publisher_id = b.publisher_id
WHERE bc.condition <> 'DAMAGED'
  AND NOT EXISTS (
      SELECT 1
      FROM loan l
      WHERE l.copy_id = bc.copy_id
        AND l.return_date IS NULL
  );

-- View 2: OVERDUE_LOANS
CREATE OR REPLACE VIEW overdue_loans AS
SELECT
    l.loan_id,
    l.copy_id,
    bc.copy_number,
    b.isbn,
    b.title,
    m.member_id,
    m.name AS member_name,
    m.email AS member_email,
    m.department,
    lib.name AS issued_by_librarian,
    l.issue_date,
    l.due_date,
    (CURRENT_DATE - l.due_date) AS days_overdue,
    ((CURRENT_DATE - l.due_date) * 10.00)::NUMERIC(10, 2) AS estimated_fine
FROM loan l
JOIN book_copy bc  ON bc.copy_id = l.copy_id
JOIN book b        ON b.isbn = bc.isbn
JOIN member m      ON m.member_id = l.member_id
JOIN librarian lib ON lib.librarian_id = l.librarian_id
WHERE l.return_date IS NULL
  AND l.due_date < CURRENT_DATE;

-- View 3: UNPAID_FINES
CREATE OR REPLACE VIEW unpaid_fines AS
SELECT
    f.fine_id,
    f.loan_id,
    m.member_id,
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
    f.payment_status
FROM fine f
JOIN loan l       ON l.loan_id = f.loan_id
JOIN member m     ON m.member_id = l.member_id
JOIN book_copy bc ON bc.copy_id = l.copy_id
JOIN book b       ON b.isbn = bc.isbn
WHERE f.payment_status = 'UNPAID';

-- View 4: CATALOG_SUMMARY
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
    COALESCE(res.active_reservations, 0) AS active_reservations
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

-- ============================================================================
-- PART B: ASSERTIONS & TRIGGERS (UNIT 3) + AUDIT TRAIL LOGGING
-- ============================================================================

-- 1. Cross-table Assertion & FIFO Reservation Waitlist Trigger before Loan Checkout
CREATE OR REPLACE FUNCTION fn_enforce_loan_assertions()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_condition        VARCHAR(20);
    v_isbn             VARCHAR(20);
    v_active_loans     INT;
    v_unpaid_fines     INT;
    v_avail_copies     INT;
    v_active_res_count INT;
    v_head_member_id   INT;
    v_head_member_name VARCHAR(120);
BEGIN
    SELECT condition, isbn
    INTO v_condition, v_isbn
    FROM book_copy
    WHERE copy_id = NEW.copy_id;

    -- Rule A: Damaged physical copies cannot be issued on active loans
    IF NEW.return_date IS NULL AND v_condition = 'DAMAGED' THEN
        RAISE EXCEPTION 'Cannot issue copy #% because its condition is marked DAMAGED.', NEW.copy_id;
    END IF;

    IF NEW.return_date IS NULL THEN
        -- Rule B: Borrowing caps (max 5 active loans, blocked if >= 3 unpaid fines)
        SELECT COUNT(*) INTO v_active_loans
        FROM loan
        WHERE member_id = NEW.member_id
          AND return_date IS NULL;

        IF v_active_loans >= 5 THEN
            RAISE EXCEPTION 'Member #% already holds the maximum allowed 5 active loans.', NEW.member_id;
        END IF;

        SELECT COUNT(*) INTO v_unpaid_fines
        FROM fine f
        JOIN loan l ON l.loan_id = f.loan_id
        WHERE l.member_id = NEW.member_id
          AND f.payment_status = 'UNPAID';

        IF v_unpaid_fines >= 3 THEN
            RAISE EXCEPTION 'Member #% has 3 or more unpaid fines and is blocked from new checkouts.', NEW.member_id;
        END IF;

        -- Rule C: FIFO Reservation Waitlist Protection
        -- Count currently available serviceable copies of this ISBN (before this INSERT commits)
        SELECT COUNT(*) INTO v_avail_copies
        FROM book_copy bc
        WHERE bc.isbn = v_isbn
          AND bc.condition <> 'DAMAGED'
          AND NOT EXISTS (
              SELECT 1 FROM loan l
              WHERE l.copy_id = bc.copy_id
                AND l.return_date IS NULL
          );

        SELECT COUNT(*) INTO v_active_res_count
        FROM reservation r
        WHERE r.isbn = v_isbn
          AND r.status = 'ACTIVE';

        -- When active holds >= available copies, only the top v_avail_copies
        -- members at the front of the FIFO queue may check out a copy!
        IF v_active_res_count > 0 AND v_active_res_count >= v_avail_copies
           AND NOT EXISTS (
               SELECT 1 FROM loan l
               WHERE l.copy_id = NEW.copy_id AND l.return_date IS NULL
           ) THEN
            IF NOT EXISTS (
                SELECT 1
                FROM (
                    SELECT r.member_id
                    FROM reservation r
                    WHERE r.isbn = v_isbn
                      AND r.status = 'ACTIVE'
                    ORDER BY r.reservation_date ASC, r.reservation_id ASC
                    LIMIT GREATEST(v_avail_copies, 1)
                ) fifo_allowed
                WHERE fifo_allowed.member_id = NEW.member_id
            ) THEN
                SELECT r.member_id, m.name
                INTO v_head_member_id, v_head_member_name
                FROM reservation r
                JOIN member m ON m.member_id = r.member_id
                WHERE r.isbn = v_isbn
                  AND r.status = 'ACTIVE'
                ORDER BY r.reservation_date ASC, r.reservation_id ASC
                LIMIT 1;

                RAISE EXCEPTION 'FIFO Waitlist: Copy #% (ISBN %) is held for earlier reserver Member #% (%).',
                    NEW.copy_id, v_isbn, v_head_member_id, v_head_member_name;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_loan_assertions ON loan;
CREATE TRIGGER trg_enforce_loan_assertions
BEFORE INSERT ON loan
FOR EACH ROW
EXECUTE FUNCTION fn_enforce_loan_assertions();

-- 2. Automatic Reservation Fulfillment on Loan Checkout + Audit Log
CREATE OR REPLACE FUNCTION fn_fulfill_reservation_on_checkout()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_isbn   VARCHAR(20);
    v_res_id INT;
BEGIN
    SELECT isbn INTO v_isbn
    FROM book_copy
    WHERE copy_id = NEW.copy_id;

    UPDATE reservation
    SET status = 'FULFILLED'
    WHERE member_id = NEW.member_id
      AND isbn = v_isbn
      AND status = 'ACTIVE'
    RETURNING reservation_id INTO v_res_id;

    IF v_res_id IS NOT NULL THEN
        INSERT INTO circulation_audit_log (source_name, table_name, event_type, entity_ref, details)
        VALUES (
            'trg_fulfill_reservation_on_checkout',
            'reservation',
            'AUTO_FULFILL_HOLD',
            'reservation_id=' || v_res_id,
            format('Auto-fulfilled Reservation #%s on ISBN %s when Member #%s checked out Copy #%s (Loan #%s).',
                   v_res_id, v_isbn, NEW.member_id, NEW.copy_id, NEW.loan_id)
        );
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fulfill_reservation_on_checkout ON loan;
CREATE TRIGGER trg_fulfill_reservation_on_checkout
AFTER INSERT ON loan
FOR EACH ROW
EXECUTE FUNCTION fn_fulfill_reservation_on_checkout();

-- 3. Automatic Overdue Fine Generation Trigger (Rs. 10.00 / overdue day) + Audit Log
CREATE OR REPLACE FUNCTION fn_generate_overdue_fine()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_days_late   INT;
    v_fine_amount NUMERIC(10, 2);
    v_fine_id     INT;
BEGIN
    IF NEW.return_date IS NOT NULL AND NEW.return_date > NEW.due_date THEN
        v_days_late := (NEW.return_date - NEW.due_date);
        v_fine_amount := ROUND(v_days_late * 10.00, 2);

        INSERT INTO fine (loan_id, amount, payment_status, paid_on)
        VALUES (NEW.loan_id, v_fine_amount, 'UNPAID', NULL)
        ON CONFLICT (loan_id)
        DO UPDATE SET amount = EXCLUDED.amount
        WHERE fine.payment_status = 'UNPAID'
        RETURNING fine_id INTO v_fine_id;

        IF v_fine_id IS NOT NULL THEN
            INSERT INTO circulation_audit_log (source_name, table_name, event_type, entity_ref, details)
            VALUES (
                'trg_generate_overdue_fine',
                'fine',
                'AUTO_CREATE_FINE',
                'fine_id=' || v_fine_id,
                format('Loan #%s returned %s day(s) past due_date (%s > %s); assessed fine Rs. %s.',
                       NEW.loan_id, v_days_late, NEW.return_date, NEW.due_date, v_fine_amount)
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_generate_overdue_fine ON loan;
CREATE TRIGGER trg_generate_overdue_fine
AFTER INSERT OR UPDATE OF return_date ON loan
FOR EACH ROW
EXECUTE FUNCTION fn_generate_overdue_fine();

-- 4. Weak Entity Synchronization Trigger: LOAN_RENEWAL -> updates LOAN.due_date + Audit Log
CREATE OR REPLACE FUNCTION fn_apply_loan_renewal()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_return_date DATE;
BEGIN
    SELECT return_date INTO v_return_date
    FROM loan
    WHERE loan_id = NEW.loan_id;

    IF v_return_date IS NOT NULL THEN
        RAISE EXCEPTION 'Cannot renew loan #% because it has already been returned.', NEW.loan_id;
    END IF;

    UPDATE loan
    SET due_date = NEW.new_due_date
    WHERE loan_id = NEW.loan_id;

    INSERT INTO circulation_audit_log (source_name, table_name, event_type, entity_ref, details)
    VALUES (
        'trg_apply_loan_renewal',
        'loan',
        'WEAK_ENTITY_RENEWAL',
        format('loan_id=%s,renewal_no=%s', NEW.loan_id, NEW.renewal_no),
        format('Weak entity LOAN_RENEWAL(%s, %s) extended Loan #%s due_date from %s to %s.',
               NEW.loan_id, NEW.renewal_no, NEW.loan_id, NEW.previous_due_date, NEW.new_due_date)
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_apply_loan_renewal ON loan_renewal;
CREATE TRIGGER trg_apply_loan_renewal
AFTER INSERT ON loan_renewal
FOR EACH ROW
EXECUTE FUNCTION fn_apply_loan_renewal();

-- ============================================================================
-- PART C: STORED PROCEDURES & TABLE-VALUED FUNCTIONS (AAT WEEK 6 RUBRIC)
-- ============================================================================

-- Stored Procedure 1: sp_issue_book
-- Encapsulates loan checkout + audit trail inside a reusable database procedure
CREATE OR REPLACE PROCEDURE sp_issue_book(
    IN    p_copy_id      INT,
    IN    p_member_id    INT,
    IN    p_librarian_id INT,
    IN    p_loan_days    INT DEFAULT 14,
    INOUT p_loan_id      INT DEFAULT NULL,
    INOUT p_due_date     DATE DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
BEGIN
    IF p_loan_days <= 0 OR p_loan_days > 60 THEN
        RAISE EXCEPTION 'Loan duration must be between 1 and 60 days (got %).', p_loan_days;
    END IF;

    INSERT INTO loan (copy_id, member_id, librarian_id, issue_date, due_date)
    VALUES (p_copy_id, p_member_id, p_librarian_id, CURRENT_DATE, CURRENT_DATE + p_loan_days)
    RETURNING loan_id, due_date INTO p_loan_id, p_due_date;

    INSERT INTO circulation_audit_log (source_name, table_name, event_type, entity_ref, details)
    VALUES (
        'sp_issue_book',
        'loan',
        'PROC_CHECKOUT',
        'loan_id=' || p_loan_id,
        format('CALL sp_issue_book: Issued Copy #%s to Member #%s via Librarian #%s (due %s).',
               p_copy_id, p_member_id, p_librarian_id, p_due_date)
    );
END;
$$;

-- Stored Procedure 2: sp_return_book
-- Records return_date on an active loan and returns any fine generated by trigger
CREATE OR REPLACE PROCEDURE sp_return_book(
    IN    p_loan_id     INT,
    IN    p_return_date DATE DEFAULT NULL,
    INOUT p_fine_id     INT DEFAULT NULL,
    INOUT p_fine_amount NUMERIC(10, 2) DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_existing_return DATE;
    v_effective_date  DATE := COALESCE(p_return_date, CURRENT_DATE);
BEGIN
    SELECT return_date INTO v_existing_return
    FROM loan
    WHERE loan_id = p_loan_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Loan #% does not exist.', p_loan_id;
    END IF;

    IF v_existing_return IS NOT NULL THEN
        RAISE EXCEPTION 'Loan #% was already returned on %.', p_loan_id, v_existing_return;
    END IF;

    UPDATE loan
    SET return_date = v_effective_date
    WHERE loan_id = p_loan_id;

    SELECT fine_id, amount
    INTO p_fine_id, p_fine_amount
    FROM fine
    WHERE loan_id = p_loan_id;

    INSERT INTO circulation_audit_log (source_name, table_name, event_type, entity_ref, details)
    VALUES (
        'sp_return_book',
        'loan',
        'PROC_RETURN',
        'loan_id=' || p_loan_id,
        format('CALL sp_return_book: Returned Loan #%s on %s (Triggered Fine: %s).',
               p_loan_id, v_effective_date, COALESCE('Rs. ' || p_fine_amount::TEXT, 'None'))
    );
END;
$$;

-- Table-Valued Function: fn_member_borrowing_summary
-- Returns consolidated circulation, reservation, phone, and fine statistics for one or all members
CREATE OR REPLACE FUNCTION fn_member_borrowing_summary(p_member_id INT DEFAULT NULL)
RETURNS TABLE (
    member_id           INT,
    member_name         VARCHAR,
    department          VARCHAR,
    phone_count         BIGINT,
    total_loans         BIGINT,
    active_loans        BIGINT,
    overdue_loans       BIGINT,
    active_reservations BIGINT,
    paid_fines_total    NUMERIC,
    unpaid_fines_total  NUMERIC
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        m.member_id,
        m.name AS member_name,
        m.department,
        (SELECT COUNT(*) FROM member_phone mp WHERE mp.member_id = m.member_id) AS phone_count,
        (SELECT COUNT(*) FROM loan l WHERE l.member_id = m.member_id) AS total_loans,
        (SELECT COUNT(*) FROM loan l WHERE l.member_id = m.member_id AND l.return_date IS NULL) AS active_loans,
        (SELECT COUNT(*) FROM loan l WHERE l.member_id = m.member_id AND l.return_date IS NULL AND l.due_date < CURRENT_DATE) AS overdue_loans,
        (SELECT COUNT(*) FROM reservation r WHERE r.member_id = m.member_id AND r.status = 'ACTIVE') AS active_reservations,
        COALESCE((
            SELECT SUM(f.amount) FROM fine f JOIN loan l ON l.loan_id = f.loan_id
            WHERE l.member_id = m.member_id AND f.payment_status = 'PAID'
        ), 0)::NUMERIC(10, 2) AS paid_fines_total,
        COALESCE((
            SELECT SUM(f.amount) FROM fine f JOIN loan l ON l.loan_id = f.loan_id
            WHERE l.member_id = m.member_id AND f.payment_status = 'UNPAID'
        ), 0)::NUMERIC(10, 2) AS unpaid_fines_total
    FROM member m
    WHERE p_member_id IS NULL OR m.member_id = p_member_id
    ORDER BY m.member_id ASC;
$$;
