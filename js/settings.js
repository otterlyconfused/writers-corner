// How the app looks. Settings is the look of the whole app, and Page Settings changes only the page it is on.
//
// localStorage "settings": { app: { every choice }, pages: { journaling: { only what was changed there }, … } }
// Anything not changed on a page follows the main Settings. Choices are kept by name, so a shade can be adjusted later.
// localStorage "looks": the finished styles, as { app: css, journaling: css, … }. index.html applies the right one
// before anything is drawn.
// ink, the text color, is only there once one was picked, with inkOn: the background it was picked on. Until then the text
// is black or white.
import { dropDown, el } from './dom.js';

const DEFAULTS = {
  background: 'Beige', texture: 'Linen', font: 'Open Sans', size: 18, thickness: 'Light', lines: 'Normal', letters: 'Normal',
};

// linen: how strong the light and dark threads are. Measured by scripts/match-linen.py, so the weave shows as much on
// every color as on Beige, which is a picture of its own. paint: how strong the painted wall is.
// band: the line on a folder's tile, where bandFor doesn't make it. icon: the folder icon, or a pale tint if there is none.
// isFilled: the folder icon is filled in.
// tag: the words of a tag, the same whatever the text color is.
// also: only for text colors picked before inkOn was saved. Those that could be picked there, though a little hard to read.
// paper: not a plain color, but a picture of paper (scripts/make-papyrus.py), which no texture goes on.
const BACKGROUNDS = {
  Beige: { color: '#f0e9dc', tag: '#8e6052', paint: 0.14, band: '#c9aea2', icon: '#906d5f' },
  Blue: { color: '#12375f', tag: '#85bcfd', linen: [0.056, 0.305], paint: 0.46, band: '#436fa0', icon: '#8fb0d3', isFilled: true },
  'Dusty Blue': { color: '#4a7a97', tag: '#b5e1fd', linen: [0.089, 0.164], paint: 0.25, band: '#2c566f', icon: '#17293f', isFilled: true, also: ['Black', 'Navy Blue', 'White', 'Light Pink', 'Light Gray'] },
  'Lake Blue': { color: '#14709b', tag: '#74e4ff', linen: [0.088, 0.177], paint: 0.26, band: '#0c5075', icon: '#9fcbe3', isFilled: true, also: ['Navy Blue'] },
  'Blue-Gray': { color: '#43576b', tag: '#98e0fb', linen: [0.067, 0.212], paint: 0.32, icon: '#132537', isFilled: true },
  Teal: { color: '#00546b', tag: '#3df2ff', linen: [0.07, 0.227], paint: 0.34, band: '#00394d', icon: '#002231', isFilled: true },
  Eucalyptus: { color: '#4f7568', tag: '#4ad6ae', linen: [0.082, 0.173], paint: 0.26, icon: '#1a4035', isFilled: true, also: ['Black', 'Navy Blue'] },
  'Sage Green': { color: '#8c9c80', tag: '#e6ffb8', linen: [0.121, 0.133], paint: 0.2, icon: '#55644a', isFilled: true },
  'Forest Green': { color: '#063618', tag: '#76ca8a', linen: [0.053, 0.345], paint: 0.52, isFilled: true },
  Periwinkle: { color: '#5d67a0', tag: '#97eafe', linen: [0.081, 0.176], paint: 0.27, band: '#394d8f', icon: '#2b3b78', isFilled: true },
  Lavender: { color: '#9896be', tag: '#613587', linen: [0.125, 0.131], paint: 0.26, icon: '#605e83', isFilled: true },
  Plum: { color: '#3f123c', tag: '#e47ddb', linen: [0.052, 0.411], paint: 0.62, icon: '#794874', isFilled: true },
  Mulberry: { color: '#874a68', tag: '#ffcfe4', linen: [0.076, 0.196], paint: 0.29, icon: '#4e1635', isFilled: true },
  Raspberry: { color: '#5c0a30', tag: '#fe87b0', linen: [0.068, 0.33], paint: 0.49, icon: '#9c4866', isFilled: true },
  Red: { color: '#5a0006', tag: '#fd8379', linen: [0.07, 0.338], paint: 0.51, band: '#8d585c', icon: '#8d585c', isFilled: true },
  'Rosy Coral': { color: '#b9545a', tag: '#ffc599', linen: [0.099, 0.164], paint: 0.24, band: '#8c2d37', icon: '#7f202d', isFilled: true, also: ['Navy Blue', 'White'] },
  'Dusty Coral': { color: '#b76e65', tag: '#ffd3c0', linen: [0.104, 0.15], paint: 0.22, icon: '#7a3731', isFilled: true, also: ['Black', 'Navy Blue', 'White'] },
  Taupe: { color: '#b5a397', tag: '#503d39', linen: [0.144, 0.123], paint: 0.18, icon: '#5a4338' },
  'Pale Papyrus': { color: '#e6d8ba', tag: '#8a3a22', band: '#a98a5c', icon: '#7a5a32', paper: 'papyrus-pale' },
  Papyrus: { color: '#d8bf94', tag: '#8a2f1c', band: '#94703f', icon: '#6b4a24', paper: 'papyrus' },
  'Dark Papyrus': { color: '#b8935f', tag: '#651a0c', band: '#75512a', icon: '#4f3214', paper: 'papyrus-dark' },
};
const INKS = {
  Black: '#000000',
  'Navy Blue': '#0a1a44',
  'Light Blue': '#a9c8e2',
  White: '#ffffff',
  'Light Pink': '#ffe3ea',
  'Light Gray': '#e4e6e8',
};
// To add a font: save its files in vendor/, add them to css/fonts.css and sw.js, and add a line here.
const FONT_CATEGORIES = {
  Serif: {
    Serif: '"Noto Serif", ui-serif, serif',
    Lora: '"Lora", ui-serif, serif',
    'EB Garamond': '"EB Garamond", ui-serif, serif',
    'Crimson Pro': '"Crimson Pro", ui-serif, serif',
    'Libre Baskerville': '"Libre Baskerville", ui-serif, serif',
    'Playfair Display': '"Playfair Display", ui-serif, serif',
  },
  'Sans Serif': {
    'Open Sans': '"Open Sans", system-ui, sans-serif',
    Optima: 'Optima, Candara, sans-serif', // comes with the iPhone
    Nunito: '"Nunito", system-ui, sans-serif',
    Raleway: '"Raleway", system-ui, sans-serif',
    Montserrat: '"Montserrat", system-ui, sans-serif',
    Quicksand: '"Quicksand", system-ui, sans-serif',
    'Josefin Sans': '"Josefin Sans", system-ui, sans-serif',
  },
  Handwriting: {
    Caveat: '"Caveat", cursive',
    'Patrick Hand': '"Patrick Hand", cursive',
    'Indie Flower': '"Indie Flower", cursive',
    'Shadows Into Light': '"Shadows Into Light", cursive',
    'Architects Daughter': '"Architects Daughter", cursive',
    'Gloria Hallelujah': '"Gloria Hallelujah", cursive',
    Kalam: '"Kalam", cursive',
    Handlee: '"Handlee", cursive',
    'Bad Script': '"Bad Script", cursive',
    Mansalva: '"Mansalva", cursive',
    'Coming Soon': '"Coming Soon", cursive',
    'Nothing You Could Do': '"Nothing You Could Do", cursive',
    'Reenie Beanie': '"Reenie Beanie", cursive',
    'Covered By Your Grace': '"Covered By Your Grace", cursive',
    'Just Me Again Down Here': '"Just Me Again Down Here", cursive',
    'Waiting for the Sunrise': '"Waiting for the Sunrise", cursive',
    'Over the Rainbow': '"Over the Rainbow", cursive',
    'La Belle Aurore': '"La Belle Aurore", cursive',
    'Cedarville Cursive': '"Cedarville Cursive", cursive',
    'Homemade Apple': '"Homemade Apple", cursive',
    'Rock Salt': '"Rock Salt", cursive',
    Zeyada: '"Zeyada", cursive',
  },
  Cursive: {
    'Dancing Script': '"Dancing Script", cursive',
    Sacramento: '"Sacramento", cursive',
    Satisfy: '"Satisfy", cursive',
    Cookie: '"Cookie", cursive',
    'Marck Script': '"Marck Script", cursive',
    Parisienne: '"Parisienne", cursive',
  },
  Calligraphy: {
    'Pinyon Script': '"Pinyon Script", cursive',
    Tangerine: '"Tangerine", cursive',
    Italianno: '"Italianno", cursive',
    'Petit Formal Script': '"Petit Formal Script", cursive',
    'Great Vibes': '"Great Vibes", cursive',
    'Alex Brush': '"Alex Brush", cursive',
    Allura: '"Allura", cursive',
  },
  Typewriter: {
    'Courier Prime': '"Courier Prime", ui-monospace, monospace',
    'Special Elite': '"Special Elite", ui-monospace, monospace',
    'Cutive Mono': '"Cutive Mono", ui-monospace, monospace',
  },
};
const FONTS = Object.assign({}, ...Object.values(FONT_CATEGORIES));
// These come in one weight, or only regular and bold.
const NO_MEDIUM = ['Optima', ...Object.keys(FONT_CATEGORIES.Handwriting).filter((name) => name !== 'Caveat'), 'Sacramento', 'Satisfy',
  'Cookie', 'Marck Script', 'Parisienne', ...Object.keys(FONT_CATEGORIES.Calligraphy), ...Object.keys(FONT_CATEGORIES.Typewriter)];
