<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Translation;

use Mautic\CoreBundle\Translation\Translator;
use MauticPlugin\MauticWhitelabelBundle\Branding\BrandingStore;
use Symfony\Contracts\Translation\TranslatorInterface;

/**
 * Says the brand name where a text of the user interface says "Mautic", in every language.
 */
final class BrandedTranslator extends Translator
{
    private const FOOTER = 'mautic.core.copyright';

    public function __construct(
        TranslatorInterface $translator,
        private readonly BrandingStore $store,
    ) {
        parent::__construct($translator);
    }

    /**
     * @param array<mixed> $parameters
     */
    public function trans(string $id, array $parameters = [], ?string $domain = null, ?string $locale = null): string
    {
        $branding = $this->store->current();

        if (null !== $branding?->footer && self::FOOTER === $id) {
            return str_replace('{year}', date('Y'), $branding->footer);
        }

        // An ID with "Mautic" in it is a text that has no translation, such as a name somebody typed in.
        if (null === $branding?->brand || str_contains($id, 'Mautic')) {
            return parent::trans($id, $parameters, $domain, $locale);
        }

        // Parameters carry user content, so they are put aside while the text around them is branded.
        $userContent = [];
        foreach ($parameters as $key => $value) {
            if ((is_string($value) || $value instanceof \Stringable) && str_contains((string) $value, 'Mautic')) {
                $placeholder               = "\u{E000}".count($userContent)."\u{E001}";
                $userContent[$placeholder] = (string) $value;
                $parameters[$key]          = $placeholder;
            }
        }

        return strtr($this->brand(parent::trans($id, $parameters, $domain, $locale), $branding->brand), $userContent);
    }

    public function getJsLang(): string
    {
        $json  = parent::getJsLang();
        $brand = $this->store->current()?->brand;

        if (null === $brand || !str_contains($json, 'Mautic')) {
            return $json;
        }

        $messages = array_map(
            fn (mixed $message): mixed => is_string($message) ? $this->brand($message, $brand) : $message,
            json_decode($json, true, 512, JSON_THROW_ON_ERROR)
        );

        return json_encode($messages, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_FORCE_OBJECT);
    }

    private function brand(string $text, string $brand): string
    {
        return str_contains($text, 'Mautic')
            ? (string) preg_replace_callback('/\bMautic\b/u', static fn (): string => $brand, $text)
            : $text;
    }
}
