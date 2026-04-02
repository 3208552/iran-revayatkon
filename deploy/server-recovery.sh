#!/usr/bin/env bash
set -euo pipefail

echo "== Revayatbot server recovery =="
echo "time: $(date -Is)"

if command -v apt-get >/dev/null 2>&1; then
  sudo apt-get update || true
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y \
    openssh-server \
    nginx \
    iptables \
    iproute2 \
    curl || true
fi

if command -v systemctl >/dev/null 2>&1; then
  sudo systemctl daemon-reload || true
fi

if [[ -d /etc/ssh/sshd_config.d ]]; then
  sudo tee /etc/ssh/sshd_config.d/99-revayat-recovery.conf >/dev/null <<'EOF'
Port 22
ListenAddress 0.0.0.0
PasswordAuthentication yes
KbdInteractiveAuthentication yes
PubkeyAuthentication yes
UsePAM yes
PermitRootLogin yes
EOF
fi

if command -v ufw >/dev/null 2>&1; then
  sudo ufw allow 22/tcp || true
  sudo ufw allow 80/tcp || true
  sudo ufw allow 443/tcp || true
fi

if command -v firewall-cmd >/dev/null 2>&1; then
  sudo firewall-cmd --permanent --add-service=ssh || true
  sudo firewall-cmd --permanent --add-service=http || true
  sudo firewall-cmd --permanent --add-service=https || true
  sudo firewall-cmd --reload || true
fi

sudo iptables -C INPUT -p tcp --dport 22 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT -p tcp --dport 22 -j ACCEPT
sudo iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT -p tcp --dport 80 -j ACCEPT
sudo iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || sudo iptables -I INPUT -p tcp --dport 443 -j ACCEPT

if command -v systemctl >/dev/null 2>&1; then
  sudo systemctl disable ssh.socket >/dev/null 2>&1 || true
  sudo systemctl disable sshd.socket >/dev/null 2>&1 || true
  sudo systemctl enable ssh || sudo systemctl enable sshd || true
  sudo systemctl restart ssh || sudo systemctl restart sshd || true
  sudo systemctl restart nginx || true
fi

echo
echo "== network interfaces =="
ip -brief addr || true

echo
echo "== listening tcp ports =="
sudo ss -lntp || true

echo
echo "== ssh service status =="
sudo systemctl status ssh --no-pager || sudo systemctl status sshd --no-pager || true

echo
echo "== firewall summary =="
sudo iptables -S || true
sudo ufw status || true

echo
echo "Recovery commands completed."
