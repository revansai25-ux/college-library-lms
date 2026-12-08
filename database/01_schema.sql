-- ============================================================================
-- LIBRARY MANAGEMENT SYSTEM (DBMS MINI PROJECT - MODULES 1 TO 4)
-- Script 01: Relational Schema & Constraints (DDL)
-- Target DBMS: PostgreSQL
-- ============================================================================

-- Reset views and tables cleanly in reverse dependency order
DROP VIEW IF EXISTS catalog_summary CASCADE;
DROP VIEW IF EXISTS unpaid_fines CASCADE;
DROP VIEW IF EXISTS overdue_loans CASCADE;
DROP VIEW IF EXISTS available_copies CASCADE;

DROP TABLE IF EXISTS circulation_audit_log CASCADE;
DROP TABLE IF EXISTS fine CASCADE;
DROP TABLE IF EXISTS reservation CASCADE;
DROP TABLE IF EXISTS loan_renewal CASCADE;
DROP TABLE IF EXISTS loan CASCADE;
DROP TABLE IF EXISTS member_phone CASCADE;
DROP TABLE IF EXISTS member CASCADE;
DROP TABLE IF EXISTS librarian CASCADE;
DROP TABLE IF EXISTS supply CASCADE;
DROP TABLE IF EXISTS supplier CASCADE;
DROP TABLE IF EXISTS book_copy CASCADE;
DROP TABLE IF EXISTS book_author CASCADE;
DROP TABLE IF EXISTS author CASCADE;
DROP TABLE IF EXISTS book CASCADE;
DROP TABLE IF EXISTS category CASCADE;
DROP TABLE IF EXISTS publisher CASCADE;

-- 1. PUBLISHER (Extracted from BOOK to eliminate 3NF transitive dependency)
CREATE TABLE publisher (
    publisher_id SERIAL PRIMARY KEY,
    name         VARCHAR(120) NOT NULL CONSTRAINT uq_publisher_name UNIQUE,
    address      TEXT NOT NULL
);

-- 2. CATEGORY (Normalized lookup relation for book subject classification)
CREATE TABLE category (
    category_id SERIAL PRIMARY KEY,
    name        VARCHAR(80) NOT NULL CONSTRAINT uq_category_name UNIQUE
);

