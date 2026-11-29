# StarWave Events - Elastic Beanstalk Deployment Script (PowerShell)
# Usage: .\scripts\deploy-eb.ps1 -VersionLabel v1.0.2

param(
  [string]$VersionLabel = "v" + (Get-Date -Format "yyyyMMdd-HHmmss"),
  [string]$ApplicationName = "starwave-events",
  [string]$EnvironmentName = "starwave-events-live",
  [string]$BucketName = "starwave-events-media-850287344536",
  [string]$Region = "us-east-1"
)

Write-Host "[INFO] Starting deployment of StarWave Events to AWS Elastic Beanstalk..."
Write-Host "[INFO] Version Label: $VersionLabel"
Write-Host "[INFO] Application: $ApplicationName | Environment: $EnvironmentName"

# 1. Package Application
$zipFile = "starwave-$VersionLabel.zip"
Write-Host "[INFO] Packaging application into $zipFile..."
Compress-Archive -Path package.json, package-lock.json, Procfile, server.js, config, controllers, routes, services, public, .ebextensions -DestinationPath $zipFile -Force

# 2. Upload to S3
$s3Key = "deployments/$zipFile"
Write-Host "[INFO] Uploading bundle to s3://$BucketName/$s3Key..."
aws s3 cp $zipFile "s3://$BucketName/$s3Key" --region $Region

# 3. Create Application Version
Write-Host "[INFO] Registering application version in Elastic Beanstalk..."
aws elasticbeanstalk create-application-version `
  --application-name $ApplicationName `
  --version-label $VersionLabel `
  --source-bundle S3Bucket="$BucketName",S3Key="$s3Key" `
  --region $Region

# 4. Update Environment
Write-Host "[INFO] Updating environment $EnvironmentName with version $VersionLabel..."
aws elasticbeanstalk update-environment `
  --environment-name $EnvironmentName `
  --version-label $VersionLabel `
  --region $Region

# 5. Clean up local zip
Remove-Item -Path $zipFile -Force

Write-Host "[SUCCESS] Deployment initiated successfully."
Write-Host "[INFO] Monitor progress using: aws elasticbeanstalk describe-events --environment-name $EnvironmentName --region $Region"
