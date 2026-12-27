#!/usr/bin/env bash
#
# Serves a Mautic installation with PHP's built-in web server.
#
#   tests/e2e/serve.sh <mautic-dir> [address]
set -euo pipefail

cd "${1:?Mautic directory required}"
root=.
[[ -d docroot ]] && root=docroot

PHP_CLI_SERVER_WORKERS=6 exec php -d memory_limit=1G -S "${2:-127.0.0.1:8000}" -t "$root"
