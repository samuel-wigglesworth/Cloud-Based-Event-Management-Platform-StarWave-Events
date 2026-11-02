const express = require('express');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const { initDatabase } = require('./config/database');
const { seedInitialData } = require('./services/seedData');
const apiRoutes = require('./routes/api');
const healthRoutes = require('./routes/health');

const app = express();
const port = process.env.PORT || 8080;

// Trust the ALB/proxy so req.protocol reflects the original scheme (http or https)
app.set('trust proxy', 1);

app.use(cors({
  origin: true,
  credentials: true
}));

// Redirect HTTP → HTTPS when coming directly to the ALB (X-Forwarded-Proto: http)
// CloudFront already enforces HTTPS at the edge (ViewerProtocolPolicy: redirect-to-https)
app.use((req, res, next) => {
  const forwarded = req.headers['x-forwarded-proto'];
  const cfProto = req.headers['cloudfront-forwarded-proto'];
  const via = req.headers['via'] || '';
  const isHealthCheck = req.path === '/health' || req.path === '/api/health';

  // If already HTTPS or coming via CloudFront (which enforces HTTPS), do not redirect
  if (cfProto === 'https' || forwarded === 'https' || via.toLowerCase().includes('cloudfront')) {
    return next();
  }

  if (process.env.NODE_ENV === 'production' && forwarded === 'http' && !isHealthCheck) {
    return res.redirect(301, 'https://' + req.headers.host + req.originalUrl);
  }
  next();
});

// Security headers
app.use((req, res, next) => {
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/health', healthRoutes);
app.use('/api/health', healthRoutes);
app.use('/api', apiRoutes);

app.use(express.static(path.join(__dirname, 'public')));
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

async function main() {
  try {
    await initDatabase();
    await seedInitialData();

    app.listen(port, () => {
      console.log(`Server listening on port ${port}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

main();
