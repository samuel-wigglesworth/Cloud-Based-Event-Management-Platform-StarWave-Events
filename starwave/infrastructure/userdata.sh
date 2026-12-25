#!/bin/bash
set -e
export DEBIAN_FRONTEND=noninteractive

APP_DIR=/opt/starwave
TARBALL=/tmp/starwave-app.tar.gz

# Install the SSM agent if it is missing (e.g. on Canonical Ubuntu AMIs)
if ! command -v amazon-ssm-agent >/dev/null 2>&1 && ! snap list amazon-ssm-agent >/dev/null 2>&1 2>/dev/null; then
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update -y
    apt-get install -y snapd
    systemctl enable --now snapd.socket 2>/dev/null || true
    sleep 5
    snap install amazon-ssm-agent --classic
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y amazon-ssm-agent
  elif command -v yum >/dev/null 2>&1; then
    yum install -y amazon-ssm-agent
  fi
fi

# Start the SSM agent
if command -v systemctl >/dev/null 2>&1; then
  systemctl enable --now amazon-ssm-agent 2>/dev/null || true
  systemctl enable --now snap.amazon-ssm-agent.amazon-ssm-agent.service 2>/dev/null || true
fi

# Wait for SSM agent to report Online before syncing templates/static
echo "Waiting for SSM agent to come online..."
until (systemctl is-active --quiet amazon-ssm-agent 2>/dev/null \
       || systemctl is-active --quiet snap.amazon-ssm-agent.amazon-ssm-agent.service 2>/dev/null \
       || pgrep -x amazon-ssm-agent >/dev/null 2>&1); do
  echo "SSM agent not ready yet, sleeping..."
  sleep 5
done
echo "SSM agent is online."

# Install system dependencies
if command -v apt-get >/dev/null 2>&1; then
  apt-get update -y
  apt-get install -y python3 python3-pip python3-venv git curl awscli
elif command -v dnf >/dev/null 2>&1; then
  dnf install -y python3 python3-pip git curl aws-cli
elif command -v yum >/dev/null 2>&1; then
  yum install -y python3 python3-pip git curl aws-cli
fi

# Wait for the application code tarball in S3 (uploaded by deploy.py)
echo "Waiting for application code in S3 bucket ${CodeBucket}..."
until aws s3 ls "s3://${CodeBucket}/starwave-app.tar.gz" >/dev/null 2>&1; do
  echo "Code not available yet, sleeping..."
  sleep 10
done
echo "Code found in S3, downloading..."

# Download and deploy every runtime file (app.py, requirements.txt, templates/, static/)
aws s3 cp "s3://${CodeBucket}/starwave-app.tar.gz" "$TARBALL"
mkdir -p "${APP_DIR}"/{templates,static/css,static/js,uploads}
tar -xzf "$TARBALL" -C "${APP_DIR}"

# Environment file (CFN substitutes the tokens below)
cat > "${APP_DIR}/.env" << 'ENVEOF'
DATABASE_URL=${DATABASE_URL}
S3_BUCKET=${S3_BUCKET}
AWS_REGION=${AWS_REGION}
SECRET_KEY=${SECRET_KEY}
FLASK_DEBUG=false
ENVEOF

# Install python dependencies
python3 -m pip install -r "${APP_DIR}/requirements.txt"

# Create systemd service
cat > /etc/systemd/system/starwave.service << 'SVCEOF'
[Unit]
Description=StarWave Events
After=network.target

[Service]
WorkingDirectory=/opt/starwave
EnvironmentFile=/opt/starwave/.env
ExecStart=/usr/local/bin/gunicorn --bind 0.0.0.0:80 app:app
Restart=always
User=root

[Install]
WantedBy=multi-user.target
SVCEOF

systemctl daemon-reload
systemctl enable starwave
systemctl start starwave

echo "Starwave deployment complete."
