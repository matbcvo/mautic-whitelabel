<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Tests;

use MauticPlugin\MauticWhitelabelBundle\Branding\Branding;
use MauticPlugin\MauticWhitelabelBundle\Branding\PageBrander;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class PageBranderTest extends TestCase
{
    private const APP_CSS = '<link rel="stylesheet" href="/media/css/app.css?v1" data-source="mautic" />';

    public function testBrandsAnApplicationPage(): void
    {
        $html = $this->apply(
            '<head><title>Contacts | Mautic</title><link rel="icon" sizes="192x192" href="/old.ico"><link rel="icon" href="/old.ico" />'
            .self::APP_CSS.'</head><body>Mautic</body>'
        );

        self::assertStringContainsString('<title>Contacts | Example &amp; Sons</title>', $html);
        self::assertStringContainsString('<link rel="icon" type="image/png" href="/w/favicon.png">', $html);
        self::assertStringNotContainsString('old.ico', $html);
        self::assertGreaterThan(strpos($html, 'app.css'), strpos($html, '/w/whitelabel.css'), 'The branding has to come last to win.');
        self::assertStringEndsWith('</head><body>Mautic</body>', $html);
    }

    #[TestWith(['Mautic fans | Mautic', 'Mautic fans | Example &amp; Sons'])]
    #[TestWith(["\n  Mautic\n ", "\n  Example &amp; Sons\n "])]
    #[TestWith(['Something else', 'Something else'])]
    public function testReplacesOnlyTheEndOfTheTitle(string $title, string $expected): void
    {
        self::assertStringContainsString(
            "<title>$expected</title>",
            $this->apply("<head><title>$title</title>".self::APP_CSS.'</head>')
        );
    }

    #[TestWith(['<head><title>Mautic</title></head><body>a landing page</body>'])]
    #[TestWith(['<head><title>Mautic</title><link rel="stylesheet" href="/themes/mine/css/app.css"></head>'])]
    #[TestWith(['{"newContent": "<div>Mautic</div>"}'])]
    public function testLeavesEverythingElseAlone(string $html): void
    {
        self::assertSame($html, $this->apply($html));
    }

    private function apply(string $html): string
    {
        $branding = new Branding('Example & Sons', null, 'whitelabel.css', [['rel' => 'icon', 'file' => 'favicon.png', 'type' => 'image/png']]);

        return (new PageBrander())->apply($html, $branding, static fn (string $file): string => '/w/'.$file);
    }
}
