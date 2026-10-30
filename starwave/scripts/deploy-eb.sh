#!/usr/bin/env bash
# StarWave Events - Elastic Beanstalk Deployment Script (Bash)
# Usage: ./scripts/deploy-eb.sh [version_label]

set -euo pipefail

VERSION_LABEL="${1:-v$(date +%Y%m%d-%H%M%S)}"
APPLICATION_NAME="starwave-events"
ENVIRONMENT_NAME="starwave-events-live"
BUCKET_NAME="starwave-events-media-850287344536"
REGION="us-east-1"
ZIP_FILE="starwave-${VERSION_LABEL}.zip"

echo "[INFO] Starting deployment of StarWave Events to AWS Elastic Beanstalk..."
echo "[INFO] Version: ${VERSION_LABEL}"
echo "[INFO] Target: ${ENVIRONMENT_NAME} in ${REGION}"

# 1. Package source
echo "[INFO] Creating deployment archive: ${ZIP_FILE}..."
zip -r "${ZIP_FILE}" package.json package-lock.json Procfile server.js config controllers routes services public .ebextensions -x "node_modules/*" "*.git*" "*.env" "starwave.db"

# 2. Upload to S3
echo "[INFO] Uploading bundle to Amazon S3..."
aws s3 cp "${ZIP_FILE}" "s3://${BUCKET_NAME}/deployments/${ZIP_FILE}" --region "${REGION}"

# 3. Create Beanstalk Application Version
echo "[INFO] Creating Elastic Beanstalk Application Version..."
aws elasticbeanstalk create-application-version \
  --application-name "${APPLICATION_NAME}" \
  --version-label "${VERSION_LABEL}" \
  --source-bundle S3Bucket="${BUCKET_NAME}",S3Key="deployments/${ZIP_FILE}" \
  --region "${REGION}"

# 4. Update Environment
echo "[INFO] Updating Elastic Beanstalk Environment..."
aws elasticbeanstalk update-environment \
  --environment-name "${ENVIRONMENT_NAME}" \
  --version-label "${VERSION_LABEL}" \
  --region "${REGION}"

# 5. Clean up local bundle
rm -f "${ZIP_FILE}"

echo "[SUCCESS] Deployment completed successfully."
