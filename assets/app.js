import {
  CATEGORIES,
  CLASSES,
  MOD_CAP,
  SOURCES,
  SOURCE_BY_ID,
  SUBCLASSES,
  SUBCLASS_NAMES,
  activeSuper,
  compute,
  decodeShare,
  defaults,
  effectiveResist,
  elementalMod,
  encodeShare,
  isActive,
  isArmorSet,
  isMod,
  isSuperAbility,
  matchesClass,
  matchesSubclass,
  modRoom,
  overshieldHP,
  resistGranted,
  setBonusesEquipped,
  setRoom,
  shieldBonusFor,
  stacksIn,
  statLabel,
  stateKey,
  superActive,
  valueAt,
} from './sources.js';

const STORAGE_KEY = 'd2dr:state:v2';
const THEME_KEY = 'd2dr:theme:v1';

const ELEMENT_NAMES = Object.fromEntries(SUBCLASSES.map((subclass) => [subclass.id, subclass.name]));

const CAT_BY_ID = Object.fromEntries(CATEGORIES.map((category) => [category.id, category]));

/* Glyphs (hand-drawn, 24×24, stroke based) */

const GLYPHS = {
  shield: '<path d="M12 3 19 6v5.4c0 4.4-2.9 7.9-7 10.1-4.1-2.2-7-5.7-7-10.1V6z"/>',
  vitals: '<path d="M12 3 19 6v5.4c0 4.4-2.9 7.9-7 10.1-4.1-2.2-7-5.7-7-10.1V6z"/><path d="M7.4 12.2h2.1l1.2-2.7 2 5.4 1.1-2.7h2.8"/>',
  skull: '<path d="M12 3.5a6.5 6.5 0 0 0-6.5 6.5v3l1.9 1.4V18h9.2v-3.6l1.9-1.4v-3A6.5 6.5 0 0 0 12 3.5Z"/><circle cx="9.6" cy="10.6" r="1.15"/><circle cx="14.4" cy="10.6" r="1.15"/><path d="M10.2 18.5v2M13.8 18.5v2"/>',
  super: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="m18.2 15.4.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  resist: '<path d="m12 4 8 4-8 4-8-4z"/><path d="m4 12 8 4 8-4"/><path d="m4 16 8 4 8-4"/>',
  wind: '<path d="M4 9h9.5a2.8 2.8 0 1 0-2.8-2.8"/><path d="M4 14h12a2.8 2.8 0 1 1-2.8 2.8"/><path d="M4 19h5.5"/>',
  bubble: '<circle cx="12" cy="12" r="8"/><path d="M7.8 15.2c1.4-2.6 7-2.6 8.4 0"/><path d="M12 4v2.2"/>',
  guard: '<path d="M12 3.2v17.6"/><path d="M12 4.4 5.6 7v4.8c0 3.9 2.6 6.6 6.4 8.4"/>',
  sword: '<path d="M17 4h3v3L10.5 16.5"/><path d="m7.6 14.4 2.9 2.9"/><path d="M5.5 17.5 4 21l3.5-1.5z"/><path d="m4.2 19.8 2-2"/>',
  flame: '<path d="M12 3.2c3 3.9 5 5.9 5 8.8a5 5 0 0 1-10 0c0-1.8.8-3.3 2-4.5.4 1.2 1 1.8 1.6 2 .3-2.2.3-4.3 1.4-6.3Z"/><path d="M12 15.4a2.2 2.2 0 0 0 2.2-2.2c0-1.1-.7-1.9-2.2-3.4-1.5 1.5-2.2 2.3-2.2 3.4A2.2 2.2 0 0 0 12 15.4Z"/>',
  sphere: '<circle cx="12" cy="12" r="6.6"/><path d="M3.4 12c0 1.9 3.9 3.4 8.6 3.4s8.6-1.5 8.6-3.4-3.9-3.4-8.6-3.4S3.4 10.1 3.4 12Z"/>',
  set: '<path d="m12 3 6 3.4v6.9L12 17l-6-3.7V6.4z"/><path d="m12 8.4 3 1.7v3.5L12 15.3l-3-1.7V10.1z"/>',
  mod: '<path d="M12 3 19 7v10l-7 4-7-4V7z"/><circle cx="12" cy="12" r="3"/>',
  artifact: '<path d="M12 3.2 20.8 12 12 20.8 3.2 12z"/><path d="M12 8.2v7.6M8.2 12h7.6"/>',
  trait: '<path d="m5.5 7 6.5 5-6.5 5"/><path d="m12 7 6.5 5-6.5 5"/>',
  weapon: '<circle cx="12" cy="12" r="7"/><path d="M12 2.4v3.4M12 18.2v3.4M2.4 12h3.4M18.2 12h3.4"/><circle cx="12" cy="12" r="1.6"/>',
  armor: '<path d="M8.4 3.6 4.2 7.9l2.1 3.2 1.9-1.1v10.2h7.6V10l1.9 1.1 2.1-3.2-4.2-4.3-2.2 2.2h-2.8z"/>',
  activity: '<path d="M12 4.2 21 20H3z"/><path d="M12 10.2v4.2M12 17.2h.01"/>',
  duskfield: '<path d="M12 3.2v17.6"/><path d="m4.4 7.6 15.2 8.8"/><path d="m19.6 7.6-15.2 8.8"/>',
  glass: '<path d="M6.4 3.6h11.2L12.6 12v6.2h3.2v2.2H8.2v-2.2h3.2V12z"/>',
  grit: '<path d="M12 20.2S4.8 15.8 4.8 11A4.2 4.2 0 0 1 12 8.3a4.2 4.2 0 0 1 7.2 2.7c0 4.8-7.2 9.2-7.2 9.2Z"/>',
  caller: '<circle cx="12" cy="12" r="6.8"/><circle cx="12" cy="12" r="2.4"/><path d="M12 2.4v3.2M12 18.4v3.2M2.4 12h3.2M18.4 12h3.2"/>',
  emote: '<path d="m11 3.4 1.6 4 4 1.6-4 1.6L11 14.6 9.4 10.6l-4-1.6 4-1.6z"/><path d="m18 14.6.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9z"/>',
  cover: '<path d="M4 20V8.4L12 4l8 4.4V20"/><path d="M4 12.4h16M4 16.4h16M11.2 4.6v3.4M11.2 12.4v4M14.8 12.4v4"/>',
  search: '<circle cx="11" cy="11" r="6.2"/><path d="m15.6 15.6 4.4 4.4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6"/>',
  moon: '<path d="M20 14.4A8.4 8.4 0 0 1 9.6 4a8.4 8.4 0 1 0 10.4 10.4Z"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="m6.5 6.5 11 11"/><path d="m17.5 6.5-11 11"/>',
  spark: '<path d="M12 3.2 13.7 9l5.8 1.7-5.8 1.7L12 18.2 10.3 12.4 4.5 10.7 10.3 9z"/>',
};

