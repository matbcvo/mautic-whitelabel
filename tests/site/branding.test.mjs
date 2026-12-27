import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { envFile, parseEnv, PREFIX, problem, stylesheet, svgRatio, TYPES } from '../../site/branding.js';

const root = new URL('../../', import.meta.url).pathname;

function plugin(envs) {
  const output = execFileSync('php', [`${root}tests/site/plugin.php`], { input: JSON.stringify(envs), maxBuffer: 1e9 });
  return JSON.parse(output);
}

function preview(values) {
  const files = {};
  const ratios = {};
  for (const name of Object.keys(TYPES).filter((name) => TYPES[name] === 'image' && values[name])) {
    files[name] = `${name.toLowerCase()}.svg`;
    ratios[name] = svgRatio(readFileSync(`${root}tests/e2e/${values[name]}`, 'utf8'));
  }
  return stylesheet(values, files, ratios);
}

// The same "random" settings on every run.
let seed = 1;
const random = (limit) => (seed = (seed * 48271) % 2147483647) % limit;
const color = () => '#' + random(0x1000000).toString(16).padStart(6, '0');
const choices = {
  BRAND: () => 'Example',
  FOOTER: () => '© {year} Example',
  LOGO: () => 'branding/logo.svg',
  LOGO_DARK: () => 'branding/logo-dark.svg',
  LOGO_SMALL: () => 'branding/favicon.svg',
  LOGIN_LOGO: () => 'branding/favicon.svg',
  LOGO_WIDTH: () => String(1 + random(300)),
  LOGIN_LOGO_WIDTH: () => `${1 + random(300)}px`,
};

test('the preview uses the same stylesheet as the plugin', () => {
  const cases = [{}, { PRIMARY_COLOR: '#fff' }, { PRIMARY_COLOR: '000' }, { PRIMARY_COLOR: '#808080' }];
  for (let i = 0; i < 2000; i++) {
    const values = {};
    for (const name of Object.keys(TYPES)) {
      const choose = TYPES[name] === 'color' ? color : choices[name];
      if (choose && random(2)) values[name] = choose();
    }
    cases.push(values);
  }

  const results = plugin(cases.map(envFile));
  assert.equal(results.length, cases.length);
  cases.forEach((values, i) => assert.equal(preview(values), results[i].css, JSON.stringify(values)));
});

test('.env lines give back what was typed', () => {
  const texts = ['Example', "Tom's", '$HOME', "Tom's $HOME", 'a ${HOME} b', '$(id)', "it's $(id)", '100% # not a comment', '© {year} Äkta', '`id`', 'a=b'];
  const paths = ['branding/my logo.svg', 'branding/a"b.svg', "branding/a'b\"$c.svg", 'branding/a\\b.svg'];
  const cases = [...texts.map((BRAND) => ({ BRAND })), ...paths.map((LOGO) => ({ LOGO }))];

  plugin(cases.map(envFile)).forEach(({ values }, i) => {
    const [name, value] = Object.entries(cases[i])[0];
    assert.deepEqual(values, { [PREFIX + name]: value });
    assert.deepEqual(parseEnv(envFile(cases[i])), { values: cases[i], unknown: [], variables: [] });
  });
});

test('an .env file is read in the same way', () => {
  const lines = [
    'Acme', '"Two words"', "'Two words'", 'plain # comment', '"quoted" # comment', "'quoted' # comment", 'a#b', '', '   ', '# comment', '"#abc"',
    '"a \\"b\\" c"', "'a\\b'", '"a\\\\b"', '"\\$5"', "'$5'", '"$5"', '"5 $"', "It\\'s", '"It\'s"', '"a"b\'c\'', '"© {year} Ä"', '"tail"   ', 'branding/logo.svg   ',
  ].map((value) => `OTHER="x"\nWHITELABEL_BRAND=${value}\nLAST=1\n`);
  lines.push('export WHITELABEL_BRAND="exported"', 'WHITELABEL_BRAND=one\nWHITELABEL_BRAND=two', '#WHITELABEL_BRAND=off\n', 'WHITELABEL_BRAND="crlf"\r\nOTHER=1\r\n');

  plugin(lines).forEach(({ values }, i) => {
    assert.equal(parseEnv(lines[i]).values.BRAND, values.WHITELABEL_BRAND?.trim(), lines[i]);
  });
});

test('importing copes with what the plugin would not', () => {
  assert.deepEqual(parseEnv('WHITELABEL_PRIMARY_COLOR=#1a73e8\nWHITELABEL_COLOUR="x"\nWHITELABEL_BRAND="${APP_NAME}"\nWHITELABEL_FOOTER="$(date) x"\n'), {
    values: { PRIMARY_COLOR: '#1a73e8', BRAND: '${APP_NAME}', FOOTER: '$(date) x' },
    unknown: ['COLOUR'],
    variables: ['BRAND', 'FOOTER'],
  });
});

test('the same values are refused', () => {
  const cases = [
    ...['a <b>', 'a "b"', 'a\\b', 'a & b', "it's"].map((value) => ['BRAND', value]),
    ...['#12345', 'teal', '#12g', '#1234567', '#ABC', 'abcdef'].map((value) => ['PRIMARY_COLOR', value]),
    ...['0', '-1', '1.5', '12345', '10em', '9999', '20px', '20 px'].map((value) => ['LOGO_WIDTH', value]),
  ];

  plugin(cases.map(([name, value]) => envFile({ [name]: value }))).forEach(({ css }, i) => {
    assert.equal(problem(...cases[i]) !== null, css === null, cases[i].join(' = '));
  });
});
