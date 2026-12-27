<?php

declare(strict_types=1);

use Mautic\CoreBundle\Helper\PathsHelper;
use Mautic\CoreBundle\Twig\Helper\AssetsHelper;
use MauticPlugin\MauticWhitelabelBundle\Branding\BrandingStore;
use MauticPlugin\MauticWhitelabelBundle\Command\WhitelabelCommand;
use MauticPlugin\MauticWhitelabelBundle\EventListener\BrandingSubscriber;
use MauticPlugin\MauticWhitelabelBundle\Translation\BrandedTranslator;
use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;

use function Symfony\Component\DependencyInjection\Loader\Configurator\service;

return static function (ContainerConfigurator $configurator): void {
    $services = $configurator->services()->defaults()->autoconfigure();

    $services->set(BrandingStore::class)
        ->factory([null, 'fromPathsHelper'])
        ->args([service(PathsHelper::class)]);

    $services->set(WhitelabelCommand::class)
        ->args([service(BrandingStore::class), service(PathsHelper::class)]);

    $services->set(BrandingSubscriber::class)
        ->args([service(BrandingStore::class), service(AssetsHelper::class)]);

    // Mautic decorates the translator with priority -100. A lower priority puts this one around it.
    $services->set(BrandedTranslator::class)
        ->decorate('translator', null, -200)
        ->args([service('.inner'), service(BrandingStore::class)]);
};
