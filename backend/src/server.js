const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { pool, query } = require('./db');

const catalogRoutes = require('./routes/catalog');
const memberRoutes = require('./routes/members');
const supplierRoutes = require('./routes/suppliers');
const circulationRoutes = require('./routes/circulation');
const fineRoutes = require('./routes/fines');
const reportRoutes = require('./routes/reports');

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json());

// Auto-initialize an empty cloud PostgreSQL database on first startup
async function ensureDatabaseInitialized() {
  try {
    const check = await query("SELECT to_regclass('public.book') AS tbl", [], {
      skipLog: true,
    });
    if (check.rows[0]?.tbl) {
      return;
    }

    console.log('Empty PostgreSQL database detected — running initial LMS SQL scripts...');
    const client = await pool.connect();
    try {
      const dbDir = path.join(__dirname, '..', '..', 'database');
      const orderedFiles = [
        '01_schema.sql',
        '02_views_and_triggers.sql',
        '03_seed_data.sql',
        '04_schema_modification.sql',
      ];
      for (const file of orderedFiles) {
        const sql = fs.readFileSync(path.join(dbDir, file), 'utf8');
        await client.query(sql);
      }
      console.log('Auto-initialized schema, views, triggers, procedures, and sample data.');
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Database startup check warning:', err.message);
  }
}

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    const dbRes = await query(
      'SELECT current_database() AS db, CURRENT_DATE AS today',
      [],
      { skipLog: true }
    );
    res.json({ status: 'ok', ...dbRes.rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

// Mount API routers
app.use('/api/catalog', catalogRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/circulation', circulationRoutes);
app.use('/api/fines', fineRoutes);
app.use('/api/reports', reportRoutes);

// Serve compiled React SPA in production (single-URL deployment on Render/Railway/etc.)
const frontendDistDir = path.join(__dirname, '..', '..', 'frontend', 'dist');
const frontendIndexHtml = path.join(frontendDistDir, 'index.html');
if (fs.existsSync(frontendIndexHtml)) {
  app.use(express.static(frontendDistDir));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: 'API endpoint not found.' });
    }
    return res.sendFile(frontendIndexHtml);
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`LMS Backend API running on http://localhost:${PORT}`);
  ensureDatabaseInitialized();
});
