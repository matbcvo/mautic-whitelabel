#!/usr/bin/env bash
#
# Installs a real Mautic with Composer, ready for the plugin to be added to it.
#
#   tests/e2e/install-mautic.sh <target-dir> <version>
#
# <version> is a release of mautic/recommended-project (7.3.0, 7.0.2, "7.*"), or
# "8.x" for the development branch, which has no recommended-project yet and is
# installed from the mautic/mautic repository.
#
# Environment: DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, SITE_URL
set -euo pipefail

target="${1:?target directory required}"
version="${2:?Mautic version required}"

if [[ -s "$target/config/local.php" ]]; then
    echo "Mautic is already installed in $target."
    exit 0
fi

export COMPOSER_NO_INTERACTION=1
# Older releases have known vulnerabilities, which Composer refuses to install.
# That is fine here: these installations only ever run tests.
export COMPOSER_NO_SECURITY_BLOCKING=1

if [[ -d "$target/vendor" ]]; then
    echo "Using the files that are already in $target."
elif [[ "$version" == *.x ]]; then
    git clone --quiet --depth 1 --branch "$version" https://github.com/mautic/mautic.git "$target"
    composer install --working-dir="$target" --prefer-dist --no-progress
else
    composer create-project "mautic/recommended-project:$version" "$target" --prefer-dist --no-progress
fi

cd "$target"
mkdir -p var/logs

php bin/console mautic:install "${SITE_URL:-http://127.0.0.1:8000}" --force \
    --db_driver=pdo_mysql \
    --db_host="${DB_HOST:-127.0.0.1}" \
    --db_port="${DB_PORT:-3306}" \
    --db_name="${DB_NAME:-mautic}" \
    --db_user="${DB_USER:-root}" \
    --db_password="${DB_PASSWORD:-root}" \
    --db_backup_tables=0 \
    --admin_firstname=Admin \
    --admin_lastname=User \
    --admin_username=admin \
    --admin_email=admin@example.com \
    --admin_password='Maut1cR0cks!'

# The installer reports success even when it gives up.
if [[ ! -s config/local.php ]]; then
    echo "Mautic was not installed." >&2
    exit 1
fi

# The tests create content through the API.
cat >> config/local.php <<'PHP'

$parameters['api_enabled']           = true;
$parameters['api_enable_basic_auth'] = true;
PHP
