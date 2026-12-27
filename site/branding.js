/*
 * The rules of the plugin, for the preview: a port of Branding/Color.php, Branding/Settings.php
 * and Branding/Stylesheet.php. tests/site/branding.test.mjs checks that both give the same result.
 */

export const PREFIX = 'WHITELABEL_';

const LOGO_TYPES = ['svg', 'png', 'jpg', 'jpeg', 'gif', 'webp'];

/** Every setting, in the order in which it is written to .env. */
export const TYPES = {
  BRAND: 'text',
  FOOTER: 'text',
  PRIMARY_COLOR: 'color',
  HEADER_BACKGROUND: 'color',
  SIDEBAR_BACKGROUND: 'color',
  SIDEBAR_TEXT: 'color',
  LOGIN_BACKGROUND: 'color',
  LOGO: 'image',
  LOGO_DARK: 'image',
  LOGO_SMALL: 'image',
  LOGO_WIDTH: 'pixels',
  LOGIN_LOGO: 'image',
  LOGIN_LOGO_WIDTH: 'pixels',
  FAVICON: 'image',
  TOUCH_ICON: 'image',
  CUSTOM_CSS: 'stylesheet',
};

export const EXTENSIONS = {
  LOGO: LOGO_TYPES,
  LOGO_DARK: LOGO_TYPES,
  LOGO_SMALL: LOGO_TYPES,
  LOGIN_LOGO: LOGO_TYPES,
  FAVICON: ['ico', 'png', 'svg'],
  TOUCH_ICON: ['png'],
};

export class Color {
  constructor(red, green, blue) {
    this.channels = [red, green, blue];
  }

  /** Returns null when the text is not a color. */
  static fromHex(hex) {
    let digits = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex)?.[1];
    if (!digits) return null;
    if (digits.length === 3) digits = [...digits].map((digit) => digit + digit).join('');
    return new Color(...[0, 2, 4].map((start) => parseInt(digits.slice(start, start + 2), 16)));
  }

  toHex() {
    return '#' + this.channels.map((channel) => channel.toString(16).padStart(2, '0')).join('');
  }

  lighten(points) {
    const [hue, saturation, lightness] = this.#toHsl();
    return Color.#fromHsl(hue, saturation, Math.max(0, Math.min(1, lightness + points / 100)));
  }

  mix(other, share) {
    return new Color(...this.channels.map((a, i) => Math.round(a + (other.channels[i] - a) * share)));
  }

  textColor() {
    const white = new Color(255, 255, 255);
    const black = new Color(0, 0, 0);
    return this.contrast(white) >= 4.5 || this.contrast(white) >= this.contrast(black) ? white : black;
  }

  readableOn(background) {
    const step = background.#luminance() < 0.5 ? 2 : -2;
    let color = this;
    for (let i = 0; i < 50 && color.contrast(background) < 4.5; i++) color = color.lighten(step);
    return color;
  }

  contrast(other) {
    const a = this.#luminance() + 0.05;
    const b = other.#luminance() + 0.05;
    return Math.max(a, b) / Math.min(a, b);
  }

  #luminance() {
    const [red, green, blue] = this.channels.map((channel) => {
      const value = channel / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }

  #toHsl() {
    const [red, green, blue] = this.channels.map((channel) => channel / 255);
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const delta = max - min;
    const lightness = (max + min) / 2;
    if (delta < 1e-9) return [0, 0, lightness];

    const saturation = delta / (1 - Math.abs(2 * lightness - 1));
    let sector;
    if (max === red) sector = ((green - blue) / delta + 6) % 6;
    else if (max === green) sector = (blue - red) / delta + 2;
    else sector = (red - green) / delta + 4;
    return [sector * 60, saturation, lightness];
  }

  static #fromHsl(hue, saturation, lightness) {
    const amplitude = saturation * Math.min(lightness, 1 - lightness);
    const channel = (offset) => {
      const k = (offset + hue / 30) % 12;
      return Math.round(255 * (lightness - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    };
    return new Color(channel(0), channel(8), channel(4));
  }
}

