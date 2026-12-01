/* 피드백 도구 — 화면 위 요소를 클릭해 메모를 남기고 .md 로 내보낸다. (외부 라이브러리 없음)
   붙이는 법: <head>에 feedback.css 링크 + </body> 바로 위에 feedback.js 스크립트(defer) — README 참고
   메모는 이 브라우저의 localStorage 에만 저장된다(화면 파일별). 내보내기 = 다운로드 폴더에 .md */
(function () {
  // ---------- 프로젝트에 맞게 바꾸는 곳 ----------
  const CONFIG = {
    project: 'design',                    // 메모 저장 키 · 내보내는 파일 이름 앞부분(영문 권장)
    titlePrefix: '',                      // 문서 제목(<title>)에서 지울 앞부분 — 예: '서비스명 · '
    stateSelect: '#state, #scenario',     // 화면 상태를 고르는 <select> — 있으면 메모마다 상태가 기록됨
    skip: '#tool, .tool',                 // 클릭해도 메모가 안 되는 검토용 영역(상태 목록·보기 틀 등)
  };
  // ------------------------------------------------
  const KEY = CONFIG.project + '-fb:' + location.pathname;
  const PAGE = (document.title || location.pathname).replace(CONFIG.titlePrefix ? new RegExp('^' + CONFIG.titlePrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*') : /^$/, '');
  const FILE = location.pathname.split('/').pop();
  const SKIP = '.fb-ui, .fb-pin, .fb-hover, .fb-pop' + (CONFIG.skip ? ', ' + CONFIG.skip : '');
  let notes = load(), on = false, hoverBox, pop, picked = null;

  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(notes)); } catch (e) { /* 저장 불가 환경: 내보내기로만 보관 */ } }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- 요소 정보 ----------
  function stateNow() {
    const s = document.querySelector(CONFIG.stateSelect);
    return s ? { v: s.value, t: (s.selectedOptions[0] || {}).text || s.value } : { v: '', t: '' };
  }
  function labelOf(el) {
    if (!el || el === document.body) return '화면 전체';
    const fig = el.getAttribute('data-fig'), cmp = el.getAttribute('data-cmp'), v = el.getAttribute('data-variant');
    const raw = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('alt') || '').trim().replace(/\s+/g, ' ');
    const txt = raw.length <= 30 ? raw : '';   // 큰 영역은 안의 글자를 붙이지 않는다
    if (fig) return fig + (txt ? ` "${txt}"` : '');
    if (cmp) return cmp;
    return el.tagName.toLowerCase() + (txt ? ` "${txt}"` : '');
  }
  function areaOf(el) { const a = el && el.closest('[data-cmp]'); if (!a) return ''; const n = a.getAttribute('data-cmp'); return a === el || labelOf(el) === n ? '' : n; }
  function chain(el) { // 고를 수 있는 단계: 클릭한 요소부터 위로, 의미 있는 것만 (최대 5)
    const out = []; let n = el;
    while (n && n !== document.body && out.length < 5) {
      if (n === el || n.hasAttribute('data-fig') || n.hasAttribute('data-cmp')) out.push(n);
      n = n.parentElement;
    }
    return out;
  }
  function selectorOf(el) {
    if (!el || el === document.body) return 'body';
    const parts = [];
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (n.id) { parts.unshift('#' + CSS.escape(n.id)); break; }
      let i = 1, s = n; while ((s = s.previousElementSibling)) if (s.tagName === n.tagName) i++;
      parts.unshift(n.tagName.toLowerCase() + ':nth-of-type(' + i + ')');
    }
    return parts.join(' > ');
  }
  function find(sel) { try { return sel === 'body' ? document.body : document.querySelector(sel); } catch (e) { return null; } }
  function rectOf(el) { const r = el.getBoundingClientRect(); return [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round); }

  // ---------- UI ----------
  const toggle = document.createElement('button');
  toggle.className = 'fb-ui fb-toggle'; toggle.type = 'button'; toggle.title = '피드백 모드 (F)';
  const bar = document.createElement('div'); bar.className = 'fb-ui fb-bar'; bar.hidden = true;
  document.body.append(toggle, bar);
  hoverBox = document.createElement('div'); hoverBox.className = 'fb-hover'; hoverBox.style.display = 'none';
  hoverBox.innerHTML = '<span class="fb-hover__tag"></span>'; document.body.append(hoverBox);

  function paintToggle() { toggle.classList.toggle('is-on', on); toggle.innerHTML = `💬 ${on ? '피드백 모드 끄기' : '피드백'}<span class="fb-n">${notes.length}</span>`; }
  function paintBar() {
    const st = stateNow().v;
    bar.innerHTML = `<div class="fb-bar__head"><b>피드백 · ${esc(PAGE)}</b><span>요소를 클릭해 메모 · Esc 로 끄기 · 현재 상태: ${esc(stateNow().t || '—')}</span></div>
      <div class="fb-bar__list">${notes.length ? notes.map(n => `<div class="fb-item${n.state.v !== st ? ' is-other' : ''}" data-id="${n.id}">
        <span class="fb-item__no">${n.no}</span><div class="fb-item__body">
        <span class="fb-item__target">${esc(n.area ? n.area + ' › ' : '')}${esc(n.label)}${n.state.t ? ' · ' + esc(n.state.t) : ''}</span>
        <span class="fb-item__memo">${esc(n.memo)}</span>
        <span class="fb-item__acts"><button data-act="edit">수정</button><button data-act="del">삭제</button></span></div></div>`).join('')
        : '<div class="fb-empty">아직 메모가 없습니다.<br>화면에서 고치고 싶은 곳을 클릭하세요.</div>'}</div>
      <div class="fb-bar__foot"><button class="fb-btn fb-btn--main" data-act="export" ${notes.length ? '' : 'disabled'}>내보내기 (.md)</button>
        <button class="fb-btn" data-act="copy" ${notes.length ? '' : 'disabled'}>복사</button><button class="fb-btn" data-act="page">화면 전체 메모</button>
        <button class="fb-btn fb-btn--ghost" data-act="clear" ${notes.length ? '' : 'disabled'}>모두 지우기</button></div>`;
  }
  function paintPins() {
    document.querySelectorAll('.fb-pin').forEach(p => p.remove());
    const st = stateNow().v;
    notes.forEach(n => {
      if (n.state.v !== st || n.sel === 'body') return;
      const el = find(n.sel); if (!el) return; const r = el.getBoundingClientRect(); if (!r.width && !r.height) return;
      const p = document.createElement('div'); p.className = 'fb-pin'; p.textContent = n.no; p.title = n.memo; p.dataset.id = n.id;
      p.style.left = Math.round(r.right + scrollX - 4) + 'px'; p.style.top = Math.round(r.top + scrollY + 4) + 'px';
      document.body.append(p);
    });
  }
  function repaint() { paintToggle(); paintBar(); paintPins(); }

  // ---------- 메모 창 ----------
  function closePop() { if (pop) { pop.remove(); pop = null; } picked = null; }
  function openPop(el, edit) {
    closePop();
    const levels = el === document.body ? [document.body] : chain(el);
    let cur = edit ? (find(edit.sel) || document.body) : (levels.find(n => n.hasAttribute('data-fig')) || levels[0]);
    picked = cur;
    pop = document.createElement('div'); pop.className = 'fb-ui fb-pop';
    const draw = () => {
      const st = stateNow();
      pop.innerHTML = `${levels.length > 1 ? `<div class="fb-pop__crumbs">${levels.map((n, i) => `<button data-i="${i}" class="${n === cur ? 'is-on' : ''}" title="${esc(labelOf(n))}">${esc(labelOf(n))}</button>`).join('')}</div>` : ''}
        <div class="fb-pop__meta">${esc(areaOf(cur) ? areaOf(cur) + ' › ' : '')}${esc(labelOf(cur))}${st.t ? ' · 상태: ' + esc(st.t) : ''} · 폭 ${innerWidth}</div>
        <textarea placeholder="무엇을 어떻게 바꾸면 좋을지 적어주세요">${esc(edit ? edit.memo : (pop.querySelector('textarea') || {}).value || '')}</textarea>
        <div class="fb-pop__acts"><span class="fb-pop__hint">⌘/Ctrl+Enter 저장</span><button class="fb-btn" data-act="cancel">취소</button><button class="fb-btn fb-btn--main" data-act="ok">${edit ? '수정' : '저장'}</button></div>`;
      pop.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const memo = pop.querySelector('textarea').value; cur = levels[+b.dataset.i]; picked = cur; flash(cur); draw(); pop.querySelector('textarea').value = memo; });
      const ta = pop.querySelector('textarea'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
      ta.onkeydown = e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) commit(); if (e.key === 'Escape') { e.stopPropagation(); closePop(); } };
      pop.querySelector('[data-act="cancel"]').onclick = closePop;
      pop.querySelector('[data-act="ok"]').onclick = commit;
    };
    const commit = () => {
      const memo = pop.querySelector('textarea').value.trim(); if (!memo) { pop.querySelector('textarea').focus(); return; }
      const st = stateNow(), data = { sel: selectorOf(cur), label: labelOf(cur), fig: cur.getAttribute && cur.getAttribute('data-fig') || '', variant: cur.getAttribute && cur.getAttribute('data-variant') || '',
        area: areaOf(cur), state: st, rect: rectOf(cur), vw: innerWidth, memo, at: new Date().toISOString() };
      if (edit) Object.assign(edit, data); else notes.push({ id: Date.now().toString(36), no: (notes.reduce((m, n) => Math.max(m, n.no), 0) + 1), ...data });
      save(); closePop(); repaint();
    };
    draw();
    document.body.append(pop);
    const r = cur === document.body ? { left: innerWidth - 380, bottom: 120 } : cur.getBoundingClientRect();
    const x = Math.min(Math.max(8, (r.left || 0) + scrollX), scrollX + innerWidth - 356), y = (cur === document.body ? scrollY + 120 : r.bottom + scrollY + 8);
    pop.style.left = x + 'px'; pop.style.top = Math.min(y, scrollY + innerHeight - pop.offsetHeight - 8) + 'px';
  }
  function flash(el) { if (!el || el === document.body) return; el.classList.add('fb-flash'); setTimeout(() => el.classList.remove('fb-flash'), 900); }

  // ---------- 내보내기 ----------
  function toMarkdown() {
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    let md = `# 피드백 · ${PAGE}\n\n- 화면 파일: \`${decodeURIComponent(FILE)}\`\n- 내보낸 시각: ${stamp}\n- 메모 ${notes.length}개\n`;
    notes.forEach(n => {
      md += `\n## ${n.no}. ${n.area ? n.area + ' › ' : ''}${n.label}\n\n`;
      md += `- 상태: ${n.state.t || '—'}${n.state.v ? ` (\`${n.state.v}\`)` : ''} · 화면 폭 ${n.vw}\n`;
      if (n.fig) md += `- 컴포넌트: \`${n.fig}\`${n.variant ? ` · ${n.variant}` : ''}\n`;
      md += `- 위치(x, y, 폭, 높이): ${n.rect.join(', ')}\n- 선택자: \`${n.sel}\`\n\n> ${n.memo.replace(/\n/g, '\n> ')}\n`;
    });
    return md;
  }
  function download() {
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const name = `${CONFIG.project}-feedback-${decodeURIComponent(FILE).replace('.html', '')}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.md`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([toMarkdown()], { type: 'text/markdown' })); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toastMsg(`다운로드 폴더에 ${name} 저장`);
  }
  function toastMsg(t) { const m = document.createElement('div'); m.className = 'fb-ui'; m.textContent = t;
    m.style.cssText = 'position:fixed;right:16px;bottom:120px;z-index:2147483002;background:#111827;color:#fff;padding:10px 14px;border-radius:8px;font-size:13px;box-shadow:0 6px 20px rgba(0,0,0,.25)';
    document.body.append(m); setTimeout(() => m.remove(), 2600); }

  // ---------- 이벤트 ----------
  function setOn(v) { on = v; document.body.classList.toggle('fb-on', on); bar.hidden = !on; hoverBox.style.display = 'none'; if (!on) closePop(); repaint(); }
  toggle.onclick = () => setOn(!on);
  bar.addEventListener('click', e => {
    const act = e.target.closest('[data-act]'), item = e.target.closest('.fb-item');
    if (act) {
      const a = act.dataset.act, n = item && notes.find(x => x.id === item.dataset.id);
      if (a === 'del' && n) { notes = notes.filter(x => x !== n); save(); repaint(); }
      else if (a === 'edit' && n) openPop(find(n.sel) || document.body, n);
      else if (a === 'export') download();
      else if (a === 'copy') { navigator.clipboard && navigator.clipboard.writeText(toMarkdown()).then(() => toastMsg('클립보드에 복사했습니다'), () => toastMsg('복사하지 못했습니다 — 내보내기를 쓰세요')); }
      else if (a === 'page') openPop(document.body);
      else if (a === 'clear' && confirm('이 화면의 메모를 모두 지울까요?')) { notes = []; save(); repaint(); }
      return;
    }
    if (item) { const n = notes.find(x => x.id === item.dataset.id), el = n && find(n.sel); if (el && el !== document.body) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); flash(el); } }
  });
  document.addEventListener('click', e => { const p = e.target.closest('.fb-pin'); if (p) { e.preventDefault(); e.stopPropagation(); if (!on) setOn(true); const n = notes.find(x => x.id === p.dataset.id); n && openPop(find(n.sel) || document.body, n); } }, true);
  const isSkip = t => !t || t.closest(SKIP);
  window.addEventListener('mousemove', e => {
    if (!on || pop) return; const t = e.target; if (isSkip(t)) { hoverBox.style.display = 'none'; return; }
    const el = t.closest('[data-fig]') && t.closest('[data-fig]').contains(t) && t !== t.closest('[data-fig]') && t.children.length === 0 ? t : t;
    const r = el.getBoundingClientRect();
    Object.assign(hoverBox.style, { display: 'block', left: r.left + scrollX + 'px', top: r.top + scrollY + 'px', width: r.width + 'px', height: r.height + 'px' });
    hoverBox.firstChild.textContent = labelOf(el.closest('[data-fig]') || el);
  }, true);
  ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'submit', 'change', 'input'].forEach(type => window.addEventListener(type, e => {
    if (!on || isSkip(e.target)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (type === 'click' && !pop) { hoverBox.style.display = 'none'; openPop(e.target); }
    else if (type === 'click' && pop) closePop();
  }, true));
  window.addEventListener('keydown', e => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if (e.key === 'Escape') { if (pop) closePop(); else if (on) setOn(false); }
    else if ((e.key === 'f' || e.key === 'F') && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) setOn(!on);
  });
  let t; const later = () => { clearTimeout(t); t = setTimeout(() => { paintPins(); if (on && !pop) paintBar(); }, 120); };
  window.addEventListener('resize', later);
  new MutationObserver(ms => { if (ms.some(m => !(m.target.closest && m.target.closest('.fb-ui, .fb-pin, .fb-hover')) && !(m.target === document.body && [...m.addedNodes, ...m.removedNodes].every(n => n.classList && (n.classList.contains('fb-pin') || n.classList.contains('fb-pop') || n.classList.contains('fb-ui')))))) later(); })
    .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'] });
  document.addEventListener('change', e => { if (e.target.matches && e.target.matches(CONFIG.stateSelect)) later(); });

  window.__fb = { toMarkdown, notes: () => notes, setOn };
  repaint();
})();
