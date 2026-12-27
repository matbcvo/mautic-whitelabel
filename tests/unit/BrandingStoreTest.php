<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Tests;

use MauticPlugin\MauticWhitelabelBundle\Branding\BrandingStore;
use MauticPlugin\MauticWhitelabelBundle\Branding\Settings;
use PHPUnit\Framework\TestCase;

final class BrandingStoreTest extends TestCase
{
    use TemporaryDirectory;

    public function testPublishesAndReadsBack(): void
    {
        $this->svg('logo.svg');
        $this->svg('favicon.svg');
        $this->file('extra.css', '.extra { color: red; }');

        $branding = $this->publish([
            'WHITELABEL_BRAND'      => 'Example',
            'WHITELABEL_LOGO'       => 'logo.svg',
            'WHITELABEL_FAVICON'    => 'favicon.svg',
            'WHITELABEL_CUSTOM_CSS' => 'extra.css',
        ])->current();

        self::assertNotNull($branding);
        self::assertSame('Example', $branding->brand);
        self::assertNull($branding->footer);
        self::assertSame('image/svg+xml', $branding->icons[0]['type']);

        $css = (string) file_get_contents($this->dir.'/media/whitelabel/'.$branding->stylesheet);
        self::assertStringEndsWith('.extra { color: red; }', $css);

        // Everything the stylesheet points to has been published next to it.
        self::assertGreaterThan(0, preg_match_all('/url\("([^"]+)"\)/', $css, $matches));
        foreach ($matches[1] as $file) {
            self::assertFileExists($this->dir.'/media/whitelabel/'.$file);
        }
    }

    public function testPublishingAgainLeavesNoOldFilesBehind(): void
    {
        $this->svg('logo.svg');
        $first = $this->publish(['WHITELABEL_LOGO' => 'logo.svg', 'WHITELABEL_BRAND' => 'Example'])->current();

        $second = $this->publish(['WHITELABEL_PRIMARY_COLOR' => '#123456'])->current();

        self::assertNotNull($first);
        self::assertNotNull($second);
        self::assertNotSame($first->stylesheet, $second->stylesheet);
        self::assertNull($second->brand);
        self::assertEqualsCanonicalizing(
            ['.', '..', 'manifest.json', $second->stylesheet],
            (array) scandir($this->dir.'/media/whitelabel')
        );
    }

    public function testResetRemovesEverything(): void
    {
        $store = $this->publish(['WHITELABEL_BRAND' => 'Example']);
        $store->reset();

        self::assertNull($store->current());
        self::assertDirectoryDoesNotExist($this->dir.'/media/whitelabel');
        $store->reset();
    }

    public function testIgnoresADamagedManifest(): void
    {
        $this->publish(['WHITELABEL_BRAND' => 'Example']);
        $this->file('media/whitelabel/manifest.json', '{"brand": ');

        self::assertNull($this->store()->current());
    }

    /**
     * @param array<string, string> $environment
     */
    private function publish(array $environment): BrandingStore
    {
        $store = $this->store();
        $store->publish(Settings::fromEnvironment($environment, $this->dir));

        return $store;
    }

    private function store(): BrandingStore
    {
        return new BrandingStore($this->dir.'/media', 'media');
    }
}
