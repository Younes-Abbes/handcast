#!/usr/bin/env bash
# Controls the AWS server: infra/server.sh start | stop | status | shell
set -euo pipefail
export AWS_PAGER="" AWS_REGION=eu-north-1

id=$(aws ec2 describe-instances --output text \
  --filters Name=tag:project,Values=handcast Name=instance-state-name,Values=pending,running,stopping,stopped \
  --query 'Reservations[].Instances[].InstanceId' | tr -d '\r')
[ -n "$id" ] || { echo "No Handcast server exists." >&2; exit 1; }

case "${1:-status}" in
  start)
    aws ec2 start-instances --instance-ids "$id" >/dev/null
    aws ec2 wait instance-running --instance-ids "$id"
    echo "Running, about \$0.10 an hour. It stops by itself at 01:00."
    ;;
  stop)
    aws ec2 stop-instances --instance-ids "$id" >/dev/null
    aws ec2 wait instance-stopped --instance-ids "$id"
    echo "Stopped. The disk and address still cost about \$6 a month."
    ;;
  status)
    aws ec2 describe-instances --instance-ids "$id" --output text \
      --query 'Reservations[].Instances[].[State.Name,PublicIpAddress,LaunchTime]'
    ;;
  shell) exec aws ssm start-session --target "$id" ;;
  *) echo "Usage: $0 start | stop | status | shell" >&2; exit 2 ;;
esac
