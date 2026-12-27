<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Tests;

use MauticPlugin\MauticWhitelabelBundle\Branding\Color;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class ColorTest extends TestCase
{
    #[TestWith(['#1A73E8', '#1a73e8'])]
    #[TestWith(['1a73e8', '#1a73e8'])]
    #[TestWith(['#fa0', '#ffaa00'])]
    public function testReadsHexColors(string $input, string $expected): void
    {
        self::assertSame($expected, Color::fromHex($input)->toHex());
    }

    #[TestWith(['blue'])]
    #[TestWith(['#12345'])]
    #[TestWith(['#fff;} body{display:none'])]
    #[TestWith(["#ffffff\n"])]
    public function testRejectsAnythingElse(string $input): void
    {
        $this->expectException(\InvalidArgumentException::class);
        Color::fromHex($input);
    }

    /**
     * Expected values come from Sass: lighten() and darken().
     */
    #[TestWith(['#4e5e9e', 0, '#4e5e9e'])]
    #[TestWith(['#ff0000', 20, '#ff6666'])]
    #[TestWith(['#ff0000', -20, '#990000'])]
    #[TestWith(['#808080', 10, '#9a9a9a'])]
    #[TestWith(['#ffffff', 10, '#ffffff'])]
    #[TestWith(['#000000', -10, '#000000'])]
    public function testLightensLikeSass(string $color, int $points, string $expected): void
    {
        self::assertSame($expected, Color::fromHex($color)->lighten($points)->toHex());
    }

    #[TestWith(['#ffcc00', '#000000'])]
    #[TestWith(['#1a1a2e', '#ffffff'])]
    #[TestWith(['#1a73e8', '#ffffff'])]
    public function testPicksTheReadableTextColor(string $background, string $expected): void
    {
        self::assertSame($expected, Color::fromHex($background)->textColor()->toHex());
    }

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function difficultPairs(): iterable
    {
        foreach (['#ffcc00', '#00ffff', '#ffffff', '#000000', '#1c0d82', '#808080'] as $color) {
            foreach (['#f4f4f4', '#262626'] as $background) {
                yield "$color on $background" => [$color, $background];
            }
        }
    }

    #[DataProvider('difficultPairs')]
    public function testMakesAnyColorReadable(string $color, string $background): void
    {
        $background = Color::fromHex($background);

        self::assertGreaterThanOrEqual(4.5, Color::fromHex($color)->readableOn($background)->contrast($background));
    }

    public function testKeepsAColorThatIsAlreadyReadable(): void
    {
        self::assertSame('#0f5664', Color::fromHex('#0f5664')->readableOn(Color::fromHex('#ffffff'))->toHex());
    }
}
