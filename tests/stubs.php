<?php

declare(strict_types=1);

/*
 * The few Mautic classes the plugin builds on, so that static analysis and unit tests
 * run without installing Mautic. The end-to-end tests cover the real ones.
 */

namespace Mautic\PluginBundle\Bundle {
    if (!class_exists(PluginBundleBase::class)) {
        abstract class PluginBundleBase extends \Symfony\Component\HttpKernel\Bundle\Bundle
        {
        }
    }
}

namespace Mautic\CoreBundle\Helper {
    if (!class_exists(PathsHelper::class)) {
        class PathsHelper
        {
            public function __construct(private readonly string $root = '')
            {
            }

            public function getMediaPath(): string
            {
                return $this->root.'/media';
            }

            public function getSystemPath(string $name, bool $fullPath = false): string
            {
                return $fullPath ? $this->root.'/'.$name : $name;
            }

            public function getVendorRootPath(): string
            {
                return $this->root;
            }
        }
    }
}

namespace Mautic\CoreBundle\Twig\Helper {
    if (!class_exists(AssetsHelper::class)) {
        class AssetsHelper
        {
            public function getUrl(string $path): string
            {
                return '/'.$path;
            }
        }
    }
}

namespace Mautic\CoreBundle\Translation {
    use Symfony\Contracts\Translation\TranslatorInterface;

    if (!class_exists(Translator::class)) {
        class Translator implements TranslatorInterface
        {
            public function __construct(private readonly TranslatorInterface $translator)
            {
            }

            /**
             * @param array<mixed> $parameters
             */
            public function trans(string $id, array $parameters = [], ?string $domain = null, ?string $locale = null): string
            {
                return $this->translator->trans($id, $parameters, $domain, $locale);
            }

            public function getLocale(): string
            {
                return $this->translator->getLocale();
            }

            public function getJsLang(): string
            {
                return json_encode(['about' => $this->translator->trans('about')], JSON_THROW_ON_ERROR);
            }
        }
    }
}
