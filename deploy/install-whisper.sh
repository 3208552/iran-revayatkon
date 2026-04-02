#!/usr/bin/env bash
set -euo pipefail

WHISPER_ROOT=${WHISPER_ROOT:-/opt/whisper.cpp}
WHISPER_MODEL=${WHISPER_MODEL:-base}
INSTALL_BUILD_DEPS=${INSTALL_BUILD_DEPS:-true}

command_exists() {
  command -v "$1" >/dev/null 2>&1
}

require_sudo() {
  if ! command_exists sudo; then
    echo "sudo is required on the target server."
    exit 1
  fi
}

install_build_dependencies() {
  if [[ "${INSTALL_BUILD_DEPS}" != "true" ]]; then
    return
  fi

  require_sudo
  sudo -E apt-get update
  sudo -E apt-get install -y build-essential cmake curl git
}

clone_or_update_repo() {
  require_sudo

  if [[ ! -d "${WHISPER_ROOT}/.git" ]]; then
    sudo -E git clone https://github.com/ggml-org/whisper.cpp.git "${WHISPER_ROOT}"
  fi

  sudo -E git -C "${WHISPER_ROOT}" pull --ff-only
}

build_whisper() {
  require_sudo
  sudo cmake -S "${WHISPER_ROOT}" -B "${WHISPER_ROOT}/build"
  sudo cmake --build "${WHISPER_ROOT}/build" -j
}

download_model() {
  require_sudo
  sudo mkdir -p "${WHISPER_ROOT}/models"
  sudo -E bash "${WHISPER_ROOT}/models/download-ggml-model.sh" "${WHISPER_MODEL}"
}

print_env_hint() {
  cat <<EOF

whisper.cpp is ready.

Suggested .env values:
LOCAL_TRANSCRIPTION_COMMAND=ffmpeg -y -i {input} -ar 16000 -ac 1 {output_dir}/{input_base}.wav && ${WHISPER_ROOT}/build/bin/whisper-cli -m ${WHISPER_ROOT}/models/ggml-${WHISPER_MODEL}.bin -f {output_dir}/{input_base}.wav -l {language} -otxt -of {output_dir}/{input_base}
LOCAL_TRANSCRIPTION_TIMEOUT_MS=600000
EOF
}

main() {
  install_build_dependencies
  clone_or_update_repo
  build_whisper
  download_model
  print_env_hint
}

main "$@"
