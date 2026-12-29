# Mautic Whitelabel

Give Mautic your own name, logo, colors and texts. Install it with Composer, put your branding in `.env`, run one command.

- **No core files are changed.** This is a regular Mautic plugin, so your branding stays in place when you update Mautic, and it does not need a new release for every Mautic version.
- **Safe to run.** Settings are checked first. If one is wrong, you are told which one and your site stays as it was.
- **Easy to undo.** One option brings the standard look back.

| Mautic | PHP | |
| --- | --- | --- |
| 7.x | 8.2 or newer | Supported |
| 8.x (in development) | 8.4 or newer | Tested against the development branch |

**[Try it in your browser](https://matbcvo.github.io/mautic-whitelabel/)**: pick your name, colors and logos, see them on real Mautic pages and copy the settings for `.env`. You can also import the settings you have now and adjust them.

## Installation

In the root directory of your Composer-based Mautic project:

```sh
composer require matbcvo/mautic-whitelabel
php bin/console cache:clear
```

## Usage

1. Put your logo files somewhere in the project, for example in a `branding` directory next to `composer.json`.

2. Add your settings to `.env` (or `.env.local`). All of them are optional.

   ```dotenv
   WHITELABEL_BRAND="Example"
   WHITELABEL_FOOTER="© {year} Example Ltd"
   WHITELABEL_PRIMARY_COLOR="#0f766e"
   WHITELABEL_LOGO="branding/logo.svg"
   WHITELABEL_FAVICON="branding/favicon.svg"
   ```

3. Apply them:

   ```sh
   php bin/console mautic:whitelabel
   ```

Run the command again whenever you change a setting or a logo file. There is no need to clear the cache.

If you use `composer dump-env prod`, run that first, because Mautic then no longer reads `.env` itself.

| Command | |
| --- | --- |
| `php bin/console mautic:whitelabel` | Apply the settings |
| `php bin/console mautic:whitelabel --dry-run` | Check the settings without changing anything |
| `php bin/console mautic:whitelabel --reset` | Go back to the standard look |

## Removing the plugin

```sh
php bin/console mautic:whitelabel --reset
composer remove matbcvo/mautic-whitelabel
rm -rf var/cache/prod
```

Delete the cache directory as shown, because `cache:clear` cannot start while the cache still refers to a plugin that is gone.

## Settings

Put quotes around colors, because `#` can start a comment in `.env` files. File paths are relative to the project root, or absolute.

### Texts

| Variable | |
| --- | --- |
| `WHITELABEL_BRAND` | Replaces "Mautic" in page titles and in the texts of the user interface, in every language. Also hides Mautic's mascot and its "Support Mautic" donation link |
| `WHITELABEL_FOOTER` | Replaces the copyright line. `{year}` becomes the current year |

### Colors

| Variable | |
| --- | --- |
| `WHITELABEL_PRIMARY_COLOR` | Buttons, links, icons and other accents. Lighter and darker shades and readable text colors are worked out from it |
| `WHITELABEL_HEADER_BACKGROUND` | Bar at the top |
| `WHITELABEL_SIDEBAR_BACKGROUND` | Menu on the left |
| `WHITELABEL_SIDEBAR_TEXT` | Menu text. Black or white by default, whichever is readable |
| `WHITELABEL_LOGIN_BACKGROUND` | Login page |

The primary color applies to Mautic's light and dark themes. The Solarized and Freire themes, which users can pick for themselves, keep their own colors.

### Images

| Variable | |
| --- | --- |
| `WHITELABEL_LOGO` | Logo in the header, also used on the login page |
| `WHITELABEL_LOGO_WIDTH` | Its width in pixels. Default: 130 |
| `WHITELABEL_LOGO_DARK` | Header logo for the dark themes |
| `WHITELABEL_LOGO_SMALL` | Square logo for the header on phones |
| `WHITELABEL_LOGIN_LOGO` | Different logo for the login page |
| `WHITELABEL_LOGIN_LOGO_WIDTH` | Its width in pixels. Default: 200 |
| `WHITELABEL_FAVICON` | Browser tab icon: svg, png or ico |
| `WHITELABEL_TOUCH_ICON` | Icon for phone home screens: png, 180 × 180 |

Logos can be svg, png, jpg, gif or webp.

### Anything else

| Variable | |
| --- | --- |
| `WHITELABEL_CUSTOM_CSS` | A CSS file that is added after everything else |

## Good to know

- Your landing pages, forms and emails are not touched, and neither are names and texts that you typed in yourself.
- The result is written to `media/whitelabel` in the web root. If you deploy to a fresh directory each time, run the command as part of the deployment.
- The user invitation email in recent Mautic 7 versions has the name "Mautic" fixed in its template. To change it, copy `app/bundles/UserBundle/Resources/views/Email/invite.html.twig` to `themes/system/UserBundle/Resources/views/Email/invite.html.twig`, edit the copy and clear the cache.

## Coming from mautic-whitelabeler

This plugin is inspired by [nickian/mautic-whitelabeler](https://github.com/nickian/mautic-whitelabeler). Do not copy whitelabeled core files over when you upgrade Mautic: start from the original ones and move the values in your `config.json` to `.env`.

| `config.json` | `.env` |
| --- | --- |
| `company` | `WHITELABEL_BRAND` |
| `footer_prefix`, `footer` | `WHITELABEL_FOOTER` (plain text, without HTML) |
| `primary` | `WHITELABEL_PRIMARY_COLOR` |
| `hover`, `active_icon` | Not needed, worked out from the primary color |
| `logo_bg` | `WHITELABEL_HEADER_BACKGROUND` (the logo is now in the header) |
| `sidebar_bg` | `WHITELABEL_SIDEBAR_BACKGROUND` |
| `sidebar_link` | `WHITELABEL_SIDEBAR_TEXT` |
| `sidebar_link_hover`, `sidebar_submenu_bg`, `sidebar_divider`, `divider_left`, `submenu_bullet_*` | Not needed, worked out from the sidebar colors |
| `sidebar_logo`, `sidebar_logo_width` | `WHITELABEL_LOGO`, `WHITELABEL_LOGO_WIDTH` |
| `login_logo`, `login_logo_width` | `WHITELABEL_LOGIN_LOGO`, `WHITELABEL_LOGIN_LOGO_WIDTH` |
| `*_margin_*` | `WHITELABEL_CUSTOM_CSS`, if you need it |
| `favicon` | `WHITELABEL_FAVICON` |

The old image files are in the `assets` directory of mautic-whitelabeler.

## Development

```sh
composer install
composer test       # unit tests
composer phpstan    # static analysis
composer cs-fix     # code style
```

The browser tests run against a real Mautic. With [DDEV](https://ddev.com), `ddev start` installs the newest Mautic 7 in `.mautic` with the plugin in it, at https://mautic-whitelabel-dev.ddev.site (user `admin`, password `Maut1cR0cks!`).

```sh
npm install
npx playwright install chromium

MAUTIC_DIR=.mautic \
MAUTIC_URL=https://mautic-whitelabel-dev.ddev.site \
MAUTIC_CONSOLE="ddev exec -d /var/www/html/.mautic php bin/console" \
npm run e2e
```

Add `BROWSER_CHANNEL=chrome` to use the Chrome you already have. After changing the plugin, install it again with `ddev exec tests/e2e/install-plugin.sh .mautic`.

To see exactly what the plugin changes in Mautic, open the summary of a [CI run](https://github.com/matbcvo/mautic-whitelabel/actions/workflows/ci.yml). For every tested version it shows the differences in files, database and pages after installing the plugin, after `mautic:whitelabel` and after `--reset`. The run fails when the plugin changes the database or files outside `media/whitelabel`, or when `--reset` does not bring everything back. `tests/e2e/diff.sh` makes that report from a Mautic without the plugin.

The [settings composer](https://matbcvo.github.io/mautic-whitelabel/) is in `site`. It previews pages saved from real installations of Mautic 7.2, the last release with the old login page, and of the newest release. The saved pages are not kept in this repository. With DDEV running:

```sh
ddev exec -d /var/www/html/.mautic php bin/console mautic:whitelabel --reset
MAUTIC_URL=https://mautic-whitelabel-dev.ddev.site npm run site:capture -- 7.3   # the version of that Mautic
npm run site        # http://127.0.0.1:8090
npm run site:test
```

`site/branding.js` repeats the rules of the PHP classes in `Branding`. When you change one, change the other: a test compares the two.

GitHub Actions runs all of this for the oldest supported Mautic, the newest release and the Mautic 8 development branch, and repeats it every week to catch changes in new Mautic releases.

## About Mautic

Mautic is developed by the Mautic community and licensed under the GPL-3.0. This plugin is an independent project, not affiliated with or endorsed by Mautic.

Whitelabeling changes how Mautic looks, not who made it or how it is licensed. If you give someone a copy of Mautic, branded or not, the GPL still applies: they get the same rights, including access to the source code, and the copyright and license notices in the code have to stay.

If Mautic is useful to your business, please consider [supporting the project](https://mau.tc/support).

## License

[MIT](LICENSE)
