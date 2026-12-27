<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Branding;

/**
 * Puts the branding into the <head> of a page of the Mautic application.
 */
final class PageBrander
{
    /**
     * Only Mautic's own pages load this stylesheet. Landing pages, forms and emails belong to the user.
     */
    private const APPLICATION_STYLESHEET = '~<link\b[^>]*\bhref="[^"]*/css/app(?:-[\w-]+)?\.css[^>]*\bdata-source="mautic"~';

    /**
     * @param \Closure(string): string $url turns the name of a published file into its URL
     */
    public function apply(string $html, Branding $branding, \Closure $url): string
    {
        $headEnd = stripos($html, '</head>');
        if (false === $headEnd) {
            return $html;
        }

        $head = substr($html, 0, $headEnd);
        if (!preg_match(self::APPLICATION_STYLESHEET, $head)) {
            return $html;
        }

        foreach ($branding->icons as $icon) {
            $head = (string) preg_replace('~<link rel="'.preg_quote($icon['rel'], '~').'"[^>]*>\s*~', '', $head);
            $head .= sprintf("<link rel=\"%s\" type=\"%s\" href=\"%s\">\n", $icon['rel'], $icon['type'], $this->escape($url($icon['file'])));
        }

        $head .= sprintf("<link rel=\"stylesheet\" href=\"%s\" data-source=\"whitelabel\">\n", $this->escape($url($branding->stylesheet)));

        if (null !== $branding->brand) {
            $head = $this->brandTitle($head, $branding->brand);
        }

        return $head.substr($html, $headEnd);
    }

    private function brandTitle(string $head, string $brand): string
    {
        $head = (string) preg_replace_callback(
            '~(<title>.*?)\bMautic(\s*</title>)~s',
            fn (array $matches): string => $matches[1].$this->escape($brand).$matches[2],
            $head,
            1
        );

        // Mautic's JavaScript writes "... | Mautic" into the title when it loads a page with Ajax.
        return $head.sprintf(
            <<<'HTML'
                <script data-source="whitelabel">
                new MutationObserver(function () {
                    var title = document.title.replace(/\| Mautic$/, function () { return '| ' + %s; });
                    if (title !== document.title) { document.title = title; }
                }).observe(document.querySelector('title'), {childList: true});
                </script>

                HTML,
            json_encode($brand, JSON_THROW_ON_ERROR | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT)
        );
    }

    private function escape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES);
    }
}
