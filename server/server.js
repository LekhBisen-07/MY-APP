const express = require('express');
const { Pool } = require('pg');
const crypto = require('crypto');
const path = require('path');

const PORT = Number(process.env.PORT || 8080);
const DATABASE_URL = process.env.DATABASE_URL;
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_HOURS = 12;
const APP_KEY = process.env.APP_KEY || '';

if (!DATABASE_URL) {
  console.error('Missing DATABASE_URL. Example: postgresql://myapp_user:PASSWORD@localhost:5432/myapp');
  process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL, max: 5, connectionTimeoutMillis: 5000 });

const TYPES = {
  text: 'TEXT',
  integer: 'INTEGER',
  numeric: 'NUMERIC',
  boolean: 'BOOLEAN',
  date: 'DATE',
  timestamptz: 'TIMESTAMPTZ'
};
const HIDDEN = new Set(['app_users', 'app_sessions']);
const SYSTEM_COLUMNS = new Set(['id', 'created_at', 'updated_at']);
const NAME_RE = /^[a-z][a-z0-9_]{0,40}$/;

const PG_MESSAGES = {
  '23505': 'That value already exists.',
  '23502': 'A required value is missing.',
  '22P02': 'One value does not match its column type.',
  '22007': 'The date or time format is wrong.',
  '22003': 'The number is too large for this column.',
  '42P07': 'That table already exists.',
  '42701': 'That column already exists.',
  '42P01': 'Table not found.',
  '42703': 'Column not found.'
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const sha256 = text => crypto.createHash('sha256').update(text).digest('hex');

function scryptHash(password, salt) {
  return new Promise((resolve, reject) =>
    crypto.scrypt(password, salt, 64, (err, key) => (err ? reject(err) : resolve(key.toString('hex'))))
  );
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${await scryptHash(password, salt)}`;
}

async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = await scryptHash(password, salt);
  return crypto.timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(hash, 'hex'));
}

function nameOk(name) {
  return typeof name === 'string' && NAME_RE.test(name) && !HIDDEN.has(name);
}

function quote(name) {
  if (!NAME_RE.test(name)) throw new HttpError(400, 'Invalid name.');
  return `"${name}"`;
}

function columnDef(column) {
  const name = String((column && column.name) || '').trim();
  const type = TYPES[column && column.type];
  if (!NAME_RE.test(name) || SYSTEM_COLUMNS.has(name)) {
    throw new HttpError(400, `Column name "${name}" is not allowed. Use lowercase letters, numbers and _.`);
  }
  if (!type) throw new HttpError(400, 'Choose a valid column type.');
  return `"${name}" ${type}`;
}

async function getColumns(table) {
  const { rows } = await pool.query(
    `SELECT column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1`,
    [table]
  );
  return Object.fromEntries(rows.map(r => [r.column_name, r.data_type]));
}

async function getTable(name) {
  if (!nameOk(name)) throw new HttpError(404, 'Table not found.');
  const cols = await getColumns(name);
  if (!Object.keys(cols).length) throw new HttpError(404, 'Table not found.');
  return cols;
}

function cleanValues(body, cols) {
  const out = {};
  for (const [key, value] of Object.entries(body || {})) {
    if (!cols[key] || SYSTEM_COLUMNS.has(key)) continue;
    out[key] = value === '' || value === undefined ? null : value;
  }
  return out;
}

function parseId(value) {
  const id = Number(value);
  if (!Number.isInteger(id)) throw new HttpError(400, 'Invalid record.');
  return id;
}

// Wrap async route handlers so errors reach the error handler.
const h = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS app_users (
  username TEXT PRIMARY KEY,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS app_sessions (
  token_hash TEXT PRIMARY KEY,
  username TEXT NOT NULL REFERENCES app_users(username) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);`;

const app = express();
app.use(express.json({ limit: '1mb' }));

// Allows the desktop app (which runs from a file:// page) to call the API.
app.use((req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

async function requireLogin(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    // Shared key: anyone with the key is treated as an admin, no login needed.
    if (APP_KEY && token === APP_KEY) {
      req.user = { username: 'shared', role: 'admin' };
      req.token = token;
      return next();
    }
    if (!token) throw new HttpError(401, 'Please log in.');
    const { rows } = await pool.query(
      `SELECT u.username, u.role
         FROM app_sessions s JOIN app_users u ON u.username = s.username
        WHERE s.token_hash = $1 AND s.created_at > now() - make_interval(hours => $2)`,
      [sha256(token), SESSION_HOURS]
    );
    if (!rows[0]) throw new HttpError(401, 'Session expired. Please log in again.');
    req.user = rows[0];
    req.token = token;
    next();
  } catch (err) {
    next(err);
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') return next(new HttpError(403, 'Only admins can do that.'));
  next();
}

// ---- Health and account ----
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'connected' });
  } catch (err) {
    res.status(503).json({ ok: false, database: 'unreachable' });
  }
});

