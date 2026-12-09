#!/usr/bin/env bash
# Downloads the pinned ONNX Runtime shared library for the current platform.
# Usage: scripts/fetch-onnxruntime.sh [destination-dir]  (default: repository root; FORCE=1 re-downloads)
set -euo pipefail

ORT_VERSION="1.28.0"
DEST_DIR="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64)
    asset="onnxruntime-linux-x64-${ORT_VERSION}.tgz"
    sha256="a3e1b79d7bb1bf09696ce675f49e4064e6c81f6202b8225624fff0e93f8d6407"
    lib="libonnxruntime.so.${ORT_VERSION}"
    out="libonnxruntime.so"
    ;;
  Linux-aarch64 | Linux-arm64)
    asset="onnxruntime-linux-aarch64-${ORT_VERSION}.tgz"
    sha256="e15ff8b5d85afe6c144d97c6fd432254bf76a219daaf17658087d6ecb3e8f0bb"
    lib="libonnxruntime.so.${ORT_VERSION}"
    out="libonnxruntime.so"
    ;;
  Darwin-arm64)
    asset="onnxruntime-osx-arm64-${ORT_VERSION}.tgz"
    sha256="1268b359718099bde2cedb55787f182a130067bc4f31e8c88478c445b850d3d8"
    lib="libonnxruntime.${ORT_VERSION}.dylib"
    out="libonnxruntime.dylib"
    ;;
  *)
    echo "unsupported platform $(uname -s)-$(uname -m)" >&2
    exit 1
    ;;
esac

target="${DEST_DIR}/${out}"
if [[ -f "${target}" && "${FORCE:-0}" != "1" ]]; then
  echo "${target} already exists; set FORCE=1 to re-download"
  exit 0
fi

tmp="$(mktemp -d)"
trap 'rm -rf "${tmp}"' EXIT

url="https://github.com/microsoft/onnxruntime/releases/download/v${ORT_VERSION}/${asset}"
echo "downloading ${url}"
curl -fsSL --retry 3 -o "${tmp}/${asset}" "${url}"

if command -v sha256sum >/dev/null 2>&1; then
  actual="$(sha256sum "${tmp}/${asset}" | cut -d' ' -f1)"
else
  actual="$(shasum -a 256 "${tmp}/${asset}" | cut -d' ' -f1)"
fi
if [[ "${actual}" != "${sha256}" ]]; then
  echo "checksum mismatch for ${asset}: expected ${sha256}, got ${actual}" >&2
  exit 1
fi

base="${asset%.tgz}"
tar -xzf "${tmp}/${asset}" -C "${tmp}" "${base}/lib/${lib}"
mkdir -p "${DEST_DIR}"
install -m 0755 "${tmp}/${base}/lib/${lib}" "${target}"
echo "installed ONNX Runtime ${ORT_VERSION} to ${target}"
