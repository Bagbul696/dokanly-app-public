#!/bin/sh
# Publish this source to https://dokanlyapp.pages.dev (slug "dokanly") with the dokanly state files (setup code + backup key, chmod 600).
set -e; cd "$(dirname "$0")/.."; S=state
SLUG=dokanly SETUP_CODE_SHA256=$(tr -d '\n' < $S/setup-code.txt | sha256sum | cut -d' ' -f1) TEST_SETUP_CODE=$(tr -d '\n' < $S/setup-code.txt) BACKUP_KEY_FILE=$S/backup-key.txt node tools/release.mjs "$@"
