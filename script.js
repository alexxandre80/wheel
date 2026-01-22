// ===== Config =====
const API_URL = 'state.php';         // API PHP pour stocker l'état (JSON serveur)
const STORAGE_KEY = 'wheelState';    // Clé pour localStorage (fallback)
const THEME_KEY = 'wheelTheme';      // thème clair/sombre
const ALWAYS_UNIQUE_ROUND = true;    // "Tirages uniques par manche" toujours actif
const POINTER_AT_RIGHT = true;       // le pointeur est à droite (3h)
const WHEEL_MULTIPLIER = 3;          // nombre de fois qu'un participant apparaît dans la roue

// Détection de l'environnement (GitHub Pages = pas de PHP)
// On détecte si on est sur GitHub Pages ou si PHP n'est pas disponible
let USE_LOCALSTORAGE = false;
// Durée et nombre de tours plus longs
const SPIN_BASE_MS = 23000;          // 10 s de base
const SPIN_VARIATION_MS = 1000;      // +0–4 s aléatoires
const SPIN_TURNS_MIN = 17;            // au moins 7 tours
const SPIN_TURNS_MAX = 23;           // jusqu'à 11 tours


// ===== État & éléments =====
const state = {
  participants: [],
  scores: {},
  uniqueRound: true,          // sera forcé à true si ALWAYS_UNIQUE_ROUND
  skipExcludedOnWheel: true,  // option d'UI (laisse à true par défaut)
  spinning: false,
  angle: 0,
  lastPicked: null,
  currentWheelItems: null,    // disposition actuelle de la roue (stable pendant le tirage)
};

const els = {
  nameInput: document.getElementById('nameInput'),
  addBtn: document.getElementById('addBtn'),
  bulkArea: document.getElementById('bulkArea'),
  bulkAddBtn: document.getElementById('bulkAddBtn'),
  clearAllBtn: document.getElementById('clearAllBtn'),
  uniqueRoundChk: document.getElementById('uniqueRoundChk'),
  skipExcludedOnWheelChk: document.getElementById('skipExcludedOnWheelChk'),
  participantsList: document.getElementById('participantsList'),
  resetRoundBtn: document.getElementById('resetRoundBtn'),
  canvas: document.getElementById('wheel'),
  spinBtn: document.getElementById('spinBtn'),
  clearScoresBtn: document.getElementById('clearScoresBtn'),
  scoreBody: document.getElementById('scoreBody'),
  status: document.getElementById('status'),
  importInput: document.getElementById('importInput'),
  exportBtn: document.getElementById('exportBtn'),
  themeToggle: document.getElementById('themeToggle'),
  tvToggle: document.getElementById('tvToggle'),
  bigResult: document.getElementById('bigResult'),
  autoTestBtn: document.getElementById('autoTestBtn'),
  testModal: document.getElementById('testModal'),
  testBody: document.getElementById('testBody'),
  testSummary: document.getElementById('testSummary'),
  testClose: document.getElementById('testClose'),
  spinAudio: document.getElementById('sndSpin'),
  winAudio:  document.getElementById('sndWin'),
  muteToggle: document.getElementById('muteToggle'),
};

// ===== Thème =====
function applyTheme(t){
  const root = document.documentElement;
  if (t === 'light') root.setAttribute('data-theme','light'); else root.removeAttribute('data-theme');
  try { localStorage.setItem(THEME_KEY, t); } catch(e) {}
  if (els.themeToggle) els.themeToggle.textContent = t==='light' ? 'Thème: ☀️' : 'Thème: 🌙';
  draw(); // re-peindre la roue avec les bonnes couleurs
}
function initTheme(){
  let t = null; try { t = localStorage.getItem(THEME_KEY); } catch(e) {}
  if (!t){ const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches; t = prefersLight ? 'light' : 'dark'; }
  applyTheme(t);
}
els.themeToggle?.addEventListener('click', ()=>{
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  applyTheme(isLight ? 'dark' : 'light');
});

