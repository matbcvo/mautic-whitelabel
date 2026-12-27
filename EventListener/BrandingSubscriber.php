<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\EventListener;

use Mautic\CoreBundle\Twig\Helper\AssetsHelper;
use MauticPlugin\MauticWhitelabelBundle\Branding\BrandingStore;
use MauticPlugin\MauticWhitelabelBundle\Branding\PageBrander;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpKernel\Event\ResponseEvent;
use Symfony\Component\HttpKernel\KernelEvents;

final readonly class BrandingSubscriber implements EventSubscriberInterface
{
    public function __construct(
        private BrandingStore $store,
        private AssetsHelper $assets,
    ) {
    }

    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::RESPONSE => 'brandPage'];
    }

    public function brandPage(ResponseEvent $event): void
    {
        $response = $event->getResponse();

        if (!$event->isMainRequest()
            || !str_starts_with($response->headers->get('Content-Type') ?? 'text/html', 'text/html')
            || !($branding = $this->store->current())
            || !($html = $response->getContent())
        ) {
            return;
        }

        $url     = fn (string $file): string => $this->assets->getUrl($this->store->webPath($file));
        $branded = (new PageBrander())->apply($html, $branding, $url);

        if ($branded !== $html) {
            $response->setContent($branded);
            $response->headers->remove('Content-Length');
        }
    }
}
