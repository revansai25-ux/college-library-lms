const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function ensureDatabaseExists() {
  const targetDb = process.env.PGDATABASE || 'lms_db';
  const adminClient = new Client({
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || '',
    database: 'postgres',
    connectionTimeoutMillis: 2500,
  });

  await adminClient.connect();
  try {
    const checkRes = await adminClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [targetDb]
    );
    if (checkRes.rowCount === 0) {
      // Safe identifier quoting for database name
      const safeIdent = `"${targetDb.replace(/"/g, '""')}"`;
      await adminClient.query(`CREATE DATABASE ${safeIdent}`);
      console.log(`Created PostgreSQL database: ${targetDb}`);
    } else {
      console.log(`PostgreSQL database already exists: ${targetDb}`);
    }
  } finally {
    await adminClient.end();
  }
}

async function runScripts() {
  const isCloudUrl = Boolean(process.env.DATABASE_URL);
  if (!isCloudUrl) {
    await ensureDatabaseExists();
  }

  const client = new Client(
    isCloudUrl
      ? {
          connectionString: process.env.DATABASE_URL,
          ssl: process.env.PGSSLMODE === 'disable' ? false : { rejectUnauthorized: false },
          connectionTimeoutMillis: 10000,
        }
      : {
          host: process.env.PGHOST || 'localhost',
          port: Number(process.env.PGPORT || 5432),
          user: process.env.PGUSER || 'postgres',
          password: process.env.PGPASSWORD || '',
          database: process.env.PGDATABASE || 'lms_db',
          connectionTimeoutMillis: 2500,
        }
  );

  await client.connect();
  try {
    const dbDir = path.join(__dirname, '..', '..', 'database');
    const orderedFiles = [
      '01_schema.sql',
      '02_views_and_triggers.sql',
      '03_seed_data.sql',
      '04_schema_modification.sql',
    ];

    for (const file of orderedFiles) {
      const fullPath = path.join(dbDir, file);
      const sql = fs.readFileSync(fullPath, 'utf8');
      console.log(`Executing ${file} ...`);
      await client.query(sql);
    }

    const summary = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM book) AS books,
        (SELECT COUNT(*) FROM book_copy) AS copies,
        (SELECT COUNT(*) FROM author) AS authors,
        (SELECT COUNT(*) FROM member) AS members,
        (SELECT COUNT(*) FROM member_phone) AS member_phones,
        (SELECT COUNT(*) FROM supplier) AS suppliers,
        (SELECT COUNT(*) FROM supply) AS supplies,
        (SELECT COUNT(*) FROM loan) AS loans,
        (SELECT COUNT(*) FROM loan_renewal) AS renewals_weak_entity,
        (SELECT COUNT(*) FROM reservation) AS reservations,
        (SELECT COUNT(*) FROM fine) AS auto_triggered_fines,
        (SELECT COUNT(*) FROM available_copies) AS view_available_copies,
        (SELECT COUNT(*) FROM overdue_loans) AS view_overdue_loans,
        (SELECT COUNT(*) FROM unpaid_fines) AS view_unpaid_fines
    `);

    console.log('\nDatabase reset complete! Row counts & view checks:');
    console.table(summary.rows);
  } finally {
    await client.end();
  }
}

runScripts().catch((err) => {
  console.error('Database initialization failed:', err.message);
  process.exit(1);
});
