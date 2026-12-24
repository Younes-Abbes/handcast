#!/usr/bin/env bash
# Runs the backend on a local cluster at http://localhost:8080.
#   deploy/local.sh        create or update
#   deploy/local.sh down   delete the cluster and its data
set -euo pipefail
cd "$(dirname "$0")/.."

cluster=handcast
# Always name the context, so this can never touch another cluster.
context=k3d-$cluster

if [ "${1:-up}" = down ]; then
  exec k3d cluster delete $cluster
fi

if ! k3d cluster get $cluster >/dev/null 2>&1; then
  k3d cluster create $cluster --image rancher/k3s:v1.37.4-k3s1 \
    --port 127.0.0.1:8080:80@loadbalancer --wait --timeout 180s
fi

# A new tag per build, so pods always restart on the new image.
tag=local-$(date +%s)
docker build -q -t "handcast-api:$tag" services/api
k3d image import -c $cluster "handcast-api:$tag"

kubectl --context $context create namespace handcast --dry-run=client -o yaml |
  kubectl --context $context apply -f -
if ! kubectl --context $context -n handcast get secret handcast-db >/dev/null 2>&1; then
  password=$(openssl rand -hex 24)
  kubectl --context $context -n handcast create secret generic handcast-db \
    --from-literal=password="$password" \
    --from-literal=url="postgresql+psycopg://handcast:$password@postgres:5432/handcast"
fi

helm --kube-context $context -n handcast upgrade --install handcast deploy/charts/handcast \
  --set api.image.tag="$tag" --wait --timeout 4m
echo "Ready: http://localhost:8080/docs"
