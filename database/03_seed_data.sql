-- ============================================================================
-- LIBRARY MANAGEMENT SYSTEM (DBMS MINI PROJECT - MODULES 1 TO 4)
-- Script 03: Sample Data Population (DML)
-- Covers: multi-copy books, multi-author books, multivalued member phones,
--         active loans, overdue loans, returned on-time & late loans,
--         auto-triggered paid & unpaid fines, reservations, weak-entity
--         loan renewals, and relational division ("for every") test cases!
-- ============================================================================

-- 1. PUBLISHERS
INSERT INTO publisher (name, address) VALUES
('Pearson Education', 'Chennai, Tamil Nadu, India'),
('McGraw Hill Education', 'Noida, Uttar Pradesh, India'),
('MIT Press', 'Cambridge, Massachusetts, USA'),
('O''Reilly Media', 'Sebastopol, California, USA'),
('Cambridge University Press', 'Bengaluru, Karnataka, India');

-- 2. CATEGORIES
INSERT INTO category (name) VALUES
('Database Systems'),
('Algorithms & Data Structures'),
('Operating Systems'),
('Computer Networks'),
('Artificial Intelligence');

-- 3. BOOKS (8 titles across 5 categories; 3 titles in 'Database Systems' for Division demo!)
INSERT INTO book (isbn, title, edition, publication_year, publisher_id, category_id) VALUES
('978-0133970777', 'Fundamentals of Database Systems', '7th Edition', 2017, 1, 1),
('978-0078022159', 'Database System Concepts', '7th Edition', 2019, 2, 1),
('978-0321884497', 'NoSQL Distilled', '1st Edition', 2013, 1, 1),
('978-0262046305', 'Introduction to Algorithms', '4th Edition', 2022, 3, 2),
('978-1119800361', 'Operating System Concepts', '10th Edition', 2018, 2, 3),
('978-0133594140', 'Computer Networking: A Top-Down Approach', '8th Edition', 2021, 1, 4),
('978-1492032649', 'Hands-On Machine Learning', '3rd Edition', 2022, 4, 5),
('978-0134610993', 'Artificial Intelligence: A Modern Approach', '4th Edition', 2020, 1, 5);

-- 4. AUTHORS (Includes co-authors and authors across multiple books, e.g., Abraham Silberschatz)
INSERT INTO author (name) VALUES
('Ramez Elmasri'),          -- 1
('Shamkant B. Navathe'),    -- 2
('Abraham Silberschatz'),   -- 3 (co-authored BOTH Database System Concepts AND Operating System Concepts!)
('Henry F. Korth'),         -- 4
('S. Sudarshan'),           -- 5
('Pramod J. Sadalage'),     -- 6
('Martin Fowler'),          -- 7
('Thomas H. Cormen'),       -- 8
('Charles E. Leiserson'),   -- 9
('Ronald L. Rivest'),       -- 10
('Clifford Stein'),         -- 11
('James F. Kurose'),        -- 12
('Keith W. Ross'),          -- 13
('Aurelien Geron'),         -- 14
('Stuart Russell'),         -- 15
('Peter Norvig');           -- 16

-- 5. BOOK_AUTHOR (M:N links)
INSERT INTO book_author (isbn, author_id) VALUES
('978-0133970777', 1), ('978-0133970777', 2),
('978-0078022159', 3), ('978-0078022159', 4), ('978-0078022159', 5),
('978-0321884497', 6), ('978-0321884497', 7),
('978-0262046305', 8), ('978-0262046305', 9), ('978-0262046305', 10), ('978-0262046305', 11),
('978-1119800361', 3),
('978-0133594140', 12), ('978-0133594140', 13),
('978-1492032649', 14),
('978-0134610993', 15), ('978-0134610993', 16);