// ===== Persistance (PHP ou localStorage) =====
async function save() {
  const payload = {
    participants: state.participants,
    scores: state.scores,
    uniqueRound: ALWAYS_UNIQUE_ROUND ? true : state.uniqueRound,
    skipExcludedOnWheel: state.skipExcludedOnWheel,
    lastPicked: state.lastPicked,
  };
  
  if (USE_LOCALSTORAGE) {
    // Utiliser localStorage (GitHub Pages)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      setStatus('Sauvegardé (local).');
    } catch (e) {
      console.error(e);
      setStatus('Erreur de sauvegarde locale.');
    }
  } else {
    // Utiliser PHP (serveur local)
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      setStatus('Sauvegardé (serveur).');
    } catch (e) {
      // Si PHP échoue, basculer sur localStorage
      console.warn('PHP non disponible, bascule sur localStorage', e);
      USE_LOCALSTORAGE = true;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        setStatus('Sauvegardé (local).');
      } catch (e2) {
        console.error(e2);
        setStatus('Erreur de sauvegarde.');
      }
    }
  }
}

async function load() {
  if (USE_LOCALSTORAGE) {
    // Charger depuis localStorage (GitHub Pages)
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const d = JSON.parse(stored);
        state.participants = d.participants || [];
        state.scores = d.scores || {};
        state.uniqueRound = ALWAYS_UNIQUE_ROUND ? true : !!d.uniqueRound;
        state.skipExcludedOnWheel = d.skipExcludedOnWheel !== false;
        state.lastPicked = d.lastPicked || null;
      }
    } catch (e) {
      console.warn('load from localStorage failed', e);
      setStatus("Impossible de charger l'état local.");
    } finally {
      if (ALWAYS_UNIQUE_ROUND && els.uniqueRoundChk){
        els.uniqueRoundChk.checked = true;
        els.uniqueRoundChk.disabled = true;
        const lbl = els.uniqueRoundChk.closest('label'); if (lbl) lbl.title = 'Toujours actif';
      }
      state.currentWheelItems = null;
      renderParticipants(); renderScores(); draw();
    }
  } else {
    // Essayer de charger depuis PHP (serveur local)
    try {
      const res = await fetch(API_URL, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const d = await res.json();
      state.participants = d.participants || [];
      state.scores = d.scores || {};
      state.uniqueRound = ALWAYS_UNIQUE_ROUND ? true : !!d.uniqueRound;
      state.skipExcludedOnWheel = d.skipExcludedOnWheel !== false;
      state.lastPicked = d.lastPicked || null;
    } catch (e) {
      // Si PHP échoue, basculer sur localStorage
      console.warn('PHP non disponible, bascule sur localStorage', e);
      USE_LOCALSTORAGE = true;
      try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const d = JSON.parse(stored);
          state.participants = d.participants || [];
          state.scores = d.scores || {};
          state.uniqueRound = ALWAYS_UNIQUE_ROUND ? true : !!d.uniqueRound;
          state.skipExcludedOnWheel = d.skipExcludedOnWheel !== false;
          state.lastPicked = d.lastPicked || null;
        }
      } catch (e2) {
        console.warn('load from localStorage failed', e2);
        setStatus("Impossible de charger l'état.");
      }
    } finally {
      if (ALWAYS_UNIQUE_ROUND && els.uniqueRoundChk){
        els.uniqueRoundChk.checked = true;
        els.uniqueRoundChk.disabled = true;
        const lbl = els.uniqueRoundChk.closest('label'); if (lbl) lbl.title = 'Toujours actif';
      }
      state.currentWheelItems = null;
      renderParticipants(); renderScores(); draw();
    }
  }
}