/** Says what is wrong with the value of a text, color or pixels setting, or returns null. */
export function problem(name, value) {
  value = value.trim();
  if (value === '') return null;
  switch (TYPES[name]) {
    case 'text':
      return /[<>"\\\x00-\x1f]/.test(value) ? 'Use plain text without < > " or \\' : null;
    case 'color':
      return Color.fromHex(value) ? null : 'Use a hex color such as #1a73e8';
    case 'pixels':
      return /^\d{1,4}(px)?$/.test(value) && parseInt(value, 10) > 0 ? null : 'Use a size in pixels such as 130';
    case 'image':
      return EXTENSIONS[name].includes(value.split('.').pop().toLowerCase())
        ? null
        : `Use one of these file types: ${EXTENSIONS[name].join(', ')}`;
    default:
      return null;
  }
}

/** Width divided by height according to the <svg> tag, null when it does not say, undefined when there is no such tag. */
export function svgRatio(source) {
  const tag = /<svg\b[^>]*>/i.exec(source)?.[0];
  if (!tag) return undefined;

  const box = /\sviewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(tag);
  if (box && parseFloat(box[2]) > 0) return parseFloat(box[1]) / parseFloat(box[2]);

  const width = /\swidth\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(tag);
  const height = /\sheight\s*=\s*["']([\d.]+)(?:px)?["']/i.exec(tag);
  return width && height && parseFloat(height[1]) > 0 ? parseFloat(width[1]) / parseFloat(height[1]) : null;
}

/**
 * The lines for .env. Every value is a string; those of images are file paths.
 */
export function envFile(values) {
  return Object.keys(TYPES)
    .filter((name) => values[name]?.trim())
    .map((name) => `${PREFIX}${name}=${quote(values[name].trim())}\n`)
    .join('');
}

/** Symfony expands $ inside double quotes, and nothing inside single quotes. */
function quote(value) {
  return /[$"\\]/.test(value) && !value.includes("'") ? `'${value}'` : `"${value.replace(/[$"\\]/g, '\\$&')}"`;
}

/**
 * Finds the settings in the text of an .env file, in the way Symfony reads it.
 *
 * Returns the values of known settings, the names of unknown ones, and the names of
 * settings that refer to other variables, whose values are not known here.
 */
export function parseEnv(text) {
  const values = {};
  const unknown = new Set();
  const variables = new Set();

  for (const [, name, source] of text.matchAll(/^[ \t]*(?:export[ \t]+)?WHITELABEL_(\w+)=(.*?)\r?$/gm)) {
    if (!Object.hasOwn(TYPES, name)) {
      unknown.add(name);
      continue;
    }
    const { value, variable } = unquote(source, TYPES[name] === 'color');
    values[name] = value.trim(); // the last one counts, also when it is empty
    if (variable) variables.add(name);
    else variables.delete(name);
  }
  return { values, unknown: [...unknown], variables: [...variables] };
}

function unquote(source, isColor) {
  // Symfony takes an unquoted color for a comment. What was meant is clear, and it gets quotes when it is copied.
  const color = isColor && /^[ \t]*(#[0-9a-f]{3}(?:[0-9a-f]{3})?)[ \t]*$/i.exec(source);
  if (color) return { value: color[1], variable: false };
  if (/^[ \t]*(#.*)?$/.test(source)) return { value: '', variable: false };

  let value = '';
  let variable = false;
  // One value can have several parts: "in double quotes", 'in single quotes' and without quotes.
  for (const [part, double, single] of source.matchAll(/"((?:\\.|[^"\\])*)"|'([^']*)'|(?:\\.|[^"'\\\s]|\s+(?![\s#]|$))+|\s+#.*$/g)) {
    if (single !== undefined) {
      value += single;
    } else if (double !== undefined || !/^\s+#/.test(part)) {
      const escaped = double ?? part;
      variable ||= /(?<!\\)(?:\\\\)*\$[A-Za-z_{(]/.test(escaped);
      value += escaped.replace(/\\([$"'\\])/g, (all, character) => (character === "'" && double !== undefined ? all : character));
    }
  }
  return { value, variable };
}

/** Repeated to outweigh Mautic's own [theme][accent] selectors. */
const ROOT = ':root:root:root:root:root';
const LIGHT = `${ROOT}:not([theme]),${ROOT}[theme="light"]`;
const DARK = `${ROOT}[theme="dark"]`;

/**
 * @param values valid text, color and pixels settings as strings
 * @param files  URL of each image setting
 * @param ratios width divided by height of each image setting, if known
 */
export function stylesheet(values, files, ratios) {
  const color = (name) => (values[name]?.trim() ? Color.fromHex(values[name].trim()) : null);
  const pixels = (name, standard) => (values[name]?.trim() ? parseInt(values[name], 10) : standard);

  return (
    '/* Generated by mautic:whitelabel, do not edit. */\n' +
    primaryColor(color('PRIMARY_COLOR')) +
    header(color('HEADER_BACKGROUND'), color('SIDEBAR_BACKGROUND') !== null) +
    sidebar(color('SIDEBAR_BACKGROUND'), color('SIDEBAR_TEXT')) +
    headerLogo(files, pixels('LOGO_WIDTH', 130)) +
    login(color('LOGIN_BACKGROUND'), files, ratios, pixels('LOGIN_LOGO_WIDTH', 200)) +
    hideMautic(values.BRAND?.trim())
  );
}

function primaryColor(primary) {
  if (!primary) return '';

  const steps = [[20, 40], [30, 30], [40, 20], [50, 10], [60, 0], [70, -10], [80, -20], [90, -30], [100, -40]];
  const palette = Object.fromEntries(steps.map(([step, points]) => [`--primary-${step}`, primary.lighten(points).toHex()]));
  const lightLink = primary.readableOn(Color.fromHex('#f4f4f4'));
  const darkLink = primary.readableOn(Color.fromHex('#262626'));
  const onColor = { '--text-on-color': primary.textColor().toHex(), '--icon-on-color': primary.textColor().toHex() };

  return (
    rule(ROOT, palette) +
    rule(LIGHT, {
      ...onColor,
      '--link-primary': lightLink.toHex(),
      '--link-primary-hover': lightLink.lighten(-10).toHex(),
      '--link-secondary': lightLink.lighten(-10).toHex(),
      '--icon-interactive': lightLink.toHex(),
      '--button-tertiary': lightLink.toHex(),
    }) +
    rule(DARK, {
      ...onColor,
      '--link-primary': darkLink.toHex(),
      '--link-primary-hover': darkLink.lighten(10).toHex(),
      '--link-secondary': darkLink.toHex(),
    })
  );
}

function header(background, coloredSidebar) {
  if (!background) return coloredSidebar ? rule('#app-header.navbar', { background: 'var(--background)' }) : '';

  const text = background.textColor();
  const button = '#app-header .navbar-nav :is(a,button):not(.dropdown-menu *,:has(.mautic-brand))';
  return (
    rule('#app-header.navbar', { background: `${background.toHex()} !important` }) +
    rule(`${button},${button}>i`, { color: `${text.toHex()} !important` }) +
    rule(`${button}:is(:hover,:focus,:active,.open>*,.show)`, {
      'background-color': `${background.mix(text, 0.15).toHex()} !important`,
    })
  );
}

function sidebar(background, text) {
  const rules = {};
  if (background) {
    text ??= background.textColor();
    Object.assign(rules, {
      'background-color': 'var(--layer)',
      '--layer': background.toHex(),
      '--layer-hover': background.mix(text, 0.1).toHex(),
      '--layer-selected': background.mix(text, 0.16).toHex(),
      '--layer-accent': background.mix(text, 0.06).toHex(),
      '--layer-accent-hover': background.mix(text, 0.2).toHex(),
    });
  }
  if (text) {
    Object.assign(rules, {
      '--text-primary': text.toHex(),
      '--text-secondary': (background ? text.mix(background, 0.15) : text).toHex(),
      '--icon-interactive': text.toHex(),
    });
  }
  return text ? rule('.app-sidebar.sidebar-left', rules) : '';
}

function headerLogo(files, width) {
  let css = '';
  if (files.LOGO) css += replaceLogo('#app-header .brand-logo--desktop', files.LOGO, width);

  const small = files.LOGO_SMALL ?? files.LOGO;
  if (small) css += replaceLogo('#app-header .brand-logo--mobile', small, files.LOGO_SMALL ? 32 : Math.min(width, 110));

  if (files.LOGO_DARK) {
    const logos = files.LOGO_SMALL ? ['.brand-logo--desktop'] : ['.brand-logo--desktop', '.brand-logo--mobile'];
    const selectors = ['dark', 'solarized-dark', 'freire'].flatMap((theme) =>
      logos.map((logo) => `:root[theme="${theme}"] #app-header ${logo}::before`),
    );
    css += rule(selectors.join(','), { 'background-image': url(files.LOGO_DARK) });
  }
  return css;
}

function replaceLogo(selector, file, width) {
  return (
    rule(`${selector}>svg`, { display: 'none' }) +
    rule(`${selector}::before`, {
      content: '""',
      display: 'block',
      width: `${width}px`,
      height: '100%',
      background: `${url(file)} left center/contain no-repeat`,
    })
  );
}

function login(background, files, ratios, width) {
  let css = '';
  if (background) {
    css += rule('body:has([name="form-login"]),#login-background', { background: `${background.toHex()} !important` });
  }

  const name = files.LOGIN_LOGO ? 'LOGIN_LOGO' : 'LOGO';
  if (files[name]) {
    css +=
      rule('[name="form-login"] .mautic-logo', { display: 'none' }) +
      rule('[name="form-login"]::before', {
        content: '""',
        display: 'block',
        width: `${width}px`,
        'max-width': 'calc(100% - 32px)',
        'aspect-ratio': String(Math.round((ratios[name] ?? 3) * 1e4) / 1e4),
        margin: '24px auto',
        background: `${url(files[name])} center/contain no-repeat`,
      });
  }
  return css;
}

function hideMautic(brand) {
  return !brand
    ? ''
    : rule(
        '.mautibot-image img,.mautibot-image svg,.mautibot-error footer,.mautibot-error a[href*="//mau.tc/"],' +
          '.nav-sidebar li:has(>a[href*="//mau.tc/"])',
        { display: 'none !important' },
      );
}

function url(file) {
  return `url("${file}")`;
}

function rule(selector, declarations) {
  const lines = Object.entries(declarations).map(([property, value]) => `  ${property}: ${value};\n`);
  return `${selector} {\n${lines.join('')}}\n`;
}
