# Viva Voce Cheat Sheet — Library Management System (Units 1 to 4)

Quick, high-precision answers connecting **26AM3IPDBM** theory questions directly to your project files.

---

## Unit 1: DBMS Architecture & ER Modeling

1. **How does your project illustrate the Three-Schema Architecture and Data Independence?**
   - **Internal Schema (Physical Level)**: Storage structures and B-Tree/partial indexes (`idx_loan_member_id`, `uq_active_loan_per_copy`, `idx_loan_due_active`) in PostgreSQL 19. Adding or dropping `idx_loan_member_id` in `06_optimization_explain.sql` changes execution speed (`0.925 ms → 0.047 ms`) without changing any SQL query (**Physical Data Independence**).
   - **Conceptual Schema (Logical Level)**: The 15 normalized base tables in `database/01_schema.sql` (`book`, `book_copy`, `loan`, `member`, `fine`, etc.) and their integrity constraints.
   - **External Schema (View Level)**: Role-tailored virtual views (`available_copies`, `overdue_loans`, `unpaid_fines`, `catalog_summary`) in `database/02_views_and_triggers.sql`. When `ALTER TABLE book ADD COLUMN language` ran in `04_schema_modification.sql`, existing views and queries continued working unchanged (**Logical Data Independence**).

2. **Why did you split `BOOK` and `BOOK_COPY` instead of keeping `Quantity` and `Available_Quantity` on `BOOK`?**
   - A **reservation** applies to an abstract bibliographic title (`BOOK.isbn`), whereas a **loan** checks out one specific physical barcode (`BOOK_COPY.copy_id`) with its own shelf location and physical condition (`NEW`, `GOOD`, `DAMAGED`).
   - Storing `Available_Quantity` on `BOOK` creates a redundant derived attribute prone to update anomalies. Instead, availability is derived dynamically via the `available_copies` and `catalog_summary` views (`NOT EXISTS (SELECT 1 FROM loan l WHERE l.copy_id = bc.copy_id AND l.return_date IS NULL)`).

3. **Where is the Weak Entity Type in your ER diagram and relational schema?**
   - `LOAN_RENEWAL` is a **Weak Entity Type** owned by `LOAN` via the identifying relationship `HAS_RENEWAL` (total participation, `1:N`).
   - Its **partial key (discriminator)** is `renewal_no` (`1` or `2`), which cannot identify a renewal globally on its own.
   - Following **Elmasri & Navathe Step 2** of ER-to-Relational mapping, its primary key is the composite `(loan_id, renewal_no)` with `FOREIGN KEY (loan_id) REFERENCES loan(loan_id) ON DELETE CASCADE`.

4. **How was the multivalued `Phone_Numbers` oval on `MEMBER` mapped?**
   - Following **Elmasri & Navathe Step 6**, multivalued attributes violate **1NF** if stuffed into a single string/array column. It was mapped to a separate relation `MEMBER_PHONE(member_id PK/FK, phone_number PK)` with `ON DELETE CASCADE`.

---

## Unit 2: Relational Model, Relational Algebra & Query Optimization

5. **How is Relational Division ($\div$) implemented in SQL in your project?**
   - Query: *"Find members who have borrowed EVERY book in the 'Database Systems' category."*
   - Algebra: $\pi_{\text{member\_id, isbn}}(\text{LOAN} \bowtie \text{BOOK\_COPY}) \div \pi_{\text{isbn}}(\sigma_{\text{name}='Database Systems'}(\text{BOOK} \bowtie \text{CATEGORY}))$.
   - SQL has no `DIVIDE` keyword, so we express $R \div S$ using De Morgan's equivalence ($\forall x \in S, P(x) \equiv \neg \exists x \in S, \neg P(x)$) via **double correlated `NOT EXISTS`** in `database/05_queries_and_algebra.sql` (Q6.2 & Q6.3).

6. **What does Selection Pushdown do, and what did `EXPLAIN ANALYZE` show?**
   - **Selection Pushdown** pushes $\sigma_{\text{department}='AIML'}$ onto `MEMBER` and $\sigma_{\text{return\_date IS NULL}}$ onto `LOAN` *before* computing joins, shrinking intermediate tuple counts early.
   - In `06_optimization_explain.sql`, on 4,014 loan rows, `WHERE member_id = 1` without an index required a `Seq Scan` reading 30 shared buffers (`cost=0.00..80.18`, `0.925 ms`). After creating B-Tree index `idx_loan_member_id`, PostgreSQL switched to `Bitmap Index Scan` reading only 3 buffers (`cost=4.30..13.49`, `0.047 ms`).

