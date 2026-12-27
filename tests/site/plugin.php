<?php

declare(strict_types=1);

/*
 * Runs .env texts, a JSON list on standard input, through the plugin's own code
 * and prints what it makes of each of them.
 */

use MauticPlugin\MauticWhitelabelBundle\Branding\InvalidSettingsException;
use MauticPlugin\MauticWhitelabelBundle\Branding\Settings;
use MauticPlugin\MauticWhitelabelBundle\Branding\Stylesheet;
use Symfony\Component\Dotenv\Dotenv;

require __DIR__.'/../../vendor/autoload.php';

$results = [];
foreach (json_decode((string) stream_get_contents(\STDIN), true, 512, \JSON_THROW_ON_ERROR) as $env) {
    $values = (new Dotenv())->parse($env);

    try {
        $settings = Settings::fromEnvironment($values, dirname(__DIR__).'/e2e');
    } catch (InvalidSettingsException) {
        $results[] = ['values' => $values, 'css' => null];
        continue;
    }

    $files = [];
    foreach (['LOGO', 'LOGO_DARK', 'LOGO_SMALL', 'LOGIN_LOGO', 'FAVICON', 'TOUCH_ICON'] as $name) {
        if ($settings->image($name)) {
            $files[$name] = strtolower($name).'.svg';
        }
    }
    $results[] = ['values' => $values, 'css' => (new Stylesheet())->build($settings, $files)];
}

echo json_encode($results, \JSON_THROW_ON_ERROR);
