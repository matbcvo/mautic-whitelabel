import { Color, envFile, EXTENSIONS, parseEnv, PREFIX, problem, stylesheet, svgRatio, TYPES } from './branding.js';

const DIRECTORY = 'branding';
const SCREENS = { desktop: { width: 1280, height: 800 }, phone: { width: 390, height: 780 } };
/** What a file of each type starts with. The plugin refuses files whose content is of another type. */
const SIGNATURES = {
  png: /^\x89PNG/,
  jpg: /^\xff\xd8\xff/,
  jpeg: /^\xff\xd8\xff/,
  gif: /^GIF8/,
  webp: /^RIFF....WEBP/s,
  ico: /^\0\0\x01\0/,
};
const EXAMPLE = {
  BRAND: 'Example',
  FOOTER: '© {year} Example Ltd',
  PRIMARY_COLOR: '#0f766e',
  SIDEBAR_BACKGROUND: '#134e4a',
  LOGIN_BACKGROUND: '#ccfbf1',
};
const EXAMPLE_FILES = { LOGO: 'logo.svg', LOGO_DARK: 'logo-dark.svg', FAVICON: 'favicon.svg' };

const $ = (selector) => document.querySelector(selector);

/** Texts, colors, sizes and the custom CSS, as typed. */
const values = {};
/** Images: { path, url, ratio }. An imported one only has a path until its file is chosen. */
const images = {};
/** Path of an imported CSS file. */
let cssPath = null;
const fields = {};
const view = { version: '', show: 'dashboard', theme: 'light', size: 'desktop' };

/* Settings */

