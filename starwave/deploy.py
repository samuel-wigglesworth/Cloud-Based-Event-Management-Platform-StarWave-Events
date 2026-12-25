#!/usr/bin/env python3
"""StarWave Events deployment orchestrator.

Scans runtime files, checks AWS credentials and SCP/org policies, verifies the
AMI exists in the target region, deploys the CloudFormation stack, then tests
/health, /login, and a direct DB query after deployment.
"""

import argparse
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
TEMPLATE = ROOT / "infrastructure" / "cloudformation.yaml"
RUNTIME_FILES = ROOT / "runtime_files.txt"

DEFAULT_REGION = "us-east-1"
DEFAULT_STACK = "starwave-events"
DEFAULT_AMI = "ami-0c55b159cbfafe1f0"  # Amazon Linux 2, us-east-1 (placeholder)
DEFAULT_DB_CLASS = "db.t3.micro"


def log(msg):
    print("[starwave] {}".format(msg), flush=True)


def run(cmd, check=True):
    log(" ".join(cmd) if isinstance(cmd, list) else str(cmd))
    return subprocess.run(cmd, check=check, text=True,
                          capture_output=True)


# ---------------------------------------------------------------------------
# 1. Scan project tree and list all runtime files
# ---------------------------------------------------------------------------
def scan_runtime_files():
    """List every runtime file under templates/ and static/ plus app.py and
    requirements.txt. Writes runtime_files.txt."""
    runtime = []
    for pattern in ["app.py", "requirements.txt", "templates/**/*", "static/**/*"]:
        for path in ROOT.glob(pattern):
            if path.is_file():
                runtime.append(str(path.relative_to(ROOT)))
    runtime = sorted(set(runtime))
    RUNTIME_FILES.write_text("\n".join(runtime) + "\n")
    log("Runtime files scanned: {}".format(len(runtime)))
    for f in runtime:
        log("  - {}".format(f))
    return runtime


# ---------------------------------------------------------------------------
# 2. Prerequisites: AWS CLI, credentials, region
# ---------------------------------------------------------------------------
def check_aws_cli():
    try:
        run(["aws", "--version"])
    except (FileNotFoundError, subprocess.CalledProcessError):
        log("ERROR: AWS CLI is not installed or not on PATH.")
        sys.exit(1)


def check_credentials(region):
    try:
        out = run(["aws", "sts", "get-caller-identity", "--region", region])
        ident = json.loads(out.stdout)
        log("Authenticated as: {} (account {})".format(ident.get("Arn"), ident.get("Account")))
    except Exception as exc:
        log("ERROR: AWS credentials not configured: {}".format(exc))
        sys.exit(1)


# ---------------------------------------------------------------------------
# 3. SCP / org policy check (best-effort)
# ---------------------------------------------------------------------------
def check_org_policies():
    """Attempt to inspect attached service control policies. Non-fatal if the
    account is not part of an AWS Organization."""
    try:
        out = run(["aws", "organizations", "describe-organization"], check=False)
        if out.returncode != 0:
            log("Not in an AWS Organization (or Organizations API unavailable); skipping SCP check.")
            return []
        org = json.loads(out.stdout)
        root_id = org["Organization"]["MasterAccountId"]
        log("Organization detected: {}".format(org["Organization"].get("Name", root_id)))
        policies = []
        paginator = None
        out = run(["aws", "organizations", "list-policies",
                   "--filter", "SERVICE_CONTROL_POLICY"], check=False)
        if out.returncode == 0:
            data = json.loads(out.stdout)
            policies = data.get("Policies", [])
        log("Found {} SCP policy/ies.".format(len(policies)))
        for p in policies:
            log("  - {} ({})".format(p.get("Name"), p.get("Id")))
        return policies
    except FileNotFoundError:
        log("AWS CLI not available for org check; skipping.")
        return []
    except Exception as exc:
        log("Org policy check could not complete: {}".format(exc))
        return []


