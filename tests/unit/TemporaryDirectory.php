<?php

declare(strict_types=1);

namespace MauticPlugin\MauticWhitelabelBundle\Tests;

use PHPUnit\Framework\Attributes\After;
use PHPUnit\Framework\Attributes\Before;
use Symfony\Component\Filesystem\Filesystem;

trait TemporaryDirectory
{
    private string $dir;

    #[Before]
    protected function createDirectory(): void
    {
        $this->dir = sys_get_temp_dir().'/whitelabel-'.bin2hex(random_bytes(6));
        mkdir($this->dir);
    }

    #[After]
    protected function removeDirectory(): void
    {
        (new Filesystem())->remove($this->dir);
    }

    private function file(string $name, string $contents): string
    {
        file_put_contents($this->dir.'/'.$name, $contents);

        return $this->dir.'/'.$name;
    }

    private function svg(string $name, string $attributes = 'viewBox="0 0 300 100"'): string
    {
        return $this->file($name, "<svg xmlns=\"http://www.w3.org/2000/svg\" $attributes></svg>");
    }
}