-- 6. BOOK_COPY (18 physical copies across the 8 titles, including DAMAGED and multi-copy sets)
INSERT INTO book_copy (isbn, copy_number, shelf_location, condition) VALUES
-- Fundamentals of Database Systems (3 copies: IDs 1, 2, 3)
('978-0133970777', 1, 'RACK-A1-S1', 'NEW'),
('978-0133970777', 2, 'RACK-A1-S1', 'GOOD'),
('978-0133970777', 3, 'RACK-A1-S2', 'FAIR'),
-- Database System Concepts (3 copies: IDs 4, 5, 6)
('978-0078022159', 1, 'RACK-A1-S3', 'GOOD'),
('978-0078022159', 2, 'RACK-A1-S3', 'GOOD'),
('978-0078022159', 3, 'RACK-A1-S4', 'DAMAGED'),
-- NoSQL Distilled (2 copies: IDs 7, 8)
('978-0321884497', 1, 'RACK-A2-S1', 'GOOD'),
('978-0321884497', 2, 'RACK-A2-S1', 'NEW'),
-- Introduction to Algorithms (3 copies: IDs 9, 10, 11)
('978-0262046305', 1, 'RACK-B1-S1', 'NEW'),
('978-0262046305', 2, 'RACK-B1-S1', 'GOOD'),
('978-0262046305', 3, 'RACK-B1-S2', 'WORN'),
-- Operating System Concepts (2 copies: IDs 12, 13)
('978-1119800361', 1, 'RACK-C1-S1', 'GOOD'),
('978-1119800361', 2, 'RACK-C1-S1', 'FAIR'),
-- Computer Networking (2 copies: IDs 14, 15)
('978-0133594140', 1, 'RACK-D1-S1', 'GOOD'),
('978-0133594140', 2, 'RACK-D1-S2', 'NEW'),
-- Hands-On Machine Learning (1 copy: ID 16 - easily becomes 100% checked out for reservation demo)
('978-1492032649', 1, 'RACK-E1-S1', 'NEW'),
-- Artificial Intelligence: A Modern Approach (2 copies: IDs 17, 18)
('978-0134610993', 1, 'RACK-E1-S2', 'GOOD'),
('978-0134610993', 2, 'RACK-E1-S2', 'GOOD');

-- 7. SUPPLIERS
INSERT INTO supplier (name, contact_number, email, address) VALUES
('Sapna Academic Book House', '+91-80-40114455', 'orders@sapnabooks.example.in', 'Gandhinagar, Bengaluru'),
(' Higginbothams Campus Supply', '+91-44-28521841', 'academic@higginbothams.example.in', 'Anna Salai, Chennai'),
('TechBooks India Distributors', '+91-22-22615599', 'sales@techbooksindia.example.in', 'Fort, Mumbai');
UPDATE supplier SET name = trim(name);

-- 8. SUPPLY (Supplier 1 supplies EVERY book in 'Database Systems' category -> great for Division query!)
INSERT INTO supply (supplier_id, isbn, supply_date, unit_cost, quantity) VALUES
(1, '978-0133970777', CURRENT_DATE - 180, 650.00, 3),
(1, '978-0078022159', CURRENT_DATE - 180, 720.00, 3),
(1, '978-0321884497', CURRENT_DATE - 150, 480.00, 2),
(1, '978-0262046305', CURRENT_DATE - 120, 950.00, 2),
(2, '978-0262046305', CURRENT_DATE - 90,  910.00, 1),
(2, '978-1119800361', CURRENT_DATE - 140, 680.00, 2),
(2, '978-0133594140', CURRENT_DATE - 110, 740.00, 2),
(3, '978-1492032649', CURRENT_DATE - 75, 1150.00, 1),
(3, '978-0134610993', CURRENT_DATE - 60,  890.00, 2),
(3, '978-0133970777', CURRENT_DATE - 45,  690.00, 2);

-- 9. LIBRARIANS
INSERT INTO librarian (name, email, phone) VALUES
('Dr. Kavitha Rao', 'kavitha.rao@college.edu.in', '+91-9845011223'),
('Suresh Kulkarni', 'suresh.kulkarni@college.edu.in', '+91-9845099887');

-- 10. MEMBERS (7 college students/faculty across departments)
INSERT INTO member (name, email, department, joined_on) VALUES
('Aarav Sharma',    'aarav.sharma@student.college.edu.in',    'AIML', CURRENT_DATE - 300),
('Diya Nair',       'diya.nair@student.college.edu.in',       'CSE',  CURRENT_DATE - 280),
('Rohan Verma',     'rohan.verma@student.college.edu.in',     'AIML', CURRENT_DATE - 240),
('Sneha Menon',     'sneha.menon@student.college.edu.in',     'ISE',  CURRENT_DATE - 210),
('Karthik Bhat',    'karthik.bhat@student.college.edu.in',    'ECE',  CURRENT_DATE - 180),
('Ananya Deshmukh', 'ananya.deshmukh@student.college.edu.in', 'CSE',  CURRENT_DATE - 120),
('Prof. Vivek Iyer','vivek.iyer@faculty.college.edu.in',      'AIML', CURRENT_DATE - 400);

-- 11. MEMBER_PHONE (Demonstrates multivalued phone numbers: Aarav & Diya have 2 numbers each)
INSERT INTO member_phone (member_id, phone_number) VALUES
(1, '+91-9880112233'),
(1, '+91-8023456789'),
(2, '+91-9845123456'),
(2, '+91-9900112244'),
(3, '+91-9740556677'),
(4, '+91-9611223344'),
(5, '+91-9448778899'),
(6, '+91-9986334455'),
(7, '+91-9844001100');

