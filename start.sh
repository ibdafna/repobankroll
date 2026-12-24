#!/bin/sh
# Scans live on the volume so visitors' scans survive a deploy. The image carries the ranking it was built with:
# copy in any file from it that is newer than the volume's copy, and leave the rest alone.
set -e
mkdir -p "$DATA_DIR" "$WORK_DIR"
cp -ru /app/data/. "$DATA_DIR"/
rm -rf "$WORK_DIR"/scan-* # copies left behind by a scan a restart cut short
chown scan "$WORK_DIR"
exec bun src/server.ts