const svg = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[name] ?? GLYPHS.shield}</svg>`;

/* Colours */

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

const rgbToHsl = (r, g, b) => {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h, s, l];
};

const hueToRgb = (p, q, t) => {
  let value = t;
  if (value < 0) value += 1;
  if (value > 1) value -= 1;
  if (value < 1 / 6) return p + (q - p) * 6 * value;
  if (value < 1 / 2) return q;
  if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
  return p;
};

const hslToHex = (h, s, l) => {
  if (s === 0) return `#${Math.round(l * 255).toString(16).padStart(2, '0').repeat(3)}`;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channels = [h + 1 / 3, h, h - 1 / 3].map((value) => Math.round(hueToRgb(p, q, value) * 255));
  return `#${channels.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
};

/** Keep the sheet's hue but make it readable on both themes. */
const accentFor = (hex, theme) => {
  const value = Number.parseInt(hex.slice(1), 16);
  const [h, s, l] = rgbToHsl((value >> 16) & 255, (value >> 8) & 255, value & 255);
  if (s < 0.1) return theme === 'light' ? '#5b6478' : '#9aa6bd';
  const lightness = theme === 'light' ? clamp(l, 0.34, 0.5) : clamp(l, 0.58, 0.78);
  return hslToHex(h, Math.max(s, 0.45), lightness);
};

const colorVars = (hex) => `--cat-dark:${accentFor(hex, 'dark')};--cat-light:${accentFor(hex, 'light')}`;

/* State */

let sharedFromUrl = false;

const loadState = () => {
  try {
    const token = new URLSearchParams(window.location.search).get('s');
    if (token) {
      const shared = decodeShare(token);
      if (shared) {
        sharedFromUrl = true;
        return shared;
      }
    }
  } catch {
    // Ignore malformed URLs.
  }

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const state = decodeShare(stored);
      if (state) return state;
    }
  } catch {
    // Private mode or blocked storage.
  }

  return defaults();
};

let state = loadState();
let memory = {};
let refs = {};
let groupRefs = {};
let urlTimer = null;
let toastTimer = null;

const filter = { q: '', cat: sharedFromUrl ? 'active' : 'all', classId: null, elementId: null };
/** Search text per filter tab, so switching tabs clears the box and restores its own query. */
let tabQueries = Object.create(null);
const haystacks = {};

/* Sources switched off while the Active filter is engaged; they stay listed until it is reset. */
const pinned = new Set();
let lastActive = new Set();

/* Helpers */

const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[c]));

const fmtNum = (n, digits) => {
  if (!Number.isFinite(n)) return '∞';
  return n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
};

const fmtPct = (fraction) => `${fmtNum(fraction * 100, 2)}%`;
const fmtTotalPct = (fraction) => `${fmtNum(fraction * 100, 1)}%`;

const fmtMult = (multiplier) => {
  if (!Number.isFinite(multiplier) || multiplier === 0) return '×0';
  if (multiplier >= 0.1) return `×${multiplier.toFixed(2)}`;
  return `×${multiplier.toPrecision(2)}`;
};

const fmtEhp = (value) => (value === Infinity ? '∞' : fmtNum(value, 1));

const haystack = (source) => {
  if (!haystacks[source.id]) {
    haystacks[source.id] = [
      source.name,
      source.note ?? '',
      source.info ?? '',
      source.detail ?? '',
      CAT_BY_ID[source.cat].name,
      source.id,
    ].join(' ').toLowerCase();
  }
  return haystacks[source.id];
};

const highestProvider = (sourceState) => SOURCES.reduce(
  (max, source) => Math.max(max, resistGranted(source, sourceState)),
  0,
);

const resistCount = () => effectiveResist(state);
const cardActive = (source) => {
  if (source.kind === 'stat') return false;
  if (source.id === 'resist') return effectiveResist(state) > 0;
  return isActive(source, state);
};

const displayCount = (source) => {
  const key = stateKey(source);
  if (source.kind === 'stat') return Number(state[key] ?? source.stat.initial);
  if (source.kind !== 'stacks') return 0;
  if (source.id === 'resist') {
    const effective = resistCount();
    if (effective > 0) return effective;
  } else if (isActive(source, state)) {
    return stacksIn(state, key);
  }
  const remembered = memory[source.id];
  return typeof remembered === 'number' ? remembered : source.stacks.initial;
};

const stackLabel = (source) => {
  if (source.kind === 'stat') return source.stat.input.label;
  if (source.stacks.input) return source.stacks.input.label;
  if (source.stacks.unit === 'stat') return 'Guard stat';
  if (source.stacks.unit === 'charge') return 'Armor Charge';
  if (source.stacks.unit === 'tier') return 'Resist tier';
  if (source.stacks.unit === 'handle') return 'Handle';
  return 'Stacks';
};

/** Text of a single stack option, e.g. a named handle instead of a number. */
const stackOption = (source, option) => {
  const index = source.stacks.options.indexOf(option);
  return (index >= 0 ? source.stacks.labels?.[index] : undefined) ?? option;
};

/** The numeric control's config, shared by stat and stack sources. */
const sourceInput = (source) => (source.kind === 'stat' ? source.stat.input : source.stacks.input);

/** Zero is a real value for stats, so their button clears; stack fields only max. */
const canClear = (source) => sourceInput(source).min === 0;

/** HP a source grants, or null when it grants damage resistance instead. */
const grantText = (source, count) => {
  if (source.overshield !== undefined) return `${fmtNum(overshieldHP(source, state, count), 1)} HP`;
  if (source.kind === 'stat') return `${fmtNum(shieldBonusFor(count), 1)} HP`;
  return null;
};

/** "40 HP overshield · 25% DR on its own HP". */
const overshieldText = (source, count) => {
  const dr = valueAt(source, state, count);
  return `<strong>${grantText(source, count)}</strong> overshield${dr > 0 ? ` · ${fmtPct(dr)} DR on its own HP` : ''}`;
};

const optionDisabled = (source, option) => {
  if (source.id === 'resist') return option < highestProvider(state);
  // Chest mods share 3 slots, so options past the free slots are locked.
  if (isMod(source)) return option > modRoom(state, source);
  // Set bonuses share the 5 armor pieces, so a locked set has no options.
  if (isArmorSet(source)) return setLocked(source);
  return false;
};

/** A chest mod that cannot be equipped because all 3 slots are taken. */
const modLocked = (source) => isMod(source)
  && !isActive(source, state)
  && modRoom(state, source) < 1;

/** A set bonus that cannot be equipped because the armor pieces are already spent. */
const setLocked = (source) => isArmorSet(source)
  && !isActive(source, state)
  && setRoom(state, source) < source.setPieces;

/* Persistence & sharing */

const saveState = () => {
  const token = encodeShare(state);
  try {
    if (token) window.localStorage.setItem(STORAGE_KEY, token);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable.
  }
};

const syncUrlNow = () => {
  try {
    const url = new URL(window.location.href);
    const token = encodeShare(state);
    if (token) url.searchParams.set('s', token);
    else url.searchParams.delete('s');
    window.history.replaceState(null, '', url.toString());
  } catch {
    // file:// or restricted history.
  }
};

const scheduleUrl = () => {
  window.clearTimeout(urlTimer);
  urlTimer = window.setTimeout(syncUrlNow, 250);
};

/* Markup */

const iconHTML = (source) => {
  if (source.icon) {
    return `<img src="${esc(source.icon)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
  }
  return svg(source.glyph ?? 'shield');
};