// ===== Utils =====
const ctx = els.canvas.getContext('2d');
const uid = () => Math.random().toString(36).slice(2, 9);
function nowISO(){ return new Date().toISOString(); }
function cssVar(name){ return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
function setStatus(msg){ els.status.textContent = msg || ''; }

// Couleur aléatoire stable (HSL) par nom+index
function hashStr(str){
  let h = 2166136261 >>> 0;
  for (let i=0;i<str.length;i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mixSeed(a, b){ return (a ^ (b + 0x9e3779b9 + (a<<6) + (a>>>2))) >>> 0; }
function sliceColorFor(name, index){
  const base = hashStr(name);
  const seed = mixSeed(base, index);
  const hue = seed % 360;
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  const sat = isLight ? 55 : 60;
  const lig = isLight ? 78 : 32;
  return `hsl(${hue} ${sat}% ${lig}%)`;
}

function isTypingInField(e) {
  const el = e.target;
  return !!el && (
    el.matches?.('input, textarea, select, button') ||
    el.isContentEditable
  );
}

// ===== Rotation douce (idle) =====
const IDLE_SPEED = 0.06; // rad/s
let idleRAF = null, idleLastTS = null;
function idleStep(ts){
  if (idleLastTS == null) idleLastTS = ts;
  const dt = (ts - idleLastTS)/1000; idleLastTS = ts;
  if (!state.spinning) { state.angle += IDLE_SPEED*dt; draw(); }
  idleRAF = requestAnimationFrame(idleStep);
}
function startIdleSpin(){ if (idleRAF) cancelAnimationFrame(idleRAF); idleLastTS=null; idleRAF=requestAnimationFrame(idleStep); }

// ===== Mode TV (plein écran) =====
async function enterFullscreen(){ if (!document.fullscreenElement) { try { await document.documentElement.requestFullscreen(); } catch(e) {} } }
async function exitFullscreen(){ if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch(e) {} } }
function fitCanvasForTV(){
  const tv = document.documentElement.getAttribute('data-tv') === 'on';
  if (tv){
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const size = Math.floor(Math.min(window.innerWidth, window.innerHeight) * 0.92 * dpr);
    els.canvas.width = size; els.canvas.height = size;
  } else {
    els.canvas.width = 700; els.canvas.height = 700;
  }
  draw();
}
window.addEventListener('resize', fitCanvasForTV);
function setTV(on){
  const root = document.documentElement;
  if (on) root.setAttribute('data-tv','on'); else root.removeAttribute('data-tv');
  els.tvToggle?.classList.toggle('is-active', on);
  fitCanvasForTV();
}

// ===== Logique principale =====
function participantsEligible(){
  // Exclut la dernière personne tirée au tour suivant si uniqueRound = true
  return state.participants.filter(p => {
    if (!p.active) return false;
    if (!state.uniqueRound) return true;
    return p.name !== state.lastPicked;
  });
}

function renderParticipants(){
  const root = els.participantsList; root.innerHTML = '';
  if (state.participants.length === 0) {
    const empty = document.createElement('div'); empty.className = 'tiny'; empty.textContent = 'Aucun participant pour l’instant.'; root.appendChild(empty); return;
  }
  state.participants.forEach(p => {
    const row = document.createElement('div'); row.className = 'chip';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = p.active;
    cb.addEventListener('change', () => { p.active = cb.checked; state.currentWheelItems = null; save(); draw(); renderScores(); });
    const span = document.createElement('span'); span.className = 'name'; span.textContent = p.name;
    const excl = document.createElement('span'); excl.className = 'tag';
    const isExcl = state.uniqueRound && state.lastPicked === p.name;
    excl.textContent = isExcl ? 'Exclu (dernier)' : '—'; excl.style.opacity = isExcl ? 1 : .4;
    const rm = document.createElement('button'); rm.className = 'remove'; rm.textContent = '✕'; rm.title = 'Supprimer';
    rm.addEventListener('click', () => { removeParticipant(p.id); });
    row.append(cb, span, excl, rm); root.appendChild(row);
  });
}

function renderScores(){
  const body = els.scoreBody; body.innerHTML = '';
  const rows = state.participants.map(p => {
    const s = state.scores[p.name] || { count: 0, last: null };
    return { name: p.name, count: s.count || 0, last: s.last };
  }).sort((a,b)=> b.count - a.count || a.name.localeCompare(b.name));
  rows.forEach(r => {
    const tr = document.createElement('tr');
    const td1 = document.createElement('td'); td1.textContent = r.name;
    const td2 = document.createElement('td'); td2.textContent = r.count;
    const td3 = document.createElement('td'); td3.textContent = r.last ? new Date(r.last).toLocaleString() : '—';
    tr.append(td1, td2, td3); body.appendChild(tr);
  });
}

function addParticipant(name){
  name = (name || '').trim(); if(!name) return;
  if (state.participants.some(p => p.name.toLowerCase() === name.toLowerCase())) {
    setStatus('Ce nom existe déjà.'); return;
  }
  state.participants.push({ id: uid(), name, active: true });
  state.currentWheelItems = null; // Force la régénération
  save(); renderParticipants(); renderScores(); draw();
}
function addMany(list){
  const names = list.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  names.forEach(n => addParticipant(n));
}
function removeParticipant(id){
  const idx = state.participants.findIndex(p => p.id === id);
  if (idx >= 0) {
    const name = state.participants[idx].name;
    state.participants.splice(idx,1);
    delete state.scores[name];
    if (state.lastPicked === name) state.lastPicked = null;
    state.currentWheelItems = null; // Force la régénération
    save(); renderParticipants(); renderScores(); draw();
  }
}
function resetRound(){
  state.lastPicked = null;
  state.currentWheelItems = null; // Force la régénération
  save(); renderParticipants(); draw(); setStatus('Nouvelle manche.');
}
function clearScores(){
  state.scores = {}; save(); renderScores(); setStatus('Scores remis à zéro.');
}

// ===== Dessin du canvas =====
function themeColor(varName){ return cssVar(varName) || '#fff'; }

// Multiplie les participants pour la roue (plus de suspense)
function generateWheelItems(){
  const eligible = participantsEligible();
  if (eligible.length === 0) return { items: [], original: [] };
  if (eligible.length === 1) {
    // Cas spécial : un seul participant, on retourne juste les répétitions
    const multiplied = [];
    for (let j = 0; j < WHEEL_MULTIPLIER; j++) {
      multiplied.push({ ...eligible[0], originalIndex: 0, multiplierIndex: j });
    }
    return { items: multiplied, original: eligible };
  }
  
  // Créer une séquence simple en round-robin : A, B, C, A, B, C, A, B, C...
  const sequence = [];
  
  // Pour chaque répétition (round)
  for (let round = 0; round < WHEEL_MULTIPLIER; round++) {
    // Pour chaque participant dans l'ordre
    for (let i = 0; i < eligible.length; i++) {
      sequence.push({ 
        ...eligible[i], 
        originalIndex: i, 
        multiplierIndex: round 
      });
    }
  }
  
  // Vérifier que le dernier et le premier ne sont pas identiques (roue circulaire)
  // Si c'est le cas, faire une rotation pour commencer par un autre participant
  if (sequence.length > 1 && sequence[0].name === sequence[sequence.length - 1].name) {
    // Faire une rotation d'un élément vers la droite
    const first = sequence.shift();
    sequence.push(first);
  }
  
  // Faire une rotation aléatoire pour varier la disposition sur la roue
  // Cela évite que les participants soient toujours groupés au même endroit
  if (sequence.length > 1) {
    const rotationAmount = Math.floor(Math.random() * sequence.length);
    for (let i = 0; i < rotationAmount; i++) {
      const first = sequence.shift();
      sequence.push(first);
    }
  }
  
  return { items: sequence, original: eligible };
}

function getWheelItems(){
  // Si on a déjà une disposition et qu'on n'est pas en train de tourner, on la régénère
  if (!state.spinning && (!state.currentWheelItems || shouldRegenerateWheel())) {
    state.currentWheelItems = generateWheelItems();
  }
  // Si on n'a pas de disposition, on en génère une
  if (!state.currentWheelItems) {
    state.currentWheelItems = generateWheelItems();
  }
  return state.currentWheelItems;
}

function shouldRegenerateWheel(){
  // Régénère si la liste des participants éligibles a changé
  const currentEligible = participantsEligible();
  if (!state.currentWheelItems) return true;
  const currentOriginal = state.currentWheelItems.original;
  if (currentEligible.length !== currentOriginal.length) return true;
  for (let i = 0; i < currentEligible.length; i++) {
    if (currentEligible[i].id !== currentOriginal[i].id) return true;
  }
  return false;
}

// Débloque l'audio au premier geste utilisateur (click/touche)
(function setupAudioUnlock(){
  const unlock = () => {
    [els.spinAudio, els.winAudio].forEach(a => {
      if (!a) return;
      a.muted = true;
      a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = isMuted; })
               .catch(() => { a.muted = isMuted; });
    });
    document.removeEventListener('pointerdown', unlock);
    document.removeEventListener('keydown', unlock);
  };
  document.addEventListener('pointerdown', unlock, { once: true });
  document.addEventListener('keydown',   unlock, { once: true });
})();



