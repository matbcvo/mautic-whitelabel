<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Tests;

use MauticPlugin\MauticWhitelabelBundle\Branding\InvalidSettingsException;
use MauticPlugin\MauticWhitelabelBundle\Branding\Settings;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class SettingsTest extends TestCase
{
    use TemporaryDirectory;

    public function testReadsOnlyItsOwnVariables(): void
    {
        $this->svg('logo.svg');

        $settings = Settings::fromEnvironment([
            'APP_ENV'                  => 'prod',
            'argc'                     => 2,
            'WHITELABEL_BRAND'         => ' Example ',
            'WHITELABEL_PRIMARY_COLOR' => '#FA0',
            'WHITELABEL_LOGO'          => 'logo.svg',
            'WHITELABEL_LOGO_WIDTH'    => '150px',
            'WHITELABEL_FOOTER'        => '',
        ], $this->dir);

        self::assertSame([
            'WHITELABEL_BRAND'         => 'Example',
            'WHITELABEL_PRIMARY_COLOR' => '#ffaa00',
            'WHITELABEL_LOGO'          => $this->dir.'/logo.svg',
            'WHITELABEL_LOGO_WIDTH'    => '150',
        ], $settings->describe());
        self::assertSame([], $settings->warnings);
        self::assertSame(3.0, $settings->image('LOGO')?->ratio);
        self::assertNull($settings->text('FOOTER'));
    }

    public function testReportsEveryProblemAtOnce(): void
    {
        try {
            Settings::fromEnvironment([
                'WHITELABEL_PRIMARY_COLOR' => 'blue',
                'WHITELABEL_LOGO'          => 'missing.svg',
                'WHITELABEL_LOGO_WIDTH'    => 'wide',
            ], $this->dir);
            self::fail('The settings should have been refused.');
        } catch (InvalidSettingsException $e) {
            self::assertCount(3, $e->errors);
            self::assertStringContainsString('WHITELABEL_PRIMARY_COLOR: "blue" is not a hex color', $e->errors[0]);
            self::assertStringContainsString('missing.svg" does not exist', $e->errors[1]);
            self::assertStringContainsString('WHITELABEL_LOGO_WIDTH', $e->errors[2]);
        }
    }

    #[TestWith(['<b>Example</b>'])]
    #[TestWith(['Example "Inc"'])]
    #[TestWith(["Example\nInc"])]
    public function testRefusesMarkupInTexts(string $brand): void
    {
        $this->expectException(InvalidSettingsException::class);
        Settings::fromEnvironment(['WHITELABEL_BRAND' => $brand], $this->dir);
    }

    #[TestWith(['LOGO', 'logo.png'])]
    #[TestWith(['LOGO', 'logo.svg'])]
    #[TestWith(['LOGO', 'logo.php'])]
    #[TestWith(['FAVICON', 'icon.gif'])]
    public function testRefusesFilesThatAreNotTheRightKindOfImage(string $setting, string $file): void
    {
        $this->file($file, '<?php echo "not an image";');

        $this->expectException(InvalidSettingsException::class);
        Settings::fromEnvironment(["WHITELABEL_$setting" => $file], $this->dir);
    }

    public function testWarnsAboutTyposAndUnquotedColors(): void
    {
        $settings = Settings::fromEnvironment([
            'WHITELABEL_PRIMARY_COLOUR' => '#fff',
            'WHITELABEL_PRIMARY_COLOR'  => '',
        ], $this->dir);

        self::assertTrue($settings->isEmpty());
        self::assertStringContainsString('Did you mean WHITELABEL_PRIMARY_COLOR?', $settings->warnings[0]);
        self::assertStringContainsString('Put quotes around colors', $settings->warnings[1]);
    }
}
