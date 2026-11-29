const express = require('express');
const router = express.Router();
const { getDbType } = require('../config/database');

router.get('/', (req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.floor(process.uptime()),
    database: getDbType()
  });
});

module.exports = router;
