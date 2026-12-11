#!/bin/sh
# Downloads the experiment ONNX models from the models-v1 release and verifies their checksums.
# Usage: scripts/fetch-models.sh [destination-dir [model-name...]]
# Defaults: models/ in the repository root and every model listed in models.sha256.
set -eu

RELEASE_URL="https://github.com/OKmeray/chess-engine/releases/download/models-v1"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
DEST_DIR="${1:-${SCRIPT_DIR}/../models}"
[ $# -gt 0 ] && shift
ONLY="$*"

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  else
    shasum -a 256 "$1" | cut -d' ' -f1
  fi
}

mkdir -p "${DEST_DIR}"
while read -r sum name; do
  if [ -n "${ONLY}" ]; then
    case " ${ONLY} " in
      *" ${name%.onnx} "*) ;;
      *) continue ;;
    esac
  fi
  target="${DEST_DIR}/${name}"
  if [ -f "${target}" ] && [ "$(sha256 "${target}")" = "${sum}" ]; then
    continue
  fi
  echo "downloading ${name}"
  curl -fsSL --retry 3 -o "${target}.part" "${RELEASE_URL}/${name}"
  actual="$(sha256 "${target}.part")"
  if [ "${actual}" != "${sum}" ]; then
    rm -f "${target}.part"
    echo "checksum mismatch for ${name}: expected ${sum}, got ${actual}" >&2
    exit 1
  fi
  mv "${target}.part" "${target}"
done < "${SCRIPT_DIR}/models.sha256"
echo "models present in ${DEST_DIR}"
