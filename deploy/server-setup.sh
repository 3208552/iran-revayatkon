#!/usr/bin/env bash
set -euo pipefail

APP_ROOT=${APP_ROOT:-/opt/revayatbot}
APP_BUNDLE=${APP_BUNDLE:-}
APP_USER=${APP_USER:-${SUDO_USER:-$USER}}

DB_USER=${DB_USER:-revayatbot}
DB_NAME=${DB_NAME:-revayatbot}
DB_PASSWORD=${DB_PASSWORD:-change_me_strong_db_password}

JWT_SECRET=${JWT_SECRET:-change_me_strong_jwt_secret}
SUPERADMIN_LOGIN=${SUPERADMIN_LOGIN:-superadmin}
SUPERADMIN_PASSWORD=${SUPERADMIN_PASSWORD:-ChangeMe123!}
SUPERADMIN_NAME=${SUPERADMIN_NAME:-Commander Revayat}
OLD_PM2_NAMES=${OLD_PM2_NAMES:-revayatbot-api}
OLD_SYSTEMD_SERVICES=${OLD_SYSTEMD_SERVICES:-}
INSTALL_WHISPER=${INSTALL_WHISPER:-true}

BOT_TOKEN=${BOT_TOKEN:-}
BOT_MODE=${BOT_MODE:-polling}
BOT_WEBHOOK_SECRET=${BOT_WEBHOOK_SECRET:-change-me-webhook-secret}
PUBLIC_BASE_URL=${PUBLIC_BASE_URL:-}
BALE_HTTP_PROXY=${BALE_HTTP_PROXY:-}
PUBLIC_HOST=${PUBLIC_HOST:-}
CERTBOT_EMAIL=${CERTBOT_EMAIL:-}
ENABLE_TLS_AUTOPROVISION=${ENABLE_TLS_AUTOPROVISION:-false}

INSTALL_SYSTEM_PACKAGES=${INSTALL_SYSTEM_PACKAGES:-true}
INSTALL_NODEJS=${INSTALL_NODEJS:-true}
RUN_NPM_INSTALL=${RUN_NPM_INSTALL:-true}
NODE_MAJOR=${NODE_MAJOR:-24}

command_exists() {
  command -v "$1" >/dev/null 2>&1
}

is_ipv4_address() {
  [[ "$1" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]
}

if [[ -z "${PUBLIC_HOST}" && -n "${PUBLIC_BASE_URL}" ]]; then
  PUBLIC_HOST=$(printf '%s' "${PUBLIC_BASE_URL}" | sed -E 's#^[a-zA-Z]+://([^/:]+).*$#\1#')
fi

require_root_tools() {
  if ! command_exists sudo; then
    echo "sudo is required on the target server."
    exit 1
  fi
}

install_system_packages() {
  if [[ "${INSTALL_SYSTEM_PACKAGES}" != "true" ]]; then
    return
  fi

  require_root_tools
  sudo -E apt-get update
  sudo -E apt-get install -y \
    ca-certificates \
    curl \
    ffmpeg \
    gnupg \
    nginx \
    postgresql \
    postgresql-contrib \
    tar \
    unzip

  if [[ "${ENABLE_TLS_AUTOPROVISION}" == "true" ]]; then
    sudo -E apt-get install -y certbot python3-certbot-nginx
  fi
}

install_nodejs() {
  if [[ "${INSTALL_NODEJS}" != "true" ]]; then
    return
  fi

  local current_major=""
  if command_exists node; then
    current_major=$(node -p "process.versions.node.split('.')[0]")
  fi

  if [[ -n "${current_major}" && "${current_major}" -ge "${NODE_MAJOR}" ]]; then
    return
  fi

  require_root_tools
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_MAJOR}.x" | sudo -E bash -
  sudo -E apt-get install -y nodejs
}

ensure_pm2() {
  if command_exists pm2; then
    return
  fi

  require_root_tools
  sudo -E env HOME=/root npm install -g pm2
}

