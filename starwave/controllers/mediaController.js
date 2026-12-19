const multer = require('multer');
const path = require('path');
const { query } = require('../config/database');
const { uploadToS3, listBucketObjects } = require('../services/s3Service');
const { bucketName, region, cloudfrontDomain } = require('../config/aws');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }
});

async function uploadMedia(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    const { event_id, title } = req.body;
    const ext = path.extname(req.file.originalname);
    const cleanBase = path.basename(req.file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const s3Key = `events/${event_id || 'general'}/${cleanBase}_${Date.now()}${ext}`;

    const s3Result = await uploadToS3(s3Key, req.file.buffer, req.file.mimetype);

    const dbResult = await query(
      `INSERT INTO media_assets (event_id, title, file_type, s3_key, s3_url, cdn_url, file_size)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        event_id || null,
        title || req.file.originalname,
        req.file.mimetype,
        s3Key,
        s3Result.url,
        s3Result.url,
        req.file.size
      ]
    );

    if (event_id && req.file.mimetype.startsWith('image/')) {
      await query(
        `UPDATE events SET poster_url = ? WHERE id = ? AND (poster_url IS NULL OR poster_url = '')`,
        [s3Result.url, event_id]
      );
    }

    res.status(201).json({
      id: dbResult.insertId,
      title: title || req.file.originalname,
      s3Key,
      url: s3Result.url,
      size: req.file.size
    });
  } catch (err) {
    console.error('Media upload failed:', err);
    res.status(500).json({ error: err.message });
  }
}

async function getMediaAssets(req, res) {
  try {
    const { event_id } = req.query;
    let sql = 'SELECT * FROM media_assets';
    const params = [];
    if (event_id) {
      sql += ' WHERE event_id = ?';
      params.push(event_id);
    }
    sql += ' ORDER BY uploaded_at DESC';

    const assets = await query(sql, params);
    res.json(assets);
  } catch (err) {
    console.error('Failed to fetch media assets:', err);
    res.status(500).json({ error: err.message });
  }
}

async function getS3Stats(req, res) {
  try {
    const stats = await listBucketObjects('events/');
    res.json({
      bucket: bucketName,
      region,
      cloudfrontDomain: cloudfrontDomain || null,
      ...stats
    });
  } catch (err) {
    console.error('Failed to fetch S3 stats:', err);
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  upload,
  uploadMedia,
  getMediaAssets,
  getS3Stats
};
