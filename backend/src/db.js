const path = require('path');
const { Pool, types } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// Keep PostgreSQL DATE (OID 1082) as 'YYYY-MM-DD' string to avoid UTC/IST timezone shifts
types.setTypeParser(1082, (val) => val);
// Parse BIGINT / COUNT(*) (OID 20) and NUMERIC (OID 1700) into numbers for clean JSON
types.setTypeParser(20, (val) => (val === null ? null : Number(val)));
types.setTypeParser(1700, (val) => (val === null ? null : Number(val)));

function buildPoolConfig() {
  if (process.env.DATABASE_URL) {
    const disableSsl = process.env.PGSSLMODE === 'disable';
    return {
      connectionString: process.env.DATABASE_URL,
      ssl: disableSsl ? false : { rejectUnauthorized: false },
      connectionTimeoutMillis: 10000,
    };
  }

  return {
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || '',
    database: process.env.PGDATABASE || 'lms_db',
    connectionTimeoutMillis: 8000,
  };
}

const pool = new Pool(buildPoolConfig());

// Ring buffer of executed SQL statements for the Live SQL Inspector Drawer
const MAX_SQL_LOG = 60;
const sqlHistory = [];
let nextSqlId = 1;

function detectCommand(sqlText) {
  const firstToken = String(sqlText || '')
    .trim()
    .split(/\s+/)[0]
    ?.toUpperCase();
  return firstToken || 'SQL';
}

function recordSqlEntry({ sql, params, durationMs, rowCount, error = null }) {
  const cleanSql = String(sql || '')
    .replace(/^\s+/gm, (m) => (m.length > 6 ? '  ' : m))
    .trim();
  sqlHistory.unshift({
    id: nextSqlId++,
    timestamp: new Date().toISOString(),
    command: detectCommand(cleanSql),
    sql: cleanSql,
    params: params || [],
    durationMs: Number(durationMs.toFixed(2)),
    rowCount: rowCount ?? 0,
    error,
  });
  if (sqlHistory.length > MAX_SQL_LOG) {
    sqlHistory.length = MAX_SQL_LOG;
  }
}

async function query(text, params = [], options = {}) {
  const start = performance.now();
  try {
    const res = await pool.query(text, params);
    if (!options.skipLog) {
      recordSqlEntry({
        sql: text,
        params,
        durationMs: performance.now() - start,
        rowCount: res.rowCount,
      });
    }
    return res;
  } catch (err) {
    if (!options.skipLog) {
      recordSqlEntry({
        sql: text,
        params,
        durationMs: performance.now() - start,
        rowCount: 0,
        error: err.message,
      });
    }
    throw err;
  }
}

async function clientQuery(client, text, params = [], options = {}) {
  const start = performance.now();
  try {
    const res = await client.query(text, params);
    if (!options.skipLog) {
      recordSqlEntry({
        sql: text,
        params,
        durationMs: performance.now() - start,
        rowCount: res.rowCount,
      });
    }
    return res;
  } catch (err) {
    if (!options.skipLog) {
      recordSqlEntry({
        sql: text,
        params,
        durationMs: performance.now() - start,
        rowCount: 0,
        error: err.message,
      });
    }
    throw err;
  }
}

function getSqlLog() {
  return sqlHistory;
}

function clearSqlLog() {
  sqlHistory.length = 0;
}

const CONSTRAINT_MESSAGES = {
  uq_active_loan_per_copy:
    'This physical copy is already checked out on an active loan.',
  uq_active_reservation_member_book:
    'This member already holds an ACTIVE reservation for this book title.',
  uq_book_copy_number:
    'A physical copy with this copy number already exists for this ISBN.',
  uq_member_email: 'A member with this email address already exists.',
  uq_librarian_email: 'A librarian with this email address already exists.',
  uq_supplier_email: 'A supplier with this email address already exists.',
  uq_publisher_name: 'A publisher with this name already exists.',
  uq_category_name: 'A category with this name already exists.',
  chk_loan_due_after_issue: 'Due date must be on or after the issue date.',
  chk_loan_return_after_issue: 'Return date cannot be earlier than the issue date.',
  chk_supply_quantity_positive: 'Supply quantity must be strictly positive (> 0).',
  chk_supply_unit_cost_positive: 'Supply unit cost must be strictly positive (> 0).',
  chk_fine_amount_nonnegative: 'Fine amount must be non-negative (>= 0).',
  chk_renewal_limit: 'A loan can be renewed at most 2 times (renewal_no 1 or 2).',
  fk_loan_member:
    'ON DELETE RESTRICT: Cannot delete a member who has active or historical loan records.',
  fk_reservation_member:
    'ON DELETE RESTRICT: Cannot delete a member who has reservation records.',
  fk_copy_book:
    'ON DELETE RESTRICT: Cannot delete a book title while physical BOOK_COPY rows still reference it.',
  fk_supply_book:
    'ON DELETE RESTRICT: Cannot delete a book title referenced in SUPPLY procurement records.',
  fk_reservation_book:
    'ON DELETE RESTRICT: Cannot delete a book title referenced in RESERVATION records.',
  fk_loan_copy:
    'ON DELETE RESTRICT: Cannot delete a physical copy that has loan circulation history.',
};

function mapDbError(err) {
  if (!err || !err.code) {
    return { status: 500, error: err?.message || 'Unexpected server error.' };
  }

  // PL/pgSQL RAISE EXCEPTION from triggers, assertions, or stored procedures
  if (err.code === 'P0001') {
    return {
      status: 400,
      error: err.message,
      dbCode: err.code,
      source: 'PostgreSQL Trigger / Stored Procedure',
    };
  }

  if (err.constraint && CONSTRAINT_MESSAGES[err.constraint]) {
    return {
      status:
        err.code === '23505' || err.code === '23503' || err.code === '23001'
          ? 409
          : 400,
      error: `${CONSTRAINT_MESSAGES[err.constraint]} [Constraint: ${err.constraint}]`,
      dbCode: err.code,
      constraint: err.constraint,
    };
  }

  if (err.code === '23505') {
    return {
      status: 409,
      error: `Duplicate key violates unique constraint "${err.constraint || 'UNIQUE'}".`,
      dbCode: err.code,
      constraint: err.constraint,
    };
  }

  if (err.code === '23503' || err.code === '23001') {
    return {
      status: 409,
      error: `Referential integrity (ON DELETE RESTRICT) blocked operation on "${err.constraint || 'FOREIGN KEY'}".`,
      dbCode: err.code,
      constraint: err.constraint,
    };
  }

  if (err.code === '23514' || err.code === '23502') {
    return {
      status: 400,
      error: `Constraint check failed (${err.constraint || err.column || err.code}): ${err.message}`,
      dbCode: err.code,
      constraint: err.constraint,
    };
  }

  return {
    status: 500,
    error: err.message,
    dbCode: err.code,
  };
}

module.exports = {
  pool,
  query,
  clientQuery,
  getSqlLog,
  clearSqlLog,
  mapDbError,
};
