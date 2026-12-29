#!/usr/bin/env bash
#
# Shows what the plugin changes in a Mautic installation: files, database and pages.
#
#   tests/e2e/diff.sh <mautic-dir> <output-dir>
#
# <mautic-dir> is an installation made by tests/e2e/install-mautic.sh, without the plugin,
# that is being served at MAUTIC_URL. The result is <output-dir>/report.md, with the
# complete diffs next to it. Fails when the plugin changes something it should not, or when
# --reset does not bring everything back.
#
# Not compared: node_modules, and var, which holds the cache, logs and sessions.
#
# Environment: MAUTIC_URL, DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
mautic="$(cd "${1:?Mautic directory required}" && pwd)"
mkdir -p "${2:?Output directory required}"
out="$(cd "$2" && pwd)"
url="${MAUTIC_URL:-http://127.0.0.1:8000}"
report="$out/report.md"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

if [[ -d "$mautic/vendor/matbcvo/mautic-whitelabel" ]]; then
    echo "The plugin is already installed in $mautic. Start from a Mautic without it." >&2
    exit 1
fi

files() { git --git-dir="$work/files.git" --work-tree="$mautic" -c core.autocrlf=false -c core.quotePath=false "$@"; }

save_files() {
    (cd "$mautic" && files add --all --force -- . ':!var' ':!node_modules')
    files -c user.name=diff -c user.email=diff@example.com -c commit.gpgSign=false \
        commit --quiet --allow-empty --message "$1"
    files tag "$1"
}

save_database() {
    # On the command line, because a .my.cnf would win over the environment.
    mysqldump --password="${DB_PASSWORD:-root}" --host="${DB_HOST:-127.0.0.1}" --port="${DB_PORT:-3306}" \
        --user="${DB_USER:-root}" --skip-comments --skip-extended-insert --order-by-primary --no-tablespaces \
        "${DB_NAME:-mautic}" > "$work/$1.sql"
}

# Replaces what is different on every request: tokens, generated ids and randomly picked texts.
steady() {
    sed -E \
        -e 's/(value=")[0-9a-f]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+"/\1TOKEN"/g' \
        -e "s/(csrf[a-z]*[\"']? *[:=] *[\"'])[^\"']+/\1TOKEN/gi" \
        -e 's/menu-item-[0-9a-f]{13}/menu-item-ID/g' \
        -e 's/leadspace-gradient-[0-9]+/leadspace-gradient-ID/g' \
        -e '/ProTip!|class="text-center text-secondary mt-[a-z0-9]+"/{n;s/[^ ].*/RANDOM TEXT/}'
}