const numberHTML = (source) => {
  const input = sourceInput(source);
  const label = stackLabel(source);
  const max = input.max === undefined ? '' : ` max="${input.max}"`;
  // An unbounded field has no maximum, so it offers no Max button.
  const bump = input.max === undefined ? '' : `
      <button type="button" class="number__max" data-role="max" aria-label="Set ${esc(source.name)} to maximum">Max</button>`;
  return `<span class="stacks__label">${label}</span>
    <span class="number">
      <input id="value-${source.id}" name="value-${source.id}" class="number__input" data-role="number" type="number" inputmode="numeric" min="${input.min}"${max} step="${input.step}" value="${displayCount(source)}" aria-label="${label}">${bump}
    </span>`;
};

const stacksHTML = (source) => {
  if (source.stacks.input) return numberHTML(source);
  const options = source.stacks.options;
  const label = stackLabel(source);
  const control = source.stacks.select || options.length > 7
    ? `<select id="stack-${source.id}" name="stack-${source.id}" class="select" data-role="stack-select" aria-label="${label}">${options.map((option) => `<option value="${option}">${esc(stackOption(source, option))}</option>`).join('')}</select>`
    : `<span class="seg" role="group" aria-label="${label}">${options.map((option) => `<button type="button" class="seg__btn" data-n="${option}" aria-pressed="false"${optionDisabled(source, option) ? ' disabled' : ''}>${esc(stackOption(source, option))}</button>`).join('')}</span>`;
  return `<span class="stacks__label">${label}</span>${control}`;
};

const cardHTML = (source) => {
  const isStat = source.kind === 'stat';
  let extra = '';
  if (source.kind === 'stacks') extra = `<div class="stacks">${stacksHTML(source)}</div>`;
  else if (isStat) extra = `<div class="stacks">${numberHTML(source)}</div>`;
  extra += '<span class="chip" data-role="chip" hidden></span>';
  extra += `<button class="card__details" type="button" data-role="info" aria-label="Details for ${esc(source.name)}">Details</button>`;

  const body = `
      <span class="card__icon">${iconHTML(source)}</span>
      <span class="card__body">
        <span class="card__name">${esc(source.name)}</span>
        <span class="card__note">${esc(source.note ?? '')}</span>
      </span>
      <span class="card__value" data-role="value">${grantText(source, displayCount(source)) ?? '0%'}</span>
      ${isStat ? '' : '<span class="switch" aria-hidden="true"></span>'}`;
  const main = isStat
    ? `<div class="card__main card__main--stat">${body}</div>`
    : `<button class="card__main" type="button" data-role="toggle" aria-pressed="false">${body}</button>`;

  return `<article class="card" data-id="${source.id}" data-cat="${source.cat}" style="${colorVars(source.color)}">
    ${main}
    <div class="card__extra">${extra}</div>
  </article>`;
};

const classFacetHTML = (category, entry) => `<button class="facet facet--class" type="button"
    data-class="${entry.id}" aria-pressed="false" aria-controls="group-${category.id}"
    title="${esc(entry.name)}" aria-label="${esc(entry.name)}">
    <img src="${esc(entry.icon)}" alt="" aria-hidden="true">
  </button>`;

const elementFacetHTML = (category, entry) => `<button class="facet facet--element" type="button"
    data-element="${entry.id}" aria-pressed="false" aria-controls="group-${category.id}"
    style="${colorVars(entry.color)}" title="${esc(entry.name)}" aria-label="${esc(entry.name)}">
    <img src="${esc(entry.icon)}" alt="" aria-hidden="true"${entry.id === 'prismatic' ? ' data-role="prismatic-icon"' : ''}>
  </button>`;

const facetsHTML = (category) => {
  const facets = category.facets ?? [];
  if (!facets.length) return '';
  const classGroup = facets.includes('class') ? `
      <div class="facets" role="group" aria-label="Class">
        ${CLASSES.map((entry) => classFacetHTML(category, entry)).join('')}
      </div>` : '';
  const elementGroup = facets.includes('element') ? `
      <div class="facets" role="group" aria-label="Subclass">
        ${SUBCLASSES.map((entry) => elementFacetHTML(category, entry)).join('')}
      </div>` : '';
  return `<div class="group__filters" data-role="filters" data-cat="${category.id}" role="group" aria-label="Filter ${esc(category.name)}">
      ${classGroup}
      ${classGroup && elementGroup ? '<span class="group__filters-divider" aria-hidden="true"></span>' : ''}
      ${elementGroup}
      <span class="group__filters-divider" data-role="clear-divider" aria-hidden="true" hidden></span>
      <button class="group__filters-clear" type="button" data-role="clear-filters"
        aria-controls="group-${category.id}" aria-label="Clear class and subclass filters"
        title="Clear filters" hidden>${svg('close')}</button>
    </div>`;
};

