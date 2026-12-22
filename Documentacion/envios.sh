#!/usr/bin/env bash
set -euo pipefail

SRC="${1:-$HOME/Descargas/cartel-fruteria-base.png}"
OUT="${2:-./img}"

if [[ ! -f "$SRC" ]]; then
  echo "No se encuentra la foto base: $SRC" >&2
  exit 1
fi

mkdir -p "$OUT"
TMP_DIR="$(mktemp -d /tmp/envio-web-XXXXXX)"
trap 'rm -rf "$TMP_DIR"' EXIT

python3 - "$SRC" "$TMP_DIR" "$OUT" <<'PY'
import os
import sys
from PIL import Image

src_path, tmp_dir, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
im = Image.open(src_path).convert("RGB")
target_w, target_h = 1204, 1613
target_ratio = target_w / target_h
src_ratio = im.width / im.height

if src_ratio > target_ratio:
    new_w = int(round(im.height * target_ratio))
    left = (im.width - new_w) // 2
    im = im.crop((left, 0, left + new_w, im.height))
else:
    new_h = int(round(im.width / target_ratio))
    top = (im.height - new_h) // 2
    im = im.crop((0, top, im.width, top + new_h))

base = im.resize((target_w, target_h), Image.Resampling.LANCZOS)
base.save(os.path.join(out_dir, "envio-del-dia.jpg"), "JPEG", quality=86, optimize=True, progressive=True)

for w, h in ((480, 643), (960, 1286), (1204, 1613)):
    resized = base if (w, h) == (1204, 1613) else base.resize((w, h), Image.Resampling.LANCZOS)
    resized.save(os.path.join(tmp_dir, f"envio-del-dia-{w}.png"), "PNG")
    resized.save(os.path.join(out_dir, f"envio-del-dia-{w}.jpg"), "JPEG", quality=86, optimize=True, progressive=True)
PY

if ! command -v avifenc >/dev/null 2>&1; then
  echo "Falta avifenc. Instálalo en Linux Mint con: sudo apt update && sudo apt install -y libavif-bin" >&2
  exit 1
fi

for w in 480 960 1204; do
  avifenc -q 65 -s 6 "$TMP_DIR/envio-del-dia-${w}.png" "$OUT/envio-del-dia-${w}.avif"
done

echo "Listas las 7 imágenes en: $OUT"
ls -1 "$OUT"
