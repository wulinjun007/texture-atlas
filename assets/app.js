/* Texture Atlas — front-end controller */
(function () {
  'use strict';

  const DATA = window.ATLAS_DATA || [];
  const THEMES = window.ATLAS_THEMES || {};
  const FAMILIES = window.ATLAS_FAMILIES || {};
  const ENGINE = window.TextureEngine;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const pad3 = (n) => String(n).padStart(3, '0');
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const byId = new Map(DATA.map((e) => [e.id, e]));
  DATA.forEach((e, i) => {
    const t = THEMES[e.theme] || { label: e.theme, en: e.theme, family: e.family, tags: [] };
    e._hay = [e.name, e.desc, e.cat, e.kind, e.theme, t.label, t.en, t.family, ...(e.tags || []), ...(t.tags || [])].join(' ').toLowerCase();
    e._order = i;
  });

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function hexLum(hex) {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  }
  function themeOf(entry) {
    return THEMES[entry.theme] || { label: entry.theme, en: entry.theme, family: entry.family || '材质', renderer: 'paper', variant: 'grain', palette: ['#eee', '#ccc', '#222', '#c8f169', '#999'], note: '', tags: [], css: '' };
  }
  function familyOf(theme) {
    return FAMILIES[theme.family] || { en: 'OTHER', color: '#c8f169' };
  }

  /* ───────────────────────── toast ───────────────────────── */

  const toastEl = $('#toast');
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1900);
  }
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) { /* fall through to legacy copy */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (err) { return false; }
  }

  /* ───────────────────────── filter state ───────────────────────── */

  const PAGE = 24;
  const state = { q: '', kind: '', cat: '', family: '', visible: PAGE, filtered: DATA.slice() };
  const grid = $('#grid');
  const empty = $('#empty');
  const loadMore = $('#loadMore');
  const loadHint = $('#loadHint');
  const countEl = $('#count');
  const countLabel = $('#countLabel');
  const clearBtn = $('#clearFilters');
  const searchInput = $('#search');
  const categorySel = $('#category');
  const familySel = $('#family');
  const kindSeg = $('#kindSeg');
  const chipsWrap = $('#familyChips');

  const familyCounts = {};
  const catCounts = {};
  DATA.forEach((e) => {
    familyCounts[e.family] = (familyCounts[e.family] || 0) + 1;
    catCounts[e.cat] = (catCounts[e.cat] || 0) + 1;
  });

  function initFilterControls() {
    // categories, most populated first
    Object.entries(catCounts).sort((a, b) => b[1] - a[1]).forEach(([cat, n]) => {
      const o = document.createElement('option');
      o.value = cat; o.textContent = `${cat} (${n})`;
      categorySel.appendChild(o);
    });
    // family select
    Object.entries(FAMILIES).forEach(([name, meta]) => {
      if (!familyCounts[name]) return;
      const o = document.createElement('option');
      o.value = name; o.textContent = `${meta.en} · ${name} (${familyCounts[name]})`;
      familySel.appendChild(o);
    });
    // family chips
    const chip = (value, label, color, n) =>
      `<button type="button" class="chip${value === '' ? ' active' : ''}" data-family="${esc(value)}"><i style="background:${color}"></i>${esc(label)} <b>${n}</b></button>`;
    let html = chip('', '全部', '#c8f169', DATA.length);
    Object.entries(FAMILIES).forEach(([name, meta]) => {
      if (familyCounts[name]) html += chip(name, name, meta.color, familyCounts[name]);
    });
    chipsWrap.innerHTML = html;
  }

  function syncFilterUI() {
    const hasFilter = !!(state.q || state.kind || state.cat || state.family);
    clearBtn.hidden = !hasFilter;
    if (clearBtn.previousElementSibling) clearBtn.previousElementSibling.hidden = !hasFilter;
    $$('button', kindSeg).forEach((b) => b.classList.toggle('active', b.dataset.kind === state.kind));
    $$('.chip', chipsWrap).forEach((b) => b.classList.toggle('active', b.dataset.family === state.family));
    categorySel.value = state.cat;
    familySel.value = state.family;
  }

  function updateMeta() {
    const n = state.filtered.length;
    countEl.textContent = n;
    countLabel.textContent = n === DATA.length ? ' 个条目 · 77 种纹理配方' : ` / ${DATA.length} 个条目`;
    empty.hidden = n !== 0;
    grid.hidden = n === 0;
    if (n > state.visible) {
      loadMore.hidden = false;
      loadMore.innerHTML = `加载更多纹理 <span>↓</span> <small>还有 ${n - state.visible} 个</small>`;
      loadHint.textContent = `已显示 ${state.visible} / ${n}`;
    } else {
      loadMore.hidden = true;
      loadHint.textContent = n > PAGE ? `已显示全部 ${n} 个条目` : '';
    }
  }

  function cardTemplate(e, i) {
    const theme = themeOf(e);
    const fam = familyOf(theme);
    const direct = e.kind === '网站';
    const thumb = `assets/thumbs/${pad3(e.id)}.webp`;
    const alt = `${e.name} 的${theme.label}纹理预览`;
    return `<article class="card" style="--i:${i % PAGE}" data-id="${e.id}">
      <button class="card-visual" type="button" data-open="${e.id}" aria-label="实时速览：${esc(e.name)}（${esc(theme.label)}）">
        <img src="${thumb}" width="640" height="400" loading="lazy" decoding="async" alt="${esc(alt)}">
        <span class="card-ref">${esc(e.ref)}</span>
        <span class="card-kind ${direct ? 'direct' : 'discover'}"><i></i>${direct ? '直达网站' : '风格检索'}</span>
        <span class="card-cta"><i>◉</i> 点击速览实时纹理</span>
      </button>
      <div class="card-body">
        <div class="card-top">
          <span class="card-theme"><i style="background:${fam.color}"></i><b>${esc(fam.en)}</b>${esc(theme.label)} · ${esc(e.cat)}</span>
          <a class="card-link" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer" aria-label="${direct ? '访问网站' : '打开检索入口'}：${esc(e.name)}" title="${direct ? '访问网站' : '打开检索入口'}">↗</a>
        </div>
        <h3><button type="button" data-open="${e.id}">${esc(e.name)}</button></h3>
        <p>${esc(e.desc)}</p>
      </div>
    </article>`;
  }

  function wireImages(scope) {
    $$('.card-visual', scope).forEach((vis) => {
      if (vis.dataset.wired) return;
      vis.dataset.wired = '1';
      const img = vis.querySelector('img');
      if (!img) return;
      const done = () => vis.classList.add('loaded');
      if (img.complete && img.naturalWidth > 0) done();
      else {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      }
    });
  }

  function renderGrid(append) {
    const list = state.filtered;
    if (!append) {
      grid.innerHTML = list.slice(0, state.visible).map((e, i) => cardTemplate(e, i)).join('');
      wireImages(grid);
    } else {
      const from = grid.children.length;
      const to = Math.min(list.length, state.visible);
      if (to > from) {
        const frag = document.createElement('div');
        frag.innerHTML = list.slice(from, to).map((e, i) => cardTemplate(e, i)).join('');
        const added = Array.from(frag.children);
        added.forEach((el) => grid.appendChild(el));
        wireImages(grid);
      }
    }
    updateMeta();
  }

  function applyFilters() {
    const terms = state.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    state.filtered = DATA.filter((e) =>
      (terms.length === 0 || terms.every((t) => e._hay.includes(t))) &&
      (!state.kind || e.kind === state.kind) &&
      (!state.cat || e.cat === state.cat) &&
      (!state.family || e.family === state.family)
    );
    state.visible = PAGE;
    syncFilterUI();
    renderGrid(false);
  }

  function resetFilters() {
    state.q = ''; state.kind = ''; state.cat = ''; state.family = '';
    searchInput.value = '';
    applyFilters();
  }

  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { state.q = searchInput.value; applyFilters(); }, 110);
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && searchInput.value) {
      e.stopPropagation();
      searchInput.value = ''; state.q = ''; applyFilters();
    }
    if (e.key === 'Enter') {
      clearTimeout(searchTimer);
      state.q = searchInput.value; applyFilters();
    }
  });
  categorySel.addEventListener('change', () => { state.cat = categorySel.value; applyFilters(); });
  familySel.addEventListener('change', () => { state.family = familySel.value; applyFilters(); });
  kindSeg.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-kind]');
    if (!b) return;
    state.kind = b.dataset.kind || '';
    applyFilters();
  });
  chipsWrap.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    state.family = b.dataset.family || '';
    applyFilters();
  });
  clearBtn.addEventListener('click', resetFilters);
  $('#emptyReset').addEventListener('click', () => { resetFilters(); searchInput.focus(); });
  loadMore.addEventListener('click', () => {
    state.visible = Math.min(state.filtered.length, state.visible + PAGE);
    renderGrid(true);
  });

  grid.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-open]');
    if (!trigger) return;
    const id = parseInt(trigger.dataset.open, 10);
    openModal(id, { list: state.filtered.length ? state.filtered : DATA, push: true });
  });

  $('#randomBtn').addEventListener('click', () => {
    if (!state.filtered.length) { showToast('当前筛选下没有可随机的条目'); return; }
    const e = state.filtered[Math.floor(Math.random() * state.filtered.length)];
    openModal(e.id, { list: state.filtered, push: true });
  });

  /* ───────────────────────── hero stage ───────────────────────── */

  const HERO_IDS = [63, 178, 208, 235, 300];
  const heroItems = HERO_IDS.map((id) => byId.get(id)).filter(Boolean);
  const heroCanvas = $('#heroCanvas');
  const heroMain = $('#heroMain');
  const heroThumbs = $('#heroThumbs');
  let heroIndex = 0;
  let heroEntry = heroItems[0];
  let heroTime = 1.6;
  let heroVisible = true;

  function buildHero() {
    if (!heroItems.length || !ENGINE) return;
    heroThumbs.innerHTML = heroItems.map((e, i) => {
      const t = themeOf(e);
      return `<button type="button" class="stage-thumb${i === 0 ? ' active' : ''}" data-hero="${i}" aria-label="切换到 ${esc(t.label)} 实时纹理">
        <img src="assets/thumbs/${pad3(e.id)}.webp" width="640" height="400" alt="${esc(t.label)}缩略图" loading="lazy" decoding="async">
        <span>${esc(t.label)}</span>
      </button>`;
    }).join('');
    heroThumbs.addEventListener('click', (e) => {
      const b = e.target.closest('[data-hero]');
      if (!b) return;
      setHero(parseInt(b.dataset.hero, 10));
    });
    setHero(0);
  }

  function setHero(i) {
    if (!heroItems.length) return;
    heroIndex = ((i % heroItems.length) + heroItems.length) % heroItems.length;
    heroEntry = heroItems[heroIndex];
    const t = themeOf(heroEntry);
    const fam = familyOf(t);
    $('#heroRef').textContent = heroEntry.ref;
    $('#heroCat').textContent = `${fam.en} · ${t.family} · ${t.label}`;
    $('#heroName').textContent = t.en;
    $('#heroSub').textContent = `${heroEntry.name} · 实时 Canvas 渲染`;
    heroTime = 1.5 + heroIndex * 0.7;
    $$('.stage-thumb', heroThumbs).forEach((b, idx) => b.classList.toggle('active', idx === heroIndex));
    drawHero();
  }

  function drawHero() {
    if (!heroEntry || !ENGINE) return;
    try { ENGINE.drawResponsive(heroCanvas, heroEntry, { time: heroTime, labels: false }); } catch (err) { /* keep page usable */ }
  }

  heroMain.addEventListener('click', () => {
    if (heroEntry) openModal(heroEntry.id, { list: heroItems, push: true });
  });
  heroMain.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (heroEntry) openModal(heroEntry.id, { list: heroItems, push: true });
    }
  });
  $('#heroExplore').addEventListener('click', () => {
    $('#index').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  });
  $('#heroRandom').addEventListener('click', () => {
    const e = DATA[Math.floor(Math.random() * DATA.length)];
    openModal(e.id, { list: DATA, push: true });
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      heroVisible = entries[0].isIntersecting;
      if (heroVisible) drawHero();
    }, { threshold: 0.02 }).observe(heroMain);
  }
  if ('ResizeObserver' in window) {
    let rTimer = null;
    new ResizeObserver(() => {
      clearTimeout(rTimer);
      rTimer = setTimeout(() => drawHero(), 30);
    }).observe(heroMain);
  }

  /* ───────────────────────── marquee ───────────────────────── */

  const MARQUEE = [
    'PAPER GRAIN 纸张颗粒', 'LIQUID CHROME 液态金属', 'RISOGRAPH 孔版印刷', 'GLASSMORPHISM 玻璃拟态',
    'UNDERWATER CAUSTICS 水下焦散', 'KINETIC TYPE 动态字体', 'GOLD FOIL 烫金', 'HALFTONE 半色调',
    'AURORA 极光渐变', 'NEO-BRUTALIST 新粗野主义', 'PIXEL ART 像素艺术', 'CONCRETE 混凝土',
    'WASHI 和纸', 'FLUID SIMULATION 流体', 'MOIRÉ 摩尔纹', 'DITHER 抖动', 'BOTANICAL 植物纹样', 'ORBITAL 3D'
  ];
  function buildMarquee() {
    const track = $('#marqueeTrack');
    if (!track) return;
    const once = MARQUEE.map((w) => `<span>${esc(w)}</span>`).join('');
    track.innerHTML = once + once;
  }

  /* ───────────────────────── modal ───────────────────────── */

  const modal = $('#modal');
  const modalInfo = $('#modalInfo');
  const modalCanvas = $('#modalCanvas');
  const mvFrame = $('.mv-frame');
  const mPlay = $('#mPlay');
  const mReseed = $('#mReseed');
  const mSwatches = $('#mSwatches');

  let modalOpen = false;
  let modalEntry = null;
  let modalTheme = null;
  let modalList = DATA;
  let modalIndex = 0;
  let modalSalt = 0;
  let modalPlaying = true;
  let modalTime = 2.2;
  let modalPushed = false;
  let lastFocus = null;

  function modalRenderEntry() {
    if (!modalEntry) return null;
    if (!modalSalt) return modalEntry;
    const seed = ((modalEntry.seed ^ Math.imul(modalSalt, 2654435761)) >>> 0) || 1;
    return Object.assign({}, modalEntry, { seed });
  }

  function drawModal() {
    const entry = modalRenderEntry();
    if (!entry || !ENGINE || !modalOpen) return;
    try { ENGINE.drawResponsive(modalCanvas, entry, { time: modalTime, labels: false }); } catch (err) { /* noop */ }
  }

  function populateModal(entry) {
    modalEntry = entry;
    modalTheme = themeOf(entry);
    const fam = familyOf(modalTheme);
    const direct = entry.kind === '网站';

    $('#mRef').textContent = entry.ref;
    const famEl = $('#mFamily');
    famEl.textContent = `${fam.en} · ${modalTheme.family}`;
    famEl.style.background = fam.color;
    famEl.style.color = '#0b0e10';
    $('#mKind').textContent = direct ? '直达网站' : '风格检索入口';
    $('#mTitle').textContent = entry.name;
    $('#mThemeEn').textContent = modalTheme.en;
    $('#mThemeLabel').textContent = modalTheme.label;
    $('#mDesc').textContent = entry.desc;
    $('#mNote').textContent = modalTheme.note;
    $('#mTags').innerHTML = [modalTheme.family, ...(modalTheme.tags || [])]
      .map((t) => `<span class="tag">${esc(t)}</span>`).join('');

    const pal = modalTheme.palette || [];
    mSwatches.innerHTML = pal.map((hex) => {
      const dark = hexLum(hex) < 0.5;
      return `<button type="button" class="swatch" data-hex="${esc(hex)}" style="background:${esc(hex)};color:${dark ? 'rgba(255,255,255,.88)' : 'rgba(0,0,0,.72)'}" title="复制 ${esc(hex.toUpperCase())}" aria-label="复制色值 ${esc(hex.toUpperCase())}">${esc(hex.replace('#', '').toUpperCase())}</button>`;
    }).join('');

    $('#mCss').textContent = modalTheme.css || '';
    const visit = $('#mVisit');
    visit.href = entry.url;
    visit.innerHTML = `${direct ? '访问网站' : '打开检索入口'} <span>↗</span>`;
    $('#mIndex').textContent = `${pad3(entry.id)} / ${DATA.length} · REF ${entry.ref}`;

    const many = modalList.length > 1;
    $('#mPrev').disabled = !many;
    $('#mNext').disabled = !many;

    // reset controls
    modalSalt = 0;
    modalPlaying = true;
    mPlay.textContent = 'Ⅱ';
    mPlay.setAttribute('aria-label', '暂停动画');
    modalTime = 1.7 + (entry.id % 9) * 0.33;
    if (modalInfo) modalInfo.scrollTop = 0;
    drawModal();
  }

  function openModal(id, opts) {
    opts = opts || {};
    const entry = byId.get(id);
    if (!entry) return;
    const wasOpen = modalOpen;
    if (!wasOpen) lastFocus = document.activeElement;
    let list = (opts.list && opts.list.length ? opts.list : DATA).filter((x) => byId.has(x.id));
    if (!list.some((x) => x.id === id)) list = DATA;
    modalList = list;
    modalIndex = modalList.findIndex((x) => x.id === id);
    modalOpen = true;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    populateModal(entry);

    if (opts.push) {
      if (location.hash !== '#ref=' + id) history.pushState({ modal: id }, '', '#ref=' + id);
      modalPushed = true;
    } else {
      history.replaceState({ modal: id }, '', '#ref=' + id);
      modalPushed = false;
    }
    if (!wasOpen) {
      setTimeout(() => {
        const closeBtn = $('.modal-close', modal);
        if (closeBtn) closeBtn.focus({ preventScroll: true });
      }, 40);
    }
  }

  function closeModal(opts) {
    opts = opts || {};
    if (!modalOpen) return;
    modalOpen = false;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
    if (!opts.fromHistory) {
      if (modalPushed && history.state && history.state.modal != null) {
        history.back();
      } else {
        history.replaceState(null, '', location.pathname + location.search);
      }
    }
    modalPushed = false;
    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (err) { /* noop */ }
    }
  }

  function switchModal(dir) {
    if (!modalOpen || modalList.length < 2) return;
    modalIndex = (modalIndex + dir + modalList.length) % modalList.length;
    const entry = modalList[modalIndex];
    populateModal(entry);
    history.replaceState({ modal: entry.id }, '', '#ref=' + entry.id);
    // small content flash for feedback
    const frame = $('.mv-frame', modal);
    if (frame && !reduceMotion) {
      frame.animate(
        [{ opacity: 0.55, transform: 'scale(.992)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 320, easing: 'cubic-bezier(.2,.75,.2,1)' }
      );
    }
  }

  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { closeModal(); return; }
    const sw = e.target.closest('.swatch[data-hex]');
    if (sw) {
      const hex = sw.dataset.hex.toUpperCase();
      copyText(hex).then((ok) => showToast(ok ? `已复制色值 ${hex}` : `复制失败，请手动选择 ${hex}`));
    }
  });
  $('#mPrev').addEventListener('click', () => switchModal(-1));
  $('#mNext').addEventListener('click', () => switchModal(1));

  mPlay.addEventListener('click', () => {
    modalPlaying = !modalPlaying;
    mPlay.textContent = modalPlaying ? 'Ⅱ' : '▶';
    mPlay.setAttribute('aria-label', modalPlaying ? '暂停动画' : '播放动画');
    if (modalPlaying) drawModal();
  });
  mReseed.addEventListener('click', () => {
    if (!modalEntry) return;
    modalSalt = (modalSalt + 1) % 10000;
    modalTime = 1.7 + ((modalEntry.id + modalSalt * 3) % 11) * 0.31;
    drawModal();
    showToast('已重新编排纹理构图');
  });
  $('#copyCss').addEventListener('click', () => {
    if (!modalTheme) return;
    copyText(modalTheme.css || '').then((ok) => showToast(ok ? 'CSS 纹理速写已复制' : '复制失败'));
  });
  $('#copyPalette').addEventListener('click', () => {
    if (!modalTheme) return;
    const text = (modalTheme.palette || []).map((h) => h.toUpperCase()).join(' ');
    copyText(text).then((ok) => showToast(ok ? '5 个色值已复制' : '复制失败'));
  });
  $('#mCopyLink').addEventListener('click', () => {
    if (!modalEntry) return;
    const url = location.href.split('#')[0] + '#ref=' + modalEntry.id;
    copyText(url).then((ok) => showToast(ok ? '速览链接已复制' : '复制失败'));
  });

  if ('ResizeObserver' in window) {
    let rTimer = null;
    new ResizeObserver(() => {
      clearTimeout(rTimer);
      rTimer = setTimeout(() => { if (modalOpen) drawModal(); }, 30);
    }).observe(mvFrame);
  }

  /* keyboard */
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);

    if (modalOpen) {
      if (e.key === 'Escape') { e.preventDefault(); closeModal(); return; }
      if (e.key === 'ArrowLeft') { if (!typing) { e.preventDefault(); switchModal(-1); } return; }
      if (e.key === 'ArrowRight') { if (!typing) { e.preventDefault(); switchModal(1); } return; }
      if (e.key === 'Tab') {
        const focusables = $$('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])', modal)
          .filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (!focusables.length) return;
        const first = focusables[0], last = focusables[focusables.length - 1];
        if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
          e.preventDefault(); last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first.focus();
        }
      }
      return;
    }

    if (e.key === '/' && !typing) {
      e.preventDefault();
      searchInput.focus();
      searchInput.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    }
  });

  window.addEventListener('popstate', () => {
    const id = idFromHash();
    if (id && byId.has(id)) {
      openModal(id, { list: modalOpen ? modalList : (state.filtered.length ? state.filtered : DATA), push: false });
    } else if (modalOpen) {
      closeModal({ fromHistory: true });
    }
  });

  function idFromHash() {
    const m = location.hash.match(/^#ref=(\d+)$/);
    if (!m) return null;
    const id = parseInt(m[1], 10);
    return byId.has(id) ? id : null;
  }

  /* ───────────────────────── live render loop ───────────────────────── */

  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min(0.06, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    if (!reduceMotion && !document.hidden) {
      let dirty = false;
      if (heroVisible && heroEntry && !modalOpen) {
        heroTime += dt;
        drawHero();
      }
      if (modalOpen && modalPlaying && modalRenderEntry()) {
        modalTime += dt;
        drawModal();
      }
    }
    requestAnimationFrame(tick);
  }

  /* ───────────────────────── init ───────────────────────── */

  function init() {
    initFilterControls();
    applyFilters();
    buildHero();
    buildMarquee();

    // deep-link support: #ref=023
    const initial = idFromHash();
    if (initial) {
      setTimeout(() => openModal(initial, { list: DATA, push: false }), 60);
    }

    // redraw hero after fonts/layout settle
    window.addEventListener('load', () => drawHero());
    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