cleanup_legacy_services() {
  if [[ -n "${OLD_SYSTEMD_SERVICES}" ]]; then
    require_root_tools
    IFS=',' read -r -a services <<< "${OLD_SYSTEMD_SERVICES}"
    for service in "${services[@]}"; do
      service=$(echo "${service}" | xargs)
      if [[ -z "${service}" ]]; then
        continue
      fi
      sudo systemctl stop "${service}" >/dev/null 2>&1 || true
      sudo systemctl disable "${service}" >/dev/null 2>&1 || true
      sudo rm -f "/etc/systemd/system/${service}.service"
    done
    sudo systemctl daemon-reload >/dev/null 2>&1 || true
  fi

  if [[ -n "${OLD_PM2_NAMES}" ]]; then
    IFS=',' read -r -a pm2_names <<< "${OLD_PM2_NAMES}"
    for app_name in "${pm2_names[@]}"; do
      app_name=$(echo "${app_name}" | xargs)
      if [[ -z "${app_name}" ]]; then
        continue
      fi
      pm2 delete "${app_name}" >/dev/null 2>&1 || true
    done
  fi
}

extract_bundle() {
  require_root_tools
  sudo mkdir -p "${APP_ROOT}"
  sudo chown -R "${APP_USER}:${APP_USER}" "${APP_ROOT}"

  if [[ -n "${APP_BUNDLE}" ]]; then
    if [[ ! -f "${APP_BUNDLE}" ]]; then
      echo "Bundle not found: ${APP_BUNDLE}"
      exit 1
    fi

    rm -rf "${APP_ROOT:?}/"*
    tar -xzf "${APP_BUNDLE}" -C "${APP_ROOT}"
  fi

  if [[ ! -f "${APP_ROOT}/package.json" ]]; then
    echo "No application files found in ${APP_ROOT}."
    echo "Set APP_BUNDLE to a release/server-bundle.tgz path or copy the project there first."
    exit 1
  fi

  sudo chown -R "${APP_USER}:${APP_USER}" "${APP_ROOT}"
}

install_runtime_dependencies() {
  if [[ "${RUN_NPM_INSTALL}" != "true" ]]; then
    return
  fi

  cd "${APP_ROOT}"
  NPM_CONFIG_CACHE="${APP_ROOT}/.npm-cache" npm ci --omit=dev --workspace apps/api
}

prepare_database() {
  require_root_tools

  sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1 || \
    sudo -u postgres psql -c "CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASSWORD}';"
  sudo -u postgres psql -c "ALTER USER ${DB_USER} WITH PASSWORD '${DB_PASSWORD}';"
  sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1 || \
    sudo -u postgres createdb -O "${DB_USER}" "${DB_NAME}"
}

write_env_file() {
  local bot_polling_enabled=true
  local bot_webhook_enabled=false
  local bot_webhook_url=""

  if [[ "${BOT_MODE}" == "webhook" ]]; then
    if [[ -z "${PUBLIC_BASE_URL}" ]]; then
      echo "PUBLIC_BASE_URL is required when BOT_MODE=webhook."
      exit 1
    fi
    bot_polling_enabled=false
    bot_webhook_enabled=true
    bot_webhook_url="${PUBLIC_BASE_URL}/api/bot/webhook/${BOT_WEBHOOK_SECRET}"
  fi

  mkdir -p "${APP_ROOT}/apps/api"
  cat > "${APP_ROOT}/apps/api/.env" <<EOF
NODE_ENV=production
PORT=3000
BOT_TOKEN=${BOT_TOKEN}
BALE_API_BASE=https://tapi.bale.ai
BALE_HTTP_PROXY=${BALE_HTTP_PROXY}
BOT_POLLING_ENABLED=${bot_polling_enabled}
BOT_WEBHOOK_ENABLED=${bot_webhook_enabled}
BOT_WEBHOOK_SECRET=${BOT_WEBHOOK_SECRET}
BOT_WEBHOOK_URL=${bot_webhook_url}
PUBLIC_BASE_URL=${PUBLIC_BASE_URL}
DB_URL=postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:5432/${DB_NAME}
DB_SSL=false
DB_SYNC=true
JWT_SECRET=${JWT_SECRET}
JWT_EXPIRES_IN=7d
SUPER_ADMIN_LOGIN=${SUPERADMIN_LOGIN}
SUPER_ADMIN_PASSWORD=${SUPERADMIN_PASSWORD}
SUPER_ADMIN_NAME=${SUPERADMIN_NAME}
STORAGE_DRIVER=local
STORAGE_PATH=${APP_ROOT}/uploads
OPENAI_API_KEY=
OPENAI_SUMMARY_MODEL=gpt-4.1-mini
OPENAI_TRANSCRIPTION_MODEL=whisper-1
LOCAL_TRANSCRIPTION_COMMAND=ffmpeg -y -i {input} -ar 16000 -ac 1 {output_dir}/{input_base}.normalized.wav && /opt/whisper.cpp/build/bin/whisper-cli -m /opt/whisper.cpp/models/ggml-base.bin -f {output_dir}/{input_base}.normalized.wav -l {language} -otxt -of {output_dir}/{input_base}
LOCAL_TRANSCRIPTION_TIMEOUT_MS=600000
S3_REGION=us-east-1
S3_ENDPOINT=
S3_BUCKET=
S3_ACCESS_KEY=
S3_SECRET_KEY=
S3_PUBLIC_BASE_URL=
EOF
}

