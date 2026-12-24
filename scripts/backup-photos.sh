#!/bin/bash
# Nightly copy of the patient photos to this Mac, each encrypted with `age` as it
# arrives (a readable photo never touches the disk). Run it after the database
# backup; see docs/backups.md. Only new photos are downloaded. A photo erased on
# the site is erased here 14 days later. Works with the bash 3.2 that macOS ships.
#
#   BACKUP_TOKEN    the same token the database backup uses
#   AGE_RECIPIENT   the public key to encrypt to (age1...)
#   PHOTOS_DIR      where the copies go
#   SITE            the site's address, e.g. https://example.com
set -euo pipefail
: "${BACKUP_TOKEN:?}" "${AGE_RECIPIENT:?}" "${PHOTOS_DIR:?}" "${SITE:?}"
KEEP_DAYS=14
umask 077
mkdir -p "$PHOTOS_DIR"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# The token goes in through stdin, so it never shows in the process list.
ask() { printf 'header = "Authorization: Bearer %s"\n' "$BACKUP_TOKEN" | curl --config - -fsS --max-time 120 -G "$SITE/api/backup/photos" "$@"; }

# 1. The complete list. Anything short of a final "end" stops the run here, before a single file is changed.
: > "$work/list"
cursor=""
while :; do
  if [ -n "$cursor" ]; then ask --data-urlencode "cursor=$cursor" > "$work/page"; else ask > "$work/page"; fi
  last=$(tail -n 1 "$work/page")
  grep -E '^patients/[A-Za-z0-9_-]+/(full|thumb)/[0-9]{15}-[0-9a-f]{12}\.jpg$' "$work/page" >> "$work/list" || true
  case "$last" in
    end) break ;;
    "next "*) cursor=${last#next } ;;
    *) echo "photo backup: incomplete list, nothing changed" >&2; exit 1 ;;
  esac
done

# 2. Fetch what is missing. A file gets its real name only once it is whole.
new=0
while IFS= read -r path; do
  file="$PHOTOS_DIR/$path.age"
  rm -f "$file.gone"
  [ -s "$file" ] && continue
  mkdir -p "$(dirname "$file")"
  ask --data-urlencode "path=$path" < /dev/null | age -r "$AGE_RECIPIENT" -o "$work/one.age" || {
    echo "photo backup: stopped at a failed download after $new new files; the next run continues" >&2; exit 1; }
  mv "$work/one.age" "$file"
  new=$((new + 1))
done < "$work/list"

# 3. Photos no longer on the site: mark them today, erase them KEEP_DAYS later.
sort "$work/list" > "$work/sorted"
(cd "$PHOTOS_DIR" && find . -name '*.jpg.age' | sed -e 's|^\./||' -e 's|\.age$||' | sort) > "$work/have"
comm -13 "$work/sorted" "$work/have" | while IFS= read -r path; do
  file="$PHOTOS_DIR/$path.age"
  if [ ! -e "$file.gone" ]; then touch "$file.gone"
  elif [ -n "$(find "$file.gone" -mtime +$KEEP_DAYS)" ]; then rm -f "$file" "$file.gone"; fi
done
echo "photo backup: $(wc -l < "$work/list" | tr -d ' ') files on the site, $new new"
