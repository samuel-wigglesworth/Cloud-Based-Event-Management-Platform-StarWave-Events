const { PutObjectCommand, ListObjectsV2Command } = require('@aws-sdk/client-s3');
const { s3Client, bucketName, region, resolveMediaUrl } = require('../config/aws');

async function uploadToS3(key, buffer, contentType) {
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
    return { count: 0, totalBytes: 0, items: [] };
  }
}

module.exports = {
  uploadToS3,
  listBucketObjects
};
