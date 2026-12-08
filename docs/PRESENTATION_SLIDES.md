# 10-Slide AAT Presentation Deck Outline — College Library Management System

Use this slide-by-slide structure for your Week 8/9 AAT Final Demo & Viva Voce (`26AM3IPDBM`).

---

## Slide 1: Title & Project Overview
- **Title**: College Library Management System — Relational Database Design & Full-Stack Implementation
- **Course**: Database Management Systems (`26AM3IPDBM`, Semester IV — Modules 1 to 4)
- **Stack**: PostgreSQL 19 · Node.js & Express (Parameterized SQL) · React 18 (Vite)

## Slide 2: Problem Statement & Three-Schema Architecture (Module 1)
- **Problems Solved**: Eliminates spreadsheet redundancy, stale manual `Available_Quantity` counters, multivalued contact strings, and unvalidated circulation rules.
- **Three-Schema Architecture**:
  - *External Level*: 4 SQL Views (`available_copies`, `overdue_loans`, `unpaid_fines`, `catalog_summary`) + Librarian/Member UIs.
  - *Conceptual Level*: 16 BCNF relations, PK/FK/CHECK constraints, 4 triggers, 2 stored procedures, 1 UDF.
  - *Internal Level*: B-Tree, Partial Unique, and Full-Text `GIN` indexes in PostgreSQL 19.

## Slide 3: Refined Chen-Notation ER Diagram (Module 1 — 5 CIE Marks)
- **Visual**: Embed `docs/er_diagram_chen.png`.
- **Key Highlights**:
  - **Title (`BOOK`) vs. Physical Stock (`BOOK_COPY`)**: Reservations apply to an ISBN; loans apply to a physical `copy_id`.
  - **Weak Entity Type**: `LOAN_RENEWAL` (double rectangle) identified by owner `LOAN` + dashed partial key `Renewal_No` (`1..2`).
  - **Multivalued & Derived Attributes**: `Phone_Numbers` (double oval → `MEMBER_PHONE`) and `Available_Copies` (dashed oval → derived view).

## Slide 4: ER-to-Relational Mapping & Declarative Constraints (Module 2)
- 16 tables mapped via Elmasri & Navathe's 7-step algorithm (`database/01_schema.sql`).
- **Standout PostgreSQL Constraints**:
  - `uq_active_loan_per_copy`: Partial unique index (`WHERE return_date IS NULL`) preventing double-checkout of a physical copy.
  - `uq_active_reservation_member_book`: Partial unique index (`WHERE status = 'ACTIVE'`) allowing 1 active hold per `(member, isbn)` while retaining history.
  - Referential Integrity: `ON DELETE CASCADE` (`member_phone`, `book_author`, `loan_renewal`) vs. `ON DELETE RESTRICT` (`loan`, `supply`, `book_copy`).

## Slide 5: Functional Dependencies, Minimal Cover & BCNF (Module 4)
- Show universal relation `UNIV_1NF` with candidate key `(loan_id, author_id, phone_number)` derived via attribute closure $X^+$.
- Show removal of redundant transitive FDs (`isbn → pub_name`, `isbn → pub_addr`) to obtain Minimal Cover $F_c$.
- Summarize decomposition: `UNF → 1NF → 2NF → 3NF → BCNF` across all 16 tables.

## Slide 6: Views, Stored Procedures, Assertions & Triggers (Module 3)
- **Stored Procedures**: `CALL sp_issue_book(...)` and `CALL sp_return_book(...)` + table-valued function `fn_member_borrowing_summary`.
- **Assertion & FIFO Waitlist Trigger (`trg_enforce_loan_assertions`)**: Blocks `DAMAGED` copies, enforces loan/fine limits, and holds copies for the #1 member in the FIFO reservation queue.
- **Automation Triggers**: `trg_generate_overdue_fine` (Rs. 10/day upon late return), `trg_fulfill_reservation_on_checkout`, `trg_apply_loan_renewal`, all logging to `circulation_audit_log`.

## Slide 7: Relational Algebra & Division ($\div$) in SQL (Modules 2 & 3)
- Highlight double correlated `NOT EXISTS` implementation of Relational Division:
  - *"Members who borrowed EVERY book in 'Database Systems'"* → returns `#1 Aarav Sharma` and `#7 Prof. Vivek Iyer`.
  - *"Suppliers supplying EVERY book in 'Database Systems'"* → returns `#1 Sapna Academic Book House`.

## Slide 8: Query Optimization & PostgreSQL 19 `EXPLAIN ANALYZE` (Module 2)
- **Selection Pushdown**: Filtering `department = 'AIML'` and `return_date IS NULL` at leaf table scans prior to 4-table join (`0.143 ms`).
- **B-Tree Index (`idx_loan_member_id`)**: `Seq Scan` (`0.925 ms`, 30 buffers) → `Bitmap Index Scan` (`0.047 ms`, 3 buffers — **19.7× faster**).
- **Full-Text `GIN` Index (`idx_book_fts_gin`)**: `ILIKE '%Algorithms%'` (`1.972 ms`) → `tsvector @@ tsquery` (`0.391 ms` — **5.0× faster**).

## Slide 9: Live Full-Stack Demonstration Flow (5 Minutes)
1. Expand the **Live PostgreSQL 19 SQL & Trigger Inspector Drawer** at the bottom of the screen.
2. Search catalog (toggle `ILIKE` vs `GIN FTS`) & show **Visual Charts**.
3. Place a reservation, test duplicate-hold block & **FIFO Waitlist** protection, then issue copy via `CALL sp_issue_book`.
4. Renew loan (+7d Weak Entity `LOAN_RENEWAL`), return overdue loan #6 via `CALL sp_return_book` to trigger Rs. 80 fine, and settle fine.
5. Open **7. SQL Reports & Views** to test interactive Category Division ($\div$) and live `EXPLAIN ANALYZE`.

## Slide 10: Conclusion & Future Scope (Module 5 Bridge)
- Achieved lossless-join BCNF design, zero redundant availability counters, declarative + procedural integrity, and verified index optimization.
- **Future Scope (Module 5)**: Serializable transaction isolation testing under concurrent checkouts, RFID barcode scanning, and NoSQL document search catalog mirror.