function draw(){
  const W = els.canvas.width, H = els.canvas.height; const R = Math.min(W,H)/2 - 6;
  const labelColor = themeColor('--wheel-label') || (document.documentElement.getAttribute('data-theme') === 'light' ? '#0f172a' : '#e5e7eb');
  const hubColor = themeColor('--wheel-hub') || (document.documentElement.getAttribute('data-theme') === 'light' ? '#ffffff' : '#0a1020');

  const ctx = els.canvas.getContext('2d');
  ctx.clearRect(0,0,W,H);
  ctx.save(); ctx.translate(W/2, H/2); ctx.rotate(state.angle);

  const { items: wheelItems, original: originalItems } = getWheelItems();
  const n = wheelItems.length;
  if (n === 0) {
    ctx.fillStyle = '#223'; ctx.beginPath(); ctx.arc(0,0,R,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = '#9aa'; ctx.textAlign = 'center'; ctx.font = '20px system-ui, sans-serif'; ctx.fillText('Ajoutez des participants', 0, 6);
    ctx.restore(); return;
  }

  const slice = Math.PI*2 / n;
  // Ajuster la taille de la police selon le nombre de segments
  const fontSize = Math.max(12, Math.min(18, 400 / n));
  for (let i=0;i<n;i++){
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.fillStyle = sliceColorFor(wheelItems[i].name, wheelItems[i].originalIndex);
    ctx.arc(0,0,R, i*slice, (i+1)*slice);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.rotate(i*slice + slice/2);
    ctx.textAlign = 'right';
    ctx.fillStyle = labelColor;
    ctx.font = `bold ${fontSize}px system-ui, sans-serif`;
    ctx.fillText(wheelItems[i].name, R-16, 6);
    ctx.restore();
  }

  // moyeu
  ctx.beginPath(); ctx.arc(0,0, 36, 0, Math.PI*2); ctx.fillStyle = hubColor; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.stroke();

  ctx.restore();
}

// Mute persistant
const MUTE_KEY = 'wheelMuted';
let isMuted = false;

function applyMute(m){
  isMuted = !!m;
  [els.spinAudio, els.winAudio].forEach(a => { if (a) a.muted = isMuted; });
  els.muteToggle?.classList.toggle('muted', isMuted);
  els.muteToggle?.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
  els.muteToggle?.setAttribute('title', isMuted ? 'Son coupé' : 'Son actif');
  try { localStorage.setItem(MUTE_KEY, isMuted ? '1' : '0'); } catch(e){}
}

function initMute(){
  let m = false; try { m = localStorage.getItem(MUTE_KEY) === '1'; } catch(e){}
  applyMute(m);
}

els.muteToggle?.addEventListener('click', () => applyMute(!isMuted));

// ===== Animation de tirage =====
function spin(){
  if (state.spinning) return;
  // Générer une nouvelle disposition pour ce tirage
  state.currentWheelItems = generateWheelItems();
  const { items: wheelItems, original: originalItems } = state.currentWheelItems;
  if (originalItems.length === 0) { setStatus('Aucun participant éligible.'); return; }

  state.spinning = true; setStatus('Rotation…');
  playSpin();

  // Sélection aléatoire dans la roue multipliée
  const targetWheelIndex = Math.floor(Math.random()*wheelItems.length);
  const pickedWheelItem = wheelItems[targetWheelIndex];
  // Trouver le participant original correspondant
  const picked = originalItems[pickedWheelItem.originalIndex];

  const slice = Math.PI*2 / wheelItems.length;
  const pointerAngle = POINTER_AT_RIGHT ? 0 : Math.PI*1.5; // 3h ou 12h
  const current = state.angle % (Math.PI*2);
  const targetAngle = pointerAngle - (targetWheelIndex*slice + slice/2);

  let delta = targetAngle - current; while (delta < 0) delta += Math.PI*2;

  // Tours plus nombreux
  const extraTurns = SPIN_TURNS_MIN + Math.floor(Math.random() * (SPIN_TURNS_MAX - SPIN_TURNS_MIN + 1));

  // Durée plus longue (et optionnellement synchronisée au son si dispo)
  const maxPlanned = SPIN_BASE_MS + Math.random() * SPIN_VARIATION_MS;
  const audioMs = (els.spinAudio && isFinite(els.spinAudio.duration)) ? (els.spinAudio.duration * 1000) : null;
  // Si tu veux caler la durée au son, garde Math.min; sinon mets simplement: const duration = maxPlanned;
  const duration = audioMs ? Math.min(maxPlanned, audioMs - 300) : maxPlanned;


  const finalDelta = delta + extraTurns*(Math.PI*2);
  const start = performance.now();
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);

  function tick(now){
    const p = Math.max(0, Math.min(1, (now - start)/duration));
    const e = easeOutCubic(p);
    state.angle = current + finalDelta*e;
    draw();
    if (p < 1) requestAnimationFrame(tick); else finish();
  }

  function finish(){
    state.angle = current + finalDelta; draw();

    if (!state.scores[picked.name]) state.scores[picked.name] = {count: 0, last: null};
    state.scores[picked.name].count += 1; state.scores[picked.name].last = nowISO();

    state.lastPicked = picked.name; // exclu du tour suivant si uniqueRound

    fadeOutAndStop(els.spinAudio, 250);
    setTimeout(() => playWin(), 150);   // léger décalage pour un enchaînement propre


    save(); renderParticipants(); renderScores();
    setStatus(`Sélectionné : ${picked.name}`);
    showBigResult(picked.name);
    state.spinning = false;
    // La disposition sera régénérée au prochain tirage ou au prochain draw()
    state.currentWheelItems = null;
  }

  requestAnimationFrame(tick);
}

