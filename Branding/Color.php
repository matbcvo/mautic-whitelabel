<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Branding;

final readonly class Color
{
    /** Minimum contrast for normal text, WCAG 2 level AA. */
    private const READABLE = 4.5;

    private function __construct(
        private int $red,
        private int $green,
        private int $blue,
    ) {
    }

    /**
     * Accepts #rgb and #rrggbb. The # is optional because an unquoted one can start a comment in .env files.
     */
    public static function fromHex(string $hex): self
    {
        if (!preg_match('/^#?([0-9a-f]{3}|[0-9a-f]{6})$/iD', $hex, $matches)) {
            throw new \InvalidArgumentException(sprintf('"%s" is not a hex color such as "#1a73e8"', $hex));
        }

        $digits = $matches[1];
        if (3 === strlen($digits)) {
            $digits = $digits[0].$digits[0].$digits[1].$digits[1].$digits[2].$digits[2];
        }

        return new self((int) hexdec(substr($digits, 0, 2)), (int) hexdec(substr($digits, 2, 2)), (int) hexdec(substr($digits, 4, 2)));
    }

    public function toHex(): string
    {
        return sprintf('#%02x%02x%02x', $this->red, $this->green, $this->blue);
    }

    /**
     * Shifts the HSL lightness by percentage points, like lighten() and darken() in Mautic's own stylesheets.
     */
    public function lighten(float $points): self
    {
        [$hue, $saturation, $lightness] = $this->toHsl();

        return self::fromHsl($hue, $saturation, max(0.0, min(1.0, $lightness + $points / 100)));
    }

    /**
     * Blends in the given share (0 to 1) of another color.
     */
    public function mix(self $other, float $share): self
    {
        $blend = static fn (int $a, int $b): int => (int) round($a + ($b - $a) * $share);

        return new self($blend($this->red, $other->red), $blend($this->green, $other->green), $blend($this->blue, $other->blue));
    }

    /**
     * Black or white, whichever is easier to read on this color.
     */
    public function textColor(): self
    {
        $white = new self(255, 255, 255);
        $black = new self(0, 0, 0);

        return $this->contrast($white) >= self::READABLE || $this->contrast($white) >= $this->contrast($black) ? $white : $black;
    }

    /**
     * This color, made darker or lighter only as far as needed to be readable as text on the background.
     */
    public function readableOn(self $background): self
    {
        $step  = 0.5 > $background->luminance() ? 2 : -2;
        $color = $this;

        for ($i = 0; $i < 50 && $color->contrast($background) < self::READABLE; ++$i) {
            $color = $color->lighten($step);
        }

        return $color;
    }

    public function contrast(self $other): float
    {
        $a = $this->luminance() + 0.05;
        $b = $other->luminance() + 0.05;

        return max($a, $b) / min($a, $b);
    }

    private function luminance(): float
    {
        $linear = static function (int $channel): float {
            $value = $channel / 255;

            return $value <= 0.03928 ? $value / 12.92 : (($value + 0.055) / 1.055) ** 2.4;
        };

        return 0.2126 * $linear($this->red) + 0.7152 * $linear($this->green) + 0.0722 * $linear($this->blue);
    }

    /**
     * @return array{float, float, float}
     */
    private function toHsl(): array
    {
        $red   = $this->red / 255;
        $green = $this->green / 255;
        $blue  = $this->blue / 255;

        $max       = max($red, $green, $blue);
        $min       = min($red, $green, $blue);
        $delta     = $max - $min;
        $lightness = ($max + $min) / 2;

        if ($delta < 1e-9) {
            return [0.0, 0.0, $lightness];
        }

        $saturation = $delta / (1 - abs(2 * $lightness - 1));
        $sector     = match ($max) {
            $red    => fmod(($green - $blue) / $delta + 6, 6),
            $green  => ($blue - $red) / $delta + 2,
            default => ($red - $green) / $delta + 4,
        };

        return [$sector * 60, $saturation, $lightness];
    }

    private static function fromHsl(float $hue, float $saturation, float $lightness): self
    {
        $amplitude = $saturation * min($lightness, 1 - $lightness);
        $channel   = static function (int $offset) use ($hue, $lightness, $amplitude): int {
            $k = fmod($offset + $hue / 30, 12);

            return (int) round(255 * ($lightness - $amplitude * max(-1, min($k - 3, 9 - $k, 1))));
        };

        return new self($channel(0), $channel(8), $channel(4));
    }
}
