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
  var REL_CH = {}, CHECK_BY_CH = {}, CHECK_BY_LAW = {}, PAIRS = [];
  var CH_CHAPTERS = [], ORD_CHAPTERS = [], TOPICS = [];

  var S = {
    tab: 'home', q: '', homeTag: null, homeSub: null,
    charter: { chapter: '전체', tag: '전체' },
    laws: { cat: 'all', tag: '전체', ch: '전체' },
    checks: { seg: 'cross', tag: '전체', cat: '전체' },
    detail: null,
    scroll: { home: 0, charter: 0, laws: 0, checks: 0 },
    bm: [], fs: 0, theme: 'light', installed: false, faqOpen: false
  };
  var toastTimer = null;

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
    var m = s.match(/^(\d+(?:의\d+)?)\s*조?$/);
    return m ? m[1] : s;
  }
  function prettyNo(t) { return '제' + t + '조'; }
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
  function linesHtml(text) {
    return parseLines(text).map(function (l) {
      if (!l.mk) return '<div class="ln lv' + l.lv + ' nomk"><span class="tx">' + esc(l.tx) + '</span></div>';
      return '<div class="ln lv' + l.lv + '"><span class="mk" aria-hidden="false">' + esc(l.mk) + '</span><span class="tx">' + esc(l.tx) + '</span></div>';
    }).join('');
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
  function checkCard(c, terms) {
    var v = VCLS[c.verdict] || c.state || 'warn';
    return '<article class="card chk" id="chk-' + esc(c.id) + '" data-chk="' + esc(c.id) + '">' +
      '<div class="chk-top"><h3>' + hl(c.title, terms) + '</h3><span class="vbadge v-' + v + '">' + esc(c.verdict || VLBL[c.state] || c.state) + '</span></div>' +
      '<p class="chk-q">' + hl(c.q, terms) + '</p>' +
      '<p class="chk-sum">' + hl(c.summary, terms) + '</p>' +
      blk('issues', '주요 쟁점', arr(c.issues), terms) +
      blk('probs', '예상 리스크', arr(c.problems), terms) +
      blk('acts', '실무 대응', arr(c.action), terms) +
      refsBlk(c) +
    '</article>';
  }
  function checkResCard(c, terms) {
    var v = VCLS[c.verdict] || c.state || 'warn';
    return '<button type="button" class="res-chk" data-check="' + esc(c.id) + '">' +
      '<span class="rc-top"><span class="badge b-chk">적법 체크</span><span class="vbadge v-' + v + '">' + esc(c.verdict || VLBL[c.state] || '') + '</span><span class="art-no">' + esc(c.cat || '') + '</span></span>' +
      '<span class="rc-title">' + hl(c.title, terms) + '</span>' +
      '<span class="rc-text">' + hl(c.q, terms) + '</span></button>';
  }
  function crossCard(pair, terms) {
    var ch = pair.ch, a = ch.a;
    var h = '<article class="card cross">' +
      '<div class="cross-head"><span class="k">조합 정관 제' + a.no + '조</span><span class="t">' + hl(a.title || '', terms) + '</span></div>' +
      '<div class="pair">' +
        '<div class="side"><div class="side-top"><span class="badge b-c">조합 정관</span><b>' + esc(docNoText(ch)) + '</b></div>' +
          '<p>' + hl((a.text || '').replace(/\n/g, ' '), terms) + '</p>' +
          '<button type="button" class="side-btn" data-doc="' + esc(ch.key) + '">정관 전문 보기</button></div>';
    pair.rels.forEach(function (l) {
      h += '<div class="side"><div class="side-top"><span class="badge ' + TM[l.p].badge + '">' + esc(TM[l.p].label) + '</span><b>' + esc(docNoText(l)) + ' ' + hl(l.a.title || '', terms) + '</b></div>' +
        '<p>' + hl(l.a.summary || String(l.a.text || '').slice(0, 140), terms) + '</p>' +
        '<button type="button" class="side-btn" data-doc="' + esc(l.key) + '">' + esc(TM[l.p].label) + ' 전문 보기</button></div>';
    });
    return h + '</div></article>';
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
    return '<button type="button" class="qc-item"' + attr + docAttr + '>' +
      '<span class="qc-q" aria-hidden="true">Q</span><span class="qc-t">' + esc(f.q) + '</span>' +
      '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.8L15.4 12l-6.2 6.2"/></svg></button>';
  }
  var FAQ_CHEV_DOWN = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.8 9.2L12 15.4l6.2-6.2"/></svg>';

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

    h += '<div class="sec-title"><span>자주 찾는 주제</span></div><div class="chips-wrap">' +
      TOPICS.map(function (t) {
        return '<button type="button" class="chip" data-home-tag="' + esc(t) + '" aria-pressed="' + (S.homeTag === t ? 'true' : 'false') + '">' + esc(t) + '</button>';
      }).join('') + '</div>';

    h += '<div class="sec-title"><span>내 저장</span></div>' +
      '<button type="button" class="bmcard" data-home-sub="bm"><span class="bm-ic" aria-hidden="true">★</span><span class="bm-tx"><span class="bm-t">저장한 조문</span><span class="bm-s">' +
      (S.bm.length ? S.bm.length + '개 저장됨 · 눌러서 모아보기' : '조문을 열고 ☆ 북마크를 누르면 여기에 모여요') +
      '</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.8L15.4 12l-6.2 6.2"/></svg></button>';

    var faqs = faqItems();
    if (faqs.length) {
      var open = !!S.faqOpen;
      var shown = open ? faqs : faqs.slice(0, FAQ_PREVIEW);
      h += '<button type="button" class="faq-head" data-faq-toggle aria-expanded="' + (open ? 'true' : 'false') + '" aria-controls="faqList">' +
        '<span>자주 묻는 질문</span><span class="sec-sub">' + faqs.length + '개<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 5.8L15.4 12l-6.2 6.2"/></svg></span></button>' +
        '<div class="qc-list" id="faqList">' + shown.map(faqItemHtml).join('') +
        (open
          ? '<button type="button" class="qc-item qc-more" data-faq-toggle aria-expanded="true"><span class="qc-t">전체 접기</span>' + FAQ_CHEV_DOWN + '</button>'
          : '<button type="button" class="qc-item qc-more" data-faq-toggle aria-expanded="false"><span class="qc-t">전체 ' + faqs.length + '개 펼치기</span>' + FAQ_CHEV_DOWN + '</button>') +
        '</div>';
    }
    return h;
  }

  function bookmarksHtml() {
    var h = '<div class="vhead" style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
      '<div><h2>저장한 조문</h2><p>' + S.bm.length + '개 · 이 기기에 저장됨</p></div>' +
      '<button type="button" class="backbtn" data-home-sub="home"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.6 5.4L8 12l6.6 6.6"/></svg>홈으로</button></div>';
    var list = S.bm.filter(function (k) { return BY[k]; });
    if (!list.length) return h + '<div class="empty" style="margin-top:12px">아직 저장한 조문이 없어요.<br>조문을 열고 ☆ 북마크를 누르면 여기에 모여요.</div>';
    return h + '<div class="list" style="margin-top:12px">' + list.map(function (k) {
      return '<div class="bmrow">' + artCard(BY[k], null, true) +
        '<button type="button" class="bmrm" data-bmc="' + esc(k) + '" aria-label="' + esc(docLabel(BY[k]) + ' 저장 해제') + '">★<span>해제</span></button></div>';
    }).join('') + '</div>';
  }

  function topicHtml(tag) {
    var items = ALL_LIST.filter(function (it) { return (it.a.tags || []).indexOf(tag) !== -1; });
    var checks = (DATA.checks || []).filter(function (c) { return c.cat === tag; });
    var h = '<div class="vhead" style="display:flex;align-items:center;justify-content:space-between;gap:8px">' +
      '<div><h2>주제 · ' + esc(tag) + '</h2><p>조문 ' + items.length + '건 · 적법 체크 ' + checks.length + '건</p></div>' +
      '<button type="button" class="backbtn" data-home-tag="' + esc(tag) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.6 5.4L8 12l6.6 6.6"/></svg>주제 닫기</button></div>';
    h += '<div class="chips-wrap" style="margin-top:10px">' + TOPICS.map(function (t) {
      return '<button type="button" class="chip" data-home-tag="' + esc(t) + '" aria-pressed="' + (t === tag ? 'true' : 'false') + '">' + esc(t) + '</button>';
    }).join('') + '</div>';
    if (checks.length) {
      h += '<div class="sec-title"><span>적법 체크</span><span class="sec-sub">' + checks.length + '건</span></div><div class="list">' +
        checks.map(function (c) { return checkResCard(c, null); }).join('') + '</div>';
    }
    h += '<div class="sec-title"><span>조문</span><span class="sec-sub">' + items.length + '건</span></div>';
    h += items.length ? '<div class="list">' + items.map(function (it) { return artCard(it, null, true); }).join('') + '</div>' : '<div class="empty">이 주제에 해당하는 조문이 없어요.</div>';
    return h;
  }

  function searchHtml(q) {
    var terms = termsOf(q), ql = q.toLowerCase();
    var arts = [];
    ALL_LIST.forEach(function (it) {
      if (!matchAll(artHay(it), terms)) return;
      arts.push({ it: it, s: artScore(it, terms, ql) });
    });
    arts.sort(function (x, y) { return y.s - x.s || ORD_P[x.it.p] - ORD_P[y.it.p] || numVal(x.it) - numVal(y.it); });

    var checks = [];
    (DATA.checks || []).forEach(function (c) {
      var hay = ((c.title || '') + ' ' + (c.q || '') + ' ' + (c.summary || '') + ' ' + (c.cat || '') + ' ' + (c.verdict || '') + ' ' +
        arr(c.issues).join(' ') + ' ' + arr(c.problems).join(' ') + ' ' + arr(c.action).join(' ') + ' ' + arr(c.points).join(' ')).toLowerCase();
      if (matchAll(hay, terms)) checks.push(c);
    });
    var pairs = [];
    PAIRS.forEach(function (p) {
      var hay = artHay(p.ch) + ' ' + p.rels.map(function (l) { return artHay(l); }).join(' ');
      if (matchAll(hay, terms)) pairs.push(p);
    });

    var total = arts.length;
    var h = '<div class="count-line">‘<b>' + esc(q) + '</b>’ 검색 · 조문 <b>' + total + '</b>건' +
      (checks.length ? ' · 적법 체크 <b>' + checks.length + '</b>건' : '') +
      (pairs.length ? ' · 대조 <b>' + pairs.length + '</b>쌍' : '') + '</div>';

    if (!total && !checks.length && !pairs.length) {
      return h + '<div class="empty">‘' + esc(q) + '’에 대한 결과가 없어요.<br>다른 낱말이나 조 번호(예: 제45조)로 찾아보세요.</div>';
    }
    if (total) {
      var cap = 60, shown = arts.slice(0, cap);
      h += '<div class="list">' + shown.map(function (x) { return artCard(x.it, terms, true); }).join('') + '</div>';
      if (total > cap) h += '<p class="note-line">상위 ' + cap + '건만 보여 드려요. 검색어를 더 좁혀 보세요.</p>';
    }
    if (checks.length) {
      var cs = checks.slice(0, 6);
      h += '<div class="sec-title"><span>관련 적법 체크</span><span class="sec-sub">' + checks.length + '건' + (checks.length > cs.length ? ' · 상위 ' + cs.length + '건' : '') + '</span></div>' +
        '<div class="list">' + cs.map(function (c) { return checkResCard(c, terms); }).join('') + '</div>';
    }
    if (pairs.length) {
      var ps = pairs.slice(0, 4);
      h += '<div class="sec-title"><span>정관↔도정법 대조</span><span class="sec-sub">' + pairs.length + '쌍' + (pairs.length > ps.length ? ' · 상위 ' + ps.length + '쌍' : '') + '</span></div>' +
        '<div class="list">' + ps.map(function (p) { return crossCard(p, terms); }).join('') + '</div>';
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
    h += '<div class="count-line">' +
      (st.chapter === '전체' ? '조합정관 <b>' + list.length + '</b>조 / 전체 ' + CH_LIST.length + '조' : '<b>' + esc(chLabel(st.chapter)) + '</b> · ' + list.length + '조') +
      (st.tag !== '전체' ? ' · 주제 <b>' + esc(st.tag) + '</b>' : '') + '</div>';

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
        h += '<h3 class="chhead">' + esc(c) + ' <span class="ch-n">' + byCh[c].length + '조</span></h3><div class="list">' +
          byCh[c].map(function (it) { return artCard(it, null, false); }).join('') + '</div>';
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
    var h = '<div class="vhead"><h2>' + esc(head.t) + '</h2><p>' + esc(head.s) + '</p></div>';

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

    if (st.cat === 'all') {
      var counts = { l: 0, d: 0, o: 0 };
      list.forEach(function (it) { counts[it.p]++; });
      h += '<div class="count-line">도정법 <b>' + counts.l + '</b>조 · 시행령 <b>' + counts.d + '</b>조 · 부산 조례 <b>' + counts.o + '</b>조' +
        (st.tag !== '전체' ? ' · 주제 <b>' + esc(st.tag) + '</b>' : '') + '</div>';
    } else {
      var label = st.cat === 'l' ? '도정법' : st.cat === 'd' ? '시행령' : '부산 조례';
      h += '<div class="count-line">' + label + ' <b>' + list.length + '</b>조 / 전체 ' + pools.length + '조' +
        (st.tag !== '전체' ? ' · 주제 <b>' + esc(st.tag) + '</b>' : '') +
        (st.cat === 'o' && st.ch !== '전체' ? ' · <b>' + esc(chLabel(st.ch)) + '</b>' : '') + '</div>';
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
        h += '<h3 class="chhead">' + esc(g.name) + ' <span class="ch-n">' + g.arr.length + '조</span></h3><div class="list">' +
          g.arr.map(function (it) { return artCard(it, null, false); }).join('') + '</div>';
      });
    } else if (st.cat === 'o' && st.ch === '전체') {
      ORD_CHAPTERS.forEach(function (c) {
        var sub = list.filter(function (it) { return it.a.chapter === c; });
        if (!sub.length) return;
        h += '<h3 class="chhead">' + esc(c) + ' <span class="ch-n">' + sub.length + '조</span></h3><div class="list">' +
          sub.map(function (it) { return artCard(it, null, false); }).join('') + '</div>';
      });
    } else {
      h += '<div class="list">' + list.map(function (it) { return artCard(it, null, false); }).join('') + '</div>';
    }

    if (st.cat === 'o' && st.ch === '전체' && st.tag === '전체') {
      var add = ometa.addenda || [], forms = ometa.forms || [];
      if (ometa.enforced) h += '<p class="note-line">' + esc(ometa.enforced) + (ometa.source ? ' · ' + esc(ometa.source) : '') + '</p>';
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
  function renderChecks() {
    var body = D.getElementById('checksBody');
    if (!body || !DATA) return;
    var st = S.checks;
    var nCross = PAIRS.length, nCheck = (DATA.checks || []).length;

    var h = '<div class="vhead"><h2>대조·체크</h2><p>정관과 도정법을 나란히 보고, 실무 쟁점 ' + nCheck + '가지를 점검합니다.</p></div>';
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
      h += '<div class="count-line">정관↔도정법 대조 <b>' + rows.length + '</b>쌍' + (st.tag !== '전체' ? ' · 주제 <b>' + esc(st.tag) + '</b>' : '') + '</div>';
      h += rows.length ? '<div class="list">' + rows.map(function (p) { return crossCard(p, null); }).join('') + '</div>'
        : '<div class="empty">이 주제에 연결된 대조 조문이 없어요.</div>';
    } else {
      var cats = ['전체'];
      (DATA.checks || []).forEach(function (c) { if (cats.indexOf(c.cat) === -1) cats.push(c.cat); });
      h += '<div class="chiprow" role="group" aria-label="체크 주제">' + cats.map(function (c) {
        return '<button type="button" class="chip" data-chk-cat="' + esc(c) + '" aria-pressed="' + (st.cat === c ? 'true' : 'false') + '">' + esc(c) + '</button>';
      }).join('') + '</div>';
      var list = (DATA.checks || []).filter(function (c) { return st.cat === '전체' || c.cat === st.cat; });
      h += '<div class="count-line">실무 적법 체크 <b>' + list.length + '</b>항목' + (st.cat !== '전체' ? ' · 주제 <b>' + esc(st.cat) + '</b>' : '') + '</div>';
      h += list.length ? '<div class="list">' + list.map(function (c) { return checkCard(c, null); }).join('') + '</div>'
        : '<div class="empty">해당 주제의 체크 항목이 없어요.</div>';
    }
    body.innerHTML = h;
  }

  /* ── 조문 상세 ────────────────────────────────── */
  function renderDetail(key) {
    var it = BY[key];
    if (!it) return;
    var a = it.a, p = it.p, isC = p === 'c';
    var kicker;
    if (p === 'c') kicker = (a.chapter || '') + ' · 제' + a.no + '조';
    else if (p === 'l') kicker = '도시 및 주거환경정비법 · ' + docNoText(it);
    else if (p === 'd') kicker = '도시 및 주거환경정비법 시행령 · ' + docNoText(it);
    else kicker = (a.chapter ? a.chapter + ' · ' : '') + '부산광역시 도시 및 주거환경정비 조례 · ' + docNoText(it);

    var summary = '';
    if (!isC && a.summary && String(a.summary).trim() && String(a.summary).trim() !== String(a.text || '').trim()) {
      summary = '<div class="dt-summary">' + esc(a.summary) + '</div>';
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

    var bm = S.bm.indexOf(key) !== -1;
    var h = '<div class="dt-topbar"><button type="button" class="backbtn" data-dt-back><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.6 5.4L8 12l6.6 6.6"/></svg>목록으로</button></div>' +
      '<div class="dt-actions">' +
        '<button type="button" class="actbtn" id="dtBmBtn" data-bm-toggle="' + esc(key) + '" aria-pressed="' + (bm ? 'true' : 'false') + '"><span class="st" aria-hidden="true">' + (bm ? '★' : '☆') + '</span><span class="lb">' + (bm ? '저장됨' : '북마크') + '</span></button>' +
        '<button type="button" class="actbtn" data-copy-text="' + esc(key) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8.8" y="8.8" width="10.6" height="10.6" rx="2.3"/><path d="M15.4 5.2H6.6A1.6 1.6 0 0 0 5 6.8v8.8"/></svg>원문 복사</button>' +
        '<button type="button" class="actbtn" data-copy-link="' + esc(key) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.2 13.8a4.1 4.1 0 0 0 5.8 0l2.8-2.8a4.1 4.1 0 0 0-5.8-5.8l-1.1 1.1"/><path d="M13.8 10.2a4.1 4.1 0 0 0-5.8 0l-2.8 2.8a4.1 4.1 0 0 0 5.8 5.8l1.1-1.1"/></svg>조문 링크 복사</button>' +
      '</div>' +
      '<article class="card dt">' +
        '<div class="dt-kicker">' + esc(kicker) + '</div>' +
        '<h1 class="dt-title">' + esc(a.title || '') + (a.deleted ? ' <span class="dt-kicker">(삭제)</span>' : '') + '</h1>' +
        summary +
        '<div class="dt-body"><div class="al">' + linesHtml(a.text || '') + '</div></div>' +
      '</article>';

    if (relDocs.length) {
      h += '<div class="relsec"><h3>' + (isC ? '연관 대조 조문 · 도정법·시행령' : '연관 대조 조문 · 조합 정관') + '</h3><div class="relchips">' +
        relDocs.map(function (r) {
          return '<button type="button" class="relchip" data-doc="' + esc(r.key) + '"><span class="rc-tag">' + esc(TM[r.p].label) + '</span><span>' + esc(docNoText(r) + ' ' + (r.a.title || '')) + '</span></button>';
        }).join('') + '</div></div>';
    }
    if (cks.length) {
      h += '<div class="relsec"><h3>관련 적법 체크</h3><div class="relchips">' +
        cks.map(function (c) {
          return '<button type="button" class="relchip chkchip" data-check="' + esc(c.id) + '"><span class="rc-tag">적법 체크</span><span>' + esc(c.title) + '</span></button>';
        }).join('') + '</div></div>';
    }
    if (p === 'o') {
      h += '<p class="dt-note">부산광역시 도시 및 주거환경정비 조례 · 부칙 ' + ((DATA.meta && DATA.meta.ordinanceAddendaCount) || 0) + '건 수록</p>';
    }
    D.getElementById('detailBody').innerHTML = h;
    D.title = docNoText(it) + ' ' + (a.title || '') + ' · 서금사5구역 법전';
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
  function copyArticleText(key) {
    var it = BY[key];
    if (!it) return;
    var a = it.a;
    var txt = docLabel(it) + (a.title ? ' ' + a.title : '') + '\n' + (a.text || '');
    copyText(txt).then(function (ok) { toast(ok ? '원문을 복사했어요' : '복사하지 못했어요'); });
  }
  function copyDocLink(key) {
    var url = location.origin + location.pathname + '?doc=' + encodeURIComponent(key);
    copyText(url).then(function (ok) { toast(ok ? '조문 링크를 복사했어요' : '링크를 복사하지 못했어요'); });
  }

  /* ── 화면 전환/라우팅 ─────────────────────────── */
  function docTab(key) { return (BY[key] && BY[key].p === 'c') ? 'charter' : 'laws'; }

  function showView(name) {
    ['home', 'charter', 'laws', 'checks', 'detail'].forEach(function (n) {
      var v = D.getElementById('view-' + n);
      if (v) v.hidden = (n !== name);
    });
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
    var st = {
      sg5Law: 1,
      tab: S.tab,
      q: S.q || '',
      topicTag: S.homeTag || null,
      homeSub: S.homeSub || null,
      charterChap: S.charter.chapter,
      charterTag: S.charter.tag,
      lawCat: S.laws.cat,
      lawTag: S.laws.tag,
      lawCh: S.laws.ch,
      checkMode: S.checks.seg,
      checkTag: S.checks.tag,
      checkCat: S.checks.cat,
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
    for (k in st) if (k !== 'scrollY' && k !== 'focusCheck' && Object.prototype.hasOwnProperty.call(st, k)) c[k] = st[k];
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
      S.tab = st.tab || 'home';
      S.detail = (st.doc && BY[st.doc]) ? st.doc : null;
    } else {
      // 상태 없는 엔트리: URL의 doc로 폴백
      var key = normalizeDoc(new URLSearchParams(location.search).get('doc'));
      if (key && BY[key]) {
        var p = BY[key].p;
        S.tab = p === 'c' ? 'charter' : 'laws';
        if (p !== 'c') { S.laws.cat = p; S.laws.ch = '전체'; S.laws.tag = '전체'; }
        S.detail = key; S.q = ''; S.homeTag = null; S.homeSub = null;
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
        el.scrollIntoView({ block: 'start' });
        el.classList.add('flash');
        setTimeout(function () { el.classList.remove('flash'); }, 1600);
      } else W.scrollTo(0, 0);
    } else {
      W.scrollTo(0, (st && st.scrollY) || 0);
    }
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
    if (!S.detail) S.scroll[S.tab] = W.scrollY;
    S.detail = key;
    renderDetail(key);
    showView('detail');
    updateDock(docTab(key));
    W.scrollTo(0, 0);
    if (push !== false) pushHistory({ scrollY: 0 });
  }
  function closeDetail() {
    if (!S.detail) return;
    var cur = history.state;
    if (cur && cur.sg5Law && cur.doc) { history.back(); return; }
    S.detail = null;
    if (S.tab === 'detail' || !S.tab) S.tab = 'home';
    renderTab(S.tab);
    refreshChrome(S.tab);
    W.scrollTo(0, S.scroll[S.tab] || 0);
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
    if (wasDetail) S.detail = null;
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
    if (S.detail) S.detail = null;
    S.checks.seg = 'check';
    S.checks.cat = '전체';
    S.checks.tag = '전체';
    S.tab = 'checks';
    renderTab('checks');
    refreshChrome('checks');
    W.scrollTo(0, 0);
    pushHistory({ scrollY: 0, focusCheck: id });
    setTimeout(function () {
      var el = D.getElementById('chk-' + id);
      if (el) {
        el.scrollIntoView({ block: 'start' });
        el.classList.add('flash');
        setTimeout(function () { el.classList.remove('flash'); }, 1600);
      }
    }, 40);
  }

  /* ── 헤더 동작 ────────────────────────────────── */
  /* 공유 주소: 조문 딥링크(?doc=...) 등 쿼리가 있으면 그 쿼리를 유지하고,
     쿼리 없는 기본 홈 주소면 ?v=525 를 붙여 카톡 OG 캐시를 새로 타게 한다 */
  var SHARE_VER = '525';
  function shareUrl() {
    var base = location.origin + location.pathname;
    var sp = new URLSearchParams(location.search);
    if (sp.get('doc')) return base + location.search + (location.hash || '');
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
    syncClear();
    renderHomeBody();
    replaceHistory({ scrollY: 0, doc: null });
    if (q) q.focus();
  }
  function syncClear() {
    var q = D.getElementById('q'), c = D.getElementById('qClear');
    if (q && c) c.hidden = !q.value;
  }
  function bindSearch() {
    var q = D.getElementById('q');
    if (!q) return;
    q.addEventListener('input', function () {
      var prevQ = String(S.q || '').trim();
      var nextQ = String(q.value || '').trim();
      var moving = !!S.detail || S.tab !== 'home' || S.homeTag || S.homeSub;
      if (moving) captureScroll();
      var enterSearch = moving || (!prevQ && !!nextQ);
      S.q = q.value;
      S.homeTag = null; S.homeSub = null;
      syncClear();
      if (S.detail) S.detail = null;
      if (S.tab !== 'home') { S.tab = 'home'; showView('home'); updateDock('home'); }
      renderHomeBody();
      D.title = APP_TITLE;
      W.scrollTo(0, 0);
      if (enterSearch) pushHistory({ scrollY: 0, doc: null });
      else replaceHistory({ scrollY: 0, doc: null });
    });
    syncClear();
  }

  function bindGlobal() {
    D.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var el;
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
    });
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
    S.fs = getFs();
    S.theme = D.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    var mc = D.querySelector('meta[name="theme-color"]');
    if (mc) mc.setAttribute('content', S.theme === 'dark' ? '#000000' : '#F2F2F7');
    updateThemeBtn();
    updateFsBtn();
    bindSearch();
    bindInstall();
    bindGlobal();

    load().then(function () {
      var raw = new URLSearchParams(location.search).get('doc');
      var key = normalizeDoc(raw);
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
        var dst = snapshot({ scrollY: 0 });
        delete dst.focusCheck;
        try { history.pushState(dst, '', stateUrl(key)); } catch (e) {}
      } else if (!raw && history.state && history.state.sg5Law && !history.state.doc) {
        // 같은 탭 새로고침: 직전 화면 상태 유지
        applyState(history.state);
      } else {
        S.detail = null;
        if (raw) { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} }
        S.tab = 'home';
        renderTab('home');
        showView('home');
        updateDock('home');
        D.title = APP_TITLE;
        W.scrollTo(0, 0);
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