// ===== Overlay résultat =====
function showBigResult(name){
  const box = els.bigResult;
  box.textContent = name;
  box.classList.remove('show');
  void box.offsetWidth; // reflow pour relancer l’anim
  box.classList.add('show');
  setTimeout(()=> box.classList.remove('show'), 2600);
}

// ===== Import / Export JSON =====
function exportJSON(){
  const payload = {
    participants: state.participants,
    scores: state.scores,
    uniqueRound: state.uniqueRound,
    lastPicked: state.lastPicked,
    skipExcludedOnWheel: state.skipExcludedOnWheel,
    version: 1,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'roue-config.json'; a.click();
  URL.revokeObjectURL(url);
}
function importJSON(file){
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const d = JSON.parse(fr.result);
      state.participants = d.participants || [];
      state.scores = d.scores || {};
      state.uniqueRound = ALWAYS_UNIQUE_ROUND ? true : !!d.uniqueRound;
      state.lastPicked = d.lastPicked || null;
      state.skipExcludedOnWheel = d.skipExcludedOnWheel !== false;
      save();
      if (ALWAYS_UNIQUE_ROUND && els.uniqueRoundChk){
        els.uniqueRoundChk.checked = true; els.uniqueRoundChk.disabled = true;
      }
      renderParticipants(); renderScores(); draw();
      setStatus('Import réussi.');
    } catch(e){ setStatus('Import invalide.'); }
  };
  fr.readAsText(file);
}
function runAutoTest(TRIALS = 10000){
  const names = (state.participants || []).filter(p=>p.active).map(p=>p.name);
  if (!names.length){ setStatus('Autotest: aucun participant actif.'); return; }

  const uniqueSequential = !!state.uniqueRound;
  const counts = Object.fromEntries(names.map(n=>[n,0]));
  let last = null;
  for (let t=0;t<TRIALS;t++){
    const eligible = uniqueSequential ? names.filter(n=>n!==last) : names;
    const pick = eligible[Math.floor(Math.random()*eligible.length)];
    counts[pick]++; last = pick;
  }

  const k = names.length, p = 1/k, expected = TRIALS*p, std = Math.sqrt(TRIALS*p*(1-p));
  let chi2 = 0, maxAbsZ = 0;
  let rows = '<table><thead><tr><th>Nom</th><th>Tirages</th><th>%</th><th>Z</th></tr></thead><tbody>';
  names.forEach(n=>{
    const c = counts[n], z = (c-expected)/std;
    maxAbsZ = Math.max(maxAbsZ, Math.abs(z));
    chi2 += (c-expected)*(c-expected)/expected;
    rows += `<tr><td>${n}</td><td>${c}</td><td>${(c*100/TRIALS).toFixed(2)}%</td><td>${z.toFixed(2)}</td></tr>`;
  });
  rows += '</tbody></table>';

  const summary = `Participants: ${k} • Essais: ${TRIALS} • Attendu/nom: ${expected.toFixed(1)} • Mode séquentiel: ${uniqueSequential?'ON':'OFF'} • χ²≈ ${chi2.toFixed(2)} (ddl=${k-1}) • max |Z|≈ ${maxAbsZ.toFixed(2)}`;
  openTestModal(summary, rows);
}

