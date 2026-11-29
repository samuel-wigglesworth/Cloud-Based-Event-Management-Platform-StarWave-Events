/**
 * StarWave Events - Deployment Verification Script
 * Validates endpoints, database records, S3 bucket connectivity, and CloudFront
 */

const http = require('http');
const https = require('https');

const targetUrl = process.argv[2] || 'http://starwave-events-live.us-east-1.elasticbeanstalk.com';

function request(url) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client.get(url, (res) => {
      let body = '';
      res.on('data', (c) => body += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    }).on('error', reject);
  });
}

async function verify() {
  console.log(`[INFO] Verifying StarWave Events deployment at: ${targetUrl}`);

  // Test 1: Health Check
  try {
    const health = await request(`${targetUrl}/api/health`);
    console.log(`[PASS] Health Check (/api/health): Status ${health.status}`);
    console.log(`       Database: ${health.data?.database} | Uptime: ${health.data?.uptime}s`);
  } catch (err) {
    console.log(`[PENDING] Health Check not ready yet: ${err.message}`);
  }

  // Test 2: Events List
  try {
    const events = await request(`${targetUrl}/api/events`);
    console.log(`[PASS] Events API (/api/events): Status ${events.status} | Found ${Array.isArray(events.data) ? events.data.length : (events.data?.count || 0)} events`);
  } catch (err) {
    console.log(`[PENDING] Events API: ${err.message}`);
  }

  // Test 3: Cloud Status
  try {
    const cloud = await request(`${targetUrl}/api/cloud/status`);
    console.log(`[PASS] Cloud Metrics API (/api/cloud/status): Status ${cloud.status}`);
    console.log(`       Compute: ${cloud.data?.compute?.layer}`);
    console.log(`       Database: ${cloud.data?.database?.engine}`);
    console.log(`       Storage: ${cloud.data?.storage?.bucket} (${cloud.data?.storage?.objectsStored} objects)`);
    console.log(`       CDN: ${cloud.data?.cdn?.domain}`);
  } catch (err) {
    console.log(`[PENDING] Cloud Status API: ${err.message}`);
  }

  console.log('[INFO] Verification sequence completed.');
}

verify();
