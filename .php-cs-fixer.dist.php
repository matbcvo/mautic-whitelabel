<?php

declare(strict_types=1);

$finder = PhpCsFixer\Finder::create()->in(__DIR__)->exclude(['vendor', 'node_modules', 'mautic', '.mautic']);

return (new PhpCsFixer\Config())
    ->setRiskyAllowed(true)
    ->setRules([
        '@Symfony'               => true,
        'declare_strict_types'   => true,
        'binary_operator_spaces' => ['operators' => ['=>' => 'align', '=' => 'align']],
        'ordered_imports'        => ['imports_order' => ['class', 'function', 'const']],
    ])
    ->setFinder($finder);
