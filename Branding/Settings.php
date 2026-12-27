<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Branding;

/**
 * The validated WHITELABEL_* environment variables.
 */
final readonly class Settings
{
    public const PREFIX = 'WHITELABEL_';

    private const LOGO_TYPES = ['svg', 'png', 'jpg', 'jpeg', 'gif', 'webp'];
    private const ICON_TYPES = ['ico', 'png', 'svg'];

    /**
     * Every supported variable, without the prefix.
     */
    private const TYPES = [
        'BRAND'              => 'text',
        'FOOTER'             => 'text',
        'PRIMARY_COLOR'      => 'color',
        'HEADER_BACKGROUND'  => 'color',
        'SIDEBAR_BACKGROUND' => 'color',
        'SIDEBAR_TEXT'       => 'color',
        'LOGIN_BACKGROUND'   => 'color',
        'LOGO'               => 'logo',
        'LOGO_DARK'          => 'logo',
        'LOGO_SMALL'         => 'logo',
        'LOGO_WIDTH'         => 'pixels',
        'LOGIN_LOGO'         => 'logo',
        'LOGIN_LOGO_WIDTH'   => 'pixels',
        'FAVICON'            => 'icon',
        'TOUCH_ICON'         => 'touch icon',
        'CUSTOM_CSS'         => 'stylesheet',
    ];

    /**
     * @param array<string, string|int|Color|Image> $values
     * @param list<string>                          $warnings
     */
    private function __construct(
        private array $values,
        public array $warnings,
    ) {
    }

    /**
     * @param array<array-key, mixed> $environment
     * @param string                  $projectDir  directory that relative file paths start from
     *
     * @throws InvalidSettingsException listing every problem at once
     */
    public static function fromEnvironment(array $environment, string $projectDir): self
    {
        $values = $errors = $warnings = [];

        foreach ($environment as $variable => $value) {
            if (!is_string($variable) || !str_starts_with($variable, self::PREFIX) || !is_string($value)) {
                continue;
            }

            $name  = substr($variable, strlen(self::PREFIX));
            $value = trim($value);

            if (!isset(self::TYPES[$name])) {
                $warnings[] = sprintf('%s is not a known setting and was ignored.%s', $variable, self::suggest($name));
                continue;
            }

            if ('' === $value) {
                if ('color' === self::TYPES[$name]) {
                    $warnings[] = sprintf('%s is empty. Put quotes around colors in .env: %s="#1a73e8"', $variable, $variable);
                }
                continue;
            }

            try {
                $values[$name] = self::parse(self::TYPES[$name], $value, $projectDir);
            } catch (\InvalidArgumentException $e) {
                $errors[] = sprintf('%s: %s.', $variable, $e->getMessage());
            }
        }

        if ($errors) {
            throw new InvalidSettingsException($errors);
        }

        return new self($values, $warnings);
    }

    public function isEmpty(): bool
    {
        return [] === $this->values;
    }

    public function text(string $name): ?string
    {
        $value = $this->values[$name] ?? null;

        return is_string($value) ? $value : null;
    }

    public function pixels(string $name, int $default): int
    {
        $value = $this->values[$name] ?? null;

        return is_int($value) ? $value : $default;
    }

    public function color(string $name): ?Color
    {
        $value = $this->values[$name] ?? null;

        return $value instanceof Color ? $value : null;
    }

    public function image(string $name): ?Image
    {
        $value = $this->values[$name] ?? null;

        return $value instanceof Image ? $value : null;
    }

    /**
     * @return array<string, string> variable => value, in documentation order
     */
    public function describe(): array
    {
        $rows = [];
        foreach (array_keys(self::TYPES) as $name) {
            $value = $this->values[$name] ?? null;
            if (null !== $value) {
                $rows[self::PREFIX.$name] = match (true) {
                    $value instanceof Color => $value->toHex(),
                    $value instanceof Image => $value->path,
                    default                 => (string) $value,
                };
            }
        }

        return $rows;
    }

    private static function parse(string $type, string $value, string $projectDir): string|int|Color|Image
    {
        return match ($type) {
            'text'       => self::parseText($value),
            'color'      => Color::fromHex($value),
            'pixels'     => self::parsePixels($value),
            'logo'       => Image::fromFile(self::absolutePath($value, $projectDir), self::LOGO_TYPES),
            'icon'       => Image::fromFile(self::absolutePath($value, $projectDir), self::ICON_TYPES),
            'touch icon' => Image::fromFile(self::absolutePath($value, $projectDir), ['png']),
            default      => self::parseStylesheet(self::absolutePath($value, $projectDir)),
        };
    }

    /**
     * Mautic prints some translations without escaping them, so markup has to be kept out here.
     */
    private static function parseText(string $value): string
    {
        if (preg_match('/[<>"\\\\\x00-\x1f]/', $value)) {
            throw new \InvalidArgumentException('must be plain text on one line, without < > " or \\');
        }

        return $value;
    }

    private static function parsePixels(string $value): int
    {
        if (!preg_match('/^(\d{1,4})(px)?$/D', $value, $matches) || 0 === (int) $matches[1]) {
            throw new \InvalidArgumentException(sprintf('"%s" is not a size in pixels such as "130"', $value));
        }

        return (int) $matches[1];
    }

    private static function parseStylesheet(string $path): string
    {
        if (!is_file($path) || !is_readable($path)) {
            throw new \InvalidArgumentException(sprintf('file "%s" does not exist or is not readable', $path));
        }

        return $path;
    }

    private static function absolutePath(string $path, string $projectDir): string
    {
        return str_starts_with($path, '/') || preg_match('~^[a-z]:[\\\\/]~i', $path) ? $path : $projectDir.'/'.$path;
    }

    private static function suggest(string $name): string
    {
        foreach (array_keys(self::TYPES) as $known) {
            if (levenshtein($name, $known) <= 3) {
                return sprintf(' Did you mean %s?', self::PREFIX.$known);
            }
        }

        return '';
    }
}