const groupHTML = (category) => {
  const list = SOURCES.filter((source) => source.cat === category.id);
  return `<section class="group" data-cat="${category.id}" style="${colorVars(category.color)}">
    <button class="group__head" type="button" data-role="collapse" aria-expanded="true">
      <span class="group__mark">${svg(category.glyph)}</span>
      <span class="group__text">
        <span class="group__name">${esc(category.name)}</span>
        <span class="group__blurb">${esc(category.blurb)}</span>
      </span>
      <span class="group__meta">
        <span data-role="catcount">0/${list.length}</span>
        <span class="group__chevron">${svg('chevron')}</span>
      </span>
    </button>
    ${facetsHTML(category)}
    <div class="cards" id="group-${category.id}">${list.map(cardHTML).join('')}</div>
    <p class="group__empty" data-role="group-empty" hidden></p>
  </section>`;
};

const chipHTML = (category) => {
  const count = SOURCES.filter((source) => source.cat === category.id).length;
  return `<button class="chip-filter" type="button" data-cat="${category.id}" aria-pressed="false" style="${colorVars(category.color)}">
    <span class="dot" aria-hidden="true"></span>${esc(category.name)}
    <span class="count" data-role="chip-count" data-cat="${category.id}">${count}</span>
  </button>`;
};

/* Build & cache */

const wireIconFallbacks = (root) => {
  root.querySelectorAll('.card__icon img').forEach((img) => {
    img.addEventListener('error', () => {
      const card = img.closest('.card');
      const source = card && SOURCE_BY_ID[card.getAttribute('data-id')];
      if (card && source) card.querySelector('.card__icon').innerHTML = svg(source.glyph ?? 'shield');
    }, { once: true });
  });
};

const cacheRefs = () => {
  refs = {};
  groupRefs = {};
  document.querySelectorAll('.card').forEach((el) => {
    const id = el.getAttribute('data-id');
    refs[id] = {
      el,
      toggle: el.querySelector('[data-role="toggle"]'),
      value: el.querySelector('[data-role="value"]'),
      chip: el.querySelector('[data-role="chip"]'),
      segButtons: [...el.querySelectorAll('.seg__btn')],
      select: el.querySelector('[data-role="stack-select"]'),
      number: el.querySelector('[data-role="number"]'),
      max: el.querySelector('[data-role="max"]'),
    };
  });
  document.querySelectorAll('.group').forEach((el) => {
    groupRefs[el.getAttribute('data-cat')] = {
      el,
      head: el.querySelector('.group__head'),
      count: el.querySelector('[data-role="catcount"]'),
      filters: el.querySelector('[data-role="filters"]'),
      filterClear: el.querySelector('[data-role="clear-filters"]'),
      filterClearDivider: el.querySelector('[data-role="clear-divider"]'),
      filterEmpty: el.querySelector('[data-role="group-empty"]'),
      classButtons: [...el.querySelectorAll('.group__filters .facet[data-class]')],
      elementButtons: [...el.querySelectorAll('.group__filters .facet[data-element]')],
    };
  });
};

const build = () => {
  document.querySelectorAll('[data-glyph]').forEach((el) => {
    el.innerHTML = svg(el.getAttribute('data-glyph'));
  });

  document.getElementById('chips').innerHTML =
    `<button class="chip-filter" type="button" data-cat="all" aria-pressed="true" style="--cat-dark:var(--accent);--cat-light:var(--accent)">
      <span class="dot" aria-hidden="true"></span>All
      <span class="count" data-role="all-count">${SOURCES.length}</span>
    </button>
    <button class="chip-filter" type="button" data-cat="active" aria-pressed="false" style="--cat-dark:var(--accent);--cat-light:var(--accent)">
      <span class="dot" aria-hidden="true"></span>Active
      <span class="count" id="activeChipCount">0</span>
    </button>` + CATEGORIES.map(chipHTML).join('');

  document.getElementById('list').innerHTML = CATEGORIES.map(groupHTML).join('');
  cacheRefs();
  wireIconFallbacks(document.getElementById('list'));
};

/* Rendering */

const interactionText = (source) => {
  if (!source.affectedBy) return '';
  const causes = [];
  const resist = resistCount();
  if (source.affectedBy.includes('resist') && resist > 0) causes.push(`Resist x${resist}`);
  if (source.affectedBy.includes('frost-armor') && stacksIn(state, 'frost-armor') > 0) {
    causes.push(`Frost Armor x${stacksIn(state, 'frost-armor')}`);
  }
  if (source.affectedBy.includes('woven-mail') && state['woven-mail']) causes.push('Woven Mail');
  if (source.affectedBy.includes('transcendence') && state.transcendence) causes.push('Transcendence');
  if (source.affectedBy.includes('amplified') && state.amplified) causes.push('Amplified');
  if (!causes.length) return '';
  return `Adjusted by <strong>${causes.join('</strong>, <strong>')}</strong>`;
};

const resistChip = () => {
  const effective = resistCount();
  if (!effective) return '';
  const provider = SOURCES.find((source) => source.resistGrant
    && isActive(source, state)
    && resistGranted(source, state) === effective
    && effective > stacksIn(state, 'resist'));
  if (provider) return `Granted by <strong>${esc(provider.name)}</strong> (x${effective})`;
  return `Manual <strong>x${stacksIn(state, 'resist')}</strong>`;
};

const providerChip = (source) => {
  if (!source.resistGrant || !isActive(source, state)) return '';
  const effective = resistCount();
  const grant = resistGranted(source, state);
  return effective > grant ? `Overridden by <strong>Resist x${effective}</strong>` : '';
};

/** The active source that prevents this one's effect, if any. */
const blocker = (source) => {
  if (!source.blockedBy || !isActive(source, state)) return null;
  const id = source.blockedBy.find((key) => isActive(SOURCE_BY_ID[key], state));
  return id ? SOURCE_BY_ID[id] : null;
};