save_pages() {
    local target="$out/pages/$1" jar="$work/cookies" page token
    mkdir -p "$target"
    rm -f "$jar"
    get() { curl --silent --show-error --fail --location --cookie "$jar" --cookie-jar "$jar" "$@"; }

    get "$url/s/login" > "$work/login.html"
    steady < "$work/login.html" > "$target/login.html"
    token="$(grep -oP 'name="_csrf_token"[^>]*value="\K[^"]+' "$work/login.html" | head -1)"
    get --data-urlencode '_username=admin' --data-urlencode '_password=Maut1cR0cks!' \
        --data-urlencode "_csrf_token=$token" "$url/s/login_check" > /dev/null

    for page in dashboard contacts config/edit; do
        get "$url/s/$page" | steady > "$target/${page%%/*}.html"
        if ! grep -q 'app-sidebar' "$target/${page%%/*}.html"; then
            echo "Could not open /s/$page." >&2
            exit 1
        fi
    done
}

compare() { diff --unified=1 "$@" || [[ $? == 1 ]]; }

block() { # <language> <file>
    if [[ -s "$2" ]]; then
        printf '\n````%s\n' "$1"
        cat "$2"
        printf '\n````\n'
    else
        printf '\nNo changes.\n'
    fi
}

# Fails the script at the end, when the report is complete.
expect_empty() { # <file> <problem>
    [[ ! -s "$1" ]] || echo "$2" >> "$work/problems"
}

# Runs a command and reports which files and database rows it changed.
step() { # <name> <previous name> <title> <command...>
    local name="$1" previous="$2" title="$3"
    shift 3
    echo "== $title"
    save_database before
    "$@"
    save_database after
    save_files "$name"
    files diff --no-renames --name-status "$previous" "$name" > "$work/names"
    files diff --no-renames "$previous" "$name" > "$out/$name-files.diff"
    compare --label before --label after "$work/before.sql" "$work/after.sql" > "$out/$name-database.diff"
    expect_empty "$out/$name-database.diff" "The database changed: $title"
    {
        printf '\n## %s\n\n### Files\n' "$title"
        block text "$work/names"
        printf '\n### Database\n'
        block diff "$out/$name-database.diff"
    } >> "$report"
}

add_settings() {
    cp -R "$here/branding" "$mautic/branding"
    cat > "$mautic/.env.local" <<'ENV'
WHITELABEL_BRAND="Example"
WHITELABEL_FOOTER="© {year} Example Ltd"
WHITELABEL_PRIMARY_COLOR="#0f766e"
WHITELABEL_SIDEBAR_BACKGROUND="#134e4a"
WHITELABEL_LOGIN_BACKGROUND="#ccfbf1"
WHITELABEL_LOGO="branding/logo.svg"
WHITELABEL_LOGO_DARK="branding/logo-dark.svg"
WHITELABEL_FAVICON="branding/favicon.svg"
ENV
}

console() { (cd "$mautic" && php bin/console "$@"); }

compare_pages() { # <from> <to>
    # Without the command line and times that diff puts above every file.
    (cd "$out/pages" && compare --recursive "$1" "$2") | sed -E -e '/^diff /d' -e 's/^((---|\+\+\+) [^\t]+)\t.*/\1/'
}

rm -rf "$out/pages" "$out"/*.diff
git init --quiet --bare "$work/files.git"
: > "$report"

echo '== Mautic without the plugin'
save_files stock
save_pages stock
save_pages stock-again
# Any difference here is noise, and would be mistaken for something the plugin did.
if ! compare_pages stock stock-again > "$work/noise" || [[ -s "$work/noise" ]]; then
    echo 'The pages change by themselves, extend steady() in this script:' >&2
    cat "$work/noise" >&2
    exit 1
fi
rm -r "$out/pages/stock-again"

printf '# What the plugin changes in Mautic\n\nNot compared: `node_modules`, and `var` with the cache, logs and sessions.\n' > "$report"

step 1-plugin stock 'Installing the plugin' "$here/install-plugin.sh" "$mautic"
save_pages plugin
compare_pages stock plugin > "$out/1-plugin-pages.diff"
expect_empty "$out/1-plugin-pages.diff" 'Pages changed before the branding was applied.'
{ printf '\n### Pages\n'; block diff "$out/1-plugin-pages.diff"; } >> "$report"

step 2-settings 1-plugin 'Adding the example settings and logos' add_settings
{ printf '\n### Settings in .env.local\n'; block dotenv "$mautic/.env.local"; } >> "$report"

step 3-branding 2-settings 'php bin/console mautic:whitelabel' console mautic:whitelabel
grep -vP '\t(docroot/)?media/whitelabel/' "$work/names" > "$work/elsewhere" || true
expect_empty "$work/elsewhere" 'mautic:whitelabel changed files outside media/whitelabel.'
save_pages branded
compare_pages plugin branded > "$out/3-branding-pages.diff"
{
    printf '\n### Contents of the files\n'
    block diff "$out/3-branding-files.diff"
    printf '\n### Pages\n'
    block diff "$out/3-branding-pages.diff"
} >> "$report"

step 4-reset 3-branding 'php bin/console mautic:whitelabel --reset' console mautic:whitelabel --reset
save_pages reset
files diff --no-renames --name-status 2-settings 4-reset > "$work/left"
compare_pages stock reset > "$out/4-reset-pages.diff"
expect_empty "$work/left" 'Files are different after --reset than before the branding.'
expect_empty "$out/4-reset-pages.diff" 'Pages are different after --reset than without the plugin.'
{
    printf '\n### Files compared with before the branding\n'
    block text "$work/left"
    printf '\n### Pages compared with Mautic without the plugin\n'
    block diff "$out/4-reset-pages.diff"
} >> "$report"

echo "The report is in $report."

if [[ -s "$work/problems" ]]; then
    {
        printf '# Problems\n\n'
        sed 's/^/- /' "$work/problems"
        printf '\n'
        cat "$report"
    } > "$work/report.md"
    cp "$work/report.md" "$report"
    printf '\nProblems:\n' >&2
    cat "$work/problems" >&2
    exit 1
fi