publish_dashboard() {
  require_root_tools

  if [[ ! -d "${APP_ROOT}/apps/dashboard/dist" ]]; then
    echo "Dashboard dist is missing in ${APP_ROOT}/apps/dashboard/dist"
    exit 1
  fi

  sudo mkdir -p /var/www/revayatbot/dashboard
  sudo rm -rf /var/www/revayatbot/dashboard/*
  sudo cp -r "${APP_ROOT}/apps/dashboard/dist/"* /var/www/revayatbot/dashboard/
  sudo chown -R www-data:www-data /var/www/revayatbot/dashboard
}

install_whisper_if_requested() {
  if [[ "${INSTALL_WHISPER}" != "true" ]]; then
    return
  fi

  chmod +x "${APP_ROOT}/deploy/install-whisper.sh"
  "${APP_ROOT}/deploy/install-whisper.sh"
}

configure_nginx() {
  require_root_tools

  sudo cp "${APP_ROOT}/deploy/nginx/revayatbot.conf" /etc/nginx/sites-available/revayatbot.conf
  if [[ -n "${PUBLIC_HOST}" ]]; then
    sudo sed -i "s/server_name _;/server_name ${PUBLIC_HOST} _;/" /etc/nginx/sites-available/revayatbot.conf
  fi
  sudo rm -f /etc/nginx/sites-enabled/default
  sudo ln -sf /etc/nginx/sites-available/revayatbot.conf /etc/nginx/sites-enabled/revayatbot.conf
  sudo nginx -t
  sudo systemctl restart nginx
}

provision_https() {
  if [[ "${ENABLE_TLS_AUTOPROVISION}" != "true" ]]; then
    return
  fi

  if [[ -z "${PUBLIC_BASE_URL}" || "${PUBLIC_BASE_URL}" != https://* ]]; then
    return
  fi

  if [[ -z "${PUBLIC_HOST}" ]]; then
    echo "Skipping TLS provisioning because PUBLIC_HOST is empty or a raw IP address."
    return
  fi

  if is_ipv4_address "${PUBLIC_HOST}"; then
    echo "Skipping TLS provisioning because PUBLIC_HOST is empty or a raw IP address."
    return
  fi

  require_root_tools
  sudo certbot --nginx \
    --non-interactive \
    --agree-tos \
    --register-unsafely-without-email \
    --redirect \
    -d "${PUBLIC_HOST}"
}

start_application() {
  cd "${APP_ROOT}"
  cleanup_legacy_services
  pm2 startOrRestart ecosystem.config.cjs --only revayatbot-api --update-env
  pm2 save
}

verify_deployment() {
  curl -fsS http://127.0.0.1:3000/api/health
}

main() {
  if [[ -z "${BOT_TOKEN}" ]]; then
    echo "BOT_TOKEN is required."
    exit 1
  fi

  install_system_packages
  install_nodejs
  ensure_pm2
  extract_bundle
  install_runtime_dependencies

  mkdir -p "${APP_ROOT}/uploads"
  sudo chown -R "${APP_USER}:${APP_USER}" "${APP_ROOT}/uploads"
  prepare_database
  write_env_file
  publish_dashboard
  install_whisper_if_requested
  configure_nginx
  provision_https
  start_application
  verify_deployment

  echo
  echo "Deployment completed."
  echo "App root: ${APP_ROOT}"
  echo "Dashboard: /var/www/revayatbot/dashboard"
  echo "Health: http://127.0.0.1:3000/api/health"
  if [[ "${BOT_MODE}" == "webhook" ]]; then
    echo "Webhook URL: ${PUBLIC_BASE_URL}/api/bot/webhook/${BOT_WEBHOOK_SECRET}"
  else
    echo "Bot mode: polling"
  fi
}

main "$@"