/** The source this one depends on, when it is not active. */
const missingRequirement = (source) => {
  if (!source.requires || !isActive(source, state)) return null;
  const required = SOURCE_BY_ID[source.requires];
  return required && !isActive(required, state) ? required : null;
};

/** The elemental mod that actually counts (first one at the top value). */
const strongestElementalMod = () => {
  let best = null;
  for (const source of SOURCES) {
    if (!elementalMod(source) || !isActive(source, state)) continue;
    const value = valueAt(source, state);
    if (!best || value > best.value) best = { source, value };
  }
  return best;
};

/** The strongest elemental mod, when another one is at least as strong. */
const supersededElementalMod = (source) => {
  if (!elementalMod(source) || !isActive(source, state)) return null;
  const best = strongestElementalMod();
  if (!best || best.source === source) return null;
  return best.value >= valueAt(source, state) ? best : null;
};

const updateCard = (source) => {
  const ref = refs[source.id];
  if (!ref) return;
  const active = cardActive(source);
  const count = displayCount(source);

  ref.el.classList.toggle('is-active', active);
  ref.el.classList.toggle('is-locked', modLocked(source) || setLocked(source));
  if (ref.toggle) ref.toggle.setAttribute('aria-pressed', active ? 'true' : 'false');

  const grant = grantText(source, count);
  if (grant) {
    ref.value.textContent = grant;
    ref.value.classList.remove('is-grant');
    ref.value.classList.add('is-stat');
  } else if (source.resistGrant) {
    const grant = source.kind === 'stacks' ? count : source.resistGrant;
    ref.value.textContent = `Resist x${grant}`;
    ref.value.classList.remove('is-stat');
    ref.value.classList.add('is-grant');
  } else {
    ref.value.textContent = fmtPct(valueAt(source, state, count));
    ref.value.classList.remove('is-grant');
    ref.value.classList.remove('is-stat');
  }

  if (ref.number) ref.number.value = String(count);
  if (ref.select) ref.select.value = String(count);
  if (ref.max) {
    const clear = canClear(source) && count > 0;
    ref.max.textContent = clear ? 'Clear' : 'Max';
    ref.max.setAttribute('aria-label', clear ? `Clear ${source.name}` : `Set ${source.name} to maximum`);
  }
  ref.segButtons.forEach((button) => {
    const option = Number(button.getAttribute('data-n'));
    button.setAttribute('aria-pressed', option === count ? 'true' : 'false');
    button.disabled = optionDisabled(source, option);
  });

  let chip = '';
  const blocked = blocker(source);
  const missing = missingRequirement(source);
  if (removedBySuper(source)) {
    const verb = source.id === 'woven-mail' ? 'Removed' : 'Disabled';
    chip = `${verb} by <strong>${esc(superName())}</strong>`;
  }
  else if (source.id === 'resist') chip = resistChip();
  else if (setLocked(source)) {
    chip = setBonusesEquipped(state) >= 2
      ? '<strong>2 set bonuses</strong> equipped'
      : 'A 4-piece bonus needs <strong>4 pieces</strong>';
  }
  else if (modLocked(source)) chip = `<strong>${MOD_CAP} mods</strong> equipped`;
  else if (source.resistGrant) chip = providerChip(source);
  else if (blocked) chip = `Prevented by <strong>${esc(blocked.name)}</strong>`;
  else if (missing) chip = `Requires <strong>${esc(missing.name)}</strong>`;
  else if (supersededElementalMod(source)) {
    const best = supersededElementalMod(source);
    chip = best.value > valueAt(source, state)
      ? `Superseded by <strong>${esc(best.source.name)}</strong>`
      : 'Only one element counts per hit';
  }
  else chip = interactionText(source);
  ref.chip.hidden = !chip;
  ref.chip.innerHTML = chip;
};

const superName = () => {
  const active = activeSuper(state);
  return active ? active.name : 'a Super';
};

/** Woven Mail is removed by a Super; the surround fragments are disabled by one. */
const removedBySuper = (source) =>
  (source.id === 'woven-mail' || source.disabledInSuper)
  && isActive(source, state)
  && superActive(state);

/** Whether a source passes the class/subclass facets of its own group. Active
 *  sources stay visible so the EHP total never hides a contributor, and the
 *  Active view ignores the facets entirely. */
const matchesGroupFacets = (source) => {
  if (filter.cat === 'active') return true;
  const facets = CAT_BY_ID[source.cat]?.facets ?? [];
  if (!facets.length) return true;
  if (cardActive(source)) return true;
  if (facets.includes('class') && filter.classId && !matchesClass(source, filter.classId)) return false;
  if (facets.includes('element') && filter.elementId && !matchesSubclass(source, filter.elementId)) return false;
  return true;
};

const updateGroup = (category) => {
  const group = groupRefs[category.id];
  if (!group) return;
  const list = SOURCES.filter((source) => source.cat === category.id);
  const visible = list.filter(matchesGroupFacets);
  const active = visible.filter(cardActive).length;
  group.count.textContent = `${active}/${visible.length}`;
  group.count.title = visible.length === list.length
    ? `${active} of ${list.length} active`
    : `${active} of ${visible.length} shown by this filter (${list.length} in the group)`;
  group.el.classList.toggle('has-active', active > 0);
};

const renderResults = (result) => {
  const dr = clamp(result.totalDR, 0, 1);
  document.getElementById('drValue').textContent = fmtTotalPct(result.totalDR);
  document.getElementById('drRing').style.setProperty('--deg', `${(dr * 360).toFixed(2)}deg`);
  document.getElementById('damageMultiplier').textContent = fmtMult(result.multiplier);
  document.getElementById('damageTaken').textContent = fmtNum(100 * result.multiplier, 1);

  for (const key of ['health', 'shields', 'overshield', 'total']) {
    const el = document.querySelector(`[data-ehp-value="${key}"]`);
    if (el) el.textContent = fmtEhp(result.ehp[key]);
  }
};

const updateAll = () => {
  const result = compute(state);
  renderResults(result);
  SOURCES.forEach(updateCard);
  document.getElementById('activeChipCount').textContent = String(result.activeCount);
  trackActivePins();
  applyFilter();
  saveState();
  scheduleUrl();
};

