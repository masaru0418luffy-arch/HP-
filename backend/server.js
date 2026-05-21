const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const { initDb, pool } = require('./models/inquiry');
const webhookRoutes = require('./routes/webhook');
const contactRoutes = require('./routes/contact');
const authRoutes = require('./routes/auth');
const apiRoutes = require('./routes/api');
const { requireAuth } = require('./routes/auth');

if (process.env.RAILWAY_ENVIRONMENT) {
  process.env.NODE_ENV = 'production';
}

const app = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', 1);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

function contactCors(req, res, next) {
  const allowed = (process.env.CONTACT_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const origin = req.headers.origin;
  if (allowed.length && origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
}

app.use(
  session({
    store: new pgSession({
      pool,
      tableName: 'session',
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET || 'so-design-session-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === 'production',
      httpOnly: true,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);

app.use('/api/webhook', webhookRoutes.router);

app.use(express.json());
app.use('/api/contact', contactCors, contactRoutes);
app.use('/api/auth', authRoutes.router);

app.use('/assets', express.static(path.join(__dirname, '../frontend/assets')));

app.get('/login.html', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/login.html'));
});

app.use('/api', apiRoutes);
app.use(requireAuth);

app.use(express.static(path.join(__dirname, '../frontend')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

async function start() {
  try {
    await initDb();
    console.log('Database initialized');
  } catch (err) {
    console.error('Database init failed:', err.message);
    if (!process.env.DATABASE_URL) {
      console.warn('DATABASE_URL not set — running without DB persistence');
    }
  }

  app.listen(PORT, () => {
    console.log(`SO DESIGN Notify server running on port ${PORT}`);
  });
}

start();

module.exports = app;
