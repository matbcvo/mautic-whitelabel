<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Branding;

use Mautic\CoreBundle\Helper\PathsHelper;
use Symfony\Component\Filesystem\Filesystem;

/**
 * Publishes the branding to media/whitelabel and reads it back.
 *
 * File names contain a hash of the content, so browsers never show an old version, and the
 * manifest is replaced last, so visitors get either the old branding or the new one.
 */
final class BrandingStore
{
    private const DIRECTORY = 'whitelabel';
    private const MANIFEST  = 'manifest.json';

    private readonly string $directory;
    private readonly string $webPath;
    private readonly Filesystem $filesystem;
    private Branding|false|null $current = null;

    /**
     * @param string $mediaDir     absolute path of Mautic's media directory
     * @param string $mediaWebPath the same directory relative to the web root
     */
    public function __construct(string $mediaDir, string $mediaWebPath)
    {
        $this->directory  = $mediaDir.'/'.self::DIRECTORY;
        $this->webPath    = trim($mediaWebPath, '/').'/'.self::DIRECTORY;
        $this->filesystem = new Filesystem();
    }

    public static function fromPathsHelper(PathsHelper $paths): self
    {
        return new self($paths->getMediaPath(), $paths->getSystemPath('media', false));
    }

    public function directory(): string
    {
        return $this->directory;
    }

    public function webPath(string $file): string
    {
        return $this->webPath.'/'.$file;
    }

    /**
     * The published branding, or null when Mautic should look like Mautic.
     */
    public function current(): ?Branding
    {
        return ($this->current ??= $this->read() ?? false) ?: null;
    }

    public function publish(Settings $settings): void
    {
        $images = [];
        foreach (['LOGO', 'LOGO_DARK', 'LOGO_SMALL', 'LOGIN_LOGO', 'FAVICON', 'TOUCH_ICON'] as $name) {
            if ($image = $settings->image($name)) {
                $images[$name] = $this->write(
                    strtolower(str_replace('_', '-', $name)),
                    $image->extension,
                    $this->contents($image->path)
                );
            }
        }

        $css = (new Stylesheet())->build($settings, $images);
        if ($customCss = $settings->text('CUSTOM_CSS')) {
            $css .= "\n/* WHITELABEL_CUSTOM_CSS */\n".$this->contents($customCss);
        }
        $stylesheet = $this->write('whitelabel', 'css', $css);

        $icons = [];
        foreach (['FAVICON' => 'icon', 'TOUCH_ICON' => 'apple-touch-icon'] as $name => $rel) {
            if (isset($images[$name]) && $image = $settings->image($name)) {
                $icons[] = ['rel' => $rel, 'file' => $images[$name], 'type' => $image->mimeType];
            }
        }

        $this->filesystem->dumpFile($this->directory.'/'.self::MANIFEST, json_encode([
            'brand'      => $settings->text('BRAND'),
            'footer'     => $settings->text('FOOTER'),
            'stylesheet' => $stylesheet,
            'icons'      => $icons,
        ], JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        $this->removeAllExcept([...array_values($images), $stylesheet, self::MANIFEST]);
        $this->current = null;
    }

    public function reset(): void
    {
        $this->filesystem->remove($this->directory);
        $this->current = null;
    }

    private function read(): ?Branding
    {
        $json = @file_get_contents($this->directory.'/'.self::MANIFEST);
        $data = false === $json ? null : json_decode($json, true);

        // A damaged manifest must not take the whole of Mautic down.
        if (!is_array($data) || !is_string($data['stylesheet'] ?? null)) {
            return null;
        }

        return new Branding($data['brand'] ?? null, $data['footer'] ?? null, $data['stylesheet'], $data['icons'] ?? []);
    }

    private function write(string $name, string $extension, string $contents): string
    {
        $file = sprintf('%s-%s.%s', $name, substr(hash('sha256', $contents), 0, 12), $extension);
        $this->filesystem->dumpFile($this->directory.'/'.$file, $contents);

        return $file;
    }

    private function contents(string $path): string
    {
        $contents = file_get_contents($path);
        if (false === $contents) {
            throw new \RuntimeException(sprintf('Could not read "%s".', $path));
        }

        return $contents;
    }

    /**
     * @param list<string> $keep
     */
    private function removeAllExcept(array $keep): void
    {
        foreach (scandir($this->directory) ?: [] as $file) {
            if (!in_array($file, ['.', '..', ...$keep], true)) {
                $this->filesystem->remove($this->directory.'/'.$file);
            }
        }
    }
}
