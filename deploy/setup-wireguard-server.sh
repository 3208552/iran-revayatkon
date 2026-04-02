#!/usr/bin/env bash
set -euo pipefail

WG_INTERFACE=${WG_INTERFACE:-wg0}
WG_PORT=${WG_PORT:-51820}
WG_NETWORK_CIDR=${WG_NETWORK_CIDR:-10.66.66.0/24}
WG_SERVER_ADDRESS=${WG_SERVER_ADDRESS:-10.66.66.1/24}
WG_CLIENT_ADDRESS=${WG_CLIENT_ADDRESS:-10.66.66.2/32}
WG_SERVER_PUBLIC_IP=${WG_SERVER_PUBLIC_IP:-}
WG_CLIENT_PUBLIC_KEY=${WG_CLIENT_PUBLIC_KEY:-}
WG_PRESHARED_KEY=${WG_PRESHARED_KEY:-}
WG_SERVER_DNS=${WG_SERVER_DNS:-1.1.1.1,1.0.0.1}
WG_ALLOWED_IPS=${WG_ALLOWED_IPS:-0.0.0.0/0}
WG_EXTERNAL_IFACE=${WG_EXTERNAL_IFACE:-$(ip route show default | awk '/default/ {print $5; exit}')}
WG_CONFIG_PATH="/etc/wireguard/${WG_INTERFACE}.conf"
WG_KEYS_DIR="/etc/wireguard/keys"

if [[ $EUID -ne 0 ]]; then
  echo "Run as root."
  exit 1
fi

if [[ -z "${WG_SERVER_PUBLIC_IP}" ]]; then
  echo "WG_SERVER_PUBLIC_IP is required."
  exit 1
fi

if [[ -z "${WG_CLIENT_PUBLIC_KEY}" ]]; then
  echo "WG_CLIENT_PUBLIC_KEY is required."
  exit 1
fi

apt-get update
apt-get install -y wireguard wireguard-tools iptables-persistent qrencode

mkdir -p "${WG_KEYS_DIR}"
chmod 700 "${WG_KEYS_DIR}"

SERVER_PRIVATE_KEY_PATH="${WG_KEYS_DIR}/${WG_INTERFACE}_server.key"
SERVER_PUBLIC_KEY_PATH="${WG_KEYS_DIR}/${WG_INTERFACE}_server.pub"
CLIENT_PRESHARED_KEY_PATH="${WG_KEYS_DIR}/${WG_INTERFACE}_client.psk"

if [[ ! -f "${SERVER_PRIVATE_KEY_PATH}" ]]; then
  umask 077
  wg genkey | tee "${SERVER_PRIVATE_KEY_PATH}" | wg pubkey > "${SERVER_PUBLIC_KEY_PATH}"
fi

if [[ -z "${WG_PRESHARED_KEY}" ]]; then
  if [[ ! -f "${CLIENT_PRESHARED_KEY_PATH}" ]]; then
    umask 077
    wg genpsk > "${CLIENT_PRESHARED_KEY_PATH}"
  fi
  WG_PRESHARED_KEY=$(cat "${CLIENT_PRESHARED_KEY_PATH}")
else
  printf '%s' "${WG_PRESHARED_KEY}" > "${CLIENT_PRESHARED_KEY_PATH}"
  chmod 600 "${CLIENT_PRESHARED_KEY_PATH}"
fi

SERVER_PRIVATE_KEY=$(cat "${SERVER_PRIVATE_KEY_PATH}")
SERVER_PUBLIC_KEY=$(cat "${SERVER_PUBLIC_KEY_PATH}")

cat > "${WG_CONFIG_PATH}" <<EOF
[Interface]
Address = ${WG_SERVER_ADDRESS}
ListenPort = ${WG_PORT}
PrivateKey = ${SERVER_PRIVATE_KEY}
SaveConfig = true
PostUp = sysctl -w net.ipv4.ip_forward=1; iptables -A FORWARD -i ${WG_INTERFACE} -j ACCEPT; iptables -A FORWARD -o ${WG_INTERFACE} -j ACCEPT; iptables -t nat -A POSTROUTING -s ${WG_NETWORK_CIDR} -o ${WG_EXTERNAL_IFACE} -j MASQUERADE
PostDown = iptables -D FORWARD -i ${WG_INTERFACE} -j ACCEPT; iptables -D FORWARD -o ${WG_INTERFACE} -j ACCEPT; iptables -t nat -D POSTROUTING -s ${WG_NETWORK_CIDR} -o ${WG_EXTERNAL_IFACE} -j MASQUERADE

[Peer]
PublicKey = ${WG_CLIENT_PUBLIC_KEY}
PresharedKey = ${WG_PRESHARED_KEY}
AllowedIPs = ${WG_CLIENT_ADDRESS}
EOF

chmod 600 "${WG_CONFIG_PATH}"

cat > /etc/sysctl.d/99-wireguard-forwarding.conf <<EOF
net.ipv4.ip_forward=1
net.ipv6.conf.all.forwarding=1
EOF
sysctl --system >/dev/null

iptables -C INPUT -p udp --dport "${WG_PORT}" -j ACCEPT 2>/dev/null || iptables -A INPUT -p udp --dport "${WG_PORT}" -j ACCEPT
iptables-save > /etc/iptables/rules.v4

systemctl enable "wg-quick@${WG_INTERFACE}"
systemctl restart "wg-quick@${WG_INTERFACE}"

printf '%s\n' "WireGuard server is ready."
printf '%s\n' "Server public key: ${SERVER_PUBLIC_KEY}"
printf '%s\n' "Client preshared key: ${WG_PRESHARED_KEY}"
printf '%s\n' "Suggested DNS: ${WG_SERVER_DNS}"
printf '%s\n' "Endpoint: ${WG_SERVER_PUBLIC_IP}:${WG_PORT}"
