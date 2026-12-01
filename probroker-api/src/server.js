require('dotenv').config();
require('./config/secrets').assertSecrets();

const express = require('express');
// Express 4 ignores rejected async handlers, so one failed request would kill the whole process.
// This sends them to the error handler below. It must load before any route is defined.
require('express-async-errors');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');

const { connectDB } = require('./config/db');
const publicRoutes = require('./routes/public.routes');
const authRoutes = require('./routes/auth.routes');
const adminRoutes = require('./routes/admin.routes');
const uploadRoutes = require('./routes/upload.routes');
const sitemapRoutes = require('./routes/sitemap.routes');
const webhookRoutes = require('./routes/webhook.routes');
const { resolveUserSession } = require('./middleware/userAuth');

const app = express();

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000')
  .split(',').map((o) => o.trim()).filter(Boolean);
const siteCors = cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
});

// ---- Inbound webhooks (WEBHOOK_AUTH_KEY) ----
// Mounted before the body limits below because listing batches can be large. Browser callers such
// as the CRM must be listed in CORS_ORIGINS, and every caller still needs the key.
app.use('/api/v1/webhooks', siteCors, express.json({ limit: '50mb' }), webhookRoutes);
// Razorpay calls this server-to-server. The signature covers the exact bytes it sent, so the body
// must stay raw (express.json below would re-encode it).
app.post('/api/v1/subscription/razorpay-webhook', express.raw({ type: 'application/json', limit: '1mb' }), require('./controllers/subscriptionController').razorpayWebhook);

app.use(siteCors);
app.use(cookieParser());
// Bulk imports send large JSON bodies; everything else keeps the smaller limit.
app.use('/api/v1/admin', express.json({ limit: '50mb' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'probroker-api', time: new Date().toISOString() });
});

// Resolves the user_token cookie once per request and drops WebUser sessions that were
// replaced by a login on another device (see middleware/userAuth.js).
app.use('/api/v1', resolveUserSession);

// ---- Public JSON data API (new namespace consumed by the Next.js frontend) ----
app.use('/api/v1', publicRoutes);
app.use('/api/v1', authRoutes);
app.use('/api/v1', uploadRoutes);
app.use('/api/v1/sitemap', sitemapRoutes);

// ---- Admin JSON API (behind JWT auth, consumed by the Next.js admin panel under /admin/...) ----
app.use('/api/v1/admin', adminRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const clientError = err.name === 'ValidationError' || err.name === 'MulterError';
  const status = err.status || (clientError ? 400 : 500);
  if (status >= 500) console.error(err);
  // Server-side failures can carry database details, so those stay in the logs.
  res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
});

// Background work such as bulk imports runs outside any request, so the handler above can't see it.
process.on('unhandledRejection', (err) => {
  console.error('[unhandledRejection]', err);
});

const PORT = process.env.PORT || 8000;

async function start() {
  try {
    await connectDB();
    // One-time index change that makes email optional on website accounts (see WebUser.js).
    await require('./models/WebUser').migrateEmailIndex()
      .catch((e) => console.error('[db] web_users email index migration failed:', e.message));
  } catch (e) {
    console.error('[db] failed to connect to MongoDB. Server will still start, but requests that hit the DB will fail until MONGO_URL/DB_NAME are configured correctly.');
    console.error(e.message);
  }
  app.listen(PORT, () => {
    console.log(`[server] probroker-api listening on port ${PORT}`);
  });
  require('./services/cacheCleanup').startCacheCleanupSchedule();
}

start();

module.exports = app;
