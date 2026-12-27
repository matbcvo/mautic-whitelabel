<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Tests;

use MauticPlugin\MauticWhitelabelBundle\Branding\BrandingStore;
use MauticPlugin\MauticWhitelabelBundle\Branding\Settings;
use MauticPlugin\MauticWhitelabelBundle\Translation\BrandedTranslator;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;
use Symfony\Contracts\Translation\TranslatorInterface;

final class BrandedTranslatorTest extends TestCase
{
    use TemporaryDirectory;

    /**
     * @param array<string, string> $parameters
     */
    #[TestWith(['about', [], "About ACME \$1's API"])]
    #[TestWith(['deleted', ['%name%' => 'Mautic meetup'], 'Mautic meetup was deleted from ACME $1.'])]
    #[TestWith(['file', [], 'MauticExport.zip'])]
    #[TestWith(['My Mautic form', [], 'My Mautic form'])]
    #[TestWith(['mautic.core.copyright', ['%date%' => '2020'], 'Copyright 2020 ACME $1.'])]
    public function testSaysTheBrandInsteadOfMautic(string $id, array $parameters, string $expected): void
    {
        self::assertSame($expected, $this->translator(['WHITELABEL_BRAND' => 'ACME $1'])->trans($id, $parameters));
    }

    public function testUsesTheFooterText(): void
    {
        $translator = $this->translator(['WHITELABEL_FOOTER' => '© {year} Example']);

        self::assertSame('© '.date('Y').' Example', $translator->trans('mautic.core.copyright', ['%date%' => '2020']));
        self::assertSame("About Mautic's API", $translator->trans('about'));
    }

    public function testBrandsTheTextsUsedByJavaScript(): void
    {
        self::assertSame(['about' => "About Example's API"], json_decode($this->translator(['WHITELABEL_BRAND' => 'Example'])->getJsLang(), true));
    }

    public function testChangesNothingWithoutBranding(): void
    {
        self::assertSame("About Mautic's API", $this->translator([])->trans('about'));
    }

    /**
     * @param array<string, string> $environment
     */
    private function translator(array $environment): BrandedTranslator
    {
        $store = new BrandingStore($this->dir.'/media', 'media');
        if ($environment) {
            $store->publish(Settings::fromEnvironment($environment, $this->dir));
        }

        $inner = new class implements TranslatorInterface {
            /**
             * @param array<mixed> $parameters
             */
            public function trans(string $id, array $parameters = [], ?string $domain = null, ?string $locale = null): string
            {
                return strtr([
                    'about'                 => "About Mautic's API",
                    'deleted'               => '%name% was deleted from Mautic.',
                    'file'                  => 'MauticExport.zip',
                    'mautic.core.copyright' => 'Copyright %date% Mautic.',
                ][$id] ?? $id, $parameters);
            }

            public function getLocale(): string
            {
                return 'en_US';
            }
        };

        return new BrandedTranslator($inner, $store);
    }
}
