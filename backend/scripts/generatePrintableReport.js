const fs = require('fs');
const path = require('path');

const docsDir = path.join(__dirname, '..', '..', 'docs');
const chenSvg = fs
  .readFileSync(path.join(docsDir, 'er_diagram_chen.svg'), 'utf8')
  .replace(/<\?xml.*?\?>\s*/i, '')
  .replace(/width="1920"\s+height="1410"/, 'style="width:100%;height:auto;max-height:760px;"');

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>DBMS (26AM3IPDBM) AAT Mini Project Report — College Library Management System</title>
  <style>
    @page { size: A4; margin: 16mm 15mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Georgia', 'Times New Roman', serif;
      color: #0f172a;
      background: #f1f5f9;
      line-height: 1.55;
      font-size: 10.5pt;
    }
    .page-shell {
      max-width: 210mm;
      margin: 18px auto 48px;
      background: #ffffff;
      padding: 20mm 18mm;
      box-shadow: 0 8px 30px rgba(15, 23, 42, 0.12);
    }
    .print-bar {
      position: fixed;
      top: 14px;
      right: 18px;
      z-index: 999;
      display: flex;
      gap: 8px;
      font-family: 'Segoe UI', Inter, sans-serif;
    }
    .print-bar button {
      background: #3730a3;
      color: #ffffff;
      border: none;
      padding: 9px 16px;
      border-radius: 7px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 3px 10px rgba(55, 48, 163, 0.3);
    }
    @media print {
      body { background: #ffffff; }
      .page-shell { margin: 0; padding: 0; box-shadow: none; max-width: none; }
      .print-bar { display: none !important; }
      .page-break { page-break-before: always; }
    }
    .cover-box {
      border: 2px solid #1e1b4b;
      padding: 18px 22px;
      border-radius: 8px;
      text-align: center;
      margin-bottom: 22px;
      background: #f8fafc;
    }
    .cover-box h1 {
      margin: 6px 0;
      font-size: 19pt;
      color: #1e1b4b;
      font-family: 'Segoe UI', Inter, sans-serif;
    }
    .cover-box h2 {
      margin: 4px 0;
      font-size: 12pt;
      font-weight: 600;
      color: #334155;
      font-family: 'Segoe UI', Inter, sans-serif;
    }
    .meta-strip {
      display: flex;
      justify-content: space-around;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      font-family: 'Segoe UI', Inter, sans-serif;
      font-size: 9.5pt;
    }
    h2.sec {
      font-family: 'Segoe UI', Inter, sans-serif;
      font-size: 13.5pt;
      color: #1e1b4b;
      border-bottom: 2px solid #4f46e5;
      padding-bottom: 4px;
      margin-top: 22px;
      margin-bottom: 10px;
    }
    h3.sub {
      font-family: 'Segoe UI', Inter, sans-serif;
      font-size: 11pt;
      color: #1e3a8a;
      margin: 14px 0 6px;
    }
    p { margin: 6px 0; text-align: justify; }
    ul, ol { margin: 6px 0 10px 20px; padding: 0; }
    li { margin-bottom: 4px; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0 14px;
      font-family: 'Segoe UI', Inter, sans-serif;
      font-size: 9pt;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #eef2ff;
      color: #1e1b4b;
      font-weight: 700;
    }
    pre, code {
      font-family: 'Consolas', 'Cascadia Code', monospace;
    }
    pre {
      background: #0f172a;
      color: #f1f5f9;
      padding: 10px 12px;
      border-radius: 6px;
      font-size: 8.3pt;
      overflow-x: auto;
      line-height: 1.42;
      white-space: pre-wrap;
    }
    code {
      background: #f1f5f9;
      padding: 1px 4px;
      border-radius: 3px;
      font-size: 9pt;
    }
    pre code { background: transparent; padding: 0; color: inherit; }
    .er-frame {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px;
      margin: 10px 0;
      background: #ffffff;
    }
    .formula {
      background: #f8fafc;
      border-left: 3.5px solid #4f46e5;
      padding: 7px 12px;
      margin: 8px 0;
      font-family: 'Cambria Math', 'Times New Roman', serif;
      font-size: 10pt;
    }
  </style>
</head>
<body>
  <div class="print-bar">
    <button onclick="window.print()">Print / Save as PDF</button>
  </div>

  <div class="page-shell">
    <div class="cover-box">
      <div style="font-family:'Segoe UI',sans-serif;font-size:9.5pt;font-weight:700;letter-spacing:0.06em;color:#4f46e5;">
        SEMESTER IV · DATABASE MANAGEMENT SYSTEMS (26AM3IPDBM) · AAT MINI PROJECT REPORT
      </div>
      <h1>College Library Management System</h1>
      <h2>Full-Stack Relational Database Design, BCNF Normalization, SQL Optimization &amp; Implementation (Modules 1–4)</h2>
      <div class="meta-strip">
        <span><strong>DBMS:</strong> PostgreSQL 19</span>
        <span><strong>Backend:</strong> Node.js + Express (Parameterized SQL)</span>
        <span><strong>Frontend:</strong> React 18 (Vite)</span>
        <span><strong>Schema:</strong> 16 Normalized Relations (BCNF)</span>
      </div>
    </div>

    <h2 class="sec">1. Problem Statement, Objectives &amp; Three-Schema Architecture (Module 1)</h2>
    <p>
      Traditional spreadsheet-based college library registers combine bibliographic title details, author names, publisher addresses, physical copy counts, member phone lists, and loan dates into flat rows. This causes severe data redundancy, stale availability counters, inability to track individual damaged or borrowed shelf copies, and insertion/update/deletion anomalies.
    </p>
    <ul>
      <li><strong>Title vs. Physical Copy Separation:</strong> Reservations apply to an abstract <code>BOOK(isbn)</code> with <strong>FIFO waitlist queue enforcement</strong>, whereas loans check out a specific physical <code>BOOK_COPY(copy_id)</code>.</li>
      <li><strong>Derived Availability:</strong> Physical copy availability is derived dynamically from active <code>LOAN</code> rows (<code>return_date IS NULL</code>) via the <code>AVAILABLE_COPIES</code> view rather than a manually maintained counter.</li>
      <li><strong>Three-Schema Architecture &amp; Data Independence:</strong>
        <ul>
          <li><em>External Level:</em> 4 SQL Views (<code>available_copies</code>, <code>overdue_loans</code>, <code>unpaid_fines</code>, <code>catalog_summary</code>) + Librarian &amp; Member UI screens. Adding <code>book.language</code> via <code>ALTER TABLE</code> leaves existing views and queries unbroken (<strong>Logical Data Independence</strong>).</li>
          <li><em>Conceptual Level:</em> 16 BCNF tables, declarative PK/FK/UNIQUE/CHECK constraints, 4 triggers, 2 stored procedures (<code>sp_issue_book</code>, <code>sp_return_book</code>), and 1 table-valued function (<code>fn_member_borrowing_summary</code>).</li>
          <li><em>Internal Level:</em> PostgreSQL 8 KB heap pages, B-Tree indexes (<code>idx_loan_member_id</code>), partial unique indexes (<code>uq_active_loan_per_copy</code>, <code>uq_active_reservation_member_book</code>), and a Full-Text <code>GIN</code> index (<code>idx_book_fts_gin</code>) providing <strong>Physical Data Independence</strong>.</li>
        </ul>
      </li>
    </ul>

    <h2 class="sec">2. Refined Chen-Notation ER Diagram &amp; Weak Entity Type (Module 1)</h2>
    <p>
      The refined Chen ER diagram below models 11 strong entity types, 1 <strong>Weak Entity Type</strong> (<code>LOAN_RENEWAL</code>, double rectangle, owned by <code>LOAN</code> via identifying relationship <code>HAS_RENEWAL</code> with dashed partial key <code>Renewal_No</code>), the multivalued attribute <code>Phone_Numbers</code> (double oval, mapped to <code>MEMBER_PHONE</code>), and derived attribute <code>Available_Copies</code> (dashed oval).
    </p>
    <div class="er-frame">
      ${chenSvg}
    </div>

    <div class="page-break"></div>

    <h2 class="sec">3. Relational Schema Mapping (Module 2 — Elmasri &amp; Navathe 7-Step Algorithm)</h2>
    <table>
      <thead>
        <tr>
          <th>Relation Name</th>
          <th>Primary Key &amp; Attributes</th>
          <th>Key Constraints &amp; Referential Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr><td><code>publisher</code></td><td><u>publisher_id</u>, name, address</td><td><code>UNIQUE(name)</code></td></tr>
        <tr><td><code>category</code></td><td><u>category_id</u>, name</td><td><code>UNIQUE(name)</code></td></tr>
        <tr><td><code>book</code></td><td><u>isbn</u>, title, edition, publication_year, language, publisher_id (FK), category_id (FK)</td><td><code>CHECK(publication_year BETWEEN 1800 AND 2100)</code>; FKs <code>ON DELETE RESTRICT</code>; GIN index on <code>to_tsvector</code></td></tr>
        <tr><td><code>author</code></td><td><u>author_id</u>, name</td><td>Strong entity for distinct authors</td></tr>
        <tr><td><code>book_author</code></td><td><u>isbn</u> (FK), <u>author_id</u> (FK)</td><td>M:N link; <code>isbn ON DELETE CASCADE</code>, <code>author_id ON DELETE RESTRICT</code></td></tr>
        <tr><td><code>book_copy</code></td><td><u>copy_id</u>, isbn (FK), copy_number, shelf_location, condition</td><td><code>UNIQUE(isbn, copy_number)</code>; <code>CHECK(condition IN ('NEW','GOOD','FAIR','WORN','DAMAGED'))</code></td></tr>
        <tr><td><code>supplier</code></td><td><u>supplier_id</u>, name, contact_number, email, address</td><td><code>UNIQUE(email)</code></td></tr>
        <tr><td><code>supply</code></td><td><u>supplier_id</u> (FK), <u>isbn</u> (FK), <u>supply_date</u>, unit_cost, quantity</td><td><code>CHECK(unit_cost &gt; 0 AND quantity &gt; 0)</code></td></tr>
        <tr><td><code>librarian</code></td><td><u>librarian_id</u>, name, email, phone</td><td><code>UNIQUE(email)</code></td></tr>
        <tr><td><code>member</code></td><td><u>member_id</u>, name, email, department, joined_on</td><td><code>UNIQUE(email)</code></td></tr>
        <tr><td><code>member_phone</code></td><td><u>member_id</u> (FK), <u>phone_number</u></td><td>1NF multivalued mapping; <code>member_id ON DELETE CASCADE</code></td></tr>
        <tr><td><code>loan</code></td><td><u>loan_id</u>, copy_id (FK), member_id (FK), librarian_id (FK), issue_date, due_date, return_date</td><td><code>CHECK(due_date &gt;= issue_date)</code>; Partial Unique Index <code>uq_active_loan_per_copy WHERE return_date IS NULL</code></td></tr>
        <tr><td><code>loan_renewal</code></td><td><u>loan_id</u> (FK), <u>renewal_no</u>, renewed_on, previous_due_date, new_due_date</td><td><strong>Weak Entity</strong>; <code>CHECK(renewal_no BETWEEN 1 AND 2)</code>; <code>ON DELETE CASCADE</code></td></tr>
        <tr><td><code>reservation</code></td><td><u>reservation_id</u>, member_id (FK), isbn (FK), reservation_date, status</td><td>Partial Unique Index <code>uq_active_reservation_member_book WHERE status = 'ACTIVE'</code></td></tr>
        <tr><td><code>fine</code></td><td><u>fine_id</u>, loan_id (FK, UNIQUE), amount, payment_status, paid_on</td><td><code>1 : 0..1</code> with <code>loan</code>; <code>CHECK(amount &gt;= 0)</code>; consistency check on <code>paid_on</code></td></tr>
        <tr><td><code>circulation_audit_log</code></td><td><u>audit_id</u>, logged_at, source_name, table_name, event_type, entity_ref, details</td><td>Populated automatically by triggers &amp; stored procedures</td></tr>
      </tbody>
    </table>

    <h2 class="sec">4. Functional Dependencies, Minimal Cover &amp; Normalization to BCNF (Module 4)</h2>
    <p>
      Consider an unnormalized universal relation combining circulation, physical copy, book, publisher, author, and member phone data:
    </p>
    <div class="formula">
      UNIV_1NF(<u>loan_id</u>, <u>author_id</u>, <u>phone_number</u>, copy_id, shelf, cond, isbn, title, pub_id, pub_name, pub_addr, author_name, member_id, m_name, m_email, dept, issue_date, due_date, return_date)
    </div>
    <h3 class="sub">4.1 Functional Dependencies (F), Attribute Closure &amp; Candidate Key</h3>
    <ul>
      <li><em>f₁:</em> <code>loan_id → copy_id, member_id, issue_date, due_date, return_date</code></li>
      <li><em>f₂:</em> <code>copy_id → isbn, shelf, cond</code></li>
      <li><em>f₃:</em> <code>isbn → title, pub_id, pub_name, pub_addr</code> &nbsp;&nbsp;and&nbsp;&nbsp; <em>f₄:</em> <code>pub_id → pub_name, pub_addr</code></li>
      <li><em>f₅:</em> <code>author_id → author_name</code></li>
      <li><em>f₆:</em> <code>member_id → m_name, m_email, dept</code> &nbsp;&nbsp;and&nbsp;&nbsp; <em>f₇:</em> <code>m_email → member_id</code></li>
    </ul>
    <p>
      <strong>Candidate Key Proof via Closure:</strong> Attributes <code>loan_id</code>, <code>author_id</code>, and <code>phone_number</code> never appear on any RHS in <em>F</em>, so every candidate key must contain <code>X = {loan_id, author_id, phone_number}</code>. Computing <code>X⁺</code> under Armstrong's axioms yields all 19 attributes of <code>UNIV_1NF</code>, proving <code>(loan_id, author_id, phone_number)</code> is the unique candidate key.
    </p>
    <p>
      <strong>Minimal Cover (F<sub>c</sub>):</strong> After decomposing RHSs into singletons, testing transitive reachability shows <code>isbn → pub_name</code> and <code>isbn → pub_addr</code> are redundant (derivable via <code>isbn → pub_id</code> and <code>pub_id → pub_name, pub_addr</code> by Armstrong's Transitivity axiom). Removing them yields the canonical cover <em>F<sub>c</sub></em> with <em>F⁺ = F<sub>c</sub>⁺</em>.
    </p>
    <h3 class="sub">4.2 Step-by-Step Decomposition (1NF → 2NF → 3NF → BCNF)</h3>
    <ol>
      <li><strong>1NF:</strong> Eliminated multivalued <code>Phone_Numbers</code> into atomic rows (<code>MEMBER_PHONE</code>) and repeating authors into <code>BOOK_AUTHOR</code>.</li>
      <li><strong>2NF:</strong> Removed partial dependencies on proper subsets of <code>(loan_id, author_id, phone_number)</code>—extracting <code>AUTHOR(author_id, name)</code>, <code>MEMBER_PHONE(member_id, phone_number)</code>, and <code>LOAN_2NF(loan_id, ...)</code>.</li>
      <li><strong>3NF:</strong> Removed transitive dependencies inside <code>LOAN_2NF</code>: <code>loan_id → copy_id → isbn → pub_id → pub_name, pub_addr</code> and <code>loan_id → member_id → m_name, m_email, dept</code>, yielding <code>LOAN</code>, <code>BOOK_COPY</code>, <code>BOOK</code>, <code>PUBLISHER</code>, <code>CATEGORY</code>, and <code>MEMBER</code>.</li>
      <li><strong>BCNF Verification:</strong> Across all 16 final relations, every non-trivial FD <code>X → Y</code> has a superkey determinant <code>X</code> (including alternate candidate keys <code>member.email</code>, <code>librarian.email</code>, <code>supplier.email</code>, and <code>(isbn, copy_number)</code> on <code>book_copy</code>), achieving lossless-join, dependency-preserving <strong>BCNF</strong>.</li>
    </ol>

    <div class="page-break"></div>

    <h2 class="sec">5. Relational Algebra, Complex SQL, Procedures &amp; Triggers (Modules 2 &amp; 3)</h2>
    <h3 class="sub">5.1 Relational Division (÷) — Double Correlated NOT EXISTS</h3>
    <div class="formula">
      Algebra: &nbsp; π<sub>member_id, isbn</sub>(LOAN ⋈ BOOK_COPY) &nbsp;÷&nbsp; π<sub>isbn</sub>(σ<sub>name = 'Database Systems'</sub>(BOOK ⋈ CATEGORY))
    </div>
    <pre><code>SELECT m.member_id, m.name, m.email, m.department
FROM member m
WHERE NOT EXISTS (
    SELECT b.isbn
    FROM book b JOIN category c ON c.category_id = b.category_id
    WHERE c.name = 'Database Systems'
      AND NOT EXISTS (
          SELECT 1 FROM loan l JOIN book_copy bc ON bc.copy_id = l.copy_id
          WHERE l.member_id = m.member_id AND bc.isbn = b.isbn
      )
);
-- Result on lms_db: #1 Aarav Sharma (AIML) and #7 Prof. Vivek Iyer (AIML)</code></pre>

    <h3 class="sub">5.2 Stored Procedures, UDFs, Assertions &amp; Triggers Implemented</h3>
    <table>
      <thead>
        <tr>
          <th>Database Object</th>
          <th>Type &amp; Activation</th>
          <th>DBMS Behavior Demonstrated</th>
        </tr>
      </thead>
      <tbody>
        <tr><td><code>sp_issue_book</code></td><td>PL/pgSQL Stored Procedure (<code>CALL</code>)</td><td>Validates loan duration (1–60 days), inserts active <code>loan</code> tuple, and writes audit entry.</td></tr>
        <tr><td><code>sp_return_book</code></td><td>PL/pgSQL Stored Procedure (<code>CALL</code>)</td><td>Updates <code>loan.return_date</code>, retrieves any fine assessed by trigger, and logs audit record.</td></tr>
        <tr><td><code>fn_member_borrowing_summary</code></td><td>Table-Valued SQL Function</td><td>Consolidates phone count, total/active/overdue loans, active holds, and paid/unpaid fines.</td></tr>
        <tr><td><code>trg_enforce_loan_assertions</code></td><td><code>BEFORE INSERT ON loan</code></td><td>Enforces cross-table assertions: blocks <code>DAMAGED</code> copies, caps active loans at 5, blocks &ge;3 unpaid fines, and enforces <strong>FIFO reservation waitlist priority</strong>.</td></tr>
        <tr><td><code>trg_fulfill_reservation_on_checkout</code></td><td><code>AFTER INSERT ON loan</code></td><td>Automatically transitions matching <code>ACTIVE</code> reservation on that ISBN to <code>FULFILLED</code>.</td></tr>
        <tr><td><code>trg_generate_overdue_fine</code></td><td><code>AFTER INSERT OR UPDATE OF return_date ON loan</code></td><td>Automatically assesses <strong>Rs. 10.00 &times; overdue days</strong> into <code>FINE</code> (<code>UNPAID</code>) when <code>return_date &gt; due_date</code>.</td></tr>
        <tr><td><code>trg_apply_loan_renewal</code></td><td><code>AFTER INSERT ON loan_renewal</code></td><td>Synchronizes parent <code>loan.due_date</code> when a Weak Entity <code>LOAN_RENEWAL</code> row is inserted.</td></tr>
      </tbody>
    </table>

    <h2 class="sec">6. Query Optimization &amp; Real PostgreSQL 19 EXPLAIN ANALYZE Evidence (Module 2)</h2>
    <p>
      <strong>1. Selection Pushdown:</strong> On the 4-table join filtering <code>m.department = 'AIML' AND l.return_date IS NULL</code>, PostgreSQL 19 pushes both selection predicates (<code>σ</code>) directly onto the leaf scans of <code>member</code> (filtering 4 of 7 rows early) and <code>loan</code> (filtering 8 of 14 rows early) before joining with <code>book_copy</code> and performing an <code>Index Scan using book_pkey</code> (total execution: <code>0.143 ms</code>).
    </p>
    <p>
      <strong>2. Verified Before vs. After Indexing Benchmarks (PostgreSQL 19):</strong>
    </p>
    <table>
      <thead>
        <tr>
          <th>Benchmark Workload</th>
          <th>Unindexed Baseline Plan</th>
          <th>Indexed Optimized Plan</th>
          <th>Measured Speedup</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>B-Tree Foreign Key Lookup</strong><br/><code>WHERE member_id = 1</code> (4,014 loan rows)</td>
          <td><code>Seq Scan on loan</code><br/>Cost: <code>0.00..80.18</code> · 30 buffers<br/>Time: <strong>0.925 ms</strong> (4,011 rows discarded)</td>
          <td><code>Bitmap Index Scan on idx_loan_member_id</code><br/>Cost: <code>4.30..13.49</code> · 3 buffers<br/>Time: <strong>0.047 ms</strong> (<code>Heap Blocks: exact=1</code>)</td>
          <td><strong>19.7&times; faster</strong><br/>10&times; fewer buffer reads</td>
        </tr>
        <tr>
          <td><strong>Catalog Keyword Search</strong><br/>Keyword <code>'Algorithms'</code> (2,508 book rows)</td>
          <td><code>ILIKE '%Algorithms%'</code> → <code>Seq Scan</code><br/>Cost: <code>0.00..69.35</code> · 38 buffers<br/>Time: <strong>1.972 ms</strong> (2,507 rows discarded)</td>
          <td><code>tsvector @@ tsquery</code> → <code>Bitmap Index Scan on idx_book_fts_gin</code> (GIN)<br/>Time: <strong>0.391 ms</strong> (<code>Heap Blocks: exact=1</code>)</td>
          <td><strong>5.0&times; faster</strong><br/>+ English word stemming</td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>
`;

const outHtml = path.join(docsDir, 'PRINTABLE_AAT_REPORT.html');
fs.writeFileSync(outHtml, html, 'utf8');
console.log('Generated standalone print-ready AAT report at:', outHtml);
