#!/bin/sh
# Visitors' scans live on the volume, so they survive a deploy. The ranking is read from the image it was built with.
set -e
mkdir -p "$DATA_DIR" "$WORK_DIR"
rm -rf "$WORK_DIR"/scan-* "$DATA_DIR"/pasted/*.part # left behind by a scan a restart cut short
chown scan "$WORK_DIR"
exec bun src/server.ts
