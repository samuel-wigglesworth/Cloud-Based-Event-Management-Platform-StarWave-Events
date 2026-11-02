const { S3Client } = require('@aws-sdk/client-s3');
const dotenv = require('dotenv');

dotenv.config();

const region = process.env.AWS_REGION || 'us-east-1';
const bucketName = process.env.S3_BUCKET_NAME || 'starwave-events-media-850287344536';
const cloudfrontDomain = process.env.CLOUDFRONT_DOMAIN || '';

const s3Client = new S3Client({ region });

function resolveMediaUrl(s3Key) {
  if (!s3Key) return '';
  if (s3Key.startsWith('http://') || s3Key.startsWith('https://')) {
    return s3Key;
  }
  if (cloudfrontDomain) {
    const clean = cloudfrontDomain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    return `https://${clean}/${s3Key}`;
  }
  return `https://${bucketName}.s3.${region}.amazonaws.com/${s3Key}`;
}

module.exports = {
  s3Client,
  region,
  bucketName,
  cloudfrontDomain,
  resolveMediaUrl
};