app.post('/api/login', h(async (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const { rows } = await pool.query('SELECT username, password_hash, role FROM app_users WHERE username = $1', [username]);
  const user = rows[0];
  if (!user || !(await checkPassword(password, user.password_hash))) {
    throw new HttpError(401, 'Wrong username or password.');
  }
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query('INSERT INTO app_sessions (token_hash, username) VALUES ($1, $2)', [sha256(token), user.username]);
  res.json({ token, username: user.username, role: user.role });
}));

app.post('/api/logout', requireLogin, h(async (req, res) => {
  await pool.query('DELETE FROM app_sessions WHERE token_hash = $1', [sha256(req.token)]);
  res.json({ ok: true });
}));

app.get('/api/me', requireLogin, h((req, res) => res.json(req.user)));

// ---- Users (admins only) ----
app.get('/api/users', requireLogin, requireAdmin, h(async (req, res) => {
  const { rows } = await pool.query('SELECT username, role, created_at FROM app_users ORDER BY username');
  res.json(rows);
}));

app.post('/api/users', requireLogin, requireAdmin, h(async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const role = req.body.role === 'admin' ? 'admin' : 'user';
  if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
    throw new HttpError(400, 'Username: 3-40 letters, numbers, dot, dash or underscore.');
  }
  if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.');
  await pool.query('INSERT INTO app_users (username, password_hash, role) VALUES ($1, $2, $3)',
    [username, await hashPassword(password), role]);
  res.status(201).json({ username, role });
}));

app.delete('/api/users/:username', requireLogin, requireAdmin, h(async (req, res) => {
  if (req.params.username === req.user.username) throw new HttpError(400, "You can't remove your own account.");
  const result = await pool.query('DELETE FROM app_users WHERE username = $1', [req.params.username]);
  if (!result.rowCount) throw new HttpError(404, 'User not found.');
  res.json({ ok: true });
}));