const TEXTURES = ['Linen', 'Painted Wall', 'Off'];
const THICKNESSES = { Light: 300, Medium: 500, Bold: 700 };
const LINES = { Close: 1.3, Normal: 1.6, Roomy: 1.95 };
const LETTERS = { Close: '-0.025em', Normal: '0em', Roomy: '0.06em' };
const SIZE = { min: 12, max: 26 }; // under 16, iPhones would zoom in when typing starts, but maximum-scale in index.html stops that

// A wall paint finish, drawn in code. The color and strength are filled in for each background.
const PAINT = 'data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'500\' height=\'1000\'%3E%3Cfilter id=\'p\' x=\'0\' y=\'0\' width=\'100%25\' height=\'100%25\' color-interpolation-filters=\'sRGB\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'.75\' numOctaves=\'2\' seed=\'5\' stitchTiles=\'stitch\'/%3E%3CfeComponentTransfer%3E%3CfeFuncA type=\'linear\' slope=\'3.5\' intercept=\'-1.25\'/%3E%3C/feComponentTransfer%3E%3CfeDiffuseLighting lighting-color=\'%23003158\' surfaceScale=\'.5\' diffuseConstant=\'1.1\'%3E%3CfeDistantLight azimuth=\'235\' elevation=\'65\'/%3E%3C/feDiffuseLighting%3E%3C/filter%3E%3Crect width=\'500\' height=\'1000\' filter=\'url(%23p)\'/%3E%3C/svg%3E';

