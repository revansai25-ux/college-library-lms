const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const psqlPath = 'C:\\Program Files\\PostgreSQL\\19\\bin\\psql.exe';
const dbDir = path.join(__dirname, '..', '..', 'database');

function runPsqlFile(filename) {
  const filePath = path.join(dbDir, filename);
  console.log(`\n==================== ${filename} ====================`);
  const out = execFileSync(
    psqlPath,
    [
      '-h', process.env.PGHOST || 'localhost',
      '-p', String(process.env.PGPORT || '5432'),
      '-U', process.env.PGUSER || 'postgres',
      '-d', process.env.PGDATABASE || 'lms_db',
      '-v', 'ON_ERROR_STOP=1',
      '-f', filePath,
    ],
    {
      env: {
        ...process.env,
        PGPASSWORD: process.env.PGPASSWORD || '',
      },
      encoding: 'utf8',
    }
  );
  console.log(out);
}

try {
  runPsqlFile('05_queries_and_algebra.sql');
  runPsqlFile('06_optimization_explain.sql');
} catch (err) {
  console.error('SQL Evidence verification failed:', err.stderr || err.message);
  process.exit(1);
}
