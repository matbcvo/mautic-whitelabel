<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Command;

use Mautic\CoreBundle\Helper\PathsHelper;
use MauticPlugin\MauticWhitelabelBundle\Branding\BrandingStore;
use MauticPlugin\MauticWhitelabelBundle\Branding\InvalidSettingsException;
use MauticPlugin\MauticWhitelabelBundle\Branding\Settings;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

#[AsCommand(name: 'mautic:whitelabel', description: 'Applies the WHITELABEL_* settings from .env to Mautic')]
final class WhitelabelCommand extends Command
{
    public function __construct(
        private readonly BrandingStore $store,
        private readonly PathsHelper $paths,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this
            ->addOption('dry-run', null, InputOption::VALUE_NONE, 'Check the settings without changing anything')
            ->addOption('reset', null, InputOption::VALUE_NONE, 'Remove the branding and go back to the standard look');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io     = new SymfonyStyle($input, $output);
        $dryRun = (bool) $input->getOption('dry-run');

        if ($input->getOption('reset')) {
            if ($dryRun) {
                $io->error('Use either --reset or --dry-run, not both.');

                return Command::INVALID;
            }

            $this->store->reset();
            $io->success('The branding was removed.');

            return Command::SUCCESS;
        }

        try {
            $settings = Settings::fromEnvironment($_SERVER, $this->paths->getVendorRootPath());
        } catch (InvalidSettingsException $e) {
            $io->error(['Nothing was changed, please correct these settings:', ...$e->errors]);

            return Command::FAILURE;
        }

        foreach ($settings->warnings as $warning) {
            $io->warning($warning);
        }

        if ($settings->isEmpty()) {
            $io->error('No WHITELABEL_* settings were found in .env. Use --reset to remove existing branding.');

            return Command::FAILURE;
        }

        $rows = [];
        foreach ($settings->describe() as $variable => $value) {
            $rows[] = [$variable, $value];
        }
        $io->table(['Setting', 'Value'], $rows);

        if ($dryRun) {
            $io->success('The settings are valid. Nothing was changed.');

            return Command::SUCCESS;
        }

        $this->store->publish($settings);
        $io->success(sprintf('The branding was published to %s. Reload Mautic to see it.', $this->store->directory()));

        return Command::SUCCESS;
    }
}