-- 12. LOANS
-- Note: Trigger trg_generate_overdue_fine automatically creates FINE rows for returned late loans!
INSERT INTO loan (copy_id, member_id, librarian_id, issue_date, due_date, return_date) VALUES
-- Loan 1: Aarav borrowed Fundamentals of DB Systems (returned on time)
(1, 1, 1, CURRENT_DATE - 60, CURRENT_DATE - 46, CURRENT_DATE - 48),
-- Loan 2: Aarav borrowed Database System Concepts (returned 6 days late -> auto Rs. 60 fine!)
(4, 1, 1, CURRENT_DATE - 45, CURRENT_DATE - 31, CURRENT_DATE - 25),
-- Loan 3: Aarav borrowed NoSQL Distilled (returned on time -> Aarav has now borrowed EVERY book in 'Database Systems'!)
(7, 1, 2, CURRENT_DATE - 24, CURRENT_DATE - 10, CURRENT_DATE - 12),

-- Loan 4: Diya borrowed Introduction to Algorithms (returned 9 days late -> auto Rs. 90 fine, which we mark PAID below)
(9, 2, 1, CURRENT_DATE - 50, CURRENT_DATE - 36, CURRENT_DATE - 27),
-- Loan 5: Diya borrowed Fundamentals of DB Systems (currently ACTIVE and on time)
(2, 2, 2, CURRENT_DATE - 5,  CURRENT_DATE + 9,  NULL),

-- Loan 6: Rohan borrowed Operating System Concepts (currently ACTIVE and OVERDUE by 8 days!)
(12, 3, 1, CURRENT_DATE - 22, CURRENT_DATE - 8, NULL),
-- Loan 7: Rohan borrowed Hands-On Machine Learning (only copy! currently ACTIVE and OVERDUE by 4 days!)
(16, 3, 2, CURRENT_DATE - 18, CURRENT_DATE - 4, NULL),

-- Loan 8: Sneha borrowed Computer Networking (returned 5 days late -> auto Rs. 50 UNPAID fine!)
(14, 4, 1, CURRENT_DATE - 30, CURRENT_DATE - 16, CURRENT_DATE - 11),
-- Loan 9: Sneha borrowed Database System Concepts (currently ACTIVE, will receive a Weak-Entity renewal below)
(5, 4, 2, CURRENT_DATE - 11, CURRENT_DATE + 3,  NULL),

-- Loan 10: Karthik borrowed Introduction to Algorithms (currently ACTIVE and OVERDUE by 12 days!)
(10, 5, 1, CURRENT_DATE - 26, CURRENT_DATE - 12, NULL),

-- Loan 11: Prof. Vivek borrowed AI: A Modern Approach (currently ACTIVE and on time)
(17, 7, 1, CURRENT_DATE - 3,  CURRENT_DATE + 11, NULL),
-- Loan 12: Prof. Vivek also borrowed all 3 'Database Systems' titles earlier (2nd member matching Division query!)
(3, 7, 2, CURRENT_DATE - 90, CURRENT_DATE - 76, CURRENT_DATE - 80),
(4, 7, 2, CURRENT_DATE - 75, CURRENT_DATE - 61, CURRENT_DATE - 62),
(8, 7, 1, CURRENT_DATE - 55, CURRENT_DATE - 41, CURRENT_DATE - 43);

-- Mark Diya's fine (from Loan 4) as PAID so the database demonstrates BOTH PAID and UNPAID fines!
UPDATE fine
SET payment_status = 'PAID',
    paid_on = CURRENT_DATE - 26
WHERE loan_id = 4;

-- 13. LOAN_RENEWAL (Weak Entity instance: Renewal #1 on Sneha's active Loan #9)
-- Trigger trg_apply_loan_renewal automatically updates loan #9's due_date to CURRENT_DATE + 10
INSERT INTO loan_renewal (loan_id, renewal_no, renewed_on, previous_due_date, new_due_date) VALUES
(9, 1, CURRENT_DATE - 1, CURRENT_DATE + 3, CURRENT_DATE + 10);

-- 14. RESERVATIONS (Active, Fulfilled, and Cancelled examples)
INSERT INTO reservation (member_id, isbn, reservation_date, status) VALUES
-- Ananya reserves Hands-On Machine Learning (whose sole copy #16 is checked out to Rohan)
(6, '978-1492032649', CURRENT_DATE - 3, 'ACTIVE'),
-- Diya also reserves Hands-On Machine Learning
(2, '978-1492032649', CURRENT_DATE - 1, 'ACTIVE'),
-- Karthik reserves Fundamentals of Database Systems
(5, '978-0133970777', CURRENT_DATE - 2, 'ACTIVE'),
-- Historical fulfilled & cancelled reservations
(1, '978-0321884497', CURRENT_DATE - 28, 'FULFILLED'),
(4, '978-0262046305', CURRENT_DATE - 20, 'CANCELLED');
