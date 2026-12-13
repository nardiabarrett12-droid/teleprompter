(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } }
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const DEFAULT_SETTINGS = {
  speed: 35, fontSize: 64, width: 78, lineHeight: 1.45, line: 35, countdown: 3,
  mirrorX: false, mirrorY: false, textColor: '#ffffff', bgColor: '#000000'
};
const ACTIONS = {
  toggle: 'Start / stop', faster: 'Faster', slower: 'Slower',
  prevSection: 'Previous section', nextSection: 'Next section',
  rewind: 'Rewind 10 sec', sectionStart: 'Restart this section',
  restart: 'Back to top', back: 'Back to library'
};
const DEFAULT_KEYS = {
  toggle: ['Space', 'Enter', 'MediaPlayPause'],
  faster: ['ArrowUp', 'PageUp'], slower: ['ArrowDown', 'PageDown'],
  prevSection: ['ArrowLeft'], nextSection: ['ArrowRight'],
  rewind: ['KeyR'], sectionStart: ['KeyS'],
  restart: ['Home'], back: ['Escape', 'Backspace']
};

let scripts = store.get('tp.scripts', []);
let S = Object.assign({}, DEFAULT_SETTINGS, store.get('tp.settings', {}));
let keymap = Object.assign({}, DEFAULT_KEYS, store.get('tp.keys', {}));
const saveScripts = () => store.set('tp.scripts', scripts);
const saveSettings = () => store.set('tp.settings', S);
const saveKeys = () => store.set('tp.keys', keymap);

/* ---------- views ---------- */
let view = 'library';
function show(name) {
  view = name;
  for (const id of ['library', 'editor', 'prompter']) $('#' + id).hidden = id !== name;
  if (name !== 'prompter') stopPlay();
  if (name === 'library') renderList();
  document.body.style.overflow = name === 'prompter' ? 'hidden' : '';
}
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 1100);
}

/* ---------- library ---------- */
function wordCount(t) { return (t.match(/\S+/g) || []).length; }
let showArchived = false;
function setArchived(sc, on) { sc.archived = on; saveScripts(); renderList(); toast(on ? 'Archived: find it under Archived' : 'Restored to your list'); }
function renderList() {
  const ul = $('#list'); ul.innerHTML = '';
  const live = scripts.filter(s => !s.archived), arch = scripts.filter(s => s.archived);
  $('#empty').hidden = live.length > 0 || arch.length > 0;
  // Own scripts: newest first. Synced scripts: by file name (so 01, 02, 03… stay in filming order), listed after.
  const byTitle = (a, b) => a.id.localeCompare(b.id, undefined, { numeric: true });
  const order = list => [...list.filter(s => !s.synced).sort((a, b) => b.updated - a.updated),
                         ...list.filter(s => s.synced).sort(byTitle)];
  const row = (sc, isArch) => {
    const li = document.createElement('li');
    const open = document.createElement('button'); open.className = 'open';
    const mins = Math.max(1, Math.round(wordCount(sc.text) / 150));
    open.innerHTML = '<b></b><span></span>';
    open.firstChild.textContent = sc.title || 'Untitled';
    open.lastChild.textContent = `${sc.synced ? '☁ ' : ''}${wordCount(sc.text)} words · ~${mins} min`;
    open.onclick = () => openPrompter(sc.id);
    if (isArch) {
      const rs = document.createElement('button'); rs.textContent = 'Restore'; rs.onclick = () => setArchived(sc, false);
      li.append(open, rs);
    } else {
      const edit = document.createElement('button'); edit.textContent = 'Edit'; edit.onclick = () => openEditor(sc.id);
      const dup = document.createElement('button'); dup.textContent = 'Copy';
      dup.onclick = () => { scripts.push({ ...sc, id: uid(), title: (sc.title || 'Untitled') + ' (copy)', updated: Date.now(), archived: false, synced: false }); saveScripts(); renderList(); };
      const ar = document.createElement('button'); ar.textContent = 'Archive'; ar.onclick = () => setArchived(sc, true);
      li.append(open, edit, dup, ar);
    }
    return li;
  };
  order(live).forEach(sc => ul.append(row(sc, false)));
  const tg = $('#btnArchived'), au = $('#archList');
  tg.hidden = arch.length === 0;
  tg.textContent = `${showArchived ? '▾' : '▸'} Archived (${arch.length})`;
  au.innerHTML = ''; au.hidden = !showArchived || arch.length === 0;
  if (!au.hidden) order(arch).forEach(sc => au.append(row(sc, true)));
}
$('#btnArchived').onclick = () => { showArchived = !showArchived; renderList(); };

