#!/usr/bin/env bash
# Runs Terraform with this account's state bucket: infra/tf.sh plan
set -euo pipefail
cd "$(dirname "$0")"
account=$(aws sts get-caller-identity --query Account --output text | tr -d '\r')
terraform init -input=false -backend-config="bucket=handcast-tfstate-$account" >/dev/null
exec terraform "$@"