function playSpin(){
  const a = els.spinAudio; if (!a) return;
  a.currentTime = 0;
  a.loop = true;
  a.volume = 1;
  a.play().catch(()=>{});   // évite l’erreur la toute première fois
}

function playWin(){
  const a = els.winAudio; if (!a) return;
  try {
    a.currentTime = 0;
    a.volume = 1;
    a.play();
  } catch(e){}
}
function fadeOutAndStop(a, ms=250){
  if (!a) return;
  const startVol = a.volume ?? 1;
  const t0 = performance.now();
  function step(t){
    const p = Math.min(1, (t - t0)/ms);
    a.volume = startVol * (1 - p);
    if (p < 1) requestAnimationFrame(step);
    else { a.pause(); a.currentTime = 0; a.volume = startVol; a.loop = false; }
  }
  requestAnimationFrame(step);
}

function openTestModal(summary, bodyHtml){
  els.testSummary.textContent = summary;
  els.testBody.innerHTML = bodyHtml;
  els.testModal.style.display = 'flex';
}
function closeTestModal(){ els.testModal.style.display = 'none'; }


// ===== Événements =====
els.addBtn.addEventListener('click', ()=>{ addParticipant(els.nameInput.value); els.nameInput.value=''; els.nameInput.focus(); });
els.nameInput.addEventListener('keydown', e=>{ if(e.key==='Enter'){ e.preventDefault(); els.addBtn.click(); }});
els.bulkAddBtn.addEventListener('click', ()=>{ addMany(els.bulkArea.value); els.bulkArea.value=''; });
els.clearAllBtn.addEventListener('click', ()=>{ if(confirm('Supprimer tous les participants ?')){ state.participants=[]; state.scores={}; state.lastPicked=null; save(); renderParticipants(); renderScores(); draw(); }});

