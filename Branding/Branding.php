<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Branding;

/**
 * The published branding, as used on every request.
 */
final readonly class Branding
{
    /**
     * @param string                                               $stylesheet file name in the published directory
     * @param list<array{rel: string, file: string, type: string}> $icons
     */
    public function __construct(
        public ?string $brand,
        public ?string $footer,
        public string $stylesheet,
        public array $icons,
    ) {
    }
}