/* ---------- editor ---------- */
let editingId = null;
function openEditor(id) {
  editingId = id || null;
  const sc = scripts.find(s => s.id === id);
  $('#edTitle').value = sc ? sc.title : '';
  $('#edText').value = sc ? sc.text : '';
  $('#edDelete').hidden = !sc;
  updateStats(); show('editor');
  if (!sc) $('#edText').focus();
}
function updateStats() {
  const w = wordCount($('#edText').value);
  $('#edStats').textContent = `${w} words · about ${Math.max(1, Math.round(w / 150))} min at 150 wpm`;
}
function saveEditor() {
  const text = $('#edText').value, title = $('#edTitle').value.trim() ||
    (text.trim().split('\n')[0] || 'Untitled').replace(/^#+\s*/, '').slice(0, 60);
  let sc = scripts.find(s => s.id === editingId);
  if (!sc) { sc = { id: uid() }; scripts.push(sc); editingId = sc.id; }
  Object.assign(sc, { title, text, updated: Date.now() });
  saveScripts(); toast('Saved'); return sc;
}
$('#btnNew').onclick = () => openEditor(null);
$('#edText').oninput = updateStats;
$('#edBack').onclick = () => show('library');
$('#edSave').onclick = () => { saveEditor(); show('library'); };
$('#edRead').onclick = () => { const sc = saveEditor(); openPrompter(sc.id); };
$('#edDelete').onclick = () => {
  if (!confirm('Delete this script? This cannot be undone.')) return;
  scripts = scripts.filter(s => s.id !== editingId); saveScripts(); show('library');
};

/* backup */
$('#btnExport').onclick = () => {
  const blob = new Blob([JSON.stringify({ scripts, settings: S, keys: keymap }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = 'prompter-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$('#btnImport').onclick = () => $('#fileImport').click();
$('#fileImport').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    const incoming = Array.isArray(d) ? d : d.scripts;
    if (!Array.isArray(incoming)) throw 0;
    let n = 0;
    for (const s of incoming) {
      if (typeof s.text !== 'string') continue;
      if (scripts.some(x => x.id === s.id)) continue;
      scripts.push({ id: s.id || uid(), title: s.title || 'Untitled', text: s.text, updated: s.updated || Date.now() }); n++;
    }
    saveScripts(); renderList(); toast(`Imported ${n} script${n === 1 ? '' : 's'}`);
  } catch { alert('That file is not a Prompter backup.'); }
  e.target.value = '';
};

/* ---------- cue parsing ---------- */
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function inline(s) {
  s = esc(s);
  s = s.replace(/\[[^\]\n]{1,64}\]/g, m => `<span class="cue">${m.slice(1, -1)}</span>`);
  return s.replace(/\*\*(.+?)\*\*|\*(.+?)\*/g, (m, a, b) => `<strong>${a || b}</strong>`);
}
function renderScript(text) {
  const out = []; let lastGap = true;
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    if (/^\s*\/\//.test(line)) continue;
    if (!line.trim()) { if (!lastGap) out.push('<div class="gap"></div>'); lastGap = true; continue; }
    lastGap = false;
    const h = line.match(/^#{1,3}\s+(.*)/);
    out.push(h ? `<h2 class="sec">${inline(h[1])}</h2>` : `<p>${inline(line)}</p>`);
  }
  return out.join('');
}

/* ---------- prompter ---------- */
const scroller = $('#scroller'), prompter = $('#prompter');
let pos = 0, maxPos = 0, playing = false, lastT = 0, raf = 0, counting = false, countTimer = 0, wake = null, curId = null;

function applyStyle() {
  const r = prompter.style;
  r.setProperty('--fs', S.fontSize + 'px'); r.setProperty('--w', S.width + '%');
  r.setProperty('--lh', S.lineHeight); r.setProperty('--line', S.line + '%');
  r.setProperty('--ptext', S.textColor); r.setProperty('--pbg', S.bgColor);
  r.setProperty('--mx', S.mirrorX ? -1 : 1); r.setProperty('--my', S.mirrorY ? -1 : 1);
}
function layout(keepRatio = true) {
  const ratio = maxPos > 0 ? pos / maxPos : 0;
  const vh = window.innerHeight;
  scroller.style.paddingTop = (vh * S.line / 100) + 'px';
  scroller.style.paddingBottom = (vh * (1 - S.line / 100)) + 'px';
  maxPos = Math.max(0, scroller.offsetHeight - vh);
  scriptWords = countWords();
  pos = keepRatio ? ratio * maxPos : 0;
  paint();
}
// Spoken words = text in paragraphs, minus [cue] chips; headings and // notes aren't read aloud.
let scriptWords = 0;
function countWords() {
  let n = 0;
  scroller.querySelectorAll('p').forEach(p => {
    const c = p.cloneNode(true); c.querySelectorAll('.cue').forEach(e => e.remove());
    n += (c.textContent.match(/\S+/g) || []).length;
  });
  return n;
}
// Words per minute implied by the current scroll speed: words ÷ (scroll distance ÷ speed).
const wpm = () => (maxPos > 0 && scriptWords > 0) ? Math.round(S.speed * 60 * scriptWords / maxPos) : 0;
const wpmText = () => wpm() ? wpm() + ' wpm' : '— wpm';
function fmt(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
function paint() {
  scroller.style.transform = `translate3d(0,${-pos}px,0)`;
  $('#progress i').style.width = (maxPos ? pos / maxPos * 100 : 0) + '%';
  $('#pInfo').textContent = `${wpmText()} · ${fmt((maxPos - pos) / Math.max(1, S.speed))} left`;
  const so = $('#settings output'); if (so) so.textContent = wpmText();
}
let currentId = null;
function openPrompter(id) {
  const sc = scripts.find(s => s.id === id); if (!sc) return;
  currentId = id; $('#pDone').hidden = !!sc.archived;
  curId = id; $('#pTitle').textContent = sc.title;
  scroller.innerHTML = renderScript(sc.text);
  show('prompter'); applyStyle(); pos = 0; maxPos = 0; layout(false);
  prompter.classList.remove('playing'); $('#settings').hidden = true;
  $('#pPlay').textContent = '▶ Start';
}
function frame(t) {
  if (!playing) return;
  const dt = Math.min(0.25, (t - lastT) / 1000); lastT = t;
  pos += S.speed * dt;
  if (pos >= maxPos) { pos = maxPos; paint(); setPlaying(false); toast('End of script'); return; }
  paint(); raf = requestAnimationFrame(frame);
}
async function setWake(on) {
  try {
    if (on && 'wakeLock' in navigator) wake = await navigator.wakeLock.request('screen');
    else if (wake) { await wake.release(); wake = null; }
  } catch { /* not supported */ }
}
function setPlaying(on) {
  playing = on; prompter.classList.toggle('playing', on);
  $('#pPlay').textContent = on ? '❚❚ Pause' : '▶ Start';
  cancelAnimationFrame(raf); setWake(on);
  if (on) { $('#settings').hidden = true; lastT = performance.now(); raf = requestAnimationFrame(frame); }
}
function stopPlay() { clearInterval(countTimer); counting = false; $('#count').hidden = true; if (playing) setPlaying(false); }
function toggle() {
  if (counting) { stopPlay(); return; }
  if (playing) { setPlaying(false); return; }
  if (pos >= maxPos && maxPos > 0) { pos = 0; paint(); }
  if (S.countdown > 0 && (pos < 2 || recount)) {
    recount = false;
    let n = S.countdown; counting = true; $('#count').hidden = false; $('#count').textContent = n;
    countTimer = setInterval(() => {
      n--; if (n > 0) { $('#count').textContent = n; return; }
      clearInterval(countTimer); counting = false; $('#count').hidden = true; setPlaying(true);
    }, 1000);
  } else { recount = false; setPlaying(true); }
}
function setSpeed(v) { S.speed = Math.min(400, Math.max(5, Math.round(v))); saveSettings(); paint(); toast(`Speed ${S.speed} · ${wpmText()}`); }
const step = () => Math.max(1, Math.round(S.fontSize * S.lineHeight * 2));
function sectionPositions() {
  const pad = parseFloat(scroller.style.paddingTop) || 0;
  return [...scroller.querySelectorAll('.sec')].map(el => Math.min(maxPos, Math.max(0, el.offsetTop - pad)));
}
function jump(dir) {
  const ps = sectionPositions(); let target;
  if (dir > 0) target = ps.find(p => p > pos + 5) ?? maxPos;
  else target = [...ps].reverse().find(p => p < pos - 5) ?? 0;
  pos = target; paint();
  toast(dir > 0 ? 'Next section' : 'Previous section');
}
// Rewind / restart-section: pause at the new spot so you can breathe, then Start counts you in again.
let recount = false;
function rewindTo(target, msg) {
  const was = playing || counting; stopPlay();
  pos = Math.min(maxPos, Math.max(0, target)); recount = true; paint();
  toast(msg + (was ? ' · paused' : ''));
}
function rewind() { rewindTo(pos - Math.max(step(), S.speed * 10), 'Back 10 sec'); }
function sectionStart() {
  const ps = sectionPositions(); const t = [...ps].reverse().find(p => p < pos - 5);
  rewindTo(t ?? 0, 'Start of section');
}
function nudge(dir) { pos = Math.min(maxPos, Math.max(0, pos + dir * step())); paint(); }

const actions = {
  toggle,
  faster: () => playing ? setSpeed(S.speed + 5) : nudge(-1),
  slower: () => playing ? setSpeed(S.speed - 5) : nudge(1),
  prevSection: () => jump(-1), nextSection: () => jump(1),
  rewind, sectionStart,
  restart: () => { pos = 0; paint(); toast('Top'); },
  back: () => show('library')
};

/* buttons */
$('#pBack').onclick = () => show('library');
$('#pDone').onclick = () => {
  const sc = scripts.find(x => x.id === currentId); if (!sc) return;
  sc.archived = true; saveScripts(); show('library'); toast('Filmed: moved to Archived');
};
$('#pPlay').onclick = toggle;
$('#pFaster').onclick = () => setSpeed(S.speed + 5);
$('#pSlower').onclick = () => setSpeed(S.speed - 5);
$('#pRestart').onclick = actions.restart;
$('#pRewind').onclick = rewind;
$('#pSection').onclick = sectionStart;
$('#pSettings').onclick = () => { const s = $('#settings'); s.hidden = !s.hidden; };
$('#pLearn').onclick = () => openLearn();
$('#btnLearnLib').onclick = () => openLearn();
$('#pFull').onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
};
$('#stage').addEventListener('click', () => { if (playing || counting) toggle(); });
$('#count').addEventListener('click', toggle);
window.addEventListener('resize', () => { if (view === 'prompter') layout(true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && playing) setWake(true); });

/* settings panel */
const CONTROLS = [
  ['speed', 'Speed', 5, 300, 1], ['fontSize', 'Text size', 24, 160, 2],
  ['width', 'Column width %', 40, 100, 1], ['lineHeight', 'Line spacing', 1.1, 2.2, 0.05],
  ['line', 'Reading line %', 10, 70, 1], ['countdown', 'Countdown (s)', 0, 10, 1]
];
function buildSettings() {
  const el = $('#settings'); el.innerHTML = '';
  for (const [key, label, min, max, st] of CONTROLS) {
    const l = document.createElement('label');
    l.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${st}"><output></output>`;
    const inp = l.querySelector('input'), out = l.querySelector('output');
    inp.value = S[key]; out.textContent = key === 'speed' ? wpmText() : S[key];
    inp.oninput = () => {
      S[key] = Number(inp.value); out.textContent = key === 'speed' ? wpmText() : S[key]; saveSettings(); applyStyle();
      if (['fontSize', 'width', 'lineHeight', 'line'].includes(key)) layout(true); else paint();
    };
    el.append(l);
  }
  const checks = document.createElement('div'); checks.className = 'checks';
  checks.innerHTML = '<label><input type="checkbox" data-k="mirrorX"> Mirror left↔right</label><label><input type="checkbox" data-k="mirrorY"> Flip upside-down</label>';
  checks.querySelectorAll('input').forEach(c => { c.checked = S[c.dataset.k]; c.onchange = () => { S[c.dataset.k] = c.checked; saveSettings(); applyStyle(); }; });
  el.append(checks);
  const colors = document.createElement('div');
  colors.innerHTML = '<label><span>Text colour</span><input type="color" data-k="textColor"><span></span></label><label><span>Background</span><input type="color" data-k="bgColor"><span></span></label>';
  colors.querySelectorAll('input').forEach(c => { c.value = S[c.dataset.k]; c.oninput = () => { S[c.dataset.k] = c.value; saveSettings(); applyStyle(); }; });
  el.append(colors);
  const reset = document.createElement('button'); reset.textContent = 'Reset look';
  reset.onclick = () => { S = { ...DEFAULT_SETTINGS }; saveSettings(); buildSettings(); applyStyle(); layout(true); };
  el.append(reset);
}

/* ---------- remote / keys ---------- */
const learn = $('#learn'); let assigning = null;
const keyIds = e => [e.code, e.key].filter(k => k && k !== 'Unidentified');
const label = k => ({ ' ': 'Space', Space: 'Space' }[k] || k);
function openLearn() {
  if (view === 'prompter') stopPlay();
  renderLearn(); learn.showModal();
}
function renderLearn() {
  const box = $('#learnList'); box.innerHTML = '';
  for (const [a, name] of Object.entries(ACTIONS)) {
    const row = document.createElement('div');
    row.innerHTML = '<span></span><code></code><button>Set</button>';
    row.children[0].textContent = name;
    row.children[1].textContent = (keymap[a] || []).map(label).join(', ') || '—';
    const b = row.children[2];
    if (assigning === a) { b.textContent = 'Press button…'; b.className = 'wait'; }
    b.onclick = () => { assigning = assigning === a ? null : a; renderLearn(); };
    box.append(row);
  }
}
$('#learnClose').onclick = () => { assigning = null; learn.close(); };
learn.addEventListener('close', () => { assigning = null; });
$('#learnReset').onclick = () => { keymap = JSON.parse(JSON.stringify(DEFAULT_KEYS)); saveKeys(); assigning = null; renderLearn(); };

function onKey(e) {
  const ids = keyIds(e);
  if (learn.open) {
    e.preventDefault(); $('#lastKey').textContent = ids.map(label).join(' / ') || '—';
    if (assigning && ids.length && !['Tab'].includes(e.key)) {
      const id = ids[0];
      for (const a of Object.keys(keymap)) keymap[a] = keymap[a].filter(k => !ids.includes(k));
      keymap[assigning] = [id]; saveKeys(); assigning = null; renderLearn();
    }
    return;
  }
  const tag = (e.target.tagName || '').toLowerCase();
  if (view !== 'prompter' || tag === 'input' || tag === 'textarea') return;
  for (const [a, keys] of Object.entries(keymap)) {
    if (keys.some(k => ids.includes(k))) {
      e.preventDefault();
      if (!e.repeat || a === 'faster' || a === 'slower') actions[a]();
      return;
    }
  }
}
window.addEventListener('keydown', onKey, true);
// Media keys: some Android browsers surface them via Media Session instead of keydown.
try {
  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', () => view === 'prompter' && !playing && toggle());
    navigator.mediaSession.setActionHandler('pause', () => view === 'prompter' && (playing || counting) && toggle());
  }
} catch { /* unsupported */ }

/* ---------- private sync (GitHub) ---------- */
const syncDlg = $('#sync');
const getCfg = () => Object.assign({ repo: 'nardiabarrett12-droid/teleprompter-scripts', token: '' }, store.get('tp.sync', {}));
function syncMsg(text, err) { const s = $('#syncStatus'); s.textContent = text; s.classList.toggle('err', !!err); }
function openSync() {
  const c = getCfg();
  $('#syncRepo').value = c.repo; $('#syncToken').value = '';
  $('#syncToken').placeholder = c.token ? 'Token saved (hidden). Paste a new one to replace.' : 'github_pat_…';
  syncMsg(''); syncDlg.showModal();
}
async function runSync() {
  const cfg = getCfg();
  if (!cfg.token) { openSync(); return false; }
  const h = { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  syncMsg('Syncing…');
  try {
    const res = await fetch(`https://api.github.com/repos/${cfg.repo}/contents/`, { headers: h, cache: 'no-store' });
    if (res.status === 401) throw new Error('GitHub rejected the token. It may be wrong or expired.');
    if (!res.ok) {
      let why = ''; try { why = (await res.json()).message || ''; } catch { /* no body */ }
      if (res.status === 403 || res.status === 404) throw new Error(
        `GitHub says "${why || 'not found'}" (${res.status}) for ${cfg.repo}. Token saved, but it can't read this repo. ` +
        'On GitHub check: Resource owner = your account, Repository access = Only select repositories → teleprompter-scripts, Contents = Read-only.');
      throw new Error(`GitHub error ${res.status}${why ? ': ' + why : ''}`);
    }
    const files = (await res.json()).filter(f => f.type === 'file' && /\.(txt|md)$/i.test(f.name) && !/^readme\.md$/i.test(f.name));
    let added = 0, updated = 0;
    for (const f of files) {
      const r = await fetch(f.url, { headers: { ...h, Accept: 'application/vnd.github.raw+json' }, cache: 'no-store' });
      if (!r.ok) throw new Error(`Couldn't read ${f.name} (${r.status})`);
      const text = await r.text(), id = 'gh:' + f.name;
      const title = f.name.replace(/\.(txt|md)$/i, '').replace(/_+/g, ' ');
      const ex = scripts.find(s => s.id === id);
      if (!ex) { scripts.push({ id, title, text, updated: Date.now(), synced: true }); added++; }
      else if (ex.text !== text) { Object.assign(ex, { title, text, updated: Date.now() }); updated++; }
    }
    const present = new Set(files.map(f => 'gh:' + f.name));
    let retired = 0;
    for (const sc of scripts) if (sc.synced && !sc.archived && !present.has(sc.id)) { sc.archived = true; retired++; }
    saveScripts(); if (view === 'library') renderList();
    const m = `Synced ${files.length} file${files.length === 1 ? '' : 's'}: ${added} new, ${updated} updated${retired ? `, ${retired} archived` : ''}.`;
    syncMsg(m); toast(m); return true;
  } catch (e) {
    const m = e instanceof TypeError ? "Couldn't reach GitHub. Check you're online." : e.message;
    syncMsg(m, true); if (!syncDlg.open) alert(m); return false;
  }
}
$('#btnSync').onclick = runSync;
$('#btnSyncSet').onclick = openSync;
$('#syncClose').onclick = () => syncDlg.close();
$('#syncSave').onclick = async () => {
  const c = getCfg(), repo = $('#syncRepo').value.trim(), tok = $('#syncToken').value.replace(/\s+/g, '');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { syncMsg('Repo should look like owner/name.', true); return; }
  store.set('tp.sync', { repo, token: tok || c.token });
  $('#syncToken').value = ''; $('#syncToken').placeholder = 'Token saved (hidden). Paste a new one to replace.';
  await runSync();
};
$('#syncForget').onclick = () => { store.set('tp.sync', { repo: getCfg().repo, token: '' }); $('#syncToken').placeholder = 'github_pat_…'; syncMsg('Token removed from this device.'); };

/* ---------- boot ---------- */
buildSettings(); applyStyle(); show('library');
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
})();