/* Filtering */

/**
 * Keep cards that leave the build pinned while the Active filter is engaged, so a shared
 * build can be edited without the row disappearing. Pins last until the chip is clicked
 * again or the page reloads; sources that come back to the build leave the pinned set.
 */
const trackActivePins = () => {
  const active = new Set(SOURCES.filter(cardActive).map((source) => source.id));
  if (filter.cat === 'active') {
    for (const id of lastActive) if (!active.has(id)) pinned.add(id);
    for (const id of active) pinned.delete(id);
  }
  lastActive = active;
};

const paintChips = () => {
  document.querySelectorAll('.chip-filter').forEach((button) => {
    button.setAttribute('aria-pressed', button.getAttribute('data-cat') === filter.cat ? 'true' : 'false');
  });
};

/** Sync every group's class/subclass row with the shared filter state. */
const paintFacets = () => {
  const show = filter.cat !== 'active';
  CATEGORIES.forEach((category) => {
    const group = groupRefs[category.id];
    if (!group) return;
    const facets = category.facets ?? [];
    if (group.filters) group.filters.hidden = !facets.length || !show;
    if (!facets.length) return;

    const classApplied = facets.includes('class') && Boolean(filter.classId);
    const elementApplied = facets.includes('element') && Boolean(filter.elementId);

    group.classButtons.forEach((button) => {
      const id = button.getAttribute('data-class');
      const entry = CLASSES.find((item) => item.id === id);
      if (!entry) return;
      const pressed = filter.classId === id;
      button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      button.title = pressed ? `${entry.name} (click to clear)` : entry.name;
      button.setAttribute('aria-label', entry.name);
    });

    group.elementButtons.forEach((button) => {
      const id = button.getAttribute('data-element');
      const entry = SUBCLASSES.find((item) => item.id === id);
      if (!entry) return;
      const name = (filter.classId && SUBCLASS_NAMES[filter.classId]?.[id]) || entry.name;
      const base = id === 'prismatic'
        ? `${name}. Includes compatible sources from other subclasses.`
        : name;
      const pressed = filter.elementId === id;
      button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      button.title = pressed ? `${base} Click to clear.` : base;
      button.setAttribute('aria-label', name);
      if (id === 'prismatic') {
        button.setAttribute('aria-description', 'Includes compatible sources from other subclasses.');
        const img = button.querySelector('[data-role="prismatic-icon"]');
        const src = (filter.classId && entry.classIcons?.[filter.classId]) || entry.icon;
        if (img && img.getAttribute('src') !== src) img.setAttribute('src', src);
      } else {
        button.removeAttribute('aria-description');
      }
    });

    if (group.filterClear) {
      group.filterClear.hidden = !show || !(classApplied || elementApplied);
      if (group.filterClearDivider) group.filterClearDivider.hidden = group.filterClear.hidden;
    }
  });
};

/** Category chips count the sources their group would show under the facets. */
const paintChipCounts = () => {
  const counts = {};
  let all = 0;
  SOURCES.forEach((source) => {
    if (!matchesGroupFacets(source)) return;
    counts[source.cat] = (counts[source.cat] ?? 0) + 1;
    all += 1;
  });
  document.querySelectorAll('[data-role="chip-count"]').forEach((el) => {
    const cat = el.getAttribute('data-cat');
    const count = counts[cat] ?? 0;
    el.textContent = String(count);
    const button = el.closest('.chip-filter');
    const total = SOURCES.filter((source) => source.cat === cat).length;
    if (button) {
      button.title = filter.cat !== 'active' && count !== total
        ? `Showing ${count} of ${total} under the current class and subclass filter`
        : '';
    }
  });
  const allCount = document.querySelector('[data-role="all-count"]');
  if (allCount) {
    allCount.textContent = String(all);
    const button = allCount.closest('.chip-filter');
    if (button) {
      button.title = filter.cat !== 'active' && all !== SOURCES.length
        ? `Showing ${all} of ${SOURCES.length} under the current class and subclass filter`
        : '';
    }
  }
};

const applyFilter = (expandGroups = false) => {
  const query = filter.q.trim().toLowerCase();
  let visible = 0;

  SOURCES.forEach((source) => {
    const ref = refs[source.id];
    if (!ref) return;
    const inCat = filter.cat === 'active'
      ? cardActive(source) || pinned.has(source.id)
      : filter.cat === 'all' || source.cat === filter.cat;
    const ok = inCat && matchesGroupFacets(source) && (!query || haystack(source).includes(query));
    ref.el.hidden = !ok;
    if (ok) visible += 1;
  });

  let shownGroups = 0;

  CATEGORIES.forEach((category) => {
    const group = groupRefs[category.id];
    if (!group) return;
    const inView = filter.cat === 'all' || filter.cat === 'active' || filter.cat === category.id;
    const any = SOURCES.some((source) => source.cat === category.id && !refs[source.id].el.hidden);
    const facets = category.facets ?? [];
    const filtered = filter.cat !== 'active' && (
      (facets.includes('class') && filter.classId)
      || (facets.includes('element') && filter.elementId)
    );
    const keepEmpty = inView && !any && filtered;
    const show = inView && (any || keepEmpty);

    group.el.hidden = !show;
    if (group.filterEmpty) {
      group.filterEmpty.hidden = !keepEmpty;
      group.filterEmpty.textContent = query
        ? 'No sources match this search and filter.'
        : 'No sources match this class and subclass.';
    }
    if (show) shownGroups += 1;
    if ((query || expandGroups) && (any || keepEmpty)) {
      group.el.classList.remove('is-collapsed');
      group.head.setAttribute('aria-expanded', 'true');
    }
  });

  const empty = document.getElementById('empty');
  empty.hidden = shownGroups !== 0;
  empty.textContent = filter.cat === 'active' && !query
    ? 'No sources selected yet.'
    : (filter.classId || filter.elementId)
      ? 'No sources match these filters.'
      : 'No sources match that search.';
  document.getElementById('resultCount').textContent = `${visible} ${visible === 1 ? 'source' : 'sources'}`;
  CATEGORIES.forEach(updateGroup);
  paintFacets();
  paintChipCounts();
};

