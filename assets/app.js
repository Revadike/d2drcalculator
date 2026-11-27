/* Destiny 2 Damage Resist Calculator - UI */
(function () {
  'use strict';

  var DR = window.DR;
  if (!DR) return;

  var SOURCES = DR.SOURCES;
  var CATEGORIES = DR.CATEGORIES;
  var CAT_BY_ID = {};
  CATEGORIES.forEach(function (c) { CAT_BY_ID[c.id] = c; });

  var STORAGE_KEY = 'd2dr:state:v1';
  var THEME_KEY = 'd2dr:theme:v1';
  var ELEMENT_NAMES = {
    arc: 'Arc', solar: 'Solar', void: 'Void', stasis: 'Stasis',
    strand: 'Strand', prismatic: 'Prismatic'
  };

  var sharedFromUrl = false;
  var state = loadState();
  var memory = {};
  var filter = { q: '', cat: 'all' };
  var refs = {};
  var groupRefs = {};
  var urlTimer = null;
  var toastTimer = null;
  var haystacks = {};

  /* ---------------------------------------------------------------------- *
   * Glyphs (hand-drawn, 24x24, stroke based)
   * ---------------------------------------------------------------------- */

  var GLYPHS = {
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
    chevron: '<path d="m6 9 6 6 6-6"/>'
  };

  function svg(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (GLYPHS[name] || GLYPHS.shield) + '</svg>';
  }

  /* ---------------------------------------------------------------------- *
   * Helpers
   * ---------------------------------------------------------------------- */

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtNum(n, digits) {
    if (!isFinite(n)) return '∞';
    return n.toLocaleString('en-US', {
      maximumFractionDigits: digits,
      minimumFractionDigits: 0
    });
  }

  function fmtPct(fraction) {
    return fmtNum(fraction * 100, 2) + '%';
  }

  function fmtTotalPct(fraction) {
    return fmtNum(fraction * 100, 1) + '%';
  }

  function fmtMult(m) {
    if (!isFinite(m)) return '×0';
    if (m === 0) return '×0';
    if (m >= 0.1) return '×' + m.toFixed(2);
    return '×' + m.toPrecision(2);
  }

  function fmtEhp(v) {
    if (v === Infinity) return '∞';
    return fmtNum(v, 1);
  }

  function haystack(src) {
    if (!haystacks[src.id]) {
      haystacks[src.id] = [
        src.name, src.note || '', src.info || '', src.detail || '',
        CAT_BY_ID[src.cat].name, src.id
      ].join(' ').toLowerCase();
    }
    return haystacks[src.id];
  }

  function displayCount(src) {
    if (src.kind !== 'stacks') return 0;
    if (DR.isActive(src, state)) return DR.stacksIn(state, src.id);
    var remembered = memory[src.id];
    return typeof remembered === 'number' ? remembered : src.stacks.initial;
  }

  function allowedOptions(src) {
    if (src.id === 'frost-armor' && !state.whisperOfRime) {
      return src.stacks.options.filter(function (o) { return o <= 5; });
    }
    return src.stacks.options;
  }

  function stackLabel(src) {
    return src.id === 'sword-guard' ? 'Guard Res' : 'Stacks';
  }

  /* ---------------------------------------------------------------------- *
   * Persistence & sharing
   * ---------------------------------------------------------------------- */

  function activeMap() {
    var map = {};
    SOURCES.forEach(function (src) {
      if (!DR.isActive(src, state)) return;
      map[src.id] = src.kind === 'stacks' ? DR.stacksIn(state, src.id) : 1;
    });
    return map;
  }

  function decodeToken(token) {
    try {
      var b64 = token.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var payload = JSON.parse(atob(b64));
      if (!payload || !payload.s) return null;
      var next = DR.sanitizeState(payload.s);
      next.whisperOfRime = !!payload.r;
      return next;
    } catch (err) {
      return null;
    }
  }

  function loadState() {
    try {
      var token = new URLSearchParams(window.location.search).get('s');
      if (token) {
        var shared = decodeToken(token);
        if (shared) {
          sharedFromUrl = true;
          return shared;
        }
      }
    } catch (err) { /* ignore malformed URLs */ }

    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var data = JSON.parse(raw);
        if (data && data.v === 1 && data.s) {
          var stored = DR.sanitizeState(data.s);
          stored.whisperOfRime = !!data.r;
          return stored;
        }
      }
    } catch (err) { /* private mode */ }

    return DR.defaults();
  }

  function encodeToken() {
    var payload = { v: 1, s: activeMap() };
    if (state.whisperOfRime) payload.r = 1;
    return btoa(JSON.stringify(payload))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        v: 1,
        r: state.whisperOfRime ? 1 : 0,
        s: activeMap()
      }));
    } catch (err) { /* storage unavailable */ }
  }

  function syncUrlNow() {
    try {
      var url = new URL(window.location.href);
      var any = DR.SOURCES.some(function (src) { return DR.isActive(src, state); });
      if (any || state.whisperOfRime) url.searchParams.set('s', encodeToken());
      else url.searchParams.delete('s');
      window.history.replaceState(null, '', url.toString());
    } catch (err) { /* file:// */ }
  }

  function scheduleUrl() {
    window.clearTimeout(urlTimer);
    urlTimer = window.setTimeout(syncUrlNow, 250);
  }

  /* ---------------------------------------------------------------------- *
   * Markup
   * ---------------------------------------------------------------------- */

  function iconHTML(src) {
    if (src.icon) {
      return '<img src="' + esc(src.icon) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">';
    }
    return svg(src.glyph || 'shield');
  }

  function stacksHTML(src) {
    var opts = allowedOptions(src);
    var label = stackLabel(src);
    var control;
    if (opts.length > 7) {
      control = '<select class="select" data-role="stack-select" aria-label="' + label + '">' +
        opts.map(function (o) { return '<option value="' + o + '">' + o + '</option>'; }).join('') +
        '</select>';
    } else {
      control = '<span class="seg" role="group" aria-label="' + label + '">' +
        opts.map(function (o) {
          return '<button type="button" class="seg__btn" data-n="' + o + '" aria-pressed="false">' + o + '</button>';
        }).join('') + '</span>';
    }
    return '<span class="stacks__label">' + label + '</span>' + control;
  }

  function cardHTML(src) {
    var cat = CAT_BY_ID[src.cat];
    var extra = '';
    if (src.kind === 'stacks') extra += '<div class="stacks">' + stacksHTML(src) + '</div>';
    extra += '<span class="chip" data-role="chip" hidden></span>';
    if (src.id === 'frost-armor') {
      extra += '<label class="chip chip--rime" title="Whisper of Rime raises the cap from 5 to 7 stacks">' +
        '<input type="checkbox" data-role="rime"> <span>Whisper of Rime</span></label>';
    }
    extra += '<button class="card__details" type="button" data-role="info" aria-label="Details for ' +
      esc(src.name) + '">Details</button>';

    return '<article class="card" data-id="' + src.id + '" data-cat="' + src.cat + '"' +
      (src.element ? ' data-element="' + src.element + '"' : '') +
      ' style="--cat:' + cat.color + '">' +
      '<button class="card__main" type="button" data-role="toggle" aria-pressed="false">' +
        '<span class="card__icon">' + iconHTML(src) + '</span>' +
        '<span class="card__body">' +
          '<span class="card__name">' + esc(src.name) + '</span>' +
          '<span class="card__note">' + esc(src.note || '') + '</span>' +
        '</span>' +
        '<span class="card__value" data-role="value">0%</span>' +
        '<span class="switch" aria-hidden="true"></span>' +
      '</button>' +
      '<div class="card__extra">' + extra + '</div>' +
    '</article>';
  }

  function groupHTML(cat) {
    var list = SOURCES.filter(function (s) { return s.cat === cat.id; });
    return '<section class="group" data-cat="' + cat.id + '" style="--cat:' + cat.color + '">' +
      '<button class="group__head" type="button" data-role="collapse" aria-expanded="true">' +
        '<span class="group__mark">' + svg(cat.glyph) + '</span>' +
        '<span class="group__text">' +
          '<span class="group__name">' + esc(cat.name) + '</span>' +
          '<span class="group__blurb">' + esc(cat.blurb) + '</span>' +
        '</span>' +
        '<span class="group__meta">' +
          '<span data-role="catcount">0/' + list.length + '</span>' +
          '<span class="group__chevron">' + svg('chevron') + '</span>' +
        '</span>' +
      '</button>' +
      '<div class="cards" id="group-' + cat.id + '">' + list.map(cardHTML).join('') + '</div>' +
    '</section>';
  }

  function chipHTML(cat) {
    var count = SOURCES.filter(function (s) { return s.cat === cat.id; }).length;
    return '<button class="chip-filter" type="button" data-cat="' + cat.id + '" aria-pressed="false" ' +
      'style="--cat:' + cat.color + '">' +
      '<span class="dot" aria-hidden="true"></span>' + esc(cat.name) +
      ' <span class="count">' + count + '</span></button>';
  }

  /* ---------------------------------------------------------------------- *
   * Build & cache
   * ---------------------------------------------------------------------- */

  function build() {
    document.querySelectorAll('[data-glyph]').forEach(function (el) {
      el.innerHTML = svg(el.getAttribute('data-glyph'));
    });

    document.getElementById('chips').innerHTML =
      '<button class="chip-filter" type="button" data-cat="all" aria-pressed="true" ' +
      'style="--cat:var(--accent)"><span class="dot" aria-hidden="true"></span>All ' +
      '<span class="count">' + SOURCES.length + '</span></button>' +
      CATEGORIES.map(chipHTML).join('');

    document.getElementById('list').innerHTML = CATEGORIES.map(groupHTML).join('');
    cacheRefs();
    wireIconFallbacks(document.getElementById('list'));
  }

  function cacheRefs() {
    refs = {};
    groupRefs = {};
    document.querySelectorAll('.card').forEach(function (el) {
      var id = el.getAttribute('data-id');
      refs[id] = {
        el: el,
        toggle: el.querySelector('[data-role="toggle"]'),
        value: el.querySelector('[data-role="value"]'),
        chip: el.querySelector('[data-role="chip"]'),
        stacksHost: el.querySelector('.stacks'),
        rime: el.querySelector('[data-role="rime"]'),
        segBtns: Array.prototype.slice.call(el.querySelectorAll('.seg__btn')),
        select: el.querySelector('[data-role="stack-select"]')
      };
    });
    document.querySelectorAll('.group').forEach(function (el) {
      groupRefs[el.getAttribute('data-cat')] = {
        el: el,
        head: el.querySelector('.group__head'),
        count: el.querySelector('[data-role="catcount"]')
      };
    });
  }

  function wireIconFallbacks(root) {
    root.querySelectorAll('.card__icon img').forEach(function (img) {
      img.addEventListener('error', function () {
        var card = img.closest('.card');
        var src = card && DR.SOURCE_BY_ID[card.getAttribute('data-id')];
        var host = card && card.querySelector('.card__icon');
        if (host && src) host.innerHTML = svg(src.glyph || 'shield');
      }, { once: true });
    });
  }

  /* ---------------------------------------------------------------------- *
   * Rendering
   * ---------------------------------------------------------------------- */

  function interactionText(src) {
    if (!src.affectedBy) return '';
    var causes = [];
    var resist = DR.stacksIn(state, 'resist');
    var frost = DR.stacksIn(state, 'frost-armor');
    if (src.affectedBy.indexOf('resist') !== -1 && resist > 0) causes.push('Resist x' + resist);
    if (src.affectedBy.indexOf('frost-armor') !== -1 && frost > 0) causes.push('Frost Armor x' + frost);
    if (src.affectedBy.indexOf('woven-mail') !== -1 && state['woven-mail']) causes.push('Woven Mail');
    if (src.affectedBy.indexOf('transcendence') !== -1 && state.transcendence) causes.push('Transcendence');
    if (!causes.length) return '';
    return 'Adjusted by <strong>' + causes.join('</strong>, <strong>') + '</strong>';
  }

  function updateCard(src) {
    var ref = refs[src.id];
    if (!ref) return;
    var active = DR.isActive(src, state);
    var count = displayCount(src);
    var value = DR.valueAt(src, state, count);

    ref.el.classList.toggle('is-active', active);
    ref.toggle.setAttribute('aria-pressed', active ? 'true' : 'false');
    ref.value.textContent = fmtPct(value);
    ref.value.classList.toggle('is-negative', value < 0);

    if (ref.select) ref.select.value = String(count);
    ref.segBtns.forEach(function (btn) {
      var on = Number(btn.getAttribute('data-n')) === count;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    if (ref.rime) ref.rime.checked = !!state.whisperOfRime;

    if (ref.chip) {
      var text = interactionText(src);
      ref.chip.hidden = !text;
      ref.chip.innerHTML = text;
    }
  }

  function updateGroup(cat) {
    var group = groupRefs[cat.id];
    if (!group) return;
    var list = SOURCES.filter(function (s) { return s.cat === cat.id; });
    var active = list.filter(function (s) { return DR.isActive(s, state); }).length;
    group.count.textContent = active + '/' + list.length;
    group.el.classList.toggle('has-active', active > 0);
  }

  function renderResults(result) {
    var dr = Math.min(1, Math.max(0, result.totalDR));
    document.getElementById('drValue').textContent = fmtTotalPct(result.totalDR);
    document.getElementById('drRing').style.setProperty('--deg', (dr * 360).toFixed(2) + 'deg');
    document.getElementById('damageMultiplier').textContent = fmtMult(result.multiplier);
    document.getElementById('damageTaken').textContent = fmtNum(100 * result.multiplier, 1);

    ['health', 'shields', 'overshield', 'total'].forEach(function (key) {
      var el = document.querySelector('[data-ehp-value="' + key + '"]');
      if (el) el.textContent = fmtEhp(result.ehp[key]);
    });

    var pill = document.getElementById('activeCount');
    if (result.activeCount === 0) {
      pill.textContent = 'no sources active';
      pill.classList.remove('is-live');
    } else {
      pill.textContent = result.activeCount + (result.activeCount === 1 ? ' source active' : ' sources active');
      pill.classList.add('is-live');
    }
  }

  function updateAll() {
    var result = DR.compute(state);
    renderResults(result);
    SOURCES.forEach(updateCard);
    CATEGORIES.forEach(updateGroup);
    saveState();
    scheduleUrl();
  }

  /* ---------------------------------------------------------------------- *
   * Filtering
   * ---------------------------------------------------------------------- */

  function applyFilter() {
    var q = filter.q.trim().toLowerCase();
    var visible = 0;

    SOURCES.forEach(function (src) {
      var ref = refs[src.id];
      if (!ref) return;
      var ok = (filter.cat === 'all' || src.cat === filter.cat) &&
        (!q || haystack(src).indexOf(q) !== -1);
      ref.el.hidden = !ok;
      if (ok) visible += 1;
    });

    CATEGORIES.forEach(function (cat) {
      var group = groupRefs[cat.id];
      if (!group) return;
      var any = SOURCES.some(function (src) {
        return src.cat === cat.id && !refs[src.id].el.hidden;
      });
      group.el.hidden = !any;
      if (q && any) {
        group.el.classList.remove('is-collapsed');
        group.head.setAttribute('aria-expanded', 'true');
      }
    });

    document.getElementById('empty').hidden = visible !== 0;
    document.getElementById('resultCount').textContent =
      visible + (visible === 1 ? ' source' : ' sources');
  }

  /* ---------------------------------------------------------------------- *
   * Interactions
   * ---------------------------------------------------------------------- */

  function toggleSource(src) {
    if (DR.isActive(src, state)) {
      memory[src.id] = displayCount(src);
      if (src.kind === 'stacks') state[src.id] = src.stacks.zeroActive ? null : 0;
      else state[src.id] = false;
    } else if (src.kind === 'stacks') {
      var opts = allowedOptions(src);
      var wanted = typeof memory[src.id] === 'number' ? memory[src.id] : src.stacks.initial;
      state[src.id] = opts.indexOf(wanted) !== -1 ? wanted : opts[opts.length - 1];
    } else {
      state[src.id] = true;
    }
    updateAll();
  }

  function setStack(src, n) {
    if (n === 0 && !src.stacks.zeroActive) {
      state[src.id] = 0;
    } else {
      state[src.id] = n;
      memory[src.id] = n;
    }
    updateAll();
  }

  function setRime(on) {
    state.whisperOfRime = !!on;
    var frost = DR.SOURCE_BY_ID['frost-armor'];
    if (!on && DR.stacksIn(state, 'frost-armor') > 5) {
      state['frost-armor'] = 5;
      memory['frost-armor'] = 5;
    }
    var ref = refs['frost-armor'];
    if (ref && ref.stacksHost) {
      ref.stacksHost.innerHTML = stacksHTML(frost);
      cacheRefs();
      wireIconFallbacks(document.getElementById('list'));
    }
    updateAll();
    toast(on ? 'Whisper of Rime: Frost Armor caps at x7' : 'Frost Armor caps at x5 without Whisper of Rime');
  }

  function toggleGroup(head) {
    var group = head.closest('.group');
    var collapsed = group.classList.toggle('is-collapsed');
    head.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  }

  function openInfo(id) {
    var src = DR.SOURCE_BY_ID[id];
    if (!src) return;
    var cat = CAT_BY_ID[src.cat];
    var count = displayCount(src);
    var value = DR.valueAt(src, state, count);
    var dialog = document.getElementById('infoDialog');
    var iconHost = document.getElementById('dialogIcon');
    iconHost.style.color = cat.color;
    iconHost.innerHTML = iconHTML(src);
    var img = iconHost.querySelector('img');
    if (img) {
      img.addEventListener('error', function () {
        iconHost.innerHTML = svg(src.glyph || 'shield');
      }, { once: true });
    }

    var bits = [cat.name];
    if (src.element) bits.push(ELEMENT_NAMES[src.element] || src.element);
    document.getElementById('dialogCat').textContent = bits.join(' · ');
    document.getElementById('dialogTitle').textContent = src.name;

    var stackTxt = '';
    if (src.kind === 'stacks') {
      stackTxt = src.id === 'sword-guard'
        ? ' · Guard Resistance ' + count
        : ' · ' + count + (count === 1 ? ' stack' : ' stacks');
    }
    document.getElementById('dialogValue').innerHTML =
      'Value <strong>' + fmtPct(value) + '</strong> · ' +
      (DR.isActive(src, state) ? 'active' : 'not active') + stackTxt;

    document.getElementById('dialogInfo').textContent = src.info || src.note || '';
    document.getElementById('dialogDetail').textContent = src.detail || '';
    document.getElementById('dialogMeta').textContent =
      'Sheet row ' + src.row + ' · ' + cat.name + ' · Source: Damage Resist Calculator by Kaio But Stupid';

    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function copyLink() {
    syncUrlNow();
    var text = window.location.href;
    var done = function (ok) {
      toast(ok ? 'Link copied to clipboard' : 'Copy failed — use the address bar');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () {
        done(fallbackCopy(text));
      });
    } else {
      done(fallbackCopy(text));
    }
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }

  function reset() {
    state = DR.defaults();
    memory = {};
    try { window.localStorage.removeItem(STORAGE_KEY); } catch (err) { /* ignore */ }
    updateAll();
    syncUrlNow();
    toast('All sources cleared');
  }

  function toast(message) {
    var el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.classList.remove('is-visible');
    }, 2200);
  }

  /* ---------------------------------------------------------------------- *
   * Theme
   * ---------------------------------------------------------------------- */

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var btn = document.getElementById('themeToggle');
    btn.innerHTML = '<span class="icon-btn__glyph">' + svg(theme === 'dark' ? 'sun' : 'moon') + '</span>';
    btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    btn.setAttribute('title', theme === 'dark' ? 'Light theme' : 'Dark theme');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#07080d' : '#eef0f7');
  }

  function initTheme() {
    var stored = null;
    try { stored = window.localStorage.getItem(THEME_KEY); } catch (err) { /* ignore */ }
    var theme = stored;
    if (!theme) {
      theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light' : 'dark';
    }
    applyTheme(theme);
  }

  function toggleTheme() {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { window.localStorage.setItem(THEME_KEY, next); } catch (err) { /* ignore */ }
  }

  /* ---------------------------------------------------------------------- *
   * Events
   * ---------------------------------------------------------------------- */

  function bind() {
    var list = document.getElementById('list');
    list.addEventListener('click', function (event) {
      var seg = event.target.closest('.seg__btn');
      if (seg) {
        setStack(DR.SOURCE_BY_ID[seg.closest('.card').getAttribute('data-id')], Number(seg.getAttribute('data-n')));
        return;
      }
      var info = event.target.closest('[data-role="info"]');
      if (info) {
        openInfo(info.closest('.card').getAttribute('data-id'));
        return;
      }
      var head = event.target.closest('.group__head');
      if (head) {
        toggleGroup(head);
        return;
      }
      var toggle = event.target.closest('[data-role="toggle"]');
      if (toggle) {
        toggleSource(DR.SOURCE_BY_ID[toggle.closest('.card').getAttribute('data-id')]);
      }
    });

    list.addEventListener('change', function (event) {
      var select = event.target.closest('[data-role="stack-select"]');
      if (select) {
        setStack(DR.SOURCE_BY_ID[select.closest('.card').getAttribute('data-id')], Number(select.value));
        return;
      }
      var rime = event.target.closest('[data-role="rime"]');
      if (rime) setRime(rime.checked);
    });

    document.getElementById('chips').addEventListener('click', function (event) {
      var chip = event.target.closest('.chip-filter');
      if (!chip) return;
      filter.cat = chip.getAttribute('data-cat');
      document.querySelectorAll('.chip-filter').forEach(function (btn) {
        btn.setAttribute('aria-pressed', btn === chip ? 'true' : 'false');
      });
      applyFilter();
    });

    var search = document.getElementById('search');
    search.addEventListener('input', function () {
      filter.q = search.value;
      applyFilter();
    });

    document.getElementById('copyLink').addEventListener('click', copyLink);
    document.getElementById('reset').addEventListener('click', reset);
    document.getElementById('themeToggle').addEventListener('click', toggleTheme);

    document.addEventListener('keydown', function (event) {
      var typing = event.target && (
        event.target.tagName === 'INPUT' ||
        event.target.tagName === 'TEXTAREA' ||
        event.target.tagName === 'SELECT' ||
        event.target.isContentEditable
      );
      if (event.key === '/' && !typing) {
        event.preventDefault();
        search.focus();
        return;
      }
      if (event.key === 'Escape' && document.activeElement === search && search.value) {
        search.value = '';
        filter.q = '';
        applyFilter();
        search.blur();
      }
    });

    var dialog = document.getElementById('infoDialog');
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) dialog.close();
    });
  }

  /* ---------------------------------------------------------------------- *
   * Boot
   * ---------------------------------------------------------------------- */

  initTheme();
  build();
  bind();
  updateAll();
  applyFilter();

  if (sharedFromUrl) toast('Shared loadout loaded');
})();
