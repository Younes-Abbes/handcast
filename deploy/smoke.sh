#!/usr/bin/env bash
# Checks the local cluster end to end, including a rollout and a revoked model.
# Local only: it overwrites the rollout table.
set -euo pipefail

k() { kubectl --context k3d-handcast -n handcast "$@"; }
sql() { k exec -i postgres-0 -- psql -qtA -v ON_ERROR_STOP=1 -U handcast -d handcast; }
api=http://localhost:8080
session() { curl -fsS --retry 5 --retry-all-errors --max-time 5 -X POST $api/v1/sessions; }
check() { # name, expected, actual
  if [ "$2" = "$3" ]; then echo "ok    $1"; else
    echo "FAIL  $1: expected '$2', got '$3'"
    exit 1
  fi
}

sql <<<"UPDATE rollout SET champion_version=NULL, challenger_version=NULL, challenger_percent=0; DELETE FROM models;"
check "no release: bundled model" '{"model":null}' "$(session)"

sql <<SQL
INSERT INTO models (version, url, sha256) VALUES
  ('smoke-1', 'https://example.test/1.onnx', repeat('a', 64)),
  ('smoke-2', 'https://example.test/2.onnx', repeat('b', 64));
UPDATE rollout SET champion_version='smoke-1', challenger_version='smoke-2', challenger_percent=50;
SQL
seen=$(for _ in $(seq 40); do session | grep -o 'smoke-[12]'; done | sort -u | tr '\n' ' ')
check "50% rollout: both models served" "smoke-1 smoke-2 " "$seen"

sql <<<"UPDATE models SET revoked=true WHERE version='smoke-2';"
check "revoked: open sessions are told" '{"version":"smoke-2","revoked":true}' \
  "$(curl -fsS $api/v1/models/smoke-2)"
seen=$(for _ in $(seq 20); do session | grep -o 'smoke-[12]'; done | sort -u | tr '\n' ' ')
check "revoked: new sessions get the champion" "smoke-1 " "$seen"

check "metrics are not public" 404 "$(curl -s -o /dev/null -w '%{http_code}' $api/metrics)"

image=$(k get deployment api -o jsonpath='{.spec.template.spec.containers[0].image}')
# Look the name up first, so a DNS problem fails the check instead of passing as "blocked".
probe='
import socket
address = socket.gethostbyname("postgres")
try:
    socket.create_connection((address, 5432), 3)
    print("open")
except OSError:
    print("blocked")'
pod=probe-$RANDOM
trap 'k delete pod "$pod" --ignore-not-found --wait=false >/dev/null' EXIT
k run "$pod" --image="$image" --image-pull-policy=Never --restart=Never --command -- \
  python -c "$probe" >/dev/null
k wait "pod/$pod" --for=jsonpath='{.status.phase}'=Succeeded --timeout=30s >/dev/null
check "other pods cannot reach the database" blocked "$(k logs "$pod")"
outside=$(k exec deploy/api -c api -- python -c "${probe//\(address, 5432)/(\"1.1.1.1\", 443)}")
check "the api cannot reach the internet" blocked "$outside"

sql <<<"UPDATE rollout SET champion_version=NULL, challenger_version=NULL, challenger_percent=0; DELETE FROM models;"
