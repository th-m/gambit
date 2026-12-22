#!/usr/bin/env bash
set -euo pipefail

if (( $# > 1 )); then
  printf 'Usage: bash ogentic/package.sh [output-directory]\n' >&2
  exit 2
fi

root=$(cd "$(dirname "$0")/.." && pwd -P)
if (( $# == 1 )); then
  mkdir -p "$1"
  output=$(cd "$1" && pwd -P)
else
  output=$(mktemp -d "${TMPDIR:-/tmp}/gambit-lambda.XXXXXX")
fi
scratch=$(mktemp -d "${TMPDIR:-/tmp}/gambit-lambda-build.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
mkdir "$scratch/source" "$scratch/binaries" "$scratch/preview"
cp "$root/preview/variant-catalog.json" "$root/preview/variant-classic.json" "$root/preview/variant-defaults.json" "$scratch/preview/"
tar -C "$root/backend" --exclude='./target' --exclude='./variants/target' -cf - . | tar -C "$scratch/source" -xf -

# The ARM64 musl toolchain emits static binaries that do not require Lambda's glibc.
builder=rust:1.95.0-alpine3.22@sha256:7027e56e68dfd2c7bc66383bda559e1e1efb72301f55e4252925f6fa637d979d
docker run --rm --platform linux/arm64 \
  --mount "type=bind,source=$scratch/source,target=/source,readonly" \
  --mount "type=bind,source=$scratch/preview,target=/preview,readonly" \
  --mount "type=bind,source=$scratch/binaries,target=/packages" \
  --env CARGO_TARGET_DIR=/tmp/gambit-target \
  --workdir /source "$builder" sh -eu -c '
    apk add --no-cache binutils cmake make g++
    export RUSTFLAGS="-C target-feature=+crt-static --remap-path-prefix=/source=backend"
    cargo build --locked --release --target aarch64-unknown-linux-musl -p game-api -p match-workflow
    for name in game-api match-workflow sms-hook; do
      binary="$CARGO_TARGET_DIR/aarch64-unknown-linux-musl/release/$name"
      readelf -h "$binary" | grep -Eq "Machine:[[:space:]]*AArch64"
      if readelf -l "$binary" | grep -q "INTERP"; then
        printf "%s requires a dynamic interpreter\n" "$name" >&2
        exit 1
      fi
      install -m 0755 "$binary" "/packages/$name"
    done
  '

python3 - "$scratch/binaries" "$output" <<'PY'
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
from stat import S_IFREG
from sys import argv
from tempfile import TemporaryDirectory
from zipfile import ZIP_STORED, ZipFile, ZipInfo

binaries, output = map(Path, argv[1:])
with TemporaryDirectory(prefix=".gambit-package-", dir=output) as temporary:
    staging = Path(temporary)
    checksums = []
    for name in ("game-api", "match-workflow", "sms-hook"):
        filename = f"{name}.zip"
        target = staging / filename
        bootstrap = ZipInfo("bootstrap", (1980, 1, 1, 0, 0, 0))
        bootstrap.create_system = 3
        bootstrap.external_attr = (S_IFREG | 0o755) << 16
        with ZipFile(target, "w", compression=ZIP_STORED) as archive:
            archive.writestr(bootstrap, (binaries / name).read_bytes())
        with ZipFile(target) as archive:
            if archive.namelist() != ["bootstrap"] or archive.testzip() is not None:
                raise ValueError(f"Invalid archive {filename}")
        digest = sha256(target.read_bytes()).digest()
        checksums.append(f"{digest.hex()}  {filename}\n")
        print(f"{filename} CodeSha256 {b64encode(digest).decode()}")
    for name in ("game-api.zip", "match-workflow.zip", "sms-hook.zip"):
        (staging / name).replace(output / name)
    (staging / "SHA256SUMS").write_text("".join(checksums), encoding="ascii")
    (staging / "SHA256SUMS").replace(output / "SHA256SUMS")
print(output)
PY