# ---------------------------------------------------------------------------
# 4. Verify AMI exists in target region
# ---------------------------------------------------------------------------
def verify_ami(region, ami_id):
    try:
        out = run(["aws", "ec2", "describe-images",
                   "--region", region, "--image-ids", ami_id], check=False)
        if out.returncode != 0:
            log("ERROR: AMI {} not found in region {}".format(ami_id, region))
            log(out.stderr.strip())
            sys.exit(1)
        images = json.loads(out.stdout).get("Images", [])
        if not images:
            log("ERROR: AMI {} does not exist in region {}".format(ami_id, region))
            sys.exit(1)
        img = images[0]
        log("AMI verified in {}: {} ({})".format(region, ami_id, img.get("Name", "n/a")))
    except SystemExit:
        raise
    except Exception as exc:
        log("ERROR: could not verify AMI: {}".format(exc))
        sys.exit(1)


# ---------------------------------------------------------------------------
# 5. Deploy CloudFormation stack
# ---------------------------------------------------------------------------
def stack_exists(cfn, stack_name):
    try:
        cfn.describe_stacks(StackName=stack_name)
        return True
    except cfn.exceptions.ClientError:
        return False


def deploy_stack(region, stack_name, params):
    import boto3
    from botocore.exceptions import ClientError

    cfn = boto3.client("cloudformation", region_name=region)

    template_body = TEMPLATE.read_text()

    param_list = [{"ParameterKey": k, "ParameterValue": v,
                   "UsePreviousValue": False} for k, v in params.items()]

    if stack_exists(cfn, stack_name):
        log("Updating existing stack: {}".format(stack_name))
        try:
            cfn.update_stack(StackName=stack_name, TemplateBody=template_body,
                             Parameters=param_list,
                             Capabilities=["CAPABILITY_IAM"])
        except ClientError as exc:
            if "No updates are to be performed" in str(exc):
                log("No changes to deploy.")
            else:
                raise
        waiter = cfn.get_waiter("stack_update_complete")
    else:
        log("Creating stack: {}".format(stack_name))
        cfn.create_stack(StackName=stack_name, TemplateBody=template_body,
                         Parameters=param_list,
                         Capabilities=["CAPABILITY_IAM"],
                         EnableTerminationProtection=False)
        waiter = cfn.get_waiter("stack_create_complete")

    log("Waiting for stack to reach COMPLETE (this may take several minutes)...")
    waiter.wait(StackName=stack_name, WaiterConfig={"Delay": 30, "MaxAttempts": 60})

    stacks = cfn.describe_stacks(StackName=stack_name)["Stacks"]
    stack = stacks[0]
    log("Stack status: {}".format(stack["StackStatus"]))
    outputs = {o["OutputKey"]: o["OutputValue"] for o in stack.get("Outputs", [])}
    return outputs