function element(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

for (const field of document.querySelectorAll('.field')) {
  const { name, label, help, placeholder = '' } = field.dataset;
  const type = TYPES[name];
  const id = name.toLowerCase();
  const control = element('div', { className: 'control' });
  const error = element('p', { className: 'error', id: `${id}-error` });
  const parts = { error };

  field.append(element('label', { htmlFor: id, textContent: label }));
  if (help) field.append(element('small', { textContent: help, id: `${id}-help` }));
  field.append(control, error);

  if (type === 'image') {
    parts.input = element('input', { type: 'file', id, accept: EXTENSIONS[name].map((extension) => `.${extension}`).join() });
    parts.text = element('span');
    parts.remove = element('button', { type: 'button', textContent: 'Remove' });
    parts.remove.setAttribute('aria-label', `Remove: ${label}`);
    control.append(element('div', { className: 'file' }, parts.input, parts.text), parts.remove);
    parts.input.addEventListener('change', async () => {
      const [file] = parts.input.files;
      parts.input.value = ''; // choosing the same file again has to count as a change
      if (file) await setImage(name, file);
    });
    parts.remove.addEventListener('click', () => {
      removeImage(name);
      parts.input.focus();
      update();
    });
  } else {
    const tag = type === 'stylesheet' ? 'textarea' : 'input';
    parts.input = element(tag, { id, placeholder: type === 'color' ? 'Mautic’s color' : placeholder, spellcheck: false });
    if (tag === 'input') parts.input.type = 'text';
    parts.input.addEventListener('input', () => {
      values[name] = parts.input.value;
      reveal(field);
      update();
    });
    if (type === 'color') {
      parts.swatch = element('input', { type: 'color', className: 'swatch' });
      parts.swatch.setAttribute('aria-label', `Pick a color: ${label}`);
      parts.swatch.addEventListener('input', () => {
        parts.input.value = values[name] = parts.swatch.value;
        reveal(field);
        update();
      });
      control.append(parts.swatch);
    }
    control.append(parts.input);
    if (type === 'pixels') control.append('pixels');
    if (type === 'stylesheet') {
      parts.keptPath = element('span');
      const remove = element('button', { type: 'button', textContent: 'Remove' });
      remove.setAttribute('aria-label', `Remove: ${label}`);
      remove.addEventListener('click', () => {
        cssPath = null;
        parts.input.focus();
        update();
      });
      parts.kept = element('div', { className: 'kept' }, parts.keptPath, remove);
      field.append(parts.kept);
    }
  }
  parts.input.setAttribute('aria-describedby', `${help ? `${id}-help ` : ''}${id}-error`);
  parts.field = field;
  fields[name] = parts;
}

/** Turns the preview to where the setting can be seen. */
function reveal(field) {
  const { show, theme, size } = field.dataset;
  if (show) view.show = show;
  else if (view.show === 'login' && /^(HEADER|SIDEBAR|LOGO_(DARK|SMALL|WIDTH))/.test(field.dataset.name)) view.show = 'dashboard';
  if (theme) view.theme = theme;
  if (size) view.size = size;
}

async function setImage(name, file) {
  const { error, field } = fields[name];
  try {
    const image = await readImage(file, EXTENSIONS[name]);
    // An imported setting keeps the directory it was in.
    image.path = (images[name]?.path.match(/^.*\//)?.[0] ?? `${DIRECTORY}/`) + file.name;
    removeImage(name);
    images[name] = image;
    reveal(field);
  } catch (problem) {
    error.textContent = problem.message;
    return;
  }
  update();
}

async function readImage(file, extensions) {
  const extension = file.name.split('.').pop().toLowerCase();
  if (!extensions.includes(extension)) throw new Error(`${file.name}: use one of these file types: ${extensions.join(', ')}`);

  const damaged = new Error(`${file.name} is not a valid ${extension} image`);
  let ratio;
  if (extension === 'svg') {
    ratio = svgRatio(await file.text());
    if (ratio === undefined) throw damaged;
  } else {
    const start = String.fromCharCode(...new Uint8Array(await file.slice(0, 16).arrayBuffer()));
    if (!SIGNATURES[extension].test(start)) throw damaged;
  }

  const type = extension === 'svg' ? 'image/svg+xml' : file.type;
  const url = URL.createObjectURL(new Blob([file], { type }));
  if (extension !== 'svg') {
    const image = Object.assign(new Image(), { src: url });
    try {
      await image.decode();
    } catch {
      URL.revokeObjectURL(url);
      throw damaged;
    }
    ratio = image.naturalWidth / image.naturalHeight;
  }
  return { path: `${DIRECTORY}/${file.name}`, url, ratio };
}

function removeImage(name) {
  if (images[name]?.url) URL.revokeObjectURL(images[name].url);
  delete images[name];
}

function clear() {
  cssPath = null;
  $('#imported').textContent = '';
  for (const name of Object.keys(TYPES)) {
    delete values[name];
    removeImage(name);
    if (TYPES[name] !== 'image') fields[name].input.value = '';
  }
}

function setValues(settings) {
  for (const [name, value] of Object.entries(settings)) {
    if (value === '') continue;
    if (TYPES[name] === 'image') images[name] = { path: value };
    else if (TYPES[name] === 'stylesheet') cssPath = value;
    else values[name] = fields[name].input.value = value;
  }
}

$('#clear').addEventListener('click', () => {
  clear();
  update();
});

$('#example').addEventListener('click', async () => {
  const files = await Promise.all(
    Object.entries(EXAMPLE_FILES).map(async ([name, file]) => {
      const response = await fetch(`example/${file}`);
      return [name, await readImage(new File([await response.blob()], file), EXTENSIONS[name])];
    }),
  );
  clear();
  setValues(EXAMPLE);
  Object.assign(images, Object.fromEntries(files));
  update();
});

/* Import */

const dialog = $('#import');

$('#open-import').addEventListener('click', () => {
  $('#import-text').value = '';
  $('#import-error').textContent = '';
  dialog.showModal();
});
$('#import-cancel').addEventListener('click', () => dialog.close());
$('#import-text').addEventListener('input', () => ($('#import-error').textContent = ''));

$('#import-submit').addEventListener('click', (event) => {
  const { values: found, unknown, variables } = parseEnv($('#import-text').value);
  const names = Object.keys(found).filter((name) => found[name] !== '');
  if (!names.length) {
    event.preventDefault(); // keeps the dialog open
    $('#import-error').textContent = 'There are no settings that start with WHITELABEL_ in this text.';
    return;
  }

  clear();
  setValues(found);
  $('#import-text').value = ''; // an .env file can contain passwords
  const list = (settings) => settings.map((name) => PREFIX + name).join(', ');
  $('#imported').textContent = [
    `Imported ${names.length} ${names.length === 1 ? 'setting' : 'settings'}.`,
    names.some((name) => TYPES[name] === 'image') && 'Choose your logo files below to see them in the preview. Their paths are kept either way.',
    unknown.length && `Left out, because the plugin does not know them: ${list(unknown)}`,
    variables.length && `Check these, they refer to other variables: ${list(variables)}`,
  ]
    .filter(Boolean)
    .join('\n');
  update();
});

/* Views */

for (const group of document.querySelectorAll('.choice')) {
  group.addEventListener('click', ({ target }) => {
    if (!target.value) return;
    view[group.dataset.choice] = target.value;
    update();
  });
}

/* Address of the page: keeps the settings, with the paths of files but not the files */

function readAddress() {
  const settings = {};
  for (const [key, value] of new URLSearchParams(location.hash.slice(1))) {
    const name = key.toUpperCase();
    if (Object.hasOwn(TYPES, name)) settings[name] = value;
  }
  setValues(settings);
}

function writeAddress() {
  const address = new URLSearchParams();
  const used = settings();
  for (const [name, type] of Object.entries(TYPES)) {
    // Mistakes are kept too, to be corrected later.
    const value = used[name] ?? (type === 'stylesheet' ? '' : values[name]);
    if (value?.trim()) address.set(name.toLowerCase(), value.trim());
  }
  history.replaceState(null, '', address.size ? `#${address}` : location.pathname + location.search);
}

let addressTimer;
window.addEventListener('hashchange', () => {
  clear();
  readAddress();
  update();
});

/* Output */

const isValid = (name) => problem(name, values[name] ?? '') === null;

/** The settings that can be used, with a path for each file. */
function settings() {
  const result = {};
  for (const [name, type] of Object.entries(TYPES)) {
    if (type === 'image') {
      if (images[name] && !problem(name, images[name].path)) result[name] = images[name].path;
    } else if (type === 'stylesheet') {
      if (values[name]?.trim() || cssPath) result[name] = cssPath ?? `${DIRECTORY}/custom.css`;
    } else if (values[name]?.trim() && isValid(name)) result[name] = values[name];
  }
  return result;
}

function update() {
  for (const [name, { input, error, swatch, text, remove }] of Object.entries(fields)) {
    if (TYPES[name] === 'image') {
      const image = images[name];
      if (image?.url) text.replaceChildren(element('img', { src: image.url, alt: '' }), fileName(image.path));
      else text.textContent = image ? `${image.path} (choose the file to see it)` : 'Choose a file or drop it here';
      remove.hidden = !image;
      error.textContent = (image && problem(name, image.path)) ?? '';
      continue;
    }
    const message = problem(name, values[name] ?? '');
    error.textContent = message ?? '';
    input.setAttribute('aria-invalid', String(message !== null));
    if (swatch) {
      const color = Color.fromHex((values[name] ?? '').trim());
      swatch.classList.toggle('unset', !color);
      swatch.value = color?.toHex() ?? '#888888';
    }
  }

  const { kept, keptPath } = fields.CUSTOM_CSS;
  kept.hidden = cssPath === null || Boolean(values.CUSTOM_CSS?.trim());
  keptPath.textContent = `${cssPath} is kept. Paste its content to see it in the preview.`;

  const text = Color.fromHex((values.SIDEBAR_TEXT ?? '').trim());
  const background = Color.fromHex((values.SIDEBAR_BACKGROUND ?? '').trim());
  if (text && background && text.contrast(background) < 4.5) {
    fields.SIDEBAR_TEXT.error.textContent = 'Hard to read on this menu color';
  }

  for (const group of document.querySelectorAll('.choice')) {
    for (const button of group.children) {
      button.setAttribute('aria-pressed', String(view[group.dataset.choice] === button.value));
    }
  }

  const used = settings();
  $('#env').textContent = envFile(used) || '# Change a setting to see it here\n';
  for (const button of document.querySelectorAll('[data-copy="env"]')) button.disabled = Object.keys(used).length === 0;
  const invalid = Object.keys(fields).filter((name) => problem(name, images[name]?.path ?? values[name] ?? '') !== null);
  $('#problems').textContent = invalid.length ? `Left out until corrected: ${invalid.map((name) => PREFIX + name).join(', ')}` : '';
  listFiles(used);

  clearTimeout(addressTimer);
  addressTimer = setTimeout(writeAddress, 300);
  showPreview();
}

function fileName(path) {
  return path.split('/').pop();
}

/** The files that were chosen here. Imported settings refer to files that are already in the project. */
function listFiles(used) {
  const names = new Map();
  const items = [];
  for (const [name, type] of Object.entries(TYPES)) {
    const isHere = type === 'image' ? images[name]?.url : type === 'stylesheet' && values[name]?.trim();
    if (!used[name] || !isHere) continue;
    const file = used[name];
    if (names.has(file) && names.get(file) !== images[name]?.ratio) {
      items.push(element('li', {}, element('span', { className: 'error', textContent: `Two different files are called ${file}. Rename one of them.` })));
    } else if (!names.has(file)) {
      const item = element('li', {}, element('code', { textContent: file }));
      if (type === 'stylesheet') {
        const download = element('button', { type: 'button', textContent: 'Download' });
        download.addEventListener('click', () => {
          const url = URL.createObjectURL(new Blob([values.CUSTOM_CSS], { type: 'text/css' }));
          element('a', { href: url, download: fileName(file) }).click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
        item.append(download);
      }
      items.push(item);
      names.set(file, images[name]?.ratio);
    }
  }
  $('#files').replaceChildren(...items);
  $('#step-files').hidden = items.length === 0;
}

for (const button of document.querySelectorAll('[data-copy]')) {
  const label = button.textContent;
  button.addEventListener('click', async () => {
    const source = document.getElementById(button.dataset.copy);
    try {
      await navigator.clipboard.writeText(source.textContent);
      button.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(source);
      button.textContent = 'Press Ctrl+C';
    }
    setTimeout(() => (button.textContent = label), 2000);
  });
}

/* Preview */

const frame = $('#preview');
let loaded; // the page in the frame and its original texts

function showPreview() {
  const source = `preview/${view.version}/${view.show}.html`;
  if (frame.getAttribute('src') !== source) {
    loaded = undefined;
    frame.setAttribute('src', source);
  }
  resize();
  if (loaded) brandPreview();
}

frame.addEventListener('load', () => {
  const page = frame.contentDocument;
  if (!frame.getAttribute('src') || !page?.querySelector('link[data-source="mautic"]')) return;

  // The plugin brands translations. In these pages, the only other texts are the made-up contacts.
  const texts = [];
  const walker = page.createTreeWalker(page.documentElement, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (/\bMautic\b/.test(node.data) && !node.parentElement.closest('style')) {
      texts.push({ original: node.data, write: (text) => (node.data = text) });
    }
  }
  for (const attribute of ['title', 'placeholder', 'aria-label', 'alt', 'data-original-title', 'data-bs-original-title', 'data-content']) {
    for (const node of page.querySelectorAll(`[${attribute}*="Mautic"]`)) {
      texts.push({ original: node.getAttribute(attribute), write: (text) => node.setAttribute(attribute, text) });
    }
  }

  const style = page.createElement('style');
  page.head.append(style);
  page.addEventListener('submit', (event) => event.preventDefault());
  page.addEventListener('click', (event) => {
    event.preventDefault();
    const path = event.target.closest?.('a')?.getAttribute('href');
    const target = { '/s/dashboard': 'dashboard', '/s/contacts': 'contacts' }[path];
    if (target && target !== view.show) {
      view.show = target;
      update();
    }
  });

  loaded = { page, style, texts, icon: page.querySelector('link[rel="icon"]')?.href };
  showPreview();
});

function brandPreview() {
  const { page, style, texts, icon } = loaded;
  const used = settings();
  const brand = used.BRAND?.trim();
  const footer = used.FOOTER?.trim().replaceAll('{year}', new Date().getFullYear());

  const visible = Object.entries(images).filter(([, image]) => image.url);
  const files = Object.fromEntries(visible.map(([name, image]) => [name, image.url]));
  const ratios = Object.fromEntries(visible.map(([name, image]) => [name, image.ratio]));
  const css = `${stylesheet(used, files, ratios)}\n${values.CUSTOM_CSS ?? ''}`;
  if (style.textContent !== css) style.textContent = css;

  for (const { original, write } of texts) {
    if (footer && /^\s*Copyright \d{4} Mautic\. All Rights Reserved\.\s*$/.test(original)) write(footer);
    else write(brand ? original.replace(/\bMautic\b/g, () => brand) : original);
  }
  page.documentElement.setAttribute('theme', view.theme);

  $('#tab-title').textContent = page.title;
  const tabIcon = images.FAVICON?.url ?? icon;
  if (tabIcon) $('#tab-icon').src = tabIcon;
}

/** The page gets the width of a real screen and is scaled to the space there is. */
function resize() {
  const { width, height } = SCREENS[view.size];
  const available = $('.stage').clientWidth;
  const scale = Math.min(1, available / width);
  $('.window').style.width = `${width * scale}px`;
  $('.screen').style.height = `${height * scale}px`;
  Object.assign(frame.style, { width: `${width}px`, height: `${height}px`, transform: `scale(${scale})` });
}
new ResizeObserver(resize).observe($('.stage'));

/* Start: the pages of each version are made by tests/site/capture.mjs */

const versions = await (await fetch('preview/versions.json')).json();
view.version = versions[0];
$('[data-choice="version"]').append(
  ...versions.map((version) => element('button', { type: 'button', value: version, textContent: `Mautic ${version}` })),
);

readAddress();
update();
