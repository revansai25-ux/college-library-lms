const express = require('express');
const { pool, query, clientQuery, mapDbError } = require('../db');

const router = express.Router();

// GET /api/catalog/meta - Publishers, Categories, and Authors for forms & filters
router.get('/meta', async (_req, res) => {
  try {
    const [publishers, categories, authors] = await Promise.all([
      query('SELECT publisher_id, name, address FROM publisher ORDER BY name ASC'),
      query('SELECT category_id, name FROM category ORDER BY name ASC'),
      query('SELECT author_id, name FROM author ORDER BY name ASC'),
    ]);
    res.json({
      publishers: publishers.rows,
      categories: categories.rows,
      authors: authors.rows,
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/catalog/publishers
router.post('/publishers', async (req, res) => {
  const { name, address } = req.body;
  if (!name?.trim() || !address?.trim()) {
    return res.status(400).json({ error: 'Publisher name and address are required.' });
  }
  try {
    const result = await query(
      'INSERT INTO publisher (name, address) VALUES ($1, $2) RETURNING *',
      [name.trim(), address.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/catalog/categories
router.post('/categories', async (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) {
    return res.status(400).json({ error: 'Category name is required.' });
  }
  try {
    const result = await query(
      'INSERT INTO category (name) VALUES ($1) RETURNING *',
      [name.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/catalog/authors
router.post('/authors', async (req, res) => {
  const { name } = req.body;
  if (!name?.trim()) {
    return res.status(400).json({ error: 'Author name is required.' });
  }
  try {
    const result = await query(
      'INSERT INTO author (name) VALUES ($1) RETURNING *',
      [name.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/catalog/books - Search catalog via ILIKE or GIN Full-Text Search (search_mode=fts)
router.get('/books', async (req, res) => {
  const { search = '', category_id = '', availability = '', search_mode = 'ilike' } = req.query;
  try {
    const conditions = [];
    const params = [];

    if (search.trim()) {
      params.push(search_mode === 'fts' ? search.trim() : `%${search.trim()}%`);
      const idx = params.length;
      if (search_mode === 'fts') {
        // Uses PostgreSQL GIN index idx_book_fts_gin on book(to_tsvector(...))
        conditions.push(
          `cs.isbn IN (
             SELECT b.isbn FROM book b
             WHERE to_tsvector('english', coalesce(b.title, '') || ' ' || coalesce(b.edition, ''))
                   @@ websearch_to_tsquery('english', $${idx})
           )`
        );
      } else {
        conditions.push(
          `(cs.isbn ILIKE $${idx} OR cs.title ILIKE $${idx} OR cs.authors ILIKE $${idx} OR cs.publisher_name ILIKE $${idx})`
        );
      }
    }

    if (category_id) {
      params.push(Number(category_id));
      conditions.push(`cs.category_id = $${params.length}`);
    }

    if (availability === 'available') {
      conditions.push('cs.available_copies > 0');
    } else if (availability === 'unavailable') {
      conditions.push('cs.available_copies = 0');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT cs.*
      FROM catalog_summary cs
      ${whereClause}
      ORDER BY cs.title ASC
    `;

    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/catalog/books/:isbn - Full title details + physical copies + FIFO waitlist
router.get('/books/:isbn', async (req, res) => {
  const { isbn } = req.params;
  try {
    const bookRes = await query('SELECT * FROM catalog_summary WHERE isbn = $1', [isbn]);
    if (bookRes.rowCount === 0) {
      return res.status(404).json({ error: `Book with ISBN ${isbn} not found.` });
    }

    const [authorsRes, copiesRes, reservationsRes] = await Promise.all([
      query(
        `SELECT a.author_id, a.name
         FROM book_author ba
         JOIN author a ON a.author_id = ba.author_id
         WHERE ba.isbn = $1
         ORDER BY a.name`,
        [isbn]
      ),
      query(
        `SELECT
           bc.copy_id,
           bc.isbn,
           bc.copy_number,
           bc.shelf_location,
           bc.condition,
           l.loan_id AS active_loan_id,
           l.member_id AS borrower_id,
           m.name AS borrower_name,
           l.due_date AS active_due_date,
           CASE
             WHEN bc.condition = 'DAMAGED' THEN 'DAMAGED'
             WHEN l.loan_id IS NOT NULL THEN 'ON_LOAN'
             ELSE 'AVAILABLE'
           END AS derived_status
         FROM book_copy bc
         LEFT JOIN loan l ON l.copy_id = bc.copy_id AND l.return_date IS NULL
         LEFT JOIN member m ON m.member_id = l.member_id
         WHERE bc.isbn = $1
         ORDER BY bc.copy_number ASC`,
        [isbn]
      ),
      query(
        `SELECT
           r.reservation_id,
           r.member_id,
           m.name AS member_name,
           r.reservation_date,
           r.status,
           CASE
             WHEN r.status = 'ACTIVE' THEN
               ROW_NUMBER() OVER (
                 PARTITION BY r.status
                 ORDER BY r.reservation_date ASC, r.reservation_id ASC
               )
             ELSE NULL
           END AS queue_position
         FROM reservation r
         JOIN member m ON m.member_id = r.member_id
         WHERE r.isbn = $1
         ORDER BY
           CASE WHEN r.status = 'ACTIVE' THEN 0 ELSE 1 END ASC,
           r.reservation_date ASC,
           r.reservation_id ASC`,
        [isbn]
      ),
    ]);

    res.json({
      ...bookRes.rows[0],
      author_list: authorsRes.rows,
      copies: copiesRes.rows,
      reservations: reservationsRes.rows,
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/catalog/books - Create a new book title + link authors + initial physical copies
router.post('/books', async (req, res) => {
  const {
    isbn,
    title,
    edition = '1st Edition',
    publication_year,
    language = 'English',
    publisher_id,
    category_id,
    author_ids = [],
    initial_copies = 0,
    shelf_location = 'RACK-GEN-S1',
  } = req.body;

  if (!isbn?.trim() || !title?.trim() || !publication_year || !publisher_id || !category_id) {
    return res.status(400).json({
      error: 'ISBN, title, publication year, publisher, and category are required.',
    });
  }

  const client = await pool.connect();
  try {
    await clientQuery(client, 'BEGIN');

    await clientQuery(
      client,
      `INSERT INTO book (isbn, title, edition, publication_year, language, publisher_id, category_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        isbn.trim(),
        title.trim(),
        edition.trim() || '1st Edition',
        Number(publication_year),
        language.trim() || 'English',
        Number(publisher_id),
        Number(category_id),
      ]
    );

    const uniqueAuthors = [...new Set(author_ids.map(Number).filter(Boolean))];
    for (const authorId of uniqueAuthors) {
      await clientQuery(
        client,
        'INSERT INTO book_author (isbn, author_id) VALUES ($1, $2)',
        [isbn.trim(), authorId]
      );
    }

    const copyCount = Math.max(0, Math.min(20, Number(initial_copies) || 0));
    for (let i = 1; i <= copyCount; i += 1) {
      await clientQuery(
        client,
        `INSERT INTO book_copy (isbn, copy_number, shelf_location, condition)
         VALUES ($1, $2, $3, 'NEW')`,
        [isbn.trim(), i, shelf_location.trim() || 'RACK-GEN-S1']
      );
    }

    await clientQuery(client, 'COMMIT');
    const summary = await query('SELECT * FROM catalog_summary WHERE isbn = $1', [isbn.trim()]);
    res.status(201).json(summary.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  } finally {
    client.release();
  }
});

// PUT /api/catalog/books/:isbn - Full UPDATE DML for Book metadata + M:N BOOK_AUTHOR links
router.put('/books/:isbn', async (req, res) => {
  const { isbn } = req.params;
  const {
    title,
    edition,
    publication_year,
    language,
    publisher_id,
    category_id,
    author_ids,
  } = req.body;

  if (!title?.trim() || !publication_year || !publisher_id || !category_id) {
    return res.status(400).json({
      error: 'Title, publication year, publisher, and category are required.',
    });
  }

  const client = await pool.connect();
  try {
    await clientQuery(client, 'BEGIN');
    const upd = await clientQuery(
      client,
      `UPDATE book
       SET title            = $1,
           edition          = $2,
           publication_year = $3,
           language         = $4,
           publisher_id     = $5,
           category_id      = $6
       WHERE isbn = $7
       RETURNING *`,
      [
        title.trim(),
        (edition || '1st Edition').trim(),
        Number(publication_year),
        (language || 'English').trim(),
        Number(publisher_id),
        Number(category_id),
        isbn,
      ]
    );
    if (upd.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: `Book ISBN ${isbn} not found.` });
    }

    if (Array.isArray(author_ids)) {
      await clientQuery(client, 'DELETE FROM book_author WHERE isbn = $1', [isbn]);
      const uniqueAuthors = [...new Set(author_ids.map(Number).filter(Boolean))];
      for (const authorId of uniqueAuthors) {
        await clientQuery(
          client,
          'INSERT INTO book_author (isbn, author_id) VALUES ($1, $2)',
          [isbn, authorId]
        );
      }
    }

    await clientQuery(client, 'COMMIT');
    const summary = await query('SELECT * FROM catalog_summary WHERE isbn = $1', [isbn]);
    res.json(summary.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  } finally {
    client.release();
  }
});

// DELETE /api/catalog/books/:isbn - Demonstrates ON DELETE CASCADE (BOOK_AUTHOR) vs RESTRICT (BOOK_COPY/SUPPLY)
router.delete('/books/:isbn', async (req, res) => {
  try {
    const result = await query('DELETE FROM book WHERE isbn = $1 RETURNING isbn, title', [
      req.params.isbn,
    ]);
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Book ISBN not found.' });
    }
    res.json({
      deleted: result.rows[0].isbn,
      message: `Deleted book "${result.rows[0].title}" (${result.rows[0].isbn}) and cascaded deletion of its BOOK_AUTHOR links.`,
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// GET /api/catalog/copies - List all physical copies with derived status
router.get('/copies', async (req, res) => {
  const { isbn = '', status = '' } = req.query;
  try {
    const params = [];
    const where = [];

    if (isbn) {
      params.push(isbn);
      where.push(`bc.isbn = $${params.length}`);
    }

    const sql = `
      SELECT * FROM (
        SELECT
          bc.copy_id,
          bc.isbn,
          b.title,
          bc.copy_number,
          bc.shelf_location,
          bc.condition,
          l.loan_id AS active_loan_id,
          m.name AS borrower_name,
          l.due_date,
          CASE
            WHEN bc.condition = 'DAMAGED' THEN 'DAMAGED'
            WHEN l.loan_id IS NOT NULL THEN 'ON_LOAN'
            ELSE 'AVAILABLE'
          END AS derived_status
        FROM book_copy bc
        JOIN book b ON b.isbn = bc.isbn
        LEFT JOIN loan l ON l.copy_id = bc.copy_id AND l.return_date IS NULL
        LEFT JOIN member m ON m.member_id = l.member_id
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ) sub
      ${status ? `WHERE sub.derived_status = $${params.push(status)}` : ''}
      ORDER BY sub.title ASC, sub.copy_number ASC
    `;

    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// POST /api/catalog/copies - Add a physical copy for an existing book
router.post('/copies', async (req, res) => {
  const { isbn, shelf_location, condition = 'NEW', copy_number } = req.body;
  if (!isbn?.trim() || !shelf_location?.trim()) {
    return res.status(400).json({ error: 'ISBN and shelf location are required.' });
  }
  try {
    let nextNum = Number(copy_number);
    if (!nextNum) {
      const maxRes = await query(
        'SELECT COALESCE(MAX(copy_number), 0) + 1 AS next_num FROM book_copy WHERE isbn = $1',
        [isbn.trim()]
      );
      nextNum = maxRes.rows[0].next_num;
    }

    const result = await query(
      `INSERT INTO book_copy (isbn, copy_number, shelf_location, condition)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [isbn.trim(), nextNum, shelf_location.trim(), condition]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// PATCH /api/catalog/copies/:copyId - Update shelf location or physical condition
router.patch('/copies/:copyId', async (req, res) => {
  const { shelf_location, condition } = req.body;
  try {
    const result = await query(
      `UPDATE book_copy
       SET shelf_location = COALESCE($1, shelf_location),
           condition      = COALESCE($2, condition)
       WHERE copy_id = $3
       RETURNING *`,
      [shelf_location?.trim() || null, condition || null, Number(req.params.copyId)]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Physical copy not found.' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

// DELETE /api/catalog/copies/:copyId - Demonstrates ON DELETE RESTRICT if copy has LOAN history
router.delete('/copies/:copyId', async (req, res) => {
  const copyId = Number(req.params.copyId);
  try {
    const result = await query(
      'DELETE FROM book_copy WHERE copy_id = $1 RETURNING copy_id, isbn, copy_number',
      [copyId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: `Physical copy #${copyId} not found.` });
    }
    res.json({
      deleted: result.rows[0],
      message: `Deleted physical Copy #${copyId} (Copy ${result.rows[0].copy_number} of ${result.rows[0].isbn}).`,
    });
  } catch (err) {
    const mapped = mapDbError(err);
    res.status(mapped.status).json(mapped);
  }
});

module.exports = router;
