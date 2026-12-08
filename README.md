# College Library Management System (DBMS Mini Project — Modules 1 to 4)

A full-stack **Library Management System** built with **PostgreSQL 19**, **Node.js + Express**, and **React (Vite)**, aligned with the Semester 4 Database Management Systems syllabus (`26AM3IPDBM`, Units 1–4 & AAT Plan).

---

## Project Structure

```text
lms/
├── database/
│   ├── 01_schema.sql               # 16 normalized tables (BCNF): 14 core + LOAN_RENEWAL weak entity + circulation_audit_log
│   ├── 02_views_and_triggers.sql   # 4 Views, 2 Stored Procedures (sp_issue_book/sp_return_book), 1 UDF & 4 Triggers (incl. FIFO waitlist)
│   ├── 03_seed_data.sql            # Sample data covering multi-copy titles, multivalued phones, overdue loans & division queries
│   ├── 04_schema_modification.sql  # Safe ALTER TABLE (adding book.language), B-Tree indexes & Full-Text GIN index
│   ├── 05_queries_and_algebra.sql  # Labeled SQL showcase (Joins, Set Ops, GROUP BY/HAVING, Subqueries, Relational Division, UDF)
│   └── 06_optimization_explain.sql # Selection Pushdown + B-Tree & GIN Full-Text EXPLAIN (ANALYZE, BUFFERS) benchmarks
├── backend/
│   ├── .env                        # Local PostgreSQL connection settings (PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE)
│   ├── scripts/
│   │   ├── resetDb.js              # Creates lms_db (if missing) and runs 01 -> 02 -> 03 -> 04
│   │   ├── runSqlEvidence.js       # Executes 05 & 06 via psql to print query outputs and EXPLAIN plans
│   │   └── testWorkflows.js        # Automated 10-step integration test across constraints, triggers, views & routes
│   └── src/
│       ├── db.js                   # Parameterized pg.Pool wrapper + PostgreSQL constraint/trigger error translator
│       ├── server.js               # Express API server (default http://localhost:4000)
│       └── routes/                 # catalog.js, members.js, suppliers.js, circulation.js, fines.js, reports.js
├── frontend/
│   └── src/
│       ├── App.jsx                 # Role Switcher (Librarian / Member), KPI strip, and 7 workflow screens
│       └── components/             # CatalogTab, LoansTab, ReservationsTab, MembersTab, FinesTab, SuppliersTab, ReportsTab
└── docs/
    ├── er_diagram_chen.png         # Classic Chen-notation ER Diagram (2400px PNG + vector .svg)
    ├── PRINTABLE_AAT_REPORT.html   # Standalone print / Save-as-PDF AAT Report with embedded Chen ER SVG
    ├── PRESENTATION_SLIDES.md      # 10-slide AAT viva presentation outline
    ├── PROJECT_REPORT.md           # Full AAT Report (Problem Statement, Three-Schema, ER Model, Normalization, SQL, EXPLAIN)
    └── VIVA_CHEATSHEET.md          # Rapid viva-voce Q&A covering Units 1–4 mapped to this codebase
```

---

## Quick Start

### 1. Configure PostgreSQL Credentials
Check `backend/.env`:
```env
PORT=4000
PGHOST=localhost
PGPORT=5432
PGUSER=postgres
PGPASSWORD=your_password
PGDATABASE=lms_db
```

### 2. Initialize / Reset Database
```powershell
cd backend
npm.cmd run db:reset
```

### 3. Start Backend API (Terminal 1)
```powershell
cd backend
npm.cmd start
```
Backend runs at `http://localhost:4000` (`GET http://localhost:4000/api/health`).

### 4. Start React Frontend (Terminal 2)
```powershell
cd frontend
npm.cmd run dev
```
Open `http://localhost:5173` in your browser.

---

## Live Demo Story (AAT Evaluation Flow)

1. **Search & Inspect Copies (`1. Catalog & Copies`)**: Search for *"Hands-On Machine Learning"* or *"Fundamentals of Database Systems"*. Point out how `available_copies` is derived dynamically from active `LOAN` records rather than a stored counter.
2. **Place Reservation (`3. Reservations`)**: Switch to **Member View** (or pick a member) and reserve a title. Try reserving the same title twice to show PostgreSQL's partial unique constraint `uq_active_reservation_member_book`.
3. **Checkout & Auto-Fulfillment (`2. Loans & Returns`)**: Switch to **Librarian View**, issue an available copy of the reserved book to that member (14-day default due date). Show that trigger `trg_fulfill_reservation_on_checkout` automatically flipped their reservation to `FULFILLED`. Try issuing a `DAMAGED` copy (`Copy #6`) to show the assertion trigger blocking it.
4. **Weak Entity Renewal (`2. Loans & Returns`)**: Click **Renew +7d (Weak Entity)** on an active loan to insert a `LOAN_RENEWAL(loan_id, renewal_no)` row and extend `due_date`.
5. **Overdue Return & Fine Trigger (`2. Loans & Returns` → `5. Fines`)**: Click **Return** on one of the active overdue loans (e.g., Loan `#6` or `#10`). Show the green banner confirming trigger `trg_generate_overdue_fine` automatically calculated `Rs. 10 × overdue_days` in `FINE`, then mark it `PAID` in **Fines**.
6. **SQL Evidence, Relational Division & EXPLAIN (`7. SQL Reports & Views`)**: Open the interactive reports tab to show `AVAILABLE_COPIES`, `OVERDUE_LOANS`, `UNPAID_FINES`, the double-`NOT EXISTS` **Relational Division (÷)** query, and live PostgreSQL 19 **`EXPLAIN (ANALYZE, COSTS, BUFFERS)`** plans.
