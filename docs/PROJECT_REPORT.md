# Database Management Systems (26AM3IPDBM) — AAT Mini Project Report

## Project Title: College Library Management System (Modules 1–4)

- **Technology Stack**: PostgreSQL 19 · Node.js & Express REST API · React 18 (Vite)
- **Syllabus Scope**: Unit 1 (DBMS Architecture & ER Model), Unit 2 (Relational Model, Relational Algebra, Basic SQL & Query Optimization), Unit 3 (DML, Complex SQL, Assertions, Triggers, Views & Schema Modification), Unit 4 (Functional Dependencies, Minimal Cover & Normalization through BCNF)

---

## 1. Problem Statement, Objectives & Requirements (Module 1 & AAT Week 1–2)

### 1.1 Problem Statement
Manual or spreadsheet-based college library registers suffer from severe data redundancy, inconsistent availability counts, inability to distinguish an abstract book title from its individual physical copies on shelves, multivalued contact fields, and error-prone manual overdue fine calculations. When a single spreadsheet row combines book metadata, author names, supplier batches, member details, and borrowing dates, updating a publisher's address or tracking two copies of the same textbook leads to **insertion, deletion, and update anomalies**.

### 1.2 Objectives
1. Design a **refined Entity-Relationship (ER) model** separating bibliographic titles (`BOOK`) from physical shelf stock (`BOOK_COPY`), incorporating M:N relationships, multivalued attributes, and a **Weak Entity Type** (`LOAN_RENEWAL`).
2. Map the ER design into a **BCNF-normalized relational schema** in PostgreSQL 19 with declarative `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, partial unique index, and `CHECK` constraints.
3. Implement **Views**, **Triggers**, **Assertions-via-Triggers**, **Relational Division ($\div$)** queries, **Schema Modification (`ALTER TABLE`)**, and **Query Optimization (`EXPLAIN ANALYZE`)**.
4. Expose workflows through an **Express + React** web application with distinct **Librarian** and **Member** views.

### 1.3 Users & Functional Scope
- **Librarian**: Manage titles, authors, publishers, categories, and physical copies; manage members and multivalued phone numbers; manage suppliers and procurement batches; issue, renew, and return copies; settle or waive overdue fines; inspect SQL reports and execution plans.
- **Member (Student / Faculty)**: Search the catalog with live derived availability; inspect physical copy shelf locations; place title-level reservations; view personal loans, renewals, reservations, and fines.

### 1.4 Documented Business Rules & Constraints
1. **Title vs. Copy Separation**: Reservations apply to an abstract `BOOK` (`isbn`), whereas loans check out a specific physical `BOOK_COPY` (`copy_id`).
2. **Derived Availability**: No manual `Available_Quantity` counter is stored; availability is derived dynamically from whether a copy has an active loan (`return_date IS NULL`) and is not `DAMAGED`.
3. **Loan Period & Renewals**: Standard checkout duration is **14 days**. An active loan can be renewed at most **2 times** (+7 days each), modeled via the weak entity `LOAN_RENEWAL(loan_id, renewal_no)`.
4. **Overdue Fine Rule**: Returning a copy after `due_date` automatically triggers a fine of **Rs. 10.00 per overdue day** (`(return_date - due_date) * 10.00`) in `FINE` with `payment_status = 'UNPAID'`.
5. **Reservation Uniqueness**: A member may hold **at most one `ACTIVE` reservation per `isbn`** at any moment (historical `FULFILLED` or `CANCELLED` rows remain permitted).
6. **Borrowing Assertions**: `DAMAGED` copies cannot be checked out; members with $\ge 5$ active loans or $\ge 3$ unpaid fines are blocked from new checkouts.

---

## 2. Three-Schema Architecture & Data Independence (Module 1)

```mermaid
flowchart TD
    subgraph EXT["External Level (User Views / VDL)"]
        LUI["Librarian UI (Catalog, Circulation, Suppliers, SQL Reports)"]
        MUI["Member UI (Search, Reserve, Personal Loans & Fines)"]
        V1["VIEW available_copies"]
        V2["VIEW overdue_loans"]
        V3["VIEW unpaid_fines"]
        V4["VIEW catalog_summary"]
    end

    subgraph CON["Conceptual Level (Logical Relational Schema / DDL)"]
        T1["Catalog Relations: publisher, category, book, author, book_author, book_copy"]
        T2["Procurement Relations: supplier, supply"]
        T3["People Relations: librarian, member, member_phone"]
        T4["Circulation Relations: loan, loan_renewal (Weak), reservation, fine"]
        TRG["PL/pgSQL Triggers & Integrity Constraints"]
    end

    subgraph INT["Internal Level (Physical Storage / PostgreSQL 19)"]
        HEAP["8 KB Heap Pages & TOAST Storage"]
        IDX1["B-Tree Indexes: idx_loan_member_id, idx_copy_isbn, idx_book_category_id"]
        IDX2["Partial Unique Indexes: uq_active_loan_per_copy, uq_active_reservation_member_book"]
    end

    LUI --> V1 & V2 & V3 & V4
    MUI --> V1 & V4
    V1 & V2 & V3 & V4 --> T1 & T3 & T4
    LUI & MUI --> T1 & T2 & T3 & T4
    T1 & T2 & T3 & T4 --- TRG
    T1 & T2 & T3 & T4 --> HEAP
    HEAP --- IDX1 & IDX2