/** Remember the current tab's query, then show the query owned by the tab being opened. */
const switchTab = (cat) => {
  tabQueries[filter.cat] = filter.q;
  filter.cat = cat;
  filter.q = tabQueries[cat] ?? '';
  const search = document.getElementById('search');
  if (search) search.value = filter.q;
  updateSearchClear();
  pinned.clear();
  paintChips();
  applyFilter(true);
};

const updateSearchClear = () => {
  const search = document.getElementById('search');
  const clear = document.getElementById('searchClear');
  if (search && clear) clear.hidden = !search.value;
};

const clearSearch = () => {
  const search = document.getElementById('search');
  if (!search) return;
  search.value = '';
  filter.q = '';
  tabQueries[filter.cat] = '';
  updateSearchClear();
  applyFilter();
};

/* Interactions */

const toast = (message) => {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('is-visible'), 2200);
};

/** Refuse a set bonus once the armor pieces are spent. */
const refuseSetBonus = (source) => {
  if (!setLocked(source)) return false;
  toast(setBonusesEquipped(state) >= 2
    ? 'Two set bonuses are already equipped'
    : 'A 4-piece set bonus needs 4 armor pieces');
  updateAll();
  return true;
};

const toggleSource = (source) => {
  if (source.id === 'resist' && highestProvider(state) > 0) {
    toast('Resist is being granted by an active source');
    return;
  }

  if (modLocked(source)) {
    toast(`All ${MOD_CAP} resistance mods are equipped`);
    return;
  }

  if (refuseSetBonus(source)) return;

  if (isActive(source, state)) {
    memory[source.id] = displayCount(source);
    state[stateKey(source)] = source.kind === 'stacks' ? (source.stacks.zeroActive ? null : 0) : false;
  } else if (source.kind === 'stacks') {
    const wanted = typeof memory[source.id] === 'number' ? memory[source.id] : source.stacks.initial;
    if (source.stacks.input) {
      const ceiling = source.stacks.input.max ?? Infinity;
      state[stateKey(source)] = Math.min(ceiling, Math.max(source.stacks.input.min, wanted));
    } else {
      const options = source.stacks.options;
      const picked = options.includes(wanted) ? wanted : options[options.length - 1];
      // Remembered stacks can exceed the free chest slots now.
      state[stateKey(source)] = source.cat === 'mods' ? Math.min(picked, modRoom(state, source)) : picked;
    }
  } else {
    state[stateKey(source)] = true;
    // Only one Super Ability can be active at a time.
    if (isSuperAbility(source)) {
      for (const other of SOURCES) {
        if (other.id !== source.id && isSuperAbility(other) && isActive(other, state)) {
          memory[other.id] = displayCount(other);
          state[stateKey(other)] = false;
        }
      }
    }
  }
  updateAll();
};

const setStack = (source, value) => {
  let next = value;
  if (value > 0 && refuseSetBonus(source)) return;
  if (source.cat === 'mods' && source.kind === 'stacks') {
    const room = modRoom(state, source);
    if (next > room) {
      toast(`Only ${MOD_CAP} resistance mods can be equipped`);
      next = room;
    }
  }
  if (next === 0 && !source.stacks.zeroActive) {
    state[stateKey(source)] = 0;
  } else {
    state[stateKey(source)] = next;
    memory[source.id] = next;
  }
  updateAll();
};

const setNumber = (source, raw) => {
  const input = sourceInput(source);
  const value = Math.round(Number(raw));
  if (!Number.isFinite(value) || value < input.min) {
    state[stateKey(source)] = source.kind === 'stat' ? source.stat.initial : 0;
    updateAll();
    return;
  }
  // Health Stat is free-form; the other fields snap to their step.
  const ceiling = input.max ?? Infinity;
  const clamped = Math.min(ceiling, Math.max(input.min, value));
  const next = source.kind === 'stat'
    ? clamped
    : Math.min(ceiling, input.min + Math.round((clamped - input.min) / input.step) * input.step);
  if (refuseSetBonus(source)) return;
  state[stateKey(source)] = next;
  memory[source.id] = next;
  updateAll();
};

const toggleGroup = (head) => {
  const group = head.closest('.group');
  const collapsed = group.classList.toggle('is-collapsed');
  head.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
};

const stackText = (source, count) => {
  if (source.kind !== 'stacks') return '';
  if (source.stacks.unit === 'stat') return ` · Guard stat ${count}`;
  if (source.stacks.unit === 'charge') return ` · ${count} Armor Charge`;
  if (source.stacks.unit === 'tier') return ` · Resist x${count}`;
  if (source.stacks.unit === 'handle') return ` · ${stackOption(source, count)} Handle`;
  return ` · ${count} ${count === 1 ? 'stack' : 'stacks'}`;
};

const openInfo = (id) => {
  const source = SOURCE_BY_ID[id];
  if (!source) return;
  const category = CAT_BY_ID[source.cat];
  const count = displayCount(source);
  const dialog = document.getElementById('infoDialog');
  const iconHost = document.getElementById('dialogIcon');
  iconHost.style.cssText = colorVars(source.color);
  iconHost.style.color = 'var(--cat)';
  iconHost.innerHTML = iconHTML(source);
  const image = iconHost.querySelector('img');
  if (image) {
    image.addEventListener('error', () => {
      iconHost.innerHTML = svg(source.glyph ?? 'shield');
    }, { once: true });
  }

  const bits = [category.name];
  if (source.element) bits.push(ELEMENT_NAMES[source.element] ?? source.element);
  document.getElementById('dialogCat').textContent = bits.join(' · ');
  document.getElementById('dialogTitle').textContent = source.name;

  let valueText;
  if (source.kind === 'stat') {
    const stat = `${esc(source.name)} <strong>${statLabel(source, count)}</strong>`;
    valueText = source.overshield !== undefined
      ? `${stat} · ${overshieldText(source, count)}`
      : `${stat} · <strong>${grantText(source, count)}</strong> above the 130 base`;
  } else if (source.overshield !== undefined) {
    valueText = `${overshieldText(source, count)} · ${isActive(source, state) ? 'active' : 'not active'}${stackText(source, count)}`;
  } else if (source.resistGrant) {
    const grant = source.kind === 'stacks' ? count : source.resistGrant;
    valueText = `Grants <strong>Resist x${grant}</strong> · ${isActive(source, state) ? 'active' : 'not active'}`;
  } else if (source.id === 'resist') {
    const effective = resistCount();
    valueText = effective
      ? `Effective <strong>Resist x${effective}</strong> (${fmtPct(valueAt(source, state))})`
      : 'No Resist stacks active';
  } else {
    valueText = `Value <strong>${fmtPct(valueAt(source, state, count))}</strong> · ${isActive(source, state) ? 'active' : 'not active'}${stackText(source, count)}`;
  }
  document.getElementById('dialogValue').innerHTML = valueText;
  document.getElementById('dialogInfo').textContent = source.info ?? source.note ?? '';
  document.getElementById('dialogDetail').textContent = source.detail ?? '';

  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
};

