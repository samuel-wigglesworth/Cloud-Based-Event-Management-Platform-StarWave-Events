const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const express = require('express');
const dotenv = require('dotenv');

dotenv.config();

const { initDatabase } = require('./config/database');
const { seedInitialData } = require('./services/seedData');
const apiRoutes = require('./routes/api');
const healthRoutes = require('./routes/health');

const app = express();
const port = parseInt(process.env.PORT || '8080', 10);
const httpsPort = parseInt(process.env.HTTPS_PORT || '443', 10);
const httpPort = parseInt(process.env.HTTP_PORT || '80', 10);

app.set('trust proxy', 1);

// Permissive CORS middleware for cross-origin local and domain access
app.use((req, res, next) => {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD');
  res.setHeader('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, Cache-Control, Pragma');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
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

// Core routes
app.use('/health', healthRoutes);
app.use('/api/health', healthRoutes);
app.use('/api', apiRoutes);

// Static assets and fallback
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

    // 1. Primary app server (port 8080)
    app.listen(port, () => {
      console.log(`StarWave Events HTTP server listening on port ${port}`);
    });

    // 2. HTTPS server on port 443 with CloudFront SSL certificate
    const sslKeyPath = path.join(__dirname, 'ssl', 'server.key');
    const sslCrtPath = path.join(__dirname, 'ssl', 'server.crt');

    if (fs.existsSync(sslKeyPath) && fs.existsSync(sslCrtPath)) {
      try {
        const sslOptions = {
          key: fs.readFileSync(sslKeyPath),
          cert: fs.readFileSync(sslCrtPath)
        };

        const httpsServer = https.createServer(sslOptions, app);
        httpsServer.on('error', (err) => {
          if (err.code === 'EACCES' || err.code === 'EADDRINUSE') {
            console.log(`Port ${httpsPort} not bound (${err.code}). Run as Administrator or use port ${port}.`);
          } else {
            console.warn(`HTTPS server notice: ${err.message}`);
          }
        });

        httpsServer.listen(httpsPort, () => {
          console.log(`StarWave Events HTTPS server active on port ${httpsPort} (https://d30nf10rxw3cm5.cloudfront.net/)`);
        });
      } catch (sslErr) {
        console.warn('SSL initialization skipped:', sslErr.message);
      }
    }

    // Port 80 is intentionally left free for the CMS gateway so both
    // projects can run simultaneously. StarWave is served via HTTPS (443)
    // and the app server (8080).

  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

main();
