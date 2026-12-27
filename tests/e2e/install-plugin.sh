#!/usr/bin/env bash
#
# Adds the plugin to a Mautic installation the way users get it: as a package
# built from the committed files, installed with "composer require".
#
#   tests/e2e/install-plugin.sh <mautic-dir>
set -euo pipefail

mautic="$(cd "${1:?Mautic directory required}" && pwd)"
source="$(cd "$(dirname "$0")/../.." && pwd)"
package="$mautic/var/whitelabel-package"

export COMPOSER_NO_INTERACTION=1 COMPOSER_NO_SECURITY_BLOCKING=1

rm -rf "$package"
mkdir -p "$package"
# Tracked files plus new ones, minus everything .gitattributes keeps out of the package.
cd "$source"
git -c safe.directory='*' ls-files --cached --others --exclude-standard |
    git -c safe.directory='*' check-attr --stdin export-ignore |
    sed -n 's/: export-ignore: unspecified$//p' |
    while IFS= read -r file; do
        # check-attr does not apply a directory's attribute to the files in it.
        top="${file%%/*}"
        [[ "$top" == "$file" ]] || git -c safe.directory='*' check-attr export-ignore -- "$top" | grep -q unspecified || continue
        [[ -f "$file" ]] && printf '%s\0' "$file"
    done | xargs -0 cp --parents -t "$package"

cd "$mautic"
composer config repositories.whitelabel \
    "{\"type\": \"path\", \"url\": \"$package\", \"options\": {\"symlink\": false, \"versions\": {\"matbcvo/mautic-whitelabel\": \"1.0.0\"}}}"
# Scripts rebuild all of Mautic's assets, which this plugin has no influence on.
composer remove matbcvo/mautic-whitelabel --no-scripts --quiet 2>/dev/null || true
composer require matbcvo/mautic-whitelabel:1.0.0 --no-scripts --no-progress
php bin/console cache:clear
