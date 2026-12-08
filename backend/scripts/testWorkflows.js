const assert = require('assert');
const http = require('http');

function apiCall(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: 'localhost',
        port: Number(process.env.PORT || 4000),
        path: `/api${path}`,
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          let parsed = {};
          try {
            parsed = JSON.parse(raw);
          } catch (_e) {
            parsed = { raw };
          }
          resolve({ status: res.statusCode, data: parsed });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runWorkflowTests() {
  // Start server in-process
  require('../src/server');
  await new Promise((r) => setTimeout(r, 400));

  console.log('0. Checking single-URL production frontend serving at GET / ...');
  const rootHtml = await new Promise((resolve, reject) => {
    http
      .get(`http://localhost:${Number(process.env.PORT || 4000)}/`, (res) => {
        let body = '';
        res.on('data', (c) => {
          body += c;
        });
        res.on('end', () => resolve({ status: res.statusCode, body }));
      })
      .on('error', reject);
  });
  assert.strictEqual(rootHtml.status, 200);
  assert.ok(rootHtml.body.includes('College Library Management System'));

  console.log('1. Resetting database to clean demo baseline...');
  const resetRes = await apiCall('POST', '/reports/reset-demo');
  assert.strictEqual(resetRes.status, 200, JSON.stringify(resetRes.data));

  console.log('2. Checking dashboard KPIs, analytics charts & derived AVAILABLE_COPIES view...');
  const dash = await apiCall('GET', '/reports/dashboard');
  assert.strictEqual(dash.status, 200);
  assert.strictEqual(dash.data.total_titles, 8);
  assert.strictEqual(dash.data.total_copies, 18);
  assert.strictEqual(dash.data.available_copies, 11);

  const analytics = await apiCall('GET', '/reports/analytics');
  assert.strictEqual(analytics.status, 200);
  assert.ok(analytics.data.categories.length >= 5);

  console.log('3. Testing GIN Full-Text Search mode (search_mode=fts)...');
  const ftsRes = await apiCall('GET', '/catalog/books?search=Algorithms&search_mode=fts');
  assert.strictEqual(ftsRes.status, 200);
  assert.strictEqual(ftsRes.data.length, 1);
  assert.strictEqual(ftsRes.data[0].isbn, '978-0262046305');

  console.log('4. Testing duplicate active reservation constraint (uq_active_reservation_member_book)...');
  const dupRes = await apiCall('POST', '/circulation/reservations', {
    member_id: 6,
    isbn: '978-1492032649',
  });
  assert.strictEqual(dupRes.status, 409, 'Expected 409 conflict on duplicate active reservation');

  console.log('5. Testing CALL sp_issue_book + FIFO Waitlist protection & auto-fulfillment...');
  // 978-0133970777 has 2 available copies (#1, #3) and 1 active reservation (Member #5 Karthik).
  // Walk-in Member #6 takes Copy #1 (R=1 < A=2 -> allowed).
  const walkInCheckout = await apiCall('POST', '/circulation/loans', {
    copy_id: 1,
    member_id: 6,
    librarian_id: 1,
    loan_days: 14,
  });
  assert.strictEqual(walkInCheckout.status, 201, JSON.stringify(walkInCheckout.data));
  const newLoanId = walkInCheckout.data.loan_id;

  // Now only Copy #3 remains available (A=1, R=1 for Karthik #5).
  // Line-cutter Member #2 attempting Copy #3 MUST be blocked by FIFO Waitlist!
  const lineCut = await apiCall('POST', '/circulation/loans', {
    copy_id: 3,
    member_id: 2,
    librarian_id: 1,
  });
  assert.strictEqual(lineCut.status, 400, 'Expected FIFO waitlist block for line-cutter');
  assert.ok(
    String(lineCut.data.error || '').includes('FIFO Waitlist'),
    `Expected FIFO Waitlist error, got: ${lineCut.data.error}`
  );

  // Queued Member #5 (Karthik) checks out Copy #3 -> allowed & reservation auto-fulfilled!
  const fifoAllowed = await apiCall('POST', '/circulation/loans', {
    copy_id: 3,
    member_id: 5,
    librarian_id: 1,
  });
  assert.strictEqual(fifoAllowed.status, 201, JSON.stringify(fifoAllowed.data));

  const member5 = await apiCall('GET', '/members/5');
  assert.ok(member5.data.summary_udf, 'Expected fn_member_borrowing_summary UDF data');
  const fulfilled = member5.data.reservations.find(
    (r) => r.isbn === '978-0133970777' && r.status === 'FULFILLED'
  );
  assert.ok(fulfilled, 'Expected Karthik reservation to auto-fulfill on checkout');

  console.log('6. Testing double-checkout block (uq_active_loan_per_copy) & DAMAGED copy assertion...');
  const doubleCheckout = await apiCall('POST', '/circulation/loans', {
    copy_id: 1,
    member_id: 2,
    librarian_id: 1,
  });
  assert.strictEqual(doubleCheckout.status, 409, JSON.stringify(doubleCheckout.data));

  const damagedCheckout = await apiCall('POST', '/circulation/loans', {
    copy_id: 6,
    member_id: 2,
    librarian_id: 1,
  });
  assert.strictEqual(damagedCheckout.status, 400);

  console.log('7. Testing Weak Entity LOAN_RENEWAL (+7 days) & due_date sync trigger...');
  const renew = await apiCall('POST', `/circulation/loans/${newLoanId}/renew`, {
    extend_days: 7,
  });
  assert.strictEqual(renew.status, 201);
  assert.strictEqual(renew.data.renewal.renewal_no, 1);

  console.log('8. Testing CALL sp_return_book on overdue loan -> auto FINE trigger & payment...');
  // Loan #6 in seed data is active and overdue by 8 days -> expected fine Rs. 80.00
  const ret = await apiCall('POST', '/circulation/loans/6/return', {});
  assert.strictEqual(ret.status, 200, JSON.stringify(ret.data));
  assert.ok(ret.data.triggered_fine, 'Expected overdue fine to be generated by trigger');
  assert.strictEqual(Number(ret.data.triggered_fine.amount), 80);
  assert.strictEqual(ret.data.triggered_fine.payment_status, 'UNPAID');

  const pay = await apiCall('POST', `/fines/${ret.data.triggered_fine.fine_id}/pay`);
  assert.strictEqual(pay.status, 200);
  assert.strictEqual(pay.data.payment_status, 'PAID');
  assert.ok(pay.data.paid_on);

  console.log('9. Testing UPDATE & DELETE CRUD (ON DELETE RESTRICT vs ON DELETE CASCADE)...');
  // Attempting to delete Member #1 (who has loans) MUST fail with 409 ON DELETE RESTRICT
  const restrictDel = await apiCall('DELETE', '/members/1');
  assert.strictEqual(restrictDel.status, 409);

  // Create a fresh member with 2 phones, edit them via PUT, then delete -> ON DELETE CASCADE!
  const tempMember = await apiCall('POST', '/members', {
    name: 'Temp Cascade Test',
    email: 'temp.cascade@student.college.edu.in',
    department: 'CSE',
    phone_numbers: ['+91-9000011111', '+91-9000022222'],
  });
  assert.strictEqual(tempMember.status, 201);
  const tempId = tempMember.data.member_id;

  const updMember = await apiCall('PUT', `/members/${tempId}`, {
    name: 'Temp Cascade Updated',
    email: 'temp.cascade@student.college.edu.in',
    department: 'AIML',
  });
  assert.strictEqual(updMember.status, 200);
  assert.strictEqual(updMember.data.department, 'AIML');

  const cascadeDel = await apiCall('DELETE', `/members/${tempId}`);
  assert.strictEqual(cascadeDel.status, 200);
  assert.strictEqual(cascadeDel.data.cascaded_phones, 2);

  console.log('10. Testing Live SQL Inspector Log & Trigger Audit Log...');
  const sqlLog = await apiCall('GET', '/reports/sql-log');
  assert.strictEqual(sqlLog.status, 200);
  assert.ok(sqlLog.data.length > 10, 'Expected live SQL stream entries');

  const auditLog = await apiCall('GET', '/reports/audit-log');
  assert.strictEqual(auditLog.status, 200);
  assert.ok(
    auditLog.data.some((a) => a.source_name === 'sp_issue_book'),
    'Expected sp_issue_book audit log entry'
  );
  assert.ok(
    auditLog.data.some((a) => a.source_name === 'sp_return_book'),
    'Expected sp_return_book audit log entry'
  );
  assert.ok(
    auditLog.data.some((a) => a.source_name === 'trg_generate_overdue_fine'),
    'Expected trg_generate_overdue_fine audit log entry'
  );

  console.log('11. Testing all 12 SQL Showcase queries, Relational Division & dual EXPLAIN plans...');
  const showcase = await apiCall('GET', '/reports/showcase');
  assert.strictEqual(showcase.status, 200, JSON.stringify(showcase.data));
  assert.strictEqual(showcase.data.length, 12);

  const div = await apiCall('GET', '/reports/division?category_id=1');
  assert.strictEqual(div.status, 200);
  assert.strictEqual(div.data.matching_members.length, 2);

  const explainPush = await apiCall('GET', '/reports/explain?mode=pushdown&department=AIML');
  assert.strictEqual(explainPush.status, 200);
  assert.ok(explainPush.data.plan.length > 5);

  const explainGin = await apiCall('GET', '/reports/explain?mode=fts_gin&term=Algorithms');
  assert.strictEqual(explainGin.status, 200);
  assert.ok(explainGin.data.plan.length > 2);

  console.log('12. Resetting database back to clean initial demo state...');
  const finalReset = await apiCall('POST', '/reports/reset-demo');
  assert.strictEqual(finalReset.status, 200);

  console.log('\nALL 12 COMPREHENSIVE END-TO-END WORKFLOW, PROCEDURE, FIFO & CONSTRAINT TESTS PASSED!');
  process.exit(0);
}

runWorkflowTests().catch((err) => {
  console.error('Workflow test failed:', err);
  process.exit(1);
});