const fallbackCopy = (text) => {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
};

const copyLink = () => {
  syncUrlNow();
  const text = window.location.href;
  const done = (ok) => toast(ok ? 'Link copied to clipboard' : 'Copy failed. You can use the address bar.');
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => done(true), () => done(fallbackCopy(text)));
  } else {
    done(fallbackCopy(text));
  }
};

const reset = () => {
  state = defaults();
  memory = {};
  pinned.clear();
  lastActive = new Set();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore.
  }
  updateAll();
  syncUrlNow();
  toast('All sources cleared');
};

/* Theme */

const applyTheme = (theme) => {
  document.documentElement.setAttribute('data-theme', theme);
  const toggle = document.getElementById('themeToggle');
  toggle.dataset.pos = theme === 'dark' ? '1' : '0';
  toggle.setAttribute('aria-checked', String(theme === 'dark'));
  toggle.setAttribute('title', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  const iconLink = document.querySelector('link[rel="icon"]');
  if (iconLink) iconLink.setAttribute('href', theme === 'light' ? 'favicon-light.svg' : 'favicon.svg');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#07080d' : '#eef0f7');
};

const initTheme = () => {
  let stored = null;
  try {
    stored = window.localStorage.getItem(THEME_KEY);
  } catch {
    // Ignore.
  }
  const theme = stored
    ?? (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  applyTheme(theme);
};

const setTheme = (theme) => {
  if (document.documentElement.getAttribute('data-theme') === theme) return;
  applyTheme(theme);
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore.
  }
};

const toggleTheme = () => {
  setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
};

/* Events */

const bind = () => {
  const list = document.getElementById('list');
  list.addEventListener('click', (event) => {
    const facet = event.target.closest('.facet');
    if (facet) {
      const classId = facet.getAttribute('data-class');
      const elementId = facet.getAttribute('data-element');
      if (classId) filter.classId = filter.classId === classId ? null : classId;
      else if (elementId) filter.elementId = filter.elementId === elementId ? null : elementId;
      updateAll();
      return;
    }
    const clearFilters = event.target.closest('[data-role="clear-filters"]');
    if (clearFilters) {
      filter.classId = null;
      filter.elementId = null;
      updateAll();
      return;
    }
    const segment = event.target.closest('.seg__btn');
    if (segment) {
      setStack(SOURCE_BY_ID[segment.closest('.card').getAttribute('data-id')], Number(segment.getAttribute('data-n')));
      return;
    }
    const max = event.target.closest('[data-role="max"]');
    if (max) {
      const source = SOURCE_BY_ID[max.closest('.card').getAttribute('data-id')];
      const ceiling = sourceInput(source).max;
      if (ceiling === undefined) return;
      // Any value clears a zero-based field; only zero offers the maximum.
      const clear = canClear(source) && displayCount(source) > 0;
      setNumber(source, clear ? 0 : ceiling);
      return;
    }
    const info = event.target.closest('[data-role="info"]');
    if (info) {
      openInfo(info.closest('.card').getAttribute('data-id'));
      return;
    }
    const head = event.target.closest('.group__head');
    if (head) {
      toggleGroup(head);
      return;
    }
    const toggle = event.target.closest('[data-role="toggle"]');
    if (toggle) {
      toggleSource(SOURCE_BY_ID[toggle.closest('.card').getAttribute('data-id')]);
      return;
    }
    // Clicking the card padding (around the footer controls) toggles too,
    // unless the click landed on a control.
    const card = event.target.closest('.card');
    if (card && !event.target.closest('input, select, label, .stacks, .number, .card__details')) {
      const source = SOURCE_BY_ID[card.getAttribute('data-id')];
      // Only cards with a toggle react to padding clicks (stats have none).
      if (source && refs[source.id]?.toggle) toggleSource(source);
    }
  });

  list.addEventListener('change', (event) => {
    const number = event.target.closest('[data-role="number"]');
    if (number) {
      setNumber(SOURCE_BY_ID[number.closest('.card').getAttribute('data-id')], number.value);
      return;
    }
    const select = event.target.closest('[data-role="stack-select"]');
    if (select) setStack(SOURCE_BY_ID[select.closest('.card').getAttribute('data-id')], Number(select.value));
  });

  list.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    const number = event.target.closest('[data-role="number"]');
    if (number) {
      event.preventDefault();
      number.blur();
    }
  });

  document.getElementById('chips').addEventListener('click', (event) => {
    const chip = event.target.closest('.chip-filter');
    if (!chip) return;
    switchTab(chip.getAttribute('data-cat'));
  });

  const search = document.getElementById('search');
  search.addEventListener('input', () => {
    filter.q = search.value;
    tabQueries[filter.cat] = filter.q;
    updateSearchClear();
    applyFilter();
  });
  document.getElementById('searchClear').addEventListener('click', () => {
    clearSearch();
    search.focus();
  });

  document.getElementById('copyLink').addEventListener('click', copyLink);
  document.getElementById('reset').addEventListener('click', reset);
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);

  const calcSwitch = document.getElementById('calcSwitch');
  calcSwitch.addEventListener('click', (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    calcSwitch.dataset.pos = calcSwitch.dataset.pos === '0' ? '1' : '0';
    window.setTimeout(() => {
      window.location.href = calcSwitch.href;
    }, 200);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.activeElement === search && search.value) {
      clearSearch();
      search.blur();
    }
  });

  const dialog = document.getElementById('infoDialog');
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
};

/* Boot */

initTheme();
build();
bind();
paintChips();
updateAll();
applyFilter();

if (sharedFromUrl) toast('Shared loadout loaded');
