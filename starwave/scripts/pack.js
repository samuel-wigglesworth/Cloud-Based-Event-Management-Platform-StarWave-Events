const tar = require('tar');
const path = require('path');
const fs = require('fs');

const root = path.join(__dirname, '..');
const out = path.join(root, 'starwave-clean.tar.gz');

const include = [
  'server.js',
  'package.json',
  'package-lock.json',
  'config',
  'controllers',
  'routes',
  'services',
  'public',
  '.env.example'
].filter(f => fs.existsSync(path.join(root, f)));

tar.c({ gzip: true, file: out, cwd: root }, include).then(() => {
  console.log('Packed:', out);
}).catch(err => {
  console.error('Pack failed:', err.message);
  process.exit(1);
});
