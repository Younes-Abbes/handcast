#!/bin/bash
# Runs once, on first boot. Output: /var/log/cloud-init-output.log
set -euo pipefail

version=v1.37.4+k3s1 # keep in step with deploy/local.sh
binary_sha256=ad6b0a993104a25431e33689048daa021c446e0dbe084da22ab3efe4cea65107
installer_sha256=ed01f89fd977bf20ac1516bbebf8370bf3ddbaa55dac8aba610956a4c78cc00b

fetch() { # url, sha256, file
  curl -fsSL --retry 5 --retry-all-errors -o "$3" "$1"
  echo "$2  $3" | sha256sum --check
}

# The + in the version must be escaped in URLs.
fetch "https://github.com/k3s-io/k3s/releases/download/${version/+/%2B}/k3s" \
  $binary_sha256 /usr/local/bin/k3s
chmod 755 /usr/local/bin/k3s
fetch "https://raw.githubusercontent.com/k3s-io/k3s/${version/+/%2B}/install.sh" \
  $installer_sha256 /root/install-k3s.sh

mkdir -p /etc/rancher/k3s
cat >/etc/rancher/k3s/config.yaml <<'YAML'
secrets-encryption: true
write-kubeconfig-mode: "0600"
YAML

INSTALL_K3S_SKIP_DOWNLOAD=true INSTALL_K3S_SKIP_SELINUX_RPM=true sh /root/install-k3s.sh
