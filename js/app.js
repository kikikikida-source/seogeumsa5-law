/* ══════════════════════════════════════════════════════════════════════════
   서금사5구역 법전 · 독립 웹앱 (seogeumsa5-law)
   - 데이터: data/charter-law.json (조합정관 71조 + 도정법 167조 + 시행령 122조
     + 부산 조례 81조·부칙 15건 + 정관↔도정법 대조 + 실무 적법 체크 38)
   - 라이트/다크 · 글자 크기 3단계 · 북마크 · 딥링크(?doc=c45) · PWA
   ══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.__sg5LawApp) return;
  window.__sg5LawApp = 1;

  var DATA_VER = '527';
  var APP_TITLE = '서금사5구역 법전 · 정관·도정법·부산조례';
  var D = document, W = window;
  var DATA = null, LOADING = null, FAILED = false;

  var BY = {}, CH_BY_NO = {}, LAW_BY_NO = {}, CHECK_BY_ID = {};
  var CH_LIST = [], LAW_LIST = [], DEC_LIST = [], ORD_LIST = [], ALL_LIST = [];
  var REL_CH = {}, CHECK_BY_CH = {}, CHECK_BY_LAW = {}, PAIRS = [], CROSS_INFO = {};
  var CH_CHAPTERS = [], ORD_CHAPTERS = [], TOPICS = [];

  var S = {
    tab: 'home', q: '', homeTag: null, homeSub: null,
    searchType: 'all', searchLimits: { art: 20, chk: 20, cross: 20 },
    charter: { chapter: '전체', tag: '전체', closedCh: {} },
    laws: { cat: 'all', tag: '전체', ch: '전체', ordClosed: {} },
    checks: { seg: 'cross', tag: '전체', cat: '전체', verdict: '전체', openChk: {}, openCross: {}, crossMore: {} },
    detail: null, detailQuery: '', markIdx: -1,
    scroll: { home: 0, charter: 0, laws: 0, checks: 0 },
    bm: [], fs: 0, theme: 'light', installed: false, faqOpen: false,
    faqCat: '전체', faqQ: '', recent: [], bmMemo: {}, bmSort: 'saved', recentQ: [], detailLabel: '', bmClearArmed: false
  };
  var toastTimer = null;
  var FOLD_CHEV = '<svg class="fold-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.8 9.2L12 15.4l6.2-6.2"/></svg>';
  var JUMP_CHEV = '<svg class="jump-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.8 9.2L12 15.4l6.2-6.2"/></svg>';
  var VERDICTS = ['위배 위험', '절차·보완 필요', '법 우선 적용', '조건부 적법'];
  var POPULAR_Q = ['총회', '해임', '시공사', '분양신청', '관리처분', '공사비'];
  var FAQ_PREVIEW_CATS = ['임원', '총회', '시공사', '분양·청산'];
  var DOC_ORDER = ['l', 'c', 'd', 'o'];
  var VORD = { '위배 위험': 0, '법 우선 적용': 1, '절차·보완 필요': 2, '조건부 적법': 3 };

  var TM = {
    c: { badge: 'b-c', label: '조합 정관' },
    l: { badge: 'b-l', label: '도정법' },
    d: { badge: 'b-d', label: '시행령' },
    o: { badge: 'b-o', label: '부산 조례' }
  };
  var FDOC = { c: '조합 정관', l: '도정법', d: '시행령', o: '부산 조례' };

  /* ── 유틸 ─────────────────────────────────────── */
  var ESCMAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESCMAP[c]; }); }
  function reEsc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function arr(x) { return Array.isArray(x) ? x : (x ? [x] : []); }

  function termsOf(q) {
    var raw = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
    var out = [];
    raw.forEach(function (t) { if (out.indexOf(t) === -1) out.push(t); });
    return out.slice(0, 6);
  }
  function hl(raw, terms) {
    raw = String(raw == null ? '' : raw);
    if (!terms || !terms.length) return esc(raw);
    var re = new RegExp('(' + terms.slice().sort(function (a, b) { return b.length - a.length; }).map(reEsc).join('|') + ')', 'gi');
    var out = '', last = 0, m;
    while ((m = re.exec(raw))) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      out += esc(raw.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>';
      last = m.index + m[0].length;
    }
    out += esc(raw.slice(last));
    return out;
  }
  function matchAll(hay, terms) {
    for (var i = 0; i < terms.length; i++) if (hay.indexOf(terms[i]) === -1) return false;
    return true;
  }
  function chapNum(s) { var m = String(s || '').match(/제\s*(\d+)\s*장/); return m ? +m[1] : 999; }
  function uniqSorted(list) {
    var seen = {}, out = [];
    list.forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; out.push(x); } });
    return out.sort(function (a, b) { return chapNum(a) - chapNum(b); });
  }
  function uniqOrdered(list) {
    var seen = {}, out = [];
    list.forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; out.push(x); } });
    return out;
  }
  function chLabel(c) {
    if (c === '전체') return '전체';
    var m = String(c).match(/^제(\d+)장\s*(.*)$/);
    return m ? (m[1] + '장 ' + m[2]) : c;
  }

  function numToken(no) {
    var s = String(no == null ? '' : no).trim();
    s = s.replace(/^(영|조례)\s*/, '').replace(/^제\s*/, '').replace(/\s+/g, '');
    var m = s.match(/^(\d+)(?:조의(\d+)|의(\d+))?\s*조?$/);
    if (!m) return s;
    var d = m[2] || m[3];
    return d ? (m[1] + '의' + d) : m[1];
  }
  function prettyNo(t) {
    var s = String(t);
    return s.indexOf('의') !== -1 ? ('제' + s.replace('의', '조의')) : ('제' + s + '조');
  }
  function docNoText(it) { return it.p === 'c' ? ('제' + it.a.no + '조') : prettyNo(it.t); }
  function docLabel(it) { return FDOC[it.p] + ' ' + docNoText(it); }
  function numVal(it) { var m = String(it.t).match(/^(\d+)(?:의(\d+))?$/); return m ? (+m[1]) * 100 + (m[2] ? +m[2] : 0) : 99999; }
  var ORD_P = { c: 0, l: 1, d: 2, o: 3 };

  /* ── 토스트 ───────────────────────────────────── */
  function toast(msg) {
    var el = D.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 1900);
  }

  /* ── 클립보드 ─────────────────────────────────── */
  function legacyCopy(text) {
    try {
      var ta = D.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      D.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = D.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  /* ── 텍스트 요약 · 차이 강조 ───────────────────── */
  function clipTx(s, n) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return s.length > n ? (s.slice(0, n - 1).trim() + '…') : s;
  }
  function firstSent(s) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    if (!s) return '';
    var m = s.match(/^(.+?[.!?。])(?:\s|$)/);
    return m ? m[1] : s;
  }
  function emKey(raw) {
    var s = String(raw == null ? '' : raw);
    var re = /(\d[\d,.]*\s*(?:일|개월|년|회|명|%|퍼센트|분의\s*\d+)|과반수|\d+분의\s*\d+)/g;
    var out = '', last = 0, m;
    while ((m = re.exec(s))) {
      if (!m[0].length) { re.lastIndex++; continue; }
      out += esc(s.slice(last, m.index)) + '<mark class="diff-em">' + esc(m[0]) + '</mark>';
      last = m.index + m[0].length;
    }
    out += esc(s.slice(last));
    return out;
  }
  function buildCrossInfo(pair) {
    var ch = pair.ch, rels = pair.rels || [];
    var topRel = rels.filter(function (l) { return l.a.summary; })[0] || rels[0] || null;
    var found = [], seen = {};
    (CHECK_BY_CH[ch.a.no] || []).forEach(function (c) {
      if (!seen[c.id]) { seen[c.id] = 1; found.push(c); }
    });
    rels.forEach(function (l) {
      (CHECK_BY_LAW[l.a.no] || []).forEach(function (c) {
        if (!seen[c.id]) { seen[c.id] = 1; found.push(c); }
      });
    });
    found.sort(function (a, b) {
      var va = VORD[a.verdict] == null ? 9 : VORD[a.verdict], vb = VORD[b.verdict] == null ? 9 : VORD[b.verdict];
      return va - vb;
    });
    var top = found[0] || null;
    var chLine = clipTx(firstSent(ch.a.text), 96);
    var lawLine = topRel ? (TM[topRel.p].label + ' ' + docNoText(topRel) + ' — ' + clipTx(topRel.a.summary || firstSent(topRel.a.text), 104)) : '';
    var lead = top ? clipTx(top.summary, 118)
      : (topRel ? (TM[topRel.p].label + ' ' + docNoText(topRel) + ' 「' + (topRel.a.title || '') + '」와 연결된 조문 ' + rels.length + '개') : '');
    var diffLine = top ? clipTx((arr(top.issues)[0] || top.summary), 118)
      : '연결된 적법 체크 판정은 없어요. 아래에서 정관과 법령 원문을 나란히 비교해 보세요.';
    return {
      verdict: top ? (top.verdict || '') : '',
      vcls: top ? (VCLS[top.verdict] || top.state || 'warn') : '',
      check: top, lead: lead, chLine: chLine, lawLine: lawLine, diffLine: diffLine,
      topRel: topRel, relCount: rels.length
    };
  }

  /* ── 데이터 색인 ──────────────────────────────── */
  function indexData(d) {
    DATA = d;
    BY = {}; CH_BY_NO = {}; LAW_BY_NO = {}; CHECK_BY_ID = {};
    CH_LIST = []; LAW_LIST = []; DEC_LIST = []; ORD_LIST = [];
    REL_CH = {}; CHECK_BY_CH = {}; CHECK_BY_LAW = {}; PAIRS = [];

    (d.charter || []).forEach(function (a) {
      var it = { key: 'c' + a.no, p: 'c', a: a, t: String(a.no) };
      CH_LIST.push(it); BY[it.key] = it; CH_BY_NO[a.no] = it;
    });
    (d.law || []).forEach(function (a) {
      var t = numToken(a.no);
      var it = { key: 'l' + t, p: 'l', a: a, t: t };
      LAW_LIST.push(it); BY[it.key] = it; LAW_BY_NO[a.no] = it;
    });
    (d.decrees || []).forEach(function (a) {
      var t = numToken(a.no);
      var it = { key: 'd' + t, p: 'd', a: a, t: t };
      DEC_LIST.push(it); BY[it.key] = it;
    });
    (d.ordinance || []).forEach(function (a) {
      var t = numToken(a.no);
      var it = { key: 'o' + t, p: 'o', a: a, t: t };
      ORD_LIST.push(it); BY[it.key] = it;
    });
    ALL_LIST = CH_LIST.concat(LAW_LIST, DEC_LIST, ORD_LIST);

    LAW_LIST.concat(DEC_LIST).forEach(function (it) {
      (it.a.relates || []).forEach(function (n) { (REL_CH[n] = REL_CH[n] || []).push(it); });
    });
    CH_LIST.forEach(function (ch) {
      var r = REL_CH[ch.a.no];
      if (r && r.length) PAIRS.push({ ch: ch, rels: r });
    });
    (d.checks || []).forEach(function (c) {
      CHECK_BY_ID[c.id] = c;
      (c.charter || []).forEach(function (n) { (CHECK_BY_CH[n] = CHECK_BY_CH[n] || []).push(c); });
      (c.law || []).forEach(function (no) { (CHECK_BY_LAW[no] = CHECK_BY_LAW[no] || []).push(c); });
    });

    CH_CHAPTERS = uniqSorted(CH_LIST.map(function (it) { return it.a.chapter; }));
    ORD_CHAPTERS = uniqOrdered(ORD_LIST.map(function (it) { return it.a.chapter; }));
    TOPICS = ((d.meta && d.meta.filters) || []).filter(function (t) { return t !== '전체'; });
    CROSS_INFO = {};
    PAIRS.forEach(function (p) { CROSS_INFO[p.ch.key] = buildCrossInfo(p); });
  }

  function load() {
    if (DATA) return Promise.resolve(DATA);
    if (LOADING) return LOADING;
    LOADING = fetch('data/charter-law.json?v=' + DATA_VER)
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) { indexData(d); return d; })
      .catch(function (e) { FAILED = true; LOADING = null; throw e; });
    return LOADING;
  }

  /* ── 저장(북마크) ─────────────────────────────── */
  function getBm() {
    try {
      var v = JSON.parse(localStorage.getItem('sg5law:bm') || '[]');
      return Array.isArray(v) ? v.filter(function (k) { return typeof k === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function saveBm() {
    try { localStorage.setItem('sg5law:bm', JSON.stringify(S.bm)); } catch (e) {}
  }
  function toggleBm(key) {
    if (!BY[key]) return;
    var i = S.bm.indexOf(key);
    if (i === -1) { S.bm.push(key); toast('저장한 조문에 추가했어요'); }
    else { S.bm.splice(i, 1); toast('저장을 해제했어요'); }
    saveBm();
  }
  /* ── 최근 본 조문 · 북마크 메모 · 정렬 · 최근 검색어 ── */
  function getRecent() {
    try {
      var v = JSON.parse(localStorage.getItem('sg5law:recent') || '[]');
      var out = [];
      (Array.isArray(v) ? v : []).forEach(function (x) {
        var k = typeof x === 'string' ? x : (x && x.k);
        if (typeof k === 'string' && k && BY[k]) out.push({ k: k, t: (x && +x.t) || 0 });
      });
      var seen = {};
      return out.filter(function (x) { if (seen[x.k]) return false; seen[x.k] = 1; return true; }).slice(0, 10);
    } catch (e) { return []; }
  }
  function saveRecent() {
    try { localStorage.setItem('sg5law:recent', JSON.stringify((S.recent || []).slice(0, 10))); } catch (e) {}
  }
  function markRecent(key) {
    if (!BY[key]) return;
    S.recent = (S.recent || []).filter(function (x) { return x.k !== key; });
    S.recent.unshift({ k: key, t: Date.now() });
    if (S.recent.length > 10) S.recent = S.recent.slice(0, 10);
    saveRecent();
  }
  function getMemos() {
    try {
      var v = JSON.parse(localStorage.getItem('sg5law:bmMemo') || '{}');
      return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
    } catch (e) { return {}; }
  }
  function saveMemos() {
    try { localStorage.setItem('sg5law:bmMemo', JSON.stringify(S.bmMemo || {})); } catch (e) {}
  }
  function setBmMemo(key, memo) {
    memo = String(memo == null ? '' : memo).replace(/\s+/g, ' ').trim().slice(0, 80);
    if (memo) S.bmMemo[key] = memo; else delete S.bmMemo[key];
    saveMemos();
  }
  function getBmSort() {
    try { return localStorage.getItem('sg5law:bmSort') === 'law' ? 'law' : 'saved'; } catch (e) { return 'saved'; }
  }
  function saveBmSort() {
    try { localStorage.setItem('sg5law:bmSort', S.bmSort === 'law' ? 'law' : 'saved'); } catch (e) {}
  }
  function getRecentQ() {
    try {
      var v = JSON.parse(localStorage.getItem('sg5law:recentQ') || '[]');
      return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && x.trim(); }).slice(0, 8) : [];
    } catch (e) { return []; }
  }
  function saveRecentQ() {
    try { localStorage.setItem('sg5law:recentQ', JSON.stringify((S.recentQ || []).slice(0, 8))); } catch (e) {}
  }
  function addRecentQ(q) {
    q = String(q == null ? '' : q).replace(/\s+/g, ' ').trim();
    if (!q) return;
    S.recentQ = [q].concat((S.recentQ || []).filter(function (x) { return x !== q; })).slice(0, 8);
    saveRecentQ();
  }
  function removeRecentQ(q) {
    S.recentQ = (S.recentQ || []).filter(function (x) { return x !== q; });
    saveRecentQ();
  }
  var bmClearTimer = null;
  function toggleBmClear(btn) {
    if (!S.bm.length) return;
    if (!S.bmClearArmed) {
      S.bmClearArmed = true;
      btn.classList.add('armed');
      btn.textContent = '한 번 더 누르면 전체 삭제';
      if (bmClearTimer) clearTimeout(bmClearTimer);
      bmClearTimer = setTimeout(function () {
        S.bmClearArmed = false;
        var b = D.querySelector('[data-bm-clear]');
        if (b) { b.classList.remove('armed'); b.textContent = '전체 비우기'; }
      }, 3200);
      return;
    }
    S.bmClearArmed = false;
    if (bmClearTimer) clearTimeout(bmClearTimer);
    (S.bm || []).forEach(function (k) { delete S.bmMemo[k]; });
    S.bm = [];
    saveBm(); saveMemos();
    toast('저장한 조문을 모두 비웠어요');
    renderHomeBody();
  }

  /* ── 테마 · 글자 크기 ─────────────────────────── */
  var FSINFO = [
    { name: '보통', next: '크게' },
    { name: '크게', next: '아주 크게' },
    { name: '아주 크게', next: '보통' }
  ];
  function getFs() {
    try { var v = localStorage.getItem('sg5law:fs'); return (v === '1' || v === '2') ? +v : 0; } catch (e) { return 0; }
  }
  function updateFsBtn() {
    var b = D.getElementById('fsBtn');
    if (!b) return;
    b.setAttribute('aria-label', '글자 크기: ' + FSINFO[S.fs].name + '. 누르면 ' + FSINFO[S.fs].next);
    b.setAttribute('title', '글자 크기 · ' + FSINFO[S.fs].name);
  }
  function applyFs(n) {
    S.fs = n;
    D.documentElement.setAttribute('data-fs', String(n));
    try { localStorage.setItem('sg5law:fs', String(n)); } catch (e) {}
    updateFsBtn();
  }
  function cycleFs() {
    applyFs((S.fs + 1) % 3);
    toast('글자 크기 · ' + FSINFO[S.fs].name);
  }
  var SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.7"/><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5L7 7M17 17l1.5 1.5M18.5 5.5L17 7M7 17l-1.5 1.5"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.2 14.8A8.4 8.4 0 0 1 9.2 3.8a8.4 8.4 0 1 0 11 11z"/></svg>';
  function updateThemeBtn() {
    var b = D.getElementById('themeBtn');
    if (!b) return;
    if (S.theme === 'dark') { b.innerHTML = SUN; b.setAttribute('aria-label', '라이트 모드로 전환'); b.setAttribute('title', '라이트 모드'); }
    else { b.innerHTML = MOON; b.setAttribute('aria-label', '다크 모드로 전환'); b.setAttribute('title', '다크 모드'); }
  }
  function applyTheme(t) {
    S.theme = t === 'dark' ? 'dark' : 'light';
    D.documentElement.setAttribute('data-theme', S.theme);
    var mc = D.querySelector('meta[name="theme-color"]');
    if (mc) mc.setAttribute('content', S.theme === 'dark' ? '#000000' : '#F2F2F7');
    try { localStorage.setItem('sg5law:theme', S.theme); } catch (e) {}
    updateThemeBtn();
  }
  function toggleTheme() {
    applyTheme(S.theme === 'dark' ? 'light' : 'dark');
    toast(S.theme === 'dark' ? '다크 모드로 전환했어요' : '라이트 모드로 전환했어요');
  }

  /* ── 앱 설치(PWA) ─────────────────────────────── */
  var deferredPrompt = null;
  var installSheetLastFocus = null;

  function isStandaloneNow() {
    return (W.matchMedia && W.matchMedia('(display-mode: standalone)').matches) || W.navigator.standalone === true;
  }
  function installPending() {
    return !S.installed && !isStandaloneNow();
  }
  function installEnv() {
    var ua = navigator.userAgent || '';
    if (/KAKAOTALK/i.test(ua)) return 'kakao';
    if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'other';
  }
  function syncInstallUI() {
    var on = installPending();
    if (!on) D.documentElement.classList.add('is-installed');
    var b = D.getElementById('installBtn');
    if (b) b.hidden = !on;
  }
  function markInstalled(showToast) {
    S.installed = true;
    D.documentElement.classList.add('is-installed');
    var b = D.getElementById('installBtn');
    if (b) b.hidden = true;
    closeInstallSheet();
    if (showToast) toast('홈 화면에 앱을 설치했어요');
  }
  function handleBeforeInstall(e) {
    e.preventDefault();
    deferredPrompt = e;
  }
  function startInstall() {
    if (!installPending()) return;
    if (deferredPrompt) {
      var p = deferredPrompt;
      deferredPrompt = null;
      try {
        var r = p.prompt();
        if (r && r.catch) r.catch(function () {});
        if (p.userChoice && p.userChoice.then) {
          p.userChoice.then(function (ch) {
            if (ch && ch.outcome === 'accepted') toast('설치 창을 열었어요');
          }).catch(function () {});
        }
      } catch (err) {
        openInstallSheet();
      }
      return;
    }
    openInstallSheet();
  }
  function installStepList(steps) {
    return '<ol class="sheet-steps">' + steps.map(function (s, i) {
      return '<li><span class="step-n" aria-hidden="true">' + (i + 1) + '</span><span class="step-t">' + s + '</span></li>';
    }).join('') + '</ol>';
  }
  function installSheetHtml(env) {
    var grab = '<div class="sheet-grab" aria-hidden="true"></div>';
    var close = '<button type="button" class="sheet-close" id="installSheetClose" data-install-close aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 6.6l10.8 10.8M17.4 6.6L6.6 17.4"/></svg></button>';
    var copyBtn = '<button type="button" class="sheet-btn secondary" data-install-copy>주소 복사</button>';
    if (env === 'kakao') {
      return grab + '<div class="sheet-head"><h2 id="installSheetTitle">카톡 안에서는 바로 설치할 수 없어요</h2>' + close + '</div>' +
        '<p class="sheet-lead">브라우저로 열면 홈 화면에 앱처럼 설치할 수 있어요.</p>' +
        installStepList(['오른쪽 아래 <b class="sheet-em">⋮</b> 누르기', '<b class="sheet-em">다른 브라우저로 열기</b> 선택', '열린 브라우저에서 <b class="sheet-em">앱 설치</b> 누르기']) +
        '<div class="sheet-actions"><button type="button" class="sheet-btn primary" data-install-browser>다른 브라우저로 열기</button>' + copyBtn + '</div>';
    }
    if (env === 'ios') {
      return grab + '<div class="sheet-head"><h2 id="installSheetTitle">앱으로 설치하는 방법</h2>' + close + '</div>' +
        '<p class="sheet-lead">Safari 하단의 공유 버튼을 눌러 홈 화면에 추가하세요.</p>' +
        installStepList(['하단 <b class="sheet-em">공유 버튼(□↑)</b> 누르기', '<b class="sheet-em">홈 화면에 추가</b> 선택', '오른쪽 위 <b class="sheet-em">추가</b> 누르기']) +
        '<div class="sheet-actions">' + copyBtn + '</div>';
    }
    if (env === 'android') {
      return grab + '<div class="sheet-head"><h2 id="installSheetTitle">앱으로 설치하는 방법</h2>' + close + '</div>' +
        '<p class="sheet-lead">브라우저 메뉴에서 홈 화면에 추가하면 앱처럼 열려요.</p>' +
        installStepList(['주소창 오른쪽 <b class="sheet-em">다운로드/메뉴(≡)</b> 누르기', '<b class="sheet-em">현재 페이지 추가</b> 선택', '<b class="sheet-em">홈 화면</b> 또는 <b class="sheet-em">앱 설치</b> 선택']) +
        '<div class="sheet-actions"><button type="button" class="sheet-btn primary" data-install-copy>주소 복사</button></div>';
    }
    return grab + '<div class="sheet-head"><h2 id="installSheetTitle">앱으로 설치하는 방법</h2>' + close + '</div>' +
      '<p class="sheet-lead">브라우저 주소창의 설치 아이콘을 누르면 홈 화면이나 바탕화면에 추가할 수 있어요.</p>' +
      installStepList(['주소창 오른쪽 <b class="sheet-em">설치 아이콘</b> 누르기', '<b class="sheet-em">설치</b> 선택']) +
      '<div class="sheet-actions">' + copyBtn + '</div>';
  }
  function openInstallSheet() {
    var el = D.getElementById('installSheet');
    if (!el) return;
    installSheetLastFocus = D.activeElement;
    var dlg = el.querySelector('.sheet');
    if (!dlg) return;
    dlg.innerHTML = installSheetHtml(installEnv());
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('open');
    D.documentElement.classList.add('sheet-open');
    try { dlg.focus({ preventScroll: true }); } catch (e) {}
  }
  function closeInstallSheet() {
    var el = D.getElementById('installSheet');
    if (!el || el.hidden) return;
    el.classList.remove('open');
    D.documentElement.classList.remove('sheet-open');
    setTimeout(function () { if (!el.classList.contains('open')) el.hidden = true; }, 260);
    var lf = installSheetLastFocus;
    installSheetLastFocus = null;
    if (lf && lf.focus && D.contains(lf)) { try { lf.focus({ preventScroll: true }); } catch (e) {} }
  }
  function installUrl() {
    return location.origin + location.pathname;
  }
  function copyInstallUrl() {
    copyText(installUrl()).then(function (ok) { toast(ok ? '앱 주소를 복사했어요' : '주소를 복사하지 못했어요'); });
  }
  function openInstallInBrowser() {
    var url = installUrl();
    var intent = 'intent://' + url.replace(/^https:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
    toast('브라우저로 여는 중');
    try { W.location.href = intent; } catch (e) { copyInstallUrl(); }
  }
  function bindInstall() {
    W.addEventListener('beforeinstallprompt', handleBeforeInstall);
    W.addEventListener('appinstalled', function () { markInstalled(true); });
    D.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var el = D.getElementById('installSheet');
      if (el && !el.hidden) closeInstallSheet();
      var jsel = D.getElementById('jumpSheet');
      if (jsel && !jsel.hidden) closeJumpSheet();
    });
    if (isStandaloneNow()) {
      S.installed = true;
      D.documentElement.classList.add('is-standalone');
    }
    syncInstallUI();
  }

  /* ── 조문 본문 줄바꿈·들여쓰기 파서 ───────────── */
  function parseLines(text) {
    var s = String(text == null ? '' : text).replace(/\r/g, '');
    var masks = [];
    s = s.replace(/<[^<>]{1,240}>|\[[^\[\]]{1,240}\]/g, function (m) {
      masks.push(m);
      return '\u0001' + (masks.length - 1) + '\u0001';
    });
    var out = [];
    s.split('\n').forEach(function (rawLine) {
      var line = rawLine.trim();
      if (!line) return;
      var matches = [];
      var re = /([\u2460-\u2473\u3251-\u325F])\s?|(^|\s)(\d{1,2}(?:의\d{1,2})?)\.\s|(^|\s)([가나다라마바사아])\.\s|(^|\s)(\d{1,2})\)\s/g;
      var m;
      while ((m = re.exec(line))) {
        var lead = (m[2] || m[4] || m[6]) ? 1 : 0;
        var at = m.index + lead;
        if (m[1]) matches.push({ at: at, end: re.lastIndex, lv: 0, mk: m[1], kind: 'circ' });
        else if (m[3]) matches.push({ at: at, end: re.lastIndex, lv: 1, mk: m[3] + '.', kind: 'ho' });
        else if (m[5]) matches.push({ at: at, end: re.lastIndex, lv: 2, mk: m[5] + '.', kind: 'mok' });
        else if (m[7]) matches.push({ at: at, end: re.lastIndex, lv: 3, mk: m[7] + ')', kind: 'sub' });
      }
      var acc = [], hasHo = false, hasCirc = false;
      matches.forEach(function (mk) {
        if (mk.kind === 'circ') { hasHo = false; hasCirc = true; acc.push(mk); }
        else if (mk.kind === 'ho') { hasHo = true; acc.push(mk); }
        else if (mk.kind === 'mok' && (hasHo || hasCirc)) acc.push(mk);
        else if (mk.kind === 'sub' && (hasHo || hasCirc)) acc.push(mk);
      });
      var pre = line.slice(0, acc.length ? acc[0].at : line.length).trim();
      if (pre) out.push({ lv: 0, mk: '', tx: pre });
      for (var i = 0; i < acc.length; i++) {
        var mk = acc[i];
        var end = i + 1 < acc.length ? acc[i + 1].at : line.length;
        var tx = line.slice(mk.end, end).trim();
        if (tx) out.push({ lv: mk.lv, mk: mk.mk, tx: tx });
      }
    });
    out.forEach(function (l) {
      l.tx = l.tx.replace(/\u0001(\d+)\u0001/g, function (_, n) { return masks[+n]; });
    });
    return out;
  }
  /* ── 본문 참조 조문 자동 링크 + 검색어 하이라이트 ── */
  var REF_RE = /(?:(도정법|도시\s*및\s*주거환경정비법|시행령|정관|조례|법|영)\s*)?제\s*(\d+(?:의\d+)?)\s*조/g;
  var BRACKET_RE = /[「『]([^」』]{1,70})[」』]\s*$/;
  var CONN_RE = /^[\s]*(?:내지|또는|및|과|와|,|·|ㆍ|부터|까지|~|∼|-)[\s]*$/;
  function refTargetOfPrefix(pre) {
    if (!pre) return '';
    if (pre === '도정법' || pre === '도시및주거환경정비법' || pre === '법') return 'l';
    if (pre === '영' || pre === '시행령') return 'd';
    if (pre === '조례') return 'o';
    if (pre === '정관') return 'c';
    return '';
  }
  function bracketTarget(before) {
    var m = String(before || '').match(BRACKET_RE);
    if (!m) return null;
    var name = m[1].replace(/\s+/g, '');
    if (/도시및주거환경정비법시행령|같은법시행령/.test(name)) return 'd';
    if (/도시및주거환경정비법/.test(name)) return 'l';
    if (/부산광역시.*정비조례|도시및주거환경정비조례/.test(name)) return 'o';
    if (/정관/.test(name)) return 'c';
    return '';
  }
  function refLinkHtml(text, terms, it) {
    var raw = String(text == null ? '' : text);
    var out = '', cursor = 0, lastRef = null, m;
    REF_RE.lastIndex = 0;
    while ((m = REF_RE.exec(raw))) {
      var full = m[0], end = m.index + full.length;
      var preRaw = (m[1] || '').replace(/\s+/g, '');
      var jeIdx = full.indexOf('제');
      var tokenStart = m.index;
      if (preRaw && jeIdx > 0) {
        var prevCh = m.index > 0 ? raw.charAt(m.index - 1) : '';
        if (prevCh && /[가-힣]/.test(prevCh)) { preRaw = ''; tokenStart = m.index + jeIdx; }
      }
      var tokenText = raw.slice(tokenStart, end);
      var noTok = String(m[2]);
      var before = raw.slice(0, tokenStart);
      var target = '', external = false;
      if (preRaw) {
        target = refTargetOfPrefix(preRaw);
      } else {
        var bt = bracketTarget(before);
        if (bt !== null) {
          if (bt) target = bt; else external = true;
        } else if (lastRef && CONN_RE.test(raw.slice(lastRef.end, tokenStart))) {
          target = lastRef.target; external = lastRef.external;
        } else {
          target = it.p;
        }
      }
      var key = target ? (target + noTok) : '';
      var linked = !external && key && BY[key];
      if (linked) {
        out += hl(raw.slice(cursor, tokenStart), terms) +
          '<button type="button" class="reflink" data-doc="' + esc(key) + '">' + hl(tokenText, terms) + '</button>';
      } else {
        out += hl(raw.slice(cursor, end), terms);
      }
      lastRef = { target: target, external: external, end: end };
      cursor = end;
    }
    out += hl(raw.slice(cursor), terms);
    return out;
  }
  function linesHtml(text, terms, it) {
    return parseLines(text).map(function (l) {
      var raw = l.tx, chunks = [], last = 0, m;
      AMEND_RE.lastIndex = 0;
      while ((m = AMEND_RE.exec(raw))) {
        if (m.index > last) chunks.push({ t: 'x', s: raw.slice(last, m.index) });
        chunks.push({ t: 'b', kind: m[1], body: m[2] });
        last = m.index + m[0].length;
      }
      if (last < raw.length) chunks.push({ t: 'x', s: raw.slice(last) });
      var tx = chunks.map(function (c) {
        if (c.t === 'b') return amendBadgeHtml(c.kind, c.body);
        return it ? refLinkHtml(c.s, terms, it) : hl(c.s, terms);
      }).join('');
      if (!l.mk) return '<div class="ln lv' + l.lv + ' nomk"><span class="tx">' + tx + '</span></div>';
      return '<div class="ln lv' + l.lv + '"><span class="mk" aria-hidden="false">' + esc(l.mk) + '</span><span class="tx">' + tx + '</span></div>';
    }).join('');
  }
  var AMEND_RE = /<(개정|신설|삭제|추가)([^<>]*)>/g;
  function amendBadgeHtml(kind, body) {
    var dates = [], re = /(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\./g, m;
    while ((m = re.exec(body || ''))) dates.push({ y: m[1], m: +m[2], d: +m[3] });
    var label;
    if (kind === '개정' || kind === '신설') {
      if (dates.length === 1) label = kind + ' ' + dates[0].y + '.' + dates[0].m + '.' + dates[0].d + '.';
      else if (dates.length > 1) { var lastD = dates[dates.length - 1]; label = kind + ' ' + lastD.y + '.' + lastD.m + '.' + lastD.d + '. 외 ' + (dates.length - 1); }
      else label = kind;
    } else label = kind;
    var full = '<' + kind + (body || '') + '>';
    return '<span class="amdtag" title="' + esc(full) + '">' + esc(label) + '</span>';
  }

  /* ── 중복 요약 박스 판정 (요약이 본문 앞부분을 그대로 옮긴 경우 숨김) ── */
  function normSummaryText(s) {
    return String(s || '').replace(/<[^<>]*>/g, '').replace(/\s+/g, '').replace(/[\u2460-\u2473\u3251-\u325F]+/g, '').replace(/(…|\.)+$/g, '');
  }
  function isDupSummary(summary, text) {
    if (String(summary || '').trim() === String(text || '').trim()) return true;
    var ns = normSummaryText(summary), nt = normSummaryText(text);
    if (!ns || !nt) return false;
    if (nt.indexOf(ns) === 0) return true;
    if (ns.length >= 20) {
      var lcp = 0, n = Math.min(ns.length, nt.length);
      while (lcp < n && ns.charAt(lcp) === nt.charAt(lcp)) lcp++;
      if (lcp / ns.length >= 0.85) return true;
    }
    return false;
  }

  /* ── 조문 카드/스니펫 ─────────────────────────── */
  function snippetFor(it, terms) {
    var a = it.a;
    var flat = String(a.text || '').replace(/\s*\n\s*/g, ' ').trim();
    var summary = it.p === 'c' ? '' : String(a.summary || '').trim();
    if (terms && terms.length) {
      var low = flat.toLowerCase(), idx = -1;
      for (var i = 0; i < terms.length; i++) {
        var j = low.indexOf(terms[i]);
        if (j !== -1 && (idx === -1 || j < idx)) idx = j;
      }
      var smHit = false;
      if (summary) {
        var ls = summary.toLowerCase();
        for (var k = 0; k < terms.length; k++) if (ls.indexOf(terms[k]) !== -1) { smHit = true; break; }
      }
      if (summary && (smHit || idx === -1)) return summary;
      if (idx !== -1) {
        var st = Math.max(0, idx - 26), en = Math.min(flat.length, idx + 96);
        return (st > 0 ? '…' : '') + flat.slice(st, en) + (en < flat.length ? '…' : '');
      }
      if (summary) return summary;
    }
    if (summary) return summary;
    return flat.slice(0, 110) + (flat.length > 110 ? '…' : '');
  }

  function artCard(it, terms, showChapter) {
    var a = it.a;
    var bm = S.bm.indexOf(it.key) !== -1;
    var noTxt = docNoText(it) + (showChapter && it.p === 'c' && a.chapter ? ' · ' + a.chapter : '');
    return '<button type="button" class="art" data-doc="' + esc(it.key) + '">' +
      '<span class="art-main">' +
        '<span class="art-top"><span class="badge ' + TM[it.p].badge + '">' + esc(TM[it.p].label) + '</span><span class="art-no">' + esc(noTxt) + '</span></span>' +
        '<span class="art-title">' + hl(a.title || '', terms) + (a.deleted ? ' <span class="art-no">(삭제)</span>' : '') + '</span>' +
        '<span class="art-snip">' + hl(snippetFor(it, terms), terms) + '</span>' +
      '</span>' +
      (bm ? '<span class="art-star" aria-label="저장됨">★</span>' : '') +
    '</button>';
  }

  var VCLS = { '위배 위험': 'gap', '절차·보완 필요': 'warn', '법 우선 적용': 'law', '조건부 적법': 'ok' };
  var VLBL = { ok: '정관·법 일치', warn: '보완·주의', gap: '법 우선' };
  function blk(cls, label, items, terms) {
    if (!items.length) return '';
    return '<div class="blk ' + cls + '"><h4>' + label + '</h4><ul>' +
      items.map(function (x) { return '<li>' + hl(x, terms) + '</li>'; }).join('') + '</ul></div>';
  }
  function refsBlk(c) {
    var h = '';
    (c.charter || []).forEach(function (no) {
      var it = BY['c' + no];
      if (it) h += '<button type="button" class="refchip" data-doc="c' + no + '">조합 정관 제' + no + '조</button>';
    });
    (c.law || []).forEach(function (no) {
      var it = LAW_BY_NO[no];
      if (it) h += '<button type="button" class="refchip" data-doc="' + esc(it.key) + '">도정법 ' + esc(no) + '</button>';
    });
    if (!h) return '';
    return '<div class="blk refs"><h4>근거 조문</h4><div class="refchips">' + h + '</div></div>';
  }
  function chkRefCount(c) { return (c.charter || []).length + (c.law || []).length; }
  function checkCard(c, terms, expanded) {
    var v = VCLS[c.verdict] || c.state || 'warn';
    var open = !!expanded;
    var nRef = chkRefCount(c);
    return '<article class="card chk' + (open ? ' open' : '') + '" id="chk-' + esc(c.id) + '" data-chk="' + esc(c.id) + '">' +
      '<button type="button" class="chk-head" data-chk-toggle="' + esc(c.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="chkb-' + esc(c.id) + '">' +
        '<span class="chk-main">' +
          '<span class="chk-top"><span class="vbadge v-' + v + '">' + esc(c.verdict || VLBL[c.state] || c.state) + '</span>' +
          (nRef ? '<span class="chk-refn">근거 조문 ' + nRef + '</span>' : '') + '</span>' +
          '<span class="chk-h3">' + hl(c.title, terms) + '</span>' +
          '<span class="chk-one">' + hl(c.q, terms) + '</span>' +
        '</span>' + FOLD_CHEV +
      '</button>' +
      '<div class="chk-fold" id="chkb-' + esc(c.id) + '"><div class="chk-fold-in"><div class="chk-body">' +
        '<div class="chk-acts">' +
          '<button type="button" class="chk-act" data-copy-chk="' + esc(c.id) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.8" y="8.8" width="10.6" height="10.6" rx="2.3"/><path d="M15.4 5.2H6.6A1.6 1.6 0 0 0 5 6.8v8.8"/></svg>요약 복사</button>' +
          '<button type="button" class="chk-act" data-copy-chk-link="' + esc(c.id) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.2 13.8a4.1 4.1 0 0 0 5.8 0l2.8-2.8a4.1 4.1 0 0 0-5.8-5.8l-1.1 1.1"/><path d="M13.8 10.2a4.1 4.1 0 0 0-5.8 0l-2.8 2.8a4.1 4.1 0 0 0 5.8 5.8l1.1-1.1"/></svg>링크 복사</button>' +
        '</div>' +
        '<p class="chk-sum">' + hl(c.summary, terms) + '</p>' +
        blk('issues', '주요 쟁점', arr(c.issues), terms) +
        blk('probs', '예상 리스크', arr(c.problems), terms) +
        blk('acts', '실무 대응', arr(c.action), terms) +
        refsBlk(c) +
      '</div></div></div>' +
    '</article>';
  }
  function checkResCard(c, terms) {
    var v = VCLS[c.verdict] || c.state || 'warn';
    return '<button type="button" class="res-chk" data-check="' + esc(c.id) + '">' +
      '<span class="rc-top"><span class="badge b-chk">적법 체크</span><span class="vbadge v-' + v + '">' + esc(c.verdict || VLBL[c.state] || '') + '</span><span class="art-no">' + esc(c.cat || '') + '</span></span>' +
      '<span class="rc-title">' + hl(c.title, terms) + '</span>' +
      '<span class="rc-text">' + hl(c.q, terms) + '</span></button>';
  }
  function crossSummaryHtml(key, info) {
    if (!info) return '';
    var v = info.verdict ? '<span class="vbadge v-' + info.vcls + '">' + esc(info.verdict) + '</span>' : '';
    function line(k, cls, tx) {
      return tx ? '<li><span class="csl-k ' + cls + '">' + k + '</span><span class="csl-v">' + emKey(tx) + '</span></li>' : '';
    }
    return '<div class="cross-sum">' +
      '<div class="csum-top"><span class="csum-k">핵심 결론</span>' + v + '</div>' +
      (info.lead ? '<p class="csum-lead">' + emKey(info.lead) + '</p>' : '') +
      '<ul class="csum-lines">' + line('정관', 'k-c', info.chLine) + line('법령', 'k-l', info.lawLine) + line('차이·쟁점', 'k-d', info.diffLine) + '</ul>' +
      '<div class="csum-acts">' +
        '<button type="button" class="csum-btn primary" data-copy-cross="' + esc(key) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.8" y="8.8" width="10.6" height="10.6" rx="2.3"/><path d="M15.4 5.2H6.6A1.6 1.6 0 0 0 5 6.8v8.8"/></svg>카톡 요약 복사</button>' +
        '<button type="button" class="csum-btn" data-copy-cross-link="' + esc(key) + '">링크 복사</button>' +
      '</div></div>';
  }
  function crossCard(pair, terms, expanded, showMore) {
    var ch = pair.ch, a = ch.a;
    var rels = pair.rels || [];
    var info = CROSS_INFO[ch.key] || {};
    var open = !!expanded;
    var over = rels.length > 3;
    var shownRels = (over && !showMore) ? rels.slice(0, 3) : rels;
    var hiddenN = rels.length - shownRels.length;
    var h = '<article class="card cross' + (open ? ' open' : '') + '" data-pair="' + esc(ch.key) + '">' +
      '<button type="button" class="cross-head-btn" data-cross-toggle="' + esc(ch.key) + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="crossb-' + esc(ch.key) + '">' +
        '<span class="cross-main"><span class="cross-head"><span class="k">조합 정관 제' + a.no + '조</span><span class="t">' + hl(a.title || '', terms) + '</span></span>' +
        '<span class="cross-one">' + hl((a.text || '').replace(/\s+/g, ' '), terms) + '</span></span>' +
        '<span class="cross-meta">' + (info.verdict ? '<span class="vbadge v-' + info.vcls + ' sm">' + esc(info.verdict) + '</span>' : '') + '<span class="cbadge">연결 ' + rels.length + '</span>' + FOLD_CHEV + '</span>' +
      '</button>' +
      '<div class="cross-fold" id="crossb-' + esc(ch.key) + '"><div class="cross-fold-in"><div class="cross-body">' +
        crossSummaryHtml(ch.key, info) +
        '<div class="pair">' +
          '<div class="side"><div class="side-top"><span class="badge b-c">조합 정관</span><b>' + esc(docNoText(ch)) + '</b></div>' +
            '<p>' + hl((a.text || '').replace(/\n/g, ' '), terms) + '</p>' +
            '<button type="button" class="side-btn" data-doc="' + esc(ch.key) + '">정관 전문 보기</button></div>';
    shownRels.forEach(function (l) {
      h += '<div class="side"><div class="side-top"><span class="badge ' + TM[l.p].badge + '">' + esc(TM[l.p].label) + '</span><b>' + esc(docNoText(l)) + ' ' + hl(l.a.title || '', terms) + '</b></div>' +
        '<p>' + hl(l.a.summary || String(l.a.text || '').slice(0, 140), terms) + '</p>' +
        '<button type="button" class="side-btn" data-doc="' + esc(l.key) + '">' + esc(TM[l.p].label) + ' 전문 보기</button></div>';
    });
    h += '</div>';
    if (hiddenN > 0) {
      h += '<button type="button" class="more-link" data-cross-more="' + esc(ch.key) + '">외 ' + hiddenN + '개 더 보기</button>';
    }
    return h + '</div></div></div></article>';
  }

  /* ── 홈·검색 ──────────────────────────────────── */
  var QC_OVERRIDE = { '정관을 바꾸려면 조합원 몇 %가 찬성해야 하나?': 'chk-charter-amend' };
  function bigrams(s) {
    s = String(s || '').toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
    var set = {};
    for (var i = 0; i < s.length - 1; i++) set[s.substr(i, 2)] = 1;
    return set;
  }
  function quickCheckId(qc) {
    if (QC_OVERRIDE[qc]) return QC_OVERRIDE[qc];
    var a = bigrams(qc), best = null, bs = -1;
    (DATA.checks || []).forEach(function (c) {
      var b = bigrams(c.q), inter = 0, uni = 0, k;
      for (k in a) { uni++; if (b[k]) inter++; }
      for (k in b) { if (!a[k]) uni++; }
      var s = uni ? inter / uni : 0;
      if (s > bs) { bs = s; best = c; }
    });
    return best ? best.id : '';
  }
  function tagChips(attr, current) {
    return ['전체'].concat(TOPICS).map(function (t) {
      return '<button type="button" class="chip" ' + attr + '="' + esc(t) + '" aria-pressed="' + (current === t ? 'true' : 'false') + '">' + esc(t) + '</button>';
    }).join('');
  }

  function renderHomeBody() {
    var body = D.getElementById('homeBody');
    if (!body) return;
    if (!DATA) {
      body.innerHTML = FAILED
        ? '<div class="empty loaderr"><p>법전 자료를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.</p><button type="button" class="retrybtn" data-retry>다시 불러오기</button></div>'
        : '<div class="skel"><i></i><i></i><i></i><i></i></div>';
      return;
    }
    var q = String(S.q || '').trim();
    if (S.homeSub === 'bm') { body.innerHTML = bookmarksHtml(); return; }
    if (q) { body.innerHTML = searchHtml(q); return; }
    if (S.homeTag) { body.innerHTML = topicHtml(S.homeTag); return; }
    body.innerHTML = homeDefaultHtml();
    if (S.faqOpen) applyFaqFilter();
  }

  var HOME_ICONS = {
    c: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.3C10.3 5 8.2 4.4 5.7 4.4c-.8 0-1.5.6-1.5 1.4v10.4c0 .8.7 1.4 1.5 1.4 2.4 0 4.5.6 6.3 1.8"/><path d="M12 6.3c1.7-1.3 3.8-1.9 6.3-1.9.8 0 1.5.6 1.5 1.4v10.4c0 .8-.7 1.4-1.5 1.4-2.4 0-4.5.6-6.3 1.8"/><path d="M12 6.3v13.1"/><path d="M6.7 9.2c1.1 0 2.1.2 3 .7M6.7 12.4c1.1 0 2.1.2 3 .7M17.3 9.2c-1.1 0-2.1.2-3 .7M17.3 12.4c-1.1 0-2.1.2-3 .7"/></svg>',
    l: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.1"/><path d="M12 6.4v13.4"/><path d="M5 7h14"/><path d="M6.2 7L3.5 12.3M6.2 7l2.7 5.3M17.8 7l-2.7 5.3M17.8 7l2.7 5.3"/><path d="M3.5 12.3a2.7 2.7 0 0 0 5.4 0M15.1 12.3a2.7 2.7 0 0 0 5.4 0"/><path d="M8.4 20.2h7.2"/></svg>',
    d: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.3 3.6h6.2l5 5v10.2a1.6 1.6 0 0 1-1.6 1.6H7.3a1.6 1.6 0 0 1-1.6-1.6V5.2a1.6 1.6 0 0 1 1.6-1.6z"/><path d="M13.5 3.6v5h5"/><path d="M8.8 12.6h6.4M8.8 16h4.2"/></svg>',
    o: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.4L12 4.4l8 5z"/><path d="M6.4 9.9v7.3M10.1 9.9v7.3M13.9 9.9v7.3M17.6 9.9v7.3"/><path d="M5.8 17.2h12.4"/><path d="M4.3 19.9h15.4"/></svg>'
  };

  function faqItems() {
    var d = DATA;
    if (d.faq && d.faq.length) return d.faq;
    if (d.quickCases && d.quickCases.length) {
      return d.quickCases.map(function (qc) { return { q: qc, doc: '', check: quickCheckId(qc) }; });
    }
    return [];
  }
  var FAQ_PREVIEW = 4;
  function faqItemHtml(f) {
    var attr = f.check ? (' data-check="' + esc(f.check) + '"') : (f.doc ? (' data-doc="' + esc(f.doc) + '"') : '');
    var docAttr = f.doc ? (' data-faq-doc="' + esc(f.doc) + '"') : '';
    return '<button type="button" class="qc-item"' + attr + docAttr +
      ' data-faq-cat="' + esc(f.cat || '') + '" data-faq-q="' + esc(String(f.q || '').toLowerCase()) + '">' +
      '<span class="qc-q" aria-hidden="true">Q</span><span class="qc-t">' + esc(f.q) + '</span>' +
      '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.8L15.4 12l-6.2 6.2"/></svg></button>';
  }
  function faqCatsList() {
    var faqs = faqItems(), counts = {}, order = [];
    faqs.forEach(function (f) {
      var c = f.cat || '기타';
      if (!counts[c]) { counts[c] = 0; order.push(c); }
      counts[c]++;
    });
    order.sort(function (a, b) {
      var ia = TOPICS.indexOf(a), ib = TOPICS.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    return { order: order, counts: counts };
  }
  function faqPreviewList() {
    var faqs = faqItems(), out = [], used = {};
    FAQ_PREVIEW_CATS.forEach(function (cat) {
      for (var i = 0; i < faqs.length; i++) {
        if (faqs[i].cat === cat && !used[i]) { out.push(faqs[i]); used[i] = 1; break; }
      }
    });
    for (var j = 0; j < faqs.length && out.length < FAQ_PREVIEW; j++) if (!used[j]) { out.push(faqs[j]); used[j] = 1; }
    return out.slice(0, FAQ_PREVIEW);
  }
  function faqToolsHtml() {
    var fc = faqCatsList(), allN = faqItems().length;
    return '<div class="faq-tools">' +
      '<div class="chiprow faq-cats" role="group" aria-label="자주 묻는 질문 주제">' +
        '<button type="button" class="chip fcat-chip" data-faq-cat-filter="전체" aria-pressed="' + (S.faqCat === '전체' ? 'true' : 'false') + '">전체 <span class="n" data-fcat-n="전체">' + allN + '</span></button>' +
        fc.order.map(function (c) {
          return '<button type="button" class="chip fcat-chip" data-faq-cat-filter="' + esc(c) + '" aria-pressed="' + (S.faqCat === c ? 'true' : 'false') + '">' + esc(c) + ' <span class="n" data-fcat-n="' + esc(c) + '">' + fc.counts[c] + '</span></button>';
        }).join('') +
      '</div>' +
      '<div class="faq-qbox"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.9" cy="10.9" r="6.4"/><path d="M15.7 15.7L20.2 20.2"/></svg>' +
        '<input id="faqQ" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" value="' + esc(S.faqQ || '') + '" placeholder="질문 키워드로 찾기 (예: 청산금)" aria-label="자주 묻는 질문 키워드 검색">' +
        '<button type="button" class="fq-clear" id="faqQClear" data-faqq-clear aria-label="질문 검색어 지우기"' + (S.faqQ ? '' : ' hidden') + '><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 7.2l9.6 9.6M16.8 7.2l-9.6 9.6"/></svg></button>' +
      '</div></div>';
  }
  function applyFaqFilter() {
    var listEl = D.getElementById('faqList');
    if (!listEl) return;
    var fq = String(S.faqQ || '').trim().toLowerCase();
    var fterms = termsOf(fq);
    var cat = S.faqCat || '전체';
    var items = Array.prototype.slice.call(listEl.querySelectorAll('.qc-item[data-faq-cat]'));
    var counts = {}, totalVis = 0;
    items.forEach(function (el) {
      var c = el.getAttribute('data-faq-cat') || '';
      var hay = el.getAttribute('data-faq-q') || '';
      var matchQ = !fterms.length || matchAll(hay, fterms);
      if (matchQ) { counts[c] = (counts[c] || 0) + 1; counts['전체'] = (counts['전체'] || 0) + 1; }
      var show = matchQ && (cat === '전체' || c === cat);
      el.hidden = !show;
      if (show) totalVis++;
    });
    Array.prototype.forEach.call(D.querySelectorAll('[data-fcat-n]'), function (n) {
      var k = n.getAttribute('data-fcat-n');
      n.textContent = String(counts[k] || 0);
    });
    var emptyEl = D.getElementById('faqEmpty'); if (emptyEl) emptyEl.hidden = totalVis > 0;
    var cnt = D.getElementById('faqCount');
    if (cnt) cnt.textContent = (cat === '전체' ? '' : cat + ' · ') + totalVis + '개';
    var fqc = D.getElementById('faqQClear'); if (fqc) fqc.hidden = !fq;
  }
  var FAQ_CHEV_DOWN = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.8 9.2L12 15.4l6.2-6.2"/></svg>';

  function searchHintsHtml() {
    var h = '<div class="search-hints" id="searchHints">';
    if ((S.recentQ || []).length) {
      h += '<div class="hint-head"><span class="hint-k">최근 검색</span><button type="button" class="hint-clear" data-rq-clear-all>전체 삭제</button></div>' +
        '<div class="chiprow rq-row" role="group" aria-label="최근 검색어">' +
        S.recentQ.map(function (w) {
          return '<span class="rq-item"><button type="button" class="rq-go" data-qchip="' + esc(w) + '">' + esc(w) + '</button>' +
            '<button type="button" class="rq-del" data-qdel="' + esc(w) + '" aria-label="최근 검색어 ‘' + esc(w) + '’ 삭제"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 7.4l9.2 9.2M16.6 7.4l-9.2 9.2"/></svg></button></span>';
        }).join('') + '</div>';
    }
    h += '<div class="hint-head"><span class="hint-k">인기 검색어</span></div>' +
      '<div class="chips-wrap hint-chips">' + POPULAR_Q.map(function (w) {
        return '<button type="button" class="chip sm" data-qchip="' + esc(w) + '">' + esc(w) + '</button>';
      }).join('') + '</div></div>';
    return h;
  }
  function recentRowHtml(limit) {
    var rec = (S.recent || []).filter(function (x) { return BY[x.k]; }).slice(0, limit || 6);
    if (!rec.length) return '';
    return '<div class="chiprow recent-chips" role="group" aria-label="최근 본 조문">' +
      rec.map(function (x) {
        var it = BY[x.k];
        return '<button type="button" class="rchip" data-doc="' + esc(it.key) + '">' +
          '<span class="badge ' + TM[it.p].badge + '">' + esc(TM[it.p].label) + '</span>' +
          '<span class="rno">' + esc(docNoText(it)) + '</span>' +
          '<span class="rt">' + esc(clipTx(it.a.title || '', 24)) + '</span></button>';
      }).join('') + '</div>';
  }
  function homeDefaultHtml() {
    var d = DATA;
    var cards = [
      { k: 'c', count: (d.charter || []).length, name: '조합정관', sub: '정관 전문 · 부칙' },
      { k: 'l', count: (d.law || []).length, name: '도정법', sub: '도시 및 주거환경정비법' },
      { k: 'd', count: (d.decrees || []).length, name: '시행령', sub: '같은 법 시행령' },
      { k: 'o', count: (d.ordinance || []).length, name: '부산 조례', sub: '부산광역시 정비조례' }
    ];
    var h = '<div class="lawgrid">' +
      cards.map(function (c) {
        return '<button type="button" class="lawcard lc-' + c.k + '" data-home-law="' + c.k + '">' +
          '<span class="lc-top"><span class="lc-ic">' + HOME_ICONS[c.k] + '</span><svg class="lc-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.8L15.4 12l-6.2 6.2"/></svg></span>' +
          '<span class="lc-name">' + esc(c.name) + '</span><span class="lc-sub">' + esc(c.sub) + '</span></button>';
      }).join('') + '</div>';

    h += searchHintsHtml();

    h += '<div class="sec-title"><span>자주 찾는 주제</span></div><div class="chips-wrap">' +
      TOPICS.map(function (t) {
        return '<button type="button" class="chip" data-home-tag="' + esc(t) + '" aria-pressed="' + (S.homeTag === t ? 'true' : 'false') + '">' + esc(t) + '</button>';
      }).join('') + '</div>';

    var recentNow = (S.recent || []).filter(function (x) { return BY[x.k]; });
    var bmSub = (S.bm.length ? S.bm.length + '개 저장' : '저장 없음') +
      (recentNow.length ? ' · 최근 본 조문 ' + recentNow.length + '개' : (S.bm.length ? ' · 눌러서 모아보기' : ' · 조문을 열고 ☆를 누르면 여기에 모여요'));
    h += '<div class="sec-title"><span>내 저장</span></div>' +
      '<button type="button" class="bmcard" data-home-sub="bm"><span class="bm-ic" aria-hidden="true">★</span><span class="bm-tx"><span class="bm-t">저장한 조문</span><span class="bm-s">' +
      esc(bmSub) +
      '</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.8L15.4 12l-6.2 6.2"/></svg></button>';
    if (recentNow.length) {
      h += '<div class="recent-home"><div class="mini-label">최근 본 조문</div>' + recentRowHtml(6) + '</div>';
    }

    var faqs = faqItems();
    if (faqs.length) {
      var open = !!S.faqOpen;
      h += '<button type="button" class="faq-head" data-faq-toggle aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="faqList">' +
        '<span>자주 묻는 질문</span><span class="sec-sub"><span id="faqCount">' + faqs.length + '개</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.8L15.4 12l-6.2 6.2"/></svg></span></button>';
      if (open) {
        h += faqToolsHtml() +
          '<div class="qc-list" id="faqList">' + faqs.map(faqItemHtml).join('') +
          '<div class="faq-empty" id="faqEmpty" hidden>조건에 맞는 질문이 없어요. 다른 키워드나 주제를 골라 보세요.</div>' +
          '<button type="button" class="qc-item qc-more" data-faq-toggle aria-expanded="true"><span class="qc-t">전체 접기</span>' + FAQ_CHEV_DOWN + '</button></div>';
      } else {
        h += '<div class="qc-list" id="faqList">' + faqPreviewList().map(faqItemHtml).join('') +
          '<button type="button" class="qc-item qc-more" data-faq-toggle aria-expanded="false"><span class="qc-t">전체 ' + faqs.length + '개 펼치기</span>' + FAQ_CHEV_DOWN + '</button></div>';
      }
    }
    return h;
  }

  function bookmarksHtml() {
    var list = S.bm.filter(function (k) { return BY[k]; });
    var h = '<div class="vhead" style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
      '<div><h2>저장한 조문</h2><p>' + list.length + '개 · 이 기기에 저장됨</p></div>' +
      '<button type="button" class="backbtn" data-home-sub="home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.6 5.4L8 12l6.6 6.6"/></svg>홈으로</button></div>';
    var recentNow = (S.recent || []).filter(function (x) { return BY[x.k]; });
    if (recentNow.length) {
      h += '<div class="sec-title" style="margin-top:14px"><span>최근 본 조문</span><span class="sec-sub">' + recentNow.length + '개</span></div>' +
        recentRowHtml(8);
    }
    h += '<div class="sec-title"><span>저장한 조문</span><span class="sec-sub">' + list.length + '개 · 이 기기에 저장됨</span></div>';
    if (!list.length) return h + '<div class="empty" style="margin-top:4px">아직 저장한 조문이 없어요.<br>조문을 열고 ☆ 북마크를 누르면 여기에 모여요.</div>';
    h += '<div class="bmtools">' +
      '<div class="chiprow bm-sortrow" role="group" aria-label="저장한 조문 정렬">' +
        '<button type="button" class="chip sm" data-bm-sort="saved" aria-pressed="' + (S.bmSort === 'saved' ? 'true' : 'false') + '">저장순</button>' +
        '<button type="button" class="chip sm" data-bm-sort="law" aria-pressed="' + (S.bmSort === 'law' ? 'true' : 'false') + '">법전순</button>' +
      '</div>' +
      '<button type="button" class="bmclear' + (S.bmClearArmed ? ' armed' : '') + '" data-bm-clear>' + (S.bmClearArmed ? '한 번 더 누르면 전체 삭제' : '전체 비우기') + '</button>' +
      '</div>';
    var sorted = list.slice();
    if (S.bmSort === 'law') sorted.sort(function (a, b) { return ORD_P[BY[a].p] - ORD_P[BY[b].p] || numVal(BY[a]) - numVal(BY[b]); });
    h += '<div class="list">' + sorted.map(function (k) {
      var it = BY[k];
      var memo = (S.bmMemo && S.bmMemo[k]) || '';
      return '<div class="bm-item">' +
        '<div class="bmrow">' + artCard(it, null, true) +
          '<button type="button" class="bmrm" data-bmc="' + esc(k) + '" aria-label="' + esc(docLabel(it) + ' 저장 해제') + '">★<span>해제</span></button></div>' +
        '<div class="bmemo-wrap"><label class="sr-only" for="bmemo-' + esc(k) + '">' + esc(docLabel(it)) + ' 메모</label>' +
          '<input class="bmemo-in" id="bmemo-' + esc(k) + '" type="text" maxlength="60" data-bmemo="' + esc(k) + '" value="' + esc(memo) + '" placeholder="한 줄 메모 (예: 단톡방 답변용)" autocomplete="off" spellcheck="false"></div>' +
      '</div>';
    }).join('') + '</div>';
    return h;
  }

  function topicHtml(tag) {
    var items = ALL_LIST.filter(function (it) { return (it.a.tags || []).indexOf(tag) !== -1; });
    var checks = (DATA.checks || []).filter(function (c) { return c.cat === tag; });
    var h = '<div class="vhead" style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
      '<div><h2>주제 · ' + esc(tag) + '</h2><p>조문 ' + items.length + '건 · 적법 체크 ' + checks.length + '건</p></div>' +
      '<button type="button" class="backbtn" data-home-tag="' + esc(tag) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.6 5.4L8 12l6.6 6.6"/></svg>주제 닫기</button></div>';
    /* 주제 칩은 3줄 반복 대신 가로 1줄 스크롤로 */
    h += '<div class="chiprow topic-chips" role="group" aria-label="주제 변경">' + TOPICS.map(function (t) {
      return '<button type="button" class="chip" data-home-tag="' + esc(t) + '" aria-pressed="' + (t === tag ? 'true' : 'false') + '">' + esc(t) + '</button>';
    }).join('') + '</div>';
    /* 부제 순서(조문 먼저)와 같게 조문 → 실무 적법 체크 순 */
    h += '<div class="sec-title"><span>조문</span><span class="sec-sub">' + items.length + '건</span></div>';
    h += items.length ? '<div class="list">' + items.map(function (it) { return artCard(it, null, true); }).join('') + '</div>' : '<div class="empty">이 주제에 해당하는 조문이 없어요.</div>';
    if (checks.length) {
      h += '<div class="sec-title"><span>실무 적법 체크</span><span class="sec-sub">' + checks.length + '건</span></div><div class="list">' +
        checks.map(function (c) { return checkResCard(c, null); }).join('') + '</div>';
    }
    return h;
  }

  function artHay(it) {
    var a = it.a;
    if (it.p === 'c') return ('제' + a.no + '조 ' + (a.title || '') + ' ' + (a.kw || '') + ' ' + (a.chapter || '') + ' ' + (a.text || '')).toLowerCase();
    return ((a.no || '') + ' ' + (a.noLabel || '') + ' ' + (a.title || '') + ' ' + (a.kw || '') + ' ' + (a.summary || '') + ' ' + (a.text || '')).toLowerCase();
  }
  function artScore(it, terms, ql) {
    var a = it.a, s = 0;
    var title = (a.title || '').toLowerCase();
    var kw = (a.kw || '').toLowerCase();
    var sum = (a.summary || '').toLowerCase();
    var txt = (a.text || '').toLowerCase();
    var no = ((it.p === 'c' ? '제' + a.no + '조' : (a.no || '') + ' ' + (a.noLabel || '')) + '').toLowerCase();
    terms.forEach(function (t) {
      if (title.indexOf(t) !== -1) s += 60;
      if (kw.indexOf(t) !== -1) s += 24;
      if (sum.indexOf(t) !== -1) s += 12;
      if (no.indexOf(t) !== -1) s += 50;
      var idx = txt.indexOf(t), c = 0;
      while (idx !== -1 && c < 8) { c++; idx = txt.indexOf(t, idx + t.length); }
      s += c * 2;
    });
    if (ql && title.indexOf(ql) !== -1) s += 40;
    return s;
  }

  /* ── 검색 의도 해석: 법전명 한정자 + 조문번호 · 딥링크 키 ── */
  var DOC_PREFIX_RE = /^(조합\s*정관|정관|도시\s*및\s*주거환경정비법\s*시행령|도정법\s*시행령|시행령|도시\s*및\s*주거환경정비법|도정법|부산광역시\s*도시\s*및\s*주거환경정비\s*조례|부산광역시\s*정비조례|부산\s*조례|정비조례|조례)\s*/;
  function prefixDoc(p) {
    var x = String(p || '').replace(/\s+/g, '');
    if (/시행령/.test(x)) return 'd';
    if (/정관/.test(x)) return 'c';
    if (/조례/.test(x)) return 'o';
    return 'l';
  }
  function parseArticleNo(s) {
    var t = String(s == null ? '' : s).trim().replace(/\s+/g, '').replace(/^제/, '');
    var m = t.match(/^(\d+)(?:조의(\d+)|의(\d+))?조?$/);
    if (!m) return '';
    var d = m[2] || m[3];
    return d ? (m[1] + '의' + d) : m[1];
  }
  function parseSearchIntent(raw) {
    var compact = String(raw == null ? '' : raw).trim().replace(/\s+/g, ' ').trim();
    if (!compact) return null;
    var p = '', rest = compact;
    var pm = compact.match(DOC_PREFIX_RE);
    if (pm) {
      var after = compact.slice(pm[0].length).trim();
      if (after) { p = prefixDoc(pm[1]); rest = after; }
    }
    var tok = '';
    if (rest && /^제?\s*\d+\s*(?:조\s*의?\s*\d+|의\s*\d+)?\s*조?$/.test(rest)) {
      var hasJo = /조/.test(rest) || /의\s*\d+/.test(rest);
      if (p || hasJo) tok = parseArticleNo(rest);
    }
    if (!tok) {
      var km = compact.match(/^([cldoCLDO])[\s._-]*(\d+(?:의\d+)?)$/);
      if (km) { p = km[1].toLowerCase(); tok = numToken(km[2]); rest = ''; }
    }
    if (tok) return { p: p, tok: tok, rest: '', intent: true };
    if (p) return { p: p, tok: '', rest: rest, intent: false };
    return null;
  }
  function jumpCardHtml(it) {
    var a = it.a;
    var snip = it.p === 'c' ? (a.text || '') : (a.summary || a.text || '');
    return '<button type="button" class="jumpcard" data-doc="' + esc(it.key) + '">' +
      '<span class="jc-top"><span class="badge ' + TM[it.p].badge + '">' + esc(TM[it.p].label) + '</span><span class="jc-no">' + esc(docNoText(it)) + '</span><span class="jc-go">바로 열기 ›</span></span>' +
      '<span class="jc-title">' + esc(a.title || '') + (a.deleted ? ' (삭제)' : '') + '</span>' +
      '<span class="jc-snip">' + esc(clipTx(snip, 96)) + '</span></button>';
  }
  function jumpDocsFor(intent) {
    if (!intent || !intent.tok) return [];
    var keys = [];
    if (intent.p) {
      var k = intent.p + intent.tok;
      if (BY[k]) return [BY[k]];
      DOC_ORDER.forEach(function (p) { if (BY[p + intent.tok] && keys.length < 3) keys.push(p + intent.tok); });
    } else {
      DOC_ORDER.forEach(function (p) { if (BY[p + intent.tok] && keys.length < 3) keys.push(p + intent.tok); });
    }
    return keys.map(function (k) { return BY[k]; });
  }
  function faqSearchHay(f) { return ((f.q || '') + ' ' + (f.cat || '')).toLowerCase(); }
  function choInitials(s) {
    var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
    var out = '';
    s = String(s || '');
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i), d = c - 0xAC00;
      if (d >= 0 && d <= 11171) out += CHO[Math.floor(d / 588)];
      else out += s.charAt(i);
    }
    return out;
  }
  function isChosung(s) { return /^[ㄱ-ㅎ]+$/.test(String(s || '').trim()); }
  function choSugs(q) {
    q = String(q || '').trim();
    var primary = POPULAR_Q.concat(TOPICS);
    function match(list) {
      var seen = {}, out = [];
      list.forEach(function (w) {
        w = String(w || '').replace(/\s+/g, '');
        if (!w || w.length < 2 || seen[w]) return;
        var ini = choInitials(w);
        if (ini === q || ini.indexOf(q) === 0) { seen[w] = 1; out.push({ w: w, exact: ini === q }); }
      });
      out.sort(function (a, b) { return (b.exact ? 1 : 0) - (a.exact ? 1 : 0) || a.w.length - b.w.length; });
      return out.slice(0, 6).map(function (x) { return x.w; });
    }
    var hit = match(primary);
    if (hit.length) return hit;
    var cand = [];
    faqItems().forEach(function (f) {
      String(f.q || '').split(/[\s·,?!()]+/).forEach(function (w) {
        w = w.replace(/[^\uAC00-\uD7A3]/g, '');
        if (w.length >= 2 && w.length <= 5) cand.push(w);
      });
    });
    ALL_LIST.forEach(function (it) {
      String((it.a && it.a.title) || '').split(/[\s·,?!()]+/).forEach(function (w) {
        w = w.replace(/[^\uAC00-\uD7A3]/g, '');
        if (w.length >= 2 && w.length <= 5) cand.push(w);
      });
    });
    return match(cand);
  }
  function searchSuggestHtml(q) {
    var qs = String(q || '').trim();
    var h = '';
    if (isChosung(qs)) {
      var sug = choSugs(qs);
      h += '<div class="sug-line"><span class="sug-k">초성 ‘' + esc(qs) + '’ 추천</span><div class="chips-wrap">' +
        (sug.length ? sug.map(function (w) { return '<button type="button" class="chip sm" data-qchip="' + esc(w) + '">' + esc(w) + '</button>'; }).join('') : '<span class="sug-none">일치하는 낱말을 찾지 못했어요</span>') +
        '</div></div>';
    }
    h += '<div class="sug-line"><span class="sug-k">이렇게 찾아보세요</span><div class="chips-wrap">' +
      POPULAR_Q.map(function (w) { return '<button type="button" class="chip sm" data-qchip="' + esc(w) + '">' + esc(w) + '</button>'; }).join('') +
      '</div></div>';
    return h;
  }

  function searchHtml(q) {
    var intent = parseSearchIntent(q);
    var qualP = intent && intent.p ? intent.p : '';
    var tok = intent && intent.tok ? intent.tok : '';
    var restQ = intent ? (intent.rest || '') : String(q || '').trim();
    var terms = tok ? [] : termsOf(restQ);
    var ql = String(q || '').toLowerCase();
    var arts = [];
    if (tok) {
      ALL_LIST.forEach(function (it) {
        if (qualP && it.p !== qualP) return;
        if (it.t === tok) arts.push({ it: it, s: 1000 });
      });
    } else {
      ALL_LIST.forEach(function (it) {
        if (qualP && it.p !== qualP) return;
        if (!matchAll(artHay(it), terms)) return;
        arts.push({ it: it, s: artScore(it, terms, ql) });
      });
      arts.sort(function (x, y) { return y.s - x.s || ORD_P[x.it.p] - ORD_P[y.it.p] || numVal(x.it) - numVal(y.it); });
    }

    var checks = [];
    (DATA.checks || []).forEach(function (c) {
      if (tok) {
        var hit = false;
        if (qualP === 'c' || !qualP) hit = (c.charter || []).some(function (n) { return numToken(n) === tok; });
        if (!hit && (qualP === 'l' || qualP === 'd' || qualP === 'o' || !qualP)) hit = (c.law || []).some(function (no) { return numToken(no) === tok; });
        if (!hit && (!qualP || qualP === 'l' || qualP === 'c')) {
          var chkHay = ((c.title || '') + ' ' + (c.summary || '')).toLowerCase();
          hit = chkHay.indexOf(('제' + tok + '조').toLowerCase()) !== -1;
        }
        if (hit) checks.push(c);
        return;
      }
      var hay = ((c.title || '') + ' ' + (c.q || '') + ' ' + (c.summary || '') + ' ' + (c.cat || '') + ' ' + (c.verdict || '') + ' ' +
        arr(c.issues).join(' ') + ' ' + arr(c.problems).join(' ') + ' ' + arr(c.action).join(' ') + ' ' + arr(c.points).join(' ')).toLowerCase();
      if (matchAll(hay, terms)) checks.push(c);
    });
    var pairs = [];
    PAIRS.forEach(function (p) {
      if (tok) {
        var hit;
        if (qualP === 'c') hit = p.ch.t === tok;
        else if (qualP) hit = p.rels.some(function (l) { return l.p === qualP && l.t === tok; });
        else hit = p.ch.t === tok || p.rels.some(function (l) { return l.t === tok; });
        if (hit) pairs.push(p);
        return;
      }
      if (qualP === 'c') {
        if (matchAll(artHay(p.ch), terms)) pairs.push(p);
      } else if (qualP) {
        var rhay = p.rels.filter(function (l) { return l.p === qualP; }).map(artHay).join(' ');
        if (rhay && matchAll(rhay, terms)) pairs.push(p);
      } else {
        var hay = artHay(p.ch) + ' ' + p.rels.map(function (l) { return artHay(l); }).join(' ');
        if (matchAll(hay, terms)) pairs.push(p);
      }
    });
    var faqs = [];
    if (!tok && terms.length) {
      faqs = faqItems().filter(function (f) { return matchAll(faqSearchHay(f), terms); });
      if (!faqs.length && String(restQ).length >= 3) {
        var qb = bigrams(restQ), scored = [];
        faqItems().forEach(function (f) {
          var fb = bigrams(f.q), inter = 0, uni = 0, k;
          for (k in qb) { uni++; if (fb[k]) inter++; }
          for (k in fb) if (!qb[k]) uni++;
          var sc = uni ? inter / uni : 0;
          if (sc >= 0.45) scored.push({ f: f, sc: sc });
        });
        scored.sort(function (a, b) { return b.sc - a.sc; });
        faqs = scored.slice(0, 6).map(function (x) { return x.f; });
      }
    }

    var jumpIts = jumpDocsFor(intent);
    var jumpKeys = {};
    jumpIts.forEach(function (it) { jumpKeys[it.key] = 1; });

    var total = arts.length, nChk = checks.length, nPair = pairs.length, nFaq = faqs.length;
    var ftype = S.searchType || 'all';
    if ((ftype === 'art' && !total) || (ftype === 'chk' && !nChk) || (ftype === 'cross' && !nPair) || (ftype === 'faq' && !nFaq)) ftype = 'all';
    var countParts = ['조문 <b>' + total + '</b>건'];
    if (nChk) countParts.push('적법 체크 <b>' + nChk + '</b>건');
    if (nPair) countParts.push('대조 <b>' + nPair + '</b>쌍');
    if (nFaq) countParts.push('자주 묻는 질문 <b>' + nFaq + '</b>개');
    var countHtml = '<div class="count-line">‘<b>' + esc(q) + '</b>’ 검색 · ' + countParts.join(' · ') + '</div>';

    if (!total && !nChk && !nPair && !nFaq) {
      var missMsg = '';
      if (intent && intent.tok && qualP) {
        var nm = { c: '조합 정관', l: '도정법', d: '시행령', o: '부산 조례' };
        missMsg = nm[qualP] + '에 ' + esc(prettyNo(tok)) + '가 없어요.<br>';
      }
      return countHtml + '<div class="empty">' + missMsg + '‘' + esc(q) + '’에 대한 결과가 없어요.<br>' +
        (missMsg ? '다른 법전의 같은 번호를 찾아보거나, ' : '') + '다른 낱말로 찾아보세요.' +
        '<div class="search-sugs">' + searchSuggestHtml(q) + '</div></div>';
    }

    var fbar = '<div class="search-filterbar"><div class="chiprow" role="group" aria-label="검색 결과 유형">' +
      '<button type="button" class="chip" data-search-type="all" aria-pressed="' + (ftype === 'all' ? 'true' : 'false') + '">전체</button>' +
      '<button type="button" class="chip" data-search-type="art" aria-pressed="' + (ftype === 'art' ? 'true' : 'false') + '">조문 <span class="n">' + total + '</span></button>' +
      (nFaq ? '<button type="button" class="chip" data-search-type="faq" aria-pressed="' + (ftype === 'faq' ? 'true' : 'false') + '">질문 <span class="n">' + nFaq + '</span></button>' : '') +
      (nChk ? '<button type="button" class="chip" data-search-type="chk" aria-pressed="' + (ftype === 'chk' ? 'true' : 'false') + '">체크 <span class="n">' + nChk + '</span></button>' : '') +
      (nPair ? '<button type="button" class="chip" data-search-type="cross" aria-pressed="' + (ftype === 'cross' ? 'true' : 'false') + '">대조 <span class="n">' + nPair + '</span></button>' : '') +
      '</div></div>' + countHtml;

    var lim = S.searchLimits || (S.searchLimits = { art: 20, chk: 20, cross: 20, faq: 20 });
    if (lim.faq == null) lim.faq = 20;
    function moreBtn(kind, remaining, unit) {
      var add = Math.min(20, remaining);
      return '<button type="button" class="morebtn" data-search-more="' + kind + '">더 보기 (+' + add + unit + ')</button>';
    }

    var h = '';
    if (jumpIts.length && (ftype === 'all' || ftype === 'art')) {
      h += '<div class="jumpcards" role="group" aria-label="조문 바로가기">' + jumpIts.map(jumpCardHtml).join('') + '</div>';
    }
    h += fbar;

    if (ftype === 'all' || ftype === 'art') {
      if (total) {
        var cap = Math.min(total, lim.art);
        var restArts = arts.filter(function (x) { return !jumpKeys[x.it.key]; }).slice(0, cap);
        if (restArts.length) {
          h += '<div class="sec-title"><span>조문</span><span class="sec-sub">' + total + '건' + (total > cap ? ' · ' + cap + '건 표시' : '') + '</span></div>';
          h += '<div class="list">' + restArts.map(function (x) { return artCard(x.it, terms, true); }).join('') + '</div>';
        }
        if (total > cap) h += moreBtn('art', total - cap, '건');
      }
    }
    if (ftype === 'all' || ftype === 'faq') {
      if (nFaq) {
        var fcap = ftype === 'faq' ? Math.min(nFaq, lim.faq) : Math.min(nFaq, 6);
        h += '<div class="sec-title"><span>자주 묻는 질문</span><span class="sec-sub">' + nFaq + '개' + (nFaq > fcap ? ' · ' + fcap + '개 표시' : '') + '</span></div>' +
          '<div class="qc-list">' + faqs.slice(0, fcap).map(faqItemHtml).join('') + '</div>';
        if (ftype === 'faq') { if (nFaq > fcap) h += moreBtn('faq', nFaq - fcap, '개'); }
        else if (nFaq > fcap) h += '<button type="button" class="morebtn" data-search-type="faq">자주 묻는 질문 ' + nFaq + '개 모두 보기 ›</button>';
      }
    }
    if (ftype === 'all' || ftype === 'chk') {
      if (nChk) {
        var ccap = ftype === 'chk' ? Math.min(nChk, lim.chk) : Math.min(nChk, 6);
        h += '<div class="sec-title"><span>관련 적법 체크</span><span class="sec-sub">' + nChk + '건' + (nChk > ccap ? ' · ' + ccap + '건 표시' : '') + '</span></div>' +
          '<div class="list">' + checks.slice(0, ccap).map(function (c) { return checkResCard(c, terms); }).join('') + '</div>';
        if (ftype === 'chk') { if (nChk > ccap) h += moreBtn('chk', nChk - ccap, '건'); }
        else if (nChk > ccap) h += '<button type="button" class="morebtn" data-search-type="chk">적법 체크 ' + nChk + '건 모두 보기 ›</button>';
      }
    }
    if (ftype === 'all' || ftype === 'cross') {
      if (nPair) {
        var pcap = ftype === 'cross' ? Math.min(nPair, lim.cross) : Math.min(nPair, 4);
        h += '<div class="sec-title"><span>정관↔도정법·시행령 대조</span><span class="sec-sub">' + nPair + '쌍' + (nPair > pcap ? ' · ' + pcap + '쌍 표시' : '') + '</span></div>' +
          '<div class="list">' + pairs.slice(0, pcap).map(function (p) { return crossCard(p, terms, !!S.checks.openCross[p.ch.key], !!S.checks.crossMore[p.ch.key]); }).join('') + '</div>';
        if (ftype === 'cross') { if (nPair > pcap) h += moreBtn('cross', nPair - pcap, '쌍'); }
        else if (nPair > pcap) h += '<button type="button" class="morebtn" data-search-type="cross">대조 ' + nPair + '쌍 모두 보기 ›</button>';
      }
    }
    return h;
  }

  /* ── 조합정관 탭 ──────────────────────────────── */
  function renderCharter() {
    var body = D.getElementById('charterBody');
    if (!body || !DATA) return;
    var st = S.charter;
    var h = '<div class="vhead"><h2>조합정관</h2><p>' + esc(DATA.meta.charterSource || '') + '</p></div>';
    h += '<div class="chiprow" style="margin-top:8px" role="group" aria-label="장별 보기">' +
      ['전체'].concat(CH_CHAPTERS).map(function (c) {
        return '<button type="button" class="chip" data-chapter="' + esc(c) + '" aria-pressed="' + (st.chapter === c ? 'true' : 'false') + '">' + esc(chLabel(c)) + '</button>';
      }).join('') + '</div>';
    h += '<div class="chiprow" role="group" aria-label="주제별 보기">' + tagChips('data-chap-tag', st.tag) + '</div>';

    var list = CH_LIST.filter(function (it) {
      if (st.chapter !== '전체' && it.a.chapter !== st.chapter) return false;
      if (st.tag !== '전체' && (it.a.tags || []).indexOf(st.tag) === -1) return false;
      return true;
    });
    var countTxt = (st.chapter === '전체' ? '조합정관 <b>' + list.length + '</b>조 / 전체 ' + CH_LIST.length + '조' : '<b>' + esc(chLabel(st.chapter)) + '</b> · ' + list.length + '조') +
      (st.tag !== '전체' ? ' · 주제 <b>' + esc(st.tag) + '</b>' : '');
    h += '<div class="listbar"><div class="count-line">' + countTxt + '</div>' +
      '<button type="button" class="jumpbtn" data-jump-open="c" aria-haspopup="dialog">조문 바로가기' + JUMP_CHEV + '</button></div>';

    if (!list.length) {
      h += '<div class="empty">조건에 맞는 정관 조문이 없어요.</div>';
    } else if (st.chapter === '전체') {
      var byCh = {}, order = [];
      list.forEach(function (it) {
        var c = it.a.chapter || '';
        if (!byCh[c]) { byCh[c] = []; order.push(c); }
        byCh[c].push(it);
      });
      order.sort(function (a, b) { return chapNum(a) - chapNum(b); });
      order.forEach(function (c) {
        var open = !st.closedCh[c];
        h += '<button type="button" class="chhead" data-fold-ch="' + esc(c) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          '<span class="chh-t">' + esc(c) + ' <span class="ch-n">' + byCh[c].length + '조</span></span>' + FOLD_CHEV + '</button>';
        if (open) {
          h += '<div class="list">' + byCh[c].map(function (it) { return artCard(it, null, false); }).join('') + '</div>';
        }
      });
    } else {
      h += '<div class="list">' + list.map(function (it) { return artCard(it, null, false); }).join('') + '</div>';
    }
    if (st.chapter === '전체' && st.tag === '전체' && DATA.meta.bu) {
      h += '<p class="note-line"><b>부칙</b> · ' + esc(DATA.meta.bu) + '</p>';
    }
    body.innerHTML = h;
  }

  /* ── 법령·조례 탭 ─────────────────────────────── */
  function fmtDate(s) {
    var m = String(s || '').match(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\./);
    return m ? (m[1] + '.' + (+m[2]) + '.' + (+m[3]) + '.') : '';
  }
  function lawMetaLine(cat) {
    var meta = DATA.meta || {}, lmeta = meta.law || {}, ometa = meta.ordinance || {};
    var ld = fmtDate(lmeta.enforced) || '2026.7.1.';
    var dd = fmtDate(lmeta.decree) || ld;
    var od = fmtDate(ometa.enforced) || '2025.10.1.';
    if (cat === 'l') return ld + ' 시행 · 법제처 원문 기준';
    if (cat === 'd') return dd + ' 시행 · 법제처 원문 기준';
    if (cat === 'o') return od + ' 시행 · 자치법규 원문 기준';
    return ld + ' 도정법·시행령 시행 · ' + od + ' 부산 조례 시행';
  }
  function renderLaws() {
    var body = D.getElementById('lawsBody');
    if (!body || !DATA) return;
    var st = S.laws;
    var meta = DATA.meta || {}, lmeta = meta.law || {}, ometa = meta.ordinance || {};

    /* 법령 구분은 첫 화면 카드·딥링크·뒤로가기로만 정해지고, 헤더 제목·부제가 그 구분을 알려 준다 */
    var heads = {
      all: { t: '법령·조례', s: '도정법 · 시행령 · 부산광역시 정비조례' },
      l: { t: '도정법', s: lmeta.title || '도시 및 주거환경정비법' },
      d: { t: '시행령', s: '도시 및 주거환경정비법 시행령' },
      o: { t: '부산 조례', s: ometa.title || '부산광역시 도시 및 주거환경정비 조례' }
    };
    var head = heads[st.cat] || heads.all;
    var h = '<div class="vhead"><h2>' + esc(head.t) + '</h2><p>' + esc(head.s) + '</p><div class="vmeta">' + esc(lawMetaLine(st.cat)) + '</div></div>';

    if (st.cat === 'o') {
      h += '<div class="chiprow" role="group" aria-label="조례 장별 보기">' + ['전체'].concat(ORD_CHAPTERS).map(function (c) {
        return '<button type="button" class="chip" data-ordch="' + esc(c) + '" aria-pressed="' + (st.ch === c ? 'true' : 'false') + '">' + esc(chLabel(c)) + '</button>';
      }).join('') + '</div>';
    }
    h += '<div class="chiprow" role="group" aria-label="주제별 보기">' + tagChips('data-law-tag', st.tag) + '</div>';

    var pools = st.cat === 'l' ? LAW_LIST : st.cat === 'd' ? DEC_LIST : st.cat === 'o' ? ORD_LIST : LAW_LIST.concat(DEC_LIST, ORD_LIST);
    function keep(it) {
      if (st.tag !== '전체' && (it.a.tags || []).indexOf(st.tag) === -1) return false;
      if (st.cat === 'o' && st.ch !== '전체' && it.a.chapter !== st.ch) return false;
      return true;
    }
    var list = pools.filter(keep);

    var countTxt;
    if (st.cat === 'all') {
      var counts = { l: 0, d: 0, o: 0 };
      list.forEach(function (it) { counts[it.p]++; });
      countTxt = '도정법 <b>' + counts.l + '</b>조 · 시행령 <b>' + counts.d + '</b>조 · 부산 조례 <b>' + counts.o + '</b>조' +
        (st.tag !== '전체' ? ' · 주제 <b>' + esc(st.tag) + '</b>' : '');
    } else {
      var label = st.cat === 'l' ? '도정법' : st.cat === 'd' ? '시행령' : '부산 조례';
      countTxt = label + ' <b>' + list.length + '</b>조 / 전체 ' + pools.length + '조' +
        (st.tag !== '전체' ? ' · 주제 <b>' + esc(st.tag) + '</b>' : '') +
        (st.cat === 'o' && st.ch !== '전체' ? ' · <b>' + esc(chLabel(st.ch)) + '</b>' : '');
    }
    if (st.cat === 'all') {
      h += '<div class="listbar"><div class="count-line">' + countTxt + '</div></div>' +
        '<div class="chiprow jump-trio" role="group" aria-label="조문 바로가기">' +
        '<button type="button" class="jumpbtn sm" data-jump-open="l" aria-haspopup="dialog">도정법 바로가기</button>' +
        '<button type="button" class="jumpbtn sm" data-jump-open="d" aria-haspopup="dialog">시행령 바로가기</button>' +
        '<button type="button" class="jumpbtn sm" data-jump-open="o" aria-haspopup="dialog">부산 조례 바로가기</button></div>';
    } else {
      h += '<div class="listbar"><div class="count-line">' + countTxt + '</div>' +
        '<button type="button" class="jumpbtn" data-jump-open="' + st.cat + '" aria-haspopup="dialog">조문 바로가기' + JUMP_CHEV + '</button></div>';
    }

    if (!list.length) {
      h += '<div class="empty">조건에 맞는 조문이 없어요.</div>';
    } else if (st.cat === 'all') {
      var groups = [
        { p: 'l', name: '도시 및 주거환경정비법', arr: list.filter(function (it) { return it.p === 'l'; }) },
        { p: 'd', name: '같은 법 시행령', arr: list.filter(function (it) { return it.p === 'd'; }) },
        { p: 'o', name: '부산광역시 도시 및 주거환경정비 조례', arr: list.filter(function (it) { return it.p === 'o'; }) }
      ];
      groups.forEach(function (g) {
        if (!g.arr.length) return;
        h += '<h3 class="chhead plain">' + esc(g.name) + ' <span class="ch-n">' + g.arr.length + '조</span></h3><div class="list">' +
          g.arr.map(function (it) { return artCard(it, null, false); }).join('') + '</div>';
      });
    } else if (st.cat === 'o' && st.ch === '전체') {
      ORD_CHAPTERS.forEach(function (c) {
        var sub = list.filter(function (it) { return it.a.chapter === c; });
        if (!sub.length) return;
        var open = !st.ordClosed[c];
        h += '<button type="button" class="chhead" data-fold-ord="' + esc(c) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          '<span class="chh-t">' + esc(c) + ' <span class="ch-n">' + sub.length + '조</span></span>' + FOLD_CHEV + '</button>';
        if (open) h += '<div class="list">' + sub.map(function (it) { return artCard(it, null, false); }).join('') + '</div>';
      });
    } else {
      h += '<div class="list">' + list.map(function (it) { return artCard(it, null, false); }).join('') + '</div>';
    }

    if (st.cat === 'o' && st.ch === '전체' && st.tag === '전체') {
      var add = ometa.addenda || [], forms = ometa.forms || [];
      if (add.length || forms.length) {
        h += '<details class="addenda"><summary>부칙 ' + add.length + '건 · 별표·별지서식 ' + forms.length + '건 보기</summary><div class="add-body">' +
          add.map(function (x) { return '<details><summary>' + esc(x.heading || '부칙') + '</summary><p>' + esc(x.text || '') + '</p></details>'; }).join('') +
          (forms.length ? '<div class="forms-h">별표 · 별지 서식</div><ul class="form-list">' + forms.map(function (f) { return '<li>' + esc(f) + '</li>'; }).join('') + '</ul>' : '') +
          '</div></details>';
      }
    }
    body.innerHTML = h;
  }

  /* ── 대조·체크 탭 ─────────────────────────────── */
  function verdictShort(v) {
    return v === '절차·보완 필요' ? '절차 보완' : v === '법 우선 적용' ? '법 우선' : v === '조건부 적법' ? '조건부' : v;
  }
  function renderChecks() {
    var body = D.getElementById('checksBody');
    if (!body || !DATA) return;
    var st = S.checks;
    var nCross = PAIRS.length, nCheck = (DATA.checks || []).length;

    var h = '<div class="vhead"><h2>대조·체크</h2><p>정관과 도정법·시행령을 나란히 대조하고, 실무 쟁점 ' + nCheck + '가지를 점검합니다.</p></div>';
    h += '<div class="seg2" role="tablist" aria-label="대조와 체크" style="margin-top:8px">' +
      '<button type="button" role="tab" data-seg="cross" aria-selected="' + (st.seg === 'cross' ? 'true' : 'false') + '">정관↔도정법 대조 <span class="n">' + nCross + '</span></button>' +
      '<button type="button" role="tab" data-seg="check" aria-selected="' + (st.seg === 'check' ? 'true' : 'false') + '">실무 적법 체크 <span class="n">' + nCheck + '</span></button></div>';

    if (st.seg === 'cross') {
      h += '<div class="chiprow" role="group" aria-label="대조 주제">' + tagChips('data-cross-tag', st.tag) + '</div>';
      var rows = PAIRS.filter(function (p) {
        if (st.tag === '전체') return true;
        if ((p.ch.a.tags || []).indexOf(st.tag) !== -1) return true;
        return p.rels.some(function (l) { return (l.a.tags || []).indexOf(st.tag) !== -1; });
      });
      var allCrossOpen = rows.length && rows.every(function (p) { return !!st.openCross[p.ch.key]; });
      h += '<div class="foldbar"><div class="count-line">정관↔도정법·시행령 대조 <b>' + rows.length + '</b>쌍 <span class="cl-note">(시행령 포함)</span>' + (st.tag !== '전체' ? ' · 주제 <b>' + esc(st.tag) + '</b>' : '') + '</div>' +
        '<button type="button" class="foldall" data-cross-all aria-pressed="' + (allCrossOpen ? 'true' : 'false') + '">' + (allCrossOpen ? '전체 접기' : '전체 펼치기') + '</button></div>';
      h += rows.length ? '<div class="list">' + rows.map(function (p) { return crossCard(p, null, !!st.openCross[p.ch.key], !!st.crossMore[p.ch.key]); }).join('') + '</div>'
        : '<div class="empty">이 주제에 연결된 대조 조문이 없어요.</div>';
    } else {
      var cats = ['전체'];
      (DATA.checks || []).forEach(function (c) { if (cats.indexOf(c.cat) === -1) cats.push(c.cat); });
      h += '<div class="chiprow" role="group" aria-label="체크 주제">' + cats.map(function (c) {
        return '<button type="button" class="chip" data-chk-cat="' + esc(c) + '" aria-pressed="' + (st.cat === c ? 'true' : 'false') + '">' + esc(c) + '</button>';
      }).join('') + '</div>';
      var vcounts = {};
      (DATA.checks || []).forEach(function (c) { if (c.verdict) vcounts[c.verdict] = (vcounts[c.verdict] || 0) + 1; });
      var vlist = ['전체'].concat(VERDICTS.filter(function (v) { return vcounts[v]; }));
      h += '<div class="chiprow verdictrow" role="group" aria-label="판정별 보기">' + vlist.map(function (v) {
        var lab = v === '전체' ? '전체' : verdictShort(v);
        var cnt = v === '전체' ? nCheck : (vcounts[v] || 0);
        var dot = v === '전체' ? 'all' : (VCLS[v] || 'warn');
        return '<button type="button" class="chip" data-chk-verdict="' + esc(v) + '" aria-pressed="' + (st.verdict === v ? 'true' : 'false') + '"><span class="vdot d-' + dot + '" aria-hidden="true"></span>' + esc(lab) + ' <span class="n">' + cnt + '</span></button>';
      }).join('') + '</div>';
      var list = (DATA.checks || []).filter(function (c) {
        if (st.cat !== '전체' && c.cat !== st.cat) return false;
        if (st.verdict !== '전체' && c.verdict !== st.verdict) return false;
        return true;
      });
      var allChkOpen = list.length && list.every(function (c) { return !!st.openChk[c.id]; });
      h += '<div class="foldbar"><div class="count-line">실무 적법 체크 <b>' + list.length + '</b>항목' +
        (st.cat !== '전체' ? ' · 주제 <b>' + esc(st.cat) + '</b>' : '') +
        (st.verdict !== '전체' ? ' · 판정 <b>' + esc(verdictShort(st.verdict)) + '</b>' : '') + '</div>' +
        '<button type="button" class="foldall" data-chk-all aria-pressed="' + (allChkOpen ? 'true' : 'false') + '">' + (allChkOpen ? '전체 접기' : '전체 펼치기') + '</button></div>';
      h += list.length ? '<div class="list">' + list.map(function (c) { return checkCard(c, null, !!st.openChk[c.id]); }).join('') + '</div>'
        : '<div class="empty">해당 조건의 체크 항목이 없어요.</div>';
    }
    body.innerHTML = h;
  }

  /* ── 조문 상세 ────────────────────────────────── */
  function renderDetail(key) {
    var it = BY[key];
    if (!it) return;
    var a = it.a, p = it.p, isC = p === 'c';
    markRecent(key);
    var terms = S.detailQuery ? termsOf(S.detailQuery) : null;
    var kicker;
    if (p === 'c') kicker = (a.chapter || '') + ' · 제' + a.no + '조';
    else if (p === 'l') kicker = '도시 및 주거환경정비법 · ' + docNoText(it);
    else if (p === 'd') kicker = '도시 및 주거환경정비법 시행령 · ' + docNoText(it);
    else kicker = (a.chapter ? a.chapter + ' · ' : '') + '부산광역시 도시 및 주거환경정비 조례 · ' + docNoText(it);

    var summary = '';
    if (!isC && a.summary && String(a.summary).trim() && !isDupSummary(a.summary, a.text)) {
      summary = '<div class="dt-summary">' + hl(a.summary, terms) + '</div>';
    }

    var relDocs = [];
    if (isC) relDocs = REL_CH[a.no] || [];
    else if (a.relates && a.relates.length) {
      a.relates.forEach(function (n) { if (BY['c' + n]) relDocs.push(BY['c' + n]); });
    }

    var cks = [];
    if (isC) cks = (CHECK_BY_CH[a.no] || []).slice();
    else if (p === 'l') cks = (CHECK_BY_LAW[a.no] || []).slice();
    else {
      var tags = a.tags || [];
      cks = (DATA.checks || []).filter(function (c) { return tags.indexOf(c.cat) !== -1; }).slice(0, 3);
    }

    var pool = p === 'c' ? CH_LIST : p === 'l' ? LAW_LIST : p === 'd' ? DEC_LIST : ORD_LIST;
    var idx = -1;
    for (var i = 0; i < pool.length; i++) { if (pool[i].key === key) { idx = i; break; } }
    var prev = idx > 0 ? pool[idx - 1] : null;
    var next = idx >= 0 && idx + 1 < pool.length ? pool[idx + 1] : null;

    var bm = S.bm.indexOf(key) !== -1;
    var quick = '';
    if (relDocs.length) {
      quick += '<button type="button" class="qchip" data-scroll-to="rel-docs"><span>관련 정관·법령</span><span class="n">' + relDocs.length + '</span><span class="arr" aria-hidden="true">↓</span></button>';
    }
    if (cks.length) {
      quick += '<button type="button" class="qchip" data-scroll-to="rel-checks"><span>관련 실무 체크</span><span class="n">' + cks.length + '</span><span class="arr" aria-hidden="true">↓</span></button>';
    }
    var qbar = S.detailQuery
      ? '<div class="dt-qbar" id="dtQbar" hidden><span class="qbar-t">검색어 ‘<b>' + esc(S.detailQuery) + '</b>’ <b id="dtQCount">0</b>곳</span><button type="button" class="qnext" data-mark-next>다음 ›</button></div>'
      : '';

    var h = '<div class="dt-topbar"><button type="button" class="backbtn" data-dt-back><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.6 5.4L8 12l6.6 6.6"/></svg>목록으로</button></div>' +
      qbar +
      '<div class="dt-actions">' +
        '<button type="button" class="actbtn" id="dtBmBtn" data-bm-toggle="' + esc(key) + '" aria-pressed="' + (bm ? 'true' : 'false') + '"><span class="st" aria-hidden="true">' + (bm ? '★' : '☆') + '</span><span class="lb">' + (bm ? '저장됨' : '북마크') + '</span></button>' +
        '<button type="button" class="actbtn" data-copy-text="' + esc(key) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.8" y="8.8" width="10.6" height="10.6" rx="2.3"/><path d="M15.4 5.2H6.6A1.6 1.6 0 0 0 5 6.8v8.8"/></svg>원문 복사</button>' +
        '<button type="button" class="actbtn" data-copy-link="' + esc(key) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.2 13.8a4.1 4.1 0 0 0 5.8 0l2.8-2.8a4.1 4.1 0 0 0-5.8-5.8l-1.1 1.1"/><path d="M13.8 10.2a4.1 4.1 0 0 0-5.8 0l-2.8 2.8a4.1 4.1 0 0 0 5.8 5.8l1.1-1.1"/></svg>조문 링크 복사</button>' +
      '</div>' +
      (quick ? '<div class="dt-quicknav" role="group" aria-label="관련 조문 바로가기">' + quick + '</div>' : '') +
      '<article class="card dt">' +
        '<div class="dt-kicker">' + esc(kicker) + '</div>' +
        '<h1 class="dt-title">' + hl(a.title || '', terms) + (a.deleted ? ' <span class="dt-kicker">(삭제)</span>' : '') + '</h1>' +
        summary +
        '<div class="dt-body"><div class="al">' + linesHtml(a.text || '', terms, it) + '</div></div>' +
      '</article>';

    if (relDocs.length) {
      h += '<div class="relsec" id="rel-docs"><h3>' + (isC ? '연관 대조 조문 · 도정법·시행령' : '연관 대조 조문 · 조합 정관') + '</h3><div class="relchips">' +
        relDocs.map(function (r) {
          return '<button type="button" class="relchip" data-doc="' + esc(r.key) + '"><span class="rc-tag">' + esc(TM[r.p].label) + '</span><span>' + esc(docNoText(r) + ' ' + (r.a.title || '')) + '</span></button>';
        }).join('') + '</div></div>';
    }
    if (cks.length) {
      h += '<div class="relsec" id="rel-checks"><h3>관련 적법 체크</h3><div class="relchips">' +
        cks.map(function (c) {
          return '<button type="button" class="relchip chkchip" data-check="' + esc(c.id) + '"><span class="rc-tag">적법 체크</span><span>' + esc(c.title) + '</span></button>';
        }).join('') + '</div></div>';
    }
    if (p === 'o') {
      h += '<p class="dt-note">부산광역시 도시 및 주거환경정비 조례 · 부칙 ' + ((DATA.meta && DATA.meta.ordinanceAddendaCount) || 0) + '건 수록</p>';
    }

    h += '<div class="dt-nav" role="navigation" aria-label="이전·다음 조문"><div class="dt-nav-in">' +
      (prev
        ? '<button type="button" class="dtnav-btn prev" data-doc="' + esc(prev.key) + '"><span class="dn-dir">‹ 이전</span><span class="dn-no">' + esc(docNoText(prev)) + '</span><span class="dn-t">' + esc(prev.a.title || '') + '</span></button>'
        : '<button type="button" class="dtnav-btn prev" disabled><span class="dn-dir">‹ 이전</span><span class="dn-t">첫 조문</span></button>') +
      (next
        ? '<button type="button" class="dtnav-btn next" data-doc="' + esc(next.key) + '"><span class="dn-dir">다음 ›</span><span class="dn-no">' + esc(docNoText(next)) + '</span><span class="dn-t">' + esc(next.a.title || '') + '</span></button>'
        : '<button type="button" class="dtnav-btn next" disabled><span class="dn-dir">다음 ›</span><span class="dn-t">마지막 조문</span></button>') +
      '</div></div><div class="dt-endspace" aria-hidden="true"></div>';

    D.getElementById('detailBody').innerHTML = h;
    S.markIdx = -1;
    var bar = D.getElementById('dtQbar');
    if (bar) {
      var mk = D.querySelectorAll('#detailBody .dt mark');
      if (mk.length) { bar.hidden = false; var qc = D.getElementById('dtQCount'); if (qc) qc.textContent = String(mk.length); }
      else bar.hidden = true;
    }
    D.title = docNoText(it) + ' ' + (a.title || '') + ' · 서금사5구역 법전';
    S.detailLabel = docLabel(it) + (a.title ? ' · ' + a.title : '');
    syncTopDoc();
  }
  function syncTopDoc() {
    var bd = D.getElementById('brandDoc'), bt = D.querySelector('.brand-tx'), bb = D.querySelector('.brand'), tb = D.getElementById('topbar');
    if (!bd || !bt) return;
    var on = !!(S.detail && BY[S.detail] && (W.scrollY || 0) > 120);
    if (on) {
      if (bd.textContent !== S.detailLabel) bd.textContent = S.detailLabel;
      bd.hidden = false; bt.hidden = true;
      if (tb) tb.classList.add('doc-mode');
      if (bb) bb.setAttribute('aria-label', S.detailLabel);
    } else {
      bd.hidden = true; bt.hidden = false;
      if (tb) tb.classList.remove('doc-mode');
      if (bb) bb.setAttribute('aria-label', '서금사5구역 법전');
    }
  }

  function updateDetailBmBtn() {
    var b = D.getElementById('dtBmBtn');
    if (!b) return;
    var on = S.bm.indexOf(b.getAttribute('data-bm-toggle')) !== -1;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    var st = b.querySelector('.st'), lb = b.querySelector('.lb');
    if (st) st.textContent = on ? '★' : '☆';
    if (lb) lb.textContent = on ? '저장됨' : '북마크';
  }
  function articleUrl(key) { return location.origin + location.pathname + '?doc=' + encodeURIComponent(key); }
  function crossUrl(key) { return location.origin + location.pathname + '?cross=' + encodeURIComponent(key); }
  function chkUrl(id) { return location.origin + location.pathname + '?chk=' + encodeURIComponent(id); }
  function copyArticleText(key) {
    var it = BY[key];
    if (!it) return;
    var a = it.a;
    var txt = docLabel(it) + (a.title ? ' ' + a.title : '') + '\n' + (a.text || '') +
      '\n\n— 서금사5구역 법전 · ' + docLabel(it) + ' (' + articleUrl(key) + ')';
    copyText(txt).then(function (ok) { toast(ok ? '원문을 복사했어요' : '복사하지 못했어요'); });
  }
  function copyDocLink(key) {
    copyText(articleUrl(key)).then(function (ok) { toast(ok ? '조문 링크를 복사했어요' : '링크를 복사하지 못했어요'); });
  }
  function copyCrossSummary(key) {
    var pair = null;
    PAIRS.forEach(function (p) { if (p.ch.key === key) pair = p; });
    if (!pair) return;
    var info = CROSS_INFO[key] || {};
    var lines = ['[정관↔도정법 대조] ' + docLabel(pair.ch) + (pair.ch.a.title ? ' ' + pair.ch.a.title : '')];
    if (info.lead) lines.push('· 핵심 결론: ' + info.lead);
    if (info.chLine) lines.push('· 정관: ' + info.chLine);
    if (info.lawLine) lines.push('· 법령: ' + info.lawLine);
    if (info.verdict || info.diffLine) {
      lines.push('· 차이·쟁점: ' + (info.verdict ? '[' + info.verdict + '] ' : '') + (info.check ? info.check.title + ' — ' : '') + (info.diffLine || ''));
    }
    lines.push('— 서금사5구역 법전 · ' + crossUrl(key));
    copyText(lines.join('\n')).then(function (ok) { toast(ok ? '카톡용 요약을 복사했어요' : '복사하지 못했어요'); });
  }
  function copyCrossLink(key) {
    copyText(crossUrl(key)).then(function (ok) { toast(ok ? '대조 카드 링크를 복사했어요' : '링크를 복사하지 못했어요'); });
  }
  function copyCheckSummary(id) {
    var c = CHECK_BY_ID[id];
    if (!c) return;
    var refs = [];
    (c.charter || []).forEach(function (no) { refs.push('조합 정관 제' + no + '조'); });
    (c.law || []).forEach(function (no) { refs.push('도정법 ' + no); });
    var lines = ['【실무 적법 체크】 ' + (c.title || ''), '판정: ' + (c.verdict || '')];
    if (c.summary) lines.push(String(c.summary).trim());
    if (refs.length) lines.push('근거: ' + refs.slice(0, 6).join(' · ') + (refs.length > 6 ? ' 외 ' + (refs.length - 6) : ''));
    lines.push('— 서금사5구역 법전 · ' + chkUrl(id));
    copyText(lines.join('\n')).then(function (ok) { toast(ok ? '요약을 복사했어요' : '복사하지 못했어요'); });
  }
  function copyCheckLink(id) {
    copyText(chkUrl(id)).then(function (ok) { toast(ok ? '체크 카드 링크를 복사했어요' : '링크를 복사하지 못했어요'); });
  }

  /* ── 화면 전환/라우팅 ─────────────────────────── */
  function docTab(key) { return (BY[key] && BY[key].p === 'c') ? 'charter' : 'laws'; }

  function showView(name) {
    ['home', 'charter', 'laws', 'checks', 'detail'].forEach(function (n) {
      var v = D.getElementById('view-' + n);
      if (v) v.hidden = (n !== name);
    });
    syncTopDoc();
  }
  function updateDock(tab) {
    Array.prototype.forEach.call(D.querySelectorAll('.dbtn'), function (b) {
      b.setAttribute('aria-selected', b.getAttribute('data-tab') === tab ? 'true' : 'false');
    });
  }
  function renderTab(tab) {
    if (tab === 'home') renderHomeBody();
    else if (tab === 'charter') renderCharter();
    else if (tab === 'laws') renderLaws();
    else if (tab === 'checks') renderChecks();
  }
  function normalizeDoc(raw) {
    if (!raw) return '';
    var m = String(raw).trim().match(/^([cldoCLDO])[\s._-]*(.+)$/);
    if (!m) return '';
    return m[1].toLowerCase() + numToken(m[2]);
  }

  /* 히스토리 상태: 의미 있는 화면 이동마다 pushState, 뒤로가기(popstate) 시 복원 */
  function snapshot(extra) {
    function onIds(map) { var out = []; for (var k in map) if (map[k]) out.push(k); return out; }
    var st = {
      sg5Law: 1,
      tab: S.tab,
      q: S.q || '',
      topicTag: S.homeTag || null,
      homeSub: S.homeSub || null,
      searchType: S.searchType || 'all',
      searchArtLimit: (S.searchLimits && S.searchLimits.art) || 20,
      searchChkLimit: (S.searchLimits && S.searchLimits.chk) || 20,
      searchCrossLimit: (S.searchLimits && S.searchLimits.cross) || 20,
      searchFaqLimit: (S.searchLimits && S.searchLimits.faq) || 20,
      faqCat: S.faqCat || '전체',
      faqQ: S.faqQ || '',
      charterChap: S.charter.chapter,
      charterTag: S.charter.tag,
      lawCat: S.laws.cat,
      lawTag: S.laws.tag,
      lawCh: S.laws.ch,
      checkMode: S.checks.seg,
      checkTag: S.checks.tag,
      checkCat: S.checks.cat,
      checkVerdict: S.checks.verdict || '전체',
      checkOpen: onIds(S.checks.openChk || {}),
      crossOpen: onIds(S.checks.openCross || {}),
      crossMore: onIds(S.checks.crossMore || {}),
      detailQuery: S.detailQuery || '',
      doc: S.detail || null,
      scrollY: W.scrollY || 0
    };
    if (extra) for (var k in extra) st[k] = extra[k];
    return st;
  }
  function stateUrl(doc) {
    return doc ? ('?doc=' + encodeURIComponent(doc)) : (location.pathname + location.hash);
  }
  function stateKey(st) {
    if (!st || !st.sg5Law) return '';
    var c = {}, k;
    for (k in st) if (k !== 'scrollY' && k !== 'focusCheck' && k !== 'focusCross' && Object.prototype.hasOwnProperty.call(st, k)) c[k] = st[k];
    return JSON.stringify(c);
  }
  function captureScroll() {
    try {
      var cur = history.state;
      if (cur && cur.sg5Law) {
        cur.scrollY = W.scrollY || 0;
        history.replaceState(cur, '', location.href);
      }
    } catch (e) {}
  }
  function pushHistory(extra) {
    var st = snapshot(extra);
    try {
      if (stateKey(st) === stateKey(history.state)) return;
      history.pushState(st, '', stateUrl(st.doc));
    } catch (e) {}
  }
  function replaceHistory(extra) {
    var st = snapshot(extra);
    try { history.replaceState(st, '', stateUrl(st.doc)); } catch (e) {}
  }

  function applyState(st) {
    if (st && st.sg5Law) {
      S.q = st.q || '';
      S.homeTag = st.topicTag || null;
      S.homeSub = st.homeSub || null;
      S.charter.chapter = st.charterChap || '전체';
      S.charter.tag = st.charterTag || '전체';
      S.laws.cat = st.lawCat || 'all';
      S.laws.tag = st.lawTag || '전체';
      S.laws.ch = st.lawCh || '전체';
      S.checks.seg = st.checkMode || 'cross';
      S.checks.tag = st.checkTag || '전체';
      S.checks.cat = st.checkCat || '전체';
      S.checks.verdict = st.checkVerdict || '전체';
      S.checks.openChk = {}; arr(st.checkOpen).forEach(function (id) { S.checks.openChk[id] = 1; });
      S.checks.openCross = {}; arr(st.crossOpen).forEach(function (k) { S.checks.openCross[k] = 1; });
      S.checks.crossMore = {}; arr(st.crossMore).forEach(function (k) { S.checks.crossMore[k] = 1; });
      S.searchType = st.searchType || 'all';
      S.searchLimits = { art: st.searchArtLimit || 20, chk: st.searchChkLimit || 20, cross: st.searchCrossLimit || 20, faq: st.searchFaqLimit || 20 };
      S.faqCat = st.faqCat || '전체';
      S.faqQ = st.faqQ || '';
      S.detailQuery = st.detailQuery || '';
      S.tab = st.tab || 'home';
      S.detail = (st.doc && BY[st.doc]) ? st.doc : null;
    } else {
      // 상태 없는 엔트리: URL의 doc·chk·cross로 폴백
      var sp = new URLSearchParams(location.search);
      var key = normalizeDoc(sp.get('doc'));
      var chkRaw = sp.get('chk');
      var crossKey = normalizeDoc(sp.get('cross'));
      S.checks.openChk = {}; S.checks.openCross = {}; S.checks.crossMore = {};
      S.checks.verdict = '전체';
      S.searchType = 'all'; S.searchLimits = { art: 20, chk: 20, cross: 20, faq: 20 };
      S.detailQuery = '';
      S.faqCat = '전체'; S.faqQ = '';
      if (key && BY[key]) {
        var p = BY[key].p;
        S.tab = p === 'c' ? 'charter' : 'laws';
        if (p !== 'c') { S.laws.cat = p; S.laws.ch = '전체'; S.laws.tag = '전체'; }
        S.detail = key; S.q = ''; S.homeTag = null; S.homeSub = null;
      } else if (chkRaw && CHECK_BY_ID[chkRaw]) {
        S.detail = null; S.q = ''; S.homeTag = null; S.homeSub = null; S.tab = 'checks';
        S.checks.seg = 'check'; S.checks.cat = '전체'; S.checks.tag = '전체'; S.checks.openChk[chkRaw] = 1;
      } else if (crossKey && CROSS_INFO[crossKey]) {
        S.detail = null; S.q = ''; S.homeTag = null; S.homeSub = null; S.tab = 'checks';
        S.checks.seg = 'cross'; S.checks.cat = '전체'; S.checks.tag = '전체'; S.checks.openCross[crossKey] = 1;
      } else {
        S.detail = null; S.q = ''; S.homeTag = null; S.homeSub = null; S.tab = 'home';
      }
    }
    var qEl = D.getElementById('q');
    if (qEl && qEl.value !== S.q) qEl.value = S.q;
    syncClear();
    if (S.detail) {
      renderDetail(S.detail);
      showView('detail');
      updateDock(docTab(S.detail));
    } else {
      if (S.tab === 'detail' || !S.tab) S.tab = 'home';
      renderTab(S.tab);
      showView(S.tab);
      updateDock(S.tab);
      D.title = APP_TITLE;
    }
    if (st && st.focusCheck) {
      var el = D.getElementById('chk-' + st.focusCheck);
      if (el) {
        el.classList.add('open');
        el.scrollIntoView({ block: 'start' });
        el.classList.add('flash');
        setTimeout(function () { el.classList.remove('flash'); }, 1600);
      } else W.scrollTo(0, 0);
    } else if (st && st.focusCross) {
      var cel = D.querySelector('#checksBody .cross[data-pair="' + st.focusCross + '"]');
      if (cel) {
        cel.classList.add('open');
        cel.scrollIntoView({ block: 'start' });
        cel.classList.add('flash');
        setTimeout(function () { cel.classList.remove('flash'); }, 1600);
      } else W.scrollTo(0, 0);
    } else {
      W.scrollTo(0, (st && st.scrollY) || 0);
    }
    syncTopDoc();
  }

  function refreshChrome(tab) {
    showView(tab);
    updateDock(tab);
    if (tab !== 'detail') D.title = APP_TITLE;
  }

  function openDetail(key, push) {
    var it = BY[key];
    if (!it) { toast('조문을 찾을 수 없어요'); return; }
    if (S.detail === key) return;
    captureScroll();
    var fromSearch = !S.detail && S.tab === 'home' && !S.homeTag && !S.homeSub && String(S.q || '').trim();
    if (fromSearch) { S.detailQuery = String(S.q).trim(); addRecentQ(S.detailQuery); }
    else if (!S.detail) S.detailQuery = '';
    if (!S.detail) S.scroll[S.tab] = W.scrollY;
    S.detail = key;
    renderDetail(key);
    showView('detail');
    updateDock(docTab(key));
    W.scrollTo(0, 0);
    syncTopDoc();
    if (push !== false) pushHistory({ scrollY: 0 });
  }
  function closeDetail() {
    if (!S.detail) return;
    var cur = history.state;
    if (cur && cur.sg5Law && cur.doc) { history.back(); return; }
    S.detail = null;
    S.detailQuery = '';
    if (S.tab === 'detail' || !S.tab) S.tab = 'home';
    renderTab(S.tab);
    refreshChrome(S.tab);
    W.scrollTo(0, S.scroll[S.tab] || 0);
    syncTopDoc();
  }
  function onPopState(ev) {
    if (!DATA) return;
    applyState(ev.state);
  }
  function switchTab(tab) {
    var wasDetail = !!S.detail;
    /* 하단 도크 '법령·조례' 직접 클릭 → 법령 구분을 전체로 되돌려 통합 목록 표시 */
    var resetLaws = (tab === 'laws');
    if (S.tab === tab && !wasDetail) {
      if (resetLaws && (S.laws.cat !== 'all' || S.laws.tag !== '전체' || S.laws.ch !== '전체')) {
        captureScroll();
        S.laws.cat = 'all'; S.laws.tag = '전체'; S.laws.ch = '전체';
        renderLaws();
        W.scrollTo(0, 0);
        pushHistory();
        return;
      }
      W.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    captureScroll();
    if (wasDetail) { S.detail = null; S.detailQuery = ''; }
    else S.scroll[S.tab] = W.scrollY;
    S.tab = tab;
    if (resetLaws) { S.laws.cat = 'all'; S.laws.tag = '전체'; S.laws.ch = '전체'; }
    renderTab(tab);
    refreshChrome(tab);
    W.scrollTo(0, resetLaws ? 0 : (S.scroll[tab] || 0));
    pushHistory();
  }
  function openHomeLaw(kind) {
    captureScroll();
    if (kind === 'c') {
      if (S.detail) S.detail = null;
      S.tab = 'charter';
      renderTab('charter');
      refreshChrome('charter');
      W.scrollTo(0, 0);
      pushHistory();
      return;
    }
    if (S.detail) S.detail = null;
    S.laws.cat = (kind === 'l' || kind === 'd' || kind === 'o') ? kind : 'all';
    S.laws.tag = '전체'; S.laws.ch = '전체';
    S.tab = 'laws';
    renderTab('laws');
    refreshChrome('laws');
    W.scrollTo(0, 0);
    pushHistory();
  }
  function gotoCheck(id) {
    if (!CHECK_BY_ID[id]) return;
    captureScroll();
    if (S.detail) { S.detail = null; S.detailQuery = ''; }
    S.checks.seg = 'check';
    S.checks.cat = '전체';
    S.checks.tag = '전체';
    S.checks.verdict = '전체';
    S.checks.openChk[id] = 1;
    S.tab = 'checks';
    renderTab('checks');
    refreshChrome('checks');
    W.scrollTo(0, 0);
    pushHistory({ scrollY: 0, focusCheck: id });
    setTimeout(function () {
      var el = D.getElementById('chk-' + id);
      if (el) {
        el.classList.add('open');
        el.scrollIntoView({ block: 'start' });
        el.classList.add('flash');
        setTimeout(function () { el.classList.remove('flash'); }, 1600);
      }
    }, 40);
  }

  function toggleAllFold(kind, btn) {
    var sel = kind === 'chk' ? '.chk' : '.cross';
    var cards = D.querySelectorAll('#checksBody ' + sel);
    if (!cards.length) return;
    var anyClosed = Array.prototype.some.call(cards, function (c) { return !c.classList.contains('open'); });
    Array.prototype.forEach.call(cards, function (c) {
      var id = c.getAttribute(kind === 'chk' ? 'data-chk' : 'data-pair');
      if (kind === 'chk') S.checks.openChk[id] = anyClosed; else S.checks.openCross[id] = anyClosed;
      c.classList.toggle('open', anyClosed);
      var hb = c.querySelector(kind === 'chk' ? '.chk-head' : '.cross-head-btn');
      if (hb) hb.setAttribute('aria-expanded', anyClosed ? 'true' : 'false');
    });
    if (btn) {
      btn.textContent = anyClosed ? '전체 접기' : '전체 펼치기';
      btn.setAttribute('aria-pressed', anyClosed ? 'true' : 'false');
    }
    replaceHistory();
  }

  /* ── 조문 바로가기 목차 시트 ──────────────────── */
  var jumpLastFocus = null;
  function jumpTitle(kind) { return kind === 'c' ? '조합정관' : kind === 'l' ? '도정법' : kind === 'd' ? '시행령' : '부산 조례'; }
  function jumpSheetHtml(kind) {
    var pool = kind === 'c' ? CH_LIST : kind === 'l' ? LAW_LIST : kind === 'd' ? DEC_LIST : ORD_LIST;
    var grab = '<div class="sheet-grab" aria-hidden="true"></div>';
    var close = '<button type="button" class="sheet-close" data-jump-close aria-label="닫기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 6.6l10.8 10.8M17.4 6.6L6.6 17.4"/></svg></button>';
    var h = grab + '<div class="sheet-head"><h2 id="jumpSheetTitle">조문 바로가기 · ' + jumpTitle(kind) + '</h2>' + close + '</div>' +
      '<p class="sheet-lead">' + pool.length + '조 · ' + ((kind === 'c' || kind === 'o') ? '장 목록이나 조 번호' : '번호 구간이나 조 번호') + '로 바로 이동하세요.</p>';
    if (kind === 'c' || kind === 'o') {
      var chapters = kind === 'c' ? CH_CHAPTERS : ORD_CHAPTERS;
      h += '<div class="jump-sec">장 목록</div><div class="jump-list">';
      chapters.forEach(function (c) {
        var n = pool.filter(function (it) { return it.a.chapter === c; }).length;
        h += '<button type="button" class="jump-item" data-jump-ch="' + esc(c) + '" data-jump-kind="' + kind + '"><span>' + esc(c) + '</span><span class="jn">' + n + '조 ›</span></button>';
      });
      h += '</div>';
    } else {
      h += '<div class="jump-sec">번호 구간</div><div class="jump-ranges">';
      var max = 0;
      pool.forEach(function (it) { var m = String(it.t).match(/^(\d+)/); if (m && +m[1] > max) max = +m[1]; });
      for (var s = 1; s <= max; s += 10) {
        var e = Math.min(max, s + 9);
        var target = null;
        for (var i = 0; i < pool.length; i++) {
          var mm = String(pool[i].t).match(/^(\d+)/);
          if (mm && +mm[1] >= s && +mm[1] <= e) { target = pool[i]; break; }
        }
        if (!target) continue;
        h += '<button type="button" class="jump-range" data-jump-doc="' + esc(target.key) + '">' + s + '–' + e + '</button>';
      }
      h += '</div>';
    }
    h += '<div class="jump-sec">조문 번호로 바로 이동</div>' +
      '<div class="jump-go"><input type="text" class="jump-input" id="jumpNo" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="번호 (예: 45 또는 45의2)" aria-label="조문 번호"><button type="button" class="jump-go-btn" data-jump-no data-jump-kind="' + kind + '">이동</button></div>';
    return h;
  }
  function openJumpSheet(kind) {
    if (kind !== 'c' && kind !== 'l' && kind !== 'd' && kind !== 'o') return;
    var el = D.getElementById('jumpSheet');
    if (!el) return;
    jumpLastFocus = D.activeElement;
    var dlg = el.querySelector('.sheet');
    if (!dlg) return;
    dlg.innerHTML = jumpSheetHtml(kind);
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('open');
    D.documentElement.classList.add('sheet-open');
    try { dlg.focus({ preventScroll: true }); } catch (e) {}
    var inp = D.getElementById('jumpNo');
    if (inp) inp.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); jumpByInput(kind); }
    });
  }
  function closeJumpSheet() {
    var el = D.getElementById('jumpSheet');
    if (!el || el.hidden) return;
    el.classList.remove('open');
    var ins = D.getElementById('installSheet');
    if (!ins || ins.hidden) D.documentElement.classList.remove('sheet-open');
    setTimeout(function () { if (!el.classList.contains('open')) el.hidden = true; }, 260);
    var lf = jumpLastFocus;
    jumpLastFocus = null;
    if (lf && lf.focus && D.contains(lf)) { try { lf.focus({ preventScroll: true }); } catch (e) {} }
  }
  function parseJumpNo(raw) {
    var s = String(raw || '').replace(/\s+/g, '').replace(/^제/, '').replace(/^(\d+)조의(\d+)$/, '$1의$2').replace(/조$/, '');
    var m = s.match(/^(\d+)(?:의(\d+))?$/);
    if (!m) return '';
    return m[2] ? (m[1] + '의' + m[2]) : m[1];
  }
  function jumpByInput(kind) {
    var inp = D.getElementById('jumpNo');
    var tok = parseJumpNo(inp ? inp.value : '');
    if (!tok) { toast('조 번호를 숫자로 입력해 주세요 (예: 45)'); return; }
    var key = kind + tok;
    if (!BY[key]) { toast(jumpTitle(kind) + '에 제' + tok + '조는 없어요'); return; }
    doJumpDoc(key);
  }
  function scrollToInBody(hostId, selector, filterFn, offset) {
    var host = D.getElementById(hostId);
    if (!host) return;
    var els = Array.prototype.slice.call(host.querySelectorAll(selector));
    var el = filterFn ? els.filter(filterFn)[0] : els[0];
    if (!el) return;
    var y = el.getBoundingClientRect().top + (W.scrollY || 0) - (offset || 124);
    W.scrollTo(0, Math.max(0, y));
    el.classList.add('hit');
    setTimeout(function () { el.classList.remove('hit'); }, 1400);
  }
  function doJumpDoc(key) {
    var it = BY[key];
    if (!it) { toast('해당 조문이 없어요'); return; }
    closeJumpSheet();
    var p = it.p;
    if (p === 'c') {
      S.tab = 'charter'; S.detail = null; S.detailQuery = '';
      S.charter.chapter = '전체'; S.charter.tag = '전체';
      if (it.a.chapter) S.charter.closedCh[it.a.chapter] = false;
      renderCharter(); refreshChrome('charter'); pushHistory();
    } else {
      S.tab = 'laws'; S.detail = null; S.detailQuery = '';
      S.laws.cat = p; S.laws.tag = '전체'; S.laws.ch = '전체';
      if (p === 'o' && it.a.chapter) S.laws.ordClosed[it.a.chapter] = false;
      renderLaws(); refreshChrome('laws'); pushHistory();
    }
    setTimeout(function () {
      scrollToInBody(p === 'c' ? 'charterBody' : 'lawsBody', '[data-doc]', function (x) { return x.getAttribute('data-doc') === key; }, 124);
    }, 40);
  }
  function doJumpChapter(kind, chLabel) {
    closeJumpSheet();
    if (kind === 'c') {
      S.tab = 'charter'; S.detail = null; S.detailQuery = '';
      S.charter.chapter = '전체'; S.charter.tag = '전체'; S.charter.closedCh[chLabel] = false;
      renderCharter(); refreshChrome('charter'); pushHistory();
      setTimeout(function () {
        scrollToInBody('charterBody', '[data-fold-ch]', function (x) { return x.getAttribute('data-fold-ch') === chLabel; }, 122);
      }, 40);
    } else if (kind === 'o') {
      S.tab = 'laws'; S.detail = null; S.detailQuery = '';
      S.laws.cat = 'o'; S.laws.tag = '전체'; S.laws.ch = '전체'; S.laws.ordClosed[chLabel] = false;
      renderLaws(); refreshChrome('laws'); pushHistory();
      setTimeout(function () {
        scrollToInBody('lawsBody', '[data-fold-ord]', function (x) { return x.getAttribute('data-fold-ord') === chLabel; }, 122);
      }, 40);
    }
  }

  /* ── 헤더 동작 ────────────────────────────────── */
  /* 공유 주소: 조문 딥링크(?doc=...) 등 쿼리가 있으면 그 쿼리를 유지하고,
     쿼리 없는 기본 홈 주소면 ?v=525 를 붙여 카톡 OG 캐시를 새로 타게 한다 */
  var SHARE_VER = '525';
  function shareUrl() {
    var base = location.origin + location.pathname;
    var sp = new URLSearchParams(location.search);
    if (sp.get('doc') || sp.get('chk') || sp.get('cross')) return base + location.search + (location.hash || '');
    return base + '?v=' + SHARE_VER;
  }
  function shareApp() {
    var url = shareUrl();
    if (navigator.share) {
      navigator.share({ title: '서금사5구역 법전', text: '서금사5구역 정관·도정법·시행령·부산 조례 법전', url: url }).catch(function () {});
    } else {
      copyText(url).then(function (ok) { toast(ok ? '앱 주소를 복사했어요' : '주소를 복사하지 못했어요'); });
    }
  }
  function clearSearch() {
    var q = D.getElementById('q');
    if (q) q.value = '';
    S.q = ''; S.homeTag = null; S.homeSub = null;
    S.searchType = 'all'; S.searchLimits = { art: 20, chk: 20, cross: 20, faq: 20 }; S.detailQuery = '';
    syncClear();
    renderHomeBody();
    replaceHistory({ scrollY: 0, doc: null });
    if (q) q.focus();
  }
  function syncClear() {
    var q = D.getElementById('q'), c = D.getElementById('qClear');
    if (q && c) c.hidden = !q.value;
  }
  function applySearchValue(val) {
    var q = D.getElementById('q');
    var prevQ = String(S.q || '').trim();
    var nextQ = String(val || '').trim();
    var moving = !!S.detail || S.tab !== 'home' || S.homeTag || S.homeSub;
    if (moving) captureScroll();
    var enterSearch = moving || (!prevQ && !!nextQ);
    S.q = val;
    S.homeTag = null; S.homeSub = null;
    S.searchType = 'all'; S.searchLimits = { art: 20, chk: 20, cross: 20, faq: 20 };
    S.detailQuery = '';
    syncClear();
    if (S.detail) S.detail = null;
    if (S.tab !== 'home') { S.tab = 'home'; showView('home'); updateDock('home'); }
    renderHomeBody();
    D.title = APP_TITLE;
    W.scrollTo(0, 0);
    if (enterSearch) pushHistory({ scrollY: 0, doc: null });
    else replaceHistory({ scrollY: 0, doc: null });
  }
  function setQueryAndSearch(w) {
    w = String(w == null ? '' : w);
    var el = D.getElementById('q');
    if (el) el.value = w;
    applySearchValue(w);
    addRecentQ(w);
  }
  function bindSearch() {
    var q = D.getElementById('q');
    if (!q) return;
    q.addEventListener('input', function () { applySearchValue(q.value); });
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var v = String(q.value || '').trim();
        if (v) addRecentQ(v);
      }
    });
    syncClear();
  }

  function updateSearchPlaceholder() {
    var q = D.getElementById('q');
    if (!q) return;
    var full = '정관·도정법·조례·쟁점 검색 (예: 해임, 제45조)';
    var short = '정관·도정법·조례 검색';
    q.setAttribute('placeholder', ((W.innerWidth || 390) >= 420) ? full : short);
  }
  function bindGlobal() {
    D.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var el;
      var js = D.getElementById('jumpSheet');
      if (js && t === js) { closeJumpSheet(); return; }
      if ((el = t.closest('[data-jump-open]'))) { openJumpSheet(el.getAttribute('data-jump-open')); return; }
      if ((el = t.closest('[data-jump-close]'))) { closeJumpSheet(); return; }
      if ((el = t.closest('[data-jump-ch]'))) { doJumpChapter(el.getAttribute('data-jump-kind'), el.getAttribute('data-jump-ch')); return; }
      if ((el = t.closest('[data-jump-doc]'))) { doJumpDoc(el.getAttribute('data-jump-doc')); return; }
      if ((el = t.closest('[data-jump-no]'))) { jumpByInput(el.getAttribute('data-jump-kind')); return; }
      if ((el = t.closest('[data-fold-ch]'))) {
        var fch = el.getAttribute('data-fold-ch');
        S.charter.closedCh[fch] = !S.charter.closedCh[fch];
        var fsy = W.scrollY; renderCharter(); W.scrollTo(0, fsy); return;
      }
      if ((el = t.closest('[data-fold-ord]'))) {
        var foc = el.getAttribute('data-fold-ord');
        S.laws.ordClosed[foc] = !S.laws.ordClosed[foc];
        var osy = W.scrollY; renderLaws(); W.scrollTo(0, osy); return;
      }
      if ((el = t.closest('[data-chk-toggle]'))) {
        var ctid = el.getAttribute('data-chk-toggle');
        var con = !S.checks.openChk[ctid];
        S.checks.openChk[ctid] = con;
        var ccard = el.closest('.chk');
        if (ccard) ccard.classList.toggle('open', !!con);
        el.setAttribute('aria-expanded', con ? 'true' : 'false');
        replaceHistory();
        return;
      }
      if ((el = t.closest('[data-cross-toggle]'))) {
        var xk = el.getAttribute('data-cross-toggle');
        var xon = !S.checks.openCross[xk];
        S.checks.openCross[xk] = xon;
        var xcard = el.closest('.cross');
        if (xcard) xcard.classList.toggle('open', !!xon);
        el.setAttribute('aria-expanded', xon ? 'true' : 'false');
        replaceHistory();
        return;
      }
      if ((el = t.closest('[data-cross-more]'))) {
        var mk = el.getAttribute('data-cross-more');
        S.checks.crossMore[mk] = 1;
        var msy = W.scrollY;
        if (S.tab === 'checks') renderChecks(); else renderHomeBody();
        W.scrollTo(0, msy);
        replaceHistory();
        return;
      }
      if ((el = t.closest('[data-chk-all]'))) { toggleAllFold('chk', el); return; }
      if ((el = t.closest('[data-cross-all]'))) { toggleAllFold('cross', el); return; }
      if ((el = t.closest('[data-chk-verdict]'))) {
        S.checks.verdict = el.getAttribute('data-chk-verdict');
        renderChecks();
        replaceHistory();
        return;
      }
      if ((el = t.closest('[data-search-type]'))) {
        S.searchType = el.getAttribute('data-search-type');
        renderHomeBody();
        replaceHistory();
        return;
      }
      if ((el = t.closest('[data-search-more]'))) {
        var mty = el.getAttribute('data-search-more');
        if (!S.searchLimits) S.searchLimits = { art: 20, chk: 20, cross: 20, faq: 20 };
        S.searchLimits[mty] = (S.searchLimits[mty] || 20) + 20;
        var ssy = W.scrollY;
        renderHomeBody();
        W.scrollTo(0, ssy);
        replaceHistory();
        return;
      }
      if ((el = t.closest('[data-mark-next]'))) {
        var mks = D.querySelectorAll('#detailBody .dt mark');
        if (!mks.length) return;
        S.markIdx = (S.markIdx + 1) % mks.length;
        Array.prototype.forEach.call(mks, function (m) { m.classList.remove('mark-cur'); });
        var mcur = mks[S.markIdx];
        mcur.classList.add('mark-cur');
        try { mcur.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e2) { mcur.scrollIntoView(); }
        var qc = D.getElementById('dtQCount');
        if (qc) qc.textContent = (S.markIdx + 1) + '/' + mks.length;
        return;
      }
      if ((el = t.closest('[data-scroll-to]'))) {
        var sid = el.getAttribute('data-scroll-to');
        var starget = D.getElementById(sid);
        if (starget) {
          var sty = starget.getBoundingClientRect().top + (W.scrollY || 0) - 70;
          try { W.scrollTo({ top: Math.max(0, sty), behavior: 'smooth' }); } catch (e3) { W.scrollTo(0, Math.max(0, sty)); }
        }
        return;
      }
      if ((el = t.closest('[data-hdr-fs]'))) { cycleFs(); return; }
      if ((el = t.closest('[data-hdr-theme]'))) { toggleTheme(); return; }
      if ((el = t.closest('[data-hdr-share]'))) { shareApp(); return; }
      if ((el = t.closest('[data-install]'))) { startInstall(); return; }
      if ((el = t.closest('[data-install-close]'))) { closeInstallSheet(); return; }
      if ((el = t.closest('[data-install-copy]'))) { copyInstallUrl(); return; }
      if ((el = t.closest('[data-install-browser]'))) { openInstallInBrowser(); return; }
      var sheetEl = D.getElementById('installSheet');
      if (sheetEl && t === sheetEl) { closeInstallSheet(); return; }
      if ((el = t.closest('[data-qclear]'))) { clearSearch(); return; }
      if ((el = t.closest('[data-retry]'))) { W.location.reload(); return; }
      if ((el = t.closest('[data-qchip]'))) { setQueryAndSearch(el.getAttribute('data-qchip')); return; }
      if ((el = t.closest('[data-qdel]'))) { removeRecentQ(el.getAttribute('data-qdel')); renderHomeBody(); return; }
      if ((el = t.closest('[data-rq-clear-all]'))) { S.recentQ = []; saveRecentQ(); renderHomeBody(); return; }
      if ((el = t.closest('[data-bm-sort]'))) {
        S.bmSort = el.getAttribute('data-bm-sort') === 'law' ? 'law' : 'saved';
        saveBmSort();
        renderHomeBody();
        return;
      }
      if ((el = t.closest('[data-bm-clear]'))) { toggleBmClear(el); return; }
      if ((el = t.closest('[data-faq-cat-filter]'))) {
        S.faqCat = el.getAttribute('data-faq-cat-filter') || '전체';
        Array.prototype.forEach.call(D.querySelectorAll('[data-faq-cat-filter]'), function (b) {
          b.setAttribute('aria-pressed', b === el ? 'true' : 'false');
        });
        applyFaqFilter();
        replaceHistory();
        return;
      }
      if ((el = t.closest('[data-faqq-clear]'))) {
        var fqi = D.getElementById('faqQ');
        S.faqQ = '';
        if (fqi) { fqi.value = ''; fqi.focus(); }
        applyFaqFilter();
        return;
      }
      if ((el = t.closest('[data-bmc]'))) { toggleBm(el.getAttribute('data-bmc')); renderHomeBody(); return; }
      if ((el = t.closest('[data-doc]'))) { openDetail(el.getAttribute('data-doc'), true); return; }
      if ((el = t.closest('[data-faq-toggle]'))) {
        S.faqOpen = !S.faqOpen;
        renderHomeBody();
        var faqHead = D.querySelector('.faq-head');
        if (faqHead) {
          var ft = faqHead.getBoundingClientRect().top + (W.scrollY || 0) - 124;
          W.scrollTo(0, Math.max(0, ft));
        }
        return;
      }
      if ((el = t.closest('[data-check]'))) { gotoCheck(el.getAttribute('data-check')); return; }
      if ((el = t.closest('[data-tab]'))) { switchTab(el.getAttribute('data-tab')); return; }
      if ((el = t.closest('[data-home-law]'))) { openHomeLaw(el.getAttribute('data-home-law')); return; }
      if ((el = t.closest('[data-home-tag]'))) {
        var v = el.getAttribute('data-home-tag');
        captureScroll();
        S.homeTag = (S.homeTag === v ? null : v);
        S.homeSub = null;
        renderHomeBody();
        W.scrollTo(0, 0);
        pushHistory({ scrollY: 0 });
        return;
      }
      if ((el = t.closest('[data-home-sub]'))) {
        var sub = el.getAttribute('data-home-sub');
        captureScroll();
        S.homeSub = (sub === 'bm') ? 'bm' : null;
        S.homeTag = null;
        renderHomeBody();
        W.scrollTo(0, 0);
        pushHistory({ scrollY: 0 });
        return;
      }
      if ((el = t.closest('[data-chapter]'))) {
        captureScroll();
        S.charter.chapter = el.getAttribute('data-chapter');
        renderCharter();
        pushHistory();
        return;
      }
      if ((el = t.closest('[data-chap-tag]'))) {
        captureScroll();
        S.charter.tag = el.getAttribute('data-chap-tag');
        renderCharter();
        pushHistory();
        return;
      }
      if ((el = t.closest('[data-ordch]'))) {
        captureScroll();
        S.laws.ch = el.getAttribute('data-ordch');
        renderLaws();
        pushHistory();
        return;
      }
      if ((el = t.closest('[data-law-tag]'))) {
        captureScroll();
        S.laws.tag = el.getAttribute('data-law-tag');
        renderLaws();
        pushHistory();
        return;
      }
      if ((el = t.closest('[data-seg]'))) {
        captureScroll();
        S.checks.seg = el.getAttribute('data-seg');
        renderChecks();
        pushHistory();
        return;
      }
      if ((el = t.closest('[data-cross-tag]'))) {
        captureScroll();
        S.checks.tag = el.getAttribute('data-cross-tag');
        renderChecks();
        pushHistory();
        return;
      }
      if ((el = t.closest('[data-chk-cat]'))) {
        captureScroll();
        S.checks.cat = el.getAttribute('data-chk-cat');
        renderChecks();
        pushHistory();
        return;
      }
      if ((el = t.closest('[data-dt-back]'))) { closeDetail(); return; }
      if ((el = t.closest('[data-bm-toggle]'))) { toggleBm(el.getAttribute('data-bm-toggle')); updateDetailBmBtn(); return; }
      if ((el = t.closest('[data-copy-text]'))) { copyArticleText(el.getAttribute('data-copy-text')); return; }
      if ((el = t.closest('[data-copy-link]'))) { copyDocLink(el.getAttribute('data-copy-link')); return; }
      if ((el = t.closest('[data-copy-cross]'))) { copyCrossSummary(el.getAttribute('data-copy-cross')); return; }
      if ((el = t.closest('[data-copy-cross-link]'))) { copyCrossLink(el.getAttribute('data-copy-cross-link')); return; }
      if ((el = t.closest('[data-copy-chk]'))) { copyCheckSummary(el.getAttribute('data-copy-chk')); return; }
      if ((el = t.closest('[data-copy-chk-link]'))) { copyCheckLink(el.getAttribute('data-copy-chk-link')); return; }
    });
    D.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.id) return;
      if (t.id === 'faqQ') { S.faqQ = t.value; applyFaqFilter(); }
    });
    D.addEventListener('input', function (e) {
      var t = e.target;
      if (t && t.matches && t.matches('.bmemo-in')) setBmMemo(t.getAttribute('data-bmemo'), t.value);
    });
    D.addEventListener('change', function (e) {
      var t = e.target;
      if (t && t.matches && t.matches('.bmemo-in')) {
        setBmMemo(t.getAttribute('data-bmemo'), t.value);
        toast(t.value.trim() ? '메모를 저장했어요' : '메모를 지웠어요');
      }
    });
    var topTick = false;
    W.addEventListener('scroll', function () {
      if (topTick) return;
      topTick = true;
      W.requestAnimationFrame(function () { topTick = false; syncTopDoc(); });
    }, { passive: true });
    W.addEventListener('popstate', onPopState);
  }

  /* ── 시작 ─────────────────────────────────────── */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    try { navigator.serviceWorker.register('./sw.js').catch(function () {}); } catch (e) {}
  }

  function init() {
    try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}
    S.bm = getBm();
    S.bmMemo = getMemos();
    S.bmSort = getBmSort();
    S.recentQ = getRecentQ();
    S.recent = getRecent();
    S.fs = getFs();
    S.theme = D.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    var mc = D.querySelector('meta[name="theme-color"]');
    if (mc) mc.setAttribute('content', S.theme === 'dark' ? '#000000' : '#F2F2F7');
    updateThemeBtn();
    updateFsBtn();
    updateSearchPlaceholder();
    W.addEventListener('resize', updateSearchPlaceholder);
    bindSearch();
    bindInstall();
    bindGlobal();

    load().then(function () {
      S.recent = getRecent();
      var sp = new URLSearchParams(location.search);
      var raw = sp.get('doc');
      var key = normalizeDoc(raw);
      var chkRaw = sp.get('chk');
      var crossKey = normalizeDoc(sp.get('cross'));
      if (key && BY[key]) {
        var p = BY[key].p;
        // 목록(기본) 엔트리를 먼저 깔고 그 위에 상세 엔트리를 올린다 → 뒤로가기 시 목록
        S.detail = null;
        S.tab = p === 'c' ? 'charter' : 'laws';
        if (p !== 'c') { S.laws.cat = p; S.laws.ch = '전체'; S.laws.tag = '전체'; }
        var base = snapshot({ scrollY: 0, doc: null, focusCheck: undefined });
        delete base.focusCheck;
        try { history.replaceState(base, '', location.pathname + location.hash); } catch (e) {}
        S.detail = key;
        renderDetail(key);
        showView('detail');
        updateDock(docTab(key));
        W.scrollTo(0, 0);
        syncTopDoc();
        var dst = snapshot({ scrollY: 0 });
        delete dst.focusCheck;
        try { history.pushState(dst, '', stateUrl(key)); } catch (e) {}
      } else if (chkRaw && CHECK_BY_ID[chkRaw]) {
        S.detail = null; S.q = ''; S.homeTag = null; S.homeSub = null; S.tab = 'home';
        var baseC = snapshot({ scrollY: 0, doc: null });
        delete baseC.focusCheck;
        try { history.replaceState(baseC, '', location.pathname + location.hash); } catch (e) {}
        S.tab = 'checks'; S.checks.seg = 'check'; S.checks.cat = '전체'; S.checks.tag = '전체'; S.checks.verdict = '전체';
        S.checks.openChk = {}; S.checks.openChk[chkRaw] = 1;
        renderTab('checks');
        showView('checks');
        updateDock('checks');
        D.title = APP_TITLE;
        W.scrollTo(0, 0);
        var cst = snapshot({ scrollY: 0, doc: null, focusCheck: chkRaw });
        try { history.pushState(cst, '', '?chk=' + encodeURIComponent(chkRaw)); } catch (e) {}
        setTimeout(function () {
          var el = D.getElementById('chk-' + chkRaw);
          if (el) {
            el.scrollIntoView({ block: 'start' });
            el.classList.add('flash');
            setTimeout(function () { el.classList.remove('flash'); }, 1600);
          }
        }, 60);
      } else if (crossKey && CROSS_INFO[crossKey]) {
        S.detail = null; S.q = ''; S.homeTag = null; S.homeSub = null; S.tab = 'home';
        var baseX = snapshot({ scrollY: 0, doc: null });
        delete baseX.focusCheck;
        try { history.replaceState(baseX, '', location.pathname + location.hash); } catch (e) {}
        S.tab = 'checks'; S.checks.seg = 'cross'; S.checks.cat = '전체'; S.checks.tag = '전체'; S.checks.verdict = '전체';
        S.checks.openCross = {}; S.checks.openCross[crossKey] = 1;
        renderTab('checks');
        showView('checks');
        updateDock('checks');
        D.title = APP_TITLE;
        W.scrollTo(0, 0);
        var xst = snapshot({ scrollY: 0, doc: null, focusCross: crossKey });
        try { history.pushState(xst, '', '?cross=' + encodeURIComponent(crossKey)); } catch (e) {}
        setTimeout(function () {
          var el = D.querySelector('#checksBody .cross[data-pair="' + crossKey + '"]');
          if (el) {
            el.scrollIntoView({ block: 'start' });
            el.classList.add('flash');
            setTimeout(function () { el.classList.remove('flash'); }, 1600);
          }
        }, 60);
      } else if (!raw && !chkRaw && !crossKey && history.state && history.state.sg5Law && !history.state.doc) {
        // 같은 탭 새로고침: 직전 화면 상태 유지
        applyState(history.state);
      } else {
        S.detail = null;
        if (raw || chkRaw || crossKey) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} }
        S.tab = 'home';
        renderTab('home');
        showView('home');
        updateDock('home');
        D.title = APP_TITLE;
        W.scrollTo(0, 0);
        syncTopDoc();
        var homeSt = snapshot({ scrollY: 0, doc: null });
        delete homeSt.focusCheck;
        try { history.replaceState(homeSt, '', location.pathname + location.hash); } catch (e) {}
      }
      registerSW();
    }).catch(function () {
      renderHomeBody();
    });
  }

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init);
  else init();
})();
