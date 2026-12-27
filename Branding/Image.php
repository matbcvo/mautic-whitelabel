<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Branding;

/**
 * An image file whose content has been checked to be what its extension says.
 */
final readonly class Image
{
    private const RASTER_TYPES = [
        'png'  => 'image/png',
        'jpg'  => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'gif'  => 'image/gif',
        'webp' => 'image/webp',
        'ico'  => 'image/vnd.microsoft.icon',
    ];

    private function __construct(
        public string $path,
        public string $extension,
        public string $mimeType,
        /** Width divided by height, null when the file does not say. */
        public ?float $ratio,
    ) {
    }

    /**
     * @param list<string> $extensions
     */
    public static function fromFile(string $path, array $extensions): self
    {
        if (!is_file($path) || !is_readable($path)) {
            throw new \InvalidArgumentException(sprintf('file "%s" does not exist or is not readable', $path));
        }

        $extension = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        if (!in_array($extension, $extensions, true)) {
            throw new \InvalidArgumentException(sprintf('"%s" must be one of these file types: %s', $path, implode(', ', $extensions)));
        }

        if ('svg' === $extension) {
            return new self($path, $extension, 'image/svg+xml', self::svgRatio($path));
        }

        $size = @getimagesize($path);
        if (false === $size || $size['mime'] !== self::RASTER_TYPES[$extension]) {
            throw new \InvalidArgumentException(sprintf('"%s" is not a valid %s image', $path, $extension));
        }

        return new self($path, $extension, $size['mime'], $size[1] > 0 ? $size[0] / $size[1] : null);
    }

    private static function svgRatio(string $path): ?float
    {
        if (!preg_match('/<svg\b[^>]*>/i', (string) file_get_contents($path), $matches)) {
            throw new \InvalidArgumentException(sprintf('"%s" is not a valid svg image', $path));
        }
        $tag = $matches[0];

        if (preg_match('/\sviewBox\s*=\s*["\']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i', $tag, $box) && (float) $box[2] > 0) {
            return (float) $box[1] / (float) $box[2];
        }

        if (preg_match('/\swidth\s*=\s*["\']([\d.]+)(?:px)?["\']/i', $tag, $width)
            && preg_match('/\sheight\s*=\s*["\']([\d.]+)(?:px)?["\']/i', $tag, $height)
            && (float) $height[1] > 0) {
            return (float) $width[1] / (float) $height[1];
        }

        return null;
    }
}