```

- **Logical Data Independence**: In `database/04_schema_modification.sql`, we execute `ALTER TABLE book ADD COLUMN language VARCHAR(30) NOT NULL DEFAULT 'English'`. Existing external views (`available_copies`, `overdue_loans`, `unpaid_fines`) and application queries continue operating without modification.
- **Physical Data Independence**: In `database/06_optimization_explain.sql`, creating B-Tree index `idx_loan_member_id` changes PostgreSQL's physical access path from `Seq Scan` to `Bitmap Index Scan` (`0.925 ms → 0.047 ms`) without changing a single character of application SQL.

---

## 3. Refined ER Model, Structural Constraints & Weak Entity (Module 1)

### 3.1 Refinements from Initial ER Diagram
| Initial ER Element | Design Problem Identified | Refined ER Solution |
| :--- | :--- | :--- |
| `BOOK(Quantity, Available_Quantity)` | Stored availability drifts out of sync and cannot distinguish individual damaged or borrowed copies. | Split into `BOOK` (bibliographic title) and `BOOK_COPY` (physical copy); derive availability dynamically via active `LOAN` rows. |
| `BOOK(Author, Publisher, Category)` | Single `Author` string violates 1NF for co-authored textbooks; repeating publisher address causes 3NF transitive anomalies. | Extracted `AUTHOR` + M:N `BOOK_AUTHOR`, `PUBLISHER`, and `CATEGORY`. |
| `SUPPLIER` 1:N `BOOK` (`SUPPLIES`) | Multiple vendors can supply the same ISBN across different dates and unit prices. | Upgraded to M:N relationship `SUPPLY(supplier_id, isbn, supply_date, unit_cost, quantity)`. |
| `MEMBER` multivalued `Phone_Numbers` | Multivalued oval cannot be stored atomically in a single relational column (1NF). | Mapped to `MEMBER_PHONE(member_id, phone_number)`. |
| `ISSUE` linked to `BOOK` | Issuing an ISBN does not record *which* physical copy left the shelf. | Renamed `LOAN` and linked to `BOOK_COPY(copy_id)`. |
| Missing Weak Entity showcase | Unit 1 requires modeling Weak Entity Types & identifying relationships. | Added `LOAN_RENEWAL` as a **Weak Entity** owned by `LOAN` with partial key `renewal_no`. |

### 3.2 Refined Entity-Relationship Diagram
```mermaid
erDiagram
    PUBLISHER ||--o{ BOOK : "publishes (1:N)"
    CATEGORY ||--o{ BOOK : "classifies (1:N)"
    BOOK ||--|{ BOOK_AUTHOR : "written_by"
    AUTHOR ||--o{ BOOK_AUTHOR : "writes"
    BOOK ||--o{ BOOK_COPY : "has_physical_copy (1:N)"
    SUPPLIER ||--o{ SUPPLY : "provides"
    BOOK ||--o{ SUPPLY : "procured_in"
    MEMBER ||--o{ MEMBER_PHONE : "has_phone (1:N)"
    BOOK_COPY ||--o{ LOAN : "checked_out_in (1:N)"
    MEMBER ||--o{ LOAN : "borrows (1:N)"
    LIBRARIAN ||--o{ LOAN : "processes (1:N)"
    LOAN ||--o{ LOAN_RENEWAL : "HAS_RENEWAL (Identifying 1:N)"
    LOAN ||--o| FINE : "incurs (1:0..1)"
    MEMBER ||--o{ RESERVATION : "places (1:N)"
    BOOK ||--o{ RESERVATION : "reserved_for (1:N)"

    PUBLISHER {
        int publisher_id PK
        varchar name UK
        text address
    }
    CATEGORY {
        int category_id PK
        varchar name UK
    }
    BOOK {
        varchar isbn PK
        varchar title
        varchar edition
        int publication_year
        varchar language
        int publisher_id FK
        int category_id FK
    }
    AUTHOR {
        int author_id PK
        varchar name
    }
    BOOK_AUTHOR {
        varchar isbn PK,FK
        int author_id PK,FK
    }
    BOOK_COPY {
        int copy_id PK
        varchar isbn FK
        int copy_number
        varchar shelf_location
        varchar condition
    }
    SUPPLIER {
        int supplier_id PK
        varchar name
        varchar contact_number
        varchar email UK
        text address
    }
    SUPPLY {
        int supplier_id PK,FK
        varchar isbn PK,FK
        date supply_date PK
        numeric unit_cost
        int quantity
    }
    LIBRARIAN {
        int librarian_id PK
        varchar name
        varchar email UK
        varchar phone
    }
    MEMBER {
        int member_id PK
        varchar name
        varchar email UK
        varchar department
        date joined_on
    }
    MEMBER_PHONE {
        int member_id PK,FK
        varchar phone_number PK
    }
    LOAN {
        int loan_id PK
        int copy_id FK
        int member_id FK
        int librarian_id FK
        date issue_date
        date due_date
        date return_date
    }
    LOAN_RENEWAL {
        int loan_id PK,FK
        int renewal_no PK "Partial Key (1..2)"
        date renewed_on
        date previous_due_date
        date new_due_date
    }
    RESERVATION {
        int reservation_id PK
        int member_id FK
        varchar isbn FK
        date reservation_date
        varchar status
    }
    FINE {
        int fine_id PK
        int loan_id FK,UK
        numeric amount
        varchar payment_status
        date paid_on
    }
```

### 3.3 Structural Constraints: Cardinality Ratios & `(min, max)` Participation
| Relationship | Entity A `(min, max)` | Ratio | Entity B `(min, max)` | Participation Notes |
| :--- | :--- | :---: | :--- | :--- |
| `PUBLISHES` | `PUBLISHER` `(0, N)` | `1 : N` | `BOOK` `(1, 1)` | Total on `BOOK` (`publisher_id NOT NULL`) |
| `CLASSIFIES` | `CATEGORY` `(0, N)` | `1 : N` | `BOOK` `(1, 1)` | Total on `BOOK` (`category_id NOT NULL`) |
| `BOOK_AUTHOR` | `BOOK` `(1, N)` | `M : N` | `AUTHOR` `(0, M)` | Book has $\ge 1$ author; author may have multiple books |
| `HAS_COPY` | `BOOK` `(0, N)` | `1 : N` | `BOOK_COPY` `(1, 1)` | Total on `BOOK_COPY` (`isbn NOT NULL`) |
| `SUPPLY` | `SUPPLIER` `(0, N)` | `M : N` | `BOOK` `(0, M)` | Relationship attributes: `supply_date`, `unit_cost`, `quantity` |
| `BORROWS / PROCESSES` | `MEMBER` / `LIBRARIAN` `(0, N)` | `1 : N` | `LOAN` `(1, 1)` | Total on `LOAN` (every loan requires member, copy, librarian) |
| `HAS_RENEWAL` *(Identifying)* | `LOAN` `(0, 2)` | `1 : N` | `LOAN_RENEWAL` `(1, 1)` | **Weak Entity** total participation (`ON DELETE CASCADE`) |
| `INCURS` | `LOAN` `(0, 1)` | `1 : 0..1` | `FINE` `(1, 1)` | Optional on `LOAN`; total on `FINE` (`loan_id UNIQUE NOT NULL`) |
| `RESERVES` | `MEMBER` `(0, N)`, `BOOK` `(0, N)` | `1 : N` | `RESERVATION` `(1, 1)` | Partial unique constraint limits active holds to 1 per `(member, isbn)` |

---

## 4. ER-to-Relational Mapping & Schema vs. Instance (Module 2)

Applying **Elmasri & Navathe's 7-Step Mapping Algorithm**:
1. **Step 1 (Regular Strong Entities)**: Created `publisher`, `category`, `book`, `author`, `book_copy`, `supplier`, `librarian`, `member`, `loan`, `reservation`.
2. **Step 2 (Weak Entity Types)**: Mapped `LOAN_RENEWAL` by including owner primary key `loan_id` (`REFERENCES loan(loan_id) ON DELETE CASCADE`) combined with partial key `renewal_no` to form composite PK `(loan_id, renewal_no)`.
3. **Step 3 (Binary `1:1` / `1:0..1` Relationships)**: Mapped `LOAN — INCURS — FINE` by placing `loan_id INT NOT NULL UNIQUE` inside `fine` (since `FINE` has total participation while only overdue returned loans incur a fine, avoiding `NULL` columns on `loan`).
4. **Step 4 (Binary `1:N` Relationships)**: Placed `publisher_id` and `category_id` FKs in `book`; `isbn` FK in `book_copy`; `copy_id`, `member_id`, and `librarian_id` FKs in `loan`; `member_id` and `isbn` FKs in `reservation`.
5. **Step 5 (Binary `M:N` Relationships)**: Created `book_author(isbn, author_id)` and `supply(supplier_id, isbn, supply_date, unit_cost, quantity)`.
6. **Step 6 (Multivalued Attributes)**: Mapped `MEMBER.Phone_Numbers` into `member_phone(member_id, phone_number)` with composite primary key `(member_id, phone_number)`.

### Schema vs. Instance Distinction
- **Relation Schema** (Intension — time-invariant structure):
  $$\text{MEMBER\_PHONE}(\underline{\text{member\_id}}, \underline{\text{phone\_number}})$$
- **Relation Instance** (Extension — snapshot of tuples at time $t$ in `lms_db`):
  `{(1, '+91-9880112233'), (1, '+91-8023456789'), (2, '+91-9845123456'), (2, '+91-9900112244'), ...}`

---

## 5. Functional Dependencies, Minimal Cover & Normalization Walkthrough (Module 4)

### 5.1 Unnormalized Universal Relation & Anomalies
Suppose a naive designer combined circulation, copy, book, publisher, author, and member phone data into a single universal table:

$$\text{UNIV\_LIBRARY}(\text{loan\_id, copy\_id, shelf, cond, isbn, title, pub\_id, pub\_name, pub\_addr, authors, member\_id, m\_name, m\_email, dept, m\_phones, issue\_date, due\_date, return\_date})$$

This suffers from all three update anomalies (Informal Design Guideline 2):
- **Insertion Anomaly**: Cannot insert a newly purchased book (`isbn`, `title`) or a new publisher until some member borrows a copy (`loan_id` cannot be `NULL`).
- **Deletion Anomaly**: Deleting the sole loan record of a book inadvertently erases the book's title, ISBN, and publisher address.
- **Update Anomaly**: *"Pearson Education"* appears across dozens of loan rows; updating its address in one row while missing another leaves inconsistent database state.

### 5.2 First Normal Form (1NF)
`authors` (e.g. `{"Ramez Elmasri", "Shamkant B. Navathe"}`) and `m_phones` (e.g. `{"+91-9880112233", "+91-8023456789"}`) are non-atomic / multivalued. Flattening repeating values into atomic rows with `author_id` and `phone_number` yields `UNIV_1NF`:

$$\text{UNIV\_1NF}(\underline{\text{loan\_id}}, \underline{\text{author\_id}}, \underline{\text{phone\_number}}, \text{copy\_id, shelf, cond, isbn, title, pub\_id, pub\_name, pub\_addr, author\_name, member\_id, m\_name, m\_email, dept, issue\_date, due\_date, return\_date})$$

### 5.3 Functional Dependencies ($F$), Armstrong's Axioms & Attribute Closure
The non-trivial Functional Dependencies $F$ holding on `UNIV_1NF` are:
- $f_1: \text{loan\_id} \to \text{copy\_id, member\_id, issue\_date, due\_date, return\_date}$
- $f_2: \text{copy\_id} \to \text{isbn, shelf, cond}$
- $f_3: \text{isbn} \to \text{title, pub\_id, pub\_name, pub\_addr}$
- $f_4: \text{pub\_id} \to \text{pub\_name, pub\_addr}$
- $f_5: \text{author\_id} \to \text{author\_name}$
- $f_6: \text{member\_id} \to \text{m\_name, m\_email, dept}$
- $f_7: \text{m\_email} \to \text{member\_id}$

#### Proof Using Armstrong's Axioms ($\text{loan\_id} \to \text{pub\_addr}$)
1. $\text{loan\_id} \to \text{copy\_id, member\_id, issue\_date, due\_date, return\_date}$ (Given $f_1$)
2. $\text{copy\_id, member\_id, ...} \to \text{copy\_id}$ (**Reflexivity**, since $\{\text{copy\_id}\} \subseteq \text{RHS}$)
3. $\text{loan\_id} \to \text{copy\_id}$ (**Transitivity** on 1 and 2 — *Decomposition rule*)
4. $\text{copy\_id} \to \text{isbn}$ (Decomposition from $f_2$) $\implies \text{loan\_id} \to \text{isbn}$ (**Transitivity**)
5. $\text{isbn} \to \text{pub\_id}$ (Decomposition from $f_3$) $\implies \text{loan\_id} \to \text{pub\_id}$ (**Transitivity**)
6. $\text{pub\_id} \to \text{pub\_addr}$ (Decomposition from $f_4$) $\implies \text{loan\_id} \to \text{pub\_addr}$ (**Transitivity**). $\blacksquare$

#### Attribute Closure & Candidate Key Derivation
Notice `loan_id`, `author_id`, and `phone_number` NEVER appear on the right-hand side of any FD in $F$. Therefore, every candidate key **must** contain $\{\text{loan\_id, author\_id, phone\_number}\}$. Let us compute its closure:
1. $X^{(0)} = \{\text{loan\_id, author\_id, phone\_number}\}$
2. Apply $f_1$: $X^{(1)} = X^{(0)} \cup \{\text{copy\_id, member\_id, issue\_date, due\_date, return\_date}\}$
3. Apply $f_2$: $X^{(2)} = X^{(1)} \cup \{\text{isbn, shelf, cond}\}$
4. Apply $f_3, f_4$: $X^{(3)} = X^{(2)} \cup \{\text{title, pub\_id, pub\_name, pub\_addr}\}$
5. Apply $f_5$: $X^{(4)} = X^{(3)} \cup \{\text{author\_name}\}$
6. Apply $f_6$: $X^{(5)} = X^{(4)} \cup \{\text{m\_name, m\_email, dept}\} = \text{All 19 attributes of UNIV\_1NF}$!

Since $\{\text{loan\_id, author\_id, phone\_number}\}^+$ contains all attributes and no attribute can be removed (none appears on any RHS), **`(loan_id, author_id, phone_number)` is the unique Candidate Key** of `UNIV_1NF`.

### 5.4 Minimal Cover (Canonical Cover $F_c$) & Equivalence of FD Sets
We compute the **Minimal Cover** $F_c$ equivalent to $F$ ($F^+ = F_c^+$):
1. **Step 1 — Singleton Right-Hand Sides** (via Decomposition):
   Split multi-attribute RHSs into atomic FDs:
   - $\text{loan\_id} \to \text{copy\_id}$, $\text{loan\_id} \to \text{member\_id}$, $\text{loan\_id} \to \text{issue\_date}$, $\text{loan\_id} \to \text{due\_date}$, $\text{loan\_id} \to \text{return\_date}$
   - $\text{copy\_id} \to \text{isbn}$, $\text{copy\_id} \to \text{shelf}$, $\text{copy\_id} \to \text{cond}$
   - $\text{isbn} \to \text{title}$, $\text{isbn} \to \text{pub\_id}$, $\text{isbn} \to \text{pub\_name}$, $\text{isbn} \to \text{pub\_addr}$
   - $\text{pub\_id} \to \text{pub\_name}$, $\text{pub\_id} \to \text{pub\_addr}$
   - $\text{author\_id} \to \text{author\_name}$
   - $\text{member\_id} \to \text{m\_name}$, $\text{member\_id} \to \text{m\_email}$, $\text{member\_id} \to \text{dept}$, $\text{m\_email} \to \text{member\_id}$.
2. **Step 2 — Remove Extraneous Left-Hand Attributes**:
   Every FD above already has a single-attribute determinant, so no LHS attribute can be extraneous.
3. **Step 3 — Remove Redundant FDs**:
   - Test $\text{isbn} \to \text{pub\_name}$: Compute $\{\text{isbn}\}^+$ without this FD: $\{\text{isbn}\} \xrightarrow{\text{isbn}\to\text{pub\_id}} \{\text{isbn, pub\_id}\} \xrightarrow{\text{pub\_id}\to\text{pub\_name}} \{\text{isbn, pub\_id, pub\_name}\}$. Since $\text{pub\_name} \in \{\text{isbn}\}^+$, **$\text{isbn} \to \text{pub\_name}$ is redundant and removed**!
   - Test $\text{isbn} \to \text{pub\_addr}$: Similarly derived via $\text{isbn} \to \text{pub\_id} \to \text{pub\_addr}$, so **$\text{isbn} \to \text{pub\_addr}$ is redundant and removed**!
   - All remaining 17 atomic FDs are essential, forming the **Minimal Cover $F_c$**, with $F \equiv F_c$.

### 5.5 Decomposition: 1NF $\to$ 2NF $\to$ 3NF $\to$ BCNF
1. **1NF $\to$ 2NF (Eliminating Partial Dependencies)**:
   In `UNIV_1NF`, candidate key is `(loan_id, author_id, phone_number)`.
   - `author_id → author_name` depends on only *part* of the key $\implies$ extract `AUTHOR(author_id PK, name)` and `BOOK_AUTHOR(isbn PK, author_id PK)`.
   - `loan_id → copy_id, member_id, issue_date, due_date, return_date` (and transitively book/member fields) depends only on `loan_id` $\implies$ separate multivalued phone numbers into `MEMBER_PHONE(member_id PK, phone_number PK)` and loan data into `LOAN_2NF(loan_id PK, ...)`.
2. **2NF $\to$ 3NF (Eliminating Transitive Dependencies)**:
   Inside `LOAN_2NF(loan_id PK, copy_id, shelf, cond, isbn, title, pub_id, pub_name, pub_addr, member_id, m_name, m_email, dept, ...)`:
   - `loan_id → member_id` and `member_id → m_name, m_email, dept` $\implies$ extract `MEMBER(member_id PK, name, email UNIQUE, department)`.
   - `loan_id → copy_id` and `copy_id → isbn, shelf, cond` $\implies$ extract `BOOK_COPY(copy_id PK, isbn FK, shelf_location, condition)` and keep `LOAN(loan_id PK, copy_id FK, member_id FK, librarian_id FK, issue_date, due_date, return_date)`.
   - `copy_id → isbn` and `isbn → title, pub_id` $\implies$ extract `BOOK(isbn PK, title, ..., publisher_id FK, category_id FK)`.
   - `isbn → pub_id` and `pub_id → pub_name, pub_addr` $\implies$ extract `PUBLISHER(publisher_id PK, name UNIQUE, address)`.
3. **3NF & BCNF Verification**:
   A relation $R$ is in **Boyce-Codd Normal Form (BCNF)** iff for every non-trivial FD $X \to A$ holding in $R$, **$X$ is a superkey of $R$**.
   - In `MEMBER`, candidate keys are `{member_id}` and `{email}` (`UNIQUE`); both `member_id → name, email, department, joined_on` and `email → member_id` have superkey determinants $\implies$ **BCNF**.
   - In `BOOK_COPY`, candidate keys are `{copy_id}` and `{isbn, copy_number}` (`UNIQUE`); all non-trivial FDs determine the full tuple from either superkey $\implies$ **BCNF**.
   - In `SUPPLY(supplier_id, isbn, supply_date, unit_cost, quantity)`, `(supplier_id, isbn, supply_date) → unit_cost, quantity` has the primary key as determinant $\implies$ **BCNF**.
   - In `LOAN_RENEWAL(loan_id, renewal_no, renewed_on, previous_due_date, new_due_date)`, `(loan_id, renewal_no)` determines the renewal dates $\implies$ **BCNF**.
   - Across **all 15 tables** in `database/01_schema.sql`, every non-trivial FD has a superkey LHS, achieving **lossless-join, dependency-preserving BCNF**.

---

## 6. Relational Algebra to SQL Evidence (Modules 2 & 3)

All queries below are executable in `database/05_queries_and_algebra.sql` and live inside the React **7. SQL Reports & Views** tab.

| Operation | Relational Algebra Expression | Equivalent PostgreSQL Query |
| :--- | :--- | :--- |
| **Selection & Projection** | $\pi_{\text{isbn, title, publication\_year}}(\sigma_{\text{publication\_year} \ge 2019}(\text{BOOK}))$ | `SELECT isbn, title, publication_year FROM book WHERE publication_year >= 2019;` |
| **Equijoin / Natural Join** | $\pi_{\text{title, name}}(\text{BOOK} \bowtie \text{BOOK\_AUTHOR} \bowtie \text{AUTHOR})$ | `SELECT b.title, a.name FROM book b JOIN book_author ba USING (isbn) JOIN author a USING (author_id);` |
| **Set Intersection ($\cap$)** | $\pi_{\text{member\_id}}(\sigma_{\text{return\_date IS NULL}}(\text{LOAN})) \cap \pi_{\text{member\_id}}(\sigma_{\text{status}='ACTIVE'}(\text{RESERVATION}))$ | `SELECT member_id FROM loan WHERE return_date IS NULL INTERSECT SELECT member_id FROM reservation WHERE status = 'ACTIVE';` |
| **Set Difference ($-$)** | $\pi_{\text{isbn}}(\text{BOOK}) - \pi_{\text{isbn}}(\text{RESERVATION})$ | `SELECT isbn FROM book EXCEPT SELECT isbn FROM reservation;` |
| **Relational Division ($\div$)** | $\pi_{\text{member\_id, isbn}}(\text{LOAN} \bowtie \text{BOOK\_COPY}) \div \pi_{\text{isbn}}(\sigma_{\text{name}='Database Systems'}(\text{BOOK} \bowtie \text{CATEGORY}))$ | Double `NOT EXISTS` query (see below) — returns `#1 Aarav Sharma` and `#7 Prof. Vivek Iyer`! |

### Double `NOT EXISTS` SQL for Relational Division ($\div$)
```sql
SELECT m.member_id, m.name, m.email, m.department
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
);
```

---

## 7. Views, Stored Procedures, UDFs, Assertions, Triggers & Schema Modification (Module 3 & AAT Week 6)

1. **Views (`database/02_views_and_triggers.sql`)**:
   - `available_copies`: Joins `book_copy`, `book`, `category`, and `publisher`, filtering `condition <> 'DAMAGED'` and `NOT EXISTS` active loan.
   - `overdue_loans`: Filters `return_date IS NULL AND due_date < CURRENT_DATE` and computes `days_overdue` and `estimated_fine` (`Rs. 10/day`).
   - `unpaid_fines`: Lists all `UNPAID` fines with borrower and loan details.
   - `catalog_summary`: Powers the React catalog search screen with aggregated authors, total copies, derived available copies, and active reservations.
2. **Stored Procedures & Table-Valued Function (`database/02_views_and_triggers.sql`)**:
   - `sp_issue_book(p_copy_id, p_member_id, p_librarian_id, p_loan_days, INOUT p_loan_id, INOUT p_due_date)`: Invoked via `CALL sp_issue_book(...)` on checkout; validates loan duration (1–60 days), inserts into `loan`, and records a `PROC_CHECKOUT` entry in `circulation_audit_log`.
   - `sp_return_book(p_loan_id, p_return_date, INOUT p_fine_id, INOUT p_fine_amount)`: Invoked via `CALL sp_return_book(...)` on return; updates `loan.return_date`, retrieves any auto-triggered fine, and logs `PROC_RETURN` into `circulation_audit_log`.
   - `fn_member_borrowing_summary(p_member_id)`: Table-valued SQL function consolidating a member's phone count, total/active/overdue loans, active holds, and paid/unpaid fines.
3. **Assertions, FIFO Waitlist & Triggers (`database/02_views_and_triggers.sql`)**:
   - `trg_enforce_loan_assertions` (`BEFORE INSERT ON loan`): Enforces cross-table assertions (blocks `DAMAGED` copies, caps active loans at 5, blocks members with $\ge 3$ unpaid fines, and enforces **FIFO reservation waitlist priority** whenever active holds $\ge$ available copies).
   - `trg_fulfill_reservation_on_checkout` (`AFTER INSERT ON loan`): Automatically updates a member's `'ACTIVE'` reservation on that `isbn` to `'FULFILLED'` and logs `AUTO_FULFILL_HOLD` to `circulation_audit_log`.
   - `trg_generate_overdue_fine` (`AFTER INSERT OR UPDATE OF return_date ON loan`): Automatically computes `(NEW.return_date - NEW.due_date) * 10.00` and inserts/updates an `'UNPAID'` record in `fine`, logging `AUTO_CREATE_FINE`.
   - `trg_apply_loan_renewal` (`AFTER INSERT ON loan_renewal`): Automatically synchronizes `loan.due_date` when a weak-entity renewal tuple is added, logging `WEAK_ENTITY_RENEWAL`.
4. **Safe Schema Modification & Indexing (`database/04_schema_modification.sql`)**:
   - `ALTER TABLE book ADD COLUMN IF NOT EXISTS language VARCHAR(30) NOT NULL DEFAULT 'English';`
   - `ALTER TABLE book ADD CONSTRAINT chk_book_language_valid CHECK (language IN ('English', 'Kannada', 'Hindi', 'German', 'French'));`
   - Full-Text Search `GIN` index: `CREATE INDEX IF NOT EXISTS idx_book_fts_gin ON book USING GIN (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(edition, '')));`

---

## 8. Query Optimization: Selection Pushdown & Real PostgreSQL 19 `EXPLAIN` Plans (Module 2)

### 8.1 Selection Pushdown
For the 4-table query retrieving active loans of `AIML` members:
- **Unoptimized Algebra**: $\pi_{\text{name, title, due\_date}}(\sigma_{\text{department}='AIML' \land \text{return\_date IS NULL}}(\text{MEMBER} \bowtie \text{LOAN} \bowtie \text{BOOK\_COPY} \bowtie \text{BOOK}))$
- **Pushed-Down Algebra**: $\pi_{\text{name, title, due\_date}}(((\sigma_{\text{department}='AIML'}(\text{MEMBER}) \bowtie \sigma_{\text{return\_date IS NULL}}(\text{LOAN})) \bowtie \text{BOOK\_COPY}) \bowtie \text{BOOK})$

Actual `EXPLAIN (ANALYZE, COSTS, VERBOSE)` output recorded from PostgreSQL 19 (`database/06_optimization_explain.sql`) confirms predicate pushdown directly onto the leaf table scans (`Rows Removed by Filter: 4` on `member`, `Rows Removed by Filter: 8` on `loan`) and an `Index Scan using book_pkey on public.book`:
```text
Nested Loop  (cost=0.13..14.90 rows=1 width=680) (actual time=0.077..0.093 rows=3.00 loops=1)
  -> Nested Loop  (cost=0.00..13.93 rows=1 width=320) (actual time=0.053..0.066 rows=3.00 loops=1)
       -> Nested Loop  (cost=0.00..12.53 rows=1 width=266) (actual time=0.045..0.051 rows=3.00 loops=1)
            -> Seq Scan on public.member m  (actual time=0.030..0.031 rows=3.00 loops=1)
                 Filter: ((m.department)::text = 'AIML'::text)
                 Rows Removed by Filter: 4
            -> Seq Scan on public.loan l    (actual time=0.003..0.004 rows=6.00 loops=3)
                 Filter: (l.return_date IS NULL)
                 Rows Removed by Filter: 8
       -> Seq Scan on public.book_copy bc   (actual time=0.002..0.003 rows=15.00 loops=3)
  -> Index Scan using book_pkey on public.book b (actual time=0.008..0.008 rows=1.00 loops=3)
       Index Cond: ((b.isbn)::text = (bc.isbn)::text)
Execution Time: 0.143 ms
```

### 8.2 Before vs. After Indexing (`idx_loan_member_id`)
On tiny single-page tables (14 rows), PostgreSQL's cost-based planner rationally picks a 1-page `Seq Scan`. When tested across 4,014 loan tuples spanning 30 heap pages (`database/06_optimization_explain.sql`), adding `CREATE INDEX idx_loan_member_id ON loan (member_id)` yields a verified **19.7× execution speedup** and **10× buffer reduction**:

| Metric | Before Index (`Seq Scan`) | After Index (`Bitmap Index Scan`) | Measured Improvement |
| :--- | :--- | :--- | :--- |
| **Access Operator** | `Seq Scan on loan` | `Bitmap Heap Scan` + `Bitmap Index Scan` | Targeted B-Tree lookup |
| **Planner Cost** | `0.00..80.18` | `4.30..13.49` | **6.0× lower estimated cost** |
| **Rows Filtered / Discarded** | `4,011` rows scanned & discarded | `0` rows discarded (`Heap Blocks: exact=1`) | Eliminates full table scan |
| **Buffers Touched** | `30` shared heap pages | `3` pages (`2` index + `1` heap) | **10× fewer page reads** |
| **Actual Execution Time** | **`0.925 ms`** | **`0.047 ms`** | **19.7× faster** |

### 8.3 Full-Text Search `GIN` Index vs. `ILIKE` Sequential Scan (`idx_book_fts_gin`)
Leading-wildcard substring matching (`WHERE title ILIKE '%Algorithms%'`) cannot use a standard B-Tree index and forces a full sequential scan across all 2,508 book titles in Part 3 of `database/06_optimization_explain.sql`. Switching to PostgreSQL Full-Text Search (`to_tsvector(...) @@ plainto_tsquery('english', 'Algorithms')`) backed by `GIN` index `idx_book_fts_gin` switches the planner to `Bitmap Index Scan` and adds English stemming:

| Metric | `ILIKE '%Algorithms%'` (`Seq Scan`) | `tsvector @@ tsquery` (`GIN Bitmap Index Scan`) | Verified Gain |
| :--- | :--- | :--- | :--- |
| **Access Operator** | `Seq Scan on book` | `Bitmap Heap Scan` + `Bitmap Index Scan on idx_book_fts_gin` | Inverted token lookup + stemming |
| **Rows Filtered / Discarded** | `2,507` rows scanned & discarded | `0` rows discarded (`Heap Blocks: exact=1`) | Touches only matching heap block |
| **Actual Execution Time** | **`1.972 ms`** | **`0.391 ms`** | **5.0× faster** |

---

## 9. Syllabus Mapping Summary (Modules 1–4)

| Module | Syllabus Topics (`26AM3IPDBM`) | Project Evidence Location |
| :--- | :--- | :--- |
| **Module 1** | DBMS users, 3-schema architecture, data independence, ER modeling, structural constraints, Weak Entity Types | Sections 1–3 above; `LOAN_RENEWAL` weak entity in `database/01_schema.sql`; Views vs Indexes |
| **Module 2** | Relational model, ER-to-Relational mapping, Relational Algebra ($\sigma, \pi, \cup, \cap, -, \times, \bowtie, \div$), SQL DDL/constraints, Selection pushdown & `EXPLAIN` | `database/01_schema.sql`, `database/05_queries_and_algebra.sql`, `database/06_optimization_explain.sql`, React Tab 7 |
| **Module 3** | SQL DML, complex nested/correlated queries, `GROUP BY`/`HAVING`, Assertions, Triggers, Views, `ALTER TABLE` | `database/02_views_and_triggers.sql`, `database/03_seed_data.sql`, `database/04_schema_modification.sql`, React Tabs 1–7 |
| **Module 4** | Informal guidelines, FDs, Armstrong's axioms, Attribute closure, Candidate keys, Minimal cover, 1NF → 2NF → 3NF → BCNF | Section 5 complete normalization derivation & BCNF verification of all 15 tables |