# ---------------------------------------------------------------------------
# 6. Post-deploy tests: /health, /login, DB query
# ---------------------------------------------------------------------------
def http_get(url, timeout=20):
    req = urllib.request.Request(url, headers={"User-Agent": "starwave-deploy/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, resp.read().decode("utf-8", "replace")


def test_health(web_url, retries=40, delay=20):
    url = web_url.rstrip("/") + "/health"
    last_err = None
    for attempt in range(1, retries + 1):
        try:
            status, body = http_get(url)
            data = json.loads(body)
            if status == 200 and data.get("status") == "ok":
                log("/health -> HTTP {} database={}".format(status, data.get("database")))
                return True
            last_err = "unexpected body: {}".format(body[:200])
        except Exception as exc:
            last_err = exc
        log("/health attempt {} failed: {} (retrying in {}s)".format(attempt, last_err, delay))
        time.sleep(delay)
    log("ERROR: /health did not become healthy after {} retries".format(retries))
    return False


def test_login(web_url):
    url = web_url.rstrip("/") + "/login"
    try:
        status, body = http_get(url)
        if status == 200 and ("Sign In" in body or "Sign in" in body or "username" in body.lower()):
            log("/login -> HTTP {} OK".format(status))
            return True
        log("/login -> HTTP {} (body snippet: {})".format(status, body[:120]))
        return False
    except Exception as exc:
        log("ERROR: /login request failed: {}".format(exc))
        return False


def test_db_query(db_endpoint, db_username, db_password, db_name="starwave"):
    try:
        import pymysql
    except ImportError:
        log("pymysql not installed; attempting install...")
        run([sys.executable, "-m", "pip", "install", "pymysql"], check=False)
        import pymysql

    try:
        conn = pymysql.connect(host=db_endpoint, user=db_username,
                               password=db_password, database=db_name,
                               connect_timeout=10)
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM events")
            count = cur.fetchone()[0]
        conn.close()
        log("DB query -> SELECT COUNT(*) FROM events = {}".format(count))
        return True
    except Exception as exc:
        log("ERROR: direct DB query failed: {}".format(exc))
        return False


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    parser = argparse.ArgumentParser(description="Deploy StarWave Events to AWS")
    parser.add_argument("--region", default=os.environ.get("AWS_DEFAULT_REGION", DEFAULT_REGION))
    parser.add_argument("--stack-name", default=DEFAULT_STACK)
    parser.add_argument("--ami-id", default=DEFAULT_AMI,
                        help="AMI ID (must exist in target region)")
    parser.add_argument("--instance-type", default="t3.micro")
    parser.add_argument("--db-instance-class", default=DEFAULT_DB_CLASS)
    parser.add_argument("--db-allocated-storage", type=int, default=20)
    parser.add_argument("--db-username", required=True)
    parser.add_argument("--db-password", required=True)
    parser.add_argument("--secret-key", default="starwave-dev-secret-key")
    parser.add_argument("--key-name", default="")
    parser.add_argument("--ssh-location", default="0.0.0.0/0")
    args = parser.parse_args()

    log("Region: {}".format(args.region))
    log("Stack: {}".format(args.stack_name))

    # 1. Scan runtime files
    scan_runtime_files()

    # 2. Prerequisites
    check_aws_cli()
    check_credentials(args.region)

    # 3. SCP / org policy check
    check_org_policies()

    # 4. Verify AMI
    verify_ami(args.region, args.ami_id)

    # 5. Deploy
    params = {
        "InstanceType": args.instance_type,
        "AmiId": args.ami_id,
        "KeyName": args.key_name,
        "DBInstanceClass": args.db_instance_class,
        "DBAllocatedStorage": str(args.db_allocated_storage),
        "DBUsername": args.db_username,
        "DBUserPassword": args.db_password,
        "SecretKey": args.secret_key,
        "SshLocation": args.ssh_location,
    }
    outputs = deploy_stack(args.region, args.stack_name, params)

    web_url = outputs.get("WebURL")
    db_endpoint = outputs.get("DatabaseEndpoint")
    bucket = outputs.get("MediaBucketName")
    cf_domain = outputs.get("CloudFrontDomain")

    log("WebURL: {}".format(web_url))
    log("MediaBucket: {}".format(bucket))
    log("CloudFront domain: {}".format(cf_domain))
    log("DatabaseEndpoint: {}".format(db_endpoint))

    # Upload the runtime-files tarball to the code bucket so the EC2 instance can pull it
    code_bucket = outputs.get("CodeBucketName")
    if code_bucket:
        import tarfile, tempfile, os as _os
        import boto3 as _boto3
        tar_path = _os.path.join(tempfile.gettempdir(), "starwave-app.tar.gz")
        with tarfile.open(tar_path, "w:gz") as tar:
            for f in ["app.py", "requirements.txt"]:
                if _os.path.exists(f):
                    tar.add(f, arcname=f)
            for d in ["templates", "static"]:
                if _os.path.exists(d):
                    for root, _, files in _os.walk(d):
                        for fn in files:
                            full = _os.path.join(root, fn)
                            tar.add(full, arcname=full)
        _boto3.client("s3", region_name=args.region).upload_file(
            tar_path, code_bucket, "starwave-app.tar.gz")
        log("Uploaded runtime-files tarball to s3://{}/starwave-app.tar.gz".format(code_bucket))
        _os.remove(tar_path)
    else:
        log("WARNING: no CodeBucketName output; skipping tarball upload.")

    # 6. Post-deploy tests
    ok = True
    if web_url:
        ok &= test_health(web_url)
        ok &= test_login(web_url)
    if db_endpoint:
        ok &= test_db_query(db_endpoint, args.db_username, args.db_password)
    else:
        log("WARNING: no DatabaseEndpoint output; skipping direct DB query.")

    if ok:
        log("All post-deploy tests PASSED.")
    else:
        log("One or more post-deploy tests FAILED.")
        sys.exit(1)


if __name__ == "__main__":
    main()