// ---- Tables ----
app.get('/api/tables', requireLogin, h(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
        AND table_name NOT IN ('app_users', 'app_sessions')
      ORDER BY table_name`
  );
  res.json(rows.map(r => r.table_name));
}));

app.post('/api/tables', requireLogin, requireAdmin, h(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!nameOk(name)) {
    throw new HttpError(400, 'Table name: use lowercase letters, numbers and _, starting with a letter.');
  }
  const columns = Array.isArray(req.body.columns) ? req.body.columns : [];
  const defs = columns.map(columnDef);
  const extra = defs.map(d => `, ${d}`).join('');
  await pool.query(
    `CREATE TABLE ${quote(name)} (id SERIAL PRIMARY KEY${extra},
       created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
       updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`
  );
  res.status(201).json({ name });
}));

app.get('/api/tables/:name', requireLogin, h(async (req, res) => {
  const cols = await getTable(req.params.name);
  const { rows } = await pool.query(`SELECT * FROM ${quote(req.params.name)} ORDER BY id LIMIT 1000`);
  res.json({
    columns: Object.entries(cols).map(([name, type]) => ({ name, type })),
    rows
  });
}));

app.post('/api/tables/:name/columns', requireLogin, requireAdmin, h(async (req, res) => {
  await getTable(req.params.name);
  const def = columnDef(req.body);
  await pool.query(`ALTER TABLE ${quote(req.params.name)} ADD COLUMN ${def}`);
  res.status(201).json({ ok: true });
}));

app.delete('/api/tables/:name/columns/:column', requireLogin, requireAdmin, h(async (req, res) => {
  const cols = await getTable(req.params.name);
  const column = req.params.column;
  if (!cols[column] || SYSTEM_COLUMNS.has(column)) throw new HttpError(400, 'That column cannot be deleted.');
  await pool.query(`ALTER TABLE ${quote(req.params.name)} DROP COLUMN ${quote(column)}`);
  res.json({ ok: true });
}));

// ---- Entries ----
app.post('/api/tables/:name/rows', requireLogin, h(async (req, res) => {
  const cols = await getTable(req.params.name);
  const values = cleanValues(req.body.values, cols);
  const keys = Object.keys(values);
  const table = quote(req.params.name);
  const sql = keys.length
    ? `INSERT INTO ${table} (${keys.map(k => quote(k)).join(', ')})
       VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`
    : `INSERT INTO ${table} DEFAULT VALUES RETURNING *`;
  const { rows } = await pool.query(sql, keys.map(k => values[k]));
  res.status(201).json(rows[0]);
}));

app.put('/api/tables/:name/rows/:id', requireLogin, h(async (req, res) => {
  const cols = await getTable(req.params.name);
  const id = parseId(req.params.id);
  const values = cleanValues(req.body.values, cols);
  const keys = Object.keys(values);
  const sets = keys.map((k, i) => `${quote(k)} = $${i + 1}`);
  if (cols.updated_at) sets.push('"updated_at" = now()');
  if (!sets.length) throw new HttpError(400, 'Nothing to change.');
  const { rows } = await pool.query(
    `UPDATE ${quote(req.params.name)} SET ${sets.join(', ')} WHERE id = $${keys.length + 1} RETURNING *`,
    [...keys.map(k => values[k]), id]
  );
  if (!rows[0]) throw new HttpError(404, 'Entry not found.');
  res.json(rows[0]);
}));

app.delete('/api/tables/:name/rows/:id', requireLogin, h(async (req, res) => {
  await getTable(req.params.name);
  const id = parseId(req.params.id);
  const result = await pool.query(`DELETE FROM ${quote(req.params.name)} WHERE id = $1`, [id]);
  if (!result.rowCount) throw new HttpError(404, 'Entry not found.');
  res.json({ ok: true });
}));

// The dashboard reads the shared key from here, so it connects automatically.
app.get('/api/config', (req, res) => res.json({ apiKey: APP_KEY || null }));

app.get('/', (req, res) => res.redirect('/dashboard.html'));

// Friendly errors for everything, never the raw stack.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err && typeof err.code === 'string' && err.code.length === 5) {
    return res.status(400).json({ error: PG_MESSAGES[err.code] || 'The database rejected that change.' });
  }
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request.' });
  console.error(err);
  res.status(500).json({ error: 'Server error. Check the server log.' });
});

async function start() {
  await pool.query(SCHEMA);
  if (ADMIN_PASSWORD) {
    const existing = await pool.query('SELECT 1 FROM app_users WHERE username = $1', [ADMIN_USER]);
    if (!existing.rows[0]) {
      await pool.query('INSERT INTO app_users (username, password_hash, role) VALUES ($1, $2, $3)',
        [ADMIN_USER, await hashPassword(ADMIN_PASSWORD), 'admin']);
      console.log(`Created admin user "${ADMIN_USER}".`);
    }
  } else {
    const count = await pool.query('SELECT COUNT(*)::int AS n FROM app_users');
    if (count.rows[0].n === 0) {
      console.error('Set ADMIN_PASSWORD the first time you start the server.');
      process.exit(1);
    }
  }
  app.listen(PORT, () => console.log(`MyApp server running on http://localhost:${PORT}`));
}

start().catch(err => {
  console.error('Could not start the server:', err.message);
  process.exit(1);
});
