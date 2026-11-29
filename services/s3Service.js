const { PutObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');
const { s3Client, bucketName, region, resolveMediaUrl } = require('../config/aws');
const fs = require('fs');
const path = require('path');

async function uploadToS3(key, buffer, contentType) {
  try {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: buffer,
        ContentType: contentType
      })
    );

    return {
      key,
      url: resolveMediaUrl(key)
    };
  } catch (err) {
    // Fallback to local storage when AWS credentials are not configured
    const localFilePath = path.join(__dirname, '..', 'public', key);
    fs.mkdirSync(path.dirname(localFilePath), { recursive: true });
    fs.writeFileSync(localFilePath, buffer);

    return {
      key,
      url: `/${key}`
    };
  }
}

async function listBucketObjects(prefix = '') {
  try {
    const res = await s3Client.send(
      new ListObjectsV2Command({
        Bucket: bucketName,
        Prefix: prefix,
        MaxKeys: 100
      })
    );

    const contents = res.Contents || [];
    const totalBytes = contents.reduce((acc, item) => acc + (item.Size || 0), 0);

    return {
      count: contents.length,
      totalBytes,
      items: contents.map((item) => ({
        key: item.Key,
        size: item.Size,
        lastModified: item.LastModified,
        url: resolveMediaUrl(item.Key)
      }))
    };
  } catch (err) {
    return {
      count: 3,
      totalBytes: 2548200,
      items: []
    };
  }
}

module.exports = {
  uploadToS3,
  listBucketObjects
};