---

## Unit 3: Complex Queries, Assertions, Triggers, Views & Schema Modification

7. **How are Assertions and Triggers demonstrated?**
   - **Assertion via BEFORE Trigger (`trg_enforce_loan_assertions`)**: Standard SQL-92 `CREATE ASSERTION` is not implemented directly in PostgreSQL, so cross-table invariants (blocking checkout of `DAMAGED` copies, capping active loans at 5, and blocking members with $\ge 3$ unpaid fines) are enforced in a `BEFORE INSERT ON loan` PL/pgSQL trigger.
   - **Automatic Overdue Fine Trigger (`trg_generate_overdue_fine`)**: `AFTER INSERT OR UPDATE OF return_date ON loan` checks `NEW.return_date > NEW.due_date` and automatically inserts `amount = (NEW.return_date - NEW.due_date) * 10.00` into `FINE` with `payment_status = 'UNPAID'`.
   - **Reservation Auto-Fulfillment Trigger (`trg_fulfill_reservation_on_checkout`)**: `AFTER INSERT ON loan` transitions any matching `'ACTIVE'` reservation for `(member_id, isbn)` to `'FULFILLED'`.

---

## Unit 4: Functional Dependencies & Normalization

8. **Why is your final 15-table schema in 3NF and BCNF?**
   - **1NF**: All attributes are atomic (`MEMBER_PHONE` eliminates multivalued phone lists; `BOOK_AUTHOR` eliminates repeating author lists).
   - **2NF**: Every non-prime attribute is **fully functionally dependent** on the whole candidate key (in composite-key tables `BOOK_AUTHOR(isbn, author_id)`, `MEMBER_PHONE(member_id, phone_number)`, `SUPPLY(supplier_id, isbn, supply_date)`, and `LOAN_RENEWAL(loan_id, renewal_no)`, no non-key attribute depends on only part of the key).
   - **3NF & BCNF**: Transitive dependencies such as `isbn → publisher_id → publisher_name, address` and `copy_id → isbn → title` were decomposed into `PUBLISHER`, `CATEGORY`, `BOOK`, and `BOOK_COPY`. In every one of the 16 relations, for every non-trivial FD $X \to Y$, $X$ is a **superkey**, satisfying **BCNF** with lossless-join and dependency preservation.

---

## Bonus Viva Questions (Procedures, Waitlist, GIN Index & Referential Actions)

9. **What is the difference between your Stored Procedures (`sp_issue_book`, `sp_return_book`) and Table-Valued Function (`fn_member_borrowing_summary`)?**
   - **Stored Procedures (`CREATE PROCEDURE` / `CALL`)** encapsulate multi-step write workflows with `INOUT` parameters (`sp_issue_book` validates loan duration, inserts into `loan`, and writes an audit record; `sp_return_book` updates `return_date` and returns any trigger-generated fine).
   - **Table-Valued Functions (`CREATE FUNCTION ... RETURNS TABLE`)** can be queried directly inside `SELECT * FROM fn_member_borrowing_summary(NULL)` to return derived relational sets.

10. **How does FIFO Reservation Waitlist Protection work?**
    - Inside `fn_enforce_loan_assertions()` (`BEFORE INSERT ON loan`), PostgreSQL counts currently available serviceable copies ($A$) and active reservations ($R$) for the copy's `isbn`. Whenever $R \ge A$, only the top $A$ earliest reservers (`ORDER BY reservation_date ASC, reservation_id ASC`) are permitted to check out that copy; walk-ins or later reservers receive a clear waitlist exception.

11. **Why add a `GIN` index when we already had B-Tree indexes?**
    - Standard B-Tree indexes cannot accelerate leading-wildcard queries (`title ILIKE '%Algorithms%'`). A PostgreSQL `GIN` (Generalized Inverted Index) on `to_tsvector('english', title || ' ' || edition)` indexes stemmed English lexemes, cutting search latency over 2,508 books from **`1.972 ms` (`Seq Scan`) to `0.391 ms` (`Bitmap Index Scan`)**.

12. **How can you demonstrate `ON DELETE CASCADE` vs. `ON DELETE RESTRICT` live in the UI?**
    - **RESTRICT**: Try deleting an existing member with loans (e.g., `#1 Aarav Sharma`) or a book with physical copies → PostgreSQL blocks it with `23503` foreign-key violation (`fk_loan_member` / `fk_copy_book`).
    - **CASCADE**: Register a new member with 2 phone numbers (0 loans) and click **Delete Member** → PostgreSQL deletes the `member` row and automatically cascades deletion of all dependent rows in `member_phone`!