els.uniqueRoundChk?.addEventListener('change', ()=>{
  // Toujours actif
  els.uniqueRoundChk.checked = true; state.uniqueRound = true; save(); draw(); renderParticipants();
});
els.skipExcludedOnWheelChk?.addEventListener('change', ()=>{
  state.skipExcludedOnWheel = els.skipExcludedOnWheelChk.checked; save(); draw();
});

els.resetRoundBtn.addEventListener('click', resetRound);
els.spinBtn.addEventListener('click', spin);
els.clearScoresBtn.addEventListener('click', clearScores);

els.exportBtn?.addEventListener('click', exportJSON);
els.importInput?.addEventListener('change', e=>{ if(e.target.files && e.target.files[0]) importJSON(e.target.files[0]); e.target.value=''; });

els.tvToggle?.addEventListener('click', async () => {
  const isOn = document.documentElement.getAttribute('data-tv') === 'on';
  if (!isOn) { setTV(true); await enterFullscreen(); } else { setTV(false); await exitFullscreen(); }
});

els.autoTestBtn?.addEventListener('click', ()=> runAutoTest(10000));
els.testClose?.addEventListener('click', closeTestModal);
els.testModal?.addEventListener('click', e => { if (e.target === els.testModal) closeTestModal(); });


// Raccourcis : T=TV, Espace=spin, R=reset, Échap=quitter TV
document.addEventListener('keydown', async (e) => {
  if (isTypingInField(e)) return;          // ⟵ ignore quand on tape dans un champ
  const k = e.key.toLowerCase();

  if (k === 't') { e.preventDefault(); els.tvToggle?.click(); }
  if (k === ' ') { e.preventDefault(); els.spinBtn?.click(); }
  //if (k === 'r') { e.preventDefault(); els.resetRoundBtn?.click(); }
  if (k === 'm') { e.preventDefault(); els.muteToggle?.click?.(); } // si tu as ajouté le mute
});

document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) setTV(false);
});

// ===== Init =====
initTheme();
initMute();
// Mettre à jour l'info de stockage
if (USE_LOCALSTORAGE) {
  const storageInfo = document.getElementById('storageInfo');
  if (storageInfo) storageInfo.textContent = 'État sauvegardé automatiquement (navigateur).';
}
load().then(()=>{
  fitCanvasForTV();
  startIdleSpin();
});
