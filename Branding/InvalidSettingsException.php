<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Branding;

final class InvalidSettingsException extends \RuntimeException
{
    /**
     * @param non-empty-list<string> $errors
     */
    public function __construct(public readonly array $errors)
    {
        parent::__construct(implode("\n", $errors));
    }
}