-- 3. BOOK (Describes an abstract bibliographic title, NOT a physical copy)
CREATE TABLE book (
    isbn             VARCHAR(20) PRIMARY KEY,
    title            VARCHAR(200) NOT NULL,
    edition          VARCHAR(40) NOT NULL DEFAULT '1st Edition',
    publication_year INT NOT NULL,
    publisher_id     INT NOT NULL,
    category_id      INT NOT NULL,
    CONSTRAINT chk_book_isbn_nonempty CHECK (length(trim(isbn)) >= 10),
    CONSTRAINT chk_book_pub_year CHECK (publication_year BETWEEN 1800 AND 2100),
    CONSTRAINT fk_book_publisher FOREIGN KEY (publisher_id)
        REFERENCES publisher(publisher_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_book_category FOREIGN KEY (category_id)
        REFERENCES category(category_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 4. AUTHOR (Stores distinct author entities)
CREATE TABLE author (
    author_id SERIAL PRIMARY KEY,
    name      VARCHAR(120) NOT NULL
);

-- 5. BOOK_AUTHOR (Resolves M:N relationship between BOOK and AUTHOR)
CREATE TABLE book_author (
    isbn      VARCHAR(20) NOT NULL,
    author_id INT NOT NULL,
    PRIMARY KEY (isbn, author_id),
    CONSTRAINT fk_ba_book FOREIGN KEY (isbn)
        REFERENCES book(isbn)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_ba_author FOREIGN KEY (author_id)
        REFERENCES author(author_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 6. BOOK_COPY (Represents each individual physical copy on the library shelf)
-- Note: Loan availability is derived from active LOAN rows rather than stored counts.
CREATE TABLE book_copy (
    copy_id        SERIAL PRIMARY KEY,
    isbn           VARCHAR(20) NOT NULL,
    copy_number    INT NOT NULL DEFAULT 1,
    shelf_location VARCHAR(40) NOT NULL,
    condition      VARCHAR(20) NOT NULL DEFAULT 'GOOD',
    CONSTRAINT chk_copy_number_positive CHECK (copy_number > 0),
    CONSTRAINT chk_copy_condition CHECK (condition IN ('NEW', 'GOOD', 'FAIR', 'WORN', 'DAMAGED')),
    CONSTRAINT uq_book_copy_number UNIQUE (isbn, copy_number),
    CONSTRAINT fk_copy_book FOREIGN KEY (isbn)
        REFERENCES book(isbn)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 7. SUPPLIER (External book vendors supplying stock to the college library)
CREATE TABLE supplier (
    supplier_id    SERIAL PRIMARY KEY,
    name           VARCHAR(120) NOT NULL,
    contact_number VARCHAR(20) NOT NULL,
    email          VARCHAR(120) NOT NULL CONSTRAINT uq_supplier_email UNIQUE,
    address        TEXT NOT NULL
);

-- 8. SUPPLY (Associative M:N relation recording procurement batches, cost, and quantity)
CREATE TABLE supply (
    supplier_id INT NOT NULL,
    isbn        VARCHAR(20) NOT NULL,
    supply_date DATE NOT NULL DEFAULT CURRENT_DATE,
    unit_cost   NUMERIC(10, 2) NOT NULL,
    quantity    INT NOT NULL,
    PRIMARY KEY (supplier_id, isbn, supply_date),
    CONSTRAINT chk_supply_unit_cost_positive CHECK (unit_cost > 0),
    CONSTRAINT chk_supply_quantity_positive CHECK (quantity > 0),
    CONSTRAINT fk_supply_supplier FOREIGN KEY (supplier_id)
        REFERENCES supplier(supplier_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_supply_book FOREIGN KEY (isbn)
        REFERENCES book(isbn)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 9. LIBRARIAN (Library staff who process loan issues and returns)
CREATE TABLE librarian (
    librarian_id SERIAL PRIMARY KEY,
    name         VARCHAR(120) NOT NULL,
    email        VARCHAR(120) NOT NULL CONSTRAINT uq_librarian_email UNIQUE,
    phone        VARCHAR(20)
);

-- 10. MEMBER (Students and faculty registered with the college library)
CREATE TABLE member (
    member_id  SERIAL PRIMARY KEY,
    name       VARCHAR(120) NOT NULL,
    email      VARCHAR(120) NOT NULL CONSTRAINT uq_member_email UNIQUE,
    department VARCHAR(80) NOT NULL,
    joined_on  DATE NOT NULL DEFAULT CURRENT_DATE
);

-- 11. MEMBER_PHONE (1NF mapping of ER diagram's multivalued Phone_Numbers attribute)
CREATE TABLE member_phone (
    member_id    INT NOT NULL,
    phone_number VARCHAR(20) NOT NULL,
    PRIMARY KEY (member_id, phone_number),
    CONSTRAINT chk_member_phone_len CHECK (length(trim(phone_number)) >= 7),
    CONSTRAINT fk_phone_member FOREIGN KEY (member_id)
        REFERENCES member(member_id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

-- 12. LOAN (Circulation record linking a specific BOOK_COPY, MEMBER, and LIBRARIAN)
CREATE TABLE loan (
    loan_id      SERIAL PRIMARY KEY,
    copy_id      INT NOT NULL,
    member_id    INT NOT NULL,
    librarian_id INT NOT NULL,
    issue_date   DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date     DATE NOT NULL,
    return_date  DATE,
    CONSTRAINT chk_loan_due_after_issue CHECK (due_date >= issue_date),
    CONSTRAINT chk_loan_return_after_issue CHECK (return_date IS NULL OR return_date >= issue_date),
    CONSTRAINT fk_loan_copy FOREIGN KEY (copy_id)
        REFERENCES book_copy(copy_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_loan_member FOREIGN KEY (member_id)
        REFERENCES member(member_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_loan_librarian FOREIGN KEY (librarian_id)
        REFERENCES librarian(librarian_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- Enforce physical reality: a copy can have at most ONE active (unreturned) loan at a time
CREATE UNIQUE INDEX uq_active_loan_per_copy
    ON loan (copy_id)
    WHERE return_date IS NULL;

-- 13. LOAN_RENEWAL (Unit 1 Weak Entity Type: identified by owner LOAN + partial key renewal_no)
CREATE TABLE loan_renewal (
    loan_id           INT NOT NULL,
    renewal_no        INT NOT NULL,
    renewed_on        DATE NOT NULL DEFAULT CURRENT_DATE,
    previous_due_date DATE NOT NULL,
    new_due_date      DATE NOT NULL,
    PRIMARY KEY (loan_id, renewal_no),
    CONSTRAINT chk_renewal_limit CHECK (renewal_no BETWEEN 1 AND 2),
    CONSTRAINT chk_renewal_extends_due CHECK (new_due_date > previous_due_date),
    CONSTRAINT fk_renewal_owner_loan FOREIGN KEY (loan_id)
        REFERENCES loan(loan_id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

-- 14. RESERVATION (Title-level hold placed by a MEMBER on a BOOK ISBN)
CREATE TABLE reservation (
    reservation_id   SERIAL PRIMARY KEY,
    member_id        INT NOT NULL,
    isbn             VARCHAR(20) NOT NULL,
    reservation_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status           VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    CONSTRAINT chk_reservation_status CHECK (status IN ('ACTIVE', 'FULFILLED', 'CANCELLED')),
    CONSTRAINT fk_reservation_member FOREIGN KEY (member_id)
        REFERENCES member(member_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_reservation_book FOREIGN KEY (isbn)
        REFERENCES book(isbn)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- Documented policy: At most ONE active reservation per (member_id, isbn) pair
CREATE UNIQUE INDEX uq_active_reservation_member_book
    ON reservation (member_id, isbn)
    WHERE status = 'ACTIVE';

-- 15. FINE (1 : 0..1 relationship with LOAN for overdue returns)
CREATE TABLE fine (
    fine_id        SERIAL PRIMARY KEY,
    loan_id        INT NOT NULL CONSTRAINT uq_fine_loan UNIQUE,
    amount         NUMERIC(10, 2) NOT NULL,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
    paid_on        DATE,
    CONSTRAINT chk_fine_amount_nonnegative CHECK (amount >= 0),
    CONSTRAINT chk_fine_payment_status CHECK (payment_status IN ('UNPAID', 'PAID', 'WAIVED')),
    CONSTRAINT chk_fine_paid_date_consistency CHECK (
        (payment_status = 'PAID' AND paid_on IS NOT NULL)
        OR (payment_status <> 'PAID' AND paid_on IS NULL)
    ),
    CONSTRAINT fk_fine_loan FOREIGN KEY (loan_id)
        REFERENCES loan(loan_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 16. CIRCULATION_AUDIT_LOG (Records automatic Trigger & Stored Procedure actions)
CREATE TABLE circulation_audit_log (
    audit_id    SERIAL PRIMARY KEY,
    logged_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source_name VARCHAR(80) NOT NULL,
    table_name  VARCHAR(50) NOT NULL,
    event_type  VARCHAR(40) NOT NULL,
    entity_ref  VARCHAR(60) NOT NULL,
    details     TEXT NOT NULL
);
