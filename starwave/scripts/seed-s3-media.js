const https = require('https');
const { uploadToS3 } = require('../services/s3Service');
const { query, initDatabase } = require('../config/database');

function fetchBuffer(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      // Follow redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return resolve(fetchBuffer(res.headers.location));
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP status ${res.statusCode}`));
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    }).on('error', reject);
  });
}

async function seedS3Media() {
  await initDatabase();
  console.log('[INFO] Seeding promotional media assets to Amazon S3...');

  const sampleAssets = [
    {
      eventId: 1,
      title: 'Global Tech Summit 2026 Official Keynote Banner',
      url: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
      key: 'events/1/tech_summit_keynote_banner.jpg',
      contentType: 'image/jpeg'
    },
    {
      eventId: 2,
      title: 'PulseWave Electronic Music Fest Stage Visual Poster',
      url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
      key: 'events/2/pulsewave_stage_visuals.jpg',
      contentType: 'image/jpeg'
    },
    {
      eventId: 3,
      title: 'CloudScale DevOps World Architecture Diagram Banner',
      url: 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80',
      key: 'events/3/cloudscale_architecture_banner.jpg',
      contentType: 'image/jpeg'
    }
  ];

  for (const asset of sampleAssets) {
    try {
      console.log(`[INFO] Downloading and uploading to S3: ${asset.key}...`);
      const buffer = await fetchBuffer(asset.url);
      const s3Res = await uploadToS3(asset.key, buffer, asset.contentType);

      await query(
        `INSERT INTO media_assets (event_id, title, file_type, s3_key, s3_url, cdn_url, file_size)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [asset.eventId, asset.title, asset.contentType, asset.key, s3Res.s3Url, s3Res.cdnUrl, buffer.length]
      );
      console.log(`[SUCCESS] Stored asset ${asset.key} (${buffer.length} bytes) in Amazon S3.`);
    } catch (err) {
      console.warn(`[WARN] Failed to upload asset ${asset.key}:`, err.message);
    }
  }

  console.log('[INFO] S3 media seeding completed.');
  process.exit(0);
}

seedS3Media();