const CHOICES = {
  background: Object.keys(BACKGROUNDS), texture: TEXTURES, ink: Object.keys(INKS), font: Object.keys(FONTS),
  thickness: Object.keys(THICKNESSES), lines: Object.keys(LINES), letters: Object.keys(LETTERS),
};
const READABLE = 4.5; // the usual lowest contrast for text

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

// How light a color looks, from 0 to 1 (the L of OKLCH).
function lightness(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
  return 0.2104542553 * Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    + 0.793617785 * Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    - 0.0040720468 * Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
}

// The line on a folder's tile is the background's own color: deeper, or lighter on the very dark ones.
function bandFor(background) {
  const { color, band } = backgroundOf(background);
  if (band) return band;
  const light = lightness(color);
  const change = light < 0.4 ? 0.2 : light < 0.55 ? -0.11 : -0.19;
  return `oklch(from ${color} ${(light + change).toFixed(3)} c h)`;
}

// Any other color can be picked too, for the background and the text. It is saved as it is, such as '#3a6ea5'. Everything that
// goes with a background is then made from it.
const isColor = (name) => /^#[0-9a-f]{6}$/.test(name);
const mix = (a, b, part) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - part) + parseInt(b.slice(i, i + 2), 16) * part)
  .toString(16).padStart(2, '0')).join('')}`;
// How strong the light and dark threads are on grays from black to white, measured as in scripts/match-linen.py.
const THREADS = [
  [0, 0.067, 0.9], [5, 0.048, 0.9], [11, 0.043, 0.52], [18, 0.049, 0.361], [25, 0.055, 0.284], [32, 0.062, 0.236], [44, 0.078, 0.179],
  [56, 0.102, 0.146], [68, 0.141, 0.124], [79, 0.218, 0.108], [90, 0.46, 0.096], [100, 0.6, 0.087],
];
function threadsFor(color) {
  const light = Math.min(100, Math.max(0, 116 * Math.cbrt(luminance(color)) - 16));
  const i = Math.max(1, THREADS.findIndex(([at]) => at >= light));
  const [[from, ...low], [to, ...high]] = [THREADS[i - 1], THREADS[i]];
  return low.map((value, j) => Number((value + (high[j] - value) * ((light - from) / (to - from))).toFixed(3)));
}
function backgroundOf(name) {
  if (!isColor(name)) return BACKGROUNDS[name];
  const light = lightness(name);
  const linen = threadsFor(name);
  const isDark = light < 0.4;
  return {
    color: name,
    tag: contrast(name, INKS.White) > contrast(name, INKS.Black) ? INKS.White : INKS.Black, // only the ready-made ones have a tag color
    linen,
    paint: Number(Math.min(0.62, linen[1] * 1.5).toFixed(2)),
    band: isDark ? mix(name, INKS.White, 0.24) : mix(name, INKS.Black, 0.3),
    icon: isDark ? mix(name, INKS.White, 0.36) : mix(name, INKS.Black, 0.5),
    isFilled: true,
  };
}
const colorOf = (ink) => INKS[ink] ?? ink;

// Every text color can be picked on every background. On other backgrounds than that one, it is only used if it can be read
// there. Otherwise the text is black or white, whichever is easier to read.
function inkFor({ ink, inkOn }, background) {
  const { color, also = [] } = backgroundOf(background);
  const isWanted = inkOn ? inkOn === background : also.includes(ink);
  if (ink && (isWanted || contrast(colorOf(ink), color) >= READABLE)) return ink;
  return contrast(INKS.White, color) > contrast(INKS.Black, color) ? 'White' : 'Black';
}

// Keeps only choices that exist.
function known(saved) {
  const result = {};
  for (const [key, names] of Object.entries(CHOICES)) if (names.includes(saved?.[key])) result[key] = saved[key];
  for (const key of ['background', 'ink']) if (isColor(saved?.[key])) result[key] = saved[key];
  if (result.ink && (saved.inkOn in BACKGROUNDS || isColor(saved.inkOn))) result.inkOn = saved.inkOn;
  if (Number.isInteger(saved?.size)) result.size = Math.min(SIZE.max, Math.max(SIZE.min, saved.size));
  return result;
}

function read() {
  try {
    return JSON.parse(localStorage.getItem('settings'));
  } catch {
    return null;
  }
}

const saved = read();
const app = { ...DEFAULTS, ...known(saved?.app) };
const pages = Object.fromEntries(Object.entries(saved?.pages ?? {}).map(([place, choices]) => [place, known(choices)]));

// What a look is for: 'app', the name of a place, or one page in it, which is its record (js/db.js). What isn't changed on a
// page follows its place, and what isn't changed there follows the app.
const isRecord = (target) => typeof target === 'object';
export const knownChoices = known;
const ownChoices = (target) => (isRecord(target) ? known(target.look) : pages[target] ?? {});

// Every choice for a target.
export function settingsFor(target) {
  const levels = [app, ...(isRecord(target) ? [ownChoices(target.place)] : []), ownChoices(target)];
  const settings = Object.assign({}, ...levels);
  settings.ink = inkFor(levels.findLast(({ ink }) => ink) ?? app, settings.background);
  return settings;
}

// Where there is no medium, a hairline around the letters thickens them.
const hairline = (font, thickness) => (NO_MEDIUM.includes(font) && thickness === 'Medium' ? '0.4px' : '0');

// Words on a page can have their own font, size and thickness (js/flow.js). look: { font, size, thickness }, each only if it
// is different from the page, and italic and underline.
export const WORDS = { fonts: CHOICES.font, thicknesses: CHOICES.thickness, least: SIZE.min, most: 40 };
export function knownLook({ font, size, thickness, italic, underline } = {}) {
  return {
    ...(WORDS.fonts.includes(font) ? { font } : {}),
    ...(Number.isInteger(size) ? { size: Math.min(WORDS.most, Math.max(WORDS.least, size)) } : {}),
    ...(WORDS.thicknesses.includes(thickness) ? { thickness } : {}),
    ...(italic === true ? { italic } : {}),
    ...(underline === true ? { underline } : {}),
  };
}
export function wordStyle(look, target) {
  const page = settingsFor(target);
  return [
    FONTS[look.font] && `font-family: ${FONTS[look.font]}`,
    look.size && `font-size: ${look.size}px`,
    look.thickness && `font-weight: ${THICKNESSES[look.thickness]}`,
    look.italic && 'font-style: italic',
    look.underline && 'text-decoration: underline; text-underline-offset: 0.18em',
    `-webkit-text-stroke-width: ${hairline(look.font ?? page.font, look.thickness ?? page.thickness)}`,
  ].filter(Boolean).join('; ');
}

function styleFor(target) {
  const settings = settingsFor(target);
  const { color, tag, linen, paint, band, icon, isFilled, paper } = backgroundOf(settings.background);
  const ink = colorOf(settings.ink);
  const isDark = luminance(color) < 0.18;
  // Light text on a very dark background needs more fading before it shows.
  const faded = luminance(ink) > luminance(color) && contrast(ink, color) >= 9 ? 55 : 62;
  const look = {
    '--color-surface': color,
    '--color-ink': ink,
    '--color-muted': `color-mix(in srgb, ${ink} ${faded}%, transparent)`,
    '--color-line': `color-mix(in srgb, ${ink} 30%, transparent)`,
    '--shine': isDark ? 0.08 : 0.26,
    '--edge': isDark ? 0.14 : 0.42,
    '--band': bandFor(settings.background),
    '--band-ink': band && contrast(band, INKS.White) < READABLE ? INKS.Black : INKS.White,
    '--tag': tag,
    // The folder icon.
    '--folder': icon ?? `color-mix(in oklab, ${color} 45%, white)`,
    '--folder-fill': isFilled ? 1 : 0.14,
    '--font-sans': FONTS[settings.font],
    '--size': `${settings.size}px`,
    '--thickness': THICKNESSES[settings.thickness],
    '--hairline': hairline(settings.font, settings.thickness),
    '--lines': LINES[settings.lines],
    '--letters': LETTERS[settings.letters],
  };
  if (paper) {
    look['--texture'] = `var(--${paper})`;
    look['--tile'] = '100vw 100vh';
  } else if (settings.texture === 'Painted Wall') {
    const wall = PAINT.replace(/lighting-color='%23\w+'/, `lighting-color='%23${color.slice(1)}'`)
      .replace(/surfaceScale='[\d.]+'/, `surfaceScale='${paint}'`);
    look['--texture'] = `url("${wall}")`;
    look['--tile'] = '500px 1000px';
  } else if (settings.texture === 'Off' || linen) {
    look['--texture'] = 'none';
  } // otherwise css/tailwind.css shows the linen made for Beige
  if (settings.texture === 'Linen' && linen) [look['--threads-light'], look['--threads-dark']] = linen;

  look['color-scheme'] = isDark ? 'dark' : 'light';
  return Object.entries(look).map(([name, value]) => `${name}: ${value}`).join('; ');
}

// The finished looks, for the script in index.html: of the app, every place, and the open page if it has its own.
let openPage;
function storeLooks() {
  const looks = Object.fromEntries(['app', ...Object.keys(pages)].map((place) => [place, styleFor(place)]));
  if (openPage?.look) looks[`${openPage.place}/${openPage.id}`] = styleFor(openPage);
  localStorage.setItem('looks', JSON.stringify(looks));
}

function store() {
  try {
    localStorage.setItem('settings', JSON.stringify({ app, pages, icon: iconName() }));
    storeLooks();
    navigator.storage?.persist?.();
  } catch (error) {
    console.error(error); // the choice still works until the app is closed
  }
}

// There is an icon for each background, and a picked color gets the closest one.
const iconName = () => {
  const { color } = backgroundOf(app.background);
  const far = (other) => [1, 3, 5].reduce((sum, i) => sum + (parseInt(other.slice(i, i + 2), 16) - parseInt(color.slice(i, i + 2), 16)) ** 2, 0);
  const name = isColor(app.background) ? Object.keys(BACKGROUNDS).sort((a, b) => far(BACKGROUNDS[a].color) - far(BACKGROUNDS[b].color))[0] : app.background;
  return name.toLowerCase().replaceAll(' ', '-');
};

// The icon has the background of the app. iPhones take it when the app is added to the Home Screen, and never change it after.
function showIcon() {
  const name = `icons/${iconName()}`;
  for (const link of document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')) {
    const file = `${name}.${link.rel === 'manifest' ? 'webmanifest' : 'png'}`;
    if (link.getAttribute('href') !== file) link.setAttribute('href', file);
  }
}

// Puts on the look of a target. Home and Settings have the look of the app.
export function wear(target) {
  document.documentElement.style.cssText = styleFor(target);
  document.querySelector('meta[name="theme-color"]').content = backgroundOf(settingsFor(target).background).color;
  showIcon();
  const page = isRecord(target) ? target : undefined;
  if (page === openPage) return;
  const isStored = openPage?.look || page?.look;
  openPage = page;
  try {
    if (isStored) storeLooks();
  } catch (error) {
    console.error(error);
  }
}

// For backups. A look already chosen on this phone is never replaced.
export const currentSettings = () => ({ app, pages });
export function restoreSettings(backup) {
  if (!backup || localStorage.getItem('settings')) return;
  Object.assign(app, known(backup.app));
  for (const [place, choices] of Object.entries(backup.pages ?? {})) pages[place] = known(choices);
  store();
  wear('app');
}

// The list of settings. Returns its element, and a function that gets it ready to be shown.
// target: returns what it is for now. title: the name of the place. before and after: more drop-downs for the list. changed:
// called when the look changes. The look of one page is in its record, and has to be saved there.
export function settingsList(target, { title, before = [], after = [], changed = () => {} } = {}) {
  const buttons = []; // every choice in the list, as { key, name, button }

  function choose(key, value) {
    const now = target();
    const choices = now === 'app' ? app : isRecord(now) ? (now.look ??= {}) : (pages[now] ??= {});
    choices[key] = value;
    if (key === 'ink') choices.inkOn = settingsFor(now).background;
    update();
  }

  function update() {
    wear(target());
    mark();
    store();
    changed();
  }

  function choice(key, name, className, look, ...inside) {
    const button = el('button', { type: 'button', class: className, style: look, 'aria-label': name, on: { click: () => choose(key, name) } }, ...inside);
    buttons.push({ key, name, button });
    return button;
  }

  const dots = (key, names, color) => el('div', { class: '-mx-2 grid grid-cols-[repeat(6,2.75rem)] justify-between gap-y-1' },
    ...names.map((name) => choice(key, name, 'dot', '', el('span', { style: `background: ${color(name)}` }))));

  // Any other color, picked with the phone's own color picker. The field covers the dot and its words, so a tap goes right to it.
  function anyColor(key) {
    const dot = el('span', {});
    const picker = el('input', { type: 'color', 'aria-label': 'Any Color', on: { input: () => choose(key, picker.value.toLowerCase()) } });
    const box = el('div', { class: 'dot any-color' }, dot, 'Any Color', picker);
    buttons.push({ key, picker, dot, box });
    return box;
  }

  const bubbles = (key, look = () => '', names = CHOICES[key]) => el('div', { class: 'flex flex-wrap gap-x-2 gap-y-3.5 py-1.5' },
    ...names.map((name) => choice(key, name, 'glass', look(name), name)));

  function sizeSlider() {
    const slider = el('input', {
      type: 'range', class: 'slider', ...SIZE, 'aria-label': 'Text size',
      on: { input: () => choose('size', Number(slider.value)) },
    });
    buttons.push({ key: 'size', slider });
    return el('div', { class: 'flex items-center gap-3.5' },
      el('span', { class: 'text-[15px]', 'aria-hidden': 'true' }, 'A'), slider, el('span', { class: 'text-[26px]', 'aria-hidden': 'true' }, 'A'));
  }

  // Each font is written in itself.
  const categories = Object.entries(FONT_CATEGORIES).map(([name, fonts]) => dropDown(name,
    el('div', { class: 'pt-0.5 pb-5' }, bubbles('font', (font) => `font-family: ${FONTS[font]}`, Object.keys(fonts)))));

  const SECTIONS = {
    Background: () => [
      dots('background', CHOICES.background.filter((name) => !BACKGROUNDS[name].paper), (name) => BACKGROUNDS[name].color),
      anyColor('background'),
      el('div', { class: 'pt-3' }, bubbles('background', undefined, CHOICES.background.filter((name) => BACKGROUNDS[name].paper))),
    ],
    Texture: () => [bubbles('texture')],
    'Text Color': () => [dots('ink', CHOICES.ink, (name) => INKS[name]), anyColor('ink')],
    Font: () => categories.flatMap(({ nodes }) => nodes),
    'Text Size': () => [sizeSlider()],
    Thickness: () => [bubbles('thickness', (name) => `font-weight: ${THICKNESSES[name]}`)],
    'Line Spacing': () => [
      el('p', { class: 'mb-1.5 leading-(--lines)' }, 'The rain had stopped by morning, and the town smelled of wet leaves.'),
      bubbles('lines'),
    ],
    'Character Spacing': () => [bubbles('letters', (name) => `letter-spacing: ${LETTERS[name]}`)],
  };

  const sections = [
    ...before,
    ...Object.entries(SECTIONS).map(([name, choices]) => dropDown(name, el('div', { class: name === 'Font' ? 'pb-2 pl-5' : 'pt-0.5 pb-5' }, ...choices()))),
    ...after,
  ];

  // Goes back to following the place, or the main Settings. Only shown where something was changed.
  const reset = el('button', {
    type: 'button', class: 'glass my-4',
    on: {
      click: () => {
        if (isRecord(target())) delete target().look;
        else delete pages[target()];
        update();
      },
    },
  }, 'Use Main Settings');

  // Shows which choices are on, and whether there are any of its own.
  function mark() {
    const settings = settingsFor(target());
    reset.hidden = !Object.keys(ownChoices(target())).length;
    reset.textContent = isRecord(target()) ? `Use ${title} Settings` : 'Use Main Settings';
    for (const { key, name, button, slider, picker, dot, box } of buttons) {
      if (slider) {
        slider.value = settings.size;
        continue;
      }
      if (picker) { // it starts at the color that is on
        const color = key === 'ink' ? colorOf(settings.ink) : backgroundOf(settings.background).color;
        if (picker.value !== color) picker.value = color;
        box.toggleAttribute('data-on', isColor(settings[key]));
        dot.style.setProperty('--picked', isColor(settings[key]) ? color : 'transparent');
        continue;
      }
      button.setAttribute('aria-pressed', String(settings[key] === name));
      if (key === 'thickness') button.style.webkitTextStrokeWidth = hairline(settings.font, name);
      if (key === 'font') button.style.webkitTextStrokeWidth = hairline(name, settings.thickness);
    }
  }

  const element = el('div', {}, ...sections.flatMap(({ nodes }) => nodes), reset);

  // Every drop-down starts closed each time the list is shown.
  function show() {
    for (const { open } of [...sections, ...categories]) open(false);
    mark();
  }
  return { element, show };
}

if (saved) store(); // in case an update to the app changed a shade
