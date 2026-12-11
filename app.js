const APP_BUILD = '2026-12-11f';
console.log('[Lapsi] build', APP_BUILD, '— grafico della serie già visibile mentre si crea l\'allenamento, non solo dopo "Calcola serie"');

// Autodifesa contro l'HTML in cache: su iPhone, un'icona salvata in Home può
// restare bloccata su un index.html vecchio mentre questo script (grazie al
// cache-busting sull'URL) è sempre l'ultima versione. Se l'HTML non ha gli
// elementi che questa versione del JS si aspetta, va tutto silenziosamente in
// errore — non è mai successo un crash rumoroso, semplicemente i pulsanti non
// fanno più nulla. Qui confrontiamo un marcatore di versione scritto
// nell'HTML con APP_BUILD: se non combaciano, la pagina è in cache e forziamo
// una navigazione vera (non un semplice reload) per andare a riprendere
// l'HTML fresco dal server.
(function ensureFreshHtml() {
  const htmlBuild = document.documentElement.dataset.build;
  if (htmlBuild && htmlBuild !== APP_BUILD) {
    console.warn('[Lapsi] HTML in cache (build', htmlBuild, ') diverso dallo script (build', APP_BUILD, ') — ricarico una copia fresca.');
    location.href = `${location.pathname}?_=${Date.now()}`;
    throw new Error('Pagina in cache: navigazione di ricarica in corso.');
  }
})();

// Chiave nuova: ignora eventuali dati vecchi salvati da versioni precedenti
// sotto 'run-tracker-athletes' (che potrebbero essere obsoleti/incompleti).
const STORAGE_KEY = 'lapsi-athletes';
const ACTIVITY_OPTIONS = [
  { label: '100mt', meters: 100 },
  { label: '800mt', meters: 800 },
  { label: '1km', meters: 1000 },
  { label: '1.2km', meters: 1200 },
  { label: '2km', meters: 2000 },
];
const SUGGESTION_MIN_CHARS = 3;
const MAX_AVATAR_SIZE = 300 * 1024; // 300KB

const form = document.getElementById('athlete-form');
const avatarInput = document.getElementById('avatar');
const avatarPreview = document.getElementById('avatar-preview');
const nameInput = document.getElementById('name');
const surnameInput = document.getElementById('surname');
const militaryInput = document.getElementById('military');
const activityInput = document.getElementById('activity');
const hoursInput = document.getElementById('hours');
const minutesInput = document.getElementById('minutes');
const secondsInput = document.getElementById('seconds');
const tenthsInput = document.getElementById('tenths');
const takeoffFootInput = document.getElementById('takeoffFoot');
const jumpMetersInput = document.getElementById('jumpMeters');
const jumpCmInput = document.getElementById('jumpCm');
const createdDateInput = document.getElementById('createdDate');
const createdTimeInput = document.getElementById('createdTime');
const athletesList = document.getElementById('athletes-list');
const emptyState = document.getElementById('empty-state');
const exportButton = document.getElementById('export-json');
const importButton = document.getElementById('import-json');
const importFileInput = document.getElementById('import-json-file');
const athleteSearchInput = document.getElementById('athlete-search');
const distanceChips = document.getElementById('distance-chips');
const sortChips = document.getElementById('sort-chips');
const outcomeChips = document.getElementById('outcome-chips');
const filtersApplyButton = document.getElementById('filters-apply');
const filtersResetButton = document.getElementById('filters-reset');
const athleteSuggestions = document.getElementById('athlete-suggestions');

const FILTER_DEFAULTS = { distance: 'Tutte', sort: 'az', outcome: 'all', includeDecided: null };
// activeDistance/activeSort = ciò che la lista mostra ora (anche l'anteprima live
// mentre il pannello filtri è aperto). filterSnapshot = valori confermati da
// ripristinare se si chiude senza premere "Applica".
// activeOutcome: 'all' (default) | 'passed' | 'failed' — filtro esplicito per
// vedere SOLO chi ha un dato esito (chip live, come distanza/ordinamento).
// activeIncludeDecided: rilevante solo quando activeOutcome è 'all'. null =
// non ancora scelto (default: chi ha già un esito Superato/Non superato
// resta incluso ma va in fondo alla lista); true = scelto "Sì" all'Applica
// (incluso e mischiato normalmente nell'ordinamento); false = scelto "No"
// (escluso dai risultati).
let activeDistance = FILTER_DEFAULTS.distance;
let activeSort = FILTER_DEFAULTS.sort;
let activeOutcome = FILTER_DEFAULTS.outcome;
let activeIncludeDecided = FILTER_DEFAULTS.includeDecided;
let filterSnapshot = null;

const PAGE_SIZE = 5;
let currentPage = 1;
// Id dell'atleta su cui puntare al prossimo renderEntries() (scelto
// nell'elenco compatto): va in cima alla lista, pagina 1, card già aperta.
let pinnedAthleteId = null;
let athleteCompactActive = false;
const openRegisterButton = document.getElementById('open-register');
const closeRegisterButton = document.getElementById('close-register');
const registerScreen = document.getElementById('register-screen');
const toggleSearchButton = document.getElementById('toggle-search');
const searchPanel = document.getElementById('athlete-search-panel');
const toggleFiltersButton = document.getElementById('toggle-filters');
const filtersPanel = document.getElementById('athlete-filters');

const splashScreen = document.getElementById('splash-screen');
const homeScreen = document.getElementById('home-screen');
const appHeaderWrap = document.getElementById('app-header-wrap');
const militariShell = document.getElementById('militari-shell');
const velocistiShell = document.getElementById('velocisti-shell');
// "Mezzofondo" usa le stesse card, lo stesso codice e lo stesso markup di
// "Master", con dati e DOM separati: la pagina statica contiene solo la
// versione Master, quella di Mezzofondo se ne ricava una copia con gli id
// cambiati (master-* -> mezzofondo-*) e le diciture adattate.
(function cloneMasterSectionForMezzofondo() {
  const shell = document.getElementById('master-shell');
  const register = document.getElementById('master-register-screen');
  if (!shell || !register) {
    return;
  }
  const retarget = (html) => html
    .replace(/(id|for|aria-controls)="master-/g, '$1="mezzofondo-')
    .replace(/atleta master/g, 'atleta di mezzofondo')
    .replace(/Paginazione master/g, 'Paginazione mezzofondo')
    .replace(/(\s)Master(\s*<\/h2>)/g, '$1Mezzofondo$2');
  shell.insertAdjacentHTML('afterend', retarget(shell.outerHTML));
  register.insertAdjacentHTML('afterend', retarget(register.outerHTML));
})();

const masterShell = document.getElementById('master-shell');
const mezzofondoShell = document.getElementById('mezzofondo-shell');
const enterMilitariButton = document.getElementById('enter-militari');
const enterVelocistiButton = document.getElementById('enter-velocisti');
const enterMasterButton = document.getElementById('enter-master');
const enterMezzofondoButton = document.getElementById('enter-mezzofondo');
const menuToggleButton = document.getElementById('menu-toggle');
const mainMenu = document.getElementById('main-menu');
const menuBackdrop = document.getElementById('menu-backdrop');
const trainingNotesFab = document.getElementById('training-notes-fab');
const ripetuteFab = document.getElementById('ripetute-fab');
const sprintFab = document.getElementById('sprint-fab');
const fondoFab = document.getElementById('fondo-fab');

if (splashScreen) {
  setTimeout(() => {
    splashScreen.classList.add('is-hiding');
    setTimeout(() => splashScreen.remove(), 550);
  }, 2800);
}

// Blocco scroll del body dietro le schermate a overlay. Su iOS Safari
// `overflow: hidden` sul body non basta: lo scroll "sfonda" comunque verso il
// contenuto sottostante. Fissare il body con position:fixed lo rende
// realmente immobile; al termine si ripristina l'esatta posizione di scroll.
let bodyScrollLockY = 0;
function lockBodyScroll() {
  bodyScrollLockY = window.scrollY || window.pageYOffset || 0;
  document.body.classList.add('register-open');
  document.body.style.position = 'fixed';
  document.body.style.top = `-${bodyScrollLockY}px`;
  document.body.style.left = '0';
  document.body.style.right = '0';
}
function unlockBodyScroll() {
  document.body.classList.remove('register-open');
  document.body.style.position = '';
  document.body.style.top = '';
  document.body.style.left = '';
  document.body.style.right = '';
  window.scrollTo(0, bodyScrollLockY);
}

// Il menu è un overlay: si apre sopra il contenuto (che resta fermo dietro una
// velina), non lo spinge giù.
function setMenuOpen(open) {
  if (!menuToggleButton || !mainMenu) {
    return;
  }
  setCollapsibleOpen(menuToggleButton, mainMenu, open);
  if (menuBackdrop) {
    menuBackdrop.hidden = !open;
  }
}

// Sezione attiva: 'militari', 'velocisti' o 'master'. Il burger menu e i
// pulsanti della home permettono di passare da una all'altra senza tornare
// alla home. "master" non ha ancora una gestione atleti propria: ospita solo
// il calcolatore "Mezzofondo e fondo".
const SECTION_SHELLS = { militari: militariShell, velocisti: velocistiShell, mezzofondo: mezzofondoShell, master: masterShell };
let currentAppSection = null;

function switchSection(section) {
  if (!SECTION_SHELLS[section]) {
    return;
  }
  homeScreen.hidden = true;
  if (appHeaderWrap) appHeaderWrap.hidden = false;
  Object.entries(SECTION_SHELLS).forEach(([key, shell]) => {
    if (shell) shell.hidden = key !== section;
  });
  currentAppSection = section;
  // Master e Mezzofondo condividono il codice: si passa all'istanza giusta.
  if (section === 'master' || section === 'mezzofondo') {
    masterUse(section);
  }
  setMenuOpen(false);
  document.querySelectorAll('.menu-item[data-section]').forEach((item) => {
    item.classList.toggle('is-active', item.dataset.section === section);
  });
  // Ogni calcolatore vive nella sua sezione: "Programma allenamento" solo nei
  // militari, "Andature sprint" solo tra i velocisti, "Mezzofondo e fondo"
  // solo in Master. "Ripetute brevi" compare sia nei militari (a fianco
  // delle Note) sia in Master (a fianco di Mezzofondo e fondo).
  if (trainingNotesFab) {
    trainingNotesFab.hidden = section !== 'militari';
  }
  if (ripetuteFab) {
    ripetuteFab.hidden = section !== 'militari' && section !== 'master' && section !== 'mezzofondo';
    // Stesso pulsante, due funzioni diverse: nei militari apre il
    // costruttore di allenamenti per tutti gli atleti ("Crea allenamento"),
    // in Master/Mezzofondo resta il vecchio calcolatore ("Ripetute brevi").
    ripetuteFab.setAttribute('aria-label', section === 'militari' ? 'Crea allenamento' : 'Ripetute brevi');
  }
  if (sprintFab) {
    sprintFab.hidden = section !== 'velocisti';
  }
  if (fondoFab) {
    fondoFab.hidden = section !== 'master' && section !== 'mezzofondo';
  }
  window.scrollTo(0, 0);
}

// "Settore giovanile": voce con le categorie ancora non attive come secondo
// livello, sia nella home sia nel menu a tendina.
[['home-group-toggle', 'home-group-sub'], ['menu-group-toggle', 'menu-group-sub']].forEach(([toggleId, subId]) => {
  const toggle = document.getElementById(toggleId);
  const sub = document.getElementById(subId);
  if (!toggle || !sub) {
    return;
  }
  toggle.addEventListener('click', () => {
    const open = sub.hidden;
    sub.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.classList.toggle('is-open', open);
  });
});

if (enterMilitariButton) {
  enterMilitariButton.addEventListener('click', () => switchSection('militari'));
}
if (enterVelocistiButton) {
  enterVelocistiButton.addEventListener('click', () => switchSection('velocisti'));
}
if (enterMasterButton) {
  enterMasterButton.addEventListener('click', () => switchSection('master'));
}
if (enterMezzofondoButton) {
  enterMezzofondoButton.addEventListener('click', () => switchSection('mezzofondo'));
}
document.querySelectorAll('.menu-item[data-section]').forEach((item) => {
  item.addEventListener('click', () => switchSection(item.dataset.section));
});
if (menuToggleButton && mainMenu) {
  menuToggleButton.addEventListener('click', () => {
    setMenuOpen(mainMenu.hidden);
  });
}
if (menuBackdrop) {
  menuBackdrop.addEventListener('click', () => setMenuOpen(false));
}

let currentAvatarData = null;

function pad(value, length = 2) {
  return String(value).padStart(length, '0');
}

function getNowParts() {
  const now = new Date();

  return {
    date: now.toLocaleDateString('it-IT'),
    time: now.toLocaleTimeString('it-IT', { hour12: false }),
    iso: now.toISOString(),
  };
}

function populateInsertionFields() {
  const { date, time } = getNowParts();
  createdDateInput.value = date;
  createdTimeInput.value = time;
}

function normalizeTimeValue(value, max, fallback = 0) {
  const parsed = Number.parseInt(value, 10);

  if (Number.isNaN(parsed)) {
    return fallback;
  }

  if (parsed < 0) {
    return fallback;
  }

  if (parsed > max) {
    return max;
  }

  return parsed;
}

function formatTimeFromParts({ hours, minutes, seconds, tenths }) {
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}.${tenths}`;
}

function formatTime(value = null) {
  const hours = normalizeTimeValue(value !== null ? value.hours : hoursInput.value, 99, 0);
  const minutes = normalizeTimeValue(value !== null ? value.minutes : minutesInput.value, 59, 0);
  const seconds = normalizeTimeValue(value !== null ? value.seconds : secondsInput.value, 59, 0);
  const tenths = normalizeTimeValue(value !== null ? value.tenths : tenthsInput.value, 9, 0);

  return formatTimeFromParts({ hours, minutes, seconds, tenths });
}

function parseTimeParts(timeString) {
  const clean = String(timeString).trim();
  const match = clean.match(/^(\d+):(\d+):(\d+)\.(\d)$/);

  if (!match) {
    return { hours: 0, minutes: 0, seconds: 0, tenths: 0 };
  }

  const [, hours, minutes, seconds, tenths] = match;
  return {
    hours: Number(hours),
    minutes: Number(minutes),
    seconds: Number(seconds),
    tenths: Number(tenths),
  };
}

function parseTimeToSeconds(timeString) {
  const { hours, minutes, seconds, tenths } = parseTimeParts(timeString);
  return hours * 3600 + minutes * 60 + seconds + tenths / 10;
}

function getActivityMeters(activityValue) {
  const selected = ACTIVITY_OPTIONS.find((option) => option.label === activityValue);
  return selected ? selected.meters : 1000;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getInitials(name, surname) {
  const n = (name || '').trim().charAt(0).toUpperCase();
  const s = (surname || '').trim().charAt(0).toUpperCase();
  return (n + s) || '?';
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64String = reader.result;
      // Comprimi se troppo grande
      if (base64String.length > MAX_AVATAR_SIZE) {
        // Se troppo grande, resize l'immagine
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 200;
          canvas.height = 200;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, 200, 200);
          resolve(canvas.toDataURL('image/jpeg', 0.7));
        };
        img.onerror = () => reject(new Error('Errore nel caricamento dell\'immagine'));
        img.src = base64String;
      } else {
        resolve(base64String);
      }
    };
    reader.onerror = () => reject(new Error('Errore nella lettura del file'));
    reader.readAsDataURL(file);
  });
}

function updateAvatarPreview() {
  if (currentAvatarData) {
    avatarPreview.style.backgroundImage = `url('${currentAvatarData}')`;
    avatarPreview.classList.remove('avatar-empty');
    avatarPreview.innerHTML = '';
  } else {
    const name = nameInput.value.trim();
    const surname = surnameInput.value.trim();
    if (name || surname) {
      avatarPreview.classList.remove('avatar-empty');
      avatarPreview.innerHTML = `<span class="avatar-initials">${getInitials(name, surname)}</span>`;
      avatarPreview.style.backgroundImage = '';
    } else {
      avatarPreview.classList.add('avatar-empty');
      avatarPreview.innerHTML = '<span class="avatar-placeholder">+</span>';
      avatarPreview.style.backgroundImage = '';
    }
  }
}

function getAthleteTimeRecords(athlete) {
  const times = Array.isArray(athlete.times) ? athlete.times : [];

  return [...times].sort((a, b) => {
    const aDate = new Date(a.createdAt || 0).getTime();
    const bDate = new Date(b.createdAt || 0).getTime();
    return aDate - bDate;
  });
}

function getLatestAthleteTime(athlete) {
  const times = getAthleteTimeRecords(athlete);
  return times.length ? times[times.length - 1] : null;
}

function getBestAthleteTime(athlete) {
  const times = getAthleteTimeRecords(athlete)
    .filter((record) => record.activity !== 'Salto in alto' && parseTimeToSeconds(record.time) > 0);

  if (!times.length) {
    return null;
  }

  return times.reduce((best, current) => (
    parseTimeToSeconds(current.time) < parseTimeToSeconds(best.time) ? current : best
  ));
}

function getBestAthleteJump(athlete) {
  const jumps = getAthleteTimeRecords(athlete)
    .filter((record) => record.activity === 'Salto in alto' && parseFloat(record.jumpHeight || 0) > 0);

  if (!jumps.length) {
    return null;
  }

  return jumps.reduce((best, current) => (
    parseFloat(current.jumpHeight || 0) > parseFloat(best.jumpHeight || 0) ? current : best
  ));
}

function normalizeAthlete(entry) {
  if (!entry || typeof entry !== 'object') {
    return null;
  }

  // Esito del concorso: null = in corso (default), 'passed' = superato,
  // 'failed' = non superato. competitionAskedOn tiene la data (YYYY-MM-DD)
  // dell'ultima volta che il popup automatico del giorno-dopo è stato
  // mostrato/rimandato con "Non lo so ancora", per non richiederlo più volte
  // lo stesso giorno.
  const competitionResult = entry.competitionResult === 'passed' || entry.competitionResult === 'failed'
    ? entry.competitionResult
    : null;
  const competitionAskedOn = entry.competitionAskedOn || null;

  if (Array.isArray(entry.times)) {
    const times = entry.times.map((timeEntry) => ({
      ...timeEntry,
      id: timeEntry.id || `${entry.id || 'time'}-${Math.random().toString(36).slice(2, 8)}`,
    }));
    return {
      id: entry.id || `athlete-${Math.random().toString(36).slice(2, 8)}`,
      name: entry.name || '',
      surname: entry.surname || '',
      military: entry.military || '',
      activity: entry.activity || '1km',
      avatar: entry.avatar || null,
      notes: normalizeNotes(entry.notes, entry.notesSavedAt),
      competitionResult,
      competitionAskedOn,
      // Data del concorso: campo indipendente dell'atleta, non di un singolo
      // risultato — nessuna relazione con i tempi. Per i dati salvati prima
      // di questa modifica (quando viveva sull'ultimo risultato) si eredita
      // da lì una volta sola, solo se l'atleta non ha già un suo valore.
      concorsoDate: entry.concorsoDate || migrateConcorsoDateFromTimes(times),
      times,
    };
  }

  if (entry.time || entry.date || entry.activity || entry.createdAt) {
    return {
      id: entry.id || `athlete-${Math.random().toString(36).slice(2, 8)}`,
      name: entry.name || '',
      surname: entry.surname || '',
      military: entry.military || '',
      activity: entry.activity || '1km',
      avatar: entry.avatar || null,
      notes: normalizeNotes(entry.notes, entry.notesSavedAt),
      competitionResult,
      competitionAskedOn,
      concorsoDate: entry.concorsoDate || '',
      times: [{
        id: entry.id || `time-${Math.random().toString(36).slice(2, 8)}`,
        activity: entry.activity || '1km',
        time: entry.time || '00:00:00.0',
        date: entry.date || '',
        timeInserted: entry.timeInserted || '',
        createdAt: entry.createdAt || new Date().toISOString(),
      }],
    };
  }

  return null;
}

// Migrazione una tantum: prima della v2026-10-06 la data di concorso viveva
// sull'ultimo risultato invece che sull'atleta. Se non c'è ancora un
// concorsoDate proprio, lo eredita da lì (il più recente per createdAt).
function migrateConcorsoDateFromTimes(times) {
  if (!Array.isArray(times) || !times.length) {
    return '';
  }
  const sorted = [...times].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
  const latest = sorted[sorted.length - 1];
  return latest && latest.concorsoDate ? latest.concorsoDate : '';
}

let cachedEntries = [];

function getAthletes() {
  return [...cachedEntries];
}

// Persistenza: store locale del browser (localStorage). Funziona identico in
// locale (via server.py come semplice file server) e su hosting statico tipo
// GitHub Pages. Al primo avvio, se lo store è vuoto, semina i dati dal file
// statico athletes-data.json incluso nel repo.
function persistEntries(entries) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch (error) {
    console.error('Impossibile salvare in localStorage:', error);
  }
}

async function readEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      const normalized = Array.isArray(parsed) ? parsed.map(normalizeAthlete).filter(Boolean) : [];
      cachedEntries = normalized;
      return normalized;
    }
  } catch (error) {
    console.warn('localStorage non leggibile, provo il seed dal file:', error);
  }

  // Primo avvio (o store non disponibile): semina da athletes-data.json.
  try {
    const response = await fetch('./athletes-data.json', { cache: 'no-store' });
    if (response.ok) {
      const data = await response.json();
      const normalized = Array.isArray(data) ? data.map(normalizeAthlete).filter(Boolean) : [];
      cachedEntries = normalized;
      persistEntries(normalized);
      return normalized;
    }
  } catch (error) {
    console.warn('Seed athletes-data.json non disponibile:', error);
  }

  cachedEntries = [];
  return [];
}

async function saveEntries(entries) {
  cachedEntries = entries;
  persistEntries(entries);
}

function getSuggestionQueries() {
  const nameQuery = (nameInput.value || '').trim().toLowerCase();
  const surnameQuery = (surnameInput ? surnameInput.value || '' : '').trim().toLowerCase();
  return {
    nameQuery: nameQuery.length >= SUGGESTION_MIN_CHARS ? nameQuery : '',
    surnameQuery: surnameQuery.length >= SUGGESTION_MIN_CHARS ? surnameQuery : '',
  };
}

function findMatchingAthletes() {
  const { nameQuery, surnameQuery } = getSuggestionQueries();

  if (!nameQuery && !surnameQuery) {
    return [];
  }

  return getAthletes().filter((athlete) => {
    const name = (athlete.name || '').toLowerCase();
    const surname = (athlete.surname || '').toLowerCase();
    const full = `${name} ${surname}`;
    // match come sottostringa contigua, valutando i due campi in modo indipendente
    const nameHit = nameQuery && (name.includes(nameQuery) || full.includes(nameQuery));
    const surnameHit = surnameQuery && (surname.includes(surnameQuery) || full.includes(surnameQuery));
    return nameHit || surnameHit;
  }).slice(0, 5);
}

function highlightMatch(text, query) {
  const value = String(text || '');
  if (!query) {
    return escapeHtml(value);
  }
  const index = value.toLowerCase().indexOf(query);
  if (index === -1) {
    return escapeHtml(value);
  }
  const before = value.slice(0, index);
  const hit = value.slice(index, index + query.length);
  const after = value.slice(index + query.length);
  return `${escapeHtml(before)}<mark class="sugg-mark">${escapeHtml(hit)}</mark>${escapeHtml(after)}`;
}

function renderSuggestions() {
  const matches = findMatchingAthletes();
  const { nameQuery, surnameQuery } = getSuggestionQueries();

  if (!matches.length) {
    athleteSuggestions.hidden = true;
    athleteSuggestions.innerHTML = '';
    return;
  }

  athleteSuggestions.hidden = false;
  athleteSuggestions.innerHTML = matches.map((athlete) => `
    <button type="button" class="suggestion-item" data-athlete-id="${athlete.id}">
      <strong>${highlightMatch(athlete.name, nameQuery || surnameQuery)} ${highlightMatch(athlete.surname, surnameQuery || nameQuery)}</strong>
      <small>${escapeHtml(athlete.military || 'Nessun corpo')}</small>
    </button>
  `).join('');
}

function hideSuggestions() {
  athleteSuggestions.hidden = true;
  athleteSuggestions.innerHTML = '';
}

// Click su un suggerimento in registrazione: è un atleta già esistente, quindi
// chiudo la registrazione e apro direttamente la sua scheda in modifica.
function openEditFormFor(athleteId) {
  const entry = getAthletes().find((e) => e.id === athleteId);
  if (!entry) {
    return;
  }

  hideSuggestions();
  closeRegisterScreen();

  const findEditButton = () => athletesList.querySelector(`.edit-btn[data-id="${athleteId}"]`);
  let editButton = findEditButton();

  if (!editButton) {
    // la card potrebbe essere nascosta da un filtro attivo o non ancora caricata:
    // azzero i filtri e mi assicuro che l'atleta sia tra quelli visibili.
    athleteSearchInput.value = '';
    const searchClearBtn = document.getElementById('athlete-search-clear');
    if (searchClearBtn) searchClearBtn.hidden = true;
    activeDistance = FILTER_DEFAULTS.distance;
    activeSort = FILTER_DEFAULTS.sort;
    activeOutcome = FILTER_DEFAULTS.outcome;
    activeIncludeDecided = FILTER_DEFAULTS.includeDecided;
    syncFilterChips();
    const targetIdx = getFilteredEntries().findIndex((a) => a.id === athleteId);
    currentPage = targetIdx >= 0 ? Math.floor(targetIdx / PAGE_SIZE) + 1 : 1;
    renderEntries();
    editButton = findEditButton();
  }

  if (editButton) {
    editButton.click();
    const item = editButton.closest('.athlete-item');
    if (item) {
      item.scrollIntoView({ block: 'center' });
    }
  }
}

function getFilteredEntries() {
  const athletes = cachedEntries;
  const query = athleteSearchInput.value.trim().toLowerCase();
  const activityFilter = activeDistance;
  const sortValue = activeSort;

  const filtered = athletes.filter((athlete) => {
    const runRecords = Array.isArray(athlete.times) ? athlete.times : [];
    const activityMatch = activityFilter === 'Tutte'
      || runRecords.some((record) => record.activity === activityFilter)
      || athlete.activity === activityFilter;
    // ricerca solo su nome/cognome, come sottostringa contigua (niente corpo militare)
    const name = (athlete.name || '').toLowerCase();
    const surname = (athlete.surname || '').toLowerCase();
    const searchMatch = !query
      || name.includes(query)
      || surname.includes(query)
      || `${name} ${surname}`.includes(query);
    // Filtro esplicito "Superati"/"Non superati": mostra SOLO quello stato,
    // a prescindere dal toggle Sì/No dell'Applica (che ha senso solo con
    // "Tutti", dove l'inclusione dei decisi è ambigua per definizione).
    const outcomeMatch = activeOutcome === 'all' || athlete.competitionResult === activeOutcome;
    // Scelto "No" all'Applica (solo con "Tutti"): chi ha già un esito
    // (Superato/Non superato) esce del tutto dai risultati, non solo in coda.
    const decidedMatch = activeOutcome !== 'all' || activeIncludeDecided !== false || !athlete.competitionResult;
    return activityMatch && searchMatch && outcomeMatch && decidedMatch;
  });

  // A parità di tempo/misura/data, si va in ordine alfabetico per nome e cognome.
  const alphaCompare = (a, b) => {
    const aName = `${a.name} ${a.surname}`.trim().toLowerCase();
    const bName = `${b.name} ${b.surname}`.trim().toLowerCase();
    return aName.localeCompare(bName, 'it');
  };

  filtered.sort((a, b) => {
    if (sortValue === 'az' || sortValue === 'za') {
      const cmp = alphaCompare(a, b);
      return sortValue === 'az' ? cmp : -cmp;
    }

    if (sortValue === 'recent' || sortValue === 'oldest') {
      const aDate = new Date(getLatestAthleteTime(a)?.createdAt || 0).getTime();
      const bDate = new Date(getLatestAthleteTime(b)?.createdAt || 0).getTime();
      const cmp = sortValue === 'recent' ? bDate - aDate : aDate - bDate;
      return cmp !== 0 ? cmp : alphaCompare(a, b);
    }

    if (sortValue === 'bestjump' || sortValue === 'worstjump') {
      const aBest = getBestAthleteJump(a);
      const bBest = getBestAthleteJump(b);
      const aHeight = aBest ? parseFloat(aBest.jumpHeight || 0) : -1;
      const bHeight = bBest ? parseFloat(bBest.jumpHeight || 0) : -1;
      const cmp = sortValue === 'bestjump' ? bHeight - aHeight : aHeight - bHeight;
      return cmp !== 0 ? cmp : alphaCompare(a, b);
    }

    if (sortValue === 'concorso-near' || sortValue === 'concorso-far') {
      // Senza data di concorso non si può dire "vicino" o "lontano": in
      // fondo all'elenco in entrambi i casi, qualunque sia la direzione.
      const aTs = parseItDate(a.concorsoDate || '');
      const bTs = parseItDate(b.concorsoDate || '');
      if (aTs === null && bTs === null) return alphaCompare(a, b);
      if (aTs === null) return 1;
      if (bTs === null) return -1;
      const cmp = sortValue === 'concorso-near' ? aTs - bTs : bTs - aTs;
      return cmp !== 0 ? cmp : alphaCompare(a, b);
    }

    const aBest = getBestAthleteTime(a);
    const bBest = getBestAthleteTime(b);
    const aSeconds = aBest ? parseTimeToSeconds(aBest.time) : Number.MAX_SAFE_INTEGER;
    const bSeconds = bBest ? parseTimeToSeconds(bBest.time) : Number.MAX_SAFE_INTEGER;
    const cmp = sortValue === 'worst' ? bSeconds - aSeconds : aSeconds - bSeconds;
    return cmp !== 0 ? cmp : alphaCompare(a, b);
  });

  // Finché non si sceglie esplicitamente "Sì" all'Applica, chi ha già un
  // esito (Superato/Non superato) resta incluso ma va sempre in fondo,
  // qualunque sia l'ordinamento attivo (con "No" sono già stati esclusi sopra,
  // quindi qui "decided" è vuoto e la partizione è un no-op). Con un filtro
  // esplicito "Superati"/"Non superati" i risultati condividono già lo stesso
  // esito: la partizione non serve (e comunque non farebbe nulla).
  if (activeOutcome === 'all' && activeIncludeDecided !== true) {
    const pending = filtered.filter((athlete) => !athlete.competitionResult);
    const decided = filtered.filter((athlete) => athlete.competitionResult);
    return [...pending, ...decided];
  }

  return filtered;
}

function createEditForm(entry) {
  const editForm = document.createElement('form');
  editForm.className = 'edit-form';
  editForm.hidden = true;
  editForm.dataset.id = entry.id;

  const runningActivity = ACTIVITY_OPTIONS.some((opt) => opt.label === entry.activity)
    ? entry.activity
    : '1km';
  const activityOptions = ACTIVITY_OPTIONS
    .map((opt) => `<option value="${opt.label}" ${opt.label === runningActivity ? 'selected' : ''}>${opt.label}</option>`)
    .join('');
  const w = (suffix) => `w-${entry.id}-${suffix}`;

  // Piede di stacco preselezionato = quello scelto la prima volta (primo salto
  // registrato con un piede), così se non lo si tocca resta quello di sempre.
  const firstJumpWithFoot = getAthleteTimeRecords(entry)
    .find((record) => record.activity === 'Salto in alto' && record.takeoffFoot);
  const defaultTakeoffFoot = firstJumpWithFoot ? firstJumpWithFoot.takeoffFoot : '';

  // Data del concorso: campo dell'atleta, indipendente dai risultati.
  const concorsoNativeValue = (() => {
    const ts = parseItDate(entry.concorsoDate || '');
    if (ts === null) {
      return '';
    }
    const d = new Date(ts);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  })();
  const resultDateField = (prefix) => resultDateFieldHtml(prefix);

  const dateParts = (value) => {
    const parts = String(value || '').split('/');
    return { gg: parts[0] || '', mo: parts[1] || '', yy: (parts[2] || '').slice(-2) };
  };

  const pastDateCells = (record) => {
    const dp = dateParts(record.date);
    return `
      <div class="edit-past-cells">
        <span class="edit-past-tag">Data</span>
        <span class="mini-group">
          <input class="mini-input" data-f="gg" type="number" min="1" max="31" inputmode="numeric" value="${escapeHtml(dp.gg)}" aria-label="giorno" />
          <b>/</b>
          <input class="mini-input" data-f="mo" type="number" min="1" max="12" inputmode="numeric" value="${escapeHtml(dp.mo)}" aria-label="mese" />
          <b>/</b>
          <input class="mini-input" data-f="yy" type="number" min="0" max="99" inputmode="numeric" value="${escapeHtml(dp.yy)}" aria-label="anno" />
        </span>
      </div>
    `;
  };

  const trashIcon = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/></svg>';
  const undoIcon = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-1"/></svg>';
  const confirmIcon = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l5 5L20 6"/></svg>';

  const pastRow = (record, kind, cellsHtml) => `
    <div class="edit-past-row" data-record-id="${escapeHtml(record.id)}" data-kind="${kind}">
      <div class="edit-past-fields">
        ${cellsHtml}
        ${pastDateCells(record)}
      </div>
      <button type="button" class="past-del-btn" aria-label="Elimina questo risultato">
        <span class="ic ic-del" aria-hidden="true">${trashIcon}</span>
        <span class="ic ic-undo" aria-hidden="true">${undoIcon}</span>
      </button>
      <button type="button" class="past-del-confirm-btn" aria-label="Elimina definitivamente" title="Elimina definitivamente">
        ${confirmIcon}
      </button>
    </div>
  `;

  const pastRunRow = (record) => {
    const tp = parseTimeParts(record.time);
    return pastRow(record, 'run', `
      <div class="edit-past-cells">
        <span class="edit-past-tag">${escapeHtml(record.activity || 'Corsa')}</span>
        <span class="mini-group">
          <input class="mini-input" data-f="h" type="number" min="0" max="99" inputmode="numeric" value="${pad(tp.hours)}" aria-label="ore" />
          <b>:</b>
          <input class="mini-input" data-f="m" type="number" min="0" max="59" inputmode="numeric" value="${pad(tp.minutes)}" aria-label="minuti" />
          <b>:</b>
          <input class="mini-input" data-f="s" type="number" min="0" max="59" inputmode="numeric" value="${pad(tp.seconds)}" aria-label="secondi" />
          <b>.</b>
          <input class="mini-input mini-input-sm" data-f="d" type="number" min="0" max="9" inputmode="numeric" value="${tp.tenths}" aria-label="decimi" />
        </span>
      </div>
    `);
  };

  const pastJumpRow = (record) => {
    const [jm = '0', jcm = '00'] = String(record.jumpHeight || '0.00').split('.');
    return pastRow(record, 'jump', `
      <div class="edit-past-cells">
        <span class="edit-past-tag">Alto</span>
        <span class="mini-group">
          <input class="mini-input" data-f="jm" type="number" min="0" max="3" inputmode="numeric" value="${escapeHtml(jm)}" aria-label="metri" />
          <b>.</b>
          <input class="mini-input" data-f="jcm" type="number" min="0" max="99" step="5" inputmode="numeric" value="${escapeHtml(jcm)}" aria-label="centimetri" />
          <b>m</b>
        </span>
      </div>
    `);
  };

  const pastRecords = getAthleteTimeRecords(entry);
  const pastRuns = pastRecords.filter((record) => record.activity !== 'Salto in alto');
  const pastJumps = pastRecords.filter((record) => record.activity === 'Salto in alto');

  // Sezioni a fisarmonica: collassate di default, un click sull'intestazione
  // apre quella sezione e chiude le altre (vedi wiring su .edit-section-toggle).
  const sectionWrap = editSectionWrap;

  const pastSection = (pastRuns.length || pastJumps.length) ? sectionWrap('Modifica risultati precedenti', `
      <div class="edit-subgroup">
        <div class="edit-subtitle">Corsa</div>
        ${pastRuns.length ? pastRuns.map(pastRunRow).join('') : '<div class="edit-past-empty">Nessun risultato</div>'}
      </div>
      <div class="edit-subgroup">
        <div class="edit-subtitle">Salto in alto</div>
        ${pastJumps.length ? pastJumps.map(pastJumpRow).join('') : '<div class="edit-past-empty">Nessun risultato</div>'}
      </div>
  `) : '';

  const anagraficaBody = `
      <div class="field-row">
        <div class="field-group">
          <label>Nome</label>
          <input name="edit-name" type="text" value="${escapeHtml(entry.name)}" />
        </div>
        <div class="field-group">
          <label>Cognome</label>
          <input name="edit-surname" type="text" value="${escapeHtml(entry.surname)}" />
        </div>
      </div>
      <div class="field-row-avatar">
        <div class="field-group avatar-field">
          <label>Foto profilo</label>
          <div class="avatar-edit-wrapper">
            <input class="edit-avatar-input" type="file" accept="image/*" />
            <div class="avatar-circle avatar-edit-circle">
              ${entry.avatar
                ? ''
                : `<span class="avatar-initials">${escapeHtml(getInitials(entry.name, entry.surname))}</span>`
              }
              <span class="avatar-cam" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 8h3l1.6-2h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
                  <circle cx="12" cy="13" r="3.2" />
                </svg>
              </span>
            </div>
          </div>
        </div>
        <div class="field-group">
          <label>Corpo militare</label>
          <select name="edit-military">
            <option value="">Seleziona</option>
            <option value="Polizia" ${entry.military === 'Polizia' ? 'selected' : ''}>Polizia</option>
            <option value="Carabinieri" ${entry.military === 'Carabinieri' ? 'selected' : ''}>Carabinieri</option>
            <option value="Finanza" ${entry.military === 'Finanza' ? 'selected' : ''}>Finanza</option>
            <option value="Vigili del fuoco" ${entry.military === 'Vigili del fuoco' ? 'selected' : ''}>Vigili del fuoco</option>
            <option value="Aeronautica" ${entry.military === 'Aeronautica' ? 'selected' : ''}>Aeronautica</option>
            <option value="Marina" ${entry.military === 'Marina' ? 'selected' : ''}>Marina</option>
            <option value="Gendarmeria" ${entry.military === 'Gendarmeria' ? 'selected' : ''}>Gendarmeria</option>
            <option value="Esercito" ${entry.military === 'Esercito' ? 'selected' : ''}>Esercito</option>
          </select>
        </div>
      </div>
      <div class="field-group">
        <label>Data del concorso</label>
        <input class="native-date" name="edit-concorso-date" type="date" value="${concorsoNativeValue}" />
      </div>
  `;

  const risultatiBody = `
      <div class="field-group">
        <label>Corsa</label>
        <select name="edit-new-activity">${activityOptions}</select>
        <div class="seg-input" role="group" aria-label="Nuovo tempo di corsa">
          <div class="seg-field">
            <span class="seg-label">h</span>
            <input class="seg-cell" name="edit-nt-hours" type="text" inputmode="numeric" maxlength="2" data-max="99" value="00" aria-label="ore" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" />
          </div>
          <span class="seg-colon">:</span>
          <div class="seg-field">
            <span class="seg-label">min</span>
            <input class="seg-cell" name="edit-nt-minutes" type="text" inputmode="numeric" maxlength="2" data-max="59" value="00" aria-label="minuti" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" />
          </div>
          <span class="seg-colon">:</span>
          <div class="seg-field">
            <span class="seg-label">sec</span>
            <input class="seg-cell" name="edit-nt-seconds" type="text" inputmode="numeric" maxlength="2" data-max="59" value="00" aria-label="secondi" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" />
          </div>
          <span class="seg-colon">.</span>
          <div class="seg-field">
            <span class="seg-label">dec</span>
            <input class="seg-cell seg-cell-narrow" name="edit-nt-tenths" type="text" inputmode="numeric" maxlength="1" data-max="9" value="0" aria-label="decimi" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" />
          </div>
        </div>
        ${resultDateField('nt')}
      </div>
      <div class="field-group field-group-jump">
        <label>Salto in alto</label>
        <select name="edit-new-foot">
          <option value="" ${defaultTakeoffFoot === '' ? 'selected' : ''}>Piede di stacco</option>
          <option value="Sinistro" ${defaultTakeoffFoot === 'Sinistro' ? 'selected' : ''}>Sinistro</option>
          <option value="Centrale" ${defaultTakeoffFoot === 'Centrale' ? 'selected' : ''}>Centrale</option>
          <option value="Destro" ${defaultTakeoffFoot === 'Destro' ? 'selected' : ''}>Destro</option>
        </select>
        <div class="ruler" data-min="0" data-max="250" data-step="5" aria-label="Nuova altezza salto">
          <div class="ruler-readout"><span class="ruler-value">—</span><span class="ruler-unit">m</span></div>
          <div class="ruler-viewport">
            <div class="ruler-strip"></div>
            <span class="ruler-needle" aria-hidden="true"></span>
          </div>
          <input type="hidden" class="ruler-m" name="edit-nh-m" value="0" />
          <input type="hidden" class="ruler-cm" name="edit-nh-cm" value="0" />
        </div>
        ${resultDateField('nh')}
      </div>
  `;

  editForm.innerHTML = `
    ${sectionWrap('Anagrafica', anagraficaBody)}
    ${sectionWrap('Aggiungi risultati', risultatiBody)}
    ${pastSection}

    <div class="edit-actions">
      <button type="submit" class="primary-btn save-edit-btn">Salva</button>
      <button type="button" class="secondary-btn cancel-edit-btn">Annulla</button>
    </div>
  `;

  // Set avatar image if exists
  const avatarCircle = editForm.querySelector('.avatar-edit-circle');
  if (entry.avatar) {
    avatarCircle.style.backgroundImage = `url('${entry.avatar}')`;
    avatarCircle.querySelector('.avatar-initials')?.remove();
  }

  // Avatar input handler for edit form
  const avatarInput = editForm.querySelector('.edit-avatar-input');
  let editAvatarData = entry.avatar || null;

  avatarInput.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (file) {
      try {
        editAvatarData = await fileToBase64(file);
        editForm.dataset.editAvatarData = editAvatarData;
        avatarCircle.style.backgroundImage = `url('${editAvatarData}')`;
        avatarCircle.querySelector('.avatar-initials')?.remove();
      } catch (error) {
        console.error('Errore nel caricamento dell\'avatar:', error);
        alert('Errore nel caricamento dell\'immagine. Prova un file più piccolo.');
        avatarInput.value = '';
      }
    }
  });

  avatarCircle.addEventListener('click', () => {
    avatarInput.click();
  });

  // Store the original avatar in the form for fallback
  editForm.dataset.editAvatarData = editAvatarData || '';

  // "Setta data del risultato": la checkbox mostra/nasconde il date picker del
  // nuovo risultato (corsa o salto).
  editForm.querySelectorAll('.result-date-toggle input[type="checkbox"]').forEach((checkbox) => {
    const field = checkbox.closest('.field-group').querySelector('.result-date-field');
    if (!field) {
      return;
    }
    checkbox.addEventListener('change', () => {
      field.hidden = !checkbox.checked;
      if (checkbox.checked) {
        field.focus();
      }
    });
  });

  return editForm;
}

function formatConcorsoDate() {
  const dayInput = document.getElementById('concorsoDay');
  const monthInput = document.getElementById('concorsoMonth');
  const yearInput = document.getElementById('concorsoYear');

  if (!dayInput || !monthInput || !yearInput) {
    return '';
  }

  // Se il campo è rimasto vuoto (nessuna data scelta in registrazione), non
  // si assume "oggi": si salva un segnaposto che ricorda di aggiornarla dopo,
  // dalla sezione di modifica.
  const day = dayInput.value.trim();
  const month = monthInput.value.trim();
  const year = yearInput.value.trim();
  if (!day && !month && !year) {
    return '--/--/--';
  }

  return `${pad(Number(day) || 0)}/${pad(Number(month) || 0)}/${pad(Number(year) || 0)}`;
}

function formatJumpHeight() {
  const metersInput = document.getElementById('jumpMeters');
  const cmInput = document.getElementById('jumpCm');

  if (!metersInput || !cmInput) {
    return '';
  }

  return `${Number(metersInput.value) || 0}.${pad(Number(cmInput.value) || 0)}`;
}

function highJumpIcon(size = 14) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false">`
    + '<line x1="6" y1="22" x2="6.8" y2="9" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'
    + '<line x1="17.6" y1="15" x2="18" y2="6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
    + '<line x1="4.6" y1="10.5" x2="19" y2="5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'
    + '</svg>';
}

function runnerIcon(size = 15) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">`
    + '<circle cx="16.5" cy="5" r="2.3" fill="currentColor" stroke="none"/>'
    + '<path d="M14.2 8.8 9.5 14"/>'
    + '<path d="M9.5 14 13.5 16.5 11 21.5"/>'
    + '<path d="M9.5 14 5 15 2.5 12"/>'
    + '<path d="M13.6 9.4 16.8 9.8 15.4 12.6"/>'
    + '<path d="M13.6 9.4 10.6 8.6 9 11"/>'
    + '</svg>';
}

function calendarIcon(size = 12) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2">`
    + '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/>'
    + '<line x1="3.5" y1="9.5" x2="20.5" y2="9.5"/>'
    + '<line x1="8" y1="3" x2="8" y2="6.5" stroke-linecap="round"/>'
    + '<line x1="16" y1="3" x2="16" y2="6.5" stroke-linecap="round"/>'
    + '</svg>';
}

function hourglassIcon(size = 14) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">`
    + '<path d="M6 3h12"/>'
    + '<path d="M6 21h12"/>'
    + '<path d="M7 3v3.5c0 1.4.9 2.6 2.3 3.3L12 11l2.7-1.2C16.1 9.1 17 7.9 17 6.5V3"/>'
    + '<path d="M7 21v-3.5c0-1.4.9-2.6 2.3-3.3L12 13l2.7 1.2c1.4.7 2.3 1.9 2.3 3.3V21"/>'
    + '</svg>';
}

function thumbsUpIcon(size = 14) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">`
    + '<path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14z"/>'
    + '<path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/>'
    + '</svg>';
}

function thumbsDownIcon(size = 14) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">`
    + '<path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10z"/>'
    + '<path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"/>'
    + '</svg>';
}

function reloadIcon(size = 14) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">`
    + '<path d="M20 11A8 8 0 104 13"/>'
    + '<path d="M20 5v6h-6"/>'
    + '</svg>';
}

// Stesso scudo usato per "C. Militari" nella home, riusato sulla pill del
// corpo militare in ogni card.
function militaryShieldIcon(size = 11) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">`
    + '<path d="M12 2 4 5v6c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V5l-8-3z"/>'
    + '</svg>';
}

// Data odierna in formato input[type=date] (yyyy-mm-dd), per precompilare i
// date picker dei form di modifica.
function todayNativeDateValue() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Checkbox "Cambia data del risultato" (casella custom con spunta) + date
// picker nascosto sotto: condivisa tra il form di modifica atleti militari e
// quello dei velocisti.
// Sezione a fisarmonica dei form di modifica: intestazione cliccabile (con
// chevron) + corpo collassabile. Condivisa tra atleti e velocisti — l'apertura
// esclusiva delle sezioni è gestita da toggleEditSection.
function editSectionWrap(title, bodyHtml) {
  const chevron = '<svg class="edit-section-chevron" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
  return `
    <div class="edit-section">
      <button type="button" class="edit-section-toggle" aria-expanded="false">
        <span class="edit-section-title">${title}</span>
        ${chevron}
      </button>
      <div class="edit-section-body" hidden>
        ${bodyHtml}
      </div>
    </div>
  `;
}

function resultDateFieldHtml(prefix, todayNativeValue = todayNativeDateValue()) {
  const checkIcon = '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l5 5L20 6"/></svg>';
  return `
    <label class="result-date-toggle">
      <input type="checkbox" class="result-date-checkbox" name="edit-${prefix}-setdate" />
      <span class="result-date-box" aria-hidden="true">${checkIcon}</span>
      <span class="result-date-text">Cambia data del risultato</span>
    </label>
    <input class="native-date result-date-field" name="edit-${prefix}-date" type="date" value="${todayNativeValue}" hidden />
  `;
}

// Legge il valore di "Cambia data del risultato" per un prefisso di campo del
// form di modifica: se flaggata restituisce la data scelta (date/iso/label
// breve), altrimenti la data/ora corrente. Condivisa tra atleti e velocisti.
function resultDateFrom(editForm, prefix, now) {
  const checkbox = editForm.querySelector(`[name="edit-${prefix}-setdate"]`);
  const field = editForm.querySelector(`[name="edit-${prefix}-date"]`);
  if (!checkbox || !checkbox.checked || !field || !field.value) {
    return { date: now.date, iso: now.iso, concorso: shortYearDate(now.date) };
  }
  const [year, month, day] = field.value.split('-').map(Number);
  const localDate = `${pad(day)}/${pad(month)}/${year}`;
  const ts = new Date(year, month - 1, day, 12, 0, 0).getTime();
  return { date: localDate, iso: new Date(ts).toISOString(), concorso: shortYearDate(localDate) };
}

function targetIcon(size = 12) {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2">`
    + '<circle cx="12" cy="12" r="9"/>'
    + '<circle cx="12" cy="12" r="5"/>'
    + '<circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>'
    + '</svg>';
}

function takeoffFootIcon(foot) {
  const on = 'fill:var(--primary);stroke:var(--primary);stroke-width:1.2;stroke-linejoin:round';
  const off = 'fill:none;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round';
  const foeven = (selected) => `style="${selected ? on : off}"`;
  const single = (x, selected) => `<g transform="translate(${x} 0)" ${foeven(selected)}>`
    + '<ellipse cx="6.5" cy="7" rx="5.4" ry="6.4"/>'
    + '<ellipse cx="6.5" cy="17.4" rx="3.9" ry="3.4"/>'
    + '</g>';

  // "Centrale": entrambi i piedi colorati (stacco simmetrico).
  const leftOn = foot === 'Sinistro' || foot === 'Centrale';
  const rightOn = foot === 'Destro' || foot === 'Centrale';

  return '<svg class="foot-icon" viewBox="0 0 32 22" width="34" height="22" aria-hidden="true" focusable="false">'
    + single(2, leftOn)
    + single(17, rightOn)
    + '</svg>';
}

function shortYearDate(dateStr) {
  const parts = String(dateStr).split('/');
  if (parts.length === 3 && parts[2].length === 4) {
    parts[2] = parts[2].slice(2);
  }
  return parts.join('/');
}

function parseItDate(dateStr) {
  const match = String(dateStr).match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!match) {
    return null;
  }
  let [, day, month, year] = match;
  year = Number(year);
  if (year < 100) {
    year += 2000;
  }
  return new Date(year, Number(month) - 1, Number(day)).getTime();
}

// yyyy-mm-dd (valore nativo di <input type="date">) -> dd/mm/yyyy, lo stesso
// formato usato ovunque nell'app (getNowParts/parseItDate) — così le date
// dei risultati gara restano ordinabili/confrontabili con lo stesso codice.
function isoDateToIt(iso) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return '';
  }
  const [, y, m, d] = match;
  return `${d}/${m}/${y}`;
}

// dd/mm/yyyy (o dd/mm/yy, come shortYearDate) -> yyyy-mm-dd, per precompilare
// <input type="date"> con una data già salvata — es. la data originale di
// un allenamento, riaprendolo per modificarlo.
function itDateToIso(it) {
  const match = String(it || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!match) {
    return '';
  }
  let [, d, m, y] = match;
  if (y.length < 4) {
    y = String(2000 + Number(y));
  }
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

const CHART_RUN_COLOR = '#FF5C3A';
const CHART_JUMP_COLOR = '#8b5cf6';
// Base fissa degli assi: la corsa parte da 7:00 (fondo dell'asse), l'alto da 1,00 m
// (misura minima). Se un risultato reale sfora questi limiti, l'asse si allarga per
// contenerlo comunque.
const CHART_RUN_FLOOR_S = 7 * 60;
const CHART_JUMP_FLOOR_M = 1.0;

function formatChartClock(totalSeconds) {
  const safe = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

// Mini grafico su carta millimetrata: X = tempo (date), asse Y sinistro = tempi di
// corsa (arancio), asse Y destro = altezze salto in alto (viola). Ogni serie ha la
// propria scala, i valori degli assi sono quelli reali.
function buildResultsChart(runHistory, jumpHistory) {
  const toPoints = (records, valueFn) => records
    .map((record) => ({ t: parseItDate(record.date), v: valueFn(record), date: record.date }))
    .filter((point) => point.t !== null && Number.isFinite(point.v) && point.v > 0)
    .sort((a, b) => a.t - b.t);

  const runPoints = toPoints(runHistory, (record) => parseTimeToSeconds(record.time));
  const jumpPoints = toPoints(jumpHistory, (record) => parseFloat(record.jumpHeight || 0));

  if (runPoints.length < 2 && jumpPoints.length < 2) {
    return '';
  }

  const uid = Math.random().toString(36).slice(2, 8);
  const hasRun = runPoints.length >= 2;
  const hasJump = jumpPoints.length >= 2;

  const W = 340;
  const H = 146;
  const mL = hasRun ? 40 : 12;
  const mR = hasJump ? 36 : 12;
  const mT = 10;
  const mB = 26;
  const plotX = mL;
  const plotY = mT;
  const plotW = W - mL - mR;
  const plotH = H - mT - mB;

  const allTimes = [...runPoints, ...jumpPoints].map((point) => point.t);
  const minT = Math.min(...allTimes);
  const maxT = Math.max(...allTimes);
  const spanT = maxT - minT;
  const xFor = (time, index, count) => (spanT === 0
    ? plotX + (count > 1 ? index / (count - 1) : 0.5) * plotW
    : plotX + ((time - minT) / spanT) * plotW);

  // invert: valori "migliori" in alto (per la corsa il tempo più basso sta sopra,
  // così una progressione positiva fa salire la linea).
  // snap: aggancia gli estremi dell'asse a una griglia (es. 0.05 m = 5 cm).
  const scaleFor = (points, { invert = false, snap = 0, fixedLo = null, fixedHi = null } = {}) => {
    const values = points.map((point) => point.v);
    let lo = Math.min(...values);
    let hi = Math.max(...values);

    if (snap) {
      const unit = Math.round(snap * 100);
      let loUnits = Math.floor(Math.round(lo * 100) / unit) * unit;
      let hiUnits = Math.ceil(Math.round(hi * 100) / unit) * unit;
      if (fixedLo !== null) {
        loUnits = Math.min(loUnits, Math.round((fixedLo * 100) / unit) * unit);
      }
      if (fixedHi !== null) {
        hiUnits = Math.max(hiUnits, Math.round((fixedHi * 100) / unit) * unit);
      }
      if (hiUnits <= loUnits) {
        hiUnits = loUnits + unit;
      }
      if (((hiUnits - loUnits) / unit) % 2 === 1) {
        hiUnits += unit;
      }
      lo = loUnits / 100;
      hi = hiUnits / 100;
    } else {
      const pad = (hi - lo) * 0.14 || hi * 0.06 || 1;
      lo -= pad;
      hi += pad;
      if (fixedLo !== null) {
        lo = Math.min(lo, fixedLo);
      }
      if (fixedHi !== null) {
        hi = Math.max(hi, fixedHi);
      }
    }

    const span = hi - lo || 1;
    return {
      lo,
      hi,
      // fraction 0 = bordo alto del grafico, 1 = bordo basso
      valueAtFraction: (fraction) => (invert ? lo + span * fraction : hi - span * fraction),
      yFor: (value) => {
        const norm = (value - lo) / span;
        const fraction = invert ? norm : 1 - norm;
        return plotY + fraction * plotH;
      },
    };
  };

  // X per una serie: proporzionale alla data, ma con una distanza minima tra punti
  // consecutivi così più risultati nello stesso giorno non si sovrappongono; se la
  // serie sfora il bordo (tutte date uguali/ravvicinate) viene ridistribuita.
  const seriesXs = (points) => {
    const count = points.length;
    const xs = points.map((point, index) => xFor(point.t, index, count));
    const minGap = Math.min(16, plotW / Math.max(1, count - 1));
    for (let i = 1; i < xs.length; i += 1) {
      if (xs[i] - xs[i - 1] < minGap) {
        xs[i] = xs[i - 1] + minGap;
      }
    }
    const first = xs[0];
    const last = xs[xs.length - 1];
    if (last > plotX + plotW || last - first < minGap * 0.75) {
      const range = last - first || 1;
      for (let i = 0; i < xs.length; i += 1) {
        xs[i] = plotX + ((xs[i] - first) / range) * plotW;
      }
    }
    return xs;
  };

  const seriesSvg = (points, scale, color) => {
    const xs = seriesXs(points);
    const coords = points.map((point, index) => ({
      x: xs[index],
      y: scale.yFor(point.v),
    }));
    const path = coords
      .map((coord, index) => `${index === 0 ? 'M' : 'L'}${coord.x.toFixed(1)} ${coord.y.toFixed(1)}`)
      .join(' ');
    const dots = coords
      .map((coord) => `<circle cx="${coord.x.toFixed(1)}" cy="${coord.y.toFixed(1)}" r="3" fill="${color}"/>`)
      .join('');
    return `<path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${dots}`;
  };

  const axisTicks = (scale, format, x, anchor, color) => [0, 0.5, 1]
    .map((fraction) => {
      const value = scale.valueAtFraction(fraction);
      const y = plotY + plotH * fraction + 3;
      return `<text x="${x}" y="${y.toFixed(1)}" text-anchor="${anchor}" fill="${color}">${format(value)}</text>`;
    })
    .join('');

  let runLayer = '';
  let runTicks = '';
  if (hasRun) {
    const scale = scaleFor(runPoints, { invert: true, fixedHi: CHART_RUN_FLOOR_S });
    runLayer = seriesSvg(runPoints, scale, CHART_RUN_COLOR);
    runTicks = axisTicks(scale, formatChartClock, mL - 5, 'end', CHART_RUN_COLOR);
  }

  let jumpLayer = '';
  let jumpTicks = '';
  if (hasJump) {
    const scale = scaleFor(jumpPoints, { snap: 0.05, fixedLo: CHART_JUMP_FLOOR_M });
    jumpLayer = seriesSvg(jumpPoints, scale, CHART_JUMP_COLOR);
    jumpTicks = axisTicks(scale, (value) => value.toFixed(2), W - mR + 5, 'start', CHART_JUMP_COLOR);
  }

  const datePoints = [...runPoints, ...jumpPoints].sort((a, b) => a.t - b.t);
  const first = datePoints[0];
  const last = datePoints[datePoints.length - 1];
  const dateLabel = (point, anchor, x) => `<text x="${x}" y="${H - 15}" text-anchor="${anchor}" class="chart-axis-label">${escapeHtml(shortYearDate(point.date))}</text>`;
  const xLabels = first.date === last.date
    ? dateLabel(first, 'middle', plotX + plotW / 2)
    : dateLabel(first, 'start', plotX) + dateLabel(last, 'end', plotX + plotW);

  return `
    <div class="results-chart">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento dei risultati nel tempo">
        <defs>
          <pattern id="grid-min-${uid}" width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M8 0H0V8" fill="none" stroke="#e9edf3" stroke-width="1" />
          </pattern>
          <pattern id="grid-maj-${uid}" width="32" height="32" patternUnits="userSpaceOnUse">
            <rect width="32" height="32" fill="url(#grid-min-${uid})" />
            <path d="M32 0H0V32" fill="none" stroke="#dbe1ea" stroke-width="1" />
          </pattern>
        </defs>
        <rect x="${plotX}" y="${plotY}" width="${plotW}" height="${plotH}" fill="url(#grid-maj-${uid})" stroke="#d3dae4" stroke-width="1" />
        ${runLayer}
        ${jumpLayer}
        ${runTicks}
        ${jumpTicks}
        ${xLabels}
        <text x="${plotX + plotW / 2}" y="${H - 2}" text-anchor="middle" class="chart-axis-label">tempo</text>
      </svg>
      <div class="results-chart-legend">
        ${hasRun ? `<span><i style="background:${CHART_RUN_COLOR}"></i>Corsa</span>` : ''}
        ${hasJump ? `<span><i style="background:${CHART_JUMP_COLOR}"></i>Salto in alto</span>` : ''}
      </div>
    </div>
  `;
}

// Le note dell'atleta sono un registro: ogni nota ha il proprio testo + data.
function normalizeNotes(notes, legacySavedAt) {
  if (Array.isArray(notes)) {
    return notes
      .filter((note) => note && typeof note === 'object' && String(note.text || '').trim())
      .map((note) => ({
        id: note.id || `note-${Math.random().toString(36).slice(2, 9)}`,
        text: String(note.text || ''),
        savedAt: String(note.savedAt || ''),
      }));
  }
  if (typeof notes === 'string' && notes.trim()) {
    return [{
      id: `note-${Math.random().toString(36).slice(2, 9)}`,
      text: notes,
      savedAt: String(legacySavedAt || ''),
    }];
  }
  return [];
}

// Blocco note dell'atleta, dentro il pannello (tra grafico e proiezioni).
function buildNotesBlock(entry) {
  const notes = Array.isArray(entry.notes) ? entry.notes : [];
  const logMarkup = notes.length
    ? notes.map((note) => `
        <div class="notes-entry">
          <div class="notes-entry-text">${escapeHtml(note.text)}</div>
          <div class="notes-entry-date">${escapeHtml(note.savedAt)}</div>
        </div>
      `).join('')
    : '<div class="notes-empty">Nessuna nota</div>';
  return `
    <div class="notes-block" data-athlete-id="${escapeHtml(entry.id)}">
      <div class="notes-label">Note</div>
      <div class="notes-log">${logMarkup}</div>
      <div class="notes-new">
        <textarea class="notes-input" rows="2" placeholder="Aggiungi una nota…"></textarea>
        <div class="notes-foot">
          <button type="button" class="notes-clear" aria-label="Cancella tutte le note" title="Cancella tutte le note" ${notes.length ? '' : 'hidden'}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" />
            </svg>
          </button>
          <button type="button" class="notes-btn" disabled>Salva</button>
        </div>
      </div>
    </div>
  `;
}

async function handleNotesAdd(button) {
  const block = button.closest('.notes-block');
  if (!block) {
    return;
  }
  const input = block.querySelector('.notes-input');
  const text = input.value.trim();
  if (!text) {
    return;
  }

  const athleteId = block.dataset.athleteId;
  const athletes = getAthletes();
  const index = athletes.findIndex((athlete) => athlete.id === athleteId);
  if (index === -1) {
    return;
  }

  const now = getNowParts();
  const stamp = `${shortYearDate(now.date)} ${now.time.slice(0, 5)}`;
  const newNote = {
    id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    savedAt: stamp,
  };
  const current = Array.isArray(athletes[index].notes) ? athletes[index].notes : [];
  athletes[index] = { ...athletes[index], notes: [...current, newNote] };
  await saveEntries(athletes);

  const log = block.querySelector('.notes-log');
  const empty = log.querySelector('.notes-empty');
  if (empty) {
    empty.remove();
  }
  const entryEl = document.createElement('div');
  entryEl.className = 'notes-entry';
  entryEl.innerHTML = `<div class="notes-entry-text">${escapeHtml(text)}</div><div class="notes-entry-date">${escapeHtml(stamp)}</div>`;
  log.appendChild(entryEl);
  log.scrollTop = log.scrollHeight;

  input.value = '';
  button.disabled = true;
  const clearButton = block.querySelector('.notes-clear');
  if (clearButton) {
    clearButton.hidden = false;
  }
  showToast('Nota aggiunta!');
}

async function handleNotesClear(button) {
  const block = button.closest('.notes-block');
  if (!block) {
    return;
  }
  const athleteId = block.dataset.athleteId;
  const athletes = getAthletes();
  const index = athletes.findIndex((athlete) => athlete.id === athleteId);
  if (index === -1) {
    return;
  }
  if (!(Array.isArray(athletes[index].notes) && athletes[index].notes.length)) {
    return;
  }

  const confirmed = await showConfirm('Cancellare tutte le note?', {
    detail: "L'operazione non è reversibile.",
    confirmText: 'Cancella',
  });
  if (!confirmed) {
    return;
  }

  athletes[index] = { ...athletes[index], notes: [] };
  await saveEntries(athletes);

  block.querySelector('.notes-log').innerHTML = '<div class="notes-empty">Nessuna nota</div>';
  button.hidden = true;
  showToast('Note cancellate!');
}

function dismissOverlay(overlay, done) {
  if (!overlay || overlay.dataset.closing) {
    return;
  }
  overlay.dataset.closing = '1';
  overlay.classList.add('is-closing');
  const finish = () => {
    overlay.remove();
    if (done) {
      done();
    }
  };
  overlay.addEventListener('transitionend', finish, { once: true });
  setTimeout(finish, 400);
}

function successCheckMarkup() {
  return '<svg class="feedback-check" viewBox="0 0 52 52" aria-hidden="true">'
    + '<circle class="feedback-check-circle" cx="26" cy="26" r="24" fill="none" stroke="currentColor" stroke-width="3"/>'
    + '<path class="feedback-check-mark" d="M15 27 L23 35 L38 17" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'
    + '</svg>';
}

function showToast(message, { duration = 1900 } = {}) {
  document.querySelectorAll('.app-overlay').forEach((el) => el.remove());

  const overlay = document.createElement('div');
  overlay.className = 'app-overlay app-toast';
  overlay.innerHTML = `
    <div class="app-toast-inner">
      <span class="app-toast-mark">${successCheckMarkup()}</span>
      <span class="app-toast-text">${escapeHtml(message)}</span>
    </div>
  `;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('is-open'));

  setTimeout(() => dismissOverlay(overlay), duration);
}

function showConfirm(message, { detail = '', confirmText = 'Conferma', cancelText = 'Annulla' } = {}) {
  document.querySelectorAll('.app-overlay').forEach((el) => el.remove());

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'app-overlay app-confirm';
    overlay.innerHTML = `
      <div class="app-confirm-box" role="dialog" aria-modal="true">
        <div class="app-confirm-text">${escapeHtml(message)}</div>
        ${detail ? `<div class="app-confirm-sub">${escapeHtml(detail)}</div>` : ''}
        <div class="app-confirm-actions">
          <button type="button" class="app-btn app-btn-danger" data-choice="ok">${escapeHtml(confirmText)}</button>
          <button type="button" class="app-btn app-btn-ghost" data-choice="cancel">${escapeHtml(cancelText)}</button>
        </div>
      </div>
    `;

    let settled = false;
    const close = (result) => {
      if (settled) {
        return;
      }
      settled = true;
      document.removeEventListener('keydown', onKey);
      dismissOverlay(overlay, () => resolve(result));
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        close(false);
      }
    };

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        close(false);
      }
      const choiceButton = event.target.closest('[data-choice]');
      if (choiceButton) {
        close(choiceButton.dataset.choice === 'ok');
      }
    });
    document.addEventListener('keydown', onKey);

    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('is-open'));
  });
}

// Variante di showConfirm con un campo di testo: risolve con il testo scritto
// (oppure il valore predefinito se lasciato vuoto), null se si annulla.
function showPrompt(message, { detail = '', placeholder = '', defaultValue = '', confirmText = 'Salva', cancelText = 'Annulla', maxLength = 60 } = {}) {
  document.querySelectorAll('.app-overlay').forEach((el) => el.remove());

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'app-overlay app-confirm';
    overlay.innerHTML = `
      <div class="app-confirm-box" role="dialog" aria-modal="true">
        <div class="app-confirm-text">${escapeHtml(message)}</div>
        ${detail ? `<div class="app-confirm-sub">${escapeHtml(detail)}</div>` : ''}
        <input type="text" class="app-prompt-input" maxlength="${maxLength}" autocomplete="off" placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(defaultValue)}" />
        <div class="app-confirm-actions">
          <button type="button" class="app-btn app-btn-success" data-choice="ok">${escapeHtml(confirmText)}</button>
          <button type="button" class="app-btn app-btn-ghost" data-choice="cancel">${escapeHtml(cancelText)}</button>
        </div>
      </div>
    `;
    const input = overlay.querySelector('.app-prompt-input');

    let settled = false;
    const close = (accepted) => {
      if (settled) {
        return;
      }
      settled = true;
      document.removeEventListener('keydown', onKey);
      const text = input.value.trim() || defaultValue.trim();
      dismissOverlay(overlay, () => resolve(accepted ? text : null));
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        close(false);
      } else if (event.key === 'Enter') {
        close(true);
      }
    };

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        close(false);
      }
      const choiceButton = event.target.closest('[data-choice]');
      if (choiceButton) {
        close(choiceButton.dataset.choice === 'ok');
      }
    });
    document.addEventListener('keydown', onKey);

    document.body.appendChild(overlay);
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      input.focus();
      input.select();
    });
  });
}

// Variante di showPrompt per salvare un allenamento: oltre al nome, una
// checkbox "Programma una data" (stesso schema checkbox+date-picker
// nascosto di resultDateFieldHtml) per scegliere un giorno diverso da oggi
// — futuro per preparare un allenamento in anticipo, passato per registrarne
// uno dimenticato. Risolve con { name, date } (date in formato it, dd/mm/yyyy)
// oppure null se annullato.
function showTrainingSavePrompt(message, { detail = '', placeholder = '', defaultValue = '', defaultDate = '', confirmText = 'Salva', cancelText = 'Annulla', maxLength = 60 } = {}) {
  document.querySelectorAll('.app-overlay').forEach((el) => el.remove());

  return new Promise((resolve) => {
    // defaultDate (se passata, formato it. "gg/mm/aa" — es. modificando un
    // allenamento già salvato) pre-spunta "Programma una data" sulla data
    // originale, altrimenti si parte da oggi con la spunta tolta.
    const defaultNativeDate = defaultDate ? itDateToIso(defaultDate) : null;
    const todayNativeValue = todayNativeDateValue();
    const checkIcon = '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l5 5L20 6"/></svg>';
    const overlay = document.createElement('div');
    overlay.className = 'app-overlay app-confirm';
    overlay.innerHTML = `
      <div class="app-confirm-box" role="dialog" aria-modal="true">
        <div class="app-confirm-text">${escapeHtml(message)}</div>
        ${detail ? `<div class="app-confirm-sub">${escapeHtml(detail)}</div>` : ''}
        <input type="text" class="app-prompt-input" maxlength="${maxLength}" autocomplete="off" placeholder="${escapeHtml(placeholder)}" value="${escapeHtml(defaultValue)}" />
        <label class="result-date-toggle">
          <input type="checkbox" class="result-date-checkbox mseries-schedule-checkbox"${defaultNativeDate ? ' checked' : ''} />
          <span class="result-date-box" aria-hidden="true">${checkIcon}</span>
          <span class="result-date-text">Programma una data</span>
        </label>
        <input class="native-date result-date-field mseries-schedule-date" type="date" value="${defaultNativeDate || todayNativeValue}"${defaultNativeDate ? '' : ' hidden'} />
        <div class="app-confirm-actions">
          <button type="button" class="app-btn app-btn-success" data-choice="ok">${escapeHtml(confirmText)}</button>
          <button type="button" class="app-btn app-btn-ghost" data-choice="cancel">${escapeHtml(cancelText)}</button>
        </div>
      </div>
    `;
    const input = overlay.querySelector('.app-prompt-input');
    const scheduleCheckbox = overlay.querySelector('.mseries-schedule-checkbox');
    const scheduleDate = overlay.querySelector('.mseries-schedule-date');
    scheduleCheckbox.addEventListener('change', () => {
      scheduleDate.hidden = !scheduleCheckbox.checked;
      if (scheduleCheckbox.checked) {
        scheduleDate.focus();
      }
    });

    let settled = false;
    const close = (accepted) => {
      if (settled) {
        return;
      }
      settled = true;
      document.removeEventListener('keydown', onKey);
      // Un nome vuoto (giorno di forza senza blocchi di corsa, suggerimento
      // di default anch'esso vuoto, e l'utente non scrive nulla) non deve
      // passare: un allenamento salvato senza nome viene scartato in
      // lettura altrove (readMilTrainings), sembrando "sparito" invece che
      // mai salvato per davvero.
      const text = input.value.trim() || defaultValue.trim() || 'Allenamento';
      const date = scheduleCheckbox.checked && scheduleDate.value ? isoDateToIt(scheduleDate.value) : shortYearDate(getNowParts().date);
      dismissOverlay(overlay, () => resolve(accepted ? { name: text, date } : null));
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        close(false);
      } else if (event.key === 'Enter' && event.target !== scheduleDate) {
        close(true);
      }
    };

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        close(false);
      }
      const choiceButton = event.target.closest('[data-choice]');
      if (choiceButton) {
        close(choiceButton.dataset.choice === 'ok');
      }
    });
    document.addEventListener('keydown', onKey);

    document.body.appendChild(overlay);
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      input.focus();
      input.select();
    });
  });
}

// Solo la data, senza nome né spunta "Programma una data" (quella serve a
// scegliere SE impostarla, qui la si sta già cambiando di proposito) — per
// le voci manuali di "Programma allenamento" (vedi trainingEntryTemplate),
// che altrimenti non hanno alcun modo di cambiare la data dopo la prima
// scrittura. Risolve con la data in formato it. "gg/mm/aa", o null se
// annullato.
function showDateChangePrompt(currentDateIt) {
  document.querySelectorAll('.app-overlay').forEach((el) => el.remove());

  return new Promise((resolve) => {
    const nativeValue = (currentDateIt && itDateToIso(currentDateIt)) || todayNativeDateValue();
    const overlay = document.createElement('div');
    overlay.className = 'app-overlay app-confirm';
    overlay.innerHTML = `
      <div class="app-confirm-box" role="dialog" aria-modal="true">
        <div class="app-confirm-text">Data dell'allenamento</div>
        <input class="native-date" type="date" value="${nativeValue}" />
        <div class="app-confirm-actions">
          <button type="button" class="app-btn app-btn-success" data-choice="ok">Salva</button>
          <button type="button" class="app-btn app-btn-ghost" data-choice="cancel">Annulla</button>
        </div>
      </div>
    `;
    const dateInput = overlay.querySelector('.native-date');

    let settled = false;
    const close = (accepted) => {
      if (settled) {
        return;
      }
      settled = true;
      document.removeEventListener('keydown', onKey);
      const date = dateInput.value ? isoDateToIt(dateInput.value) : currentDateIt;
      dismissOverlay(overlay, () => resolve(accepted ? date : null));
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        close(false);
      } else if (event.key === 'Enter') {
        close(true);
      }
    };

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        close(false);
      }
      const choiceButton = event.target.closest('[data-choice]');
      if (choiceButton) {
        close(choiceButton.dataset.choice === 'ok');
      }
    });
    document.addEventListener('keydown', onKey);

    document.body.appendChild(overlay);
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      dateInput.focus();
    });
  });
}

// Popup per "ripeti blocco ×N" (sia un blocco di ripetute/blocco di corsa,
// sia un esercizio del giorno di forza): quante volte ripetere l'intero
// blocco così com'è configurato, il recupero tra una ripetizione e l'altra
// (stesso mm'ss"/attivo del recupero tra i blocchi già esistente) e se
// saltare quel recupero dopo l'ultima — puramente descrittivo, come
// l'analogo "Salta l'ultimo recupero" dei blocchi normali, non tocca il
// calcolo. "existing" (se presente, {count, recDigits, recActive, skipLast})
// precompila il form per modificare un gruppo già creato, e aggiunge il
// pulsante per scioglierlo. Risolve con { count, recDigits, recActive,
// skipLast } | 'dissolve' | null (annullato).
function showGroupRepeatPrompt(existing) {
  document.querySelectorAll('.app-overlay').forEach((el) => el.remove());

  return new Promise((resolve) => {
    const count = existing ? String(existing.count) : '3';
    const recDigits = existing ? existing.recDigits : '200';
    const recActive = existing ? !!existing.recActive : false;
    const skipLast = existing ? !!existing.skipLast : false;

    const overlay = document.createElement('div');
    overlay.className = 'app-overlay app-confirm';
    overlay.innerHTML = `
      <div class="app-confirm-box" role="dialog" aria-modal="true">
        <button type="button" class="app-confirm-close" data-choice-close aria-label="Chiudi">${MTEST_CLOSE_ICON}</button>
        <div class="app-confirm-text">Ripeti il blocco</div>
        <div class="app-confirm-sub">L'intero blocco (così com'è configurato ora) si ripete N volte: modificando distanze o recupero in seguito, cambiano tutte le ripetizioni insieme.</div>
        <div class="field-group">
          <label>Quante ripetizioni</label>
          <input type="text" inputmode="numeric" autocomplete="off" class="grp-count-input" value="${escapeHtml(count)}" placeholder="3" />
        </div>
        <div class="field-group">
          <label>Recupero tra le ripetizioni</label>
          <input type="text" inputmode="numeric" autocomplete="off" class="grp-rec-input" data-digits="${escapeHtml(recDigits)}" value="${escapeHtml(seriesFormatRecMask(recDigits))}" placeholder="2′00″" />
        </div>
        <div class="grp-checkboxes">
          ${masterSeriesCheckboxMarkup('grp-active-input', '', recActive, 'attivo (corsa lenta, non fermi)')}
          ${masterSeriesCheckboxMarkup('grp-skip-input', '', skipLast, "Salta il recupero dopo l'ultima ripetizione")}
        </div>
        <div class="app-confirm-actions app-confirm-actions-col">
          <button type="button" class="app-btn app-btn-success" data-choice="ok">${MTEST_CHECK_ICON} Salva</button>
          ${existing ? `<button type="button" class="app-btn app-btn-danger" data-choice="dissolve">Sciogli gruppo</button>` : ''}
          <button type="button" class="app-btn app-btn-ghost" data-choice="cancel">Annulla</button>
        </div>
      </div>
    `;
    const countInput = overlay.querySelector('.grp-count-input');
    const recInput = overlay.querySelector('.grp-rec-input');
    recInput.addEventListener('input', () => {
      recInput.dataset.digits = recInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      recInput.value = seriesFormatRecMask(recInput.dataset.digits);
      const end = recInput.value.length;
      recInput.setSelectionRange(end, end);
    });
    countInput.addEventListener('input', () => {
      countInput.value = countInput.value.replace(/[^0-9]/g, '').slice(0, 2);
    });

    let settled = false;
    const close = (result) => {
      if (settled) {
        return;
      }
      settled = true;
      document.removeEventListener('keydown', onKey);
      let value = null;
      if (result === 'ok') {
        const n = Math.max(2, Math.min(99, parseInt(countInput.value, 10) || 2));
        value = {
          count: n,
          recDigits: recInput.dataset.digits || '',
          recActive: overlay.querySelector('.grp-active-input').checked,
          skipLast: overlay.querySelector('.grp-skip-input').checked,
        };
      } else if (result === 'dissolve') {
        value = 'dissolve';
      }
      dismissOverlay(overlay, () => resolve(value));
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        close(null);
      }
    };

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay || event.target.closest('[data-choice-close]')) {
        close(null);
        return;
      }
      const choiceButton = event.target.closest('[data-choice]');
      if (choiceButton) {
        close(choiceButton.dataset.choice);
      }
    });
    document.addEventListener('keydown', onKey);

    document.body.appendChild(overlay);
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      countInput.focus();
      countInput.select();
    });
  });
}

// Variante di showConfirm con N pulsanti a scelta libera (invece dei soli
// ok/annulla). Risolve con il "value" del pulsante scelto, oppure null se
// chiuso senza scegliere (backdrop/Escape) — usata per l'esito del concorso
// (Superato/Non superato/Riabilita) e per il popup automatico del giorno-dopo.
function showChoice(message, { detail = '', detailHtml = '', options = [] } = {}) {
  document.querySelectorAll('.app-overlay').forEach((el) => el.remove());

  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'app-overlay app-confirm';
    const buttonsHtml = options.map((opt) => `
      <button type="button" class="app-btn ${opt.className || 'app-btn-ghost'}" data-choice="${escapeHtml(opt.value)}" ${opt.disabled ? 'disabled' : ''}>
        ${opt.icon || ''}<span>${escapeHtml(opt.label)}</span>
      </button>
    `).join('');
    overlay.innerHTML = `
      <div class="app-confirm-box" role="dialog" aria-modal="true">
        <button type="button" class="app-confirm-close" data-choice-close aria-label="Chiudi">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></svg>
        </button>
        <div class="app-confirm-text">${escapeHtml(message)}</div>
        ${detailHtml ? `<div class="app-confirm-sub">${detailHtml}</div>` : detail ? `<div class="app-confirm-sub">${escapeHtml(detail)}</div>` : ''}
        <div class="app-confirm-actions app-confirm-actions-col">
          ${buttonsHtml}
        </div>
      </div>
    `;

    let settled = false;
    // Risolve la promise SUBITO (non dopo l'animazione di chiusura, che passa
    // da un setTimeout): chi chiama questa funzione con "await" e poi apre un
    // <input type="file"> (vedi handleImportMenuClick) deve farlo nello stesso
    // gesto utente, altrimenti Safari su iOS ignora silenziosamente il click
    // sull'input e il selettore file non si apre affatto.
    const close = (result) => {
      if (settled) {
        return;
      }
      settled = true;
      document.removeEventListener('keydown', onKey);
      resolve(result);
      dismissOverlay(overlay);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        close(null);
      }
    };

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        close(null);
        return;
      }
      if (event.target.closest('[data-choice-close]')) {
        close(null);
        return;
      }
      const choiceButton = event.target.closest('[data-choice]');
      if (choiceButton && !choiceButton.disabled) {
        close(choiceButton.dataset.choice);
      }
    });
    document.addEventListener('keydown', onKey);

    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('is-open'));
  });
}

// Paginazione: al massimo 3 quadratini numerati (finestra intorno alla
// pagina corrente) invece di uno per pagina, con «/» per saltare subito a
// prima/ultima quando le pagine sono più di 3 — evita di affollare la barra
// su schermi stretti mantenendo comunque un accesso rapido agli estremi.
function paginationMarkup(current, totalPages) {
  const prev = `<button type="button" class="page-btn page-arrow" data-page="${current - 1}" aria-label="Pagina precedente"${current === 1 ? ' disabled' : ''}>‹</button>`;
  const next = `<button type="button" class="page-btn page-arrow" data-page="${current + 1}" aria-label="Pagina successiva"${current === totalPages ? ' disabled' : ''}>›</button>`;

  if (totalPages <= 3) {
    let middle = '';
    for (let page = 1; page <= totalPages; page += 1) {
      middle += `<button type="button" class="page-btn${page === current ? ' is-current' : ''}" data-page="${page}">${page}</button>`;
    }
    return prev + middle + next;
  }

  const first = `<button type="button" class="page-btn page-arrow" data-page="1" aria-label="Prima pagina"${current === 1 ? ' disabled' : ''}>«</button>`;
  const last = `<button type="button" class="page-btn page-arrow" data-page="${totalPages}" aria-label="Ultima pagina"${current === totalPages ? ' disabled' : ''}>»</button>`;

  let start = Math.max(1, current - 1);
  const end = Math.min(totalPages, start + 2);
  start = Math.max(1, end - 2);

  let middle = '';
  for (let page = start; page <= end; page += 1) {
    middle += `<button type="button" class="page-btn${page === current ? ' is-current' : ''}" data-page="${page}">${page}</button>`;
  }

  return first + prev + middle + next + last;
}

function renderPagination(total) {
  const nav = document.getElementById('athlete-pagination');
  if (!nav) {
    return;
  }
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (totalPages <= 1) {
    nav.hidden = true;
    nav.innerHTML = '';
    return;
  }
  nav.hidden = false;
  nav.innerHTML = paginationMarkup(currentPage, totalPages);
}

function renderEntries() {
  const entries = getFilteredEntries();
  const searchQuery = athleteSearchInput.value.trim().toLowerCase();
  athletesList.innerHTML = '';

  // Atleta scelto nell'elenco compatto (vedi openAthleteCompactList): va in
  // cima alla lista e forza la prima pagina, a prescindere dall'ordinamento
  // attivo — "consumato" subito dopo, vale solo per questa singola render.
  let focusAfterRender = null;
  if (pinnedAthleteId) {
    const pinnedIndex = entries.findIndex((entry) => entry.id === pinnedAthleteId);
    if (pinnedIndex !== -1) {
      const [pinned] = entries.splice(pinnedIndex, 1);
      entries.unshift(pinned);
      currentPage = 1;
      focusAfterRender = pinnedAthleteId;
    }
    pinnedAthleteId = null;
  }

  const countEl = document.getElementById('athlete-count');
  if (countEl && !athleteCompactActive) {
    countEl.textContent = String(entries.length);
  }
  const titleEl = document.getElementById('athlete-list-title-text');
  if (titleEl) {
    titleEl.textContent = activeOutcome === 'passed' ? 'Atleti idonei'
      : activeOutcome === 'failed' ? 'Atleti non idonei'
      : 'Atleti registrati';
  }

  if (!entries.length) {
    emptyState.style.display = 'flex';
    renderPagination(0);
    return;
  }

  emptyState.style.display = 'none';

  const totalPages = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  currentPage = Math.min(Math.max(1, currentPage), totalPages);
  const pageEntries = entries.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  pageEntries.forEach((entry) => {
    const latestTime = getLatestAthleteTime(entry);
    const history = getAthleteTimeRecords(entry);

    const runRecords = history.filter((r) => r.activity !== 'Salto in alto');
    const timedRuns = runRecords.filter((r) => parseTimeToSeconds(r.time) > 0);
    const bestRun = timedRuns.length
      ? timedRuns.reduce((best, r) => (parseTimeToSeconds(r.time) < parseTimeToSeconds(best.time) ? r : best))
      : (runRecords[runRecords.length - 1] || null);

    const jumpRecords = history.filter((r) => r.activity === 'Salto in alto');
    const bestJump = jumpRecords.length
      ? jumpRecords.reduce((best, r) => (parseFloat(r.jumpHeight || 0) > parseFloat(best.jumpHeight || 0) ? r : best))
      : null;

    const athleteTime = bestRun ? bestRun.time : (latestTime ? latestTime.time : '00:00:00.0');
    const athleteActivity = bestRun ? bestRun.activity : (latestTime ? latestTime.activity : entry.activity || '1km');

    const item = document.createElement('li');
    item.className = 'athlete-item card-v2';
    item.dataset.id = entry.id;

    const concorsoDate = entry.concorsoDate || '--/--/--';

    // Esito concorso: badge sempre visibile (default "in corso"). Una volta
    // deciso l'esito la card si disabilita con una velina sopra al resto,
    // ma il badge resta sopra la velina e quindi sempre cliccabile.
    const competitionResult = entry.competitionResult;
    const isDecided = competitionResult === 'passed' || competitionResult === 'failed';
    item.classList.toggle('is-decided', isDecided);
    const badgeClass = competitionResult === 'passed' ? 'result-badge-passed'
      : competitionResult === 'failed' ? 'result-badge-failed'
      : 'result-badge-pending';
    const badgeIcon = competitionResult === 'passed' ? thumbsUpIcon(15)
      : competitionResult === 'failed' ? thumbsDownIcon(15)
      : hourglassIcon(14);
    const badgeLabel = competitionResult === 'passed' ? 'Concorso superato'
      : competitionResult === 'failed' ? 'Concorso non superato'
      : 'Concorso in corso';
    const badgeMarkup = `<button type="button" class="result-badge ${badgeClass}" data-id="${entry.id}" aria-label="${escapeHtml(badgeLabel)} — cambia esito" title="${escapeHtml(badgeLabel)}">${badgeIcon}</button>`;
    const veilMarkup = isDecided ? '<div class="card-veil" aria-hidden="true"></div>' : '';

    const avatarMarkup = entry.avatar
      ? `<span class="v2-avatar" style="background-image:url('${entry.avatar}')"></span>`
      : `<span class="v2-avatar v2-avatar-initials">${escapeHtml(getInitials(entry.name, entry.surname))}</span>`;

    const pb = '<span class="v2-pb">PB</span>';

    const runTile = bestRun ? `
      <div class="v2-tile">
        <div class="v2-tile-head"><span class="v2-tile-ic">${runnerIcon(15)}</span>Corsa ${pb}</div>
        <div class="v2-tile-val">${escapeHtml(bestRun.time)}</div>
        <div class="v2-tile-sub">${escapeHtml(bestRun.activity)} · ${escapeHtml(shortYearDate(bestRun.date || ''))}</div>
      </div>` : '';

    const jumpFoot = bestJump && bestJump.takeoffFoot ? bestJump.takeoffFoot : '';
    const jumpFootLabel = jumpFoot ? `Piede di stacco: ${jumpFoot}` : 'Piede di stacco non indicato';
    const jumpTile = bestJump ? `
      <div class="v2-tile">
        <div class="v2-tile-head"><span class="v2-tile-ic">${highJumpIcon(15)}</span>Alto ${pb}</div>
        <div class="v2-tile-val">${bestJump.jumpHeight ? `${escapeHtml(bestJump.jumpHeight)}<small> m</small>` : '--'}</div>
        <div class="v2-tile-sub">${escapeHtml(shortYearDate(bestJump.date || ''))}${jumpFoot ? ` · <span class="v2-foot" title="${escapeHtml(jumpFootLabel)}">${takeoffFootIcon(jumpFoot)}</span>` : ''}</div>
      </div>` : '';

    const tilesMarkup = (runTile || jumpTile)
      ? `<div class="v2-tiles">${runTile}${jumpTile}</div>`
      : '<div class="v2-tiles"><div class="v2-tile v2-tile-empty">Nessun risultato registrato</div></div>';

    item.innerHTML = `
      <span class="v2-accent" aria-hidden="true"></span>
      ${veilMarkup}
      ${badgeMarkup}
      <div class="v2-head">
        ${avatarMarkup}
        <div class="v2-id">
          <div class="v2-name">${highlightMatch(entry.name, searchQuery)} ${highlightMatch(entry.surname, searchQuery)}</div>
          <div class="v2-meta">
            <span class="v2-corp">${militaryShieldIcon(10)}${escapeHtml(entry.military || 'Nessun corpo')}</span>
            <span class="v2-concorso">${calendarIcon(11)}${escapeHtml(concorsoDate)}</span>
          </div>
        </div>
      </div>
      ${tilesMarkup}
      <div class="v2-actions"></div>
    `;

    const actionsWrap = item.querySelector('.v2-actions');

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'delete-btn';
    deleteButton.dataset.id = entry.id;
    deleteButton.setAttribute('aria-label', 'Elimina atleta');
    deleteButton.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'edit-btn';
    editButton.dataset.id = entry.id;
    editButton.textContent = '✎';
    editButton.setAttribute('aria-label', 'Modifica atleta');

    const projectionToggle = document.createElement('button');
    projectionToggle.type = 'button';
    projectionToggle.className = 'projection-toggle';
    projectionToggle.dataset.id = entry.id;
    projectionToggle.textContent = '→';
    projectionToggle.setAttribute('aria-label', 'Mostra proiezione tempi');
    projectionToggle.setAttribute('aria-expanded', 'false');

    actionsWrap.appendChild(deleteButton);
    actionsWrap.appendChild(editButton);
    actionsWrap.appendChild(projectionToggle);

    const panel = document.createElement('div');
    panel.className = 'projection-panel';
    panel.hidden = true;

    const runHistory = history.filter((record) => record.activity !== 'Salto in alto');
    const jumpHistory = history.filter((record) => record.activity === 'Salto in alto');

    const runHistoryMarkup = runHistory.length
      ? runHistory.map((record) => `
          <div class="history-row">
            <span>${escapeHtml(record.activity)} • ${escapeHtml(record.date)}</span>
            <strong>${escapeHtml(record.time)}</strong>
          </div>
        `).join('')
      : '<div class="history-row history-empty"><span>Nessun risultato</span></div>';

    const jumpHistoryMarkup = jumpHistory.length
      ? jumpHistory.map((record) => `
          <div class="history-row">
            <span>${escapeHtml(record.date)}</span>
            <strong>${record.jumpHeight ? `${escapeHtml(record.jumpHeight)} m` : '--'}</strong>
          </div>
        `).join('')
      : '<div class="history-row history-empty"><span>Nessun risultato</span></div>';

    panel.innerHTML = `
      <div class="time-history">
        <div class="history-header">Risultati</div>
        <div class="history-subhead">Corsa</div>
        ${runHistoryMarkup}
        <div class="history-subhead">Salto in alto</div>
        ${jumpHistoryMarkup}
      </div>
      ${buildResultsChart(runHistory, jumpHistory)}
      ${buildNotesBlock(entry)}
    `;

    item.appendChild(panel);
    athletesList.appendChild(item);
  });

  renderPagination(entries.length);

  if (focusAfterRender) {
    const pinnedItem = athletesList.querySelector(`.athlete-item[data-id="${focusAfterRender}"]`);
    const toggle = pinnedItem && pinnedItem.querySelector('.projection-toggle');
    if (toggle) {
      toggle.click();
    }
  }
}

// ===================== Elenco compatto atleti (conteggio cliccabile) =====================
// Sostituisce le card con un elenco alfabetico nome+badge, per vedere a
// colpo d'occhio tutti gli atleti registrati (non solo quelli della pagina
// o del filtro attivo) e il totale per esito. Cliccando un nome si torna
// alla vista a card con quell'atleta in cima e già aperto (vedi
// pinnedAthleteId/focusAfterRender in renderEntries).
function athleteStatusCounts() {
  const counts = { pending: 0, passed: 0, failed: 0 };
  cachedEntries.forEach((entry) => {
    if (entry.competitionResult === 'passed') counts.passed += 1;
    else if (entry.competitionResult === 'failed') counts.failed += 1;
    else counts.pending += 1;
  });
  return counts;
}

function renderAthleteCompactList() {
  const container = document.getElementById('athlete-compact-list');
  if (!container) {
    return;
  }
  const counts = athleteStatusCounts();
  const sorted = [...cachedEntries].sort((a, b) => {
    const aName = `${a.name} ${a.surname}`.trim().toLowerCase();
    const bName = `${b.name} ${b.surname}`.trim().toLowerCase();
    return aName.localeCompare(bName, 'it');
  });

  const rowsMarkup = sorted.map((entry) => {
    const result = entry.competitionResult;
    const badgeClass = result === 'passed' ? 'result-badge-passed'
      : result === 'failed' ? 'result-badge-failed'
      : 'result-badge-pending';
    const badgeIcon = result === 'passed' ? thumbsUpIcon(12)
      : result === 'failed' ? thumbsDownIcon(12)
      : hourglassIcon(11);
    const badgeLabel = result === 'passed' ? 'Concorso superato'
      : result === 'failed' ? 'Concorso non superato'
      : 'Concorso in corso';
    return `
      <button type="button" class="athlete-compact-row" data-id="${entry.id}">
        <span class="athlete-compact-name">${escapeHtml(entry.name)} ${escapeHtml(entry.surname)}</span>
        <span class="athlete-compact-badge ${badgeClass}" title="${escapeHtml(badgeLabel)}" aria-label="${escapeHtml(badgeLabel)}">${badgeIcon}</span>
      </button>
    `;
  }).join('');

  container.innerHTML = `
    <div class="athlete-compact-legend">
      <span class="athlete-compact-legend-item"><span class="athlete-compact-badge result-badge-pending">${hourglassIcon(11)}</span>${counts.pending} in corso</span>
      <span class="athlete-compact-legend-item"><span class="athlete-compact-badge result-badge-passed">${thumbsUpIcon(12)}</span>${counts.passed} superati</span>
      <span class="athlete-compact-legend-item"><span class="athlete-compact-badge result-badge-failed">${thumbsDownIcon(12)}</span>${counts.failed} non superati</span>
    </div>
    <p class="athlete-compact-note">Elenco disponibile da ottobre 2026.</p>
    <div class="athlete-compact-rows">
      ${rowsMarkup || '<div class="athlete-compact-empty">Nessun atleta ancora registrato.</div>'}
    </div>
  `;
}

// Al posto del numero, mentre l'elenco compatto è aperto: stessa "X" usata
// per chiudere gli overlay, così il pulsante resta un ritorno ovvio alle
// card invece di dover ricliccare lo stesso numero che non si vede più.
const ATHLETE_COUNT_CLOSE_ICON = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></svg>';

function openAthleteCompactList() {
  const container = document.getElementById('athlete-compact-list');
  const countBtn = document.getElementById('athlete-count');
  if (!container) {
    return;
  }
  athleteCompactActive = true;
  renderAthleteCompactList();
  container.hidden = false;
  athletesList.hidden = true;
  emptyState.style.display = 'none';
  const pagination = document.getElementById('athlete-pagination');
  if (pagination) {
    pagination.hidden = true;
  }
  if (countBtn) {
    countBtn.setAttribute('aria-expanded', 'true');
    countBtn.setAttribute('aria-label', 'Torna alle card');
    countBtn.innerHTML = ATHLETE_COUNT_CLOSE_ICON;
  }
  requestAnimationFrame(() => container.classList.add('is-in'));
}

function closeAthleteCompactList({ focusId = null } = {}) {
  const container = document.getElementById('athlete-compact-list');
  const countBtn = document.getElementById('athlete-count');
  athleteCompactActive = false;
  if (countBtn) {
    countBtn.setAttribute('aria-expanded', 'false');
    countBtn.setAttribute('aria-label', "Mostra l'elenco compatto degli atleti");
  }

  const finishClose = () => {
    if (container) {
      container.hidden = true;
    }
    athletesList.hidden = false;
    if (focusId) {
      // Garantisce che l'atleta scelto sia davvero visibile a prescindere da
      // ricerca/filtri lasciati attivi prima di aprire l'elenco compatto.
      athleteSearchInput.value = '';
      activeDistance = FILTER_DEFAULTS.distance;
      activeSort = FILTER_DEFAULTS.sort;
      activeOutcome = FILTER_DEFAULTS.outcome;
      activeIncludeDecided = FILTER_DEFAULTS.includeDecided;
      pinnedAthleteId = focusId;
    }
    renderEntries();
  };

  // Dissolvenza in uscita prima di nascondere davvero (hidden=true toglie
  // il display, niente transizione possibile dopo) — stesso schema di
  // dismissOverlay: un fallback a tempo nel caso transitionend non parta
  // (elemento già a opacità 0, nessuna proprietà che cambia davvero).
  if (container && !container.hidden) {
    container.classList.remove('is-in');
    let done = false;
    const onEnd = () => {
      if (done) return;
      done = true;
      finishClose();
    };
    container.addEventListener('transitionend', onEnd, { once: true });
    setTimeout(onEnd, 220);
  } else {
    finishClose();
  }
}

const athleteCountButton = document.getElementById('athlete-count');
if (athleteCountButton) {
  athleteCountButton.addEventListener('click', () => {
    if (athleteCompactActive) {
      closeAthleteCompactList();
    } else {
      openAthleteCompactList();
    }
  });
}

const athleteCompactListEl = document.getElementById('athlete-compact-list');
if (athleteCompactListEl) {
  athleteCompactListEl.addEventListener('click', (event) => {
    const row = event.target.closest('.athlete-compact-row');
    if (!row) {
      return;
    }
    closeAthleteCompactList({ focusId: row.dataset.id });
  });
}

async function handleSubmit(event) {
  event.preventDefault();

  const name = nameInput.value.trim();
  const surname = surnameInput.value.trim();

  if (!name || !surname) {
    alert('Inserisci nome e cognome.');
    return;
  }

  const time = formatTime();
  const now = getNowParts();
  const selectedActivity = activityInput.value || '1km';
  const athletes = getAthletes();
  const selectedAthleteId = form.dataset.selectedAthleteId;

  let athlete = selectedAthleteId
    ? athletes.find((entry) => entry.id === selectedAthleteId)
    : athletes.find((entry) => entry.name.toLowerCase() === name.toLowerCase() && entry.surname.toLowerCase() === surname.toLowerCase());

  const concorso = formatConcorsoDate();

  if (!athlete) {
    athlete = {
      id: `athlete-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      surname,
      military: militaryInput.value,
      activity: selectedActivity,
      avatar: currentAvatarData,
      concorsoDate: concorso,
      times: [],
    };
    athletes.push(athlete);
  } else {
    athlete.name = name;
    athlete.surname = surname;
    athlete.military = militaryInput.value || athlete.military || '';
    athlete.activity = selectedActivity;
    if (currentAvatarData) {
      athlete.avatar = currentAvatarData;
    }
    // Un atleta già esistente, registrato di nuovo per aggiungere un altro
    // risultato: il campo "Data concorso" qui parte sempre vuoto (vedi
    // initConcorsoDate), quindi si aggiorna la data di concorso SOLO se
    // l'utente l'ha davvero compilata — altrimenti si perderebbe quella già
    // impostata per lui ogni volta che si registra un nuovo tempo.
    if (concorso && concorso !== '--/--/--') {
      athlete.concorsoDate = concorso;
    }
  }

  const newRecordId = () => `time-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const baseRecord = () => ({
    id: newRecordId(),
    date: now.date,
    timeInserted: now.time,
    createdAt: now.iso,
  });

  const records = [];

  const jumpHeight = formatJumpHeight();
  const takeoffFoot = takeoffFootInput ? takeoffFootInput.value : '';
  const hasJump = jumpHeight !== '0.00' || takeoffFoot;

  if (time !== '00:00:00.0' || !hasJump) {
    records.push({ ...baseRecord(), activity: selectedActivity, time });
  }

  if (hasJump) {
    records.push({ ...baseRecord(), activity: 'Salto in alto', time: '00:00:00.0', takeoffFoot, jumpHeight });
  }

  const baseTs = Date.parse(now.iso);
  records.forEach((record, index) => {
    record.createdAt = new Date(baseTs + index).toISOString();
  });

  athlete.times.push(...records);

  await saveEntries(athletes);
  currentPage = 1;
  renderEntries();
  form.reset();
  delete form.dataset.selectedAthleteId;

  activityInput.value = '1km';
  hoursInput.value = '00';
  minutesInput.value = '00';
  secondsInput.value = '00';
  tenthsInput.value = '0';
  if (takeoffFootInput) {
    takeoffFootInput.value = '';
  }
  if (jumpMetersInput) {
    jumpMetersInput.value = '0';
  }
  if (jumpCmInput) {
    jumpCmInput.value = '0';
  }
  document.querySelectorAll('.seg-input .seg-cell').forEach((cell) => {
    const maxLen = Number(cell.getAttribute('maxlength') || 2);
    cell.value = '0'.repeat(maxLen);
  });
  document.querySelectorAll('.ruler').forEach((ruler) => {
    if (typeof ruler._rulerSync === 'function') {
      ruler._rulerSync();
    }
  });
  initConcorsoDate();
  militaryInput.value = '';
  currentAvatarData = null;
  avatarInput.value = '';
  updateAvatarPreview();
  hideSuggestions();
  populateInsertionFields();
  closeRegisterScreen();
  showToast('Salvato!');
}

// Quando si apre una scheda (proiezioni o modifica) la portiamo in cima alla
// vista, così si legge dall'inizio invece di ritrovarsi a metà contenuto.
function scrollCardIntoView(item) {
  requestAnimationFrame(() => {
    // 'center' invece di 'start': con 'start' il bordo superiore della card
    // (nome compreso) finiva a filo del bordo dello schermo, spesso coperto
    // da barre del browser/notch — centrata è sempre ben visibile, stesso
    // criterio già usato altrove in questo file per lo stesso motivo.
    item.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}

// Sezioni del form di modifica a fisarmonica: una sola aperta per volta,
// collassate di default. Aprirne una chiude le altre nello stesso form.
function toggleEditSection(toggleButton) {
  const editForm = toggleButton.closest('.edit-form');
  if (!editForm) {
    return;
  }
  const body = toggleButton.nextElementSibling;
  const wasOpen = body && !body.hidden;

  editForm.querySelectorAll('.edit-section-toggle').forEach((btn) => {
    btn.setAttribute('aria-expanded', 'false');
  });
  editForm.querySelectorAll('.edit-section-body').forEach((b) => {
    b.hidden = true;
  });

  if (!wasOpen && body) {
    body.hidden = false;
    toggleButton.setAttribute('aria-expanded', 'true');
  }
}

// Una sola card "aperta" per volta: chiude pannello proiezioni e form di modifica
// di tutte le altre card.
function collapseOtherCards(exceptItem) {
  athletesList.querySelectorAll('.athlete-item').forEach((item) => {
    if (item === exceptItem) {
      return;
    }
    const panel = item.querySelector('.projection-panel');
    if (panel && !panel.hidden) {
      panel.hidden = true;
      const toggle = item.querySelector('.projection-toggle');
      if (toggle) {
        toggle.setAttribute('aria-expanded', 'false');
        toggle.style.transform = 'rotate(0deg)';
      }
    }
    const editForm = item.querySelector('.edit-form');
    if (editForm && !editForm.hidden) {
      editForm.hidden = true;
    }
  });
}

// Popup dell'esito concorso, aperto dal badge in alto a dx della card. Chi
// clicca può segnare Superato/Non superato (anche cambiando idea su una card
// già decisa) o Riabilitare la card (disponibile solo se un esito era già
// stato scelto in precedenza).
async function handleCompetitionBadgeClick(badgeButton) {
  const entryId = badgeButton.dataset.id;
  const athletes = getAthletes();
  const entry = athletes.find((item) => item.id === entryId);
  if (!entry) {
    return;
  }
  const label = `${entry.name} ${entry.surname}`.trim() || 'questo atleta';
  const isDecided = entry.competitionResult === 'passed' || entry.competitionResult === 'failed';

  const choice = await showChoice(`Esito concorso\n${label}`, {
    detail: isDecided
      ? 'La card è disabilitata: puoi cambiare l\'esito o riabilitarla.'
      : 'Segna l\'esito quando il concorso è concluso.',
    options: [
      { value: 'passed', label: 'Superato', className: 'app-btn-success', icon: thumbsUpIcon(16) },
      { value: 'failed', label: 'Non superato', className: 'app-btn-danger', icon: thumbsDownIcon(16) },
      { value: 'reactivate', label: 'Riabilita', className: 'app-btn-ghost', icon: reloadIcon(14), disabled: !isDecided },
    ],
  });

  if (!choice) {
    return;
  }

  const current = getAthletes();
  const index = current.findIndex((item) => item.id === entryId);
  if (index === -1) {
    return;
  }

  if (choice === 'reactivate') {
    current[index] = { ...current[index], competitionResult: null, competitionAskedOn: null };
    await saveEntries(current);
    renderEntries();
    showToast('Card riabilitata!');
    return;
  }

  current[index] = { ...current[index], competitionResult: choice, competitionAskedOn: null };
  await saveEntries(current);
  renderEntries();
  showToast(choice === 'passed' ? 'Segnato come superato!' : 'Segnato come non superato!');
}

// Risale al pulsante-freccia che apre/chiude le proiezioni di una card,
// sia che il click sia arrivato sulla freccia stessa sia sul nome
// dell'atleta (.v2-name) — comodo bersaglio più grande, usato identico
// nelle tre sezioni con questa struttura di card (Settore giovanile,
// Velocità, Master/Mezzofondo/C. Militari).
function resolveProjectionToggle(event) {
  const target = event.target.closest('.projection-toggle, .v2-name');
  if (!target) {
    return null;
  }
  if (target.classList.contains('v2-name')) {
    const item = target.closest('.athlete-item');
    return item ? item.querySelector('.projection-toggle') : null;
  }
  return target;
}

async function handleListClick(event) {
  const deleteButton = event.target.closest('.delete-btn');
  const projectionButton = resolveProjectionToggle(event);
  const editButton = event.target.closest('.edit-btn');
  const cancelButton = event.target.closest('.cancel-edit-btn');
  const suggestionButton = event.target.closest('.suggestion-item');
  const pastDeleteButton = event.target.closest('.past-del-btn');
  const pastDeleteConfirmButton = event.target.closest('.past-del-confirm-btn');
  const notesButton = event.target.closest('.notes-btn');
  const notesClearButton = event.target.closest('.notes-clear');
  const editSectionToggle = event.target.closest('.edit-section-toggle');
  const badgeButton = event.target.closest('.result-badge');

  if (badgeButton) {
    await handleCompetitionBadgeClick(badgeButton);
    return;
  }

  if (editSectionToggle) {
    toggleEditSection(editSectionToggle);
    return;
  }

  if (notesClearButton) {
    await handleNotesClear(notesClearButton);
    return;
  }

  if (notesButton) {
    await handleNotesAdd(notesButton);
    return;
  }

  if (pastDeleteConfirmButton) {
    // conferma definitiva: la riga sparisce dalla vista (resta segnata
    // "row-deleted" per essere tolta dai dati al Salva, ma senza più undo)
    const row = pastDeleteConfirmButton.closest('.edit-past-row');
    if (row) {
      row.hidden = true;
    }
    return;
  }

  if (pastDeleteButton) {
    // segna/annulla l'eliminazione di un risultato: si applica al Salva
    const row = pastDeleteButton.closest('.edit-past-row');
    if (row) {
      row.classList.toggle('row-deleted');
    }
    return;
  }

  if (suggestionButton) {
    openEditFormFor(suggestionButton.dataset.athleteId);
    return;
  }

  if (deleteButton) {
    const entryId = deleteButton.dataset.id;
    const athletes = getAthletes();
    const target = athletes.find((entry) => entry.id === entryId);
    const label = target ? `${target.name} ${target.surname}`.trim() : 'questo atleta';

    const confirmed = await showConfirm(`Eliminare ${label}?`, {
      detail: "L'operazione non è reversibile.",
      confirmText: 'Elimina',
    });
    if (!confirmed) {
      return;
    }

    const entries = athletes.filter((entry) => entry.id !== entryId);
    await saveEntries(entries);
    renderEntries();
    showToast('Eliminato!');
    return;
  }

  if (cancelButton) {
    const formItem = cancelButton.closest('.edit-form');
    if (formItem) {
      formItem.hidden = true;
    }
    return;
  }

  if (editButton) {
    const item = editButton.closest('.athlete-item');

    // Se la scheda proiezioni è aperta, chiudila: le due viste sono alternative.
    const projectionPanel = item.querySelector('.projection-panel');
    const projectionButtonEl = item.querySelector('.projection-toggle');
    if (projectionPanel && !projectionPanel.hidden) {
      projectionPanel.hidden = true;
      if (projectionButtonEl) {
        projectionButtonEl.setAttribute('aria-expanded', 'false');
        projectionButtonEl.style.transform = 'rotate(0deg)';
      }
    }

    let editForm = item.querySelector('.edit-form');

    if (!editForm) {
      const entry = getAthletes().find((e) => e.id === editButton.dataset.id);
      if (!entry) {
        return;
      }
      collapseOtherCards(item);
      editForm = createEditForm(entry);
      item.appendChild(editForm);
      wireCustomInputs(editForm);
      editForm.hidden = false;
      scrollCardIntoView(item);
      return;
    }

    const willOpen = editForm.hidden;
    if (willOpen) {
      collapseOtherCards(item);
    }
    editForm.hidden = !editForm.hidden;
    if (willOpen) {
      scrollCardIntoView(item);
    }
    return;
  }

  if (projectionButton) {
    const item = projectionButton.closest('.athlete-item');
    const panel = item.querySelector('.projection-panel');
    const isExpanded = projectionButton.getAttribute('aria-expanded') === 'true';
    const nextExpanded = !isExpanded;

    // Aprendo le proiezioni: chiudi il form di modifica di questa card e tutte
    // le altre card aperte (una sola aperta per volta).
    if (nextExpanded) {
      const editForm = item.querySelector('.edit-form');
      if (editForm && !editForm.hidden) {
        editForm.hidden = true;
      }
      collapseOtherCards(item);
    }

    projectionButton.setAttribute('aria-expanded', String(nextExpanded));
    panel.hidden = !nextExpanded;
    projectionButton.style.transform = nextExpanded ? 'rotate(90deg)' : 'rotate(0deg)';
    if (nextExpanded) {
      scrollCardIntoView(item);
    }
  }
}

async function handleEditSubmit(event) {
  const editForm = event.target.closest('.edit-form');

  if (!editForm) {
    return;
  }

  event.preventDefault();

  const entryId = editForm.dataset.id;
  const athletes = getAthletes();
  const targetIndex = athletes.findIndex((entry) => entry.id === entryId);

  if (targetIndex === -1) {
    return;
  }

  const updatedName = editForm.querySelector('[name="edit-name"]').value.trim();
  const updatedSurname = editForm.querySelector('[name="edit-surname"]').value.trim();

  if (!updatedName || !updatedSurname) {
    alert('Nome e cognome non possono essere vuoti.');
    return;
  }

  const updatedEntry = { ...athletes[targetIndex] };
  updatedEntry.name = updatedName;
  updatedEntry.surname = updatedSurname;
  updatedEntry.military = editForm.querySelector('[name="edit-military"]').value;

  // Data del concorso: campo indipendente dell'atleta, nessuna relazione con
  // i risultati (vecchi o nuovi che siano) — si aggiorna qui e basta.
  const concorsoInput = editForm.querySelector('[name="edit-concorso-date"]');
  if (concorsoInput && concorsoInput.value) {
    const concorsoParts = concorsoInput.value.split('-');
    if (concorsoParts.length === 3) {
      updatedEntry.concorsoDate = `${concorsoParts[2]}/${concorsoParts[1]}/${concorsoParts[0].slice(-2)}`;
    }
  }

  // Update avatar if provided in form
  const editAvatarData = editForm.dataset.editAvatarData || '';
  if (editAvatarData) {
    updatedEntry.avatar = editAvatarData;
  }

  const editVal = (name) => Number(editForm.querySelector(`[name="${name}"]`).value || 0);
  const now = getNowParts();
  const newId = () => `time-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const added = [];

  // Data del nuovo risultato: se la checkbox "Cambia data del risultato" è
  // flaggata si usa la data scelta (per date/createdAt del risultato stesso),
  // altrimenti oggi. Nessuna relazione con la data del concorso (aggiornata
  // sopra, indipendentemente): quando è stato ottenuto il risultato è una
  // cosa, quando è/era il concorso è un'altra.
  const resultDate = (prefix) => resultDateFrom(editForm, prefix, now);

  const newTime = formatTimeFromParts({
    hours: editVal('edit-nt-hours'),
    minutes: editVal('edit-nt-minutes'),
    seconds: editVal('edit-nt-seconds'),
    tenths: editVal('edit-nt-tenths'),
  });
  if (newTime !== '00:00:00.0') {
    const rd = resultDate('nt');
    added.push({
      id: newId(),
      activity: editForm.querySelector('[name="edit-new-activity"]').value || '1km',
      time: newTime,
      date: rd.date,
      timeInserted: now.time,
      createdAt: rd.iso,
    });
  }

  const jumpM = editVal('edit-nh-m');
  const jumpCm = editVal('edit-nh-cm');
  const takeoffFoot = editForm.querySelector('[name="edit-new-foot"]').value;
  // Solo l'altezza indica un salto da aggiungere: il piede ha ora un valore di
  // default precompilato (l'ultimo usato), quindi da solo non basta più a farlo
  // scattare — altrimenti ogni salvataggio aggiungerebbe un salto fantasma.
  if (jumpM > 0 || jumpCm > 0) {
    const rd = resultDate('nh');
    added.push({
      id: newId(),
      activity: 'Salto in alto',
      time: '00:00:00.0',
      date: rd.date,
      timeInserted: now.time,
      createdAt: rd.iso,
      takeoffFoot,
      jumpHeight: `${jumpM}.${pad(jumpCm)}`,
    });
  }

  if (added.length) {
    // piccolo offset progressivo così due nuovi record non condividono lo stesso
    // istante (mantenendo comunque la data scelta dall'utente).
    added.forEach((record, index) => {
      record.createdAt = new Date(Date.parse(record.createdAt) + index).toISOString();
    });
  }

  // Risultati precedenti segnati per l'eliminazione (icona cestino) → rimossi al Salva.
  const deletedIds = new Set(
    [...editForm.querySelectorAll('.edit-past-row.row-deleted')].map((row) => row.dataset.recordId)
  );

  // Modifica dei risultati già registrati: si aggiornano SOLO i campi che l'utente
  // ha effettivamente cambiato rispetto al valore salvato, così le righe non
  // toccate (e i loro createdAt/piede di stacco) restano intatte.
  const times = athletes[targetIndex].times
    .map((record) => ({ ...record }))
    .filter((record) => !deletedIds.has(record.id));
  editForm.querySelectorAll('.edit-past-row:not(.row-deleted)').forEach((row) => {
    const record = times.find((item) => item.id === row.dataset.recordId);
    if (!record) {
      return;
    }
    const fieldValue = (name) => {
      const input = row.querySelector(`[data-f="${name}"]`);
      return input ? Number(input.value || 0) : 0;
    };

    const day = fieldValue('gg');
    const month = fieldValue('mo');
    const year = fieldValue('yy');
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 0 && year <= 99) {
      const newDate = `${pad(day)}/${pad(month)}/${2000 + year}`;
      const newTs = parseItDate(newDate);
      const oldTs = parseItDate(record.date);
      if (newTs !== null && newTs !== oldTs) {
        record.date = newDate;
        record.createdAt = new Date(newTs).toISOString();
      }
    }

    if (row.dataset.kind === 'run') {
      const editedTime = formatTimeFromParts({
        hours: fieldValue('h'),
        minutes: fieldValue('m'),
        seconds: fieldValue('s'),
        tenths: fieldValue('d'),
      });
      if (editedTime !== '00:00:00.0' && editedTime !== record.time) {
        record.time = editedTime;
      }
    } else {
      const meters = fieldValue('jm');
      const centimeters = fieldValue('jcm');
      if (meters > 0 || centimeters > 0) {
        const editedHeight = `${meters}.${pad(centimeters)}`;
        if (editedHeight !== record.jumpHeight) {
          record.jumpHeight = editedHeight;
        }
      }
    }
  });

  updatedEntry.times = [...times, ...added];

  athletes[targetIndex] = updatedEntry;
  await saveEntries(athletes);
  renderEntries();
}

// Esporta/Importa sono unici per tutta l'app (militari, velocisti, master e
// mezzofondo insieme in un solo file), non per singola sezione — coerente
// con l'averli spostati nel menu principale invece che nelle rispettive
// schermate. Ogni "dominio" dice come leggere, normalizzare e salvare i suoi
// dati; Master e Mezzofondo passano dall'istanza giusta del modulo Master e
// poi rimettono quella che era attiva.
const DATA_DOMAINS = [
  {
    key: 'athletes',
    label: (n) => `${n} ${n === 1 ? 'atleta militare' : 'atleti militari'}`,
    get: () => getAthletes(),
    normalize: normalizeAthlete,
    save: async (list) => {
      await saveEntries(list);
      currentPage = 1;
      renderEntries();
    },
  },
  {
    key: 'velocisti',
    label: (n) => `${n} ${n === 1 ? 'velocista' : 'velocisti'}`,
    get: () => getVelocisti(),
    normalize: normalizeVelocista,
    save: async (list) => {
      await saveVelocisti(list);
      velCurrentPage = 1;
      renderVelocisti();
    },
  },
  ...['master', 'mezzofondo'].map((key) => ({
    key,
    label: key === 'master'
      ? (n) => `${n} ${n === 1 ? 'atleta master' : 'atleti master'}`
      : (n) => `${n} ${n === 1 ? 'atleta di mezzofondo' : 'atleti di mezzofondo'}`,
    get: () => withMasterInstance(key, () => getMaster()),
    normalize: normalizeMasterAthlete,
    save: (list) => withMasterInstance(key, async () => {
      await saveMaster(list);
      masterCurrentPage = 1;
      renderMaster();
    }),
  })),
];

function withMasterInstance(key, fn) {
  const previous = masterActiveKey;
  masterUse(key);
  const restore = () => masterUse(previous);
  const result = fn();
  if (result && typeof result.then === 'function') {
    return result.finally(restore);
  }
  restore();
  return result;
}

function joinItalianList(parts) {
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}` : parts.join('');
}

function exportEntriesAsJson() {
  const payload = { lapsi: true, exportedAt: new Date().toISOString() };
  let total = 0;
  DATA_DOMAINS.forEach((domain) => {
    payload[domain.key] = domain.get();
    total += payload[domain.key].length;
  });

  if (!total) {
    alert('Nessun dato da esportare.');
    return;
  }

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'lapsi-dati.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// onlyDomainKey: se valorizzato (scelta di una categoria specifica nel menu
// "Importa dati", invece di "Tutto il sito"), il file viene letto come al
// solito ma si considera solo quel dominio — anche se il JSON ne contiene
// altri (es. un vecchio backup completo), gli altri restano intatti.
async function importEntriesFromJson(file, onlyDomainKey = null) {
  if (!file) {
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch (error) {
    await showConfirm('File non valido', {
      detail: 'Non sembra un JSON leggibile.',
      confirmText: 'Ok',
      cancelText: 'Chiudi',
    });
    return;
  }

  const domainsToConsider = onlyDomainKey
    ? DATA_DOMAINS.filter((domain) => domain.key === onlyDomainKey)
    : DATA_DOMAINS;

  // Formato unico { athletes, velocisti, master, mezzofondo } (le chiavi
  // possono mancare: un export di una build precedente non ha master e
  // mezzofondo, e resta leggibile anche un vecchio export "solo atleti", un
  // array nudo). Una chiave assente lascia intatti i dati di quel dominio.
  const listFor = (domain) => {
    if (Array.isArray(parsed)) {
      return domain.key === 'athletes' ? parsed : null;
    }
    return parsed && Array.isArray(parsed[domain.key]) ? parsed[domain.key] : null;
  };
  const found = domainsToConsider
    .map((domain) => ({ domain, list: listFor(domain) }))
    .filter((item) => item.list);

  if (!found.length) {
    await showConfirm('File non valido', {
      detail: 'Il JSON non contiene dati di Lapsi riconoscibili.',
      confirmText: 'Ok',
      cancelText: 'Chiudi',
    });
    return;
  }

  const normalized = found
    .map(({ domain, list }) => ({ domain, items: list.map(domain.normalize).filter(Boolean) }));

  if (!normalized.some((item) => item.items.length)) {
    await showConfirm('Nessun dato valido nel file', {
      confirmText: 'Ok',
      cancelText: 'Chiudi',
    });
    return;
  }

  const importParts = normalized.map(({ domain, items }) => domain.label(items.length));
  const currentParts = normalized
    .map(({ domain }) => ({ domain, count: domain.get().length }))
    .filter((item) => item.count)
    .map((item) => item.domain.label(item.count));

  const confirmed = await showConfirm(`Importare ${joinItalianList(importParts)}?`, {
    detail: currentParts.length
      ? `Sostituiranno i dati attualmente presenti su questo dispositivo (${currentParts.join(', ')}).`
      : 'Verranno caricati su questo dispositivo.',
    confirmText: 'Importa',
    cancelText: 'Annulla',
  });
  if (!confirmed) {
    return;
  }

  for (const { domain, items } of normalized) {
    await domain.save(items);
  }
  showToast('Import completato!');
}

// ===== Esporta dati: per categoria, JSON o foglio Excel (CSV) =====
// Un vero .xlsx richiederebbe una libreria esterna (il progetto non ne usa):
// il CSV con BOM e separatore ";" si apre comunque diretto in Excel/Numeri/
// Fogli Google con le colonne già separate, stesso risultato pratico per una
// segreteria che deve solo leggerlo o stamparlo.
function csvEscape(value) {
  const str = value === null || value === undefined ? '' : String(value);
  return /[";\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

// "summaryLine": riga finale facoltativa (es. il totale) — una riga vuota
// la separa dai dati, poi il testo nella prima cella, per restare un CSV
// valido anche con quella riga in più.
function buildCsv(headers, rows, summaryLine) {
  const lines = [headers, ...rows].map((row) => row.map(csvEscape).join(';'));
  if (summaryLine) {
    lines.push('', csvEscape(summaryLine));
  }
  return `﻿${lines.join('\r\n')}`;
}

function downloadTextFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// Riga CSV condivisa da Master e Mezzofondo (stessa forma dei dati, stesse
// colonne): ultimo risultato di ciascuno dei tre test, non lo storico intero
// — un elenco da leggere in fretta, non un dump completo.
function masterCsvRow(entry) {
  const lastVam = entry.vamTests && entry.vamTests.length ? entry.vamTests[entry.vamTests.length - 1] : null;
  const lastThousand = entry.thousandTests && entry.thousandTests.length ? entry.thousandTests[entry.thousandTests.length - 1] : null;
  const lastSoglia = entry.sogliaTests && entry.sogliaTests.length ? entry.sogliaTests[entry.sogliaTests.length - 1] : null;
  const thousandSeconds = lastThousand ? RipeteCalc.parseThousand(lastThousand.value) : null;
  return [
    entry.name || '',
    entry.surname || '',
    lastVam ? `${lastVam.value} km/h` : '',
    thousandSeconds ? RipeteCalc.formatSeconds(thousandSeconds) : '',
    lastSoglia ? (lastSoglia.meters ? `${lastSoglia.meters} m` : lastSoglia.value) : '',
  ];
}

// Prima data registrata per l'atleta (il più vecchio dei suoi risultati):
// i militari non hanno un campo "creato il" a parte, ma vengono registrati
// esattamente nel momento in cui si inserisce il primo risultato, quindi
// questa data coincide con la registrazione.
function athleteRegistrationDate(entry) {
  const records = getAthleteTimeRecords(entry);
  return records.length ? records[0].date : '';
}

const DATA_DOMAIN_CSV = {
  athletes: {
    filename: 'lapsi-militari.csv',
    headers: ['N.', 'Nome', 'Cognome', 'Corpo militare', 'Data di registrazione', 'Data concorso', 'Esito concorso', 'Attività'],
    rows: (list) => list.map((entry, index) => {
      const esito = entry.competitionResult === 'passed' ? 'Superato'
        : entry.competitionResult === 'failed' ? 'Non superato'
        : 'In corso';
      return [
        index + 1, entry.name || '', entry.surname || '', entry.military || '',
        athleteRegistrationDate(entry), entry.concorsoDate || '', esito, entry.activity || '',
      ];
    }),
    summary: (list) => {
      const passed = list.filter((e) => e.competitionResult === 'passed').length;
      const failed = list.filter((e) => e.competitionResult === 'failed').length;
      const pending = list.length - passed - failed;
      return `Totale: ${list.length} militari (${passed} superati, ${failed} non superati, ${pending} in corso).`;
    },
  },
  velocisti: {
    filename: 'lapsi-velocita.csv',
    headers: ['Nome', 'Cognome', 'Specialità', 'N. test sprint registrati', 'N. risultati gara'],
    rows: (list) => list.map((entry) => [
      entry.name || '', entry.surname || '', entry.specialty || '',
      (entry.sprintTests || []).length, (entry.raceResults || []).length,
    ]),
  },
  master: {
    filename: 'lapsi-master.csv',
    headers: ['Nome', 'Cognome', 'Ultima VAM', 'Ultimo Tempo sul 1000', 'Ultima Soglia'],
    rows: (list) => list.map(masterCsvRow),
  },
  mezzofondo: {
    filename: 'lapsi-mezzofondo.csv',
    headers: ['Nome', 'Cognome', 'Ultima VAM', 'Ultimo Tempo sul 1000', 'Ultima Soglia'],
    rows: (list) => list.map(masterCsvRow),
  },
};

function exportDomainAsJson(key) {
  const domain = DATA_DOMAINS.find((d) => d.key === key);
  if (!domain) {
    return;
  }
  const list = domain.get();
  if (!list.length) {
    alert('Nessun dato da esportare.');
    return;
  }
  const payload = { lapsi: true, exportedAt: new Date().toISOString(), [key]: list };
  downloadTextFile(`lapsi-${key}.json`, JSON.stringify(payload, null, 2), 'application/json');
}

function exportDomainAsCsv(key) {
  const domain = DATA_DOMAINS.find((d) => d.key === key);
  const csvDef = DATA_DOMAIN_CSV[key];
  if (!domain || !csvDef) {
    return;
  }
  const list = domain.get();
  if (!list.length) {
    alert('Nessun dato da esportare.');
    return;
  }
  const summaryLine = csvDef.summary ? csvDef.summary(list) : null;
  const csv = buildCsv(csvDef.headers, csvDef.rows(list), summaryLine);
  downloadTextFile(csvDef.filename, csv, 'text/csv;charset=utf-8');
}

const EXPORT_IMPORT_SCOPE_OPTIONS = [
  { value: 'all', label: 'Tutto il sito' },
  { value: 'athletes', label: 'Militari' },
  { value: 'velocisti', label: 'Velocità' },
  { value: 'master', label: 'Master' },
  { value: 'mezzofondo', label: 'Mezzofondo' },
];

async function handleExportMenuClick() {
  setMenuOpen(false);
  const scope = await showChoice('Cosa vuoi esportare?', { options: EXPORT_IMPORT_SCOPE_OPTIONS });
  if (!scope) {
    return;
  }
  if (scope === 'all') {
    exportEntriesAsJson();
    return;
  }
  const format = await showChoice('In che formato?', {
    options: [
      { value: 'json', label: 'JSON (per reimportarlo in Lapsi)' },
      { value: 'csv', label: 'Foglio Excel (.csv)' },
    ],
  });
  if (format === 'json') {
    exportDomainAsJson(scope);
  } else if (format === 'csv') {
    exportDomainAsCsv(scope);
  }
}

let pendingImportScopeKey = null;

async function handleImportMenuClick() {
  setMenuOpen(false);
  const scope = await showChoice('Cosa vuoi importare?', { options: EXPORT_IMPORT_SCOPE_OPTIONS });
  if (!scope) {
    return;
  }
  pendingImportScopeKey = scope === 'all' ? null : scope;
  importFileInput.click();
}

function handleSuggestionInput() {
  renderSuggestions();
}


/* ===== Nuovi input: tempo "segmentato" + righello altezza ===== */

function wireSegInput(container) {
  if (!container.dataset.ctxwired) {
    container.dataset.ctxwired = '1';
    container.addEventListener('contextmenu', (event) => event.preventDefault());
  }
  const cells = [...container.querySelectorAll('.seg-cell')];
  cells.forEach((cell, index) => {
    if (cell.dataset.wired) {
      return;
    }
    cell.dataset.wired = '1';
    const maxLen = Number(cell.getAttribute('maxlength') || 2);
    const maxVal = Number(cell.dataset.max || 99);
    const padCell = () => {
      cell.value = (cell.value === '' ? '0' : cell.value).padStart(maxLen, '0');
    };

    cell.setAttribute('spellcheck', 'false');
    cell.setAttribute('autocorrect', 'off');
    cell.setAttribute('autocapitalize', 'off');

    // Niente menù contestuale / callout / selezione automatica su queste celle:
    // sono cifre, si digita e basta. Il primo tasto sostituisce il valore.
    let fresh = false;
    cell.addEventListener('contextmenu', (event) => event.preventDefault());
    cell.addEventListener('focus', () => { fresh = true; });
    cell.addEventListener('input', () => {
      fresh = false;
      let value = cell.value.replace(/\D/g, '').slice(0, maxLen);
      if (value !== '' && Number(value) > maxVal) {
        value = String(maxVal);
      }
      cell.value = value;
      if (value.length >= maxLen && index < cells.length - 1) {
        cells[index + 1].focus();
      }
    });
    cell.addEventListener('blur', padCell);
    cell.addEventListener('keydown', (event) => {
      if (/^\d$/.test(event.key) && fresh) {
        cell.value = '';
      }
      fresh = false;
      if (event.key === 'Backspace' && cell.value === '' && index > 0) {
        cells[index - 1].focus();
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        const current = Number(cell.value || 0);
        const next = Math.max(0, Math.min(maxVal, current + (event.key === 'ArrowUp' ? 1 : -1)));
        cell.value = String(next).padStart(maxLen, '0');
      }
    });
  });
}

function wireRuler(container) {
  if (container.dataset.wired) {
    return;
  }
  container.dataset.wired = '1';

  const min = Number(container.dataset.min || 0);
  const max = Number(container.dataset.max || 250);
  const step = Number(container.dataset.step || 5);
  const STEP_PX = 20;
  const count = Math.round((max - min) / step);
  const strip = container.querySelector('.ruler-strip');
  const readout = container.querySelector('.ruler-value');
  const metersInput = container.querySelector('.ruler-m');
  const cmInput = container.querySelector('.ruler-cm');

  strip.style.setProperty('--step-px', `${STEP_PX}px`);
  strip.innerHTML = Array.from({ length: count + 1 }, (_, i) => {
    const cm = min + i * step;
    const major = cm % 10 === 0;
    return `<span class="ruler-tick${major ? ' is-major' : ''}">${
      major ? `<i class="ruler-tick-label">${(cm / 100).toFixed(2)}</i>` : ''
    }</span>`;
  }).join('');

  const clampIndex = (i) => Math.max(0, Math.min(count, i));
  const cmToIndex = (cm) => clampIndex(Math.round((cm - min) / step));
  const indexToCm = (i) => min + i * step;

  let index = cmToIndex((Number(metersInput.value || 0) * 100) + Number(cmInput.value || 0));

  const setReadout = (cm) => {
    readout.textContent = cm <= 0 ? '—' : (cm / 100).toFixed(2);
    container.classList.toggle('is-empty', cm <= 0);
  };
  const commit = (i, animate) => {
    index = clampIndex(i);
    const cm = indexToCm(index);
    strip.style.transition = animate ? 'transform 0.16s ease-out' : 'none';
    strip.style.transform = `translateX(${-(index * STEP_PX)}px)`;
    metersInput.value = String(Math.floor(cm / 100));
    cmInput.value = String(cm % 100);
    setReadout(cm);
  };
  container._rulerSync = () => {
    commit(cmToIndex((Number(metersInput.value || 0) * 100) + Number(cmInput.value || 0)), false);
  };
  commit(index, false);

  let dragStartX = 0;
  let dragStartOffset = 0;
  let dragging = false;

  const begin = (clientX) => {
    dragging = true;
    dragStartX = clientX;
    dragStartOffset = -(index * STEP_PX);
    strip.style.transition = 'none';
  };
  const move = (clientX, event) => {
    if (!dragging) {
      return;
    }
    if (event && event.cancelable) {
      event.preventDefault();
    }
    const offset = Math.max(-(count * STEP_PX), Math.min(0, dragStartOffset + (clientX - dragStartX)));
    strip.style.transform = `translateX(${offset}px)`;
    setReadout(indexToCm(clampIndex(Math.round(-offset / STEP_PX))));
  };
  const end = () => {
    if (!dragging) {
      return;
    }
    dragging = false;
    const match = strip.style.transform.match(/-?[\d.]+/);
    const offset = match ? parseFloat(match[0]) : 0;
    commit(Math.round(-offset / STEP_PX), true);
  };

  container.addEventListener('pointerdown', (event) => {
    begin(event.clientX);
    if (container.setPointerCapture && event.pointerId != null) {
      try { container.setPointerCapture(event.pointerId); } catch (e) { /* noop */ }
    }
  });
  container.addEventListener('pointermove', (event) => move(event.clientX, event));
  container.addEventListener('pointerup', end);
  container.addEventListener('pointercancel', end);
  container.addEventListener('touchstart', (event) => begin(event.touches[0].clientX), { passive: true });
  container.addEventListener('touchmove', (event) => move(event.touches[0].clientX, event), { passive: false });
  container.addEventListener('touchend', end);
}

function wireCustomInputs(root = document) {
  root.querySelectorAll('.seg-input').forEach(wireSegInput);
  root.querySelectorAll('.ruler').forEach(wireRuler);
}

wireCustomInputs(document);

// Il campo "Data concorso" parte vuoto: se non lo si tocca, l'atleta viene
// salvato con concorsoDate = "--/--/--" invece della data odierna, così in
// scheda si vede subito che va aggiornata dalla sezione di modifica.
function initConcorsoDate() {
  const dayInput = document.getElementById('concorsoDay');
  const monthInput = document.getElementById('concorsoMonth');
  const yearInput = document.getElementById('concorsoYear');
  const nativeInput = document.getElementById('concorso-date');

  if (!dayInput || !monthInput || !yearInput) {
    return;
  }

  dayInput.value = '';
  monthInput.value = '';
  yearInput.value = '';

  if (nativeInput) {
    nativeInput.value = '';
  }
}

function syncConcorsoFromNative() {
  const nativeInput = document.getElementById('concorso-date');
  const dayInput = document.getElementById('concorsoDay');
  const monthInput = document.getElementById('concorsoMonth');
  const yearInput = document.getElementById('concorsoYear');
  if (!nativeInput || !dayInput || !monthInput || !yearInput) {
    return;
  }
  if (!nativeInput.value) {
    // Data cancellata dal picker: torna vuoto invece di restare sull'ultimo
    // valore scelto.
    dayInput.value = '';
    monthInput.value = '';
    yearInput.value = '';
    return;
  }
  const [year, month, day] = nativeInput.value.split('-').map(Number);
  if (year && month && day) {
    dayInput.value = pad(day);
    monthInput.value = pad(month);
    yearInput.value = pad(year % 100);
  }
}

const concorsoDateInput = document.getElementById('concorso-date');
if (concorsoDateInput) {
  concorsoDateInput.addEventListener('input', syncConcorsoFromNative);
  concorsoDateInput.addEventListener('change', syncConcorsoFromNative);
}

initConcorsoDate();

// Avatar input handler
avatarInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (file) {
    try {
      currentAvatarData = await fileToBase64(file);
      updateAvatarPreview();
    } catch (error) {
      console.error('Errore nel caricamento dell\'avatar:', error);
      alert('Errore nel caricamento dell\'immagine. Prova un file più piccolo.');
      avatarInput.value = '';
      currentAvatarData = null;
      updateAvatarPreview();
    }
  } else {
    currentAvatarData = null;
    updateAvatarPreview();
  }
});

// Click on avatar to open file picker
avatarPreview.addEventListener('click', () => {
  avatarInput.click();
});

// Update avatar preview when name/surname change
nameInput.addEventListener('input', updateAvatarPreview);
surnameInput.addEventListener('input', updateAvatarPreview);

form.addEventListener('submit', handleSubmit);
athletesList.addEventListener('click', handleListClick);
athletesList.addEventListener('submit', handleEditSubmit);
athletesList.addEventListener('input', (event) => {
  const input = event.target.closest('.notes-input');
  if (!input) {
    return;
  }
  const button = input.closest('.notes-block').querySelector('.notes-btn');
  button.disabled = input.value.trim() === '';
});
// Campi di "Modifica risultati precedenti": selezionano tutto il contenuto
// al focus, così si può sovrascrivere subito la cifra senza dover spostare
// prima il cursore a destra per cancellarla. Il select() è rimandato al tick
// successivo (setTimeout 0): chiamandolo subito, mentre il browser sta ancora
// gestendo il click che ha dato il focus, su Chrome desktop va in conflitto
// con il posizionamento nativo del cursore e apre per errore il menu
// contestuale di selezione — rimandandolo di un istante il conflitto sparisce
// e il comportamento resta identico (selezione visibile, sovrascrivibile).
athletesList.addEventListener('focusin', (event) => {
  const input = event.target.closest('.mini-input');
  if (input) {
    setTimeout(() => input.select(), 0);
  }
});
exportButton.addEventListener('click', handleExportMenuClick);
if (importButton && importFileInput) {
  importButton.addEventListener('click', handleImportMenuClick);
  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files && importFileInput.files[0];
    const scopeKey = pendingImportScopeKey;
    importFileInput.value = '';
    pendingImportScopeKey = null;
    await importEntriesFromJson(file, scopeKey);
  });
}
athleteSearchInput.addEventListener('input', () => {
  currentPage = 1;
  renderEntries();
});

// Pulsante "x" nel campo ricerca: compare appena si digita, cancella e rimette
// il focus. Riusabile per qualunque coppia input/pulsante (es. sezione Velocisti).
function wireSearchClear(input, clearButton) {
  if (!input || !clearButton) {
    return;
  }
  input.addEventListener('input', () => {
    clearButton.hidden = input.value.length === 0;
  });
  clearButton.addEventListener('click', () => {
    input.value = '';
    clearButton.hidden = true;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  });
}

wireSearchClear(athleteSearchInput, document.getElementById('athlete-search-clear'));

const athletePagination = document.getElementById('athlete-pagination');
if (athletePagination) {
  athletePagination.addEventListener('click', (event) => {
    const button = event.target.closest('[data-page]');
    if (!button || button.disabled) {
      return;
    }
    const page = Number(button.dataset.page);
    if (!Number.isFinite(page) || page === currentPage) {
      return;
    }
    currentPage = page;
    renderEntries();
    const head = document.querySelector('.list-head');
    if (head) {
      head.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  });
}

function setChipGroupSelection(group, value) {
  group.querySelectorAll('.fchip').forEach((chip) => {
    const isSelected = chip.dataset.value === value;
    chip.classList.toggle('selected', isSelected);
    chip.setAttribute('aria-pressed', String(isSelected));
  });
}

function getChipGroupSelection(group, fallback) {
  const selected = group.querySelector('.fchip.selected');
  return selected ? selected.dataset.value : fallback;
}

function syncFilterChips() {
  setChipGroupSelection(distanceChips, activeDistance);
  setChipGroupSelection(sortChips, activeSort);
  if (outcomeChips) {
    setChipGroupSelection(outcomeChips, activeOutcome);
  }
}

function revertFiltersDraft() {
  if (!filterSnapshot) {
    return;
  }
  activeDistance = filterSnapshot.distance;
  activeSort = filterSnapshot.sort;
  activeOutcome = filterSnapshot.outcome;
  activeIncludeDecided = filterSnapshot.includeDecided;
  filterSnapshot = null;
  currentPage = 1;
  syncFilterChips();
  renderEntries();
}

[distanceChips, sortChips, outcomeChips].forEach((group) => {
  if (!group) {
    return;
  }
  group.addEventListener('click', (event) => {
    const chip = event.target.closest('.fchip');
    if (!chip || !group.contains(chip)) {
      return;
    }
    setChipGroupSelection(group, chip.dataset.value);
    if (group === distanceChips) {
      activeDistance = chip.dataset.value;
    } else if (group === sortChips) {
      activeSort = chip.dataset.value;
    } else {
      activeOutcome = chip.dataset.value;
    }
    currentPage = 1;
    renderEntries();
  });
});

filtersApplyButton.addEventListener('click', async () => {
  // Il toggle Sì/No ha senso solo con "Tutti": con un filtro esplicito
  // Superati/Non superati non c'è ambiguità da chiedere.
  const hasDecided = activeOutcome === 'all' && getAthletes().some((entry) => entry.competitionResult);
  if (hasDecided) {
    const choice = await showChoice('Includere anche chi ha già un esito?', {
      detail: 'Atleti già segnati come Superato o Non superato.',
      options: [
        { value: 'yes', label: 'Sì, tra tutti', className: 'app-btn-ghost' },
        { value: 'no', label: 'No, solo attivi', className: 'app-btn-ghost' },
      ],
    });
    if (choice === 'yes') {
      activeIncludeDecided = true;
    } else if (choice === 'no') {
      activeIncludeDecided = false;
    }
    // popup chiuso senza scegliere: lascia invariato il valore attuale
  }
  filterSnapshot = null;
  currentPage = 1;
  setCollapsibleOpen(toggleFiltersButton, filtersPanel, false);
  toggleFiltersButton.setAttribute('aria-label', 'Mostra filtri');
  renderEntries();
});

filtersResetButton.addEventListener('click', () => {
  activeDistance = FILTER_DEFAULTS.distance;
  activeSort = FILTER_DEFAULTS.sort;
  activeOutcome = FILTER_DEFAULTS.outcome;
  activeIncludeDecided = FILTER_DEFAULTS.includeDecided;
  currentPage = 1;
  syncFilterChips();
  renderEntries();
});

syncFilterChips();

function setCollapsibleOpen(button, panel, open) {
  panel.hidden = !open;
  button.classList.toggle('open', open);
  button.setAttribute('aria-expanded', String(open));
}

function openRegisterScreen() {
  registerScreen.hidden = false;
  lockBodyScroll();
  registerScreen.scrollTop = 0;
  populateInsertionFields();
  nameInput.focus();
}

function closeRegisterScreen() {
  registerScreen.hidden = true;
  unlockBodyScroll();
}

if (openRegisterButton) {
  openRegisterButton.addEventListener('click', openRegisterScreen);
}
if (closeRegisterButton) {
  closeRegisterButton.addEventListener('click', closeRegisterScreen);
}
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') {
    return;
  }
  if (registerScreen && !registerScreen.hidden) {
    closeRegisterScreen();
  }
  if (velRegisterScreen && !velRegisterScreen.hidden) {
    closeVelRegisterScreen();
  }
  if (trainingNotesOverlay && !trainingNotesOverlay.hidden) {
    closeTrainingNotes();
  }
  if (calcOverlay && !calcOverlay.hidden) {
    closeCalc();
  }
});

function closeToolPanels(except) {
  if (except !== 'search') {
    setCollapsibleOpen(toggleSearchButton, searchPanel, false);
    toggleSearchButton.setAttribute('aria-label', 'Cerca atleta');
  }
  if (except !== 'filters') {
    if (!filtersPanel.hidden) {
      revertFiltersDraft();
    }
    setCollapsibleOpen(toggleFiltersButton, filtersPanel, false);
    toggleFiltersButton.setAttribute('aria-label', 'Mostra filtri');
  }
}

toggleSearchButton.addEventListener('click', () => {
  const open = searchPanel.hidden;
  closeToolPanels('search');
  setCollapsibleOpen(toggleSearchButton, searchPanel, open);
  toggleSearchButton.setAttribute('aria-label', open ? 'Nascondi ricerca' : 'Cerca atleta');
  if (open) {
    athleteSearchInput.focus();
  }
});

toggleFiltersButton.addEventListener('click', () => {
  const open = filtersPanel.hidden;
  closeToolPanels('filters');
  if (open) {
    filterSnapshot = { distance: activeDistance, sort: activeSort, outcome: activeOutcome, includeDecided: activeIncludeDecided };
    syncFilterChips();
    setCollapsibleOpen(toggleFiltersButton, filtersPanel, true);
    toggleFiltersButton.setAttribute('aria-label', 'Chiudi filtri');
  } else {
    revertFiltersDraft();
    setCollapsibleOpen(toggleFiltersButton, filtersPanel, false);
    toggleFiltersButton.setAttribute('aria-label', 'Mostra filtri');
  }
});
nameInput.addEventListener('input', handleSuggestionInput);
surnameInput.addEventListener('input', handleSuggestionInput);
athleteSuggestions.addEventListener('click', handleListClick);

// ===================== Sezione "Velocisti" =====================
// Dominio dati separato dagli atleti militari (storage a parte): anagrafica
// leggera (avatar, nome/cognome, specialità) + un taccuino con tre registri —
// risultati cronometrati (100/200/400, vento facoltativo), test rapidi
// (balzi/lanciati/VAM...) e note — riusando dove possibile grafico e notes
// già costruiti per gli atleti militari.
const STORAGE_KEY_VELOCISTI = 'lapsi-velocisti';
const SPECIALTY_OPTIONS = ['100mt', '200mt', '400mt'];
const TEST_TYPE_OPTIONS = ['30m lanciati', 'CMJ', 'SJ', 'Balzo da fermo', 'Altro'];
const VEL_PAGE_SIZE = 5;
const VEL_FILTER_DEFAULTS = { specialty: 'Tutte', sort: 'az' };

const velOpenRegisterButton = document.getElementById('vel-open-register');
const velCloseRegisterButton = document.getElementById('vel-close-register');
const velRegisterScreen = document.getElementById('velocisti-register-screen');
const velForm = document.getElementById('velocista-form');
const velNameInput = document.getElementById('vel-name');
const velSurnameInput = document.getElementById('vel-surname');
const velAvatarInput = document.getElementById('vel-avatar');
const velAvatarPreview = document.getElementById('vel-avatar-preview');
const velSpecialtyInput = document.getElementById('vel-specialty');
const velList = document.getElementById('vel-list');
const velEmptyState = document.getElementById('vel-empty-state');
const velCountEl = document.getElementById('vel-count');
const velSearchInput = document.getElementById('vel-search');
const velToggleSearchButton = document.getElementById('vel-toggle-search');
const velSearchPanel = document.getElementById('vel-search-panel');
const velToggleFiltersButton = document.getElementById('vel-toggle-filters');
const velFiltersPanel = document.getElementById('vel-filters');
const velSpecialtyChips = document.getElementById('vel-specialty-chips');
const velSortChips = document.getElementById('vel-sort-chips');
const velFiltersApplyButton = document.getElementById('vel-filters-apply');
const velFiltersResetButton = document.getElementById('vel-filters-reset');
const velPaginationNav = document.getElementById('vel-pagination');
const velCompactListEl = document.getElementById('vel-compact-list');

let cachedVelocisti = [];
let velActiveSpecialty = VEL_FILTER_DEFAULTS.specialty;
let velActiveSort = VEL_FILTER_DEFAULTS.sort;
let velFilterSnapshot = null;
let velCurrentPage = 1;
let velCompactActive = false;
let currentVelAvatarData = null;

function getVelocisti() {
  return [...cachedVelocisti];
}

// Un risultato cronometrato (100/200/400). Il vento è facoltativo: si registra
// solo se lo si conosce, non è un dato obbligatorio come nel modello da pista.
function normalizeVelResult(record) {
  if (!record || typeof record !== 'object') {
    return null;
  }
  const time = String(record.time || '').trim();
  if (!time || time === '00:00:00.0') {
    return null;
  }
  return {
    id: record.id || `vr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    activity: SPECIALTY_OPTIONS.includes(record.activity) ? record.activity : SPECIALTY_OPTIONS[0],
    time,
    date: String(record.date || ''),
    wind: record.wind != null ? String(record.wind).trim() : '',
    createdAt: record.createdAt || new Date(0).toISOString(),
  };
}

// Una prova/test non cronometrato (balzi, lanciati, VAM...): tipo libero da un
// piccolo elenco + valore libero, niente catalogo/protocollo rigido.
function normalizeVelTest(record) {
  if (!record || typeof record !== 'object') {
    return null;
  }
  const value = String(record.value || '').trim();
  if (!value) {
    return null;
  }
  return {
    id: record.id || `vt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    type: record.type ? String(record.type) : 'Altro',
    value,
    note: record.note ? String(record.note) : '',
    date: String(record.date || ''),
    createdAt: record.createdAt || new Date(0).toISOString(),
  };
}

// ----- Gare velocisti (card Velocisti) -----
// Stessa idea delle gare dei Master (form + elenco nella sezione "Gare",
// risultati migliori nella card chiusa) ma sulle discipline della velocità.
// Il vento è facoltativo (m/s), come nei risultati cronometrati già presenti.
const VEL_RACE_TYPES = [
  ['60', '60 m'],
  ['100', '100 m'],
  ['200', '200 m'],
  ['400', '400 m'],
  ['60hs', '60 hs'],
  ['100hs', '100 hs'],
  ['110hs', '110 hs'],
  ['400hs', '400 hs'],
  ['4x100', '4x100'],
  ['4x400', '4x400'],
];
const VEL_RACE_LABELS = Object.fromEntries(VEL_RACE_TYPES);

let velRaceEditing = new Map();

function normalizeVelRaceResult(record) {
  if (!record || typeof record !== 'object') {
    return null;
  }
  const type = String(record.type || '');
  const result = String(record.result || '').trim();
  if (!VEL_RACE_LABELS[type] || !result) {
    return null;
  }
  return {
    id: record.id || `vrace-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    result,
    date: String(record.date || ''),
    location: String(record.location || '').trim(),
    wind: String(record.wind || '').trim(),
    createdAt: record.createdAt || new Date(0).toISOString(),
  };
}

// "10,45" -> 10.45 ; "1:02,34" -> 62.34 ; null se il formato non torna.
function velRaceSeconds(result) {
  const match = /^(?:(\d+):)?(\d{1,2}),(\d{2})$/.exec(String(result || '').trim());
  if (!match) {
    return null;
  }
  return (match[1] ? Number(match[1]) * 60 : 0) + Number(match[2]) + Number(match[3]) / 100;
}

// Icona vento (tre raffiche), messa dopo valore e unità nella card chiusa;
// negli elenchi solo il testo.
const VEL_WIND_ICON = '<svg class="vel-wind-icon" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.6 4.6A2 2 0 1 1 11 8H2"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2"/><path d="M17.7 7.7A2.5 2.5 0 1 1 19.5 12H2"/></svg>';

function velRaceMeta(race, { windIcon = false } = {}) {
  const wind = race.wind
    ? `${escapeHtml(race.wind)} m/s${windIcon ? VEL_WIND_ICON : ''}`
    : '';
  return [escapeHtml(race.location), escapeHtml(shortYearDate(race.date)), wind]
    .filter(Boolean).join(' · ');
}

// Card chiusa: per ogni disciplina il miglior tempo (a parità il più
// recente), al massimo 6 discipline — quelle con la gara più recente — in
// ordine di disciplina. Senza gare non compare niente.
function velRaceSummaryMarkup(entry) {
  const best = new Map();
  (entry.raceResults || []).forEach((race) => {
    const seconds = velRaceSeconds(race.result);
    if (seconds === null) {
      return;
    }
    const current = best.get(race.type);
    const date = parseItDate(race.date) || 0;
    if (!current || seconds < current.seconds || (seconds === current.seconds && date > current.date)) {
      best.set(race.type, { race, seconds, date });
    }
  });
  const chosen = [...best.values()].sort((a, b) => b.date - a.date).slice(0, 6);
  if (!chosen.length) {
    return '';
  }
  const rows = VEL_RACE_TYPES
    .map(([type]) => chosen.find((item) => item.race.type === type))
    .filter(Boolean)
    .map(({ race }) => `
      <div class="v2-race-row">
        <span class="v2-race-type">${MTEST_TROPHY_ICON}<span>${escapeHtml(VEL_RACE_LABELS[race.type])}</span></span>
        <span class="v2-race-time-block">
          <span class="v2-race-result">${escapeHtml(race.result)}</span>
          <span class="v2-race-meta">${velRaceMeta(race, { windIcon: true })}</span>
        </span>
      </div>
    `).join('');
  return `<div class="v2-race-list">${rows}</div>`;
}

function velRacesSectionMarkup(entry) {
  const results = [...(entry.raceResults || [])]
    .sort((a, b) => (parseItDate(b.date) || 0) - (parseItDate(a.date) || 0));
  const editingId = velRaceEditing.get(entry.id) || null;
  const editingRace = editingId ? results.find((race) => race.id === editingId) : null;

  const listMarkup = results.length
    ? results.map((race) => `
        <div class="race-entry${race.id === editingId ? ' race-entry-editing' : ''}">
          <span class="race-entry-type">${escapeHtml(VEL_RACE_LABELS[race.type] || race.type)}</span>
          <span class="race-entry-result">${escapeHtml(race.result)}</span>
          <span class="race-entry-meta">${velRaceMeta(race) || '—'}</span>
          <button type="button" class="race-entry-edit" data-id="${escapeHtml(race.id)}" aria-label="Modifica questo risultato">✎</button>
          <button type="button" class="race-entry-del" data-id="${escapeHtml(race.id)}" aria-label="Elimina questo risultato">${MTEST_DEL_ICON}</button>
        </div>
      `).join('')
    : '<div class="race-empty">Nessuna gara ancora aggiunta.</div>';

  const defaultType = editingRace ? editingRace.type : VEL_RACE_TYPES[1][0];
  const resultDigits = editingRace ? editingRace.result.replace(/[^0-9]/g, '') : '';
  const typeOptions = VEL_RACE_TYPES.map(([value, label]) => `<option value="${value}"${value === defaultType ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('');
  const cancelBtn = editingId
    ? `<button type="button" class="race-cancel-btn" data-id="${entry.id}" aria-label="Annulla modifica" title="Annulla modifica">${MTEST_CLOSE_ICON}</button>`
    : '';

  return `
    <div class="race-form" data-id="${entry.id}"${editingId ? ` data-editing-id="${escapeHtml(editingId)}"` : ''}>
      <div class="field-row">
        <div class="field-group">
          <label>Disciplina</label>
          <select class="race-type-input">${typeOptions}</select>
        </div>
        <div class="field-group">
          <label>Risultato</label>
          <input type="text" inputmode="numeric" autocomplete="off" class="race-result-input" data-digits="${resultDigits}" value="${escapeHtml(formatRaceResultMask(resultDigits, defaultType))}" placeholder="10,45" />
        </div>
      </div>
      <div class="field-row">
        <div class="field-group">
          <label>Data</label>
          <input type="date" class="race-date-input" value="${editingRace ? itDateToIso(editingRace.date) : ''}" />
        </div>
        <div class="field-group">
          <label>Luogo</label>
          <input type="text" class="race-location-input" placeholder="es. Milano" autocomplete="off" value="${escapeHtml(editingRace ? editingRace.location : '')}" />
        </div>
      </div>
      <div class="field-row">
        <div class="field-group">
          <label>Vento (m/s, facoltativo)</label>
          <input type="text" inputmode="decimal" class="race-wind-input" placeholder="es. +1,2" autocomplete="off" value="${escapeHtml(editingRace ? editingRace.wind : '')}" />
        </div>
      </div>
      <div class="race-form-actions">
        <button type="button" class="race-add-btn" data-id="${entry.id}">${editingId ? MTEST_CHECK_ICON : MTEST_PLUS_ICON} ${editingId ? 'Salva modifiche' : 'Aggiungi gara'}</button>
        ${cancelBtn}
      </div>
    </div>
    <div class="race-list">${listMarkup}</div>
  `;
}

async function handleVelRaceAdd(addBtn) {
  const form = addBtn.closest('.race-form');
  const athleteId = form.dataset.id;
  const editingId = form.dataset.editingId || null;
  const result = form.querySelector('.race-result-input').value.trim();
  const dateIso = form.querySelector('.race-date-input').value;
  if (!result || !dateIso) {
    alert('Inserisci almeno il risultato e la data.');
    return;
  }
  const seconds = velRaceSeconds(result);
  if (seconds === null || seconds < 5 || seconds > 600) {
    alert('Risultato non valido: usa il formato 10,45 oppure 1:02,34.');
    return;
  }
  const entries = getVelocisti();
  const index = entries.findIndex((entry) => entry.id === athleteId);
  if (index === -1) {
    return;
  }
  const raceData = {
    type: form.querySelector('.race-type-input').value,
    result,
    date: isoDateToIt(dateIso),
    location: form.querySelector('.race-location-input').value.trim(),
    wind: form.querySelector('.race-wind-input').value.trim(),
  };
  const currentList = Array.isArray(entries[index].raceResults) ? entries[index].raceResults : [];
  const nextList = editingId
    ? currentList.map((race) => (race.id === editingId ? { ...race, ...raceData } : race))
    : [...currentList, {
      id: `vrace-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      ...raceData,
      createdAt: new Date().toISOString(),
    }];
  entries[index] = { ...entries[index], raceResults: nextList };
  await saveVelocisti(entries);
  velRaceEditing.delete(athleteId);
  renderVelocisti();
  showToast('Salvato!');
}

async function handleVelRaceDelete(delBtn) {
  const athleteId = delBtn.closest('.athlete-item').dataset.id;
  const raceId = delBtn.dataset.id;
  const entries = getVelocisti();
  const index = entries.findIndex((entry) => entry.id === athleteId);
  if (index === -1) {
    return;
  }
  const currentList = Array.isArray(entries[index].raceResults) ? entries[index].raceResults : [];
  entries[index] = { ...entries[index], raceResults: currentList.filter((race) => race.id !== raceId) };
  await saveVelocisti(entries);
  if (velRaceEditing.get(athleteId) === raceId) {
    velRaceEditing.delete(athleteId);
  }
  renderVelocisti();
}

// Una sessione di test sprint. Fotocellule/video: 30 m da fermo, 30 m
// lanciati, 150 m. Cronometro a mano: 60 m e 150 m. Tempi in secondi.
const VEL_SPRINT_KEYS = { fotocellule: ['t30f', 't30l', 't150'], cronometro: ['t60', 't150'] };

function normalizeVelSprintTest(record) {
  if (!record || typeof record !== 'object') {
    return null;
  }
  const mode = VEL_SPRINT_KEYS[record.mode] ? record.mode : null;
  if (!mode) {
    return null;
  }
  const times = {};
  for (const key of VEL_SPRINT_KEYS[mode]) {
    const value = Number(record[key]);
    if (!Number.isFinite(value) || value <= 0) {
      return null;
    }
    times[key] = value;
  }
  return {
    id: record.id || `vs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    mode,
    ...times,
    date: String(record.date || ''),
    createdAt: record.createdAt || new Date(0).toISOString(),
  };
}

function normalizeVelocista(entry) {
  if (!entry || typeof entry !== 'object') {
    return null;
  }
  return {
    id: entry.id || `vel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: entry.name || '',
    surname: entry.surname || '',
    avatar: entry.avatar || null,
    specialty: SPECIALTY_OPTIONS.includes(entry.specialty) ? entry.specialty : '',
    createdAt: entry.createdAt || new Date(0).toISOString(),
    results: Array.isArray(entry.results) ? entry.results.map(normalizeVelResult).filter(Boolean) : [],
    tests: Array.isArray(entry.tests) ? entry.tests.map(normalizeVelTest).filter(Boolean) : [],
    sprintMode: VEL_SPRINT_KEYS[entry.sprintMode] ? entry.sprintMode : 'fotocellule',
    sprintTests: Array.isArray(entry.sprintTests) ? entry.sprintTests.map(normalizeVelSprintTest).filter(Boolean) : [],
    raceResults: Array.isArray(entry.raceResults) ? entry.raceResults.map(normalizeVelRaceResult).filter(Boolean) : [],
    notes: normalizeNotes(entry.notes),
  };
}

function persistVelocisti(entries) {
  try {
    localStorage.setItem(STORAGE_KEY_VELOCISTI, JSON.stringify(entries));
  } catch (error) {
    console.error('Impossibile salvare i velocisti in localStorage:', error);
  }
}

function readVelocisti() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VELOCISTI);
    const parsed = raw !== null ? JSON.parse(raw) : [];
    const normalized = Array.isArray(parsed) ? parsed.map(normalizeVelocista).filter(Boolean) : [];
    cachedVelocisti = normalized;
    return normalized;
  } catch (error) {
    console.warn('Errore lettura velocisti da localStorage:', error);
    cachedVelocisti = [];
    return [];
  }
}

async function saveVelocisti(entries) {
  // Rinormalizza sempre prima di salvare: evita che un record creato "a mano"
  // (es. in un punto del codice che dimentica results/tests/notes) rompa il
  // rendering più avanti — stesso principio di readVelocisti.
  const normalized = entries.map(normalizeVelocista).filter(Boolean);
  cachedVelocisti = normalized;
  persistVelocisti(normalized);
}

function getFilteredVelocisti() {
  const query = velSearchInput.value.trim().toLowerCase();
  const specialtyFilter = velActiveSpecialty;
  const sortValue = velActiveSort;

  const filtered = cachedVelocisti.filter((entry) => {
    const specialtyMatch = specialtyFilter === 'Tutte' || entry.specialty === specialtyFilter;
    const name = (entry.name || '').toLowerCase();
    const surname = (entry.surname || '').toLowerCase();
    const searchMatch = !query || name.includes(query) || surname.includes(query) || `${name} ${surname}`.includes(query);
    return specialtyMatch && searchMatch;
  });

  filtered.sort((a, b) => {
    if (sortValue === 'az' || sortValue === 'za') {
      const aName = `${a.name} ${a.surname}`.trim().toLowerCase();
      const bName = `${b.name} ${b.surname}`.trim().toLowerCase();
      const cmp = aName.localeCompare(bName, 'it');
      return sortValue === 'az' ? cmp : -cmp;
    }
    const aDate = new Date(a.createdAt || 0).getTime();
    const bDate = new Date(b.createdAt || 0).getTime();
    return sortValue === 'recent' ? bDate - aDate : aDate - bDate;
  });

  return filtered;
}

function renderVelPagination(total) {
  const nav = velPaginationNav;
  if (!nav) {
    return;
  }
  const totalPages = Math.max(1, Math.ceil(total / VEL_PAGE_SIZE));
  if (totalPages <= 1) {
    nav.hidden = true;
    nav.innerHTML = '';
    return;
  }
  nav.hidden = false;
  nav.innerHTML = paginationMarkup(velCurrentPage, totalPages);
}

// Una sola card "aperta" per volta, come nella sezione C. Militari.
function velCollapseOtherCards(exceptItem) {
  velList.querySelectorAll('.athlete-item').forEach((item) => {
    if (item === exceptItem) {
      return;
    }
    const panel = item.querySelector('.projection-panel');
    if (panel && !panel.hidden) {
      panel.hidden = true;
      velExpandedPanels.delete(item.dataset.id);
      const toggle = item.querySelector('.projection-toggle');
      if (toggle) {
        toggle.setAttribute('aria-expanded', 'false');
        toggle.style.transform = 'rotate(0deg)';
      }
    }
    const editForm = item.querySelector('.edit-form');
    if (editForm && !editForm.hidden) {
      editForm.hidden = true;
    }
  });
}

// Blocco note del velocista: stessa markup/logica di buildNotesBlock, ma
// legge/scrive nello store dei velocisti invece che in quello degli atleti.
function buildVelNotesBlock(entry) {
  const notes = Array.isArray(entry.notes) ? entry.notes : [];
  const logMarkup = notes.length
    ? notes.map((note) => `
        <div class="notes-entry">
          <div class="notes-entry-text">${escapeHtml(note.text)}</div>
          <div class="notes-entry-date">${escapeHtml(note.savedAt)}</div>
        </div>
      `).join('')
    : '<div class="notes-empty">Nessuna nota</div>';
  return `
    <div class="notes-block" data-velocista-id="${escapeHtml(entry.id)}">
      <div class="notes-label">Note</div>
      <div class="notes-log">${logMarkup}</div>
      <div class="notes-new">
        <textarea class="notes-input" rows="2" placeholder="Aggiungi una nota…"></textarea>
        <div class="notes-foot">
          <button type="button" class="notes-clear" aria-label="Cancella tutte le note" title="Cancella tutte le note" ${notes.length ? '' : 'hidden'}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" />
            </svg>
          </button>
          <button type="button" class="notes-btn" disabled>Salva</button>
        </div>
      </div>
    </div>
  `;
}

async function handleVelNotesAdd(button) {
  const block = button.closest('.notes-block');
  if (!block) {
    return;
  }
  const input = block.querySelector('.notes-input');
  const text = input.value.trim();
  if (!text) {
    return;
  }

  const velocistaId = block.dataset.velocistaId;
  const entries = getVelocisti();
  const index = entries.findIndex((entry) => entry.id === velocistaId);
  if (index === -1) {
    return;
  }

  const now = getNowParts();
  const stamp = `${shortYearDate(now.date)} ${now.time.slice(0, 5)}`;
  const newNote = {
    id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    text,
    savedAt: stamp,
  };
  const current = Array.isArray(entries[index].notes) ? entries[index].notes : [];
  entries[index] = { ...entries[index], notes: [...current, newNote] };
  await saveVelocisti(entries);

  const log = block.querySelector('.notes-log');
  const empty = log.querySelector('.notes-empty');
  if (empty) {
    empty.remove();
  }
  const entryEl = document.createElement('div');
  entryEl.className = 'notes-entry';
  entryEl.innerHTML = `<div class="notes-entry-text">${escapeHtml(text)}</div><div class="notes-entry-date">${escapeHtml(stamp)}</div>`;
  log.appendChild(entryEl);
  log.scrollTop = log.scrollHeight;

  input.value = '';
  button.disabled = true;
  const clearButton = block.querySelector('.notes-clear');
  if (clearButton) {
    clearButton.hidden = false;
  }
  showToast('Nota aggiunta!');
}

async function handleVelNotesClear(button) {
  const block = button.closest('.notes-block');
  if (!block) {
    return;
  }
  const velocistaId = block.dataset.velocistaId;
  const entries = getVelocisti();
  const index = entries.findIndex((entry) => entry.id === velocistaId);
  if (index === -1) {
    return;
  }
  if (!(Array.isArray(entries[index].notes) && entries[index].notes.length)) {
    return;
  }

  const confirmed = await showConfirm('Cancellare tutte le note?', {
    detail: "L'operazione non è reversibile.",
    confirmText: 'Cancella',
  });
  if (!confirmed) {
    return;
  }

  entries[index] = { ...entries[index], notes: [] };
  await saveVelocisti(entries);

  block.querySelector('.notes-log').innerHTML = '<div class="notes-empty">Nessuna nota</div>';
  button.hidden = true;
  showToast('Note cancellate!');
}

function renderVelocisti() {
  const entries = getFilteredVelocisti();
  const searchQuery = velSearchInput.value.trim().toLowerCase();
  velList.innerHTML = '';

  if (velCountEl) {
    velCountEl.textContent = String(entries.length);
  }

  if (!entries.length) {
    velEmptyState.style.display = 'flex';
    renderVelPagination(0);
    return;
  }

  velEmptyState.style.display = 'none';

  const totalPages = Math.max(1, Math.ceil(entries.length / VEL_PAGE_SIZE));
  velCurrentPage = Math.min(Math.max(1, velCurrentPage), totalPages);
  const pageEntries = entries.slice((velCurrentPage - 1) * VEL_PAGE_SIZE, velCurrentPage * VEL_PAGE_SIZE);

  pageEntries.forEach((entry) => {
    const item = document.createElement('li');
    item.className = 'athlete-item card-v2';
    item.dataset.id = entry.id;

    const avatarMarkup = entry.avatar
      ? `<span class="v2-avatar" style="background-image:url('${entry.avatar}')"></span>`
      : `<span class="v2-avatar v2-avatar-initials">${escapeHtml(getInitials(entry.name, entry.surname))}</span>`;

    const specialtyLabel = entry.specialty || 'Nessuna specialità';

    const results = [...entry.results].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    const tests = [...entry.tests].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    const tilesMarkup = velRaceSummaryMarkup(entry);

    item.innerHTML = `
      <span class="v2-accent" aria-hidden="true"></span>
      <div class="v2-head">
        ${avatarMarkup}
        <div class="v2-id">
          <div class="v2-name">${highlightMatch(entry.name, searchQuery)} ${highlightMatch(entry.surname, searchQuery)}</div>
          <div class="v2-meta">
            <span class="v2-corp">${escapeHtml(specialtyLabel)}</span>
          </div>
        </div>
      </div>
      ${tilesMarkup}
      <div class="v2-actions"></div>
    `;

    const actionsWrap = item.querySelector('.v2-actions');

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'delete-btn';
    deleteButton.dataset.id = entry.id;
    deleteButton.setAttribute('aria-label', 'Elimina velocista');
    deleteButton.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'edit-btn';
    editButton.dataset.id = entry.id;
    editButton.textContent = '✎';
    editButton.setAttribute('aria-label', 'Modifica velocista');

    const projectionToggle = document.createElement('button');
    projectionToggle.type = 'button';
    projectionToggle.className = 'projection-toggle';
    projectionToggle.dataset.id = entry.id;
    projectionToggle.textContent = '→';
    projectionToggle.setAttribute('aria-label', 'Mostra dettagli');
    const isExpanded = velExpandedPanels.has(entry.id);
    projectionToggle.setAttribute('aria-expanded', String(isExpanded));
    projectionToggle.style.transform = isExpanded ? 'rotate(90deg)' : 'rotate(0deg)';

    actionsWrap.appendChild(deleteButton);
    actionsWrap.appendChild(editButton);
    actionsWrap.appendChild(projectionToggle);

    const panel = document.createElement('div');
    panel.className = 'projection-panel';
    panel.hidden = !isExpanded;

    const smallTrashIcon = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/></svg>';

    const resultsHistoryMarkup = results.length
      ? results.map((record) => `
          <div class="history-row">
            <span>${escapeHtml(record.activity)} • ${escapeHtml(shortYearDate(record.date || ''))}${record.wind ? ` • ${escapeHtml(record.wind)} m/s` : ''}</span>
            <span class="history-row-right">
              <strong>${escapeHtml(record.time)}</strong>
              <button type="button" class="history-del-btn vel-result-del" data-id="${escapeHtml(record.id)}" aria-label="Elimina risultato">${smallTrashIcon}</button>
            </span>
          </div>
        `).join('')
      : '<div class="history-row history-empty">Nessun risultato registrato ancora.</div>';

    const testsMarkup = tests.length
      ? tests.map((record) => `
          <div class="projection-row">
            <span>${escapeHtml(record.type)} • ${escapeHtml(shortYearDate(record.date || ''))}${record.note ? ` — ${escapeHtml(record.note)}` : ''}</span>
            <span class="history-row-right">
              <strong>${escapeHtml(record.value)}</strong>
              <button type="button" class="history-del-btn vel-test-del" data-id="${escapeHtml(record.id)}" aria-label="Elimina test">${smallTrashIcon}</button>
            </span>
          </div>
        `).join('')
      : '<div class="history-row history-empty">Nessun test registrato ancora.</div>';

    panel.innerHTML = `
      ${velSprintSectionMarkup(entry)}
      ${velRacesAccordionMarkup(entry)}
      <div class="time-history">
        <div class="history-header">Risultati</div>
        ${resultsHistoryMarkup}
      </div>
      ${buildResultsChart(results, [])}
      <div class="projection-section">
        <div class="projection-label">Test</div>
        ${testsMarkup}
      </div>
      ${buildVelNotesBlock(entry)}
    `;
    item.appendChild(panel);

    velList.appendChild(item);
  });

  renderVelPagination(entries.length);
}

// Conteggio cliccabile, stesso comportamento di Master/Mezzofondo e di
// Settore giovanile: elenco compatto (solo nome, nessun distintivo) al
// posto delle card.
function velOpenCompactList() {
  if (!velCompactListEl || !velCountEl) {
    return;
  }
  velCompactActive = true;
  const sorted = [...getVelocisti()].sort((a, b) => {
    const aName = `${a.name} ${a.surname}`.trim().toLowerCase();
    const bName = `${b.name} ${b.surname}`.trim().toLowerCase();
    return aName.localeCompare(bName, 'it');
  });
  velCompactListEl.innerHTML = sorted.length
    ? sorted.map((entry) => `
        <button type="button" class="athlete-compact-row" data-id="${entry.id}">
          <span class="athlete-compact-name">${escapeHtml(entry.name)} ${escapeHtml(entry.surname)}</span>
        </button>
      `).join('')
    : '<div class="athlete-compact-empty">Nessun velocista ancora registrato.</div>';
  velCompactListEl.hidden = false;
  velList.hidden = true;
  velEmptyState.style.display = 'none';
  if (velPaginationNav) {
    velPaginationNav.hidden = true;
  }
  velCountEl.setAttribute('aria-expanded', 'true');
  velCountEl.setAttribute('aria-label', 'Torna alle card');
  velCountEl.innerHTML = ATHLETE_COUNT_CLOSE_ICON;
  requestAnimationFrame(() => velCompactListEl.classList.add('is-in'));
}

function velCloseCompactList({ focusId = null } = {}) {
  if (!velCompactListEl || !velCountEl) {
    return;
  }
  velCompactActive = false;
  velCountEl.setAttribute('aria-expanded', 'false');
  velCountEl.setAttribute('aria-label', "Mostra l'elenco compatto degli atleti");

  const finishClose = () => {
    velCompactListEl.hidden = true;
    renderVelocisti();
    if (focusId) {
      requestAnimationFrame(() => {
        const item = velList.querySelector(`.athlete-item[data-id="${focusId}"]`);
        if (!item) {
          return;
        }
        const toggle = item.querySelector('.projection-toggle');
        if (toggle && toggle.getAttribute('aria-expanded') !== 'true') {
          toggle.click();
        } else {
          scrollCardIntoView(item);
        }
      });
    }
  };

  if (!velCompactListEl.hidden) {
    velCompactListEl.classList.remove('is-in');
    let done = false;
    const onEnd = () => {
      if (done) return;
      done = true;
      finishClose();
    };
    velCompactListEl.addEventListener('transitionend', onEnd, { once: true });
    setTimeout(onEnd, 220);
  } else {
    finishClose();
  }
}

if (velCountEl) {
  velCountEl.addEventListener('click', () => {
    if (velCompactActive) {
      velCloseCompactList();
    } else {
      velOpenCompactList();
    }
  });
}
if (velCompactListEl) {
  velCompactListEl.addEventListener('click', (event) => {
    const row = event.target.closest('.athlete-compact-row');
    if (!row) {
      return;
    }
    velCloseCompactList({ focusId: row.dataset.id });
  });
}

// ----- Test sprint e profilo (card Velocisti) -----
// Stato solo di UI (non persistito), stesso schema della card Master: id dei
// pannelli "→" aperti e stato aperto/chiuso delle sezioni <details>, altrimenti
// ogni salvataggio (che rifà il render) le richiuderebbe.
let velExpandedPanels = new Set();
let velSectionOpen = new Map();
function velSectionIsOpen(entryId, key, defaultOpen) {
  const mapKey = `${entryId}:${key}`;
  if (!velSectionOpen.has(mapKey)) {
    velSectionOpen.set(mapKey, defaultOpen);
  }
  return velSectionOpen.get(mapKey);
}

const VEL_SPRINT_TESTS = {
  t30f: {
    label: '30 m da fermo',
    placeholder: '4,60',
    desc: "Misura l'accelerazione, la capacità di mettere forza a terra nei primi appoggi. Dipende molto dalla forza massima e dalla tecnica di partenza.",
  },
  t30l: {
    label: '30 m lanciati',
    placeholder: '3,20',
    hint: '(con 20-30 m di rincorsa)',
    desc: "Misura la velocità massima pura, senza la componente di partenza. È il dato che l'accelerazione da sola non ti dà.",
  },
  t60: {
    label: '60 m',
    placeholder: '7,70',
    desc: "Da fermo: accelerazione e velocità insieme, in una prova abbastanza lunga da ridurre il peso dell'errore della mano.",
  },
  t150: {
    label: '150 m',
    placeholder: '19,00',
    desc: 'Misura la resistenza alla velocità, cioè quanto tiene la velocità massima quando la distanza si allunga.',
  },
};

const VEL_SPRINT_EXPIRY_WEEKS = 6;

function velFormatSec(value) {
  return `${value.toFixed(2).replace('.', ',')} s`;
}

function velFormatIndex(value) {
  return value.toFixed(2).replace('.', ',');
}

function velWeeksSince(dateStr) {
  const t = parseItDate(dateStr);
  return t ? Math.max(0, Math.floor((Date.now() - t) / (7 * 24 * 3600 * 1000))) : null;
}

function velWeeksLabel(weeks) {
  if (weeks === null) return '';
  if (weeks === 0) return 'questa settimana';
  return weeks === 1 ? '1 settimana fa' : `${weeks} settimane fa`;
}

function velSprintIndices(test) {
  if (test.mode === 'fotocellule') {
    return {
      accel: VelocistiCalc.accelIndex(test.t30f, test.t30l),
      resist: VelocistiCalc.resistanceIndex(test.t30l, test.t150),
      vmax: VelocistiCalc.maxSpeed(test.t30l),
    };
  }
  return {
    v60: VelocistiCalc.avgSpeed(60, test.t60),
    v150: VelocistiCalc.avgSpeed(150, test.t150),
    ratio: VelocistiCalc.speedRatio(test.t60, test.t150),
  };
}

// Andamento di un indice test dopo test: linea + punti, con la fascia tipica
// (se c'è) come sfondo. Con un solo test resta il punto sulla fascia.
function velSparklineMarkup(values, band) {
  const W = 200;
  const H = 44;
  const pad = 6;
  const all = band ? [...values, band[0], band[1]] : [...values];
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  const margin = (hi - lo) * 0.12 || 0.05;
  lo -= margin;
  hi += margin;
  const yFor = (v) => pad + (1 - (v - lo) / (hi - lo)) * (H - pad * 2);
  const xFor = (i) => (values.length === 1 ? W / 2 : pad + (i / (values.length - 1)) * (W - pad * 2));
  const bandRect = band
    ? `<rect class="vsp-spark-band" x="0" y="${yFor(band[1]).toFixed(1)}" width="${W}" height="${(yFor(band[0]) - yFor(band[1])).toFixed(1)}"/>`
    : '';
  const coords = values.map((v, i) => `${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}`);
  const line = values.length > 1 ? `<polyline class="vsp-spark-line" points="${coords.join(' ')}"/>` : '';
  const dots = values.map((v, i) => `<circle class="vsp-spark-dot" cx="${xFor(i).toFixed(1)}" cy="${yFor(v).toFixed(1)}" r="${i === values.length - 1 ? 3.4 : 2.4}"/>`).join('');
  return `<svg class="vsp-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${bandRect}${line}${dots}</svg>`;
}

function velIndexCardMarkup({ label, valueText, status, sub, values, band }) {
  return `
    <div class="vsp-index${status ? ` vsp-index-${status}` : ''}">
      <div class="vsp-index-head"><span class="vsp-index-label">${escapeHtml(label)}</span><b class="vsp-index-value">${escapeHtml(valueText)}</b></div>
      <div class="vsp-index-sub">${sub}</div>
      ${velSparklineMarkup(values, band)}
    </div>
  `;
}

const VEL_ACCEL_TEXT = { good: 'buona', poor: 'da migliorare' };
const VEL_RESIST_TEXT = { ok: 'nella norma', low: 'bassa', high: 'alta' };

// Ultimo test: tempi, indici (con andamento sui test dello stesso tipo),
// lettura automatica e scadenza.
function velSprintLatestMarkup(latest, sameModeTests) {
  const weeks = velWeeksSince(latest.date);
  const expired = weeks !== null && weeks > VEL_SPRINT_EXPIRY_WEEKS;
  const idx = velSprintIndices(latest);
  const series = (fn) => sameModeTests.map((test) => fn(velSprintIndices(test)));
  const timesMarkup = VEL_SPRINT_KEYS[latest.mode]
    .map((key) => `<span class="vsp-time"><span>${escapeHtml(VEL_SPRINT_TESTS[key].label)}</span><b>${velFormatSec(latest[key])}</b></span>`)
    .join('');

  let indicesMarkup;
  let reading = '';
  if (latest.mode === 'fotocellule') {
    const accelStatus = VelocistiCalc.accelStatus(idx.accel);
    const resistStatus = VelocistiCalc.resistanceStatus(idx.resist);
    const [aLo, aHi] = VelocistiCalc.ACCEL_BAND;
    const [rLo, rHi] = VelocistiCalc.RESIST_BAND;
    const prev = sameModeTests.length > 1 ? velSprintIndices(sameModeTests[sameModeTests.length - 2]).vmax : null;
    const delta = prev !== null ? idx.vmax - prev : null;
    const deltaText = delta !== null
      ? ` · ${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(2).replace('.', ',')} m/s rispetto al test precedente`
      : '';
    indicesMarkup = [
      velIndexCardMarkup({
        label: 'Indice di accelerazione',
        valueText: velFormatIndex(idx.accel),
        status: accelStatus === 'good' ? 'ok' : 'warn',
        sub: `30 lanciati ÷ 30 da fermo · fascia ${velFormatIndex(aLo)}-${velFormatIndex(aHi)} (più è alto, peggiore è la partenza) · <b>${VEL_ACCEL_TEXT[accelStatus]}</b>`,
        values: series((i) => i.accel),
        band: [aLo, aHi],
      }),
      velIndexCardMarkup({
        label: 'Resistenza alla velocità',
        valueText: velFormatIndex(idx.resist),
        status: resistStatus === 'ok' ? 'ok' : 'warn',
        sub: `velocità media 150 ÷ velocità 30 lanciati · fascia ${velFormatIndex(rLo)}-${velFormatIndex(rHi)} · <b>${VEL_RESIST_TEXT[resistStatus]}</b>`,
        values: series((i) => i.resist),
        band: [rLo, rHi],
      }),
      velIndexCardMarkup({
        label: 'Velocità massima',
        valueText: `${idx.vmax.toFixed(2).replace('.', ',')} m/s`,
        status: '',
        sub: `30 ÷ tempo sui 30 lanciati${deltaText}`,
        values: series((i) => i.vmax),
        band: null,
      }),
    ].join('');
    reading = `<div class="vsp-reading">${escapeHtml(VelocistiCalc.profileReading(idx.accel, idx.resist))}</div>`;
  } else {
    indicesMarkup = [
      velIndexCardMarkup({
        label: 'Velocità media 60 m',
        valueText: `${idx.v60.toFixed(2).replace('.', ',')} m/s`,
        status: '',
        sub: 'da fermo: include la partenza',
        values: series((i) => i.v60),
        band: null,
      }),
      velIndexCardMarkup({
        label: 'Velocità media 150 m',
        valueText: `${idx.v150.toFixed(2).replace('.', ',')} m/s`,
        status: '',
        sub: 'quanto tiene la velocità sulla distanza lunga',
        values: series((i) => i.v150),
        band: null,
      }),
      velIndexCardMarkup({
        label: 'Rapporto 150 ÷ 60',
        valueText: velFormatIndex(idx.ratio),
        status: '',
        sub: 'velocità media 150 ÷ velocità media 60',
        values: series((i) => i.ratio),
        band: null,
      }),
    ].join('');
    reading = '<div class="vsp-reading vsp-reading-muted">Col cronometro a mano non ci sono indice di accelerazione né velocità massima pura: per il profilo completo servono fotocellule o video.</div>';
  }

  return `
    <div class="vsp-latest">
      <div class="vsp-latest-head">
        <div>
          <b>Ultimo test</b>
          <span class="vsp-latest-date">${escapeHtml(latest.date)}${weeks !== null ? ` · ${velWeeksLabel(weeks)}` : ''}</span>
        </div>
        <div class="vsp-latest-actions">
          ${expired ? `<span class="vsp-expired" title="I test vanno rifatti ogni 4-6 settimane">Da rifare</span>` : ''}
          <button type="button" class="vsp-del" data-id="${escapeHtml(latest.id)}" aria-label="Elimina questo test">${MTEST_DEL_ICON}</button>
        </div>
      </div>
      <div class="vsp-times">${timesMarkup}</div>
      <div class="vsp-indices">${indicesMarkup}</div>
      ${reading}
    </div>
  `;
}

function velSprintSectionMarkup(entry) {
  const mode = entry.sprintMode;
  const tests = [...entry.sprintTests].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
  const latest = tests.length ? tests[tests.length - 1] : null;
  const sameModeTests = latest ? tests.filter((test) => test.mode === latest.mode) : [];

  const radios = [
    ['fotocellule', 'Fotocellule'],
    ['cronometro', 'Cronometro a mano'],
  ].map(([value, label]) => `
    <label class="vsp-radio">
      <input type="radio" class="vsp-mode-input" name="vsp-mode-${escapeHtml(entry.id)}" data-id="${escapeHtml(entry.id)}" value="${value}"${mode === value ? ' checked' : ''} />
      <span>${label}</span>
    </label>
  `).join('');

  const fieldsMarkup = VEL_SPRINT_KEYS[mode].map((key) => {
    const info = VEL_SPRINT_TESTS[key];
    return `
      <div class="vsp-field">
        <label class="vsp-field-label">${escapeHtml(info.label)}${info.hint ? ` <small>${escapeHtml(info.hint)}</small>` : ''}</label>
        <p class="vsp-field-desc">${escapeHtml(info.desc)}</p>
        <input type="text" class="vsp-time-input" data-key="${key}" inputmode="decimal" autocomplete="off" placeholder="es. ${info.placeholder}" />
      </div>
    `;
  }).join('');

  const modeNote = mode === 'cronometro'
    ? `
      <div class="vsp-warning">
        <p>Se hai solo il cronometro a mano, lascia perdere i 30 e usa 60 m e 150 m: su prove da 3-4 secondi l'errore della mano (0,15-0,2 s) vale il 5-7%, cioè più della differenza tra correre al 95% e al 100%. Su 150 m lo stesso errore è l'1%.</p>
        <p><b>Alternativa:</b> video al rallentatore. Con un telefono a 240 fps e due riferimenti a terra la precisione è ottima, e ce l'hanno tutti in tasca: in quel caso scegli "Fotocellule".</p>
      </div>`
    : '';

  const older = tests.slice(0, -1).reverse();
  const historyKey = 'sprint-hist';
  const historyMarkup = older.length
    ? `
      <details class="mtest-history" data-section-key="${historyKey}"${velSectionIsOpen(entry.id, historyKey, false) ? ' open' : ''}>
        <summary class="mtest-history-summary">Storico (${older.length})</summary>
        ${older.map((test) => {
          const i = velSprintIndices(test);
          const chip = (label, value) => `<span class="vsp-time"><span>${escapeHtml(label)}</span><b>${value}</b></span>`;
          const ms = (v) => `${v.toFixed(2).replace('.', ',')} m/s`;
          const timesRow = VEL_SPRINT_KEYS[test.mode].map((key) => chip(VEL_SPRINT_TESTS[key].label, velFormatSec(test[key]))).join('');
          const indicesRow = test.mode === 'fotocellule'
            ? [chip('Accelerazione', velFormatIndex(i.accel)), chip('Resistenza', velFormatIndex(i.resist)), chip('Vel. max', ms(i.vmax))].join('')
            : [chip('Vel. 60 m', ms(i.v60)), chip('Vel. 150 m', ms(i.v150)), chip('Rapporto 150÷60', velFormatIndex(i.ratio))].join('');
          const modeLabel = test.mode === 'fotocellule' ? 'Fotocellule' : 'Cronometro';
          return `
            <div class="vsp-hist-entry">
              <div class="vsp-hist-head">
                <span><b>${escapeHtml(test.date)}</b> · ${modeLabel}</span>
                <button type="button" class="vsp-del" data-id="${escapeHtml(test.id)}" aria-label="Elimina questo test">${MTEST_DEL_ICON}</button>
              </div>
              <div class="vsp-times">${timesRow}</div>
              <div class="vsp-times vsp-times-indices">${indicesRow}</div>
            </div>`;
        }).join('')}
      </details>`
    : '';

  return `
    <details class="mtest-section" data-section-key="sprint"${velSectionIsOpen(entry.id, 'sprint', false) ? ' open' : ''}>
      <summary class="mtest-section-summary">Test e profilo</summary>
      <div class="mtest-section-body">
        <p class="vsp-intro">Tre prove, tutte con fotocellule se le hai; col cronometro a mano scendi a due.</p>
        <fieldset class="vsp-mode">
          <legend>Come misuri i tempi?</legend>
          ${radios}
        </fieldset>
        <div class="vsp-fields">${fieldsMarkup}</div>
        ${modeNote}
        <button type="button" class="vsp-save-btn" data-id="${escapeHtml(entry.id)}">Salva test</button>
        ${latest ? velSprintLatestMarkup(latest, sameModeTests) : '<div class="vsp-empty">Nessun test registrato ancora.</div>'}
        ${historyMarkup}
        <table class="vsp-principles">
          <caption>Come si ragiona con i test sprint</caption>
          <tbody>
            <tr><th>Il test serve a</th><td>ricavare i ritmi · capire dove l'atleta perde</td></tr>
            <tr><th>Riferimento per i lavori</th><td>massimo sulla distanza stessa</td></tr>
            <tr><th>Il recupero</th><td>costante, sempre completo</td></tr>
            <tr><th>Il volume</th><td>è un tetto da non superare</td></tr>
            <tr><th>Criterio di stop</th><td>cali del 3%, chiudi</td></tr>
          </tbody>
        </table>
        <p class="vsp-footnote">I test vanno rifatti ogni 4-6 settimane: la forma di uno sprinter cambia in fretta. Oltre le 6 settimane compare "Da rifare".</p>
      </div>
    </details>
  `;
}

function velRacesAccordionMarkup(entry) {
  return `
    <details class="mtest-section" data-section-key="races"${velSectionIsOpen(entry.id, 'races', false) ? ' open' : ''}>
      <summary class="mtest-section-summary">Gare</summary>
      <div class="mtest-section-body">
        ${velRacesSectionMarkup(entry)}
      </div>
    </details>
  `;
}

async function handleVelSprintSave(button) {
  const item = button.closest('.athlete-item');
  const entries = getVelocisti();
  const index = entries.findIndex((entry) => entry.id === button.dataset.id);
  if (index === -1) {
    return;
  }
  const mode = entries[index].sprintMode;
  const times = {};
  for (const key of VEL_SPRINT_KEYS[mode]) {
    const input = item.querySelector(`.vsp-time-input[data-key="${key}"]`);
    const value = VelocistiCalc.parseSprintTime(input.value, key);
    if (value === null) {
      const [lo, hi] = VelocistiCalc.SPRINT_TIME_RANGES[key];
      alert(`Inserisci un tempo valido per ${VEL_SPRINT_TESTS[key].label} (tra ${lo} e ${hi} secondi).`);
      input.focus();
      return;
    }
    times[key] = value;
  }
  const now = getNowParts();
  const test = {
    id: `vs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    mode,
    ...times,
    date: shortYearDate(now.date),
    createdAt: now.iso,
  };
  entries[index] = { ...entries[index], sprintTests: [...entries[index].sprintTests, test] };
  await saveVelocisti(entries);
  renderVelocisti();
  showToast('Salvato!');
}

async function handleVelSprintDelete(button) {
  const item = button.closest('.athlete-item');
  const entryId = item.dataset.id;
  const confirmed = await showConfirm('Eliminare questo test?', {
    detail: "L'operazione non è reversibile.",
    confirmText: 'Elimina',
  });
  if (!confirmed) {
    return;
  }
  const entries = getVelocisti();
  const index = entries.findIndex((entry) => entry.id === entryId);
  if (index === -1) {
    return;
  }
  entries[index] = { ...entries[index], sprintTests: entries[index].sprintTests.filter((test) => test.id !== button.dataset.id) };
  await saveVelocisti(entries);
  renderVelocisti();
  showToast('Eliminato!');
}

function createVelocistaEditForm(entry) {
  const editForm = document.createElement('form');
  editForm.className = 'edit-form';
  editForm.hidden = true;
  editForm.dataset.id = entry.id;

  const specialtyOptionsHtml = ['', ...SPECIALTY_OPTIONS]
    .map((value) => `<option value="${value}" ${entry.specialty === value ? 'selected' : ''}>${value || 'Seleziona'}</option>`)
    .join('');
  const activityOptionsHtml = SPECIALTY_OPTIONS
    .map((value) => `<option value="${value}">${value}</option>`)
    .join('');
  const testTypeOptionsHtml = TEST_TYPE_OPTIONS
    .map((value) => `<option value="${value}">${value}</option>`)
    .join('');

  const anagraficaBody = `
    <div class="field-row">
      <div class="field-group">
        <label>Nome</label>
        <input name="edit-vel-name" type="text" value="${escapeHtml(entry.name)}" />
      </div>
      <div class="field-group">
        <label>Cognome</label>
        <input name="edit-vel-surname" type="text" value="${escapeHtml(entry.surname)}" />
      </div>
    </div>
    <div class="field-row-avatar">
      <div class="field-group avatar-field">
        <label>Foto profilo</label>
        <div class="avatar-edit-wrapper">
          <input class="edit-avatar-input" type="file" accept="image/*" />
          <div class="avatar-circle avatar-edit-circle">
            ${entry.avatar ? '' : `<span class="avatar-initials">${escapeHtml(getInitials(entry.name, entry.surname))}</span>`}
            <span class="avatar-cam" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 8h3l1.6-2h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
                <circle cx="12" cy="13" r="3.2" />
              </svg>
            </span>
          </div>
        </div>
      </div>
      <div class="field-group">
        <label>Specialità</label>
        <select name="edit-vel-specialty">${specialtyOptionsHtml}</select>
      </div>
    </div>
  `;

  const risultatoBody = `
    <div class="field-group">
      <label>Nuovo risultato</label>
      <select name="edit-vr-activity">${activityOptionsHtml}</select>
      <div class="seg-input" role="group" aria-label="Nuovo tempo">
        <div class="seg-field">
          <span class="seg-label">h</span>
          <input class="seg-cell" name="edit-vr-hours" type="text" inputmode="numeric" maxlength="2" data-max="99" value="00" aria-label="ore" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" />
        </div>
        <span class="seg-colon">:</span>
        <div class="seg-field">
          <span class="seg-label">min</span>
          <input class="seg-cell" name="edit-vr-minutes" type="text" inputmode="numeric" maxlength="2" data-max="59" value="00" aria-label="minuti" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" />
        </div>
        <span class="seg-colon">:</span>
        <div class="seg-field">
          <span class="seg-label">sec</span>
          <input class="seg-cell" name="edit-vr-seconds" type="text" inputmode="numeric" maxlength="2" data-max="59" value="00" aria-label="secondi" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" />
        </div>
        <span class="seg-colon">.</span>
        <div class="seg-field">
          <span class="seg-label">dec</span>
          <input class="seg-cell seg-cell-narrow" name="edit-vr-tenths" type="text" inputmode="numeric" maxlength="1" data-max="9" value="0" aria-label="decimi" autocomplete="off" data-1p-ignore data-lpignore="true" data-form-type="other" />
        </div>
      </div>
    </div>
    <div class="field-group field-group-jump">
      <label>Vento (facoltativo)</label>
      <input name="edit-vr-wind" type="text" inputmode="decimal" placeholder="es. +1.2" autocomplete="off" />
    </div>
    ${resultDateFieldHtml('vr')}
  `;

  const testBody = `
    <div class="field-group">
      <label>Tipo di test</label>
      <select name="edit-vt-type">${testTypeOptionsHtml}</select>
    </div>
    <div class="field-group field-group-jump">
      <label>Valore</label>
      <input name="edit-vt-value" type="text" inputmode="decimal" placeholder="es. 2.45 m, 38 cm..." autocomplete="off" />
    </div>
    <div class="field-group">
      <label>Nota (facoltativa)</label>
      <input name="edit-vt-note" type="text" autocomplete="off" placeholder="es. recupero 3'..." />
    </div>
    ${resultDateFieldHtml('vt')}
  `;

  editForm.innerHTML = `
    ${editSectionWrap('Anagrafica', anagraficaBody)}
    ${editSectionWrap('Aggiungi risultato', risultatoBody)}
    ${editSectionWrap('Aggiungi test', testBody)}
    <div class="edit-actions">
      <button type="submit" class="primary-btn save-edit-btn">Salva</button>
      <button type="button" class="secondary-btn cancel-edit-btn">Annulla</button>
    </div>
  `;

  const avatarCircle = editForm.querySelector('.avatar-edit-circle');
  if (entry.avatar) {
    avatarCircle.style.backgroundImage = `url('${entry.avatar}')`;
    avatarCircle.querySelector('.avatar-initials')?.remove();
  }

  const avatarInputEl = editForm.querySelector('.edit-avatar-input');
  let editAvatarData = entry.avatar || null;

  avatarInputEl.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (file) {
      try {
        editAvatarData = await fileToBase64(file);
        editForm.dataset.editAvatarData = editAvatarData;
        avatarCircle.style.backgroundImage = `url('${editAvatarData}')`;
        avatarCircle.querySelector('.avatar-initials')?.remove();
      } catch (error) {
        console.error('Errore nel caricamento dell\'avatar:', error);
        alert('Errore nel caricamento dell\'immagine. Prova un file più piccolo.');
        avatarInputEl.value = '';
      }
    }
  });

  avatarCircle.addEventListener('click', () => {
    avatarInputEl.click();
  });

  editForm.dataset.editAvatarData = editAvatarData || '';

  return editForm;
}

async function handleVelEditSubmit(event) {
  const editForm = event.target.closest('.edit-form');
  if (!editForm) {
    return;
  }
  event.preventDefault();

  const entryId = editForm.dataset.id;
  const entries = getVelocisti();
  const targetIndex = entries.findIndex((entry) => entry.id === entryId);
  if (targetIndex === -1) {
    return;
  }

  const updatedName = editForm.querySelector('[name="edit-vel-name"]').value.trim();
  const updatedSurname = editForm.querySelector('[name="edit-vel-surname"]').value.trim();
  if (!updatedName || !updatedSurname) {
    alert('Nome e cognome non possono essere vuoti.');
    return;
  }

  const updatedEntry = { ...entries[targetIndex] };
  updatedEntry.name = updatedName;
  updatedEntry.surname = updatedSurname;
  updatedEntry.specialty = editForm.querySelector('[name="edit-vel-specialty"]').value;

  const editAvatarData = editForm.dataset.editAvatarData || '';
  if (editAvatarData) {
    updatedEntry.avatar = editAvatarData;
  }

  const now = getNowParts();
  const newVelId = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const editVal = (name) => {
    const el = editForm.querySelector(`[name="${name}"]`);
    return Number(el ? el.value : 0) || 0;
  };

  // Nuovo risultato: solo se è stato inserito un tempo reale.
  const results = Array.isArray(updatedEntry.results) ? [...updatedEntry.results] : [];
  const newTime = formatTimeFromParts({
    hours: editVal('edit-vr-hours'),
    minutes: editVal('edit-vr-minutes'),
    seconds: editVal('edit-vr-seconds'),
    tenths: editVal('edit-vr-tenths'),
  });
  if (newTime !== '00:00:00.0') {
    const rd = resultDateFrom(editForm, 'vr', now);
    const windInput = editForm.querySelector('[name="edit-vr-wind"]');
    results.push({
      id: newVelId('vr'),
      activity: editForm.querySelector('[name="edit-vr-activity"]').value || SPECIALTY_OPTIONS[0],
      time: newTime,
      date: rd.date,
      wind: windInput ? windInput.value.trim() : '',
      createdAt: rd.iso,
    });
  }
  updatedEntry.results = results;

  // Nuovo test: solo se è stato inserito un valore.
  const tests = Array.isArray(updatedEntry.tests) ? [...updatedEntry.tests] : [];
  const testValueInput = editForm.querySelector('[name="edit-vt-value"]');
  const testValue = testValueInput ? testValueInput.value.trim() : '';
  if (testValue) {
    const rd = resultDateFrom(editForm, 'vt', now);
    const testNoteInput = editForm.querySelector('[name="edit-vt-note"]');
    tests.push({
      id: newVelId('vt'),
      type: editForm.querySelector('[name="edit-vt-type"]').value || 'Altro',
      value: testValue,
      note: testNoteInput ? testNoteInput.value.trim() : '',
      date: rd.date,
      createdAt: rd.iso,
    });
  }
  updatedEntry.tests = tests;

  entries[targetIndex] = updatedEntry;
  await saveVelocisti(entries);
  renderVelocisti();
}

async function handleVelListClick(event) {
  const deleteButton = event.target.closest('.delete-btn');
  const editButton = event.target.closest('.edit-btn');
  const cancelButton = event.target.closest('.cancel-edit-btn');
  const projectionButton = resolveProjectionToggle(event);
  const editSectionToggle = event.target.closest('.edit-section-toggle');
  const resultDelButton = event.target.closest('.vel-result-del');
  const testDelButton = event.target.closest('.vel-test-del');
  const notesButton = event.target.closest('.notes-btn');
  const notesClearButton = event.target.closest('.notes-clear');

  if (editSectionToggle) {
    toggleEditSection(editSectionToggle);
    return;
  }

  const sprintSaveButton = event.target.closest('.vsp-save-btn');
  if (sprintSaveButton) {
    await handleVelSprintSave(sprintSaveButton);
    return;
  }

  const sprintDelButton = event.target.closest('.vsp-del');
  if (sprintDelButton) {
    await handleVelSprintDelete(sprintDelButton);
    return;
  }

  const raceAddButton = event.target.closest('.race-add-btn');
  if (raceAddButton) {
    await handleVelRaceAdd(raceAddButton);
    return;
  }

  const raceDelButton = event.target.closest('.race-entry-del');
  if (raceDelButton) {
    await handleVelRaceDelete(raceDelButton);
    return;
  }

  const raceEditButton = event.target.closest('.race-entry-edit');
  if (raceEditButton) {
    velRaceEditing.set(raceEditButton.closest('.athlete-item').dataset.id, raceEditButton.dataset.id);
    renderVelocisti();
    return;
  }

  const raceCancelButton = event.target.closest('.race-cancel-btn');
  if (raceCancelButton) {
    velRaceEditing.delete(raceCancelButton.dataset.id);
    renderVelocisti();
    return;
  }

  if (notesClearButton) {
    await handleVelNotesClear(notesClearButton);
    return;
  }

  if (notesButton) {
    await handleVelNotesAdd(notesButton);
    return;
  }

  if (resultDelButton) {
    const entryId = resultDelButton.closest('.athlete-item')?.querySelector('.delete-btn')?.dataset.id;
    const entries = getVelocisti();
    const index = entries.findIndex((entry) => entry.id === entryId);
    if (index === -1) {
      return;
    }
    const confirmed = await showConfirm('Eliminare questo risultato?', {
      detail: "L'operazione non è reversibile.",
      confirmText: 'Elimina',
    });
    if (!confirmed) {
      return;
    }
    entries[index] = { ...entries[index], results: entries[index].results.filter((r) => r.id !== resultDelButton.dataset.id) };
    await saveVelocisti(entries);
    renderVelocisti();
    showToast('Eliminato!');
    return;
  }

  if (testDelButton) {
    const entryId = testDelButton.closest('.athlete-item')?.querySelector('.delete-btn')?.dataset.id;
    const entries = getVelocisti();
    const index = entries.findIndex((entry) => entry.id === entryId);
    if (index === -1) {
      return;
    }
    const confirmed = await showConfirm('Eliminare questo test?', {
      detail: "L'operazione non è reversibile.",
      confirmText: 'Elimina',
    });
    if (!confirmed) {
      return;
    }
    entries[index] = { ...entries[index], tests: entries[index].tests.filter((t) => t.id !== testDelButton.dataset.id) };
    await saveVelocisti(entries);
    renderVelocisti();
    showToast('Eliminato!');
    return;
  }

  if (deleteButton) {
    const entryId = deleteButton.dataset.id;
    const entries = getVelocisti();
    const target = entries.find((entry) => entry.id === entryId);
    const label = target ? `${target.name} ${target.surname}`.trim() : 'questo velocista';

    const confirmed = await showConfirm(`Eliminare ${label}?`, {
      detail: "L'operazione non è reversibile.",
      confirmText: 'Elimina',
    });
    if (!confirmed) {
      return;
    }

    const remaining = entries.filter((entry) => entry.id !== entryId);
    await saveVelocisti(remaining);
    renderVelocisti();
    showToast('Eliminato!');
    return;
  }

  if (cancelButton) {
    const formItem = cancelButton.closest('.edit-form');
    if (formItem) {
      formItem.hidden = true;
    }
    return;
  }

  if (editButton) {
    const item = editButton.closest('.athlete-item');
    const projectionPanel = item.querySelector('.projection-panel');
    const projectionButtonEl = item.querySelector('.projection-toggle');
    if (projectionPanel && !projectionPanel.hidden) {
      projectionPanel.hidden = true;
      velExpandedPanels.delete(item.dataset.id);
      if (projectionButtonEl) {
        projectionButtonEl.setAttribute('aria-expanded', 'false');
        projectionButtonEl.style.transform = 'rotate(0deg)';
      }
    }

    let editForm = item.querySelector('.edit-form');
    if (!editForm) {
      const entry = getVelocisti().find((e) => e.id === editButton.dataset.id);
      if (!entry) {
        return;
      }
      velCollapseOtherCards(item);
      editForm = createVelocistaEditForm(entry);
      item.appendChild(editForm);
      wireCustomInputs(editForm);
      editForm.hidden = false;
      scrollCardIntoView(item);
      return;
    }

    const willOpen = editForm.hidden;
    if (willOpen) {
      velCollapseOtherCards(item);
    }
    editForm.hidden = !editForm.hidden;
    if (willOpen) {
      scrollCardIntoView(item);
    }
    return;
  }

  if (projectionButton) {
    const item = projectionButton.closest('.athlete-item');
    const panel = item.querySelector('.projection-panel');
    const isExpanded = projectionButton.getAttribute('aria-expanded') === 'true';
    const nextExpanded = !isExpanded;

    if (nextExpanded) {
      const editForm = item.querySelector('.edit-form');
      if (editForm && !editForm.hidden) {
        editForm.hidden = true;
      }
      velCollapseOtherCards(item);
    }

    projectionButton.setAttribute('aria-expanded', String(nextExpanded));
    panel.hidden = !nextExpanded;
    projectionButton.style.transform = nextExpanded ? 'rotate(90deg)' : 'rotate(0deg)';
    if (nextExpanded) {
      velExpandedPanels.add(item.dataset.id);
      scrollCardIntoView(item);
    } else {
      velExpandedPanels.delete(item.dataset.id);
    }
  }
}

velList.addEventListener('click', handleVelListClick);
velList.addEventListener('submit', handleVelEditSubmit);
velList.addEventListener('input', (event) => {
  const raceResultInput = event.target.closest('.race-result-input');
  if (raceResultInput) {
    const type = masterRaceResultType(raceResultInput);
    raceResultInput.dataset.digits = raceResultInput.value.replace(/[^0-9]/g, '').slice(0, raceResultMaxDigits(type));
    raceResultInput.value = formatRaceResultMask(raceResultInput.dataset.digits, type);
    const end = raceResultInput.value.length;
    raceResultInput.setSelectionRange(end, end);
    return;
  }
  const windInput = event.target.closest('.race-wind-input');
  if (windInput) {
    windInput.value = windInput.value.replace('.', ',').replace(/[^0-9,+-]/g, '').slice(0, 5);
    return;
  }
  const timeInput = event.target.closest('.vsp-time-input');
  if (timeInput) {
    timeInput.value = timeInput.value.replace('.', ',').replace(/[^0-9,]/g, '').replace(/,(?=.*,)/g, '').slice(0, 6);
    return;
  }
  const input = event.target.closest('.notes-input');
  if (!input) {
    return;
  }
  const button = input.closest('.notes-block').querySelector('.notes-btn');
  button.disabled = input.value.trim() === '';
});

// Backspace sul risultato gara: toglie l'ultima cifra invece del carattere
// (i separatori sono automatici, come per le gare dei Master).
velList.addEventListener('keydown', (event) => {
  const raceResultInput = event.target.closest('.race-result-input');
  if (!raceResultInput || (event.key !== 'Backspace' && event.key !== 'Delete')) {
    return;
  }
  event.preventDefault();
  raceResultInput.dataset.digits = (raceResultInput.dataset.digits || '').slice(0, -1);
  raceResultInput.value = formatRaceResultMask(raceResultInput.dataset.digits, masterRaceResultType(raceResultInput));
  const end = raceResultInput.value.length;
  raceResultInput.setSelectionRange(end, end);
});

// Scelta fotocellule/cronometro: cambia i test mostrati e va ricordata per atleta.
velList.addEventListener('change', async (event) => {
  const raceTypeInput = event.target.closest('.race-type-input');
  if (raceTypeInput) {
    const resultInput = raceTypeInput.closest('.race-form').querySelector('.race-result-input');
    resultInput.dataset.digits = (resultInput.dataset.digits || '').slice(0, raceResultMaxDigits(raceTypeInput.value));
    resultInput.value = formatRaceResultMask(resultInput.dataset.digits, raceTypeInput.value);
    return;
  }
  const radio = event.target.closest('.vsp-mode-input');
  if (!radio) {
    return;
  }
  const entries = getVelocisti();
  const index = entries.findIndex((entry) => entry.id === radio.dataset.id);
  if (index === -1) {
    return;
  }
  entries[index] = { ...entries[index], sprintMode: radio.value };
  await saveVelocisti(entries);
  renderVelocisti();
});

// Ricorda quali sezioni <details> della card sono aperte (vedi velSectionOpen);
// "toggle" non garantisce il bubbling su tutti i motori, per questo la cattura.
velList.addEventListener('toggle', (event) => {
  const details = event.target;
  if (!(details instanceof HTMLDetailsElement) || !details.dataset.sectionKey) {
    return;
  }
  const card = details.closest('.athlete-item');
  if (card) {
    velSectionOpen.set(`${card.dataset.id}:${details.dataset.sectionKey}`, details.open);
  }
}, true);

function velSyncFilterChips() {
  setChipGroupSelection(velSpecialtyChips, velActiveSpecialty);
  setChipGroupSelection(velSortChips, velActiveSort);
}

function velRevertFiltersDraft() {
  if (!velFilterSnapshot) {
    return;
  }
  velActiveSpecialty = velFilterSnapshot.specialty;
  velActiveSort = velFilterSnapshot.sort;
  velFilterSnapshot = null;
  velCurrentPage = 1;
  velSyncFilterChips();
  renderVelocisti();
}

function velCloseToolPanels(except) {
  if (except !== 'search') {
    setCollapsibleOpen(velToggleSearchButton, velSearchPanel, false);
    velToggleSearchButton.setAttribute('aria-label', 'Cerca velocista');
  }
  if (except !== 'filters') {
    if (!velFiltersPanel.hidden) {
      velRevertFiltersDraft();
    }
    setCollapsibleOpen(velToggleFiltersButton, velFiltersPanel, false);
    velToggleFiltersButton.setAttribute('aria-label', 'Mostra filtri');
  }
}

velToggleSearchButton.addEventListener('click', () => {
  const open = velSearchPanel.hidden;
  velCloseToolPanels('search');
  setCollapsibleOpen(velToggleSearchButton, velSearchPanel, open);
  velToggleSearchButton.setAttribute('aria-label', open ? 'Nascondi ricerca' : 'Cerca velocista');
  if (open) {
    velSearchInput.focus();
  }
});

velToggleFiltersButton.addEventListener('click', () => {
  const open = velFiltersPanel.hidden;
  velCloseToolPanels('filters');
  if (open) {
    velFilterSnapshot = { specialty: velActiveSpecialty, sort: velActiveSort };
    velSyncFilterChips();
    setCollapsibleOpen(velToggleFiltersButton, velFiltersPanel, true);
    velToggleFiltersButton.setAttribute('aria-label', 'Chiudi filtri');
  } else {
    velRevertFiltersDraft();
    setCollapsibleOpen(velToggleFiltersButton, velFiltersPanel, false);
    velToggleFiltersButton.setAttribute('aria-label', 'Mostra filtri');
  }
});

[velSpecialtyChips, velSortChips].forEach((group) => {
  group.addEventListener('click', (event) => {
    const chip = event.target.closest('.fchip');
    if (!chip || !group.contains(chip)) {
      return;
    }
    setChipGroupSelection(group, chip.dataset.value);
    if (group === velSpecialtyChips) {
      velActiveSpecialty = chip.dataset.value;
    } else {
      velActiveSort = chip.dataset.value;
    }
    velCurrentPage = 1;
    renderVelocisti();
  });
});

velFiltersApplyButton.addEventListener('click', () => {
  velFilterSnapshot = null;
  setCollapsibleOpen(velToggleFiltersButton, velFiltersPanel, false);
  velToggleFiltersButton.setAttribute('aria-label', 'Mostra filtri');
});

velFiltersResetButton.addEventListener('click', () => {
  velActiveSpecialty = VEL_FILTER_DEFAULTS.specialty;
  velActiveSort = VEL_FILTER_DEFAULTS.sort;
  velCurrentPage = 1;
  velSyncFilterChips();
  renderVelocisti();
});

velSyncFilterChips();

velSearchInput.addEventListener('input', () => {
  velCurrentPage = 1;
  renderVelocisti();
});
wireSearchClear(velSearchInput, document.getElementById('vel-search-clear'));

if (velPaginationNav) {
  velPaginationNav.addEventListener('click', (event) => {
    const button = event.target.closest('[data-page]');
    if (!button || button.disabled) {
      return;
    }
    const page = Number(button.dataset.page);
    if (!Number.isFinite(page) || page === velCurrentPage) {
      return;
    }
    velCurrentPage = page;
    renderVelocisti();
    const head = velList.closest('.list-section')?.querySelector('.list-head');
    if (head) {
      head.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  });
}

// ----- Form di registrazione velocista -----
function updateVelAvatarPreview() {
  if (currentVelAvatarData) {
    velAvatarPreview.style.backgroundImage = `url('${currentVelAvatarData}')`;
    velAvatarPreview.classList.remove('avatar-empty');
    velAvatarPreview.innerHTML = '';
  } else {
    const name = velNameInput.value.trim();
    const surname = velSurnameInput.value.trim();
    if (name || surname) {
      velAvatarPreview.classList.remove('avatar-empty');
      velAvatarPreview.innerHTML = `<span class="avatar-initials">${getInitials(name, surname)}</span>`;
      velAvatarPreview.style.backgroundImage = '';
    } else {
      velAvatarPreview.classList.add('avatar-empty');
      velAvatarPreview.innerHTML = '<span class="avatar-placeholder">+</span>';
      velAvatarPreview.style.backgroundImage = '';
    }
  }
}

velAvatarInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (file) {
    try {
      currentVelAvatarData = await fileToBase64(file);
      updateVelAvatarPreview();
    } catch (error) {
      console.error('Errore nel caricamento dell\'avatar:', error);
      alert('Errore nel caricamento dell\'immagine. Prova un file più piccolo.');
      velAvatarInput.value = '';
      currentVelAvatarData = null;
      updateVelAvatarPreview();
    }
  } else {
    currentVelAvatarData = null;
    updateVelAvatarPreview();
  }
});

velAvatarPreview.addEventListener('click', () => {
  velAvatarInput.click();
});

velNameInput.addEventListener('input', updateVelAvatarPreview);
velSurnameInput.addEventListener('input', updateVelAvatarPreview);

function openVelRegisterScreen() {
  velRegisterScreen.hidden = false;
  lockBodyScroll();
  velRegisterScreen.scrollTop = 0;
  velNameInput.focus();
}

function closeVelRegisterScreen() {
  velRegisterScreen.hidden = true;
  unlockBodyScroll();
}

if (velOpenRegisterButton) {
  velOpenRegisterButton.addEventListener('click', openVelRegisterScreen);
}
if (velCloseRegisterButton) {
  velCloseRegisterButton.addEventListener('click', closeVelRegisterScreen);
}

velForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const name = velNameInput.value.trim();
  const surname = velSurnameInput.value.trim();
  if (!name || !surname) {
    alert('Inserisci nome e cognome.');
    return;
  }

  const entries = getVelocisti();
  entries.push({
    id: `vel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    surname,
    avatar: currentVelAvatarData,
    specialty: velSpecialtyInput.value,
    createdAt: new Date().toISOString(),
    results: [],
    tests: [],
    notes: [],
  });

  await saveVelocisti(entries);
  velCurrentPage = 1;
  renderVelocisti();

  velForm.reset();
  currentVelAvatarData = null;
  velAvatarInput.value = '';
  updateVelAvatarPreview();
  closeVelRegisterScreen();
  showToast('Salvato!');
});

// ===================== Sezione "Master" =====================
// Anagrafica minima (nome, cognome, foto profilo), storage a parte da
// atleti/velocisti. Solo scaffolding: aggiunta/ricerca/ordinamento/
// eliminazione — il resto del modello (risultati, note, ecc.) arriva in un
// secondo momento.
const MASTER_PAGE_SIZE = 5;
const MASTER_FILTER_DEFAULTS = { sort: 'az' };

// Il modulo Master gira su due istanze (Master e Mezzofondo): stesso codice,
// dati (localStorage) e DOM separati. Le variabili "per istanza" qui sotto
// sono dichiarate una volta sola e puntano sempre all'istanza attiva;
// masterUse() salva quelle correnti e carica quelle dell'altra istanza
// (chiamata all'ingresso di ogni evento e al cambio sezione). Le mappe di
// stato interne (test in modifica, sezioni aperte, simulatore...) sono
// indicizzate per id atleta, univoco fra le due istanze, quindi condivise.
function masterBuildVars(prefix, storageKey) {
  const el = (id) => document.getElementById(`${prefix}-${id}`);
  return {
    STORAGE_KEY_MASTER: storageKey,
    masterOpenRegisterButton: el('open-register'),
    masterCloseRegisterButton: el('close-register'),
    masterRegisterScreen: el('register-screen'),
    masterForm: el('form'),
    masterNameInput: el('name'),
    masterSurnameInput: el('surname'),
    masterAvatarInput: el('avatar'),
    masterAvatarPreview: el('avatar-preview'),
    masterListEl: el('list'),
    masterEmptyState: el('empty-state'),
    masterCountEl: el('count'),
    masterCompactListEl: el('compact-list'),
    masterCompactActive: false,
    masterSearchInput: el('search'),
    masterToggleSearchButton: el('toggle-search'),
    masterSearchPanel: el('search-panel'),
    masterToggleFiltersButton: el('toggle-filters'),
    masterFiltersPanel: el('filters'),
    masterSortChips: el('sort-chips'),
    masterFiltersApplyButton: el('filters-apply'),
    masterFiltersResetButton: el('filters-reset'),
    masterPaginationNav: el('pagination'),
    cachedMaster: [],
    masterActiveSort: MASTER_FILTER_DEFAULTS.sort,
    masterFilterSnapshot: null,
    masterCurrentPage: 1,
    currentMasterAvatarData: null,
  };
}

const MASTER_INSTANCES = {
  master: { prefix: 'master', vars: masterBuildVars('master', 'lapsi-master') },
  mezzofondo: { prefix: 'mezzofondo', vars: masterBuildVars('mezzofondo', 'lapsi-mezzofondo') },
};
let masterActiveKey = 'master';

let {
  STORAGE_KEY_MASTER, masterOpenRegisterButton, masterCloseRegisterButton, masterRegisterScreen,
  masterForm, masterNameInput, masterSurnameInput, masterAvatarInput, masterAvatarPreview,
  masterListEl, masterEmptyState, masterCountEl, masterCompactListEl, masterCompactActive, masterSearchInput, masterToggleSearchButton,
  masterSearchPanel, masterToggleFiltersButton, masterFiltersPanel, masterSortChips,
  masterFiltersApplyButton, masterFiltersResetButton, masterPaginationNav,
  cachedMaster, masterActiveSort, masterFilterSnapshot, masterCurrentPage, currentMasterAvatarData,
} = MASTER_INSTANCES.master.vars;

function masterUse(key) {
  if (key === masterActiveKey || !MASTER_INSTANCES[key]) {
    return;
  }
  MASTER_INSTANCES[masterActiveKey].vars = {
    STORAGE_KEY_MASTER, masterOpenRegisterButton, masterCloseRegisterButton, masterRegisterScreen,
    masterForm, masterNameInput, masterSurnameInput, masterAvatarInput, masterAvatarPreview,
    masterListEl, masterEmptyState, masterCountEl, masterCompactListEl, masterCompactActive, masterSearchInput, masterToggleSearchButton,
    masterSearchPanel, masterToggleFiltersButton, masterFiltersPanel, masterSortChips,
    masterFiltersApplyButton, masterFiltersResetButton, masterPaginationNav,
    cachedMaster, masterActiveSort, masterFilterSnapshot, masterCurrentPage, currentMasterAvatarData,
  };
  masterActiveKey = key;
  ({
    STORAGE_KEY_MASTER, masterOpenRegisterButton, masterCloseRegisterButton, masterRegisterScreen,
    masterForm, masterNameInput, masterSurnameInput, masterAvatarInput, masterAvatarPreview,
    masterListEl, masterEmptyState, masterCountEl, masterCompactListEl, masterCompactActive, masterSearchInput, masterToggleSearchButton,
    masterSearchPanel, masterToggleFiltersButton, masterFiltersPanel, masterSortChips,
    masterFiltersApplyButton, masterFiltersResetButton, masterPaginationNav,
    cachedMaster, masterActiveSort, masterFilterSnapshot, masterCurrentPage, currentMasterAvatarData,
  } = MASTER_INSTANCES[key].vars);
}

// Registra un listener che, prima di girare, attiva l'istanza a cui
// appartiene l'elemento.
function masterOn(key, target, type, handler, options) {
  if (!target) {
    return;
  }
  target.addEventListener(type, (event) => {
    masterUse(key);
    return handler(event);
  }, options);
}

function getMaster() {
  return [...cachedMaster];
}

// Una prova di un test incorporato nella card: VAM o Tempo sul 1000, due
// binari indipendenti (non più una scelta esclusiva). Storico append-only:
// "ripeti test" aggiunge una prova nuova, la matita corregge solo l'ultima
// (per un errore di battitura, non per riscrivere la storia); il cestino
// elimina una prova specifica, anche fino a svuotare il binario.
function normalizeMasterTestEntry(record) {
  if (!record || typeof record !== 'object') {
    return null;
  }
  const value = String(record.value || '').trim();
  if (!value) {
    return null;
  }
  const meters = parseInt(record.meters, 10);
  return {
    id: record.id || `mt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    value,
    ...(Number.isFinite(meters) && meters > 0 ? { meters } : {}),
    date: String(record.date || ''),
    createdAt: record.createdAt || new Date(0).toISOString(),
  };
}

// Distanze coperte da fondo/mezzofondo mostrabili in "Risultati gare" —
// stessa lista data dall'utente, valore interno breve + etichetta estesa.
const RACE_TYPES = [
  ['100k', '100 km'],
  ['50k', '50 km'],
  ['maratona', 'Maratona'],
  ['mezza', 'Mezza maratona'],
  ['15k', '15 km'],
  ['10k', '10 km'],
  ['5k', '5 km'],
  ['3k', '3 km'],
  ['1500', '1500 m'],
  ['800', '800 m'],
];
const RACE_TYPE_LABELS = Object.fromEntries(RACE_TYPES);

// Distanze dove il risultato ha anche le ore (hh'mm'ss"): sotto la mezza si
// passa dritti a mm'ss" come gli altri tempi dell'app, un 10k/5k/3k/1500/800
// non arriva mai a un'ora.
const RACE_LONG_TYPES = new Set(['100k', '50k', 'maratona', 'mezza']);

function raceResultMaxDigits(type) {
  if (VEL_RACE_LABELS[type]) {
    return 5;
  }
  return RACE_LONG_TYPES.has(type) ? 6 : 4;
}

// Stesso principio di formatTimeMask (apici automatici mentre si digita,
// stessi apici dritti ' " usati lì), ma con un formato in più per le
// distanze lunghe: hh'mm'ss" invece di mm'ss" — "h" dopo le prime due
// cifre, poi ' e " come al solito.
function formatRaceResultMask(digits, type) {
  const d = String(digits || '').replace(/[^0-9]/g, '').slice(0, raceResultMaxDigits(type));
  // Velocità: gli ultimi due numeri sono i centesimi (1045 -> 10,45; 958 ->
  // 9,58; 10234 -> 1:02,34). Nessuna cifra aggiunta dalla maschera (come per
  // gli altri formati): il valore mostrato contiene solo le cifre digitate,
  // altrimenti a ogni tasto si accumulerebbero zeri.
  if (VEL_RACE_LABELS[type]) {
    if (d.length <= 2) return d;
    const hundredths = d.slice(-2);
    const rest = d.slice(0, -2);
    if (rest.length <= 2) return `${rest},${hundredths}`;
    return `${rest.slice(0, -2)}:${rest.slice(-2)},${hundredths}`;
  }
  if (RACE_LONG_TYPES.has(type)) {
    if (d.length <= 2) return d;
    if (d.length <= 4) return `${d.slice(0, 2)}h${d.slice(2)}`;
    return `${d.slice(0, 2)}h${d.slice(2, 4)}'${d.slice(4, 6)}"`;
  }
  if (d.length <= 2) return d;
  return `${d.slice(0, -2)}'${d.slice(-2)}"`;
}

// Ricostruisce le cifre "grezze" di un risultato già salvato, da rimettere
// in formatRaceResultMask quando si riapre il form per modificarlo. Per le
// distanze lunghe NON basta togliere i caratteri non numerici (dist.replace
// (/[^0-9]/g, '')): lo slot delle ore nella maschera è fisso a 2 cifre, e
// un'ora scritta con una sola cifra (es. "3h11'37"", maratona sotto le 10
// ore — il caso normale) finirebbe scalata di una posizione, mescolando
// ore/minuti/secondi (tipo "31h13'7""). Qui le ore vengono completate con
// lo zero davanti prima di tornare a un'unica stringa di cifre.
function raceResultToDigits(result, type) {
  const str = String(result || '').trim().replace(/[’‘]/g, "'").replace(/[”“]/g, '"');
  if (RACE_LONG_TYPES.has(type)) {
    const m = str.match(/^(\d+)h(\d{1,2})?'?(\d{1,2})?["″]?$/);
    if (m) {
      const hh = m[1].padStart(2, '0').slice(-2);
      const mm = (m[2] || '').padStart(2, '0');
      const ss = (m[3] || '').padStart(2, '0');
      return `${hh}${mm}${ss}`;
    }
  }
  return str.replace(/[^0-9]/g, '');
}

// Il "select" della distanza sta nello stesso .race-form del campo
// risultato: usato dai listener di input/keydown/change per sapere quale
// formato applicare senza doverlo passare a mano.
function masterRaceResultType(input) {
  const form = input.closest('.race-form');
  return form ? form.querySelector('.race-type-input').value : RACE_TYPES[0][0];
}

function normalizeMasterRaceResult(record) {
  if (!record || typeof record !== 'object') {
    return null;
  }
  const type = String(record.type || '');
  const result = String(record.result || '').trim();
  if (!RACE_TYPE_LABELS[type] || !result) {
    return null;
  }
  return {
    id: record.id || `race-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    result,
    date: String(record.date || ''),
    location: String(record.location || '').trim(),
    // Nome della gara (es. "Roma - Ostia"), diverso dal luogo (es. "Roma"):
    // non tutte le gare hanno un nome proprio, resta facoltativo.
    name: String(record.name || '').trim(),
    link: String(record.link || '').trim(),
    note: String(record.note || '').trim(),
    bib: String(record.bib || '').trim(),
    createdAt: record.createdAt || new Date(0).toISOString(),
  };
}

function normalizeMasterAthlete(entry) {
  if (!entry || typeof entry !== 'object') {
    return null;
  }
  return {
    id: entry.id || `mas-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: entry.name || '',
    surname: entry.surname || '',
    avatar: entry.avatar || null,
    strava: String(entry.strava || '').trim(),
    createdAt: entry.createdAt || new Date(0).toISOString(),
    vamTests: Array.isArray(entry.vamTests) ? entry.vamTests.map(normalizeMasterTestEntry).filter(Boolean) : [],
    sogliaTests: Array.isArray(entry.sogliaTests) ? entry.sogliaTests.map(normalizeMasterTestEntry).filter(Boolean) : [],
    thousandTests: Array.isArray(entry.thousandTests) ? entry.thousandTests.map(normalizeMasterTestEntry).filter(Boolean) : [],
    raceResults: Array.isArray(entry.raceResults) ? entry.raceResults.map(normalizeMasterRaceResult).filter(Boolean) : [],
    trainings: Array.isArray(entry.trainings) ? entry.trainings.map(normalizeMasterTraining).filter(Boolean) : [],
    notes: normalizeNotes(entry.notes),
  };
}

function persistMaster(entries) {
  try {
    localStorage.setItem(STORAGE_KEY_MASTER, JSON.stringify(entries));
  } catch (error) {
    console.error('Impossibile salvare gli atleti master in localStorage:', error);
  }
}

function readMaster() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MASTER);
    const parsed = raw !== null ? JSON.parse(raw) : [];
    const normalized = Array.isArray(parsed) ? parsed.map(normalizeMasterAthlete).filter(Boolean) : [];
    cachedMaster = normalized;
    return normalized;
  } catch (error) {
    console.warn('Errore lettura master da localStorage:', error);
    cachedMaster = [];
    return [];
  }
}

async function saveMaster(entries) {
  const normalized = entries.map(normalizeMasterAthlete).filter(Boolean);
  cachedMaster = normalized;
  persistMaster(normalized);
}

function getFilteredMaster() {
  const query = masterSearchInput.value.trim().toLowerCase();
  const sortValue = masterActiveSort;

  const filtered = cachedMaster.filter((entry) => {
    const name = (entry.name || '').toLowerCase();
    const surname = (entry.surname || '').toLowerCase();
    return !query || name.includes(query) || surname.includes(query) || `${name} ${surname}`.includes(query);
  });

  filtered.sort((a, b) => {
    if (sortValue === 'az' || sortValue === 'za') {
      const aName = `${a.name} ${a.surname}`.trim().toLowerCase();
      const bName = `${b.name} ${b.surname}`.trim().toLowerCase();
      const cmp = aName.localeCompare(bName, 'it');
      return sortValue === 'az' ? cmp : -cmp;
    }
    const aDate = new Date(a.createdAt || 0).getTime();
    const bDate = new Date(b.createdAt || 0).getTime();
    return sortValue === 'recent' ? bDate - aDate : aDate - bDate;
  });

  return filtered;
}

function renderMasterPagination(total) {
  const nav = masterPaginationNav;
  if (!nav) {
    return;
  }
  const totalPages = Math.max(1, Math.ceil(total / MASTER_PAGE_SIZE));
  if (totalPages <= 1) {
    nav.hidden = true;
    nav.innerHTML = '';
    return;
  }
  nav.hidden = false;
  nav.innerHTML = paginationMarkup(masterCurrentPage, totalPages);
}

// ----- Test incorporati nella card (VAM + Tempo sul 1000) -----
// Due binari indipendenti (non più una scelta esclusiva tra VAM e tempo, né
// una categoria "ripetute brevi" a parte): ciascuno vuoto -> richiesta di
// inserimento; salvato -> storico append-only (ogni "Ripeti test" aggiunge
// una prova, non sovrascrive le precedenti — solo la matita corregge
// l'ultima, per un errore di battitura; il cestino elimina una prova
// specifica, anche fino a svuotare il binario). Le zone di ritmo leggono
// l'ultima prova di entrambi i binari — vedi masterRitmiSectionMarkup.
const MASTER_TEST_TITLES = { vam: 'VAM', soglia: 'Soglia', thousand: 'Tempo sul 1000' };
// Ordine di visualizzazione dei riquadri nella sezione "Test": VAM, Soglia,
// Tempo sul 1000, uno sotto l'altro a tutta larghezza.
const MASTER_TEST_KEYS = ['vam', 'soglia', 'thousand'];

// Test che si inseriscono passando dai metri percorsi (poi calcolati in
// km/h): VAM (metri in 6 minuti) e Soglia (metri negli ultimi 20 minuti).
// digitsFromMeters ritorna le cifre del valore in km/h con un decimale
// (150 -> "15,0"), stessa maschera per entrambi.
const MASTER_METERS_TESTS = {
  vam: {
    metersLabel: 'Metri in 6 min',
    calcLabel: 'Calcola VAM',
    emptyAlert: 'Inserisci i metri percorsi in 6 minuti.',
    digitsFromMeters: (meters) => String(Math.round((meters / 100) * 10)),
  },
  soglia: {
    metersLabel: 'Metri negli ultimi 20 min',
    calcLabel: 'Calcola soglia',
    emptyAlert: 'Inserisci i metri percorsi negli ultimi 20 minuti.',
    digitsFromMeters: (meters) => String(Math.round(MezzofondoCalc.sogliaFromMeters(meters).vSoglia * 10)),
  },
};

// Testo dell'icona "i" dentro ciascun riquadro test (cosa consiste il test,
// cosa se ne ricava, ogni quanto ripeterlo).
const MASTER_TEST_INFO = {
  vam: {
    title: 'Test della VAM',
    detail: 'Corri più metri possibile in 6 minuti al massimo sforzo. Dal risultato si ricava la Velocità Aerobica Massimale (VAM), usata per calcolare i ritmi di allenamento <span style="color:var(--vam-color)">(in viola)</span>. Ripeti il test dopo 6-8 settimane di allenamento per aggiornarli.',
  },
  soglia: {
    title: 'Test soglia',
    detail: 'Corri 30 minuti a tutta e inserisci i metri percorsi negli ultimi 20: ne escono la velocità di soglia (km/h) e il passo al km. È il test sul campo più affidabile per la soglia, perché la misuri invece di stimarla. La VAM ti dà un valore da cui derivare una percentuale, ma che varia troppo da persona a persona: c\'è chi ha la soglia all\'85% della VAM e chi al 92%: su un passo di 4\'30" al km sono quasi 25 secondi di incertezza, abbastanza da trasformare un medio in una soglia.<br><br><b>Perché funziona.</b> La soglia anaerobica coincide, grosso modo, con l\'intensità massima che si riesce a mantenere per 30-60 minuti: una prova di 30 minuti a tutta ci cade dentro quasi per definizione, senza bisogno di modelli intermedi. Derivarla dalla VAM significa applicare una percentuale tra l\'85 e il 92% a seconda dell\'atleta.<br><br>Ripeti il test dopo 6-8 settimane di allenamento.',
  },
  thousand: {
    title: 'Test del 1000',
    detail: 'Corri 1000 metri al massimo sforzo e cronometra il tempo. Dal risultato si ricavano i ritmi delle ripetute brevi <span style="color:var(--thousand-color)">(in arancio)</span>. Ripeti il test dopo 6-8 settimane di allenamento per aggiornarli.',
  },
};

// Chiave "athleteId:testKey" -> 'edit' (corregge l'ultima prova) | 'repeat'
// (ne aggiunge una nuova): stato solo di UI, non persistito.
let masterTestEditing = new Map();

// Id degli atleti con il pannello "→" aperto: azioni dentro il pannello
// (salvare un test, modificarlo) rifanno il render dell'intera lista, quindi
// senza questo l'espansione si perderebbe a ogni salvataggio.
let masterExpandedPanels = new Set();

// Le tre sezioni apri/chiudi dentro il pannello (Test/Allenamenti/Risultati
// gare) sono <details> native: lo stato aperto/chiuso va ricordato a parte
// (chiave "athleteId:sectionKey") per lo stesso motivo di masterExpandedPanels
// — un renderMaster() qualsiasi le farebbe tornare ai default. "Test" parte
// aperta (contenuto principale), le altre due chiuse.
let masterSectionOpen = new Map();
function masterSectionIsOpen(entryId, key, defaultOpen) {
  const mapKey = `${entryId}:${key}`;
  if (!masterSectionOpen.has(mapKey)) {
    masterSectionOpen.set(mapKey, defaultOpen);
  }
  return masterSectionOpen.get(mapKey);
}

// Id del risultato gara in modifica per atleta (athleteId -> raceId): il
// form di "Risultati gare" fa doppio uso, aggiunta e modifica, come i
// riquadri VAM/1000 — quando c'è un valore qui il form si precompila e
// "Aggiungi risultato" diventa "Salva modifiche".
let masterRaceEditing = new Map();

// Filtri dell'elenco gare per atleta (athleteId -> {year, type, query}),
// stesso schema di masterRaceEditing: solo stato di sessione, si perde
// chiudendo la pagina come il resto dei filtri dell'app.
let masterRaceFilters = new Map();
function masterRaceGetFilters(athleteId) {
  if (!masterRaceFilters.has(athleteId)) {
    masterRaceFilters.set(athleteId, { year: '', type: '', query: '' });
  }
  return masterRaceFilters.get(athleteId);
}

function masterTestDisplayValue(testKey, test) {
  return MASTER_METERS_TESTS[testKey] ? `${test.value} km/h` : test.value;
}

// Passo al km di un test VAM/soglia (min/km): dai metri se ci sono (formula
// esatta — per la soglia 20 / (metri/1000), per la VAM i metri in 6 min
// convertiti in km/h, stessa conversione di MASTER_METERS_TESTS.vam.digitsFromMeters),
// altrimenti dal valore in km/h già arrotondato (test più vecchi, salvati
// senza metri).
function masterMetersTestPaceMin(testKey, test) {
  if (test.meters) {
    if (testKey === 'soglia') {
      return MezzofondoCalc.sogliaFromMeters(test.meters).paceMin;
    }
    if (testKey === 'vam') {
      const kmh = test.meters / 100;
      return kmh ? 60 / kmh : null;
    }
  }
  const v = MezzofondoCalc.parseVam(test.value);
  return v ? 60 / v : null;
}

function masterMetersTestPaceLabel(testKey, test) {
  const paceMin = masterMetersTestPaceMin(testKey, test);
  return paceMin ? `${MezzofondoCalc.formatPace(paceMin)}/km` : '';
}

// Passo + metri percorsi, insieme: riepilogo richiesto in aggiunta al solo
// km/h già mostrato per questi due test (vedi masterTestLatestEntryMarkup/
// masterTestOlderEntryMarkup e il risultato del calcolo in handleMasterVamCalc).
function masterMetersTestExtraLabel(testKey, test) {
  if (!MASTER_METERS_TESTS[testKey]) {
    return '';
  }
  const paceLabel = masterMetersTestPaceLabel(testKey, test);
  const metersLabel = test.meters ? `${test.meters} m` : '';
  return [paceLabel, metersLabel].filter(Boolean).join(' · ');
}

// Nomi mantenuti per compatibilità con l'unico punto che già usava il passo
// di soglia (vedi masterMetersSummaryMarkup/handleMasterCalc più sotto) —
// stessa identica formula, solo ridotta a un caso di masterMetersTestPaceMin.
function masterSogliaPaceMin(test) {
  return masterMetersTestPaceMin('soglia', test);
}

function masterSogliaPaceLabel(test) {
  return masterMetersTestPaceLabel('soglia', test);
}

// Icone dei pulsanti di calcolo/conferma dei due binari — riquadri stretti e
// affiancati, niente spazio per etichette testuali.
const MTEST_CALC_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="8" y2="11"/><line x1="12" y1="11" x2="12" y2="11"/><line x1="16" y1="11" x2="16" y2="11"/><line x1="8" y1="15" x2="8" y2="15"/><line x1="12" y1="15" x2="12" y2="15"/><line x1="16" y1="15" x2="16" y2="15"/><line x1="8" y1="19" x2="8" y2="19"/><line x1="12" y1="19" x2="12" y2="19"/></svg>';
const MTEST_CHECK_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l5 5L20 6"/></svg>';
const MTEST_RELOAD_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><polyline points="21 3 21 9 15 9"/></svg>';
const MTEST_DEL_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" /></svg>';
const MTEST_EDIT_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
// Icona "cambia data" — distinta dalla matita (MTEST_EDIT_ICON, che per le
// voci del simulatore riapre tutto il blocco): usata dove si cambia SOLO la
// data, su voci manuali e simulate (vedi showDateChangePrompt).
const MTEST_CALENDAR_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
const MTEST_INFO_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><circle cx="12" cy="7.5" r="0.6" fill="currentColor" stroke="none"/></svg>';
const MTEST_CLOSE_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>';
const MTEST_PLUS_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
const MTEST_COPY_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';
const MTEST_SEARCH_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
// Maniglia di trascinamento (sei puntini) per riordinare i box del giorno
// di forza — vedi strengthDragStart.
const MTEST_DRAG_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false" fill="currentColor"><circle cx="9" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>';
// Coppa/trofeo per le tile dei risultati gara nella card chiusa.
const MTEST_TROPHY_ICON = '<svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 5H4a1 1 0 0 0-1 1v1a4 4 0 0 0 4 4M17 5h3a1 1 0 0 1 1 1v1a4 4 0 0 1-4 4"/></svg>';
// Freccia a zig-zag: stessa idea del logo Strava (non una riproduzione
// pixel-perfect del marchio), riconoscibile come icona di collegamento.
const STRAVA_ICON = '<img class="v2-strava-img" src="strava-logo.png" alt="" aria-hidden="true" />';

// Blocchi del simulatore "serie di ripetute" per atleta: id -> { blocks:
// [{id, reps, dist, recDigits}], showResults }. Solo UI, non persistito (si
// azzera al reload) — le serie sono da costruire e provare lì per lì, non
// dati storici come le prove VAM/1000. Stessa idea di masterTestEditing:
// una Map a livello di modulo così sopravvive ai renderMaster() interni
// (aggiungere/togliere un blocco, calcolare) senza serializzare nulla.
let masterSeriesState = new Map();

function masterSeriesDefaultBlock() {
  return {
    id: `mser-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    reps: '3',
    dist: '400',
    recDigits: '130',
    // true = il recupero tra le ripetute di questo blocco è attivo (corsetta
    // blanda, non fermi): vedi RipeteCalc.effectiveRecovery.
    recActive: false,
    // Modalità del recupero INTERNO (tra le ripetute dello stesso blocco):
    // 'time' (il default, comportamento invariato: recDigits/recActive sopra)
    // oppure in metri — 'meters-run' (corsa lenta), 'meters-walk'
    // (camminando), 'meters-mixed' (i due sommati). Vedi
    // masterSeriesResolveRecovery per come si traducono in un tempo.
    recMode: 'time',
    recMeters: '',
    recMetersWalk: '',
    recMetersRun: '',
    // Passo di recupero scritto a mano (stesse cifre mm'ss" di recDigits,
    // min/km) al posto di quello stimato dalla VAM — vuoto = usa la stima.
    recPaceOverride: '',
    // Recupero tra una DISTANZA e la successiva in una piramide (es. tra il
    // 300 e il 400 di "300/400/600"): diverso da recDigits/recActive/recMode
    // sopra, che è tra una ripetuta e l'altra DELLA STESSA distanza. Stessa
    // forma (4 modalità) per coerenza, ma qui conta solo per la deduzione di
    // volume (vedi masterSeriesGapDeductionKm), non per il passo stimato di
    // ogni tile — vedi masterSeriesBuilderMarkup.
    distRecMode: 'time',
    distRecDigits: '',
    distRecActive: false,
    distRecMeters: '',
    distRecMetersWalk: '',
    distRecMetersRun: '',
    distRecPaceOverride: '',
    // Recupero PRIMA di questo blocco (ignorato per il primo, index 0):
    // diverso dal recupero interno alle ripetute del blocco, come i "rest
    // step" tra i blocchi in Garmin Connect. skip=true = si passa dritti al
    // blocco successivo senza pausa.
    gapBefore: { skip: false, recDigits: '200', recActive: false },
    // null = blocco singolo (comportamento invariato). Se impostato (pulsante
    // "×N"), l'INTERO blocco così com'è si ripete "count" volte: modificare
    // distanze/recupero cambia tutte le ripetizioni insieme, dato che restano
    // UN blocco solo finché non si calcola/salva (vedi
    // masterSeriesExpandGroupedBlocks, che le separa in blocchi veri e propri
    // con una pausa reale tra l'una e l'altra, come aggiungerle a mano).
    groupRepeat: null,
  };
}

// "Giorno di forza": salite/gradoni/balzi aggiunti come volume equivalente
// al totale della seduta (vedi RipeteCalc.strengthVolumeEquivalent) — stato
// di sessione, non di un singolo blocco: una checkbox più un elenco libero
// di esercizi, condiviso dal simulatore Master/Mezzofondo (per atleta) e da
// quello di gruppo dei militari (un elenco solo, vale per tutti).
function masterSeriesDefaultStrength() {
  return { enabled: false, items: [] };
}

function masterSeriesDefaultStrengthExercise() {
  return {
    kind: 'strength',
    id: `mstr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    type: RipeteCalc.STRENGTH_EXERCISES[0][0],
    // Distanza, in metri — per i tipi "a tempo" (le 3 salite + i gradoni di
    // corsa veloce, vedi RipeteCalc.strengthSecondsFromMeters e
    // masterSeriesExerciseTypeChanged per il default di 10m su quest'ultimo).
    meters: '',
    // Ripetizioni per serie: per tutti gli altri tipi, "a ripetizioni" —
    // vedi RipeteCalc.strengthSecondsFromReps.
    reps: '',
    // Ritorno "in corsa blanda" — solo per le 3 salite (STRENGTH_SALITA_TYPES):
    // passo al km (stesse cifre mascherate mm'ss" di recPaceOverride altrove),
    // la durata del ritorno si ricava da questo passo e dalla distanza della
    // salita stessa (meters sopra), non da un tempo scritto a mano.
    descentRun: false,
    descentPaceDigits: '',
    // Discesa dai gradoni — solo per i tipi "da gradoni" (STRENGTH_GRADONI_TYPES),
    // una delle 3 in RipeteCalc.STRENGTH_DESCENTS, vuoto = nessuna.
    descentType: '',
    descentReps: '',
    // Stesso "×N" dei blocchi di corsa (vedi showGroupRepeatPrompt): qui è
    // l'UNICO moltiplicatore di volume/eccentrico (ha sostituito "quante
    // serie"), il recupero tra le ripetizioni resta solo descrittivo (gli
    // esercizi di forza non hanno un gapBefore da dedurre) — vedi
    // masterSeriesStrengthItemCalc.
    groupRepeat: null,
  };
}

// Un "blocco di corsa" dentro il giorno di forza: tra le serie di salite o
// gradoni possono esserci ripetute di corsa vere e proprie — stesso oggetto
// di un blocco normale (masterSeriesDefaultBlock), così riusa pari pari
// masterSeriesBlockRowMarkup (distanze, recupero, anche in metri) senza
// doverlo duplicare. Niente gapBefore: qui non c'è una "pausa tra i blocchi"
// separata, solo il recupero interno a questo blocco.
function masterSeriesDefaultStrengthRepeat() {
  const block = masterSeriesDefaultBlock();
  delete block.gapBefore;
  block.kind = 'repeat';
  return block;
}

// Blocco di riposo: inseribile sia tra i blocchi di ripetute (state.blocks)
// sia dentro il giorno di forza (strength.items), stessa forma della pausa
// "gapBefore" già esistente tra un blocco e l'altro (recDigits/recActive) —
// così riusa diretto masterSeriesGapDeductionKm per il suo impatto sul
// volume usato nel calcolo del passo, nessun calcolo nuovo da inventare.
function masterSeriesDefaultRest() {
  return {
    kind: 'rest',
    id: `mrest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    recDigits: '',
    recActive: false,
  };
}

// Fartlek e curve: blocchi descrittivi come il riposo (si scrivono i valori
// a mano, nessun tempo calcolato dal passo) — tra un blocco e il successivo
// c'è comunque la pausa normale (gapBefore), come per un blocco di ripetute
// vero e proprio, perché restano "serie" nella sequenza dell'allenamento.
function masterSeriesDefaultFartlek() {
  return {
    kind: 'fartlek',
    id: `mfart-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    // Testo libero (es. "200m" o "1'"): niente da calcolare, solo da
    // ricordare cosa si è fatto.
    hard: '',
    easy: '',
    reps: '',
    gapBefore: { skip: false, recDigits: '200', recActive: false },
  };
}

// "fastPart": quale dei due tratti del giro si corre veloce — 'curve' (le
// curve forte, i rettilinei piano) o 'retti' (il contrario).
function masterSeriesDefaultCurve() {
  return {
    kind: 'curve',
    id: `mcurve-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    laps: '',
    fastPart: 'curve',
    gapBefore: { skip: false, recDigits: '200', recActive: false },
  };
}

// Copia/incolla di un box (esercizio di forza, blocco di corsa dentro il
// giorno di forza, o blocco di ripetute vero e proprio): due "appunti"
// distinti — uno per gli oggetti del giorno di forza (strength.items), uno
// per i blocchi di ripetute (state.blocks, hanno un gapBefore che gli
// oggetti del giorno di forza non hanno, non sono intercambiabili) —
// condivisi da Master, Mezzofondo e Militari, niente di persistito (si
// perde chiudendo la pagina, come il resto dello stato del simulatore).
// Solo sessione, non per atleta: copiare da una card e incollare su
// un'altra (o sui militari) funziona di proposito.
let masterSeriesStrengthClipboard = null;
let masterSeriesBlockClipboard = null;

function masterSeriesCloneStrengthItem(item) {
  const clone = JSON.parse(JSON.stringify(item));
  clone.id = `mstr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return clone;
}

// Riordino dei box (esercizio/blocco di corsa del giorno di forza, o blocco
// di ripetute con il suo recupero-prima-di-lui) con pressione prolungata +
// trascinamento, lo stesso gesto delle app mobile per riordinare un
// elenco. navigator.vibrate non è disponibile su iOS Safari (il contesto
// d'uso principale di questa app): nessun errore, solo niente vibrazione,
// il drag funziona comunque. Stato di sessione condiviso da Master,
// Mezzofondo e Militari (come i clipboard sopra), un solo drag può essere
// in corso alla volta, è più che sufficiente.
const STRENGTH_DRAG_HOLD_MS = 350;
// .mseries-block-unit avvolge un blocco di ripetute insieme al suo
// recupero-prima-di-lui (vedi masterSeriesBlockUnitMarkup): li trascina
// insieme, così il recupero segue il blocco a cui appartiene.
const STRENGTH_DRAG_UNIT_SELECTOR = '.mseries-strength-row, .mseries-strength-repeat, .mseries-block-unit';
let strengthDragHoldTimer = null;
let strengthDragState = null; // { row, container, pointerId, getItems, rerender }

function strengthDragClearHold() {
  if (strengthDragHoldTimer) {
    clearTimeout(strengthDragHoldTimer);
    strengthDragHoldTimer = null;
  }
}

// Id dell'oggetto rappresentato da un'unità trascinabile, qualunque sia il
// tipo: data-ex-id per gli oggetti del giorno di forza, data-block-id per
// i blocchi di ripetute (anche dentro .mseries-block-unit).
function strengthDragUnitId(el) {
  return el.dataset.exId || el.dataset.blockId;
}

function strengthDragStart(handle, pointerId, getItems, rerender) {
  const row = handle.closest(STRENGTH_DRAG_UNIT_SELECTOR);
  if (!row) {
    return;
  }
  if (navigator.vibrate) {
    navigator.vibrate(15);
  }
  const container = row.parentElement;
  row.classList.add('mseries-strength-dragging');
  container.classList.add('mseries-strength-drag-active');
  strengthDragState = { row, container, pointerId, getItems, rerender };
  try {
    handle.setPointerCapture(pointerId);
  } catch (err) {
    // Ambienti senza setPointerCapture (alcuni browser di test): il
    // trascinamento resta meno fluido ma non si rompe.
  }
}

// Sposta "row" nella sua nuova posizione tra i "siblings" (stessa unità,
// stesso contenitore) e fa scorrere visivamente quelli che cambiano posto
// (tecnica FLIP: si misura la posizione prima, si muove, si riapplica la
// vecchia posizione con una transform e si anima verso zero) — altrimenti
// lo scambio è un salto istantaneo e non si capisce quale blocco ha preso
// il posto di quale.
function strengthDragReposition(container, row, siblings, target) {
  const firstRects = new Map(siblings.map((el) => [el, el.getBoundingClientRect()]));
  if (target) {
    container.insertBefore(row, target);
  } else {
    // Mai oltre l'ultimo sibling valido: subito dopo di lui, non in fondo
    // al contenitore (dove ci sono anche i pulsanti "Aggiungi...").
    const last = siblings[siblings.length - 1];
    if (last) {
      container.insertBefore(row, last.nextSibling);
    }
  }
  siblings.forEach((el) => {
    const first = firstRects.get(el);
    const last = el.getBoundingClientRect();
    const dy = first.top - last.top;
    if (!dy) {
      return;
    }
    el.style.transition = 'none';
    el.style.transform = `translateY(${dy}px)`;
    requestAnimationFrame(() => {
      el.style.transition = 'transform 0.18s ease';
      el.style.transform = '';
      el.addEventListener('transitionend', () => {
        el.style.transition = '';
      }, { once: true });
    });
  });
}

function strengthDragMove(event) {
  if (!strengthDragState || event.pointerId !== strengthDragState.pointerId) {
    return;
  }
  event.preventDefault();
  const { row, container } = strengthDragState;
  const siblings = [...container.children].filter((el) => el !== row && el.matches(STRENGTH_DRAG_UNIT_SELECTOR));
  const y = event.clientY;
  const target = siblings.find((sib) => y < sib.getBoundingClientRect().top + sib.getBoundingClientRect().height / 2) || null;
  // Niente da fare se "row" è già nella posizione che occuperebbe: evita di
  // rimisurare/animare tutto a ogni singolo pointermove (molto frequenti)
  // quando il dito non ha ancora attraversato nessuna soglia nuova.
  const desiredNext = target || (siblings.length ? siblings[siblings.length - 1].nextSibling : row.nextSibling);
  if (desiredNext === row.nextSibling) {
    return;
  }
  strengthDragReposition(container, row, siblings, target);
}

// A fine trascinamento l'ordine nel DOM è già quello voluto (spostato pezzo
// per pezzo da strengthDragMove): si riporta quell'ordine nell'array vero
// (state.blocks o state.strength.items) e poi si rifà un render completo
// (anche se l'ordine non fosse cambiato, è innocuo) — serve soprattutto
// per i blocchi di ripetute: il recupero-prima-di-lui va mostrato solo dal
// secondo blocco in poi, e dopo un riordino "quale è il secondo" cambia.
function strengthDragEnd(event) {
  strengthDragClearHold();
  if (!strengthDragState || (event && event.pointerId !== strengthDragState.pointerId)) {
    return;
  }
  const { row, container, getItems, rerender } = strengthDragState;
  row.classList.remove('mseries-strength-dragging');
  container.classList.remove('mseries-strength-drag-active');
  const items = getItems();
  let changed = false;
  if (items) {
    const order = [...container.children]
      .filter((el) => el.matches(STRENGTH_DRAG_UNIT_SELECTOR))
      .map((el) => strengthDragUnitId(el));
    const before = items.map((it) => it.id).join('|');
    items.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    changed = before !== items.map((it) => it.id).join('|');
  }
  strengthDragState = null;
  if (changed && rerender) {
    rerender();
  }
}

// Attivare "giorno di forza" toglie il blocco di ripetute precompilato: non
// è detto che un giorno di forza abbia anche della corsa, e se serve si
// aggiunge con "Aggiungi blocco di corsa" (dentro il giorno di forza) o
// "Aggiungi blocco" (fuori). Tocca solo il caso comune — un unico blocco,
// ancora quello di partenza — mai se ce ne sono già più d'uno, già
// chiaramente voluti dall'utente. Disattivarlo con zero blocchi ne rimette
// uno: altrimenti non ci sarebbe più nulla da calcolare.
function masterSeriesApplyStrengthToggle(state) {
  if (state.strength.enabled && state.blocks.length === 1) {
    state.blocks = [];
  } else if (!state.strength.enabled && !state.blocks.length) {
    state.blocks = [masterSeriesDefaultBlock()];
  }
  if (state.strength.enabled && !state.strength.items.length) {
    state.strength.items.push(masterSeriesDefaultStrengthExercise());
  }
}

// I tipi "da gradoni" hanno la select delle 3 discese come ritorno; le 3
// salite hanno invece il "Ritorno correndo" (in corsa blanda); gli altri
// tipi a ripetizioni sono "sul posto", senza un dislivello da ridiscendere
// — niente delle due cose.
function masterSeriesStrengthHasGradoniDescent(type) {
  return RipeteCalc.STRENGTH_GRADONI_TYPES.includes(type);
}
function masterSeriesStrengthIsSalita(type) {
  return RipeteCalc.STRENGTH_SALITA_TYPES.includes(type);
}

// Durata di una serie in secondi per un tipo "a tempo" (le 3 salite): sempre
// dalla distanza in metri (campo "Distanza"), convertita con la velocità
// stimata del tipo — vedi RipeteCalc.STRENGTH_METERS_SPEED.
function masterSeriesStrengthItemSeconds(item) {
  return RipeteCalc.strengthSecondsFromMeters(item.type, parseInt(item.meters, 10) || 0);
}

// Nota live "Recupero stimato in X circa." sotto il passo di ritorno di una
// salita (vedi masterSeriesStrengthRowMarkup) — dalla distanza della salita
// stessa (campo "Distanza") e dal passo scritto, stesso identico calcolo di
// masterSeriesStrengthItemCalc per il ritorno, ma solo per mostrare la nota.
function masterSeriesStrengthReturnPaceNote(ex) {
  const meters = parseInt(ex.meters, 10) || 0;
  const paceSeconds = seriesParseRecSeconds(ex.descentPaceDigits);
  if (!meters || !paceSeconds) {
    return '';
  }
  const seconds = MezzofondoCalc.recoverySecondsFromRunMeters(meters, paceSeconds / 60);
  return `Recupero stimato in ${RipeteCalc.formatLabel(Math.round(seconds))} circa.`;
}

// Volume equivalente + carico eccentrico di un esercizio del giorno di
// forza, discesa/ritorno compresi — calcolati SEPARATAMENTE (ognuno con la
// propria intensità/eccentrico) e poi sommati, mai un unico tempo totale
// con un'intensità sola: la discesa a mezzo squat, per dire, costa poco
// (intensità 1,2) ma scarica moltissimo (eccentrico 2,8), l'esatto
// contrario della salita che l'ha preceduta.
function masterSeriesStrengthItemCalc(item) {
  const def = RipeteCalc.strengthFindDef(item.type);
  if (!def) {
    return { volume: 0, eccentrico: 0 };
  }
  const countMode = def[4];
  // "×N" (vedi masterSeriesDefaultStrengthExercise) ha sostituito "quante
  // serie": un solo moltiplicatore per tutto l'esercizio (discesa/ritorno
  // compresi), non più due separati che si sommavano — vedi la conversazione.
  const groupCount = item.groupRepeat && item.groupRepeat.count > 1 ? item.groupRepeat.count : 1;
  const serieSeconds = countMode === 'secondi'
    ? masterSeriesStrengthItemSeconds(item)
    : RipeteCalc.strengthSecondsFromReps(parseInt(item.reps, 10) || 0, item.type);
  const mainSeconds = RipeteCalc.strengthPieceSeconds(serieSeconds, groupCount);
  let volume = RipeteCalc.strengthVolumeEquivalent(mainSeconds, item.type);
  let eccentrico = RipeteCalc.strengthEccentricoSeconds(mainSeconds, item.type);

  if (masterSeriesStrengthHasGradoniDescent(item.type) && item.descentType) {
    const descentSerieSeconds = RipeteCalc.strengthSecondsFromReps(parseInt(item.descentReps, 10) || 0, item.descentType);
    const descentSeconds = RipeteCalc.strengthPieceSeconds(descentSerieSeconds, groupCount);
    volume += RipeteCalc.strengthVolumeEquivalent(descentSeconds, item.descentType);
    eccentrico += RipeteCalc.strengthEccentricoSeconds(descentSeconds, item.descentType);
  } else if (masterSeriesStrengthIsSalita(item.type) && item.descentRun) {
    // Un ritorno di corsa per ogni salita, non un unico valore fisso per
    // tutta la seduta: la durata si ricava dalla distanza della salita
    // stessa e dal passo scritto (mm'ss"/km), mai da un tempo a mano.
    const meters = parseInt(item.meters, 10) || 0;
    const paceSeconds = seriesParseRecSeconds(item.descentPaceDigits);
    if (meters && paceSeconds) {
      const perDescentSeconds = MezzofondoCalc.recoverySecondsFromRunMeters(meters, paceSeconds / 60);
      const returnSeconds = RipeteCalc.strengthPieceSeconds(perDescentSeconds, groupCount);
      volume += RipeteCalc.strengthVolumeEquivalent(returnSeconds, RipeteCalc.STRENGTH_RETURN_JOG[0]);
      eccentrico += RipeteCalc.strengthEccentricoSeconds(returnSeconds, RipeteCalc.STRENGTH_RETURN_JOG[0]);
    }
  }

  return { volume, eccentrico };
}

// Volume equivalente + carico eccentrico totali di tutti gli esercizi del
// "giorno di forza" — { volume: 0, eccentrico: 0 } se la checkbox non è
// attiva.
function masterSeriesStrengthTotals(strength) {
  if (!strength || !strength.enabled || !strength.items.length) {
    return { volume: 0, eccentrico: 0 };
  }
  return strength.items.reduce((totals, item) => {
    if (item.kind === 'repeat') {
      // Volume vero (reps × distanza), stessa formula dei blocchi normali:
      // qui conta come corsa aggiuntiva, non come "equivalente" stimato —
      // e non ha un eccentrico proprio (è corsa, non lavoro di forza).
      return { volume: totals.volume + masterSeriesBlockVolume(item), eccentrico: totals.eccentrico };
    }
    const calc = masterSeriesStrengthItemCalc(item);
    return { volume: totals.volume + calc.volume, eccentrico: totals.eccentrico + calc.eccentrico };
  }, { volume: 0, eccentrico: 0 });
}

// Da sommare al volume delle ripetute (vedi masterSeriesBuilderMarkup) — il
// carico eccentrico invece non tocca il volume, solo masterSeriesStrengthMarkup
// lo mostra a sé.
function masterSeriesStrengthVolumeMeters(strength) {
  return masterSeriesStrengthTotals(strength).volume;
}

function masterSeriesGetState(athleteId) {
  if (!masterSeriesState.has(athleteId)) {
    masterSeriesState.set(athleteId, { blocks: [masterSeriesDefaultBlock()], showResults: false, savedTrainingId: null, compare: false, strength: masterSeriesDefaultStrength() });
  }
  return masterSeriesState.get(athleteId);
}

// Forza/fartlek/curve sono scelte di modalità, mutuamente esclusive con le
// ripetute e tra loro (vedi masterSeriesModeMarkup) — non più una checkbox
// "Giorno di forza" separata affiancata al selettore fartlek/curve: tutte e
// 4 insieme, un solo gruppo di pulsanti. Fartlek/curve attive = state.blocks
// contiene SOLO quel blocco; forza attiva = state.strength.enabled, mai
// dedotto da campi a parte — più semplice e niente stato da tenere
// sincronizzato altrove (copia/incolla, modifica di un allenamento salvato).
function masterSeriesMode(state) {
  if (state.strength.enabled) {
    return 'forza';
  }
  if (state.blocks.length === 1 && (state.blocks[0].kind === 'fartlek' || state.blocks[0].kind === 'curve')) {
    return state.blocks[0].kind;
  }
  return 'ripetute';
}

// Ordine pensato per una griglia 2×2 (vedi .mseries-mode-row in CSS): prima
// riga Ripetute/Forza, seconda Fartlek/Curve.
const MASTER_MODES = [
  ['ripetute', 'Ripetute'],
  ['forza', 'Forza'],
  ['fartlek', 'Fartlek'],
  ['curve', 'Curve'],
];

function masterSeriesModeMarkup(entryId, mode) {
  return `
    <div class="mseries-mode-row">
      ${MASTER_MODES.map(([value, label]) => `
        <button type="button" class="mseries-mode-btn${mode === value ? ' mseries-mode-btn-active' : ''}" data-mode="${value}" data-id="${entryId}">${escapeHtml(label)}</button>
      `).join('')}
    </div>
  `;
}

// Un blocco appena aggiunto (qualunque tipo — ripetute, riposo, fartlek,
// curve, esercizio di forza) può finire sotto la tastiera su mobile,
// specialmente con più blocchi già presenti sopra: dopo il render lo
// scrolla in cima allo schermo invece di lasciarlo nascosto. "root" è il
// contenitore da cercare (card dell'atleta per Master/Mezzofondo,
// '#mil-series-body' per i Militari).
function scrollNewBlockIntoView(root, blockId) {
  if (!root) {
    return;
  }
  const el = root.querySelector(`[data-block-id="${blockId}"], [data-ex-id="${blockId}"]`);
  if (el) {
    el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

// Da un input dentro un .mseries-block (data-block-id) risale alla card
// dell'atleta per trovare lo stato e il blocco giusti — usato dai listener
// 'input'/'keydown' delegati, che scrivono il valore digitato direttamente
// nello stato senza rifare il render (perderebbe il focus a ogni tasto).
function masterSeriesFindBlock(inputEl) {
  const card = inputEl.closest('.athlete-item');
  const state = masterSeriesGetState(card.dataset.id);
  // Cerca anche tra i "blocchi di corsa" del giorno di forza (stesso
  // oggetto di un blocco normale, vedi masterSeriesDefaultStrengthRepeat):
  // riusano per intero masterSeriesBlockRowMarkup e questi stessi listener,
  // serve solo trovarli nell'array giusto.
  return state.blocks.find((b) => b.id === inputEl.dataset.blockId)
    || state.strength.items.find((it) => it.id === inputEl.dataset.blockId);
}

// Stesso meccanismo di masterSeriesFindBlock, per un esercizio del "giorno
// di forza" (data-ex-id invece di data-block-id).
function masterSeriesFindExercise(inputEl) {
  const card = inputEl.closest('.athlete-item');
  const state = masterSeriesGetState(card.dataset.id);
  return state.strength.items.find((it) => it.id === inputEl.dataset.exId);
}

// Aggiorna a mano la nota di un esercizio mentre si digita (stesso motivo
// di masterSeriesUpdateRecMetersNote: un renderMaster() qui perderebbe il
// focus).
function masterSeriesUpdateStrengthNote(inputEl, ex) {
  const row = inputEl.closest('.mseries-strength-row');
  const noteEl = row && row.querySelector('.mseries-strength-ex-note');
  if (!noteEl) {
    return;
  }
  const { volume } = masterSeriesStrengthItemCalc(ex);
  const note = volume > 0 ? `≈ ${Math.round(volume)} m equivalenti` : '';
  noteEl.textContent = note;
  noteEl.hidden = !note;
}

// Nota live sotto "Passo di ritorno" (vedi masterSeriesStrengthReturnPaceNote)
// — aggiornata a mano mentre si digita, stesso motivo delle altre note.
function masterSeriesUpdateStrengthPaceNote(inputEl, ex) {
  const row = inputEl.closest('.mseries-strength-row');
  const noteEl = row && row.querySelector('.mseries-strength-descent-pace-note');
  if (!noteEl) {
    return;
  }
  noteEl.textContent = masterSeriesStrengthReturnPaceNote(ex);
}

// Stesso motivo di masterSeriesUpdateStrengthNote, ma per le due righe di
// riepilogo dell'intero giorno di forza (volume totale ed eccentrico): la
// nota del singolo esercizio si aggiorna da sola digitando, ma senza
// questa le due righe sotto restavano ferme al render completo precedente
// (un cambio di tipo o la checkbox), ignorando tutto quello scritto dopo.
function masterSeriesUpdateStrengthTotals(inputEl, strength) {
  const container = inputEl.closest('.mseries-strength');
  if (!container) {
    return;
  }
  const totals = masterSeriesStrengthTotals(strength);
  const totalEl = container.querySelector('.mseries-strength-total');
  if (totalEl) {
    totalEl.textContent = `Giorno di forza: +${(totals.volume / 1000).toFixed(2).replace('.', ',')} km aggiunti al volume delle ripetute.`;
    totalEl.hidden = totals.volume <= 0;
  }
  const eccEl = container.querySelector('.mseries-strength-eccentric');
  if (eccEl) {
    eccEl.textContent = `Carico eccentrico: ${Math.round(totals.eccentrico)} (${RipeteCalc.strengthEccentricoLabel(totals.eccentrico)}).`;
    eccEl.hidden = totals.eccentrico <= 0;
  }
}

// Aggiorna a mano la nota sotto "recupero tra i blocchi" mentre si digita
// (stesso motivo di masterSeriesFindBlock: un renderMaster() qui perderebbe
// il focus dell'input a ogni cifra).
function masterSeriesUpdateGapNote(gapRecInput, gap) {
  const noteEl = gapRecInput.closest('.mseries-gap').querySelector('.mseries-gap-note');
  const note = masterSeriesGapNote(gap);
  noteEl.textContent = note;
  noteEl.hidden = !note;
}

// Stesso motivo di masterSeriesUpdateGapNote, per il blocco di riposo.
function masterSeriesUpdateRestNote(restRecInput, rest) {
  const noteEl = restRecInput.closest('.mseries-rest-block').querySelector('.mseries-rest-note');
  const note = masterSeriesRestNote(rest);
  noteEl.textContent = note;
  noteEl.hidden = !note;
}

// Stesso motivo, per la nota col tempo di recupero calcolato sotto i campi
// "metri" (vedi masterSeriesRecMetersRowMarkup): la si aggiorna a mano
// mentre si digita, senza un renderMaster() che perderebbe il focus.
// "entry" è l'atleta Master/Mezzofondo (null nel simulatore di gruppo dei
// militari, dove il passo varia per atleta e la nota resta generica).
function masterSeriesUpdateRecMetersNote(inputEl, block, entry) {
  // Scope a .mseries-block-rec-section (non al .mseries-block intero): da
  // quando esiste anche la sezione "tra le serie" (vedi
  // masterSeriesUpdateDistRecMetersNote), nello stesso blocco ci sono DUE
  // ".mseries-rec-meters-note" — querySelector sul blocco intero prenderebbe
  // sempre la prima, sbagliata quando si digita nella seconda sezione.
  const noteEl = inputEl.closest('.mseries-block-rec-section').querySelector('.mseries-rec-meters-note');
  if (!noteEl) {
    return;
  }
  const vam = entry ? masterAthleteVam(entry) : null;
  noteEl.textContent = masterSeriesRecMetersNote(block, vam);
}

// Stesso motivo di masterSeriesUpdateRecMetersNote, per la sezione "recupero
// tra le serie" (distRec*) invece che "tra le ripetute".
function masterSeriesUpdateDistRecMetersNote(inputEl, block, entry) {
  const noteEl = inputEl.closest('.mseries-block-dist-rec-section').querySelector('.mseries-rec-meters-note');
  if (!noteEl) {
    return;
  }
  const vam = entry ? masterAthleteVam(entry) : null;
  noteEl.textContent = masterSeriesDistRecMetersNote(block, vam);
}

// Un valore digitato dopo aver già calcolato rende i risultati mostrati
// obsoleti: qui si riporta "Calcola serie" al suo stato normale (cliccabile,
// non tratteggiato) e si tolgono i risultati vecchi, senza un renderMaster()
// completo che perderebbe il focus dell'input su cui si sta scrivendo.
function masterSeriesInvalidate(inputEl) {
  const card = inputEl.closest('.athlete-item');
  const state = masterSeriesGetState(card.dataset.id);
  if (!state.showResults) {
    return;
  }
  state.showResults = false;
  const results = card.querySelector('.mseries-results');
  if (results) {
    results.remove();
  }
  const calcBtn = card.querySelector('.mseries-calc-btn');
  if (calcBtn) {
    calcBtn.disabled = false;
  }
}

// Maschera del recupero mentre si digita: come formatTimeMask ma con le
// virgolette tipografiche (′ ″) usate da RipeteCalc.formatSeconds, e senza
// il vincolo dei minuti (formatTimeMask va bene per "4'00"" del 1000, qui
// un recupero di soli 45" è normale). 1-2 cifre = solo secondi, 3-4 = mm+ss.
function seriesFormatRecMask(digits) {
  const d = String(digits || '').replace(/[^0-9]/g, '').slice(0, 4);
  if (!d) return '';
  if (d.length <= 2) return `${d}″`;
  return `${d.slice(0, -2)}′${d.slice(-2)}″`;
}

function seriesParseRecSeconds(digits) {
  const d = String(digits || '').replace(/[^0-9]/g, '');
  if (!d) return null;
  if (d.length <= 2) {
    const s = parseInt(d, 10);
    return s > 0 ? s : null;
  }
  const mm = parseInt(d.slice(0, -2), 10);
  const ss = parseInt(d.slice(-2), 10);
  if (Number.isNaN(mm) || Number.isNaN(ss) || ss > 59) return null;
  const total = mm * 60 + ss;
  return total > 0 ? total : null;
}

// VAM di un atleta Master/Mezzofondo, stesso ordine di priorità usato in
// masterRitmiSectionMarkup: test diretto se c'è, altrimenti stimata dal
// Tempo sul 1000. Usata qui per il passo di recupero in metri — non tocca
// masterRitmiSectionMarkup, solo la stessa logica applicata altrove.
function masterAthleteVam(entry) {
  const latestVam = entry.vamTests && entry.vamTests.length ? entry.vamTests[entry.vamTests.length - 1] : null;
  if (latestVam) {
    return MezzofondoCalc.parseVam(latestVam.value);
  }
  const latestThousand = entry.thousandTests && entry.thousandTests.length ? entry.thousandTests[entry.thousandTests.length - 1] : null;
  return latestThousand ? MezzofondoCalc.parseThousandToVam(latestThousand.value) : null;
}

// Passo di recupero (min/km) per un blocco: quello scritto a mano se c'è
// (stesse cifre mm'ss" di recDigits, riusa seriesParseRecSeconds), altrimenti
// quello stimato dalla VAM dell'atleta. "vam" null (VAM non disponibile, o
// nel simulatore di gruppo dei militari dove varia per atleta) -> null se
// non c'è nemmeno l'override.
function masterSeriesRecoveryPaceFields(fields, vam) {
  const overrideSeconds = seriesParseRecSeconds(fields.recPaceOverride);
  if (overrideSeconds) {
    return { pace: overrideSeconds / 60, overridden: true };
  }
  const pace = MezzofondoCalc.recoveryPaceMinPerKm(vam);
  return { pace, overridden: false };
}
function masterSeriesRecoveryPace(block, vam) {
  return masterSeriesRecoveryPaceFields(block, vam);
}

// Risolve il recupero INTERNO di un blocco (tra le ripetute) in un tempo
// effettivo (equivalente da fermo, in secondi) qualunque sia la modalità
// scelta — il ramo 'time' riproduce ESATTAMENTE il calcolo originale
// (seriesParseRecSeconds + RipeteCalc.effectiveRecovery), quindi un blocco
// mai toccato da queste nuove opzioni si comporta com'è sempre stato.
// Per i rami in metri regole esatte concordate: corsa lenta -> tempo dal
// passo di recupero, poi la stessa conversione attivo/fermo di sempre;
// camminando -> 0,63"/m, NESSUNA ulteriore conversione (è già un
// equivalente da fermo); misto -> somma dei due equivalenti.
function masterSeriesResolveRecoveryFields(fields, vam) {
  const mode = fields.recMode || 'time';
  if (mode === 'time') {
    const rec = seriesParseRecSeconds(fields.recDigits);
    if (!rec) {
      return null;
    }
    return { effRec: RipeteCalc.effectiveRecovery(rec, fields.recActive), mode };
  }
  const { pace, overridden } = masterSeriesRecoveryPaceFields(fields, vam);
  if (mode === 'meters-walk') {
    const meters = parseInt(fields.recMeters, 10) || 0;
    if (!meters) {
      return null;
    }
    return { effRec: MezzofondoCalc.recoverySecondsFromWalkMeters(meters), mode, meters };
  }
  if (mode === 'meters-run') {
    const meters = parseInt(fields.recMeters, 10) || 0;
    if (!meters || !pace) {
      return null;
    }
    const raw = MezzofondoCalc.recoverySecondsFromRunMeters(meters, pace);
    return { effRec: RipeteCalc.effectiveRecovery(raw, true), mode, meters, pace, overridden, rawSeconds: raw };
  }
  if (mode === 'meters-mixed') {
    const metersWalk = parseInt(fields.recMetersWalk, 10) || 0;
    const metersRun = parseInt(fields.recMetersRun, 10) || 0;
    if (!metersWalk && !metersRun) {
      return null;
    }
    const walkEff = MezzofondoCalc.recoverySecondsFromWalkMeters(metersWalk);
    let runEff = 0;
    let rawRunSeconds = 0;
    if (metersRun) {
      if (!pace) {
        return null;
      }
      rawRunSeconds = MezzofondoCalc.recoverySecondsFromRunMeters(metersRun, pace);
      runEff = RipeteCalc.effectiveRecovery(rawRunSeconds, true);
    }
    return { effRec: walkEff + runEff, mode, metersWalk, metersRun, pace, overridden, rawSeconds: rawRunSeconds + metersWalk * MezzofondoCalc.RECOVERY_WALK_SEC_PER_METER };
  }
  return null;
}
function masterSeriesResolveRecovery(block, vam) {
  return masterSeriesResolveRecoveryFields(block, vam);
}
// Stesso calcolo, ma per il recupero tra una distanza e la successiva in
// una piramide (distRecMode/distRecDigits/... sul blocco) invece che tra le
// ripetute — vedi masterSeriesDefaultBlock.
function masterSeriesResolveDistRecovery(block, vam) {
  return masterSeriesResolveRecoveryFields({
    recMode: block.distRecMode,
    recDigits: block.distRecDigits,
    recActive: block.distRecActive,
    recMeters: block.distRecMeters,
    recMetersWalk: block.distRecMetersWalk,
    recMetersRun: block.distRecMetersRun,
    recPaceOverride: block.distRecPaceOverride,
  }, vam);
}

// Etichetta compatta del recupero per le intestazioni dei risultati e lo
// storico, qualunque sia la modalità — stesso schema di prima per 'time'
// ("rec 1′30″ (corsa lenta, equiv. 1′10″ fermo)"), nuove frasi per i metri.
function masterSeriesRecoveryLabelFields(fields, resolved) {
  if (!resolved) {
    return 'rec da impostare';
  }
  if (resolved.mode === 'time') {
    const activeSuffix = fields.recActive
      ? ` (corsa lenta, equiv. ${RipeteCalc.formatLabel(Math.round(resolved.effRec))} fermo)`
      : '';
    return `rec ${seriesFormatRecMask(fields.recDigits)}${activeSuffix}`;
  }
  const effLabel = RipeteCalc.formatLabel(Math.round(resolved.effRec));
  if (resolved.mode === 'meters-walk') {
    return `rec ${resolved.meters} m camminando (equiv. ${effLabel} fermo)`;
  }
  if (resolved.mode === 'meters-run') {
    return `rec ${resolved.meters} m di corsa lenta (equiv. ${effLabel} fermo)`;
  }
  return `rec ${resolved.metersWalk || 0}+${resolved.metersRun || 0} m misto (equiv. ${effLabel} fermo)`;
}
function masterSeriesRecoveryLabel(block, resolved) {
  return masterSeriesRecoveryLabelFields(block, resolved);
}
function masterSeriesDistRecoveryLabel(block, resolved) {
  return masterSeriesRecoveryLabelFields({ recActive: block.distRecActive, recDigits: block.distRecDigits }, resolved);
}

// "400" -> [400]; "200/300/400/600/400/300" -> [200,300,400,600,400,300].
// Tiene l'ordine e le ripetizioni (un 400 due volte nella piramide resta
// due voci distinte, serve a disegnare la serie così com'è) e scarta solo i
// pezzi non numerici o fuori da un range plausibile per ripetute corte.
function masterSeriesParseDistances(str) {
  return String(str || '')
    .split('/')
    .map((part) => parseInt(part.replace(/[^0-9]/g, ''), 10))
    .filter((n) => Number.isFinite(n) && n >= 50 && n <= 3000);
}

// Quante volte l'intero blocco (reps × distanze) si ripete: 1 di default,
// "count" se è un gruppo "×N" (vedi masterSeriesDefaultBlock/showGroupRepeatPrompt).
function masterSeriesGroupCount(block) {
  return block.groupRepeat && block.groupRepeat.count > 1 ? block.groupRepeat.count : 1;
}

function masterSeriesBlockVolume(block) {
  const reps = Math.max(1, parseInt(block.reps, 10) || 1);
  const distances = masterSeriesParseDistances(block.dist);
  return reps * distances.reduce((sum, d) => sum + d, 0) * masterSeriesGroupCount(block);
}

// Ripetute totali di un blocco (per il conteggio mostrato nel totale della
// serie): reps × numero di distanze × volte che il blocco si ripete.
function masterSeriesBlockRepCount(block) {
  const reps = Math.max(1, parseInt(block.reps, 10) || 1);
  return reps * masterSeriesParseDistances(block.dist).length * masterSeriesGroupCount(block);
}

// Separa un blocco "×N" nei suoi N blocchi veri e propri (per il calcolo dei
// tempi, il confronto dei risultati e il salvataggio): dal secondo in poi
// prendono una gapBefore vera con il recupero del gruppo, esattamente come
// se fossero stati aggiunti a mano uno per uno. Un blocco non raggruppato
// passa invariato. Usata ovunque i blocchi dell'editor diventano una
// sequenza "piatta" da calcolare o salvare — mai nell'editor stesso, che
// deve continuare a mostrare il blocco raggruppato come UN solo box.
function masterSeriesExpandGroupedBlocks(blocks) {
  const result = [];
  (blocks || []).forEach((block) => {
    const count = masterSeriesGroupCount(block);
    if (count <= 1) {
      result.push(block);
      return;
    }
    const group = block.groupRepeat;
    for (let i = 0; i < count; i++) {
      const copy = { ...block, groupRepeat: null };
      if (i > 0) {
        copy.id = `${block.id}-g${i + 1}`;
        copy.gapBefore = { skip: false, recDigits: group.recDigits, recActive: group.recActive };
      }
      result.push(copy);
    }
  });
  return result;
}

// Checkbox custom (icona SVG invece del bordo nativo, che su macOS/Chrome a
// 16-18px risultava un pallino poco leggibile) condivisa da "salta l'ultimo
// recupero" e dai due toggle "attivo" (recupero attivo — corsetta blanda
// invece di stare fermi, vedi RipeteCalc.effectiveRecovery). L'input reale
// resta nel DOM ma invisibile (cliccabile/accessibile via la <label> che lo
// contiene); la spunta è disegnata dallo span accanto via CSS (:checked+span).
function masterSeriesCheckboxMarkup(inputClass, blockId, checked, labelText) {
  return `
    <label class="mseries-checkbox">
      <input type="checkbox" class="${inputClass}" data-block-id="${blockId}"${checked ? ' checked' : ''} />
      <span class="mseries-checkbox-box">${MTEST_CHECK_ICON}</span>
      <span class="mseries-checkbox-label">${escapeHtml(labelText)}</span>
    </label>
  `;
}

// Riga di un esercizio del "giorno di forza": tipo, durata (secondi, o in
// alternativa metri per i tipi dove c'è una velocità stimata — salite e
// gradoni di corsa), numero di serie, e per i tipi "con dislivello" la
// discesa (solo se di corsa, vedi masterSeriesStrengthHasDescent).
// Un campo con didascalia sopra (non solo un'unità di misura accanto):
// "non ho capito cosa rappresentano gli input" era il problema, qui si
// scrive esplicitamente cosa si sta chiedendo.
function masterSeriesStrengthFieldMarkup(caption, inputHtml) {
  return `
    <div class="mseries-strength-field">
      <span class="mseries-strength-field-label">${escapeHtml(caption)}</span>
      ${inputHtml}
    </div>
  `;
}

// Didascalia del campo ripetizioni, specifica per come si conta (per gamba/
// per lato/totale) — così è chiaro cosa scrivere senza doverlo spiegare a
// parte.
function masterSeriesStrengthRepsCaption(countMode) {
  if (countMode === 'per-gamba') return 'Ripetizioni (per gamba)';
  if (countMode === 'per-lato') return 'Ripetizioni (per lato)';
  return 'Ripetizioni totali';
}

// Cambio tipo di esercizio: solo "Gradoni di corsa veloce" ha un default per
// "Distanza" diverso dal vuoto (10m, chiesto esplicitamente) — è un tratto
// corso di continuo, non a ripetizioni discrete, e senza un default si
// apriva a 0m (campo "Distanza" vuoto, quindi niente contributo al volume).
function masterSeriesExerciseTypeChanged(ex, newType) {
  ex.type = newType;
  if (newType === 'gradoni-corsa' && !ex.meters) {
    ex.meters = '10';
  }
}

function masterSeriesStrengthRowMarkup(ex) {
  const def = RipeteCalc.strengthFindDef(ex.type);
  const countMode = def ? def[4] : 'totale';
  const isTimeBased = countMode === 'secondi';
  const isGradoni = masterSeriesStrengthHasGradoniDescent(ex.type);
  const isSalita = masterSeriesStrengthIsSalita(ex.type);
  const { volume } = masterSeriesStrengthItemCalc(ex);
  const note = volume > 0 ? `≈ ${Math.round(volume)} m equivalenti` : '';
  const typeOptions = RipeteCalc.STRENGTH_EXERCISES
    .map(([key, label]) => `<option value="${key}"${ex.type === key ? ' selected' : ''}>${escapeHtml(label)}</option>`)
    .join('');

  let durationField;
  if (isTimeBased) {
    // Le 3 salite si misurano solo in distanza (non più a scelta tra
    // secondi e metri): la durata della salita si ricava da sé dalla
    // velocità stimata del tipo — vedi RipeteCalc.STRENGTH_METERS_SPEED.
    durationField = masterSeriesStrengthFieldMarkup('Distanza', `
      <div class="mseries-strength-field-input">
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-strength-meters-input" data-ex-id="${ex.id}" value="${escapeHtml(ex.meters)}" placeholder="0" aria-label="Distanza della salita, in metri" /><span>m</span>
      </div>
    `);
  } else {
    // La metà dei tipi si conta a ripetizioni, non a secondi: si scrive
    // "8 ripetizioni" invece di un tempo, il sistema lo converte da sé
    // (vedi RipeteCalc.strengthSecondsFromReps).
    durationField = masterSeriesStrengthFieldMarkup(masterSeriesStrengthRepsCaption(countMode), `
      <div class="mseries-strength-field-input">
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-strength-reps-input" data-ex-id="${ex.id}" value="${escapeHtml(ex.reps)}" placeholder="0" aria-label="${escapeHtml(masterSeriesStrengthRepsCaption(countMode))}" />
      </div>
    `);
  }
  // "×N volte" sopra tutto, come le Ripetute (vedi masterSeriesBlockRowMarkup):
  // non più "Quante serie"/"Quante salite", un campo a parte che si limitava
  // a moltiplicare senza poter dire anche il recupero tra una serie e
  // l'altra — ora lo stesso ×N che ripete l'intero esercizio (già esisteva,
  // vedi showGroupRepeatPrompt) è l'UNICO moltiplicatore, recupero incluso.
  const grouped = ex.groupRepeat && ex.groupRepeat.count > 1;
  const groupHead = `
    <div class="mseries-strength-group-head">
      <button type="button" class="mseries-strength-group-btn mseries-strength-group-btn-head${grouped ? ' mseries-strength-group-btn-active' : ''}" aria-label="Quante volte ripetere l'esercizio" title="Quante volte ripetere l'esercizio">× ${grouped ? ex.groupRepeat.count : 'N'} volte</button>
    </div>
  `;

  let descentBlock = '';
  if (isGradoni) {
    // Ci si è saliti sopra di corsa: si può anche scendere in modi diversi
    // — una delle 3 discese, o nessuna (si torna camminando, non conta).
    const descentOptions = RipeteCalc.STRENGTH_DESCENTS
      .map(([key, label]) => `<option value="${key}"${ex.descentType === key ? ' selected' : ''}>${escapeHtml(label)}</option>`)
      .join('');
    descentBlock = `
      <div class="mseries-strength-descent-row">
        ${masterSeriesStrengthFieldMarkup('Discesa', `
          <div class="mseries-strength-field-input">
            <select class="mseries-strength-descent-type-input" data-ex-id="${ex.id}" aria-label="Tipo di discesa">
              <option value=""${ex.descentType ? '' : ' selected'}>Nessuna (cammino)</option>
              ${descentOptions}
            </select>
          </div>
        `)}
        ${ex.descentType ? `
          ${masterSeriesStrengthFieldMarkup('Ripetizioni per discesa', `
            <div class="mseries-strength-field-input">
              <input type="text" inputmode="numeric" autocomplete="off" class="mseries-strength-descent-reps-input" data-ex-id="${ex.id}" value="${escapeHtml(ex.descentReps)}" placeholder="0" aria-label="Ripetizioni per discesa" />
            </div>
          `)}
          <p class="mseries-strength-descent-hint">Quante ripetizioni per OGNI discesa, non quante discese: le discese sono già tante quante le salite qui sopra (${grouped ? ex.groupRepeat.count : 1}, vedi "× volte" in cima).</p>
        ` : ''}
      </div>
    `;
  } else if (isSalita) {
    descentBlock = `
      <div class="mseries-strength-descent-row">
        <label class="mseries-checkbox mseries-strength-descent-label">
          <input type="checkbox" class="mseries-strength-descent-run-input" data-ex-id="${ex.id}"${ex.descentRun ? ' checked' : ''} />
          <span class="mseries-checkbox-box">${MTEST_CHECK_ICON}</span>
          <span class="mseries-checkbox-label">Ritorno correndo</span>
        </label>
        <p class="mseries-strength-descent-hint">Spunta solo se il ritorno dalla salita lo fai in corsa blanda. Se torni camminando, è considerato recupero da fermo.</p>
        ${ex.descentRun ? masterSeriesStrengthFieldMarkup('Passo di ritorno', `
          <div class="mseries-strength-field-input">
            <input type="text" inputmode="numeric" autocomplete="off" class="mseries-strength-descent-pace-input" data-ex-id="${ex.id}" data-digits="${ex.descentPaceDigits}" value="${escapeHtml(seriesFormatRecMask(ex.descentPaceDigits))}" placeholder="5′30″" aria-label="Passo di ritorno al km" /><span>/km</span>
          </div>
          <p class="mseries-strength-descent-pace-note">${escapeHtml(masterSeriesStrengthReturnPaceNote(ex))}</p>
        `) : ''}
      </div>
    `;
  }

  return `
    <div class="mseries-strength-row" data-ex-id="${ex.id}">
      ${groupHead}
      <div class="mseries-strength-row-head">
        <select class="mseries-strength-type-input" data-ex-id="${ex.id}" aria-label="Tipo di esercizio">${typeOptions}</select>
        <button type="button" class="mseries-strength-del-btn" data-ex-id="${ex.id}" aria-label="Rimuovi esercizio">${MTEST_DEL_ICON}</button>
      </div>
      <div class="mseries-strength-fields">
        ${durationField}
      </div>
      ${descentBlock}
      <div class="mseries-strength-ex-note"${note ? '' : ' hidden'}>${escapeHtml(note)}</div>
      ${masterSeriesGroupRecapMarkup(ex.groupRepeat)}
      ${masterSeriesDragCopyFooterMarkup(false)}
    </div>
  `;
}

// Checkbox "giorno di forza" + elenco esercizi, PRIMA dei blocchi di
// ripetute (cambia il passo con cui vengono calcolate, è giusto vederlo
// per primo) — stato di sessione (masterSeriesDefaultStrength), non di un
// singolo blocco.
// Una riga di "giorno di forza" qualunque sia il tipo: un esercizio (salite,
// gradoni, balzi) o un blocco di corsa vero e proprio, inserito perché tra
// una serie e l'altra di forza può esserci una ripetuta in piano — riusa
// pari pari il blocco normale (stesso editor, stesso recupero anche in
// metri), solo avvolto in un contenitore con la sua etichetta.
function masterSeriesStrengthItemMarkup(item, vam) {
  if (item.kind === 'repeat') {
    return `
      <div class="mseries-strength-repeat" data-ex-id="${item.id}">
        <div class="mseries-strength-repeat-label">Blocco di corsa</div>
        ${masterSeriesBlockRowMarkup(item, 1, vam, true)}
      </div>
    `;
  }
  if (item.kind === 'rest') {
    return masterSeriesRestMarkup(item);
  }
  return masterSeriesStrengthRowMarkup(item);
}

// Pulsante "copia" in basso a dx di ogni box del giorno di forza (esercizio
// o blocco di corsa) — vedi masterSeriesStrengthClipboard.
// Pulsanti "copia" + "tieni premuto per riordinare", in basso a destra di
// OGNI box trascinabile (esercizio di forza, blocco di corsa, blocco di
// ripetute) — niente id da passare: il click handler risale da sé al box
// giusto con closest(STRENGTH_DRAG_UNIT_SELECTOR), esattamente come fa il
// drag stesso.
// "groupRepeat" (se passato, anche null va bene) aggiunge il pulsante "×N"
// per ripetere l'intero box in blocco (vedi showGroupRepeatPrompt) — solo
// per blocchi di ripetute, blocchi di corsa ed esercizi di forza; i blocchi
// di riposo non lo mostrano (chiamata senza secondo argomento).
function masterSeriesDragCopyFooterMarkup(showGroupBtn = false, groupRepeat = null) {
  const grouped = groupRepeat && groupRepeat.count > 1;
  const groupBtn = showGroupBtn
    ? `<button type="button" class="mseries-strength-group-btn${grouped ? ' mseries-strength-group-btn-active' : ''}" aria-label="Ripeti il blocco" title="Ripeti il blocco">${grouped ? `×${groupRepeat.count}` : '×N'}</button>`
    : '';
  return `
    <div class="mseries-strength-row-footer">
      ${groupBtn}
      <button type="button" class="mseries-strength-copy-btn" aria-label="Copia" title="Copia">${MTEST_COPY_ICON}</button>
      <button type="button" class="mseries-strength-drag-handle" aria-label="Tieni premuto per riordinare" title="Tieni premuto per riordinare">${MTEST_DRAG_ICON}</button>
    </div>
  `;
}

// Le due righe di riepilogo del giorno di forza (volume equivalente + carico
// eccentrico) — usate sia nell'editor (masterSeriesStrengthMarkup) sia nei
// risultati dopo "Calcola serie" (masterSeriesBuilderMarkup/milSeriesResultsMarkup),
// così il giorno di forza non sparisce dalla vista una volta calcolata la
// serie. Sempre presenti nel markup dell'editor (anche a 0, solo nascosti):
// chi digita ripetizioni/secondi aggiorna questi due testi a mano, vedi
// masterSeriesUpdateStrengthTotals — se comparissero solo quando >0 non ci
// sarebbe nulla da trovare/aggiornare finché non arriva il prossimo render
// completo (select/checkbox), e nel frattempo resterebbero indietro.
function masterSeriesStrengthSummaryLines(strength) {
  const totals = masterSeriesStrengthTotals(strength);
  const volumeLine = `<div class="mseries-strength-total"${totals.volume > 0 ? '' : ' hidden'}>Giorno di forza: +${(totals.volume / 1000).toFixed(2).replace('.', ',')} km aggiunti al volume delle ripetute.</div>`;
  // Il carico eccentrico non tocca il volume (vedi sopra): avvisa quanto la
  // seduta "scarica" sui due giorni successivi, non quanto costa oggi —
  // una discesa può pesare pochissimo in volume e moltissimo qui.
  const eccentricLine = `<div class="mseries-strength-eccentric"${totals.eccentrico > 0 ? '' : ' hidden'}>Carico eccentrico: ${Math.round(totals.eccentrico)} (${escapeHtml(RipeteCalc.strengthEccentricoLabel(totals.eccentrico))}).</div>`;
  return { totals, volumeLine, eccentricLine };
}

// Somma dei soli "blocchi di corsa" (kind:'repeat') del giorno di forza —
// per la riga di totale dopo l'ultimo di loro, non il volume equivalente
// dell'intero giorno di forza (quello è masterSeriesStrengthSummaryLines).
function masterSeriesStrengthCorsaTotalMeters(strength) {
  return strength.items
    .filter((item) => item.kind === 'repeat')
    .reduce((sum, item) => sum + masterSeriesBlockVolume(item), 0);
}

function masterSeriesStrengthCorsaTotalMarkup(meters) {
  return `<div class="mseries-strength-corsa-total">Totale blocchi di corsa: ${(meters / 1000).toFixed(2).replace('.', ',')} km</div>`;
}

// Aggiornata mentre si digita in un blocco di corsa (vedi i listener su
// reps/dist): la riga del totale vive solo quando ci sono almeno 2 blocchi
// di corsa, quindi può non esserci affatto — niente da fare in quel caso.
function masterSeriesUpdateStrengthCorsaTotal(inputEl, strength) {
  const container = inputEl.closest('.mseries-strength-body');
  const totalEl = container && container.querySelector('.mseries-strength-corsa-total');
  if (!totalEl) {
    return;
  }
  const meters = masterSeriesStrengthCorsaTotalMeters(strength);
  totalEl.textContent = `Totale blocchi di corsa: ${(meters / 1000).toFixed(2).replace('.', ',')} km`;
}

function masterSeriesStrengthMarkup(strength, vam = null) {
  if (!strength.enabled) {
    return '';
  }
  const { volumeLine, eccentricLine } = masterSeriesStrengthSummaryLines(strength);
  // Dopo l'ULTIMO blocco di corsa (non dopo l'ultimo oggetto in assoluto,
  // che potrebbe essere un esercizio) il totale di tutti i blocchi di
  // corsa insieme — solo se ce n'è più di uno, con uno solo il totale per
  // blocco già mostrato sopra è la stessa cosa.
  const repeatIndexes = strength.items.reduce((acc, item, i) => {
    if (item.kind === 'repeat') acc.push(i);
    return acc;
  }, []);
  const lastRepeatIndex = repeatIndexes.length > 1 ? repeatIndexes[repeatIndexes.length - 1] : -1;
  const corsaTotalMeters = masterSeriesStrengthCorsaTotalMeters(strength);
  const itemsMarkup = strength.items.map((item, i) => {
    const itemHtml = masterSeriesStrengthItemMarkup(item, vam);
    return i === lastRepeatIndex ? `${itemHtml}${masterSeriesStrengthCorsaTotalMarkup(corsaTotalMeters)}` : itemHtml;
  }).join('');
  return `
    <div class="mseries-strength">
      <div class="mseries-strength-body">
        <p class="mseries-strength-intro">Si somma come volume equivalente a quello delle ripetute qui sotto: cambia il passo con cui vengono calcolate, non il loro volume "vero" mostrato una volta calcolate.</p>
        ${itemsMarkup}
        <div class="mseries-strength-add-row">
          <button type="button" class="mseries-strength-add-btn">${MTEST_PLUS_ICON} Aggiungi esercizio</button>
          <button type="button" class="mseries-strength-add-repeat-btn">${MTEST_PLUS_ICON} Aggiungi blocco di corsa</button>
          <button type="button" class="mseries-strength-add-rest-btn">${MTEST_PLUS_ICON} Aggiungi riposo</button>
          ${masterSeriesStrengthClipboard ? `<button type="button" class="mseries-strength-paste-btn">${MTEST_COPY_ICON} Incolla</button>` : ''}
        </div>
        ${volumeLine}
        ${eccentricLine}
      </div>
    </div>
  `;
}

// Testo del tempo calcolato sotto i campi "metri": sempre passo usato +
// tempo di recupero grezzo + equivalente da fermo, l'informazione che
// manca all'allenatore quando scrive "rec. 200 m" sulla scheda (vedi
// masterSeriesResolveRecovery). Quando vam è null (simulatore di gruppo
// dei militari, dove ogni atleta ha il proprio passo) resta solo la nota
// che il tempo varia per atleta — vedi i risultati per quello.
function masterSeriesRecMetersNote(block, vam) {
  const resolved = masterSeriesResolveRecovery(block, vam);
  if (!vam && block.recMode !== 'meters-walk') {
    return 'il tempo di recupero varia per atleta: si vede nei risultati, per ciascuno';
  }
  if (!resolved) {
    return 'inserisci i metri per vedere il tempo di recupero stimato';
  }
  const effLabel = RipeteCalc.formatLabel(Math.round(resolved.effRec));
  if (resolved.mode === 'meters-walk') {
    return `tempo di recupero stimato: ${effLabel}`;
  }
  const paceLabel = resolved.pace ? `${MezzofondoCalc.formatPace(resolved.pace)}/km` : '--';
  const rawLabel = RipeteCalc.formatLabel(Math.round(resolved.rawSeconds || 0));
  return `passo ${paceLabel}${resolved.overridden ? ' (scritto a mano)' : ' (stimato)'} · ${rawLabel} di corsa, equivalente a ${effLabel} fermo`;
}

// Stessa nota di masterSeriesRecMetersNote, per il recupero tra le distanze
// della piramide (distRec*) invece che tra le ripetute.
function masterSeriesDistRecMetersNote(block, vam) {
  const resolved = masterSeriesResolveDistRecovery(block, vam);
  if (!vam && block.distRecMode !== 'meters-walk') {
    return 'il tempo di recupero varia per atleta: si vede nei risultati, per ciascuno';
  }
  if (!resolved) {
    return 'inserisci i metri per vedere il tempo di recupero stimato';
  }
  const effLabel = RipeteCalc.formatLabel(Math.round(resolved.effRec));
  if (resolved.mode === 'meters-walk') {
    return `tempo di recupero stimato: ${effLabel}`;
  }
  const paceLabel = resolved.pace ? `${MezzofondoCalc.formatPace(resolved.pace)}/km` : '--';
  const rawLabel = RipeteCalc.formatLabel(Math.round(resolved.rawSeconds || 0));
  return `passo ${paceLabel}${resolved.overridden ? ' (scritto a mano)' : ' (stimato)'} · ${rawLabel} di corsa, equivalente a ${effLabel} fermo`;
}

// Stessa markup di masterSeriesRecMetersRowMarkup, per il recupero tra le
// distanze della piramide — classi CSS proprie (mseries-dist-rec-*), così i
// listener delegati possono distinguerle da quelle del recupero tra le
// ripetute e scrivere sui campi distRec* invece di rec*.
function masterSeriesDistRecMetersRowMarkup(block, vam) {
  const mode = block.distRecMode;
  if (mode !== 'meters-run' && mode !== 'meters-walk' && mode !== 'meters-mixed') {
    return '';
  }
  const note = masterSeriesDistRecMetersNote(block, vam);
  const metersFields = mode === 'meters-mixed'
    ? `
      <div class="mseries-rec-meters-field">
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-dist-rec-meters-walk-input" data-block-id="${block.id}" value="${escapeHtml(block.distRecMetersWalk)}" placeholder="0" aria-label="Metri camminati tra le distanze" /><span>m camminati</span>
      </div>
      <div class="mseries-rec-meters-field">
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-dist-rec-meters-run-input" data-block-id="${block.id}" value="${escapeHtml(block.distRecMetersRun)}" placeholder="0" aria-label="Metri di corsa lenta tra le distanze" /><span>m di corsa</span>
      </div>
    `
    : `
      <div class="mseries-rec-meters-field">
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-dist-rec-meters-input" data-block-id="${block.id}" value="${escapeHtml(block.distRecMeters)}" placeholder="0" aria-label="Metri di recupero tra le distanze" /><span>m${mode === 'meters-walk' ? ' camminati' : ' di corsa lenta'}</span>
      </div>
    `;
  const paceRow = mode === 'meters-walk' ? '' : `
    <div class="mseries-rec-pace-row">
      <span class="mseries-rec-pace-label">passo di recupero</span>
      <input type="text" inputmode="numeric" autocomplete="off" class="mseries-dist-rec-pace-input" data-block-id="${block.id}" data-digits="${block.distRecPaceOverride}" value="${escapeHtml(seriesFormatRecMask(block.distRecPaceOverride))}" placeholder="stimato" aria-label="Passo di recupero scritto a mano" />
    </div>
  `;
  return `
    <div class="mseries-rec-meters-row">${metersFields}</div>
    ${paceRow}
    <div class="mseries-rec-meters-note">${escapeHtml(note)}</div>
  `;
}

// Righe aggiuntive quando il recupero è in metri (non 'time'): i campi dei
// metri (uno o due, a seconda della modalità), il passo di recupero
// (editabile, vuoto = stima automatica) e la nota col tempo calcolato.
function masterSeriesRecMetersRowMarkup(block, vam) {
  const mode = block.recMode;
  if (mode !== 'meters-run' && mode !== 'meters-walk' && mode !== 'meters-mixed') {
    return '';
  }
  const note = masterSeriesRecMetersNote(block, vam);
  const metersFields = mode === 'meters-mixed'
    ? `
      <div class="mseries-rec-meters-field">
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-rec-meters-walk-input" data-block-id="${block.id}" value="${escapeHtml(block.recMetersWalk)}" placeholder="0" aria-label="Metri camminati" /><span>m camminati</span>
      </div>
      <div class="mseries-rec-meters-field">
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-rec-meters-run-input" data-block-id="${block.id}" value="${escapeHtml(block.recMetersRun)}" placeholder="0" aria-label="Metri di corsa lenta" /><span>m di corsa</span>
      </div>
    `
    : `
      <div class="mseries-rec-meters-field">
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-rec-meters-input" data-block-id="${block.id}" value="${escapeHtml(block.recMeters)}" placeholder="0" aria-label="Metri di recupero" /><span>m${mode === 'meters-walk' ? ' camminati' : ' di corsa lenta'}</span>
      </div>
    `;
  const paceRow = mode === 'meters-walk' ? '' : `
    <div class="mseries-rec-pace-row">
      <span class="mseries-rec-pace-label">passo di recupero</span>
      <input type="text" inputmode="numeric" autocomplete="off" class="mseries-rec-pace-input" data-block-id="${block.id}" data-digits="${block.recPaceOverride}" value="${escapeHtml(seriesFormatRecMask(block.recPaceOverride))}" placeholder="stimato" aria-label="Passo di recupero scritto a mano" />
    </div>
  `;
  return `
    <div class="mseries-rec-meters-row">${metersFields}</div>
    ${paceRow}
    <div class="mseries-rec-meters-note">${escapeHtml(note)}</div>
  `;
}

// canDelete: il primo blocco (index 0) normalmente non si può cancellare
// (ce ne vuole sempre almeno uno) — tranne quando è attivo il giorno di
// forza, dove può bastare la sola forza senza nessuna ripetuta vera e
// propria, quindi diventa cancellabile anche lui (vedi i due punti di
// chiamata su state.blocks, che passano state.strength.enabled).
function masterSeriesBlockRowMarkup(block, index, vam = null, canDelete = index !== 0) {
  const mode = block.recMode || 'time';
  const distMode = block.distRecMode || 'time';
  // Con una sola ripetuta (es. "1x200/300/400") non c'è nessun "tra una
  // ripetuta e l'altra" a cui applicare un recupero: la sezione "tra le
  // ripetute" si nasconde, senza perdere il valore già scritto (torna
  // visibile se le ripetute tornano a essere più di una) — vedi il listener
  // su .mseries-reps-input per l'aggiornamento dal vivo.
  const singleRep = parseInt(block.reps, 10) === 1;
  // "Tra le serie" invece dipende dalle distanze: con una sola distanza
  // (es. "400") non c'è nessuna transizione a cui applicare un recupero, ma
  // con una piramide ("300/400/600") serve anche se le ripetute sono 1 —
  // vedi il listener su .mseries-dist-input per l'aggiornamento dal vivo.
  const singleDist = masterSeriesParseDistances(block.dist).length <= 1;
  // "×N" (ripeti l'intero blocco, vedi showGroupRepeatPrompt) sopra tutto,
  // come i gruppi "N volte" di Garmin Connect — non più una pillola in
  // fondo al box, dopo il volume: era facile non notarla lì.
  const grouped = block.groupRepeat && block.groupRepeat.count > 1;
  const groupHead = `
    <div class="mseries-strength-group-head">
      <button type="button" class="mseries-strength-group-btn mseries-strength-group-btn-head${grouped ? ' mseries-strength-group-btn-active' : ''}" data-block-id="${block.id}" aria-label="Ripeti il blocco" title="Ripeti il blocco">× ${grouped ? block.groupRepeat.count : 'N'} volte</button>
    </div>
    ${masterSeriesGroupRecapMarkup(block.groupRepeat)}
  `;
  return `
    <div class="mseries-block" data-block-id="${block.id}">
      ${groupHead}
      <div class="mseries-block-row">
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-reps-input" data-block-id="${block.id}" value="${escapeHtml(block.reps)}" placeholder="N" aria-label="Numero ripetute" />
        <span class="mseries-x">×</span>
        <div class="mseries-dist-wrap">
          <input type="text" inputmode="numeric" autocomplete="off" class="mseries-dist-input" data-block-id="${block.id}" value="${escapeHtml(block.dist)}" placeholder="es. 400" aria-label="Distanze" />
          <button type="button" class="mseries-dist-slash-btn" data-block-id="${block.id}" aria-label="Inserisci /">/</button>
        </div>
        <button type="button" class="mseries-del-block-btn" data-block-id="${block.id}" aria-label="Rimuovi blocco"${canDelete ? '' : ' disabled'}>${MTEST_DEL_ICON}</button>
      </div>
      <div class="mseries-block-rec-section"${singleRep ? ' hidden' : ''}>
        <span class="mseries-rec-section-label">Recupero tra le ripetute</span>
        <div class="mseries-rec-mode-row">
          <select class="mseries-rec-mode-input" data-block-id="${block.id}" aria-label="Tipo di recupero tra le ripetute">
            <option value="time"${mode === 'time' ? ' selected' : ''}>Tempo</option>
            <option value="meters-run"${mode === 'meters-run' ? ' selected' : ''}>Metri, di corsa lenta</option>
            <option value="meters-walk"${mode === 'meters-walk' ? ' selected' : ''}>Metri, camminando</option>
            <option value="meters-mixed"${mode === 'meters-mixed' ? ' selected' : ''}>Metri, misto (camminata + corsa)</option>
          </select>
        </div>
        ${mode === 'time' ? `
        <div class="mseries-block-rec-row">
          <input type="text" inputmode="numeric" autocomplete="off" class="mseries-rec-input" data-block-id="${block.id}" data-digits="${block.recDigits}" value="${escapeHtml(seriesFormatRecMask(block.recDigits))}" placeholder="1′30″" aria-label="Recupero tra le ripetute" />
          ${masterSeriesCheckboxMarkup('mseries-rec-active-input', block.id, block.recActive, 'attivo')}
        </div>
        ` : masterSeriesRecMetersRowMarkup(block, vam)}
      </div>
      <div class="mseries-block-dist-rec-section"${singleDist ? ' hidden' : ''}>
        <span class="mseries-rec-section-label">Recupero tra le serie</span>
        <div class="mseries-rec-mode-row">
          <select class="mseries-dist-rec-mode-input" data-block-id="${block.id}" aria-label="Tipo di recupero tra le serie">
            <option value="time"${distMode === 'time' ? ' selected' : ''}>Tempo</option>
            <option value="meters-run"${distMode === 'meters-run' ? ' selected' : ''}>Metri, di corsa lenta</option>
            <option value="meters-walk"${distMode === 'meters-walk' ? ' selected' : ''}>Metri, camminando</option>
            <option value="meters-mixed"${distMode === 'meters-mixed' ? ' selected' : ''}>Metri, misto (camminata + corsa)</option>
          </select>
        </div>
        ${distMode === 'time' ? `
        <div class="mseries-block-rec-row">
          <input type="text" inputmode="numeric" autocomplete="off" class="mseries-dist-rec-input" data-block-id="${block.id}" data-digits="${block.distRecDigits}" value="${escapeHtml(seriesFormatRecMask(block.distRecDigits))}" placeholder="1′30″" aria-label="Recupero tra le serie" />
          ${masterSeriesCheckboxMarkup('mseries-dist-rec-active-input', block.id, block.distRecActive, 'attivo')}
        </div>
        ` : masterSeriesDistRecMetersRowMarkup(block, vam)}
      </div>
      ${masterSeriesBlockVolumeNoteMarkup(block)}
    </div>
  `;
}

// Volume di QUESTO blocco (ripetizioni × distanze), sotto il recupero —
// aggiornato a mano mentre si digita ripetizioni/distanze (vedi
// masterSeriesUpdateBlockVolumeNote), così si vede subito quanto "pesa"
// il blocco senza dover prima calcolare la serie.
function masterSeriesBlockVolumeNoteText(block) {
  const meters = masterSeriesBlockVolume(block);
  return meters > 0 ? `Volume: ${(meters / 1000).toFixed(2).replace('.', ',')} km` : '';
}

// Volume + copia/riordina sulla STESSA riga (invece di uno sotto l'altro):
// il box resta più basso, e l'icona di riordino non è mai lontana dal resto
// del blocco.
function masterSeriesBlockVolumeNoteMarkup(block) {
  const note = masterSeriesBlockVolumeNoteText(block);
  return `
    <div class="mseries-block-volume-row">
      <div class="mseries-block-volume-note"${note ? '' : ' hidden'}>${escapeHtml(note)}</div>
      ${masterSeriesDragCopyFooterMarkup(false)}
    </div>
  `;
}

function masterSeriesUpdateBlockVolumeNote(inputEl, block) {
  const noteEl = inputEl.closest('.mseries-block').querySelector('.mseries-block-volume-note');
  if (!noteEl) {
    return;
  }
  const note = masterSeriesBlockVolumeNoteText(block);
  noteEl.textContent = note;
  noteEl.hidden = !note;
}

// Nasconde/mostra le due sezioni di recupero di un blocco mentre si digita il
// numero di ripetute o le distanze — vedi masterSeriesBlockRowMarkup per il
// perché (con una sola ripetuta il recupero "tra le ripetute" non ha niente a
// cui applicarsi, con una sola distanza quello "tra le serie" idem; i valori
// già scritti restano comunque salvati, pronti a ricomparire). Aggiorna
// entrambe le sezioni insieme, qualunque sia l'input che ha scatenato la
// chiamata: più semplice che distinguere quale sezione serve davvero, e non
// costa nulla farlo comunque.
function masterSeriesUpdateRecSectionVisibility(inputEl, block) {
  const blockEl = inputEl.closest('.mseries-block');
  if (!blockEl) {
    return;
  }
  const recSection = blockEl.querySelector('.mseries-block-rec-section');
  if (recSection) {
    recSection.hidden = parseInt(block.reps, 10) === 1;
  }
  const distRecSection = blockEl.querySelector('.mseries-block-dist-rec-section');
  if (distRecSection) {
    distRecSection.hidden = masterSeriesParseDistances(block.dist).length <= 1;
  }
}

// Soglie del recupero tra i blocchi che riducono il volume usato nel calcolo
// del passo (vedi masterSeriesBuilderMarkup): sotto i 4' la pausa è normale
// e non tocca il volume; da 4' a meno di 8' vale una pausa "lunga" (-1 km);
// da 8' in su una pausa "molto lunga" (-2 km) — non cumulativo, il valore più
// alto sostituisce quello più basso. Le soglie si applicano al recupero
// EFFETTIVO (RipeteCalc.effectiveRecovery): se è attivo, 9' di corsetta
// blanda valgono come una pausa passiva più corta, e possono restare sotto
// una soglia che con un recupero passivo scatterebbe — visto che adjVol (la
// correzione esistente, non toccata) ha una pendenza dolce, l'attraversare o
// no una soglia va "amplificato" qui sulla deduzione perché si veda sul
// tempo finale (vedi conversazione: con -0,5/-1 km un salto di soglia intera
// spostava il target di ~1"; raddoppiato a -1/-2 km diventa ~2-3").
const MSERIES_GAP_MED_THRESHOLD = 240; // 4'
const MSERIES_GAP_LONG_THRESHOLD = 480; // 8'
const MSERIES_GAP_MED_DEDUCTION = 1; // km
const MSERIES_GAP_LONG_DEDUCTION = 2; // km

function masterSeriesGapDeductionKm(gap) {
  const rec = seriesParseRecSeconds(gap.recDigits);
  if (!rec) return 0;
  const effRec = RipeteCalc.effectiveRecovery(rec, gap.recActive);
  if (effRec < MSERIES_GAP_MED_THRESHOLD) return 0;
  if (effRec < MSERIES_GAP_LONG_THRESHOLD) return MSERIES_GAP_MED_DEDUCTION;
  return MSERIES_GAP_LONG_DEDUCTION;
}

// Somma le detrazioni di TUTTI i blocchi di riposo (sia tra i blocchi di
// corsa sia dentro il giorno di forza) — stessa logica/soglie di
// masterSeriesGapDeductionKm, i dati hanno la stessa forma (recDigits/
// recActive direttamente sul blocco, non dentro un gapBefore).
function masterSeriesRestDeductionKm(blocks, strengthItems) {
  const fromBlocks = (blocks || []).filter((b) => b.kind === 'rest').reduce((sum, b) => sum + masterSeriesGapDeductionKm(b), 0);
  const fromStrength = (strengthItems || []).filter((it) => it.kind === 'rest').reduce((sum, it) => sum + masterSeriesGapDeductionKm(it), 0);
  return fromBlocks + fromStrength;
}

// Frase sotto l'input "recupero tra i blocchi" che spiega quale delle tre
// soglie sopra si applica, così non serve ricordarle a memoria. Se il
// recupero è attivo mostra anche l'equivalente passivo usato per la soglia.
function masterSeriesGapNote(gap) {
  const rec = seriesParseRecSeconds(gap.recDigits);
  if (!rec) return '';
  const label = seriesFormatRecMask(gap.recDigits);
  const deduction = masterSeriesGapDeductionKm(gap);
  const activeNote = gap.recActive
    ? ` (corsa lenta, equivalente a ${RipeteCalc.formatLabel(Math.round(RipeteCalc.effectiveRecovery(rec, true)))} fermo)`
    : '';
  if (deduction === 0) return `rec ${label} tra i blocchi${activeNote}: conta per intero nel volume totale.`;
  const kmLabel = `${String(deduction).replace('.', ',')} km`;
  return `rec ${label} tra i blocchi${activeNote}: abbastanza per far togliere ${kmLabel} dal volume totale.`;
}

// Separatore tra un blocco e il successivo: checkbox "salta l'ultimo
// recupero" (puramente descrittiva, per ricordare che non c'è pausa dopo
// l'ultima ripetuta del blocco precedente — non tocca il calcolo) + input
// del recupero tra i blocchi, sempre visibile (il recupero tra i blocchi ha
// un ruolo indipendente dal recupero interno del blocco, anche quando
// l'ultimo recupero è saltato) con la nota della soglia applicata. Stesso
// modello dei "rest step" di Garmin Connect tra un passo e l'altro.
// I dati vivono su block.gapBefore (il blocco che segue la pausa).
function masterSeriesGapMarkup(block) {
  const gap = block.gapBefore;
  const note = masterSeriesGapNote(gap);
  return `
    <div class="mseries-gap" data-block-id="${block.id}">
      ${masterSeriesCheckboxMarkup('mseries-gap-skip-input', block.id, gap.skip, "Salta l'ultimo recupero")}
      <div class="mseries-gap-rec-row">
        <span class="mseries-gap-rec-label">recupero tra i blocchi</span>
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-gap-rec-input" data-block-id="${block.id}" data-digits="${gap.recDigits}" value="${escapeHtml(seriesFormatRecMask(gap.recDigits))}" placeholder="3′00″" aria-label="Recupero tra i blocchi" />
        ${masterSeriesCheckboxMarkup('mseries-gap-rec-active-input', block.id, gap.recActive, 'attivo')}
      </div>
      <div class="mseries-gap-note"${note ? '' : ' hidden'}>${escapeHtml(note)}</div>
    </div>
  `;
}

// Stesso testo di masterSeriesGapNote ma per un blocco di riposo a sé
// stante (non più "tra i blocchi" di un blocco che segue, è la pausa
// stessa) — riusa masterSeriesGapDeductionKm perché la forma dei dati
// (recDigits/recActive) è identica a quella di un gapBefore.
function masterSeriesRestNote(rest) {
  const rec = seriesParseRecSeconds(rest.recDigits);
  if (!rec) {
    return '';
  }
  const label = seriesFormatRecMask(rest.recDigits);
  const deduction = masterSeriesGapDeductionKm(rest);
  const activeNote = rest.recActive
    ? ` (corsa lenta, equivalente a ${RipeteCalc.formatLabel(Math.round(RipeteCalc.effectiveRecovery(rec, true)))} fermo)`
    : '';
  if (deduction === 0) {
    return `Riposo di ${label}${activeNote}: non abbastanza lungo da incidere sul volume totale.`;
  }
  const kmLabel = `${String(deduction).replace('.', ',')} km`;
  return `Riposo di ${label}${activeNote}: toglie ${kmLabel} dal volume usato per il passo.`;
}

// Resoconto del gruppo "×N" (vedi showGroupRepeatPrompt): prima si leggeva
// solo "×3" sul pulsante, senza sapere quanto recupero c'è tra una
// ripetizione e l'altra finché non si riapriva il popup — qui lo stesso
// testo in chiaro, sempre visibile sul blocco.
function masterSeriesGroupRecapText(groupRepeat) {
  if (!groupRepeat || !(groupRepeat.count > 1)) {
    return '';
  }
  const rec = seriesParseRecSeconds(groupRepeat.recDigits);
  const recLabel = rec ? seriesFormatRecMask(groupRepeat.recDigits) : 'da impostare';
  const activeNote = rec && groupRepeat.recActive ? ' (attivo)' : '';
  const skipNote = groupRepeat.skipLast ? ' · salta il recupero dopo l\'ultima' : '';
  return `× ${groupRepeat.count} — recupero tra le ripetizioni ${recLabel}${activeNote}${skipNote}`;
}

function masterSeriesGroupRecapMarkup(groupRepeat) {
  const text = masterSeriesGroupRecapText(groupRepeat);
  return `<div class="mseries-group-recap"${text ? '' : ' hidden'}>${escapeHtml(text)}</div>`;
}

// Box del blocco di riposo: solo durata + "attivo" (corsa blanda invece di
// stare fermi, stesso significato del gapBefore) — niente distanze/recupero
// interno, non è un blocco di ripetute. Stessa unità trascinabile/copiabile
// degli altri box (STRENGTH_DRAG_UNIT_SELECTOR), sia tra i blocchi di corsa
// sia dentro il giorno di forza.
function masterSeriesRestMarkup(rest) {
  const note = masterSeriesRestNote(rest);
  return `
    <div class="mseries-rest-block mseries-block-unit" data-block-id="${rest.id}">
      <div class="mseries-rest-head">
        <span class="mseries-rest-label">Riposo</span>
        <button type="button" class="mseries-del-block-btn" data-block-id="${rest.id}" aria-label="Elimina blocco di riposo">${MTEST_DEL_ICON}</button>
      </div>
      <div class="mseries-gap-rec-row">
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-rest-rec-input" data-block-id="${rest.id}" data-digits="${rest.recDigits}" value="${escapeHtml(seriesFormatRecMask(rest.recDigits))}" placeholder="10′00″" aria-label="Durata del riposo" />
        ${masterSeriesCheckboxMarkup('mseries-rest-rec-active-input', rest.id, rest.recActive, 'attivo')}
        ${masterSeriesDragCopyFooterMarkup()}
      </div>
      <div class="mseries-rest-note"${note ? '' : ' hidden'}>${escapeHtml(note)}</div>
    </div>
  `;
}

// Box del blocco fartlek: tutto testo libero (nessun calcolo, scelta
// esplicita — vedi la conversazione), solo per ricordare la struttura
// dell'allenamento nel riepilogo e nello storico. Niente titolo "Fartlek" qui
// dentro: lo dice già il pulsante di modalità attivo sopra (vedi
// masterSeriesModeMarkup), ripeterlo era ridondante.
function masterSeriesFartlekMarkup(item) {
  return `
    <div class="mseries-fartlek-block" data-block-id="${item.id}">
      <div class="field-row">
        <div class="field-group">
          <label>Forte</label>
          <input type="text" autocomplete="off" class="mseries-fartlek-hard-input" data-block-id="${item.id}" value="${escapeHtml(item.hard)}" placeholder="es. 200m o 1′" />
        </div>
        <div class="field-group">
          <label>Piano</label>
          <input type="text" autocomplete="off" class="mseries-fartlek-easy-input" data-block-id="${item.id}" value="${escapeHtml(item.easy)}" placeholder="es. 200m o 1′" />
        </div>
      </div>
      <div class="field-group">
        <label>Ripetizioni</label>
        <input type="text" inputmode="numeric" autocomplete="off" class="mseries-fartlek-reps-input" data-block-id="${item.id}" value="${escapeHtml(item.reps)}" placeholder="es. 8" />
      </div>
      ${masterSeriesDragCopyFooterMarkup()}
    </div>
  `;
}

// Box del blocco curve: giri + quale tratto si corre veloce — stesso
// principio del fartlek, descrittivo. Niente titolo "Curve" qui dentro, per
// lo stesso motivo di masterSeriesFartlekMarkup.
function masterSeriesCurveMarkup(item) {
  return `
    <div class="mseries-curve-block" data-block-id="${item.id}">
      <div class="field-row">
        <div class="field-group">
          <label>Giri</label>
          <input type="text" inputmode="numeric" autocomplete="off" class="mseries-curve-laps-input" data-block-id="${item.id}" value="${escapeHtml(item.laps)}" placeholder="es. 6" />
        </div>
        <div class="field-group">
          <label>Veloce su</label>
          <select class="mseries-curve-fast-input" data-block-id="${item.id}">
            <option value="curve"${item.fastPart === 'curve' ? ' selected' : ''}>Curve</option>
            <option value="retti"${item.fastPart === 'retti' ? ' selected' : ''}>Rettilinei</option>
          </select>
        </div>
      </div>
      ${masterSeriesDragCopyFooterMarkup()}
    </div>
  `;
}

// Un blocco di ripetute insieme al suo "recupero tra i blocchi" (se mostrato,
// solo dal secondo blocco in poi): un'unica unità trascinabile, così
// riordinando i blocchi il recupero segue quello a cui appartiene, invece
// di restare un elemento separato nell'elenco — vedi STRENGTH_DRAG_UNIT_SELECTOR.
function masterSeriesBlockUnitMarkup(block, index, vam, canDelete) {
  if (block.kind === 'rest') {
    return masterSeriesRestMarkup(block);
  }
  if (block.kind === 'fartlek') {
    return `
      <div class="mseries-block-unit" data-block-id="${block.id}">
        ${index > 0 ? masterSeriesGapMarkup(block) : ''}
        ${masterSeriesFartlekMarkup(block)}
      </div>
    `;
  }
  if (block.kind === 'curve') {
    return `
      <div class="mseries-block-unit" data-block-id="${block.id}">
        ${index > 0 ? masterSeriesGapMarkup(block) : ''}
        ${masterSeriesCurveMarkup(block)}
      </div>
    `;
  }
  return `
    <div class="mseries-block-unit" data-block-id="${block.id}">
      ${index > 0 ? masterSeriesGapMarkup(block) : ''}
      ${masterSeriesBlockRowMarkup(block, index, vam, canDelete)}
    </div>
  `;
}

// Didascalia tra due blocchi di risultati: versione compatta (non la frase
// intera di masterSeriesGapNote, usata invece sotto l'input nel builder) —
// giusto il recupero, l'equivalente "fermo" se attivo, e l'impatto secco
// sul volume, per stare su una riga sola invece di un periodo.
function masterSeriesResultGapMarkup(block) {
  const gap = block.gapBefore;
  const rec = seriesParseRecSeconds(gap.recDigits);
  if (!rec) {
    return `<div class="mseries-result-gap">recupero tra i blocchi da impostare</div>`;
  }
  const label = seriesFormatRecMask(gap.recDigits);
  const deduction = masterSeriesGapDeductionKm(gap);
  const activeNote = gap.recActive
    ? ` (≈${RipeteCalc.formatLabel(Math.round(RipeteCalc.effectiveRecovery(rec, true)))} fermo)`
    : '';
  const impact = deduction > 0 ? `−${String(deduction).replace('.', ',')} km` : 'volume pieno';
  const skipNote = gap.skip ? "ultimo recupero saltato · " : '';
  return `<div class="mseries-result-gap">${escapeHtml(`${skipNote}rec ${label}${activeNote} tra i blocchi · ${impact}`)}</div>`;
}

// Riepilogo di sola lettura di un blocco di riposo nei risultati calcolati
// (dopo "Calcola serie"): niente tile/tempi stimati come un blocco vero,
// solo durata e impatto sul volume usato per il passo — non ha senso
// "confrontare" un riposo con un tempo fatto.
function masterSeriesResultRestMarkup(rest) {
  const label = seriesFormatRecMask(rest.recDigits) || 'da impostare';
  const deduction = masterSeriesGapDeductionKm(rest);
  const impact = deduction > 0 ? `−${String(deduction).replace('.', ',')} km` : 'volume pieno';
  return `
    <div class="mseries-result-block mseries-result-rest">
      <div class="mseries-result-header"><b>Riposo</b><span>${escapeHtml(label)} · ${escapeHtml(impact)}</span></div>
    </div>
  `;
}

// Velocità "di comodo" per le larghezze del grafico qui sotto — NON il passo
// reale dell'atleta (vedi la conversazione: il grafico è solo un riferimento
// visivo su quante sono le ripetute e quanto durano loro/i recuperi, non
// deve dipendere dal test del 1000 o dalla VAM). Serve solo a tradurre una
// distanza in un "quanto dura" approssimativo, così funziona anche nei
// Militari dove non c'è un passo unico per tutto il gruppo, e anche prima
// di aver fatto il test. ~4'00"/km, un ritmo plausibile da ripetuta.
const MSERIES_CHART_REFERENCE_SPEED = 4.2;

// Stesso identico schema di masterSeriesResolveRecoveryFields (4 modalità),
// ma senza bisogno della VAM: per il recupero "a metri di corsa" usa la
// stessa velocità di comodo di cui sopra invece del passo di recupero reale
// — qui conta solo la proporzione nel grafico, non il tempo esatto.
function masterSeriesChartRecoverySeconds(fields) {
  const mode = fields.recMode || 'time';
  if (mode === 'time') {
    const rec = seriesParseRecSeconds(fields.recDigits);
    return rec ? RipeteCalc.effectiveRecovery(rec, fields.recActive) : null;
  }
  if (mode === 'meters-walk') {
    const meters = parseInt(fields.recMeters, 10) || 0;
    return meters ? MezzofondoCalc.recoverySecondsFromWalkMeters(meters) : null;
  }
  if (mode === 'meters-run') {
    const meters = parseInt(fields.recMeters, 10) || 0;
    return meters ? RipeteCalc.effectiveRecovery(meters / MSERIES_CHART_REFERENCE_SPEED, true) : null;
  }
  if (mode === 'meters-mixed') {
    const metersWalk = parseInt(fields.recMetersWalk, 10) || 0;
    const metersRun = parseInt(fields.recMetersRun, 10) || 0;
    if (!metersWalk && !metersRun) {
      return null;
    }
    const walkEff = MezzofondoCalc.recoverySecondsFromWalkMeters(metersWalk);
    const runEff = metersRun ? RipeteCalc.effectiveRecovery(metersRun / MSERIES_CHART_REFERENCE_SPEED, true) : 0;
    return walkEff + runEff;
  }
  return null;
}

// Sequenza "appiattita" di corsa/recupero di una serie di ripetute, un
// segmento per ogni singola ripetuta e per ogni pausa nell'ordine in cui si
// corrono — non uno per blocco, serve a disegnare il grafico a barre
// colorate qui sotto come i repeat di Garmin Connect (vedi la
// conversazione). Niente T/vam: solo un riferimento visivo, non una stima
// di tempo precisa — funziona identico per Master/Mezzofondo e Militari.
// Fartlek/curve sono descrittivi (nessun tempo calcolato, vedi
// masterSeriesFartlekSummaryText) e restano fuori.
function masterSeriesWorkoutChartSegments(expandedBlocks) {
  const segments = [];
  const addRest = (fields, skip) => {
    if (skip) {
      return;
    }
    const seconds = masterSeriesChartRecoverySeconds(fields);
    if (seconds) {
      segments.push({ type: 'rest', seconds });
    }
  };
  (expandedBlocks || []).forEach((block, index) => {
    if (index > 0 && block.gapBefore) {
      addRest(block.gapBefore, block.gapBefore.skip);
    }
    if (block.kind === 'rest') {
      addRest(block, false);
      return;
    }
    if (block.kind === 'fartlek' || block.kind === 'curve') {
      return;
    }
    const reps = Math.max(1, parseInt(block.reps, 10) || 1);
    const distances = masterSeriesParseDistances(block.dist);
    const recSeconds = masterSeriesChartRecoverySeconds(block);
    if (!distances.length || !recSeconds) {
      return;
    }
    const distRecSeconds = distances.length > 1
      ? masterSeriesChartRecoverySeconds({
        recMode: block.distRecMode,
        recDigits: block.distRecDigits,
        recActive: block.distRecActive,
        recMeters: block.distRecMeters,
        recMetersWalk: block.distRecMetersWalk,
        recMetersRun: block.distRecMetersRun,
      })
      : null;
    for (let pass = 0; pass < reps; pass++) {
      distances.forEach((dist, di) => {
        segments.push({ type: 'run', seconds: dist / MSERIES_CHART_REFERENCE_SPEED });
        if (di < distances.length - 1 && distRecSeconds) {
          segments.push({ type: 'rest', seconds: distRecSeconds });
        }
      });
      if (pass < reps - 1) {
        segments.push({ type: 'rest', seconds: recSeconds });
      }
    }
  });
  return segments;
}

// Grafico a barre colorate: larghezza di ogni segmento proporzionale ai
// secondi, per capire a colpo d'occhio la struttura della serie — come
// l'immagine di Garmin Connect allegata in conversazione (box "N volte" con
// le ripetute e i recuperi in sequenza). Niente grafico se non c'è almeno
// una ripetuta vera e propria (es. solo riposo, o blocchi incompleti).
function masterSeriesWorkoutChartMarkup(segments) {
  if (!segments.some((seg) => seg.type === 'run' && seg.seconds > 0)) {
    return '';
  }
  const bar = segments
    .filter((seg) => seg.seconds > 0)
    .map((seg) => `<span class="mseries-chart-seg mseries-chart-seg-${seg.type}" style="flex-grow:${seg.seconds}"></span>`)
    .join('');
  return `
    <div class="mseries-workout-chart">
      <div class="mseries-workout-chart-bar">${bar}</div>
      <div class="mseries-workout-chart-legend">
        <span class="mseries-chart-legend-item"><span class="mseries-chart-swatch mseries-chart-swatch-run"></span>corsa</span>
        <span class="mseries-chart-legend-item"><span class="mseries-chart-swatch mseries-chart-swatch-rest"></span>recupero</span>
      </div>
    </div>
  `;
}

// Testo del riepilogo (anche nei risultati e nello storico) per fartlek e
// curve: descrittivi, nessun tempo calcolato — vedi la conversazione.
function masterSeriesFartlekSummaryText(item) {
  const reps = item.reps ? `${item.reps} × ` : '';
  return `Fartlek: ${reps}(${item.hard || '?'} forte / ${item.easy || '?'} piano)`;
}

function masterSeriesCurveSummaryText(item) {
  const fastLabel = item.fastPart === 'retti' ? 'rettilinei veloci, curve piano' : 'curve veloci, rettilinei piano';
  return `Curve: ${item.laps || '?'} giri — ${fastLabel}`;
}

// Stesso principio di masterSeriesResultRestMarkup: box di sola lettura nei
// risultati calcolati, niente tile/confronto.
function masterSeriesResultFartlekMarkup(item) {
  return `
    <div class="mseries-result-block mseries-result-fartlek">
      <div class="mseries-result-header"><b>${escapeHtml(masterSeriesFartlekSummaryText(item))}</b></div>
    </div>
  `;
}

function masterSeriesResultCurveMarkup(item) {
  return `
    <div class="mseries-result-block mseries-result-curve">
      <div class="mseries-result-header"><b>${escapeHtml(masterSeriesCurveSummaryText(item))}</b></div>
    </div>
  `;
}

// Passo al km e tempo ogni 100 m per una distanza/tempo stimato — a fianco
// del tempo target nelle tile dei risultati (richiesta: oltre al tempo,
// anche "il passo e il tempo ogni 100mt"), per leggere subito il ritmo senza
// fare il conto a mente.
function masterSeriesPaceLabel(dist, seconds) {
  const paceMinPerKm = (seconds / dist) * (1000 / 60);
  return `${MezzofondoCalc.formatPace(paceMinPerKm)}/km`;
}

function masterSeriesPer100Label(dist, seconds) {
  const per100Seconds = (seconds / dist) * 100;
  return `${RipeteCalc.formatSeconds(per100Seconds)}/100m`;
}

// Riga compatta passo+100m da affiancare al tempo in una tile — stesso
// contenuto in tutti i punti che mostrano un tempo stimato per una distanza
// (simulatore Master/Mezzofondo/Militari, storico, Ripetute brevi).
function masterSeriesPaceExtraMarkup(dist, seconds) {
  return `<small class="calc-out-tile-extra">${escapeHtml(masterSeriesPaceLabel(dist, seconds))} · ${escapeHtml(masterSeriesPer100Label(dist, seconds))}</small>`;
}

function masterSeriesResultBlockMarkup(block, T, totalKm, compare = null, vam = null) {
  const reps = Math.max(1, parseInt(block.reps, 10) || 1);
  const distances = masterSeriesParseDistances(block.dist);
  const resolved = masterSeriesResolveRecovery(block, vam);
  if (!distances.length || !resolved) {
    return `<div class="mseries-result-block mseries-result-block-invalid">Blocco incompleto: controlla distanze e recupero.</div>`;
  }
  const effRec = resolved.effRec;
  const tiles = distances
    .map((dist, di) => {
      const seconds = RipeteCalc.repeatSecondsForDist(T, dist, totalKm, effRec);
      const tile = `<div class="calc-out-tile calc-out-tile-thousand"><b>${escapeHtml(RipeteCalc.formatSeconds(seconds))}</b><span>${dist} m</span>${masterSeriesPaceExtraMarkup(dist, seconds)}</div>`;
      const estimate = compare && compare.savedBlock ? compare.savedBlock.estimates[di] : null;
      if (!estimate) {
        return tile;
      }
      // Confronto attivo: sotto il riquadro stimato, i campi dei tempi fatti.
      return `<div class="mtrain-cell">${tile}<div class="mtrain-cell-inputs">${mtrainInputsMarkup(compare.training, compare.savedBlock, estimate, di)}</div></div>`;
    })
    .join('');
  const header = `${reps > 1 ? `${reps} × ` : ''}${distances.join('-')} m`;
  const recLabel = masterSeriesRecoveryLabel(block, resolved);
  // Solo informativo (vedi masterSeriesDefaultBlock/masterSeriesBlockRowMarkup):
  // il recupero tra le serie non entra nella stima del tempo né nel volume,
  // esattamente come quello tra le ripetute — qui si vede solo quello che è
  // stato scritto, "da impostare" se la piramide ha più di una distanza ma
  // non è ancora stato compilato.
  const distRecLabel = distances.length > 1
    ? `tra le serie: ${masterSeriesDistRecoveryLabel(block, masterSeriesResolveDistRecovery(block, vam))}`
    : '';
  return `
    <div class="mseries-result-block">
      <div class="mseries-result-header"><b>${escapeHtml(header)}</b><span>${escapeHtml(recLabel)}</span>${distRecLabel ? `<span>${escapeHtml(distRecLabel)}</span>` : ''}</div>
      <div class="calc-output">${tiles}</div>
    </div>
  `;
}

// ----- Allenamenti salvati dal simulatore (con confronto dei tempi fatti) -----
// Una serie configurata nel simulatore si può salvare: si "congelano" i tempi
// stimati di quel momento (non cambiano se poi cambia il 1000). Il pulsante
// diventa "Confronta" e sotto ogni riquadro stimato compare un campo per
// ripetuta dove scrivere il tempo fatto: il campo stesso diventa verde se il
// tempo è uguale o migliore della stima, rosso se è peggiore. Gli allenamenti
// salvati restano in uno storico (accordion) con la stessa disposizione,
// stima sopra e tempo fatto sotto, in formato ridotto.

// Stessa approssimazione mostrata da RipeteCalc.formatSeconds (mezzo secondo
// sotto 59,75 s, secondo intero sopra): il confronto è con il tempo che il
// coach legge sul riquadro, non con il valore grezzo.
function mtrainShownSeconds(seconds) {
  return seconds < 59.75 ? Math.round(seconds * 2) / 2 : Math.round(seconds);
}

// Il formato del campo segue quello della stima: da 1′ in su m′ss″ (si
// scrive 123 per 1′23″), sotto il minuto ss″ con il decimo facoltativo (si
// scrive 445 per 44″5, 39 per 39″). Gli apici li aggiunge la maschera.
function mtrainMinutesFormat(shown) {
  return shown >= 60;
}

function mtrainMaxDigits(shown) {
  if (!mtrainMinutesFormat(shown)) return 3;
  return shown >= 600 ? 4 : 3;
}

function mtrainFormatDone(digits, shown) {
  const d = String(digits || '').replace(/[^0-9]/g, '').slice(0, mtrainMaxDigits(shown));
  if (!d) return '';
  if (mtrainMinutesFormat(shown)) {
    const minLen = shown >= 600 ? 2 : 1;
    if (d.length <= minLen) return `${d}′`;
    const rest = d.slice(minLen);
    return `${d.slice(0, minLen)}′${rest}${rest.length >= 2 ? '″' : ''}`;
  }
  if (d.length === 1) return d;
  if (d.length === 2) return `${d}″`;
  return `${d.slice(0, 2)}″${d.slice(2)}`;
}

// Secondi del tempo digitato, o null finché il valore non è completo.
function mtrainParseDone(digits, shown) {
  const d = String(digits || '').replace(/[^0-9]/g, '');
  if (!d) return null;
  if (mtrainMinutesFormat(shown)) {
    const minLen = shown >= 600 ? 2 : 1;
    if (d.length < minLen + 2) return null;
    const seconds = parseInt(d.slice(minLen), 10);
    if (seconds > 59) return null;
    return parseInt(d.slice(0, minLen), 10) * 60 + seconds;
  }
  if (d.length < 2) return null;
  const total = parseInt(d.slice(0, 2), 10) + (d.length === 3 ? parseInt(d[2], 10) / 10 : 0);
  return total > 0 ? total : null;
}

// Cifre "digitate" per ricostruire il campo da un valore in secondi.
function mtrainDigitsFromSeconds(value, shown) {
  if (mtrainMinutesFormat(shown)) {
    const total = Math.round(value);
    const m = Math.floor(total / 60);
    return `${m}${String(total % 60).padStart(2, '0')}`;
  }
  const tenths = Math.round(value * 10);
  const seconds = Math.floor(tenths / 10);
  return tenths % 10 ? `${seconds}${tenths % 10}` : String(seconds);
}

function mtrainInputStatus(value, shown) {
  if (!Number.isFinite(value)) return '';
  return value <= shown + 1e-9 ? 'ok' : 'bad';
}

function normalizeMasterTraining(record) {
  if (!record || typeof record !== 'object' || !Array.isArray(record.blocks)) {
    return null;
  }
  const blocks = record.blocks.map((block) => {
    if (!block || !Array.isArray(block.estimates) || !block.estimates.length) {
      return null;
    }
    const reps = Math.max(1, parseInt(block.reps, 10) || 1);
    const estimates = block.estimates
      .map((e) => ({ dist: Number(e.dist), seconds: Number(e.seconds), shown: Number(e.shown) }))
      .filter((e) => Number.isFinite(e.dist) && Number.isFinite(e.seconds) && Number.isFinite(e.shown));
    if (!estimates.length) {
      return null;
    }
    const done = {};
    estimates.forEach((_, di) => {
      const list = block.done && Array.isArray(block.done[di]) ? block.done[di] : [];
      done[di] = Array.from({ length: reps }, (__, r) => (Number.isFinite(list[r]) ? list[r] : null));
    });
    return {
      id: block.id || `mtb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      // "repeat" per i blocchi di corsa salvati dal giorno di forza (vedi
      // handleMasterTrainingSave) — solo per l'etichetta nello storico
      // (masterTrainingCardMarkup), non tocca nessun calcolo.
      kind: block.kind === 'repeat' ? 'repeat' : undefined,
      reps,
      dist: String(block.dist || ''),
      recDigits: String(block.recDigits || ''),
      recActive: !!block.recActive,
      // Solo per l'etichetta mostrata nello storico (vedi
      // masterSeriesRecoveryLabel) — i tempi stimati sono già congelati
      // sopra in "estimates", non si ricalcolano da questi campi.
      recMode: String(block.recMode || 'time'),
      recMeters: String(block.recMeters || ''),
      recMetersWalk: String(block.recMetersWalk || ''),
      recMetersRun: String(block.recMetersRun || ''),
      recPaceOverride: String(block.recPaceOverride || ''),
      // Stesso motivo di recMode e sim., per il recupero tra le serie
      // (vedi masterTrainingDistRecLabel) — anche questo solo per
      // l'etichetta, le stime sopra non lo ricalcolano.
      distRecMode: String(block.distRecMode || 'time'),
      distRecDigits: String(block.distRecDigits || ''),
      distRecActive: !!block.distRecActive,
      distRecMeters: String(block.distRecMeters || ''),
      distRecMetersWalk: String(block.distRecMetersWalk || ''),
      distRecMetersRun: String(block.distRecMetersRun || ''),
      distRecPaceOverride: String(block.distRecPaceOverride || ''),
      estimates,
      done,
    };
  }).filter(Boolean);
  // Niente "if (!blocks.length) return null" qui: un allenamento di solo
  // giorno di forza (esercizi/riposo, nessun blocco di ripetute o "blocco
  // di corsa") ha legittimamente blocks:[] — scartarlo buttava via
  // l'intero allenamento al salvataggio, silenziosamente (bug pre-esistente,
  // non legato ai blocchi di riposo).
  return {
    id: record.id || `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    date: String(record.date || ''),
    createdAt: record.createdAt || new Date(0).toISOString(),
    name: String(record.name || '').trim().slice(0, 80),
    thousand: String(record.thousand || ''),
    totalKm: Number(record.totalKm) || 0,
    blocks,
    // Riepilogo congelato del giorno di forza (solo esercizi, vedi
    // handleMasterTrainingSave) e configurazione grezza per poterlo
    // riaprire nel simulatore e modificarlo (vedi handleMasterTrainingEdit).
    strengthVolume: Number(record.strengthVolume) || 0,
    strengthEccentrico: Number(record.strengthEccentrico) || 0,
    rawBlocks: Array.isArray(record.rawBlocks) ? record.rawBlocks : null,
    rawStrength: record.rawStrength && typeof record.rawStrength === 'object' ? record.rawStrength : null,
  };
}

// Campi dei tempi fatti per una distanza (uno per ripetuta, in colonna).
function mtrainInputsMarkup(training, block, estimate, di) {
  const doneList = block.done[di] || [];
  return Array.from({ length: block.reps }, (_, r) => {
    const value = doneList[r];
    const digits = Number.isFinite(value) ? mtrainDigitsFromSeconds(value, estimate.shown) : '';
    const status = mtrainInputStatus(value, estimate.shown);
    return `<input type="text" inputmode="numeric" autocomplete="off" class="mtrain-done-input${status ? ` is-${status}` : ''}" data-train="${escapeHtml(training.id)}" data-block="${escapeHtml(block.id)}" data-di="${di}" data-rep="${r}" data-shown="${estimate.shown}" data-digits="${digits}" value="${escapeHtml(mtrainFormatDone(digits, estimate.shown))}" placeholder="${block.reps > 1 ? `R${r + 1}` : 'fatto'}" aria-label="Tempo fatto ${estimate.dist} m, ripetuta ${r + 1}" />`;
  }).join('');
}

function masterTrainingBlockLabel(block) {
  return `${block.reps > 1 ? `${block.reps} × ` : ''}${block.dist.replace(/\//g, '-')} m`;
}

// Etichetta del recupero in uno storico salvato: per 'time' ESATTAMENTE il
// formato originale ("rec 1′30″ (attivo)", mai toccato — i tempi sono già
// congelati in "estimates", qui è solo testo) perché uno storico salvato
// prima di questa funzione non cambi aspetto. Per i blocchi in metri (che
// prima non potevano esistere) una frase analoga con quanto scritto allora;
// niente VAM da ricalcolare, bastano i metri/il passo già congelati nel
// blocco stesso.
function masterTrainingRecLabel(block) {
  const mode = block.recMode || 'time';
  if (mode === 'time') {
    return `rec ${seriesFormatRecMask(block.recDigits)}${block.recActive ? ' (attivo)' : ''}`;
  }
  if (mode === 'meters-walk') {
    return `rec ${block.recMeters || 0} m camminando`;
  }
  if (mode === 'meters-run') {
    return `rec ${block.recMeters || 0} m di corsa lenta`;
  }
  return `rec ${block.recMetersWalk || 0}+${block.recMetersRun || 0} m misto`;
}

// Stessa idea di masterTrainingRecLabel, per il recupero tra le serie
// (distRec*) — '' se non è stato compilato (è solo informativo, niente
// "da impostare" in uno storico già congelato) o se la piramide ha solo
// una distanza (niente "serie" tra cui recuperare).
function masterTrainingDistRecLabel(block) {
  if (masterSeriesParseDistances(block.dist).length <= 1) {
    return '';
  }
  const mode = block.distRecMode || 'time';
  if (mode === 'time') {
    if (!block.distRecDigits) return '';
    return `rec tra le serie ${seriesFormatRecMask(block.distRecDigits)}${block.distRecActive ? ' (attivo)' : ''}`;
  }
  if (mode === 'meters-walk') {
    if (!block.distRecMeters) return '';
    return `rec tra le serie ${block.distRecMeters} m camminando`;
  }
  if (mode === 'meters-run') {
    if (!block.distRecMeters) return '';
    return `rec tra le serie ${block.distRecMeters} m di corsa lenta`;
  }
  if (!block.distRecMetersWalk && !block.distRecMetersRun) return '';
  return `rec tra le serie ${block.distRecMetersWalk || 0}+${block.distRecMetersRun || 0} m misto`;
}

// Card di uno storico: chiusa mostra solo data, nome (una riga, troncato) e
// cestino; aperta i dettagli, con stima sopra e tempo fatto sotto in formato
// ridotto.
// Una riga leggibile per UN esercizio del giorno di forza salvato (da
// training.rawStrength.items, vedi handleMasterTrainingSave) — tipo,
// ripetizioni/distanza, serie, discesa/ritorno se presenti. Solo per gli
// allenamenti salvati DOPO che rawStrength esiste: quelli più vecchi non
// hanno questo dettaglio, restano col solo riepilogo volume/eccentrico.
function masterSeriesStrengthExerciseSummaryText(ex) {
  const def = RipeteCalc.strengthFindDef(ex.type);
  const label = def ? def[1] : ex.type;
  const countMode = def ? def[4] : 'totale';
  // "numSerie" non esiste più (sostituito da "×N", vedi groupRepeat più
  // sotto): un record salvato PRIMA di questo cambio può averlo ancora con
  // un valore > 1, mostrato qui come prefisso — nei nuovi è sempre assente,
  // niente prefisso ridondante "1 × ...".
  const numSerie = Math.max(1, parseInt(ex.numSerie, 10) || 1);
  const seriePrefix = numSerie > 1 ? `${numSerie} × ` : '';
  let mainPart;
  if (countMode === 'secondi') {
    mainPart = `${seriePrefix}${ex.meters || 0} m`;
  } else {
    const countLabel = countMode === 'per-gamba' ? ' per gamba' : countMode === 'per-lato' ? ' per lato' : '';
    mainPart = `${seriePrefix}${ex.reps || 0} rip.${countLabel}`;
  }
  const extras = [];
  if (masterSeriesStrengthHasGradoniDescent(ex.type) && ex.descentType) {
    const descentDef = RipeteCalc.strengthFindDef(ex.descentType);
    extras.push(`discesa ${descentDef ? descentDef[1].toLowerCase() : ex.descentType} (${ex.descentReps || 0} rip.)`);
  }
  if (masterSeriesStrengthIsSalita(ex.type) && ex.descentRun) {
    extras.push('ritorno correndo');
  }
  if (ex.groupRepeat && ex.groupRepeat.count > 1) {
    const rec = seriesParseRecSeconds(ex.groupRepeat.recDigits);
    const recPart = rec ? `, rec ${seriesFormatRecMask(ex.groupRepeat.recDigits)} tra le ripetizioni` : '';
    extras.push(`× ${ex.groupRepeat.count}${recPart}`);
  }
  return `${label}: ${mainPart}${extras.length ? ` — ${extras.join(', ')}` : ''}`;
}

// Riga del riepilogo per un blocco di riposo (vedi masterSeriesRestNote):
// solo la durata, nessun calcolo da spiegare qui — quello si vede nel
// simulatore mentre lo si imposta.
function masterSeriesRestSummaryText(rest) {
  const label = seriesFormatRecMask(rest.recDigits);
  return `Riposo${label ? `: ${label}` : ''}`;
}

// Riepilogo leggibile dell'intero allenamento (blocchi di ripetute/corsa +
// esercizi del giorno di forza, se il dettaglio è stato salvato) — PRIMA
// delle tile con i tempi, perché il titolo può essere stato troncato o
// riscritto e da solo non basta a capire cosa è stato fatto davvero,
// specialmente per un giorno di forza.
function masterTrainingWorkoutSummaryMarkup(training) {
  const lines = [];

  // Recupero PRIMA di questo blocco (gapBefore, "tra i blocchi") nella
  // frase — mancava del tutto: si leggeva solo il recupero INTERNO
  // (masterTrainingRecLabel, "tra le ripetute"). Non per il primo
  // elemento della sua sequenza, come nel vivo (vedi masterSeriesGapMarkup,
  // index>0).
  const gapSuffix = (block, skip) => {
    if (skip || !block.gapBefore || block.gapBefore.skip) {
      return '';
    }
    const rec = seriesParseRecSeconds(block.gapBefore.recDigits);
    if (!rec) {
      return '';
    }
    const label = seriesFormatRecMask(block.gapBefore.recDigits);
    const activeNote = block.gapBefore.recActive ? ' (attivo)' : '';
    return ` — pausa ${label}${activeNote} prima`;
  };
  // Un blocco "×N" (vedi masterSeriesExpandGroupedBlocks) resta UN solo
  // oggetto raw finché non si espande: una riga per ciascuna ripetizione
  // del gruppo, col recupero vero tra una e l'altra. Si riparte sempre dal
  // raw (non da training.blocks, le stime già congelate) perché solo lì
  // sopravvive il gapBefore — le stime non lo portano con sé.
  const pushBlockGroupLines = (rawBlock, isFirstInSequence) => {
    masterSeriesExpandGroupedBlocks([rawBlock]).forEach((block, i) => {
      const prefix = block.kind === 'repeat' ? 'Corsa ' : '';
      const distRecLabel = masterTrainingDistRecLabel(block);
      lines.push(`${prefix}${masterTrainingBlockLabel(block)}, ${masterTrainingRecLabel(block)}${distRecLabel ? `, ${distRecLabel}` : ''}${gapSuffix(block, isFirstInSequence && i === 0)}`);
    });
  };

  // Giorno di forza: esercizi/blocchi di corsa/riposo nell'ordine vero in
  // cui sono stati messi (rawStrength.items, riordinabile a mano) — prima
  // si leggevano separati per tipo (tutti gli esercizi, poi tutti i
  // blocchi di corsa), un ordine spesso diverso da quello reale.
  const rawStrengthItems = training.rawStrength && Array.isArray(training.rawStrength.items) ? training.rawStrength.items : null;
  if (rawStrengthItems) {
    rawStrengthItems.forEach((item, index) => {
      if (item.kind === 'repeat') {
        pushBlockGroupLines(item, index === 0);
      } else if (item.kind === 'rest') {
        lines.push(masterSeriesRestSummaryText(item));
      } else {
        lines.push(masterSeriesStrengthExerciseSummaryText(item));
      }
    });
  }

  // Blocchi di ripetute/riposo/fartlek/curve fuori dal giorno di forza,
  // nello stesso ordine di rawBlocks (anch'esso riordinabile a mano).
  if (Array.isArray(training.rawBlocks)) {
    training.rawBlocks.forEach((block, index) => {
      if (block.kind === 'rest') {
        lines.push(masterSeriesRestSummaryText(block));
      } else if (block.kind === 'fartlek') {
        lines.push(masterSeriesFartlekSummaryText(block));
      } else if (block.kind === 'curve') {
        lines.push(masterSeriesCurveSummaryText(block));
      } else {
        pushBlockGroupLines(block, index === 0);
      }
    });
  } else if (!rawStrengthItems) {
    // Allenamento salvato prima che rawBlocks/rawStrength esistessero:
    // niente ordine da ricostruire (rest/fartlek/curve non esistevano
    // ancora), restano i soli blocchi di ripetute così come sono.
    (training.blocks || []).forEach((block) => {
      const prefix = block.kind === 'repeat' ? 'Corsa ' : '';
      const distRecLabel = masterTrainingDistRecLabel(block);
      lines.push(`${prefix}${masterTrainingBlockLabel(block)}, ${masterTrainingRecLabel(block)}${distRecLabel ? `, ${distRecLabel}` : ''}`);
    });
  }

  if (!lines.length) {
    return '';
  }
  return `
    <div class="mtrain-workout-summary">
      <div class="mtrain-workout-summary-title">Allenamento svolto</div>
      <ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
    </div>
  `;
}

function masterTrainingCardMarkup(training, open) {
  const blocks = training.blocks || [];
  const summary = blocks.map(masterTrainingBlockLabel).join(' + ');
  // Volume/eccentrico dei soli esercizi di forza (i blocchi di corsa sono già
  // nelle tile sopra, con la loro distanza vera) — vedi handleMasterTrainingSave.
  const strengthVolume = Number(training.strengthVolume) || 0;
  const strengthEccentrico = Number(training.strengthEccentrico) || 0;
  // Il titolo (nome scelto al salvataggio, o il riepilogo blocchi come
  // ripiego) parte spesso con le serie di corsa anche quando c'è un intero
  // giorno di forza prima — senza aprire la card non si direbbe. "Forza: "
  // davanti lo segnala subito, qui a tempo di render (non al salvataggio:
  // vale anche per gli allenamenti già salvati prima di questa modifica).
  // strengthVolume/strengthEccentrico contano SOLO gli esercizi veri e
  // propri (non i "blocchi di corsa" dentro il giorno di forza, già nel
  // volume sopra): un giorno di forza fatto solo di blocchi di corsa li
  // aveva entrambi a 0 e restava senza "Forza: " davanti, pur avendo
  // davvero la checkbox attiva — guardare anche rawStrength.enabled lo
  // risolve (assente solo sugli allenamenti salvati prima di questo campo).
  const isForzaDay = (training.rawStrength && training.rawStrength.enabled) || strengthVolume > 0 || strengthEccentrico > 0;
  const baseName = training.name || summary || 'Giorno di forza';
  const displayName = isForzaDay && !baseName.startsWith('Forza: ') ? `Forza: ${baseName}` : baseName;
  const blocksMarkup = blocks.map((block) => {
    const recLabel = masterTrainingRecLabel(block);
    const cells = block.estimates.map((estimate, di) => `
      <div class="mtrain-cell">
        <div class="calc-out-tile calc-out-tile-thousand"><b>${escapeHtml(RipeteCalc.formatSeconds(estimate.seconds))}</b><span>${estimate.dist} m</span>${masterSeriesPaceExtraMarkup(estimate.dist, estimate.seconds)}</div>
        <div class="mtrain-cell-inputs">${mtrainInputsMarkup(training, block, estimate, di)}</div>
      </div>`).join('');
    const repeatTag = block.kind === 'repeat' ? '<div class="mtrain-block-tag">Blocco di corsa</div>' : '';
    const header = blocks.length > 1
      ? `<div class="mtrain-block-head"><b>${escapeHtml(masterTrainingBlockLabel(block))}</b><span>${escapeHtml(recLabel)}</span></div>`
      : '';
    return `<div class="mtrain-block">${repeatTag}${header}<div class="mtrain-cells">${cells}</div></div>`;
  }).join('');
  const single = blocks.length === 1
    ? ` · ${escapeHtml(masterTrainingRecLabel(blocks[0]))}`
    : '';
  const strengthSummary = strengthVolume > 0 || strengthEccentrico > 0
    ? `<div class="mtrain-sub mtrain-strength-sub">Giorno di forza: +${(strengthVolume / 1000).toFixed(2).replace('.', ',')} km, carico eccentrico ${Math.round(strengthEccentrico)} (${escapeHtml(RipeteCalc.strengthEccentricoLabel(strengthEccentrico))}).</div>`
    : '';
  const volumeSummary = blocks.length
    ? `<div class="mtrain-sub">${escapeHtml(summary)} · Volume ${training.totalKm.toFixed(2).replace('.', ',')} km${single}</div>`
    : '';
  // Il titolo nell'intestazione è troncato (giusto, altrimenti spinge via
  // data/icone): aperta la card lo si ripete per intero qui, subito seguito
  // dal riepilogo "Allenamento svolto" — quello che prima era il primo
  // rigo (blocchi + volume) scende dopo, è un dettaglio tecnico in più,
  // non la prima cosa da leggere.
  return `
    <details class="mtrain-card mtrain-card-sm" data-train="${escapeHtml(training.id)}" data-section-key="train-${escapeHtml(training.id)}"${open ? ' open' : ''}>
      <summary class="mtrain-summary">
        <span class="mtrain-date">${escapeHtml(training.date)}</span>
        <span class="mtrain-name" title="${escapeHtml(displayName)}">${escapeHtml(displayName)}</span>
        <button type="button" class="mtrain-edit" data-train="${escapeHtml(training.id)}" aria-label="Modifica questo allenamento">${MTEST_EDIT_ICON}</button>
        <button type="button" class="mtrain-del" data-train="${escapeHtml(training.id)}" aria-label="Elimina questo allenamento">${MTEST_DEL_ICON}</button>
      </summary>
      <div class="mtrain-body">
        <div class="mtrain-full-title">${escapeHtml(displayName)}</div>
        ${masterTrainingWorkoutSummaryMarkup(training)}
        ${volumeSummary}
        ${strengthSummary}
        ${blocksMarkup}
      </div>
    </details>`;
}

// Solo lo storico (accordion chiuso): l'allenamento appena salvato si
// confronta direttamente nel simulatore, senza allungare la pagina.
function masterTrainingsMarkup(entry) {
  const trainings = [...(entry.trainings || [])]
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  if (!trainings.length) {
    return '';
  }
  const historyKey = 'train-hist';
  return `
    <details class="mtest-history mtrain-history" data-section-key="${historyKey}"${masterSectionIsOpen(entry.id, historyKey, false) ? ' open' : ''}>
      <summary class="mtest-history-summary">Storico allenamenti (${trainings.length})</summary>
      ${trainings.map((training) => masterTrainingCardMarkup(training, masterSectionIsOpen(entry.id, `train-${training.id}`, false))).join('')}
    </details>
  `;
}

// Salva la serie attualmente calcolata nel simulatore.
async function handleMasterTrainingSave(button) {
  const athleteId = button.dataset.id;
  const entries = getMaster();
  const index = entries.findIndex((entry) => entry.id === athleteId);
  if (index === -1) {
    return;
  }
  const entry = entries[index];
  const latestThousand = entry.thousandTests.length ? entry.thousandTests[entry.thousandTests.length - 1] : null;
  const T = latestThousand ? RipeteCalc.parseThousand(latestThousand.value) : null;
  if (!T) {
    return;
  }
  const vam = masterAthleteVam(entry);
  const state = masterSeriesGetState(athleteId);
  // Blocchi "×N" separati nei loro blocchi veri e propri, da qui in poi —
  // vedi masterSeriesExpandGroupedBlocks e lo stesso commento in
  // masterSeriesBuilderMarkup.
  const expandedBlocks = masterSeriesExpandGroupedBlocks(state.blocks);
  const totalMeters = expandedBlocks.reduce((sum, block) => sum + masterSeriesBlockVolume(block), 0);
  const gapDeductionKm = expandedBlocks.slice(1).reduce((sum, block) => sum + (block.gapBefore ? masterSeriesGapDeductionKm(block.gapBefore) : 0), 0);
  const restDeductionKm = masterSeriesRestDeductionKm(expandedBlocks, state.strength.items);
  // I "blocchi di corsa" del giorno di forza sono ripetute vere e proprie
  // (stesso oggetto di un blocco normale): entrano anche loro nelle tile
  // con tempo stimato, prima dei blocchi principali (stesso ordine della
  // card e dei risultati) — altrimenti, salvando un allenamento con solo
  // esercizi/corsa dentro il giorno di forza, lo storico restava vuoto.
  const strengthTotals = state.strength.enabled ? masterSeriesStrengthTotals(state.strength) : { volume: 0, eccentrico: 0 };
  const strengthKm = strengthTotals.volume / 1000;
  const totalKm = Math.max(0, totalMeters / 1000 - gapDeductionKm - restDeductionKm + strengthKm);
  const repeatItems = state.strength.enabled
    ? masterSeriesExpandGroupedBlocks(state.strength.items.filter((item) => item.kind === 'repeat'))
    : [];
  // I blocchi di riposo/fartlek/curve non hanno distanze/stime: niente tile
  // di previsione per loro (vedi masterSeriesResultRestMarkup e affini),
  // restano fuori dal giro di validazione/stime qui sotto — l'effetto del
  // riposo sul passo è già dentro totalKm (restDeductionKm sopra), fartlek
  // e curve sono solo descrittivi (vedi masterTrainingWorkoutSummaryMarkup,
  // che li legge da rawBlocks).
  const blocksForEstimates = [...repeatItems, ...expandedBlocks.filter((block) => block.kind !== 'rest' && block.kind !== 'fartlek' && block.kind !== 'curve')];
  // Volume/eccentrico dei soli ESERCIZI (non dei blocchi di corsa né dei
  // riposi, già contati sopra/altrove): la riga di riepilogo sotto non deve
  // contare due volte lo stesso volume.
  const exerciseOnlyTotals = state.strength.enabled
    ? state.strength.items.filter((item) => item.kind !== 'repeat' && item.kind !== 'rest').reduce((totals, item) => {
      const calc = masterSeriesStrengthItemCalc(item);
      return { volume: totals.volume + calc.volume, eccentrico: totals.eccentrico + calc.eccentrico };
    }, { volume: 0, eccentrico: 0 })
    : { volume: 0, eccentrico: 0 };

  const editingId = state.editingTrainingId || null;
  const editingTraining = editingId ? (entry.trainings || []).find((t) => t.id === editingId) : null;
  // Stessa formattazione "compatta" già usata per i Militari (milDefaultTrainingName):
  // "4x400" invece di "4 × 400 m", niente spazi superflui. Fartlek/curve
  // non hanno blocchi "da stimare" (restano fuori da blocksForEstimates):
  // senza un nome suggerito a parte il campo si apriva vuoto.
  const fartlekOrCurveName = state.blocks.length === 1 && state.blocks[0].kind === 'fartlek' ? 'Fartlek'
    : state.blocks.length === 1 && state.blocks[0].kind === 'curve' ? 'Curve'
    : '';
  const defaultName = editingTraining
    ? editingTraining.name
    : (blocksForEstimates.length ? milDefaultTrainingName(blocksForEstimates) : fartlekOrCurveName);
  const result = await showTrainingSavePrompt('Nome dell\'allenamento', {
    detail: 'Lo ritroverai nello storico allenamenti.',
    placeholder: 'es. Ripetute soglia',
    defaultValue: defaultName,
    defaultDate: editingTraining ? editingTraining.date : undefined,
    confirmText: 'Salva',
  });
  if (result === null) {
    return;
  }
  const { name } = result;

  const blocks = [];
  for (const block of blocksForEstimates) {
    const distances = masterSeriesParseDistances(block.dist);
    const resolved = masterSeriesResolveRecovery(block, vam);
    if (!distances.length || !resolved) {
      alert('Completa distanze e recupero di tutti i blocchi prima di salvare.');
      return;
    }
    const reps = Math.max(1, parseInt(block.reps, 10) || 1);
    const effRec = resolved.effRec;
    const estimates = distances.map((dist) => {
      const seconds = RipeteCalc.repeatSecondsForDist(T, dist, totalKm, effRec);
      return { dist, seconds, shown: mtrainShownSeconds(seconds) };
    });
    const done = {};
    estimates.forEach((_, di) => { done[di] = Array.from({ length: reps }, () => null); });
    // Stesso id del blocco del simulatore: serve a ritrovare i campi del
    // confronto sotto i riquadri giusti.
    blocks.push({
      id: block.id,
      kind: block.kind === 'repeat' ? 'repeat' : undefined,
      reps,
      dist: block.dist,
      recDigits: block.recDigits,
      recActive: !!block.recActive,
      recMode: block.recMode || 'time',
      recMeters: block.recMeters || '',
      recMetersWalk: block.recMetersWalk || '',
      recMetersRun: block.recMetersRun || '',
      recPaceOverride: block.recPaceOverride || '',
      distRecMode: block.distRecMode || 'time',
      distRecDigits: block.distRecDigits || '',
      distRecActive: !!block.distRecActive,
      distRecMeters: block.distRecMeters || '',
      distRecMetersWalk: block.distRecMetersWalk || '',
      distRecMetersRun: block.distRecMetersRun || '',
      distRecPaceOverride: block.distRecPaceOverride || '',
      estimates,
      done,
    });
  }
  const now = getNowParts();
  const training = {
    id: editingTraining ? editingTraining.id : `tr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    date: result.date,
    createdAt: editingTraining ? editingTraining.createdAt : now.iso,
    name,
    thousand: latestThousand.value,
    totalKm,
    blocks,
    // Volume/eccentrico del solo giorno di forza (esercizi, non i blocchi di
    // corsa già contati sopra): un riepilogo congelato, vedi masterTrainingCardMarkup.
    strengthVolume: exerciseOnlyTotals.volume,
    strengthEccentrico: exerciseOnlyTotals.eccentrico,
    // Configurazione "grezza" (non congelata in stime/tempi fatti), per
    // poterlo riaprire nel simulatore e modificarlo — vedi handleMasterTrainingEdit.
    rawBlocks: JSON.parse(JSON.stringify(state.blocks)),
    rawStrength: JSON.parse(JSON.stringify(state.strength)),
  };
  const trainings = editingTraining
    ? (entry.trainings || []).map((t) => (t.id === editingTraining.id ? training : t))
    : [...(entry.trainings || []), training];
  entries[index] = { ...entry, trainings };
  await saveMaster(entries);
  state.savedTrainingId = training.id;
  state.compare = false;
  state.editingTrainingId = null;
  renderMaster();
  showToast(editingTraining ? 'Allenamento aggiornato!' : 'Allenamento salvato!');
}

// Riapre nel simulatore un allenamento già salvato (blocchi + giorno di
// forza, configurazione grezza non congelata — vedi rawBlocks/rawStrength):
// "Salva allenamento" aggiornerà questa stessa voce invece di crearne una
// nuova, finché non si annulla chiudendo la card o cambiando atleta.
function handleMasterTrainingEdit(button) {
  const card = button.closest('.athlete-item');
  const athleteId = card.dataset.id;
  const entry = getMaster().find((e) => e.id === athleteId);
  const training = entry && (entry.trainings || []).find((t) => t.id === button.dataset.train);
  if (!training) {
    return;
  }
  const state = masterSeriesGetState(athleteId);
  // Un allenamento salvato prima che esistesse rawBlocks non ha mai avuto
  // un vero gapBefore (quello vive solo sul blocco "vivo" del simulatore,
  // mai congelato in training.blocks): va inventato qui, altrimenti
  // masterSeriesGapDeductionKm esplode al primo render leggendo
  // gapBefore.recDigits da un blocco che non ce l'ha — lasciava la card
  // vuota perché l'intero render falliva a metà, non solo quel blocco.
  state.blocks = training.rawBlocks
    ? JSON.parse(JSON.stringify(training.rawBlocks))
    : training.blocks.filter((b) => b.kind !== 'repeat').map((b) => ({
      ...b,
      gapBefore: b.gapBefore || { skip: false, recDigits: '200', recActive: false },
    }));
  state.strength = training.rawStrength
    ? JSON.parse(JSON.stringify(training.rawStrength))
    : masterSeriesDefaultStrength();
  state.showResults = false;
  state.savedTrainingId = null;
  state.compare = false;
  state.editingTrainingId = training.id;
  masterExpandedPanels.add(athleteId);
  renderMaster();
  const freshCard = document.querySelector(`.athlete-item[data-id="${athleteId}"]`);
  if (freshCard) {
    scrollCardIntoView(freshCard);
  }
}

async function handleMasterTrainingDelete(button) {
  const card = button.closest('.athlete-item');
  const confirmed = await showConfirm('Eliminare questo allenamento?', {
    detail: "L'operazione non è reversibile.",
    confirmText: 'Elimina',
  });
  if (!confirmed) {
    return;
  }
  const entries = getMaster();
  const index = entries.findIndex((entry) => entry.id === card.dataset.id);
  if (index === -1) {
    return;
  }
  entries[index] = { ...entries[index], trainings: (entries[index].trainings || []).filter((t) => t.id !== button.dataset.train) };
  await saveMaster(entries);
  renderMaster();
  showToast('Eliminato!');
}

// Tempo fatto digitato: aggiorna la maschera, salva il valore (senza rifare
// il render, altrimenti si perde il focus a ogni tasto) e colora il campo.
function handleMasterTrainingDoneInput(input) {
  const shown = Number(input.dataset.shown);
  input.dataset.digits = input.value.replace(/[^0-9]/g, '').slice(0, mtrainMaxDigits(shown));
  input.value = mtrainFormatDone(input.dataset.digits, shown);
  const end = input.value.length;
  input.setSelectionRange(end, end);
  mtrainStoreDone(input);
}

function mtrainStoreDone(input) {
  const shown = Number(input.dataset.shown);
  const card = input.closest('.athlete-item');
  const entries = getMaster();
  const index = entries.findIndex((entry) => entry.id === card.dataset.id);
  if (index === -1) {
    return;
  }
  const parsed = mtrainParseDone(input.dataset.digits, shown);
  const trainings = (entries[index].trainings || []).map((training) => {
    if (training.id !== input.dataset.train) {
      return training;
    }
    return {
      ...training,
      blocks: training.blocks.map((block) => {
        if (block.id !== input.dataset.block) {
          return block;
        }
        const list = [...(block.done[input.dataset.di] || [])];
        list[Number(input.dataset.rep)] = parsed === null ? null : parsed;
        return { ...block, done: { ...block.done, [input.dataset.di]: list } };
      }),
    };
  });
  entries[index] = { ...entries[index], trainings };
  saveMaster(entries);

  const status = mtrainInputStatus(parsed, shown);
  input.classList.toggle('is-ok', status === 'ok');
  input.classList.toggle('is-bad', status === 'bad');
  // Lo stesso tempo può comparire anche nello storico (o nel simulatore):
  // si tengono allineati senza rifare il render.
  card.querySelectorAll(`.mtrain-done-input[data-train="${input.dataset.train}"][data-block="${input.dataset.block}"][data-di="${input.dataset.di}"][data-rep="${input.dataset.rep}"]`).forEach((other) => {
    if (other === input) {
      return;
    }
    other.dataset.digits = input.dataset.digits;
    other.value = input.value;
    other.classList.toggle('is-ok', status === 'ok');
    other.classList.toggle('is-bad', status === 'bad');
  });
}

// Simulatore ripetute (sezione "Allenamenti"): non più le 5 tile a
// volume/recupero fissi (2 km, 1'30") del vecchio gruppo "Ripetute", ma
// mantiene la stessa etichetta arancio maiuscola. Ritorna un
// .mtest-proj-group già completo (non serve un .mtest-combined attorno,
// è la prima cosa nella sezione).
function masterSeriesBuilderMarkup(entry) {
  const latestThousand = entry.thousandTests.length ? entry.thousandTests[entry.thousandTests.length - 1] : null;
  const T = latestThousand ? RipeteCalc.parseThousand(latestThousand.value) : null;
  if (!T) {
    return `
      <div class="mtest-proj-group mseries-proj-group">
        <span class="mtest-proj-group-label mtest-proj-group-label-thousand">Ripetute</span>
        <div class="mtest-combined-hint mtest-combined-hint-thousand">Per usare il simulatore delle ripetute fai il test sul 1000.</div>
      </div>
    `;
  }

  const state = masterSeriesGetState(entry.id);
  const vam = masterAthleteVam(entry);
  // Un blocco "×N" (vedi masterSeriesDefaultBlock) resta UN box nell'editor
  // (blocksMarkup, in fondo alla funzione — usa ancora state.blocks diretto),
  // ma per calcolo/risultati/salvataggio si separa nei suoi N blocchi veri
  // e propri, ciascuno con la sua pausa — vedi masterSeriesExpandGroupedBlocks.
  const expandedBlocks = masterSeriesExpandGroupedBlocks(state.blocks);
  const totalMeters = expandedBlocks.reduce((sum, block) => sum + masterSeriesBlockVolume(block), 0);
  const totalReps = expandedBlocks.reduce((sum, block) => sum + masterSeriesBlockRepCount(block), 0);
  // Le pause lunghe tra i blocchi riducono il volume usato nel calcolo del
  // passo (non quello mostrato come volume "reale" della seduta) — vedi
  // masterSeriesGapDeductionKm. Sottratto solo dal secondo blocco in poi:
  // il primo non ha un "prima" a cui applicare una pausa.
  const gapDeductionKm = expandedBlocks.slice(1).reduce((sum, block) => sum + (block.gapBefore ? masterSeriesGapDeductionKm(block.gapBefore) : 0), 0);
  const restDeductionKm = masterSeriesRestDeductionKm(expandedBlocks, state.strength.items);
  // "Giorno di forza": salite/gradoni/balzi si sommano al volume usato nel
  // calcolo del passo, come se fossero altre ripetute — non al volume
  // "reale" della seduta mostrato come ripetute vere e proprie.
  const strengthKm = masterSeriesStrengthVolumeMeters(state.strength) / 1000;
  const rawKm = totalMeters / 1000;
  const totalKm = Math.max(0, rawKm - gapDeductionKm - restDeductionKm + strengthKm);
  // I "blocchi di corsa" del giorno di forza sono ripetute vere e proprie
  // (stesso oggetto, vedi masterSeriesDefaultStrengthRepeat): servono sia
  // nei risultati (previsione di tempo) sia nel grafico, in entrambi i casi
  // mentre si costruisce la serie e dopo "Calcola serie" — vedi sotto.
  // Possono anche loro essere un gruppo "×N" (stesso meccanismo dei blocchi
  // normali).
  const repeatItems = state.strength.enabled
    ? masterSeriesExpandGroupedBlocks(state.strength.items.filter((item) => item.kind === 'repeat'))
    : [];
  // Grafico a barre della struttura della serie (vedi
  // masterSeriesWorkoutChartSegments): già visibile mentre si costruisce,
  // non solo dopo "Calcola serie" — come l'anteprima di Garmin Connect
  // allegata in conversazione, che mostra le fasi colorate fin da subito.
  const chartMarkup = masterSeriesWorkoutChartMarkup(masterSeriesWorkoutChartSegments([...repeatItems, ...expandedBlocks]));

  // Dopo "Calcola serie" i blocchi da compilare (e i pulsanti per costruirli)
  // spariscono: restano solo il risultato e il totale, con un'icona reload
  // per tornare a modificare la serie invece di tenere tutto sempre visibile
  // — altrimenti con più blocchi il riepilogo si perdeva in mezzo agli input.
  if (state.showResults) {
    const savedTraining = state.savedTrainingId
      ? (entry.trainings || []).find((training) => training.id === state.savedTrainingId) || null
      : null;
    const compareOn = !!(savedTraining && state.compare);
    // Riposo/fartlek/curve non hanno un volume/ripetute reali: con SOLO
    // uno di questi (vedi masterSeriesMode) non ha senso mostrare
    // "Volume: 0,00 km (0 ripetute)".
    const hasBlocks = expandedBlocks.some((block) => block.kind !== 'rest' && block.kind !== 'fartlek' && block.kind !== 'curve');
    const strengthRestItems = state.strength.enabled ? state.strength.items.filter((item) => item.kind === 'rest') : [];
    const volumeSuffixParts = [];
    if (gapDeductionKm > 0) {
      volumeSuffixParts.push('pause lunghe');
    }
    if (restDeductionKm > 0) {
      volumeSuffixParts.push('riposo');
    }
    if (strengthKm > 0) {
      volumeSuffixParts.push(`+${strengthKm.toFixed(2).replace('.', ',')} km giorno di forza`);
    }
    const usedVolumeSuffix = volumeSuffixParts.length
      ? ` → <b>${totalKm.toFixed(2).replace('.', ',')} km</b> usati (${volumeSuffixParts.join(', ')})`
      : '';
    // Solo giorno di forza (nessun blocco di ripetute vere e proprie): niente
    // da prevedere/mostrare come tempi, basta il riepilogo volume+eccentrico
    // del giorno di forza stesso — altrimenti sotto "Calcola serie" restava
    // solo un "0 ripetute" vuoto, e il giorno di forza spariva dalla vista.
    const { volumeLine: strengthVolumeLine, eccentricLine: strengthEccentricLine } = state.strength.enabled
      ? masterSeriesStrengthSummaryLines(state.strength)
      : { volumeLine: '', eccentricLine: '' };
    return `
      <div class="mtest-proj-group mseries-proj-group">
        <span class="mtest-proj-group-label mtest-proj-group-label-thousand">Ripetute</span>
        <div class="mseries-results">
          <div class="mseries-total-row">
            ${hasBlocks
              ? `<div class="mseries-total">Volume: <b>${rawKm.toFixed(2).replace('.', ',')} km</b> (${totalReps} ripetute)${usedVolumeSuffix}</div>`
              : strengthVolumeLine}
            <button type="button" class="mseries-reload-btn" data-id="${entry.id}" aria-label="Modifica allenamento" title="Modifica allenamento">✎</button>
          </div>
          ${chartMarkup}
          ${state.strength.enabled ? strengthEccentricLine : ''}
          ${repeatItems.map((item) => {
            // Stesso compare dei blocchi normali sotto: senza, "Confronta" sui
            // blocchi di corsa del giorno di forza mostrava "Salva risultati"
            // ma nessun campo per i tempi fatti (compare era sempre null qui).
            const compare = compareOn ? { training: savedTraining, savedBlock: savedTraining.blocks.find((b) => b.id === item.id) } : null;
            return `
            <div class="mseries-strength-repeat-result">
              <div class="mseries-strength-repeat-label">Blocco di corsa</div>
              ${masterSeriesResultBlockMarkup(item, T, totalKm, compare, vam)}
            </div>
          `;
          }).join('')}
          ${strengthRestItems.map((item) => masterSeriesResultRestMarkup(item)).join('')}
          ${expandedBlocks.length ? expandedBlocks.map((block, index) => {
            if (block.kind === 'rest') {
              return masterSeriesResultRestMarkup(block);
            }
            if (block.kind === 'fartlek') {
              return `${index > 0 ? masterSeriesResultGapMarkup(block) : ''}${masterSeriesResultFartlekMarkup(block)}`;
            }
            if (block.kind === 'curve') {
              return `${index > 0 ? masterSeriesResultGapMarkup(block) : ''}${masterSeriesResultCurveMarkup(block)}`;
            }
            const compare = compareOn ? { training: savedTraining, savedBlock: savedTraining.blocks.find((b) => b.id === block.id) } : null;
            return `${index > 0 ? masterSeriesResultGapMarkup(block) : ''}${masterSeriesResultBlockMarkup(block, T, totalKm, compare, vam)}`;
          }).join('') : ''}
          ${savedTraining
            ? (compareOn
              ? `<button type="button" class="mseries-finish-btn" data-id="${entry.id}">${MTEST_CHECK_ICON} Salva risultati</button>`
              : `<button type="button" class="mseries-compare-btn" data-id="${entry.id}">Confronta</button>`)
            : `<button type="button" class="mseries-save-btn" data-id="${entry.id}">${MTEST_CHECK_ICON} ${state.editingTrainingId ? 'Aggiorna allenamento' : 'Salva allenamento'}</button>`}
          ${state.editingTrainingId ? `<button type="button" class="mseries-cancel-edit-btn" data-id="${entry.id}">Annulla modifica</button>` : ''}
        </div>
      </div>
    `;
  }

  // Fartlek/curve: un solo blocco esclusivo (niente "Aggiungi blocco" da
  // tenere intorno) — vedi masterSeriesMode. Il pulsante Elimina sparisce,
  // si torna a "Ripetute" (o un'altra modalità) dal selettore sopra, non
  // cancellando il blocco a mano. Forza: niente blocchi di ripetute propri,
  // solo gli esercizi/blocchi di corsa dentro masterSeriesStrengthMarkup.
  const mode = masterSeriesMode(state);
  const blocksMarkup = mode === 'forza' ? '' : state.blocks
    .map((block, index) => masterSeriesBlockUnitMarkup(block, index, vam, mode === 'ripetute' && index !== 0))
    .join('');

  // Niente più "Aggiungi riposo" nel markup sotto: ogni blocco dal secondo
  // in poi ha già il suo "recupero tra i blocchi" automatico (vedi
  // masterSeriesGapMarkup), un riposo esplicito a parte era ridondante —
  // vedi la conversazione. masterSeriesRestMarkup/masterSeriesDefaultRest
  // restano comunque: servono a mostrare/cancellare un riposo di un
  // allenamento salvato PRIMA di questo cambio, riaperto in modifica.
  return `
    <div class="mtest-proj-group mseries-proj-group">
      <span class="mtest-proj-group-label mtest-proj-group-label-thousand">Ripetute</span>
      ${masterSeriesModeMarkup(entry.id, mode)}
      ${masterSeriesStrengthMarkup(state.strength, vam)}
      ${chartMarkup}
      <div class="mseries-blocks">${blocksMarkup}</div>
      ${mode !== 'ripetute' ? '' : `
        <div class="mseries-add-row">
          <button type="button" class="mseries-add-block-btn" data-id="${entry.id}">${MTEST_PLUS_ICON} Aggiungi blocco</button>
          ${masterSeriesBlockClipboard ? `<button type="button" class="mseries-block-paste-btn" data-id="${entry.id}">${MTEST_COPY_ICON} Incolla</button>` : ''}
        </div>
      `}
      <button type="button" class="mseries-calc-btn" data-id="${entry.id}">Calcola serie</button>
      ${state.editingTrainingId ? `<button type="button" class="mseries-cancel-edit-btn" data-id="${entry.id}">Annulla modifica</button>` : ''}
    </div>
  `;
}

// Per la VAM, oltre a poterla scrivere direttamente, si può calcolarla dai
// metri percorsi in 6 minuti (com'è più comodo rilevare il test sul campo):
// VAM = metri / 100 (equivalente a metri × 10 / 1000), arrotondata al decimo.
// La VAM si inserisce solo passando dai metri percorsi in 6 minuti (più
// comodo da rilevare durante un test sul campo): una riga alla volta — prima
// i metri + calcolatrice, poi il risultato in km/h con spunta (salva) e
// reload (ricalcola) sotto. Il valore vero e proprio vive in un input
// nascosto, così handleMasterTestSave non deve sapere come ci si è arrivati.
// Usate solo per il primo inserimento (mode null) e per la matita (mode
// 'edit', corregge un errore sull'ultima prova) — "Ripeti test" ora vive
// fuori dal riquadro grigio con un proprio form compatto, vedi
// masterTestRepeatFormMarkup. Annulla è una x a icona (non testo, altrimenti
// non ci sta) presente su entrambe le righe della VAM, così resta
// raggiungibile anche passando dal risultato ai metri via "Ricalcola".
// Icona "i" in alto a dx dentro il riquadro (vuoto o compilato) del test:
// spiega di cosa si tratta, cosa se ne ricava e ogni quanto ripeterlo.
function masterTestInfoButtonMarkup(testKey) {
  const info = MASTER_TEST_INFO[testKey];
  return `<button type="button" class="mtest-box-info-btn" data-test="${testKey}" aria-label="${escapeHtml(info.title)}" title="${escapeHtml(info.title)}">${MTEST_INFO_ICON}</button>`;
}

function masterMetersFormMarkup(testKey, prefill, mode) {
  const config = MASTER_METERS_TESTS[testKey];
  const startWithResult = mode === 'edit';
  const value = startWithResult && prefill ? prefill.value : '';
  const digits = value.replace(/[^0-9]/g, '').slice(0, 4);
  const meters = startWithResult && prefill && prefill.meters ? prefill.meters : '';
  const extraLabel = startWithResult && prefill ? masterMetersTestExtraLabel(testKey, prefill) : '';
  const cancelBtn = mode ? `<button type="button" class="mtest-icon-btn mtest-icon-btn-ghost mtest-cancel-btn" data-test="${testKey}" aria-label="Annulla" title="Annulla">${MTEST_CLOSE_ICON}</button>` : '';
  return `
    <div class="mtest-block mtest-empty-block" data-test="${testKey}">
      ${masterTestInfoButtonMarkup(testKey)}
      <span class="mtest-block-label">${escapeHtml(MASTER_TEST_TITLES[testKey])}</span>
      <span class="mtest-meters-label"${startWithResult ? ' hidden' : ''}>${config.metersLabel}</span>
      <div class="calc-input-row mtest-meters-row"${startWithResult ? ' hidden' : ''}>
        <input type="text" inputmode="numeric" autocomplete="off" class="calc-input mtest-meters-input" placeholder="1500" />
        <button type="button" class="mtest-icon-btn mtest-icon-btn-primary mtest-calc-btn" data-test="${testKey}" aria-label="${config.calcLabel}" title="${config.calcLabel}">${MTEST_CALC_ICON}</button>
        ${cancelBtn}
      </div>
      <div class="mtest-vam-result-row"${startWithResult ? '' : ' hidden'}>
        <span class="mtest-calc-result"><b class="mtest-calc-result-val">${escapeHtml(value || '—')}</b> km/h<span class="mtest-calc-result-extra"${extraLabel ? '' : ' hidden'}>${escapeHtml(extraLabel)}</span></span>
        <div class="mtest-calc-actions-row">
          <button type="button" class="mtest-icon-btn mtest-icon-btn-primary mtest-save-btn" data-test="${testKey}" aria-label="Salva" title="Salva">${MTEST_CHECK_ICON}</button>
          <button type="button" class="mtest-icon-btn mtest-icon-btn-ghost mtest-calc-reset-btn" data-test="${testKey}" aria-label="Ricalcola" title="Ricalcola">${MTEST_RELOAD_ICON}</button>
          ${cancelBtn}
        </div>
      </div>
      <input type="text" hidden class="mtest-input" data-test="${testKey}" data-digits="${digits}" data-meters="${meters}" value="${escapeHtml(value)}" />
    </div>
  `;
}

// "Min e sec" sotto al titolo fa occupare al riquadro del Tempo sul 1000 lo
// stesso spazio (etichetta + riga input) del riquadro della VAM.
function masterTestFormMarkup(testKey, prefill, mode) {
  if (MASTER_METERS_TESTS[testKey]) {
    return masterMetersFormMarkup(testKey, prefill, mode);
  }
  const value = prefill ? prefill.value : '';
  const digits = value.replace(/[^0-9]/g, '').slice(0, 4);
  const cancelBtn = mode ? `<button type="button" class="mtest-icon-btn mtest-icon-btn-ghost mtest-cancel-btn" data-test="${testKey}" aria-label="Annulla" title="Annulla">${MTEST_CLOSE_ICON}</button>` : '';
  return `
    <div class="mtest-block mtest-empty-block" data-test="${testKey}">
      ${masterTestInfoButtonMarkup(testKey)}
      <span class="mtest-block-label">${escapeHtml(MASTER_TEST_TITLES[testKey])}</span>
      <span class="mtest-meters-label">Min e sec</span>
      <div class="calc-input-row">
        <input type="text" inputmode="numeric" autocomplete="off" class="calc-input mtest-input" data-test="${testKey}" data-digits="${digits}" value="${escapeHtml(value)}" placeholder="4'00&quot;" />
        <button type="button" class="mtest-icon-btn mtest-icon-btn-primary mtest-save-btn" data-test="${testKey}" aria-label="Salva" title="Salva">${MTEST_CHECK_ICON}</button>
        ${cancelBtn}
      </div>
    </div>
  `;
}

// Ultima prova: valore grande in bold con matita/cestino ancorati a destra
// sulla stessa riga, data sotto.
function masterTestLatestEntryMarkup(testKey, test) {
  const displayValue = masterTestDisplayValue(testKey, test);
  return `
    <div class="mtest-latest-entry">
      <div class="mtest-latest-row">
        <span class="mtest-compact-value">${escapeHtml(displayValue)}</span>
        <div class="mtest-compact-actions">
          <button type="button" class="mtest-edit-btn" data-test="${testKey}" aria-label="Modifica risultato">✎</button>
          <button type="button" class="mtest-entry-del" data-test="${testKey}" data-id="${escapeHtml(test.id)}" aria-label="Elimina questa prova">${MTEST_DEL_ICON}</button>
        </div>
      </div>
      <span class="mtest-compact-date">${masterMetersTestExtraLabel(testKey, test) ? `${escapeHtml(masterMetersTestExtraLabel(testKey, test))} · ` : ''}${escapeHtml(test.date)}</span>
    </div>
  `;
}

// Prove precedenti: valore piccolo non in bold, data e cestino ancorati a
// destra sulla stessa riga — nessuna matita (si corregge solo l'ultima).
function masterTestOlderEntryMarkup(testKey, test) {
  const displayValue = masterTestDisplayValue(testKey, test);
  return `
    <div class="mtest-older-entry">
      <div class="mtest-older-row">
        <span class="mtest-older-value">${escapeHtml(displayValue)}</span>
        <button type="button" class="mtest-entry-del" data-test="${testKey}" data-id="${escapeHtml(test.id)}" aria-label="Elimina questa prova">${MTEST_DEL_ICON}</button>
      </div>
      <span class="mtest-older-date">${masterMetersTestExtraLabel(testKey, test) ? `${escapeHtml(masterMetersTestExtraLabel(testKey, test))} · ` : ''}${escapeHtml(test.date)}</span>
    </div>
  `;
}

// Riquadro grigio di un binario (una per test, affiancate): il form solo se
// vuoto o in modifica (matita, mode 'edit' — corregge l'ultima prova).
// "Ripeti test" (mode 'repeat') NON tocca questo riquadro: resta con lo
// stato attuale visibile, il suo form compatto vive fuori, al posto del
// pulsante "Ripeti test" (vedi masterTestRepeatMarkup) — così si vede sempre
// cosa si sta per sostituire. Il grafico sta a piena larghezza sotto
// entrambe le colonne (vedi masterTestChartSectionMarkup), troppo stretto
// per starci dentro.
function masterTestColumnMarkup(entry, testKey) {
  const tests = entry[`${testKey}Tests`] || [];
  const editKey = `${entry.id}:${testKey}`;
  const mode = masterTestEditing.get(editKey);
  if (mode === 'edit') {
    const prefill = tests.length ? tests[tests.length - 1] : null;
    return masterTestFormMarkup(testKey, prefill, mode);
  }
  if (!tests.length) {
    return masterTestFormMarkup(testKey, null, null);
  }
  const latest = tests[tests.length - 1];
  const older = tests.slice(0, -1).reverse();
  const historyKey = `hist-${testKey}`;
  const historyMarkup = older.length
    ? `
      <details class="mtest-history" data-section-key="${historyKey}"${masterSectionIsOpen(entry.id, historyKey, false) ? ' open' : ''}>
        <summary class="mtest-history-summary">Storico (${older.length})</summary>
        ${older.map((t) => masterTestOlderEntryMarkup(testKey, t)).join('')}
      </details>`
    : '';
  return `
    <div class="mtest-compact-wrap" data-test="${testKey}">
      ${masterTestInfoButtonMarkup(testKey)}
      <span class="mtest-block-label">${escapeHtml(MASTER_TEST_TITLES[testKey])}</span>
      ${masterTestLatestEntryMarkup(testKey, latest)}
      ${historyMarkup}
    </div>
  `;
}

// Form compatto di "Ripeti test", senza etichetta (il riquadro sopra la
// mostra già): stesse due fasi della VAM (metri+calcolatrice, poi
// risultato+salva/ricalcola), riga sola per il Tempo sul 1000.
function masterTestRepeatFormMarkup(testKey) {
  const metersConfig = MASTER_METERS_TESTS[testKey];
  if (metersConfig) {
    return `
      <div class="mtest-repeat-form" data-test="${testKey}">
        <div class="calc-input-row mtest-meters-row">
          <input type="text" inputmode="numeric" autocomplete="off" class="calc-input mtest-meters-input" placeholder="1500" />
          <button type="button" class="mtest-icon-btn mtest-icon-btn-primary mtest-calc-btn" data-test="${testKey}" aria-label="${metersConfig.calcLabel}" title="${metersConfig.calcLabel}">${MTEST_CALC_ICON}</button>
          <button type="button" class="mtest-icon-btn mtest-icon-btn-ghost mtest-cancel-btn" data-test="${testKey}" aria-label="Annulla" title="Annulla">${MTEST_CLOSE_ICON}</button>
        </div>
        <div class="mtest-vam-result-row" hidden>
          <span class="mtest-calc-result"><b class="mtest-calc-result-val">—</b> km/h<span class="mtest-calc-result-extra" hidden></span></span>
          <div class="mtest-calc-actions-row">
            <button type="button" class="mtest-icon-btn mtest-icon-btn-primary mtest-save-btn" data-test="${testKey}" aria-label="Salva" title="Salva">${MTEST_CHECK_ICON}</button>
            <button type="button" class="mtest-icon-btn mtest-icon-btn-ghost mtest-calc-reset-btn" data-test="${testKey}" aria-label="Ricalcola" title="Ricalcola">${MTEST_RELOAD_ICON}</button>
            <button type="button" class="mtest-icon-btn mtest-icon-btn-ghost mtest-cancel-btn" data-test="${testKey}" aria-label="Annulla" title="Annulla">${MTEST_CLOSE_ICON}</button>
          </div>
        </div>
        <input type="text" hidden class="mtest-input" data-test="${testKey}" data-digits="" data-meters="" value="" />
      </div>
    `;
  }
  return `
    <div class="mtest-repeat-form" data-test="${testKey}">
      <div class="calc-input-row">
        <input type="text" inputmode="numeric" autocomplete="off" class="calc-input mtest-input" data-test="${testKey}" data-digits="" value="" placeholder="4'00&quot;" />
        <button type="button" class="mtest-icon-btn mtest-icon-btn-primary mtest-save-btn" data-test="${testKey}" aria-label="Salva" title="Salva">${MTEST_CHECK_ICON}</button>
        <button type="button" class="mtest-icon-btn mtest-icon-btn-ghost mtest-cancel-btn" data-test="${testKey}" aria-label="Annulla" title="Annulla">${MTEST_CLOSE_ICON}</button>
      </div>
    </div>
  `;
}

// "Ripeti test" + icona info, fuori dal riquadro grigio, sotto — diventa il
// form compatto quando mode è 'repeat'; niente durante la modifica (mode
// 'edit', il form vive già nel riquadro sopra) o se il binario è vuoto.
// "Ripeti test" c'è sempre per entrambi i binari, anche quando uno dei due
// non ha ancora nessuna prova — in quel caso resta disabilitato (niente
// mode 'repeat' possibile senza un valore di partenza da ripetere) invece
// di lasciare un buco nella colonna, vedi .mtest-repeat-btn in styles.css
// per il doppio aspetto disabilitato/attivo.
function masterTestRepeatMarkup(entry, testKey) {
  const tests = entry[`${testKey}Tests`] || [];
  const mode = masterTestEditing.get(`${entry.id}:${testKey}`);
  if (mode === 'edit') {
    return '';
  }
  if (mode === 'repeat') {
    return masterTestRepeatFormMarkup(testKey);
  }
  if (!tests.length) {
    return `<button type="button" class="mtest-repeat-btn" data-test="${testKey}" disabled>Ripeti test</button>`;
  }
  return `<button type="button" class="mtest-repeat-btn" data-test="${testKey}">Ripeti test</button>`;
}

// Grafico dell'andamento, a piena larghezza sotto le due colonne — niente se
// il binario ha meno di due prove (buildMasterTestChart stessa già lo
// gestisce, ma evitiamo di aprire il wrapper per nulla). Resta visibile
// anche mentre si modifica o si ripete un test, perché i dati mostrati non
// cambiano finché non si salva.
function masterCombinedChartSectionMarkup(entry) {
  const chart = buildMasterCombinedChart(entry);
  return chart ? `<div class="mtest-chart-section">${chart}</div>` : '';
}

// Grafico unico sovrapposto per VAM e Tempo sul 1000, stesso schema (e stessa
// funzione modello) di buildResultsChart per corsa/salto in alto: due assi Y
// indipendenti (sinistro = Tempo sul 1000 in secondi, più basso è meglio,
// quindi in alto nel grafico; destro = VAM in km/h, più alto è meglio),
// stesso asse X (date) e legenda sotto invece di due grafici separati.
function buildMasterCombinedChart(entry) {
  const toPoints = (records, valueFn) => records
    .map((record) => ({ t: parseItDate(record.date), v: valueFn(record.value), date: record.date }))
    .filter((point) => point.t !== null && Number.isFinite(point.v) && point.v > 0)
    .sort((a, b) => a.t - b.t);

  const thousandPoints = toPoints(entry.thousandTests || [], (value) => RipeteCalc.parseThousand(value));
  const vamPoints = toPoints(entry.vamTests || [], (value) => MezzofondoCalc.parseVam(value));

  const hasThousand = thousandPoints.length >= 2;
  const hasVam = vamPoints.length >= 2;
  if (!hasThousand && !hasVam) {
    return '';
  }

  const uid = Math.random().toString(36).slice(2, 8);
  const W = 340;
  const H = 146;
  const mL = hasThousand ? 40 : 12;
  const mR = hasVam ? 36 : 12;
  const mT = 10;
  const mB = 26;
  const plotX = mL;
  const plotY = mT;
  const plotW = W - mL - mR;
  const plotH = H - mT - mB;

  const allTimes = [...thousandPoints, ...vamPoints].map((point) => point.t);
  const minT = Math.min(...allTimes);
  const maxT = Math.max(...allTimes);
  const spanT = maxT - minT;
  const xFor = (t, index, count) => (spanT === 0
    ? plotX + (count > 1 ? index / (count - 1) : 0.5) * plotW
    : plotX + ((t - minT) / spanT) * plotW);

  const scaleFor = (points, invert) => {
    const values = points.map((point) => point.v);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    const pad = (hi - lo) * 0.14 || hi * 0.06 || 1;
    lo -= pad;
    hi += pad;
    const span = hi - lo || 1;
    return {
      valueAtFraction: (fraction) => (invert ? lo + span * fraction : hi - span * fraction),
      yFor: (value) => {
        const norm = (value - lo) / span;
        const fraction = invert ? norm : 1 - norm;
        return plotY + fraction * plotH;
      },
    };
  };

  const seriesXs = (points) => {
    const count = points.length;
    const xs = points.map((point, index) => xFor(point.t, index, count));
    const minGap = Math.min(16, plotW / Math.max(1, count - 1));
    for (let i = 1; i < xs.length; i += 1) {
      if (xs[i] - xs[i - 1] < minGap) {
        xs[i] = xs[i - 1] + minGap;
      }
    }
    const first = xs[0];
    const last = xs[xs.length - 1];
    if (last > plotX + plotW || last - first < minGap * 0.75) {
      const range = last - first || 1;
      for (let i = 0; i < xs.length; i += 1) {
        xs[i] = plotX + ((xs[i] - first) / range) * plotW;
      }
    }
    return xs;
  };

  // yOffset: le due serie hanno assi indipendenti, quindi possono capitare
  // andamenti diversi che finiscono comunque proiettati sugli stessi pixel
  // (es. entrambe migliorano della stessa frazione del proprio range) — in
  // quel caso una riga coprirebbe l'altra. Un piccolo scarto verticale fisso
  // (pochi px su un grafico di ~110px di altezza) separa sempre le due
  // linee quando sono entrambe disegnate, impercettibile quando non
  // coincidono, senza dover rilevare la sovrapposizione caso per caso.
  const seriesSvg = (points, scale, color, yOffset = 0) => {
    const xs = seriesXs(points);
    const coords = points.map((point, index) => ({ x: xs[index], y: scale.yFor(point.v) + yOffset }));
    const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const dots = coords.map((c) => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3" fill="${color}"/>`).join('');
    return `<path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${dots}`;
  };

  const axisTicks = (scale, format, x, anchor, color) => [0, 0.5, 1].map((fraction) => {
    const value = scale.valueAtFraction(fraction);
    const y = plotY + plotH * fraction + 3;
    return `<text x="${x}" y="${y.toFixed(1)}" text-anchor="${anchor}" fill="${color}">${escapeHtml(format(value))}</text>`;
  }).join('');

  const dualOffset = (hasThousand && hasVam) ? 2 : 0;

  let thousandLayer = '';
  let thousandTicks = '';
  if (hasThousand) {
    const scale = scaleFor(thousandPoints, true); // tempo più basso = meglio -> in alto
    thousandLayer = seriesSvg(thousandPoints, scale, CHART_RUN_COLOR, -dualOffset);
    thousandTicks = axisTicks(scale, formatChartClock, mL - 5, 'end', CHART_RUN_COLOR);
  }

  let vamLayer = '';
  let vamTicks = '';
  if (hasVam) {
    const scale = scaleFor(vamPoints, false);
    vamLayer = seriesSvg(vamPoints, scale, CHART_JUMP_COLOR, dualOffset);
    vamTicks = axisTicks(scale, (v) => v.toFixed(1).replace('.', ','), W - mR + 5, 'start', CHART_JUMP_COLOR);
  }

  const datePoints = [...thousandPoints, ...vamPoints].sort((a, b) => a.t - b.t);
  const first = datePoints[0];
  const last = datePoints[datePoints.length - 1];
  const dateLabel = (point, anchor, x) => `<text x="${x}" y="${H - 15}" text-anchor="${anchor}" class="chart-axis-label">${escapeHtml(shortYearDate(point.date))}</text>`;
  const xLabels = first.date === last.date
    ? dateLabel(first, 'middle', plotX + plotW / 2)
    : dateLabel(first, 'start', plotX) + dateLabel(last, 'end', plotX + plotW);

  return `
    <div class="results-chart">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento di VAM e Tempo sul 1000 nel tempo">
        <defs>
          <pattern id="grid-min-${uid}" width="8" height="8" patternUnits="userSpaceOnUse">
            <path d="M8 0H0V8" fill="none" stroke="#e9edf3" stroke-width="1" />
          </pattern>
          <pattern id="grid-maj-${uid}" width="32" height="32" patternUnits="userSpaceOnUse">
            <rect width="32" height="32" fill="url(#grid-min-${uid})" />
            <path d="M32 0H0V32" fill="none" stroke="#dbe1ea" stroke-width="1" />
          </pattern>
        </defs>
        <rect x="${plotX}" y="${plotY}" width="${plotW}" height="${plotH}" fill="url(#grid-maj-${uid})" stroke="#d3dae4" stroke-width="1" />
        ${thousandLayer}
        ${vamLayer}
        ${thousandTicks}
        ${vamTicks}
        ${xLabels}
        <text x="${plotX + plotW / 2}" y="${H - 2}" text-anchor="middle" class="chart-axis-label">tempo</text>
      </svg>
      <div class="results-chart-legend">
        ${hasThousand ? `<span><i style="background:${CHART_RUN_COLOR}"></i>Tempo sul 1000</span>` : ''}
        ${hasVam ? `<span><i style="background:${CHART_JUMP_COLOR}"></i>VAM</span>` : ''}
      </div>
    </div>
  `;
}

// Diario allenamenti: uno solo per atleta (non per binario), tra le
// proiezioni sui lavori e "Ripeti test" — stesso componente delle note
// atleta/velocista.
function buildMasterNotesBlock(entry) {
  const notes = Array.isArray(entry.notes) ? entry.notes : [];
  const logMarkup = notes.length
    ? notes.map((note) => `
        <div class="notes-entry">
          <div class="notes-entry-text">${escapeHtml(note.text)}</div>
          <div class="notes-entry-date">${escapeHtml(note.savedAt)}</div>
        </div>
      `).join('')
    : '<div class="notes-empty">Nessun allenamento annotato</div>';
  return `
    <div class="notes-block mtest-notes" data-athlete-id="${escapeHtml(entry.id)}">
      <div class="notes-label">Note allenamenti</div>
      <div class="notes-log">${logMarkup}</div>
      <div class="notes-new">
        <textarea class="notes-input" rows="2" placeholder="Es. 5x400 in 1'35&quot;, buone sensazioni…"></textarea>
        <div class="notes-foot">
          <button type="button" class="notes-clear" aria-label="Cancella tutti gli allenamenti annotati" title="Cancella tutti gli allenamenti annotati" ${notes.length ? '' : 'hidden'}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" />
            </svg>
          </button>
          <button type="button" class="notes-btn" disabled>Salva</button>
        </div>
      </div>
    </div>
  `;
}

async function handleMasterTestNotesAdd(button) {
  const block = button.closest('.mtest-notes');
  if (!block) {
    return;
  }
  const input = block.querySelector('.notes-input');
  const text = input.value.trim();
  if (!text) {
    return;
  }

  const athleteId = block.dataset.athleteId;
  const entries = getMaster();
  const index = entries.findIndex((entry) => entry.id === athleteId);
  if (index === -1) {
    return;
  }

  const now = getNowParts();
  const stamp = `${shortYearDate(now.date)} ${now.time.slice(0, 5)}`;
  const newNote = { id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, text, savedAt: stamp };
  const current = Array.isArray(entries[index].notes) ? entries[index].notes : [];
  entries[index] = { ...entries[index], notes: [...current, newNote] };
  await saveMaster(entries);

  const log = block.querySelector('.notes-log');
  const empty = log.querySelector('.notes-empty');
  if (empty) {
    empty.remove();
  }
  const entryEl = document.createElement('div');
  entryEl.className = 'notes-entry';
  entryEl.innerHTML = `<div class="notes-entry-text">${escapeHtml(text)}</div><div class="notes-entry-date">${escapeHtml(stamp)}</div>`;
  log.appendChild(entryEl);
  log.scrollTop = log.scrollHeight;

  input.value = '';
  button.disabled = true;
  const clearButton = block.querySelector('.notes-clear');
  if (clearButton) {
    clearButton.hidden = false;
  }
  showToast('Annotazione aggiunta!');
}

async function handleMasterTestNotesClear(button) {
  const block = button.closest('.mtest-notes');
  if (!block) {
    return;
  }
  const athleteId = block.dataset.athleteId;
  const entries = getMaster();
  const index = entries.findIndex((entry) => entry.id === athleteId);
  if (index === -1) {
    return;
  }
  if (!(Array.isArray(entries[index].notes) && entries[index].notes.length)) {
    return;
  }

  const confirmed = await showConfirm('Cancellare tutti gli allenamenti annotati?', {
    detail: "L'operazione non è reversibile.",
    confirmText: 'Cancella',
  });
  if (!confirmed) {
    return;
  }

  entries[index] = { ...entries[index], notes: [] };
  await saveMaster(entries);

  block.querySelector('.notes-log').innerHTML = '<div class="notes-empty">Nessun allenamento annotato</div>';
  button.hidden = true;
  showToast('Annotazioni cancellate!');
}

// Proiezioni sui lavori raggruppate: ripetute (dal Tempo sul 1000) + zone di
// ritmo rigenerante/lenta/lunga/media/soglia/2000/1000 (dalla VAM). La VAM
// usa la prova diretta se c'è, altrimenti la ricava dal Tempo sul 1000 —
// così anche un solo binario compilato basta per avere le zone di ritmo.
// "Proiezioni sui lavori": prima i Ritmi (dalla VAM), poi le Ripetute — che
// non sono più le 5 tile a volume/recupero fissi (2 km, 1'30") ma il
// simulatore stesso (masterSeriesBuilderMarkup), con la stessa etichetta
// arancio maiuscola che il gruppo fisso aveva prima. Il simulatore richiede
// solo il Tempo sul 1000 (gestisce da sé l'avviso se manca), quindi il suo
// gruppo c'è sempre; l'intero blocco sparisce solo se manca anche la VAM
// (diretta o stimata) e quindi non c'è nulla da mostrare per i Ritmi.
// Gruppo "Ritmi" (zone dalla VAM), sezione "Test": prima viveva insieme al
// simulatore sotto "Proiezioni sui lavori", ora quel titolo non serve più
// (la sezione "Test" già dice di cosa si tratta) e "Ripetute"/il simulatore
// è passato alla sezione "Allenamenti" — vedi masterSeriesBuilderMarkup.
function masterRitmiSectionMarkup(entry) {
  const latestThousand = entry.thousandTests.length ? entry.thousandTests[entry.thousandTests.length - 1] : null;
  const latestVam = entry.vamTests.length ? entry.vamTests[entry.vamTests.length - 1] : null;

  const vam = latestVam
    ? MezzofondoCalc.parseVam(latestVam.value)
    : (latestThousand ? MezzofondoCalc.parseThousandToVam(latestThousand.value) : null);
  if (!vam) {
    return '';
  }
  // Se c'è il test soglia, il suo passo (misurato) prende il posto di quello
  // stimato dalla VAM, con il bordo verde per distinguerlo. Gli altri tile
  // restano invece legati alla fonte della VAM: bordo viola se è un test
  // diretto, arancio (come le ripetute) se è solo stimata dal Tempo sul
  // 1000 — prima erano sempre viola anche quando stimata, un refuso.
  const latestSoglia = entry.sogliaTests && entry.sogliaTests.length ? entry.sogliaTests[entry.sogliaTests.length - 1] : null;
  const sogliaPaceMin = latestSoglia ? masterSogliaPaceMin(latestSoglia) : null;
  const vamTileClass = latestVam ? 'calc-out-tile-vam' : 'calc-out-tile-thousand';
  const zoneTiles = MezzofondoCalc.pacesForVam(vam)
    .map(({ label, minutes }) => {
      const measured = label === 'Soglia' && sogliaPaceMin;
      return `<div class="calc-out-tile ${measured ? 'calc-out-tile-soglia' : vamTileClass}"><b>${escapeHtml(MezzofondoCalc.formatPace(measured ? sogliaPaceMin : minutes))}</b><span>${escapeHtml(label)}</span></div>`;
    })
    .join('');
  // La frase sotto i tile spiega sempre la fonte, non solo quando si stima
  // dal 1000: se la Soglia è misurata a parte, lo dice esplicitamente,
  // perché a differenza degli altri tile non segue la fonte della VAM.
  const sogliaNote = latestSoglia && sogliaPaceMin ? ' Il valore di Soglia è invece preso direttamente dal test di soglia.' : '';
  const vamHint = !latestVam
    ? `<div class="mtest-combined-hint mtest-combined-hint-thousand">Ritmi stimati dal Tempo sul 1000: fai anche il test della VAM per un valore più preciso.${sogliaNote}</div>`
    : `<div class="mtest-combined-hint mtest-combined-hint-vam">Ritmi stimati dal test della VAM.${sogliaNote}</div>`;

  return `
    <div class="mtest-proj-group mtest-ritmi-group">
      <span class="mtest-proj-group-label mtest-proj-group-label-vam">Ritmi</span>
      <div class="calc-output">${zoneTiles}</div>
      ${vamHint}
    </div>
  `;
}

// Nota fissa in fondo alla sezione "Test": quali test fare, in che ordine e
// come distribuirli nella settimana.
function masterTestsNoteMarkup() {
  return `
    <div class="mtest-note">
      <div class="mtest-note-title">Come organizzare i test</div>
      <p>Non occorre fare tutti e tre i test, possiamo anche limitarci a due:</p>
      <ul>
        <li><b>Fondista o maratoneta</b> → <span class="mtest-note-soglia">soglia</span> + <span class="mtest-note-thousand">1000</span> (la VAM la stimi dal 1000)</li>
        <li><b>Mezzofondista</b> → <span class="mtest-note-vam">VAM</span> + <span class="mtest-note-thousand">1000</span> (la soglia la stimi dalla VAM)</li>
      </ul>
      <p>Se proprio ti servono tutti e tre, spalmali su due settimane invece che su una:</p>
      <div class="mtest-note-schedule">
        <span>Settimana 1, martedì</span><b class="mtest-note-thousand">1000 massimale</b>
        <span>Settimana 1, sabato</span><b class="mtest-note-vam">VAM (6 minuti)</b>
        <span>Settimana 2, mercoledì</span><b class="mtest-note-soglia">soglia (30 minuti)</b>
      </div>
      <p>Il test sui 1000 va per primo perché è quello che più risente della stanchezza residua e delle gambe non fresche: se lo fai per ultimo lo sottostimi, e siccome è il riferimento delle ripetute ti sbagli tutta la tabella. La VAM tollera meglio qualche scoria. La soglia è quella meno sensibile alla freschezza in assoluto — dipende da un sistema che si esaurisce poco — ma lascia più stanchezza dietro di sé, quindi sta bene in fondo.</p>
      <p>La settimana dei test va trattata come una settimana di scarico, non aggiunta a un carico normale. Niente lavori duri oltre ai test, chilometraggio ridotto del 20-30%. Altrimenti misuri la fatica, non la forma.</p>
      <p>Quando si replica un test, cerca di ricreare le stesse condizioni e non cambiare i giorni: martedì con martedì, sabato con sabato etc.</p>
    </div>
  `;
}

// Rapporto vSoglia / VAM (solo se ci sono entrambi i test, la VAM misurata
// e non quella stimata dal 1000): sotto 0,85 poca resistenza specifica, sopra
// 0,92 molto allenato alla soglia ma con poco tetto aerobico — indica dove
// intervenire. Tra i due valori è nella norma.
function masterSogliaRatioMarkup(entry) {
  const latestSoglia = entry.sogliaTests && entry.sogliaTests.length ? entry.sogliaTests[entry.sogliaTests.length - 1] : null;
  const latestVam = entry.vamTests && entry.vamTests.length ? entry.vamTests[entry.vamTests.length - 1] : null;
  const vSoglia = latestSoglia ? MezzofondoCalc.parseVam(latestSoglia.value) : null;
  const vam = latestVam ? MezzofondoCalc.parseVam(latestVam.value) : null;
  if (!vSoglia || !vam) {
    return '';
  }
  const ratio = vSoglia / vam;
  const ratioLabel = ratio.toFixed(2).replace('.', ',');
  let status = 'Nella norma (tra 0,85 e 0,92).';
  let statusClass = 'ok';
  if (ratio < 0.85) {
    status = 'Sotto 0,85: poca resistenza specifica.';
    statusClass = 'low';
  } else if (ratio > 0.92) {
    status = 'Sopra 0,92: molto allenato alla soglia ma con poco tetto aerobico.';
    statusClass = 'high';
  }
  return `
    <div class="mtest-ratio mtest-ratio-${statusClass}">
      <div class="mtest-ratio-head">
        <span class="mtest-ratio-label">Rapporto Soglia / VAM</span>
        <b class="mtest-ratio-value">${ratioLabel}</b>
      </div>
      <div class="mtest-ratio-status">${escapeHtml(status)}</div>
      <div class="mtest-ratio-note">Sotto 0,85 poca resistenza specifica, sopra 0,92 molto allenato alla soglia ma con poco tetto aerobico: è un dato che ti dice dove intervenire.</div>
    </div>
  `;
}

// Un risultato gara (formato "46'03"" o "1h44'01"", vedi formatRaceResultMask)
// in secondi totali, per trovare il migliore tra più gare della stessa
// distanza — null se il formato non si riconosce (mai dovrebbe capitare per
// un valore scritto dal form, solo difensivo per dati importati a mano).
function raceResultToSeconds(result) {
  // Tollera anche gli apici tipografici ’/” che l'iPhone sostituisce in
  // automatico a '/" digitando — i dati reali esportati li contengono.
  const str = String(result || '').trim().replace(/[’‘]/g, "'").replace(/[”“]/g, '"');
  let m = str.match(/^(\d+)h(\d{1,2})'(\d{1,2})["″]?$/);
  if (m) {
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  m = str.match(/^(\d{1,3})'(\d{1,2})["″]?$/);
  if (m) {
    return Number(m[1]) * 60 + Number(m[2]);
  }
  return null;
}

function masterRaceBest(results, type) {
  let best = null;
  results.forEach((race) => {
    if (race.type !== type) {
      return;
    }
    const seconds = raceResultToSeconds(race.result);
    if (seconds === null) {
      return;
    }
    if (!best || seconds < best.seconds) {
      best = { seconds, race };
    }
  });
  return best;
}

// Id dei risultati che sono il personal best su 10k/mezza/maratona (stessi
// 3 traguardi della card chiusa, vedi MASTER_BEST_TIME_TYPES): usato per
// mostrare il badge PB nell'elenco completo di "Risultati gare", sulla riga
// giusta invece che in un riepilogo a parte.
function masterRaceBestIds(allResults) {
  const ids = new Set();
  MASTER_BEST_TIME_TYPES.forEach((type) => {
    const best = masterRaceBest(allResults, type);
    if (best) {
      ids.add(best.race.id);
    }
  });
  return ids;
}

// Card chiusa: i migliori tempi su 10 km, mezza e maratona (i 3 traguardi
// più comuni per chi corre su strada) invece dell'elenco degli ultimi
// risultati — una card chiusa dice "quanto sei forte", non "cosa hai fatto
// di recente" (quello si legge aprendo "Gare"). Vuoto -> stesso placeholder
// già usato per "Nessun risultato registrato" negli altri elenchi atleti.
const MASTER_BEST_TIME_TYPES = ['10k', 'mezza', 'maratona'];

function masterRaceResultsSummaryMarkup(entry) {
  const results = entry.raceResults || [];
  if (!results.length) {
    return '<div class="v2-race-list"><div class="v2-tile-empty">Nessun risultato gara</div></div>';
  }
  const rows = MASTER_BEST_TIME_TYPES.map((type) => {
    const label = RACE_TYPE_LABELS[type] || type;
    const best = masterRaceBest(results, type);
    const timeBlock = best
      ? `<span class="v2-race-result">${escapeHtml(best.race.result)}</span><span class="v2-race-meta">${escapeHtml(shortYearDate(best.race.date))}</span>`
      : '<span class="v2-race-result v2-race-result-empty">--</span>';
    return `
      <div class="v2-race-row">
        <span class="v2-race-type">${MTEST_TROPHY_ICON}<span>${escapeHtml(label)}</span>${best ? '<span class="v2-pb">PB</span>' : ''}</span>
        <span class="v2-race-time-block">${timeBlock}</span>
      </div>
    `;
  }).join('');
  return `<div class="v2-race-list">${rows}</div>`;
}

// Sezione "Risultati gare": form per aggiungerne uno, dentro un accordion
// proprio ("Aggiungi risultato gara", chiuso di default — si apre da solo
// quando si modifica un risultato esistente) + filtri (anno, distanza,
// cerca per nome/luogo) + elenco di quelli già salvati, eliminabili. I
// migliori su 10k/mezza/maratona finiscono nella card chiusa (vedi
// masterRaceResultsSummaryMarkup).
function masterRaceFilteredResults(entry) {
  const allResults = [...(entry.raceResults || [])]
    .sort((a, b) => (parseItDate(b.date) || 0) - (parseItDate(a.date) || 0));
  const filters = masterRaceGetFilters(entry.id);
  const years = [...new Set(allResults.map((race) => {
    const ms = parseItDate(race.date);
    return ms === null ? null : new Date(ms).getFullYear();
  }).filter((y) => y !== null))].sort((a, b) => b - a);
  const results = allResults.filter((race) => {
    if (filters.year) {
      const ms = parseItDate(race.date);
      if (ms === null || String(new Date(ms).getFullYear()) !== filters.year) {
        return false;
      }
    }
    if (filters.type && race.type !== filters.type) {
      return false;
    }
    if (filters.query) {
      const q = filters.query.trim().toLowerCase();
      const haystack = `${race.name || ''} ${race.location || ''} ${race.bib || ''}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });
  return { allResults, results, years };
}

function masterRaceListMarkup(entry) {
  const { allResults, results } = masterRaceFilteredResults(entry);
  const editingId = masterRaceEditing.get(entry.id) || null;
  const bestIds = masterRaceBestIds(allResults);
  const listMarkup = results.length
    ? results.map((race) => {
      const title = race.name || RACE_TYPE_LABELS[race.type] || race.type;
      const meta = [RACE_TYPE_LABELS[race.type] || race.type, race.location].filter(Boolean).map(escapeHtml).join(' · ');
      const isPb = bestIds.has(race.id);
      const bibMarkup = race.bib ? `<span class="race-bib" title="Pettorale ${escapeHtml(race.bib)}">${escapeHtml(race.bib)}</span>` : '';
      const linkMarkup = race.link ? `<a class="race-entry-link" href="${escapeHtml(race.link)}" target="_blank" rel="noopener noreferrer">Link risultato</a>` : '';
      return `
        <div class="race-entry race-entry-master${race.id === editingId ? ' race-entry-editing' : ''}">
          <div class="race-entry-head">
            <div class="race-entry-top-row">
              ${bibMarkup}
              <span class="race-entry-title">${escapeHtml(title)}</span>
              <span class="race-entry-result${isPb ? ' race-entry-result-pb' : ''}">${escapeHtml(race.result)}</span>
            </div>
            <div class="race-entry-meta">${meta || '—'}</div>
          </div>
          ${linkMarkup}
          <div class="race-entry-actions">
            <span class="race-entry-date">${escapeHtml(shortYearDate(race.date) || race.date || '')}</span>
            <button type="button" class="race-entry-edit" data-id="${escapeHtml(race.id)}" aria-label="Modifica questo risultato">✎</button>
            <button type="button" class="race-entry-view" data-id="${escapeHtml(race.id)}" aria-label="Vedi dettagli gara">${MTEST_SEARCH_ICON}</button>
            <button type="button" class="race-entry-del" data-id="${escapeHtml(race.id)}" aria-label="Elimina questo risultato">${MTEST_DEL_ICON}</button>
          </div>
        </div>
      `;
    }).join('')
    : `<div class="race-empty">${allResults.length ? 'Nessun risultato con questi filtri.' : 'Nessun risultato ancora aggiunto.'}</div>`;
  return `<div class="race-list">${listMarkup}</div>`;
}

function masterRaceRefreshList(athleteId) {
  const entry = getMaster().find((e) => e.id === athleteId);
  if (!entry) return;
  const listEl = document.querySelector(`.athlete-item[data-id="${athleteId}"] .race-list`);
  if (!listEl) return;
  listEl.outerHTML = masterRaceListMarkup(entry);
}

function masterRaceResultsSectionMarkup(entry) {
  const editingId = masterRaceEditing.get(entry.id) || null;
  const allResultsSorted = [...(entry.raceResults || [])]
    .sort((a, b) => (parseItDate(b.date) || 0) - (parseItDate(a.date) || 0));
  const editingRace = editingId ? allResultsSorted.find((race) => race.id === editingId) : null;
  const filters = masterRaceGetFilters(entry.id);
  const { years } = masterRaceFilteredResults(entry);

  const defaultType = editingRace ? editingRace.type : RACE_TYPES[0][0];
  const resultDigits = editingRace ? raceResultToDigits(editingRace.result, defaultType) : '';
  const typeOptions = RACE_TYPES.map(([value, label]) => `<option value="${value}"${value === defaultType ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('');
  const filterTypeOptions = RACE_TYPES.map(([value, label]) => `<option value="${value}"${value === filters.type ? ' selected' : ''}>${escapeHtml(label)}</option>`).join('');
  const filterYearOptions = years.map((y) => `<option value="${y}"${String(y) === filters.year ? ' selected' : ''}>${y}</option>`).join('');
  const cancelBtn = editingId
    ? `<button type="button" class="race-cancel-btn" data-id="${entry.id}" aria-label="Annulla modifica" title="Annulla modifica">${MTEST_CLOSE_ICON}</button>`
    : '';

  return `
    <details class="mtest-section race-form-section${editingId ? ' race-form-section-editing' : ''}" data-section-key="race-form"${editingId || masterSectionIsOpen(entry.id, 'race-form', false) ? ' open' : ''}>
      <summary class="mtest-section-summary">${editingId ? 'Modifica risultato gara' : 'Aggiungi risultato gara'}</summary>
      <div class="mtest-section-body">
        <div class="race-form" data-id="${entry.id}"${editingId ? ` data-editing-id="${escapeHtml(editingId)}"` : ''}>
          <div class="field-row">
            <div class="field-group">
              <label>Nome gara</label>
              <input type="text" class="race-name-input" placeholder="es. Roma - Ostia" autocomplete="off" value="${escapeHtml(editingRace ? editingRace.name : '')}" />
            </div>
            <div class="field-group">
              <label>Pettorale</label>
              <input type="text" class="race-bib-input" placeholder="es. 4521" autocomplete="off" value="${escapeHtml(editingRace ? editingRace.bib : '')}" />
            </div>
          </div>
          <div class="field-row">
            <div class="field-group">
              <label>Distanza</label>
              <select class="race-type-input">${typeOptions}</select>
            </div>
            <div class="field-group">
              <label>Risultato</label>
              <input type="text" inputmode="numeric" autocomplete="off" class="race-result-input" data-digits="${resultDigits}" value="${escapeHtml(formatRaceResultMask(resultDigits, defaultType))}" placeholder="42'15&quot;" />
            </div>
          </div>
          <div class="field-row">
            <div class="field-group">
              <label>Data</label>
              <input type="date" class="race-date-input" value="${editingRace ? itDateToIso(editingRace.date) : ''}" />
            </div>
            <div class="field-group">
              <label>Luogo</label>
              <input type="text" class="race-location-input" placeholder="es. Milano" autocomplete="off" value="${escapeHtml(editingRace ? editingRace.location : '')}" />
            </div>
          </div>
          <div class="field-row">
            <div class="field-group">
              <label>Link risultato</label>
              <input type="url" inputmode="url" class="race-link-input" placeholder="https://..." autocomplete="off" value="${escapeHtml(editingRace ? editingRace.link : '')}" />
            </div>
          </div>
          <div class="field-group">
            <label>Note</label>
            <textarea class="race-note-input" rows="3" placeholder="es. Post infortunio">${escapeHtml(editingRace ? editingRace.note : '')}</textarea>
          </div>
          <div class="race-form-actions">
            <button type="button" class="race-add-btn" data-id="${entry.id}">${editingId ? MTEST_CHECK_ICON : MTEST_PLUS_ICON} ${editingId ? 'Salva modifiche' : 'Aggiungi risultato'}</button>
            ${cancelBtn}
          </div>
        </div>
      </div>
    </details>
    <div class="race-filters" data-id="${entry.id}">
      <div class="race-filters-row">
        <select class="race-filter-year">
          <option value="">Tutti gli anni</option>
          ${filterYearOptions}
        </select>
        <select class="race-filter-type">
          <option value="">Tutte le distanze</option>
          ${filterTypeOptions}
        </select>
      </div>
      <div class="race-filter-search">
        <input type="text" class="race-filter-query" placeholder="Cerca per nome, luogo o pettorale…" autocomplete="off" value="${escapeHtml(filters.query)}" />
        <span class="race-filter-search-icon">${MTEST_SEARCH_ICON}</span>
      </div>
    </div>
    ${masterRaceListMarkup(entry)}
  `;
}

async function handleMasterRaceAdd(addBtn) {
  const form = addBtn.closest('.race-form');
  const athleteId = form.dataset.id;
  const editingId = form.dataset.editingId || null;
  const typeInput = form.querySelector('.race-type-input');
  const resultInput = form.querySelector('.race-result-input');
  const dateInput = form.querySelector('.race-date-input');
  const locationInput = form.querySelector('.race-location-input');
  const nameInput = form.querySelector('.race-name-input');
  const linkInput = form.querySelector('.race-link-input');
  const noteInput = form.querySelector('.race-note-input');
  const bibInput = form.querySelector('.race-bib-input');

  const result = resultInput.value.trim();
  const dateIso = dateInput.value;
  if (!result || !dateIso) {
    alert('Inserisci almeno il risultato e la data.');
    return;
  }

  const entries = getMaster();
  const index = entries.findIndex((e) => e.id === athleteId);
  if (index === -1) {
    return;
  }

  const raceData = {
    type: typeInput.value,
    result,
    date: isoDateToIt(dateIso),
    location: locationInput.value.trim(),
    name: nameInput.value.trim(),
    link: linkInput.value.trim(),
    note: noteInput.value.trim(),
    bib: bibInput.value.trim(),
  };

  const currentList = Array.isArray(entries[index].raceResults) ? entries[index].raceResults : [];
  const nextList = editingId
    ? currentList.map((race) => (race.id === editingId ? { ...race, ...raceData } : race))
    : [...currentList, {
      id: `race-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      ...raceData,
      createdAt: new Date().toISOString(),
    }];

  entries[index] = { ...entries[index], raceResults: nextList };
  await saveMaster(entries);
  masterRaceEditing.delete(athleteId);
  // Dopo una modifica il form si richiude da solo: si apre già su quella
  // gara, una volta sistemata non c'è motivo di tenerlo davanti all'elenco.
  // Aggiungendone una nuova invece resta aperto, comodo per inserirne più di
  // una di fila.
  if (editingId) {
    masterSectionOpen.set(`${athleteId}:race-form`, false);
  }
  renderMaster();
  showToast('Salvato!');
}

async function handleMasterRaceDelete(delBtn) {
  const card = delBtn.closest('.athlete-item');
  const athleteId = card.dataset.id;
  const raceId = delBtn.dataset.id;
  const entries = getMaster();
  const index = entries.findIndex((e) => e.id === athleteId);
  if (index === -1) {
    return;
  }
  const currentList = Array.isArray(entries[index].raceResults) ? entries[index].raceResults : [];
  entries[index] = { ...entries[index], raceResults: currentList.filter((race) => race.id !== raceId) };
  await saveMaster(entries);
  if (masterRaceEditing.get(athleteId) === raceId) {
    masterRaceEditing.delete(athleteId);
  }
  renderMaster();
}

// Popup di sola lettura con tutti i dettagli di una gara (icona lente in
// elenco, tra modifica ed elimina): la riga nell'elenco è già compatta per
// stare su più righe nella card, qui invece c'è spazio per mostrare anche
// le note e il link per intero, oltre a specificare chiaramente quando il
// risultato è un personal best.
async function handleMasterRaceView(athleteId, raceId) {
  const entry = getMaster().find((e) => e.id === athleteId);
  const race = entry && (entry.raceResults || []).find((r) => r.id === raceId);
  if (!race) {
    return;
  }
  const isPb = masterRaceBestIds(entry.raceResults || []).has(race.id);
  const title = race.name || RACE_TYPE_LABELS[race.type] || race.type;

  const rows = [];
  rows.push(['Distanza', escapeHtml(RACE_TYPE_LABELS[race.type] || race.type)]);
  rows.push(['Risultato', `<b class="race-detail-result${isPb ? ' race-detail-result-pb' : ''}">${escapeHtml(race.result)}</b>`]);
  rows.push(['Data', escapeHtml(shortYearDate(race.date) || race.date || '—')]);
  if (race.location) {
    rows.push(['Luogo', escapeHtml(race.location)]);
  }
  if (race.bib) {
    rows.push(['Pettorale', `<span class="race-bib">${escapeHtml(race.bib)}</span>`]);
  }
  if (race.link) {
    rows.push(['Link', `<a href="${escapeHtml(race.link)}" target="_blank" rel="noopener noreferrer">Apri il risultato</a>`]);
  }
  const rowsHtml = rows.map(([label, value]) => `
    <div class="race-detail-row">
      <span class="race-detail-label">${label}</span>
      <span class="race-detail-value">${value}</span>
    </div>
  `).join('');
  const pbBannerHtml = isPb
    ? `<div class="race-detail-pb-banner">${MTEST_TROPHY_ICON} Personal best su ${escapeHtml((RACE_TYPE_LABELS[race.type] || race.type).toLowerCase())}</div>`
    : '';
  const noteHtml = race.note
    ? `<div class="race-detail-note"><span class="race-detail-label">Note</span><p>${escapeHtml(race.note)}</p></div>`
    : '';

  await showChoice(title, {
    detailHtml: `<div class="race-detail-popup">${pbBannerHtml}${rowsHtml}${noteHtml}</div>`,
    options: [{ value: 'close', label: 'Chiudi', className: 'app-btn-ghost' }],
  });
}

function mtestApplyMask(input) {
  const isTime = input.dataset.test === 'thousand';
  input.value = isTime ? formatTimeMask(input.dataset.digits || '') : formatVamMask(input.dataset.digits || '');
  const end = input.value.length;
  input.setSelectionRange(end, end);
}

// VAM = metri / 100 (equivalente a metri × 10 / 1000), arrotondata al
// decimo: passa dalla riga "metri" a quella col risultato in km/h, pronto
// per essere salvato (o ricalcolato da capo). Il contenitore è .mtest-block
// quando si sta correggendo l'ultima prova (matita) dentro il riquadro
// grigio, .mtest-repeat-form quando si sta ripetendo il test fuori da esso —
// stessi elementi interni in entrambi i casi, tranne l'etichetta "Metri in 6
// min" che nel form compatto di "Ripeti test" non c'è (il riquadro sopra
// mostra già "VAM").
function handleMasterVamCalc(button) {
  const block = button.closest('.mtest-block, .mtest-repeat-form');
  const config = MASTER_METERS_TESTS[button.dataset.test];
  const metersInput = block.querySelector('.mtest-meters-input');
  const meters = parseInt(metersInput.value, 10);
  if (!Number.isFinite(meters) || meters <= 0) {
    alert(config.emptyAlert);
    return;
  }
  const digits = config.digitsFromMeters(meters);
  const vamValue = formatVamMask(digits);

  const vamInput = block.querySelector('.mtest-input');
  vamInput.value = vamValue;
  vamInput.dataset.digits = digits;
  vamInput.dataset.meters = String(meters);
  block.querySelector('.mtest-calc-result-val').textContent = vamValue;

  const extraEl = block.querySelector('.mtest-calc-result-extra');
  if (extraEl) {
    const extraLabel = masterMetersTestExtraLabel(button.dataset.test, { value: vamValue, meters });
    extraEl.textContent = extraLabel;
    extraEl.hidden = !extraLabel;
  }

  const metersLabel = block.querySelector('.mtest-meters-label');
  if (metersLabel) {
    metersLabel.hidden = true;
  }
  block.querySelector('.mtest-meters-row').hidden = true;
  block.querySelector('.mtest-vam-result-row').hidden = false;
}

// Torna alla riga "metri" per una nuova misurazione, senza toccare il
// pannello (niente re-render, come per apri/chiudi form).
function handleMasterVamRecalc(button) {
  const block = button.closest('.mtest-block, .mtest-repeat-form');
  block.querySelector('.mtest-vam-result-row').hidden = true;
  const metersLabel = block.querySelector('.mtest-meters-label');
  if (metersLabel) {
    metersLabel.hidden = false;
  }
  const metersRow = block.querySelector('.mtest-meters-row');
  metersRow.hidden = false;
  const metersInput = metersRow.querySelector('.mtest-meters-input');
  metersInput.value = '';
  metersInput.focus();
}

async function handleMasterTestInfo(testKey) {
  const info = MASTER_TEST_INFO[testKey] || MASTER_TEST_INFO.vam;
  await showChoice(info.title, {
    detailHtml: info.detail,
    options: [{ value: 'ok', label: 'Ho capito', className: 'app-btn-success' }],
  });
}

async function handleMasterTestSave(saveBtn) {
  const testKey = saveBtn.dataset.test;
  const card = saveBtn.closest('.athlete-item');
  const athleteId = card.dataset.id;
  const input = saveBtn.closest('.mtest-block, .mtest-repeat-form').querySelector('.mtest-input');
  const rawValue = input.value.trim();

  const parsedOk = testKey === 'thousand'
    ? !!RipeteCalc.parseThousand(rawValue)
    : !!MezzofondoCalc.parseVam(rawValue);
  const meters = parseInt(input.dataset.meters, 10);

  if (!rawValue || !parsedOk) {
    alert('Inserisci un valore valido.');
    return;
  }

  const entries = getMaster();
  const index = entries.findIndex((entry) => entry.id === athleteId);
  if (index === -1) {
    return;
  }

  const now = getNowParts();
  const newEntry = {
    id: `mt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    value: rawValue,
    ...(Number.isFinite(meters) && meters > 0 ? { meters } : {}),
    date: shortYearDate(now.date),
    createdAt: now.iso,
  };

  const fieldKey = `${testKey}Tests`;
  const editKey = `${athleteId}:${testKey}`;
  const mode = masterTestEditing.get(editKey);
  const currentList = Array.isArray(entries[index][fieldKey]) ? entries[index][fieldKey] : [];
  // "edit" corregge l'ultima prova (stessa occasione, valore sbagliato);
  // "repeat" e il primo inserimento aggiungono sempre una prova nuova.
  const nextList = (mode === 'edit' && currentList.length)
    ? [...currentList.slice(0, -1), newEntry]
    : [...currentList, newEntry];

  entries[index] = { ...entries[index], [fieldKey]: nextList };
  await saveMaster(entries);
  masterTestEditing.delete(editKey);
  renderMaster();
  showToast('Salvato!');
}

async function handleMasterEntryDelete(button) {
  const testKey = button.dataset.test;
  const entryId = button.dataset.id;
  const card = button.closest('.athlete-item');
  const athleteId = card.dataset.id;
  const fieldKey = `${testKey}Tests`;

  const confirmed = await showConfirm('Eliminare questa prova?', {
    detail: "L'operazione non è reversibile.",
    confirmText: 'Elimina',
  });
  if (!confirmed) {
    return;
  }

  const entries = getMaster();
  const index = entries.findIndex((entry) => entry.id === athleteId);
  if (index === -1) {
    return;
  }
  const currentList = Array.isArray(entries[index][fieldKey]) ? entries[index][fieldKey] : [];
  entries[index] = { ...entries[index], [fieldKey]: currentList.filter((t) => t.id !== entryId) };
  await saveMaster(entries);
  renderMaster();
  showToast('Eliminato!');
}

function masterCollapseOtherCards(exceptItem) {
  masterListEl.querySelectorAll('.athlete-item').forEach((item) => {
    if (item === exceptItem) {
      return;
    }
    const panel = item.querySelector('.projection-panel');
    if (panel && !panel.hidden) {
      panel.hidden = true;
      masterExpandedPanels.delete(item.dataset.id);
      const toggle = item.querySelector('.projection-toggle');
      if (toggle) {
        toggle.setAttribute('aria-expanded', 'false');
        toggle.style.transform = 'rotate(0deg)';
      }
    }
    const editForm = item.querySelector('.edit-form');
    if (editForm && !editForm.hidden) {
      editForm.hidden = true;
    }
  });
}

function createMasterEditForm(entry) {
  const editForm = document.createElement('form');
  editForm.className = 'edit-form';
  editForm.hidden = true;
  editForm.dataset.id = entry.id;

  editForm.innerHTML = `
    <div class="field-row">
      <div class="field-group">
        <label>Nome</label>
        <input name="edit-master-name" type="text" value="${escapeHtml(entry.name)}" />
      </div>
      <div class="field-group">
        <label>Cognome</label>
        <input name="edit-master-surname" type="text" value="${escapeHtml(entry.surname)}" />
      </div>
    </div>
    <div class="field-row-avatar">
      <div class="field-group avatar-field">
        <label>Foto profilo</label>
        <div class="avatar-edit-wrapper">
          <input class="edit-avatar-input" type="file" accept="image/*" />
          <div class="avatar-circle avatar-edit-circle">
            ${entry.avatar ? '' : `<span class="avatar-initials">${escapeHtml(getInitials(entry.name, entry.surname))}</span>`}
            <span class="avatar-cam" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M4 8h3l1.6-2h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
                <circle cx="12" cy="13" r="3.2" />
              </svg>
            </span>
          </div>
        </div>
      </div>
    </div>
    ${masterActiveKey === 'mezzofondo' ? '' : `
    <div class="field-group">
      <label>Strava</label>
      <input name="edit-master-strava" type="url" inputmode="url" placeholder="https://www.strava.com/athletes/..." autocomplete="off" value="${escapeHtml(entry.strava || '')}" />
    </div>
    `}
    <div class="edit-actions">
      <button type="submit" class="primary-btn save-edit-btn">Salva</button>
      <button type="button" class="secondary-btn cancel-edit-btn">Annulla</button>
    </div>
  `;

  const avatarCircle = editForm.querySelector('.avatar-edit-circle');
  if (entry.avatar) {
    avatarCircle.style.backgroundImage = `url('${entry.avatar}')`;
    avatarCircle.querySelector('.avatar-initials')?.remove();
  }

  const avatarInputEl = editForm.querySelector('.edit-avatar-input');
  let editAvatarData = entry.avatar || null;

  avatarInputEl.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (file) {
      try {
        editAvatarData = await fileToBase64(file);
        editForm.dataset.editAvatarData = editAvatarData;
        avatarCircle.style.backgroundImage = `url('${editAvatarData}')`;
        avatarCircle.querySelector('.avatar-initials')?.remove();
      } catch (error) {
        console.error('Errore nel caricamento dell\'avatar:', error);
        alert('Errore nel caricamento dell\'immagine. Prova un file più piccolo.');
        avatarInputEl.value = '';
      }
    }
  });

  avatarCircle.addEventListener('click', () => {
    avatarInputEl.click();
  });

  editForm.dataset.editAvatarData = editAvatarData || '';

  return editForm;
}

async function handleMasterEditSubmit(event) {
  const editForm = event.target.closest('.edit-form');
  if (!editForm) {
    return;
  }
  event.preventDefault();

  const entryId = editForm.dataset.id;
  const entries = getMaster();
  const targetIndex = entries.findIndex((entry) => entry.id === entryId);
  if (targetIndex === -1) {
    return;
  }

  const updatedName = editForm.querySelector('[name="edit-master-name"]').value.trim();
  const updatedSurname = editForm.querySelector('[name="edit-master-surname"]').value.trim();
  if (!updatedName || !updatedSurname) {
    alert('Nome e cognome non possono essere vuoti.');
    return;
  }

  const updatedEntry = { ...entries[targetIndex] };
  updatedEntry.name = updatedName;
  updatedEntry.surname = updatedSurname;
  // Niente campo Strava nel form del mezzofondo (vedi createMasterEditForm):
  // lascia il valore com'era, invece di azzerarlo leggendo un input che lì
  // non esiste.
  const stravaField = editForm.querySelector('[name="edit-master-strava"]');
  if (stravaField) {
    updatedEntry.strava = stravaField.value.trim();
  }

  const editAvatarData = editForm.dataset.editAvatarData || '';
  if (editAvatarData) {
    updatedEntry.avatar = editAvatarData;
  }

  entries[targetIndex] = updatedEntry;
  await saveMaster(entries);
  renderMaster();
}

function renderMaster() {
  const entries = getFilteredMaster();
  const searchQuery = masterSearchInput.value.trim().toLowerCase();
  masterListEl.innerHTML = '';

  if (masterCountEl) {
    masterCountEl.textContent = String(entries.length);
  }

  if (!entries.length) {
    masterEmptyState.style.display = 'flex';
    renderMasterPagination(0);
    return;
  }

  masterEmptyState.style.display = 'none';

  const totalPages = Math.max(1, Math.ceil(entries.length / MASTER_PAGE_SIZE));
  masterCurrentPage = Math.min(Math.max(1, masterCurrentPage), totalPages);
  const pageEntries = entries.slice((masterCurrentPage - 1) * MASTER_PAGE_SIZE, masterCurrentPage * MASTER_PAGE_SIZE);

  pageEntries.forEach((entry) => {
    const item = document.createElement('li');
    item.className = 'athlete-item card-v2';
    item.dataset.id = entry.id;

    const avatarMarkup = entry.avatar
      ? `<span class="v2-avatar" style="background-image:url('${entry.avatar}')"></span>`
      : `<span class="v2-avatar v2-avatar-initials">${escapeHtml(getInitials(entry.name, entry.surname))}</span>`;

    const tilesMarkup = masterRaceResultsSummaryMarkup(entry);
    // Niente Strava per il mezzofondo, per ora: stessa card del Master, solo
    // senza questo riferimento (richiesta esplicita, da rivedere più avanti).
    const stravaMarkup = masterActiveKey === 'mezzofondo' ? '' : (entry.strava
      ? `<a class="v2-strava v2-strava-active" href="${escapeHtml(entry.strava)}" target="_blank" rel="noopener noreferrer" aria-label="Apri il profilo Strava" title="Apri il profilo Strava">${STRAVA_ICON}</a>`
      : `<span class="v2-strava v2-strava-inactive" aria-hidden="true" title="Nessun collegamento Strava">${STRAVA_ICON}</span>`);

    item.innerHTML = `
      <span class="v2-accent" aria-hidden="true"></span>
      <div class="v2-head">
        ${avatarMarkup}
        <div class="v2-id">
          <div class="v2-name">${highlightMatch(entry.name, searchQuery)} ${highlightMatch(entry.surname, searchQuery)}</div>
        </div>
        ${stravaMarkup}
      </div>
      ${tilesMarkup}
      <div class="v2-actions"></div>
    `;

    const actionsWrap = item.querySelector('.v2-actions');

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'delete-btn';
    deleteButton.dataset.id = entry.id;
    deleteButton.setAttribute('aria-label', 'Elimina atleta master');
    deleteButton.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'edit-btn';
    editButton.dataset.id = entry.id;
    editButton.textContent = '✎';
    editButton.setAttribute('aria-label', 'Modifica atleta master');

    const isExpanded = masterExpandedPanels.has(entry.id);
    const projectionToggle = document.createElement('button');
    projectionToggle.type = 'button';
    projectionToggle.className = 'projection-toggle';
    projectionToggle.dataset.id = entry.id;
    projectionToggle.textContent = '→';
    projectionToggle.setAttribute('aria-label', 'Mostra dettagli');
    projectionToggle.setAttribute('aria-expanded', String(isExpanded));
    if (isExpanded) {
      projectionToggle.style.transform = 'rotate(90deg)';
    }

    actionsWrap.appendChild(deleteButton);
    actionsWrap.appendChild(editButton);
    actionsWrap.appendChild(projectionToggle);

    const panel = document.createElement('div');
    panel.className = 'projection-panel';
    panel.hidden = !isExpanded;
    const testOpen = masterSectionIsOpen(entry.id, 'test', false);
    const trainingOpen = masterSectionIsOpen(entry.id, 'training', false);
    const racesOpen = masterSectionIsOpen(entry.id, 'races', false);
    panel.innerHTML = `
      <details class="mtest-section" data-section-key="test"${testOpen ? ' open' : ''}>
        <summary class="mtest-section-summary">Test</summary>
        <div class="mtest-section-body">
          <div class="mtest-calc-grid">
            ${MASTER_TEST_KEYS.map((key) => `
              <div class="mtest-test-item">
                <div class="mtest-calc-col">${masterTestColumnMarkup(entry, key)}</div>
                <div class="mtest-calc-col mtest-calc-col-repeat">${masterTestRepeatMarkup(entry, key)}</div>
              </div>`).join('')}
          </div>
          ${masterSogliaRatioMarkup(entry)}
          ${masterCombinedChartSectionMarkup(entry)}
          ${masterTestsNoteMarkup()}
        </div>
      </details>
      <details class="mtest-section" data-section-key="training"${trainingOpen ? ' open' : ''}>
        <summary class="mtest-section-summary">Allenamenti</summary>
        <div class="mtest-section-body">
          ${masterRitmiSectionMarkup(entry)}
          ${masterSeriesBuilderMarkup(entry)}
          ${masterTrainingsMarkup(entry)}
          ${buildMasterNotesBlock(entry)}
        </div>
      </details>
      <details class="mtest-section" data-section-key="races"${racesOpen ? ' open' : ''}>
        <summary class="mtest-section-summary">Gare</summary>
        <div class="mtest-section-body">
          ${masterRaceResultsSectionMarkup(entry)}
        </div>
      </details>
    `;
    item.appendChild(panel);

    masterListEl.appendChild(item);
  });

  renderMasterPagination(entries.length);
}

async function handleMasterListClick(event) {
  const notesClearButton = event.target.closest('.mtest-notes .notes-clear');
  if (notesClearButton) {
    await handleMasterTestNotesClear(notesClearButton);
    return;
  }

  const notesButton = event.target.closest('.mtest-notes .notes-btn');
  if (notesButton) {
    await handleMasterTestNotesAdd(notesButton);
    return;
  }

  const entryDelButton = event.target.closest('.mtest-entry-del');
  if (entryDelButton) {
    await handleMasterEntryDelete(entryDelButton);
    return;
  }

  const raceAddButton = event.target.closest('.race-add-btn');
  if (raceAddButton) {
    await handleMasterRaceAdd(raceAddButton);
    return;
  }

  const raceDelButton = event.target.closest('.race-entry-del');
  if (raceDelButton) {
    await handleMasterRaceDelete(raceDelButton);
    return;
  }

  const raceViewButton = event.target.closest('.race-entry-view');
  if (raceViewButton) {
    const card = raceViewButton.closest('.athlete-item');
    await handleMasterRaceView(card.dataset.id, raceViewButton.dataset.id);
    return;
  }

  const raceEditButton = event.target.closest('.race-entry-edit');
  if (raceEditButton) {
    const card = raceEditButton.closest('.athlete-item');
    const athleteId = card.dataset.id;
    masterRaceEditing.set(athleteId, raceEditButton.dataset.id);
    renderMaster();
    // Il form è sopra l'elenco: senza scroll, modificando una gara più in
    // basso nella lista l'accordion si apre fuori dallo schermo e sembra
    // non essere successo nulla.
    const form = document.querySelector(`.athlete-item[data-id="${athleteId}"] .race-form-section`);
    if (form) {
      form.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    return;
  }

  const raceCancelButton = event.target.closest('.race-cancel-btn');
  if (raceCancelButton) {
    masterRaceEditing.delete(raceCancelButton.dataset.id);
    renderMaster();
    return;
  }

  const trainingSaveBtn = event.target.closest('.mseries-save-btn');
  if (trainingSaveBtn) {
    await handleMasterTrainingSave(trainingSaveBtn);
    return;
  }

  const cancelEditBtn = event.target.closest('.mseries-cancel-edit-btn');
  if (cancelEditBtn) {
    const state = masterSeriesGetState(cancelEditBtn.dataset.id);
    state.editingTrainingId = null;
    renderMaster();
    return;
  }

  const trainingEditBtn = event.target.closest('.mtrain-edit');
  if (trainingEditBtn) {
    event.preventDefault();
    handleMasterTrainingEdit(trainingEditBtn);
    return;
  }

  const trainingDelBtn = event.target.closest('.mtrain-del');
  if (trainingDelBtn) {
    event.preventDefault();
    await handleMasterTrainingDelete(trainingDelBtn);
    return;
  }

  const calcBtn = event.target.closest('.mtest-calc-btn');
  if (calcBtn) {
    handleMasterVamCalc(calcBtn);
    return;
  }

  const recalcBtn = event.target.closest('.mtest-calc-reset-btn');
  if (recalcBtn) {
    handleMasterVamRecalc(recalcBtn);
    return;
  }

  const saveBtn = event.target.closest('.mtest-save-btn');
  if (saveBtn) {
    await handleMasterTestSave(saveBtn);
    return;
  }

  const infoBtn = event.target.closest('.mtest-box-info-btn');
  if (infoBtn) {
    await handleMasterTestInfo(infoBtn.dataset.test);
    return;
  }

  const addBlockBtn = event.target.closest('.mseries-add-block-btn');
  if (addBlockBtn) {
    const athleteId = addBlockBtn.dataset.id;
    const state = masterSeriesGetState(athleteId);
    const block = masterSeriesDefaultBlock();
    state.blocks.push(block);
    state.showResults = false;
    renderMaster();
    scrollNewBlockIntoView(document.querySelector(`.athlete-item[data-id="${athleteId}"]`), block.id);
    return;
  }

  const modeBtn = event.target.closest('.mseries-mode-btn');
  if (modeBtn) {
    const athleteId = modeBtn.dataset.id;
    const state = masterSeriesGetState(athleteId);
    const mode = modeBtn.dataset.mode;
    if (masterSeriesMode(state) !== mode) {
      if (mode === 'forza') {
        state.strength.enabled = true;
        masterSeriesApplyStrengthToggle(state);
      } else {
        state.strength.enabled = false;
        if (mode === 'fartlek') {
          state.blocks = [masterSeriesDefaultFartlek()];
        } else if (mode === 'curve') {
          state.blocks = [masterSeriesDefaultCurve()];
        } else {
          state.blocks = [masterSeriesDefaultBlock()];
        }
      }
      state.showResults = false;
      renderMaster();
    }
    return;
  }

  const delBlockBtn = event.target.closest('.mseries-del-block-btn');
  if (delBlockBtn && !delBlockBtn.disabled) {
    const card = delBlockBtn.closest('.athlete-item');
    const state = masterSeriesGetState(card.dataset.id);
    // Lo stesso pulsante serve sia per i blocchi normali sia per i "blocchi
    // di corsa" dentro il giorno di forza (vedi masterSeriesStrengthItemMarkup):
    // si toglie da qualunque dei due array lo contenga.
    state.blocks = state.blocks.filter((b) => b.id !== delBlockBtn.dataset.blockId);
    state.strength.items = state.strength.items.filter((it) => it.id !== delBlockBtn.dataset.blockId);
    state.showResults = false;
    renderMaster();
    return;
  }

  const distSlashBtn = event.target.closest('.mseries-dist-slash-btn');
  if (distSlashBtn) {
    // Inserisce "/" nel punto del cursore invece che in coda, per poter
    // correggere una piramide già scritta senza dover riscriverla da capo.
    const distInput = distSlashBtn.closest('.mseries-dist-wrap').querySelector('.mseries-dist-input');
    const start = distInput.selectionStart != null ? distInput.selectionStart : distInput.value.length;
    const end = distInput.selectionEnd != null ? distInput.selectionEnd : distInput.value.length;
    const value = distInput.value;
    distInput.value = `${value.slice(0, start)}/${value.slice(end)}`;
    masterSeriesFindBlock(distInput).dist = distInput.value;
    masterSeriesInvalidate(distInput);
    distInput.focus();
    distInput.setSelectionRange(start + 1, start + 1);
    return;
  }

  const seriesCalcBtn = event.target.closest('.mseries-calc-btn');
  if (seriesCalcBtn) {
    const state = masterSeriesGetState(seriesCalcBtn.dataset.id);
    state.showResults = true;
    state.savedTrainingId = null;
    state.compare = false;
    renderMaster();
    return;
  }

  const seriesCompareBtn = event.target.closest('.mseries-compare-btn');
  if (seriesCompareBtn) {
    const state = masterSeriesGetState(seriesCompareBtn.dataset.id);
    state.compare = true;
    renderMaster();
    return;
  }

  // "Salva risultati": l'allenamento è già nello storico con i tempi scritti;
  // si chiude il confronto e il simulatore riparte da un form nuovo.
  const seriesFinishBtn = event.target.closest('.mseries-finish-btn');
  if (seriesFinishBtn) {
    const state = masterSeriesGetState(seriesFinishBtn.dataset.id);
    state.blocks = [masterSeriesDefaultBlock()];
    state.showResults = false;
    state.savedTrainingId = null;
    state.compare = false;
    renderMaster();
    showToast('Risultati salvati!');
    return;
  }

  const seriesReloadBtn = event.target.closest('.mseries-reload-btn');
  if (seriesReloadBtn) {
    const state = masterSeriesGetState(seriesReloadBtn.dataset.id);
    state.showResults = false;
    renderMaster();
    return;
  }

  const gapSkipInput = event.target.closest('.mseries-gap-skip-input');
  if (gapSkipInput) {
    const state = masterSeriesGetState(gapSkipInput.closest('.athlete-item').dataset.id);
    masterSeriesFindBlock(gapSkipInput).gapBefore.skip = gapSkipInput.checked;
    state.showResults = false;
    renderMaster();
    return;
  }

  const recActiveInput = event.target.closest('.mseries-rec-active-input');
  if (recActiveInput) {
    const state = masterSeriesGetState(recActiveInput.closest('.athlete-item').dataset.id);
    masterSeriesFindBlock(recActiveInput).recActive = recActiveInput.checked;
    state.showResults = false;
    renderMaster();
    return;
  }

  const distRecActiveInput = event.target.closest('.mseries-dist-rec-active-input');
  if (distRecActiveInput) {
    const state = masterSeriesGetState(distRecActiveInput.closest('.athlete-item').dataset.id);
    masterSeriesFindBlock(distRecActiveInput).distRecActive = distRecActiveInput.checked;
    state.showResults = false;
    renderMaster();
    return;
  }

  const gapRecActiveInput = event.target.closest('.mseries-gap-rec-active-input');
  if (gapRecActiveInput) {
    const state = masterSeriesGetState(gapRecActiveInput.closest('.athlete-item').dataset.id);
    const gapBlock = masterSeriesFindBlock(gapRecActiveInput);
    gapBlock.gapBefore.recActive = gapRecActiveInput.checked;
    state.showResults = false;
    renderMaster();
    return;
  }

  const restRecActiveInput = event.target.closest('.mseries-rest-rec-active-input');
  if (restRecActiveInput) {
    const state = masterSeriesGetState(restRecActiveInput.closest('.athlete-item').dataset.id);
    masterSeriesFindBlock(restRecActiveInput).recActive = restRecActiveInput.checked;
    state.showResults = false;
    renderMaster();
    return;
  }

  const strengthAddBtn = event.target.closest('.mseries-strength-add-btn');
  if (strengthAddBtn) {
    const card = strengthAddBtn.closest('.athlete-item');
    const state = masterSeriesGetState(card.dataset.id);
    const item = masterSeriesDefaultStrengthExercise();
    state.strength.items.push(item);
    state.showResults = false;
    renderMaster();
    scrollNewBlockIntoView(document.querySelector(`.athlete-item[data-id="${card.dataset.id}"]`), item.id);
    return;
  }

  const strengthAddRepeatBtn = event.target.closest('.mseries-strength-add-repeat-btn');
  if (strengthAddRepeatBtn) {
    const card = strengthAddRepeatBtn.closest('.athlete-item');
    const state = masterSeriesGetState(card.dataset.id);
    const item = masterSeriesDefaultStrengthRepeat();
    state.strength.items.push(item);
    state.showResults = false;
    renderMaster();
    scrollNewBlockIntoView(document.querySelector(`.athlete-item[data-id="${card.dataset.id}"]`), item.id);
    return;
  }

  const strengthAddRestBtn = event.target.closest('.mseries-strength-add-rest-btn');
  if (strengthAddRestBtn) {
    const card = strengthAddRestBtn.closest('.athlete-item');
    const state = masterSeriesGetState(card.dataset.id);
    const item = masterSeriesDefaultRest();
    state.strength.items.push(item);
    state.showResults = false;
    renderMaster();
    scrollNewBlockIntoView(document.querySelector(`.athlete-item[data-id="${card.dataset.id}"]`), item.id);
    return;
  }

  const strengthDelBtn = event.target.closest('.mseries-strength-del-btn');
  if (strengthDelBtn) {
    const state = masterSeriesGetState(strengthDelBtn.closest('.athlete-item').dataset.id);
    state.strength.items = state.strength.items.filter((it) => it.id !== strengthDelBtn.dataset.exId);
    state.showResults = false;
    renderMaster();
    return;
  }

  const strengthCopyBtn = event.target.closest('.mseries-strength-copy-btn');
  if (strengthCopyBtn) {
    const unit = strengthCopyBtn.closest(STRENGTH_DRAG_UNIT_SELECTOR);
    if (unit) {
      const state = masterSeriesGetState(strengthCopyBtn.closest('.athlete-item').dataset.id);
      const id = strengthDragUnitId(unit);
      if (unit.classList.contains('mseries-block-unit')) {
        const block = state.blocks.find((b) => b.id === id);
        if (block) {
          masterSeriesBlockClipboard = masterSeriesCloneStrengthItem(block);
          renderMaster();
        }
      } else {
        const item = state.strength.items.find((it) => it.id === id);
        if (item) {
          masterSeriesStrengthClipboard = masterSeriesCloneStrengthItem(item);
          renderMaster();
        }
      }
    }
    return;
  }

  const groupBtn = event.target.closest('.mseries-strength-group-btn');
  if (groupBtn) {
    const unit = groupBtn.closest(STRENGTH_DRAG_UNIT_SELECTOR);
    if (unit) {
      const athleteId = groupBtn.closest('.athlete-item').dataset.id;
      const state = masterSeriesGetState(athleteId);
      const id = strengthDragUnitId(unit);
      const item = unit.classList.contains('mseries-block-unit')
        ? state.blocks.find((b) => b.id === id)
        : state.strength.items.find((it) => it.id === id);
      if (item) {
        const result = await showGroupRepeatPrompt(item.groupRepeat);
        if (result === 'dissolve') {
          item.groupRepeat = null;
          state.showResults = false;
          renderMaster();
        } else if (result) {
          item.groupRepeat = result;
          state.showResults = false;
          renderMaster();
        }
      }
    }
    return;
  }

  const strengthPasteBtn = event.target.closest('.mseries-strength-paste-btn');
  if (strengthPasteBtn && masterSeriesStrengthClipboard) {
    const state = masterSeriesGetState(strengthPasteBtn.closest('.athlete-item').dataset.id);
    state.strength.items.push(masterSeriesCloneStrengthItem(masterSeriesStrengthClipboard));
    state.showResults = false;
    renderMaster();
    return;
  }

  const blockPasteBtn = event.target.closest('.mseries-block-paste-btn');
  if (blockPasteBtn && masterSeriesBlockClipboard) {
    const state = masterSeriesGetState(blockPasteBtn.closest('.athlete-item').dataset.id);
    state.blocks.push(masterSeriesCloneStrengthItem(masterSeriesBlockClipboard));
    state.showResults = false;
    renderMaster();
    return;
  }

  const strengthDescentRunInput = event.target.closest('.mseries-strength-descent-run-input');
  if (strengthDescentRunInput) {
    const state = masterSeriesGetState(strengthDescentRunInput.closest('.athlete-item').dataset.id);
    masterSeriesFindExercise(strengthDescentRunInput).descentRun = strengthDescentRunInput.checked;
    state.showResults = false;
    renderMaster();
    return;
  }

  const editOrRepeatBtn = event.target.closest('.mtest-edit-btn, .mtest-repeat-btn');
  if (editOrRepeatBtn) {
    const card = editOrRepeatBtn.closest('.athlete-item');
    const isRepeat = editOrRepeatBtn.classList.contains('mtest-repeat-btn');
    masterTestEditing.set(`${card.dataset.id}:${editOrRepeatBtn.dataset.test}`, isRepeat ? 'repeat' : 'edit');
    renderMaster();
    return;
  }

  const cancelBtn = event.target.closest('.mtest-cancel-btn');
  if (cancelBtn) {
    const card = cancelBtn.closest('.athlete-item');
    masterTestEditing.delete(`${card.dataset.id}:${cancelBtn.dataset.test}`);
    renderMaster();
    return;
  }

  const cancelEditButton = event.target.closest('.cancel-edit-btn');
  if (cancelEditButton) {
    const formItem = cancelEditButton.closest('.edit-form');
    if (formItem) {
      formItem.hidden = true;
    }
    return;
  }

  const editButton = event.target.closest('.edit-btn');
  if (editButton) {
    const item = editButton.closest('.athlete-item');
    const projectionPanel = item.querySelector('.projection-panel');
    const projectionButtonEl = item.querySelector('.projection-toggle');
    if (projectionPanel && !projectionPanel.hidden) {
      projectionPanel.hidden = true;
      masterExpandedPanels.delete(item.dataset.id);
      if (projectionButtonEl) {
        projectionButtonEl.setAttribute('aria-expanded', 'false');
        projectionButtonEl.style.transform = 'rotate(0deg)';
      }
    }

    let editForm = item.querySelector('.edit-form');
    if (!editForm) {
      const entryData = getMaster().find((e) => e.id === editButton.dataset.id);
      if (!entryData) {
        return;
      }
      masterCollapseOtherCards(item);
      editForm = createMasterEditForm(entryData);
      item.appendChild(editForm);
      editForm.hidden = false;
      scrollCardIntoView(item);
      return;
    }

    const willOpen = editForm.hidden;
    if (willOpen) {
      masterCollapseOtherCards(item);
    }
    editForm.hidden = !editForm.hidden;
    if (willOpen) {
      scrollCardIntoView(item);
    }
    return;
  }

  const projectionButton = resolveProjectionToggle(event);
  if (projectionButton) {
    const item = projectionButton.closest('.athlete-item');
    const panel = item.querySelector('.projection-panel');
    const isExpanded = projectionButton.getAttribute('aria-expanded') === 'true';
    const nextExpanded = !isExpanded;

    if (nextExpanded) {
      const editForm = item.querySelector('.edit-form');
      if (editForm && !editForm.hidden) {
        editForm.hidden = true;
      }
      masterCollapseOtherCards(item);
    }

    projectionButton.setAttribute('aria-expanded', String(nextExpanded));
    panel.hidden = !nextExpanded;
    projectionButton.style.transform = nextExpanded ? 'rotate(90deg)' : 'rotate(0deg)';
    if (nextExpanded) {
      masterExpandedPanels.add(item.dataset.id);
      scrollCardIntoView(item);
    } else {
      masterExpandedPanels.delete(item.dataset.id);
    }
    return;
  }

  const deleteButton = event.target.closest('.delete-btn');
  if (!deleteButton) {
    return;
  }
  const entryId = deleteButton.dataset.id;
  const entries = getMaster();
  const target = entries.find((entry) => entry.id === entryId);
  const label = target ? `${target.name} ${target.surname}`.trim() : 'questo atleta';

  const confirmed = await showConfirm(`Eliminare ${label}?`, {
    detail: "L'operazione non è reversibile.",
    confirmText: 'Elimina',
  });
  if (!confirmed) {
    return;
  }

  const remaining = entries.filter((entry) => entry.id !== entryId);
  await saveMaster(remaining);
  masterExpandedPanels.delete(entryId);
  masterTestEditing.delete(`${entryId}:vam`);
  masterTestEditing.delete(`${entryId}:thousand`);
  masterSeriesState.delete(entryId);
  masterSectionOpen.delete(`${entryId}:test`);
  masterSectionOpen.delete(`${entryId}:training`);
  masterSectionOpen.delete(`${entryId}:races`);
  MASTER_TEST_KEYS.forEach((key) => masterSectionOpen.delete(`${entryId}:hist-${key}`));
  [...masterSectionOpen.keys()].filter((key) => key.startsWith(`${entryId}:train-`)).forEach((key) => masterSectionOpen.delete(key));
  masterRaceEditing.delete(entryId);
  renderMaster();
  showToast('Eliminato!');
}

// Collega tutti i listener dell'istanza indicata (Master o Mezzofondo): gli
// elementi e le variabili sono quelli dell'istanza attiva al momento della
// chiamata, e ogni handler riattiva la sua istanza quando scatta.
// Conteggio cliccabile (Master/Mezzofondo): elenco compatto al posto delle
// card, stesso comportamento di quello già in Settore giovanile — ma senza
// i distintivi di esito concorso (non esistono qui), solo nome. Cliccare un
// nome chiude l'elenco e apre la card di quell'atleta.
function masterOpenCompactList() {
  if (!masterCompactListEl || !masterCountEl) {
    return;
  }
  masterCompactActive = true;
  const sorted = [...getMaster()].sort((a, b) => {
    const aName = `${a.name} ${a.surname}`.trim().toLowerCase();
    const bName = `${b.name} ${b.surname}`.trim().toLowerCase();
    return aName.localeCompare(bName, 'it');
  });
  masterCompactListEl.innerHTML = sorted.length
    ? sorted.map((entry) => `
        <button type="button" class="athlete-compact-row" data-id="${entry.id}">
          <span class="athlete-compact-name">${escapeHtml(entry.name)} ${escapeHtml(entry.surname)}</span>
        </button>
      `).join('')
    : '<div class="athlete-compact-empty">Nessun atleta ancora registrato.</div>';
  masterCompactListEl.hidden = false;
  masterListEl.hidden = true;
  masterEmptyState.style.display = 'none';
  if (masterPaginationNav) {
    masterPaginationNav.hidden = true;
  }
  masterCountEl.setAttribute('aria-expanded', 'true');
  masterCountEl.setAttribute('aria-label', 'Torna alle card');
  masterCountEl.innerHTML = ATHLETE_COUNT_CLOSE_ICON;
  requestAnimationFrame(() => masterCompactListEl.classList.add('is-in'));
}

function masterCloseCompactList({ focusId = null } = {}) {
  if (!masterCompactListEl || !masterCountEl) {
    return;
  }
  masterCompactActive = false;
  masterCountEl.setAttribute('aria-expanded', 'false');
  masterCountEl.setAttribute('aria-label', "Mostra l'elenco compatto degli atleti");

  const finishClose = () => {
    masterCompactListEl.hidden = true;
    renderMaster();
    if (focusId) {
      requestAnimationFrame(() => {
        const item = masterListEl.querySelector(`.athlete-item[data-id="${focusId}"]`);
        if (!item) {
          return;
        }
        const toggle = item.querySelector('.projection-toggle');
        if (toggle && toggle.getAttribute('aria-expanded') !== 'true') {
          toggle.click();
        } else {
          scrollCardIntoView(item);
        }
      });
    }
  };

  if (!masterCompactListEl.hidden) {
    masterCompactListEl.classList.remove('is-in');
    let done = false;
    const onEnd = () => {
      if (done) return;
      done = true;
      finishClose();
    };
    masterCompactListEl.addEventListener('transitionend', onEnd, { once: true });
    setTimeout(onEnd, 220);
  } else {
    finishClose();
  }
}

function masterWire(key) {
  masterUse(key);
  masterOn(key, masterListEl, 'click', handleMasterListClick);
  masterOn(key, masterListEl, 'submit', handleMasterEditSubmit);

  masterOn(key, masterCountEl, 'click', () => {
    if (masterCompactActive) {
      masterCloseCompactList();
    } else {
      masterOpenCompactList();
    }
  });

  masterOn(key, masterCompactListEl, 'click', (event) => {
    const row = event.target.closest('.athlete-compact-row');
    if (!row) {
      return;
    }
    masterCloseCompactList({ focusId: row.dataset.id });
  });

  // Ricorda quale delle tre <details> (Test/Allenamenti/Risultati gare) resta
  // aperta/chiusa tra un renderMaster() e l'altro. Capture (terzo parametro
  // true) invece di lasciar risalire l'evento: "toggle" non garantisce il
  // bubbling su tutti i motori, la cattura funziona comunque perché scende
  // sempre fino al target.
  masterOn(key, masterListEl, 'toggle', (event) => {
    const details = event.target;
    if (!(details instanceof HTMLDetailsElement) || !details.dataset.sectionKey) {
      return;
    }
    const card = details.closest('.athlete-item');
    if (!card) {
      return;
    }
    masterSectionOpen.set(`${card.dataset.id}:${details.dataset.sectionKey}`, details.open);
  }, true);

  // Simulatore ripetute: entrando in un campo ripetute/recupero il contenuto
  // è già selezionato, così la prima cifra digitata sostituisce il vecchio
  // valore invece di accodarsi (comodo per correggere un blocco già
  // compilato senza doverlo prima svuotare a mano). 'focusin' invece di
  // 'focus' perché quest'ultimo non risale (bubble) fino a masterListEl.
  masterOn(key, masterListEl, 'focusin', (event) => {
    const input = event.target.closest('.mseries-reps-input, .mseries-dist-input, .mseries-rec-input, .mseries-gap-rec-input, .mseries-rest-rec-input, .mseries-rec-meters-input, .mseries-rec-meters-walk-input, .mseries-rec-meters-run-input, .mseries-rec-pace-input, .mseries-dist-rec-input, .mseries-dist-rec-meters-input, .mseries-dist-rec-meters-walk-input, .mseries-dist-rec-meters-run-input, .mseries-dist-rec-pace-input, .mseries-strength-meters-input, .mseries-strength-descent-pace-input, .mseries-strength-reps-input, .mseries-strength-descent-reps-input, .mseries-fartlek-hard-input, .mseries-fartlek-easy-input, .mseries-fartlek-reps-input, .mseries-curve-laps-input');
    if (input) {
      input.select();
    }
  });

  // Backspace/Delete sulle cifre "vere" (stesso meccanismo dei calcolatori,
  // generalizzato per più input contemporaneamente sulla stessa pagina).
  masterOn(key, masterListEl, 'keydown', (event) => {
    const restRecInput = event.target.closest('.mseries-rest-rec-input');
    if (restRecInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      restRecInput.dataset.digits = (restRecInput.dataset.digits || '').slice(0, -1);
      restRecInput.value = seriesFormatRecMask(restRecInput.dataset.digits);
      const end = restRecInput.value.length;
      restRecInput.setSelectionRange(end, end);
      const restBlock = masterSeriesFindBlock(restRecInput);
      restBlock.recDigits = restRecInput.dataset.digits;
      masterSeriesUpdateRestNote(restRecInput, restBlock);
      masterSeriesInvalidate(restRecInput);
      return;
    }
    const gapRecInput = event.target.closest('.mseries-gap-rec-input');
    if (gapRecInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      gapRecInput.dataset.digits = (gapRecInput.dataset.digits || '').slice(0, -1);
      gapRecInput.value = seriesFormatRecMask(gapRecInput.dataset.digits);
      const end = gapRecInput.value.length;
      gapRecInput.setSelectionRange(end, end);
      const gapBlock = masterSeriesFindBlock(gapRecInput);
      gapBlock.gapBefore.recDigits = gapRecInput.dataset.digits;
      masterSeriesUpdateGapNote(gapRecInput, gapBlock.gapBefore);
      masterSeriesInvalidate(gapRecInput);
      return;
    }
    const recInput = event.target.closest('.mseries-rec-input');
    if (recInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      recInput.dataset.digits = (recInput.dataset.digits || '').slice(0, -1);
      recInput.value = seriesFormatRecMask(recInput.dataset.digits);
      const end = recInput.value.length;
      recInput.setSelectionRange(end, end);
      masterSeriesFindBlock(recInput).recDigits = recInput.dataset.digits;
      masterSeriesInvalidate(recInput);
      return;
    }
    const distRecInput = event.target.closest('.mseries-dist-rec-input');
    if (distRecInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      distRecInput.dataset.digits = (distRecInput.dataset.digits || '').slice(0, -1);
      distRecInput.value = seriesFormatRecMask(distRecInput.dataset.digits);
      const end = distRecInput.value.length;
      distRecInput.setSelectionRange(end, end);
      masterSeriesFindBlock(distRecInput).distRecDigits = distRecInput.dataset.digits;
      masterSeriesInvalidate(distRecInput);
      return;
    }
    const recPaceInput = event.target.closest('.mseries-rec-pace-input');
    if (recPaceInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      recPaceInput.dataset.digits = (recPaceInput.dataset.digits || '').slice(0, -1);
      recPaceInput.value = seriesFormatRecMask(recPaceInput.dataset.digits);
      const end = recPaceInput.value.length;
      recPaceInput.setSelectionRange(end, end);
      const block = masterSeriesFindBlock(recPaceInput);
      block.recPaceOverride = recPaceInput.dataset.digits;
      const entry = getMaster().find((e) => e.id === recPaceInput.closest('.athlete-item').dataset.id);
      masterSeriesUpdateRecMetersNote(recPaceInput, block, entry);
      masterSeriesInvalidate(recPaceInput);
      return;
    }
    const distRecPaceInput = event.target.closest('.mseries-dist-rec-pace-input');
    if (distRecPaceInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      distRecPaceInput.dataset.digits = (distRecPaceInput.dataset.digits || '').slice(0, -1);
      distRecPaceInput.value = seriesFormatRecMask(distRecPaceInput.dataset.digits);
      const end = distRecPaceInput.value.length;
      distRecPaceInput.setSelectionRange(end, end);
      const distBlock = masterSeriesFindBlock(distRecPaceInput);
      distBlock.distRecPaceOverride = distRecPaceInput.dataset.digits;
      const distEntry = getMaster().find((e) => e.id === distRecPaceInput.closest('.athlete-item').dataset.id);
      masterSeriesUpdateDistRecMetersNote(distRecPaceInput, distBlock, distEntry);
      masterSeriesInvalidate(distRecPaceInput);
      return;
    }
    const strengthDescentPaceInput = event.target.closest('.mseries-strength-descent-pace-input');
    if (strengthDescentPaceInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      strengthDescentPaceInput.dataset.digits = (strengthDescentPaceInput.dataset.digits || '').slice(0, -1);
      strengthDescentPaceInput.value = seriesFormatRecMask(strengthDescentPaceInput.dataset.digits);
      const end = strengthDescentPaceInput.value.length;
      strengthDescentPaceInput.setSelectionRange(end, end);
      const state = masterSeriesGetState(strengthDescentPaceInput.closest('.athlete-item').dataset.id);
      const ex = masterSeriesFindExercise(strengthDescentPaceInput);
      ex.descentPaceDigits = strengthDescentPaceInput.dataset.digits;
      masterSeriesUpdateStrengthPaceNote(strengthDescentPaceInput, ex);
      masterSeriesUpdateStrengthTotals(strengthDescentPaceInput, state.strength);
      masterSeriesInvalidate(strengthDescentPaceInput);
      return;
    }
    const trainingDoneInput = event.target.closest('.mtrain-done-input');
    if (trainingDoneInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      trainingDoneInput.dataset.digits = (trainingDoneInput.dataset.digits || '').slice(0, -1);
      trainingDoneInput.value = mtrainFormatDone(trainingDoneInput.dataset.digits, Number(trainingDoneInput.dataset.shown));
      const end = trainingDoneInput.value.length;
      trainingDoneInput.setSelectionRange(end, end);
      mtrainStoreDone(trainingDoneInput);
      return;
    }
    const raceResultInput = event.target.closest('.race-result-input');
    if (raceResultInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      raceResultInput.dataset.digits = (raceResultInput.dataset.digits || '').slice(0, -1);
      raceResultInput.value = formatRaceResultMask(raceResultInput.dataset.digits, masterRaceResultType(raceResultInput));
      const end = raceResultInput.value.length;
      raceResultInput.setSelectionRange(end, end);
      return;
    }
    const input = event.target.closest('.mtest-input');
    if (!input || (event.key !== 'Backspace' && event.key !== 'Delete')) {
      return;
    }
    event.preventDefault();
    input.dataset.digits = (input.dataset.digits || '').slice(0, -1);
    mtestApplyMask(input);
  });

  // Formato del risultato gara (con o senza ore) segue la distanza scelta nel
  // menu accanto: cambiandola si riapplica la maschera alle stesse cifre già
  // digitate, invece di dover riscrivere il risultato da capo.
  masterOn(key, masterListEl, 'change', (event) => {
    const curveFastInput = event.target.closest('.mseries-curve-fast-input');
    if (curveFastInput) {
      masterSeriesFindBlock(curveFastInput).fastPart = curveFastInput.value;
      return;
    }
    const raceFilterYear = event.target.closest('.race-filter-year');
    if (raceFilterYear) {
      const athleteId = raceFilterYear.closest('.race-filters').dataset.id;
      masterRaceGetFilters(athleteId).year = raceFilterYear.value;
      masterRaceRefreshList(athleteId);
      return;
    }
    const raceFilterType = event.target.closest('.race-filter-type');
    if (raceFilterType) {
      const athleteId = raceFilterType.closest('.race-filters').dataset.id;
      masterRaceGetFilters(athleteId).type = raceFilterType.value;
      masterRaceRefreshList(athleteId);
      return;
    }
    const raceTypeInput = event.target.closest('.race-type-input');
    if (raceTypeInput) {
      const form = raceTypeInput.closest('.race-form');
      const resultInput = form.querySelector('.race-result-input');
      resultInput.dataset.digits = (resultInput.dataset.digits || '').slice(0, raceResultMaxDigits(raceTypeInput.value));
      resultInput.value = formatRaceResultMask(resultInput.dataset.digits, raceTypeInput.value);
      return;
    }
    const recModeInput = event.target.closest('.mseries-rec-mode-input');
    if (recModeInput) {
      const state = masterSeriesGetState(recModeInput.closest('.athlete-item').dataset.id);
      masterSeriesFindBlock(recModeInput).recMode = recModeInput.value;
      state.showResults = false;
      renderMaster();
      return;
    }
    const distRecModeInput = event.target.closest('.mseries-dist-rec-mode-input');
    if (distRecModeInput) {
      const state = masterSeriesGetState(distRecModeInput.closest('.athlete-item').dataset.id);
      masterSeriesFindBlock(distRecModeInput).distRecMode = distRecModeInput.value;
      state.showResults = false;
      renderMaster();
      return;
    }
    const strengthTypeInput = event.target.closest('.mseries-strength-type-input');
    if (strengthTypeInput) {
      const state = masterSeriesGetState(strengthTypeInput.closest('.athlete-item').dataset.id);
      masterSeriesExerciseTypeChanged(masterSeriesFindExercise(strengthTypeInput), strengthTypeInput.value);
      state.showResults = false;
      renderMaster();
      return;
    }
    const strengthDescentTypeInput = event.target.closest('.mseries-strength-descent-type-input');
    if (strengthDescentTypeInput) {
      const state = masterSeriesGetState(strengthDescentTypeInput.closest('.athlete-item').dataset.id);
      masterSeriesFindExercise(strengthDescentTypeInput).descentType = strengthDescentTypeInput.value;
      state.showResults = false;
      renderMaster();
    }
  });

  masterOn(key, masterListEl, 'input', (event) => {
    const raceFilterQuery = event.target.closest('.race-filter-query');
    if (raceFilterQuery) {
      const athleteId = raceFilterQuery.closest('.race-filters').dataset.id;
      masterRaceGetFilters(athleteId).query = raceFilterQuery.value;
      masterRaceRefreshList(athleteId);
      return;
    }
    const notesInput = event.target.closest('.mtest-notes .notes-input');
    if (notesInput) {
      const button = notesInput.closest('.notes-new').querySelector('.notes-btn');
      button.disabled = notesInput.value.trim() === '';
      return;
    }
    const trainingDoneInput = event.target.closest('.mtrain-done-input');
    if (trainingDoneInput) {
      handleMasterTrainingDoneInput(trainingDoneInput);
      return;
    }
    const raceResultInput = event.target.closest('.race-result-input');
    if (raceResultInput) {
      const type = masterRaceResultType(raceResultInput);
      raceResultInput.dataset.digits = raceResultInput.value.replace(/[^0-9]/g, '').slice(0, raceResultMaxDigits(type));
      raceResultInput.value = formatRaceResultMask(raceResultInput.dataset.digits, type);
      const end = raceResultInput.value.length;
      raceResultInput.setSelectionRange(end, end);
      return;
    }
    const metersInput = event.target.closest('.mtest-meters-input');
    if (metersInput) {
      metersInput.value = metersInput.value.replace(/[^0-9]/g, '').slice(0, 5);
      return;
    }
    const repsInput = event.target.closest('.mseries-reps-input');
    if (repsInput) {
      repsInput.value = repsInput.value.replace(/[^0-9]/g, '').slice(0, 2);
      const repsBlock = masterSeriesFindBlock(repsInput);
      repsBlock.reps = repsInput.value;
      masterSeriesUpdateBlockVolumeNote(repsInput, repsBlock);
      masterSeriesUpdateRecSectionVisibility(repsInput, repsBlock);
      const repsState = masterSeriesGetState(repsInput.closest('.athlete-item').dataset.id);
      masterSeriesUpdateStrengthCorsaTotal(repsInput, repsState.strength);
      masterSeriesInvalidate(repsInput);
      return;
    }
    const distInput = event.target.closest('.mseries-dist-input');
    if (distInput) {
      distInput.value = distInput.value.replace(/[^0-9/]/g, '');
      const distBlock = masterSeriesFindBlock(distInput);
      distBlock.dist = distInput.value;
      masterSeriesUpdateBlockVolumeNote(distInput, distBlock);
      masterSeriesUpdateRecSectionVisibility(distInput, distBlock);
      const distState = masterSeriesGetState(distInput.closest('.athlete-item').dataset.id);
      masterSeriesUpdateStrengthCorsaTotal(distInput, distState.strength);
      masterSeriesInvalidate(distInput);
      return;
    }
    const gapRecInput = event.target.closest('.mseries-gap-rec-input');
    if (gapRecInput) {
      gapRecInput.dataset.digits = gapRecInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      gapRecInput.value = seriesFormatRecMask(gapRecInput.dataset.digits);
      const end = gapRecInput.value.length;
      gapRecInput.setSelectionRange(end, end);
      const gapBlock = masterSeriesFindBlock(gapRecInput);
      gapBlock.gapBefore.recDigits = gapRecInput.dataset.digits;
      masterSeriesUpdateGapNote(gapRecInput, gapBlock.gapBefore);
      masterSeriesInvalidate(gapRecInput);
      return;
    }
    const restRecInput = event.target.closest('.mseries-rest-rec-input');
    if (restRecInput) {
      restRecInput.dataset.digits = restRecInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      restRecInput.value = seriesFormatRecMask(restRecInput.dataset.digits);
      const end = restRecInput.value.length;
      restRecInput.setSelectionRange(end, end);
      const restBlock = masterSeriesFindBlock(restRecInput);
      restBlock.recDigits = restRecInput.dataset.digits;
      masterSeriesUpdateRestNote(restRecInput, restBlock);
      masterSeriesInvalidate(restRecInput);
      return;
    }
    // Fartlek/curve: testo libero, niente maschera — solo scrivere il
    // valore sul blocco giusto (masterSeriesFindBlock cerca sia tra i
    // blocchi di ripetute sia tra gli oggetti del giorno di forza).
    const fartlekHardInput = event.target.closest('.mseries-fartlek-hard-input');
    if (fartlekHardInput) {
      masterSeriesFindBlock(fartlekHardInput).hard = fartlekHardInput.value;
      return;
    }
    const fartlekEasyInput = event.target.closest('.mseries-fartlek-easy-input');
    if (fartlekEasyInput) {
      masterSeriesFindBlock(fartlekEasyInput).easy = fartlekEasyInput.value;
      return;
    }
    const fartlekRepsInput = event.target.closest('.mseries-fartlek-reps-input');
    if (fartlekRepsInput) {
      fartlekRepsInput.value = fartlekRepsInput.value.replace(/[^0-9]/g, '').slice(0, 2);
      masterSeriesFindBlock(fartlekRepsInput).reps = fartlekRepsInput.value;
      return;
    }
    const curveLapsInput = event.target.closest('.mseries-curve-laps-input');
    if (curveLapsInput) {
      curveLapsInput.value = curveLapsInput.value.replace(/[^0-9]/g, '').slice(0, 2);
      masterSeriesFindBlock(curveLapsInput).laps = curveLapsInput.value;
      return;
    }
    const recInput = event.target.closest('.mseries-rec-input');
    if (recInput) {
      recInput.dataset.digits = recInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      recInput.value = seriesFormatRecMask(recInput.dataset.digits);
      const end = recInput.value.length;
      recInput.setSelectionRange(end, end);
      masterSeriesFindBlock(recInput).recDigits = recInput.dataset.digits;
      masterSeriesInvalidate(recInput);
      return;
    }
    const distRecInput = event.target.closest('.mseries-dist-rec-input');
    if (distRecInput) {
      distRecInput.dataset.digits = distRecInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      distRecInput.value = seriesFormatRecMask(distRecInput.dataset.digits);
      const end = distRecInput.value.length;
      distRecInput.setSelectionRange(end, end);
      masterSeriesFindBlock(distRecInput).distRecDigits = distRecInput.dataset.digits;
      masterSeriesInvalidate(distRecInput);
      return;
    }
    const recPaceInput = event.target.closest('.mseries-rec-pace-input');
    if (recPaceInput) {
      recPaceInput.dataset.digits = recPaceInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      recPaceInput.value = seriesFormatRecMask(recPaceInput.dataset.digits);
      const end = recPaceInput.value.length;
      recPaceInput.setSelectionRange(end, end);
      const paceBlock = masterSeriesFindBlock(recPaceInput);
      paceBlock.recPaceOverride = recPaceInput.dataset.digits;
      const paceEntry = getMaster().find((e) => e.id === recPaceInput.closest('.athlete-item').dataset.id);
      masterSeriesUpdateRecMetersNote(recPaceInput, paceBlock, paceEntry);
      masterSeriesInvalidate(recPaceInput);
      return;
    }
    const distRecPaceInput = event.target.closest('.mseries-dist-rec-pace-input');
    if (distRecPaceInput) {
      distRecPaceInput.dataset.digits = distRecPaceInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      distRecPaceInput.value = seriesFormatRecMask(distRecPaceInput.dataset.digits);
      const end = distRecPaceInput.value.length;
      distRecPaceInput.setSelectionRange(end, end);
      const distPaceBlock = masterSeriesFindBlock(distRecPaceInput);
      distPaceBlock.distRecPaceOverride = distRecPaceInput.dataset.digits;
      const distPaceEntry = getMaster().find((e) => e.id === distRecPaceInput.closest('.athlete-item').dataset.id);
      masterSeriesUpdateDistRecMetersNote(distRecPaceInput, distPaceBlock, distPaceEntry);
      masterSeriesInvalidate(distRecPaceInput);
      return;
    }
    const recMetersInput = event.target.closest('.mseries-rec-meters-input, .mseries-rec-meters-walk-input, .mseries-rec-meters-run-input');
    if (recMetersInput) {
      recMetersInput.value = recMetersInput.value.replace(/[^0-9]/g, '').slice(0, 5);
      const metersBlock = masterSeriesFindBlock(recMetersInput);
      if (recMetersInput.classList.contains('mseries-rec-meters-walk-input')) {
        metersBlock.recMetersWalk = recMetersInput.value;
      } else if (recMetersInput.classList.contains('mseries-rec-meters-run-input')) {
        metersBlock.recMetersRun = recMetersInput.value;
      } else {
        metersBlock.recMeters = recMetersInput.value;
      }
      const metersEntry = getMaster().find((e) => e.id === recMetersInput.closest('.athlete-item').dataset.id);
      masterSeriesUpdateRecMetersNote(recMetersInput, metersBlock, metersEntry);
      masterSeriesInvalidate(recMetersInput);
      return;
    }
    const distRecMetersInput = event.target.closest('.mseries-dist-rec-meters-input, .mseries-dist-rec-meters-walk-input, .mseries-dist-rec-meters-run-input');
    if (distRecMetersInput) {
      distRecMetersInput.value = distRecMetersInput.value.replace(/[^0-9]/g, '').slice(0, 5);
      const distMetersBlock = masterSeriesFindBlock(distRecMetersInput);
      if (distRecMetersInput.classList.contains('mseries-dist-rec-meters-walk-input')) {
        distMetersBlock.distRecMetersWalk = distRecMetersInput.value;
      } else if (distRecMetersInput.classList.contains('mseries-dist-rec-meters-run-input')) {
        distMetersBlock.distRecMetersRun = distRecMetersInput.value;
      } else {
        distMetersBlock.distRecMeters = distRecMetersInput.value;
      }
      const distMetersEntry = getMaster().find((e) => e.id === distRecMetersInput.closest('.athlete-item').dataset.id);
      masterSeriesUpdateDistRecMetersNote(distRecMetersInput, distMetersBlock, distMetersEntry);
      masterSeriesInvalidate(distRecMetersInput);
      return;
    }
    const strengthMetersInput = event.target.closest('.mseries-strength-meters-input');
    if (strengthMetersInput) {
      strengthMetersInput.value = strengthMetersInput.value.replace(/[^0-9]/g, '').slice(0, 5);
      const state = masterSeriesGetState(strengthMetersInput.closest('.athlete-item').dataset.id);
      const ex = masterSeriesFindExercise(strengthMetersInput);
      ex.meters = strengthMetersInput.value;
      masterSeriesUpdateStrengthNote(strengthMetersInput, ex);
      masterSeriesUpdateStrengthPaceNote(strengthMetersInput, ex);
      masterSeriesUpdateStrengthTotals(strengthMetersInput, state.strength);
      masterSeriesInvalidate(strengthMetersInput);
      return;
    }
    const strengthDescentPaceInput = event.target.closest('.mseries-strength-descent-pace-input');
    if (strengthDescentPaceInput) {
      strengthDescentPaceInput.dataset.digits = strengthDescentPaceInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      strengthDescentPaceInput.value = seriesFormatRecMask(strengthDescentPaceInput.dataset.digits);
      const end = strengthDescentPaceInput.value.length;
      strengthDescentPaceInput.setSelectionRange(end, end);
      const state = masterSeriesGetState(strengthDescentPaceInput.closest('.athlete-item').dataset.id);
      const ex = masterSeriesFindExercise(strengthDescentPaceInput);
      ex.descentPaceDigits = strengthDescentPaceInput.dataset.digits;
      masterSeriesUpdateStrengthNote(strengthDescentPaceInput, ex);
      masterSeriesUpdateStrengthPaceNote(strengthDescentPaceInput, ex);
      masterSeriesUpdateStrengthTotals(strengthDescentPaceInput, state.strength);
      masterSeriesInvalidate(strengthDescentPaceInput);
      return;
    }
    const strengthRepsInput = event.target.closest('.mseries-strength-reps-input');
    if (strengthRepsInput) {
      strengthRepsInput.value = strengthRepsInput.value.replace(/[^0-9]/g, '').slice(0, 3);
      const state = masterSeriesGetState(strengthRepsInput.closest('.athlete-item').dataset.id);
      const ex = masterSeriesFindExercise(strengthRepsInput);
      ex.reps = strengthRepsInput.value;
      masterSeriesUpdateStrengthNote(strengthRepsInput, ex);
      masterSeriesUpdateStrengthTotals(strengthRepsInput, state.strength);
      masterSeriesInvalidate(strengthRepsInput);
      return;
    }
    const strengthDescentRepsInput = event.target.closest('.mseries-strength-descent-reps-input');
    if (strengthDescentRepsInput) {
      strengthDescentRepsInput.value = strengthDescentRepsInput.value.replace(/[^0-9]/g, '').slice(0, 3);
      const state = masterSeriesGetState(strengthDescentRepsInput.closest('.athlete-item').dataset.id);
      const ex = masterSeriesFindExercise(strengthDescentRepsInput);
      ex.descentReps = strengthDescentRepsInput.value;
      masterSeriesUpdateStrengthNote(strengthDescentRepsInput, ex);
      masterSeriesUpdateStrengthTotals(strengthDescentRepsInput, state.strength);
      masterSeriesInvalidate(strengthDescentRepsInput);
      return;
    }
    const input = event.target.closest('.mtest-input');
    if (!input) {
      return;
    }
    input.dataset.digits = input.value.replace(/[^0-9]/g, '').slice(0, 4);
    mtestApplyMask(input);
  });

  // Riordino dei box del giorno di forza (esercizio o blocco di corsa) con
  // pressione prolungata + trascinamento, vedi strengthDragStart/Move/End.
  masterOn(key, masterListEl, 'pointerdown', (event) => {
    const handle = event.target.closest('.mseries-strength-drag-handle');
    if (!handle) {
      return;
    }
    // Blocca subito il gesto nativo di selezione/callout del browser sulla
    // pressione prolungata: altrimenti su mobile vince quello, selezionando
    // il testo intorno, prima ancora che scatti il nostro timer.
    event.preventDefault();
    const pointerId = event.pointerId;
    strengthDragClearHold();
    strengthDragHoldTimer = setTimeout(() => {
      const unit = handle.closest(STRENGTH_DRAG_UNIT_SELECTOR);
      if (!unit) {
        return;
      }
      const state = masterSeriesGetState(handle.closest('.athlete-item').dataset.id);
      const getItems = unit.classList.contains('mseries-block-unit') ? () => state.blocks : () => state.strength.items;
      strengthDragStart(handle, pointerId, getItems, renderMaster);
    }, STRENGTH_DRAG_HOLD_MS);
  });
  masterOn(key, masterListEl, 'pointermove', strengthDragMove);
  masterOn(key, masterListEl, 'pointerup', strengthDragEnd);
  masterOn(key, masterListEl, 'pointercancel', strengthDragEnd);

  function masterSyncFilterChips() {
    setChipGroupSelection(masterSortChips, masterActiveSort);
  }

  function masterRevertFiltersDraft() {
    if (!masterFilterSnapshot) {
      return;
    }
    masterActiveSort = masterFilterSnapshot.sort;
    masterFilterSnapshot = null;
    masterCurrentPage = 1;
    masterSyncFilterChips();
    renderMaster();
  }

  function masterCloseToolPanels(except) {
    if (except !== 'search') {
      setCollapsibleOpen(masterToggleSearchButton, masterSearchPanel, false);
      masterToggleSearchButton.setAttribute('aria-label', 'Cerca atleta');
    }
    if (except !== 'filters') {
      if (!masterFiltersPanel.hidden) {
        masterRevertFiltersDraft();
      }
      setCollapsibleOpen(masterToggleFiltersButton, masterFiltersPanel, false);
      masterToggleFiltersButton.setAttribute('aria-label', 'Mostra filtri');
    }
  }

  masterOn(key, masterToggleSearchButton, 'click', () => {
    const open = masterSearchPanel.hidden;
    masterCloseToolPanels('search');
    setCollapsibleOpen(masterToggleSearchButton, masterSearchPanel, open);
    masterToggleSearchButton.setAttribute('aria-label', open ? 'Nascondi ricerca' : 'Cerca atleta');
    if (open) {
      masterSearchInput.focus();
    }
  });

  masterOn(key, masterToggleFiltersButton, 'click', () => {
    const open = masterFiltersPanel.hidden;
    masterCloseToolPanels('filters');
    if (open) {
      masterFilterSnapshot = { sort: masterActiveSort };
      masterSyncFilterChips();
      setCollapsibleOpen(masterToggleFiltersButton, masterFiltersPanel, true);
      masterToggleFiltersButton.setAttribute('aria-label', 'Chiudi filtri');
    } else {
      masterRevertFiltersDraft();
      setCollapsibleOpen(masterToggleFiltersButton, masterFiltersPanel, false);
      masterToggleFiltersButton.setAttribute('aria-label', 'Mostra filtri');
    }
  });

  masterOn(key, masterSortChips, 'click', (event) => {
    const chip = event.target.closest('.fchip');
    if (!chip || !masterSortChips.contains(chip)) {
      return;
    }
    setChipGroupSelection(masterSortChips, chip.dataset.value);
    masterActiveSort = chip.dataset.value;
    masterCurrentPage = 1;
    renderMaster();
  });

  masterOn(key, masterFiltersApplyButton, 'click', () => {
    masterFilterSnapshot = null;
    setCollapsibleOpen(masterToggleFiltersButton, masterFiltersPanel, false);
    masterToggleFiltersButton.setAttribute('aria-label', 'Mostra filtri');
  });

  masterOn(key, masterFiltersResetButton, 'click', () => {
    masterActiveSort = MASTER_FILTER_DEFAULTS.sort;
    masterCurrentPage = 1;
    masterSyncFilterChips();
    renderMaster();
  });

  masterSyncFilterChips();

  masterOn(key, masterSearchInput, 'input', () => {
    masterCurrentPage = 1;
    renderMaster();
  });
  wireSearchClear(masterSearchInput, document.getElementById(`${MASTER_INSTANCES[key].prefix}-search-clear`));

  if (masterPaginationNav) {
    masterOn(key, masterPaginationNav, 'click', (event) => {
      const button = event.target.closest('[data-page]');
      if (!button || button.disabled) {
        return;
      }
      const page = Number(button.dataset.page);
      if (!Number.isFinite(page) || page === masterCurrentPage) {
        return;
      }
      masterCurrentPage = page;
      renderMaster();
      const head = masterListEl.closest('.list-section')?.querySelector('.list-head');
      if (head) {
        head.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    });
  }

  // ----- Form di registrazione atleta master -----
  function updateMasterAvatarPreview() {
    if (currentMasterAvatarData) {
      masterAvatarPreview.style.backgroundImage = `url('${currentMasterAvatarData}')`;
      masterAvatarPreview.classList.remove('avatar-empty');
      masterAvatarPreview.innerHTML = '';
    } else {
      const name = masterNameInput.value.trim();
      const surname = masterSurnameInput.value.trim();
      if (name || surname) {
        masterAvatarPreview.classList.remove('avatar-empty');
        masterAvatarPreview.innerHTML = `<span class="avatar-initials">${getInitials(name, surname)}</span>`;
        masterAvatarPreview.style.backgroundImage = '';
      } else {
        masterAvatarPreview.classList.add('avatar-empty');
        masterAvatarPreview.innerHTML = '<span class="avatar-placeholder">+</span>';
        masterAvatarPreview.style.backgroundImage = '';
      }
    }
  }

  masterOn(key, masterAvatarInput, 'change', async (event) => {
    const file = event.target.files?.[0];
    if (file) {
      try {
        currentMasterAvatarData = await fileToBase64(file);
        updateMasterAvatarPreview();
      } catch (error) {
        console.error('Errore nel caricamento dell\'avatar:', error);
        alert('Errore nel caricamento dell\'immagine. Prova un file più piccolo.');
        masterAvatarInput.value = '';
        currentMasterAvatarData = null;
        updateMasterAvatarPreview();
      }
    } else {
      currentMasterAvatarData = null;
      updateMasterAvatarPreview();
    }
  });

  masterOn(key, masterAvatarPreview, 'click', () => {
    masterAvatarInput.click();
  });

  masterOn(key, masterNameInput, 'input', updateMasterAvatarPreview);
  masterOn(key, masterSurnameInput, 'input', updateMasterAvatarPreview);

  function openMasterRegisterScreen() {
    masterRegisterScreen.hidden = false;
    lockBodyScroll();
    masterRegisterScreen.scrollTop = 0;
    masterNameInput.focus();
  }

  function closeMasterRegisterScreen() {
    masterRegisterScreen.hidden = true;
    unlockBodyScroll();
  }

  if (masterOpenRegisterButton) {
    masterOn(key, masterOpenRegisterButton, 'click', openMasterRegisterScreen);
  }
  if (masterCloseRegisterButton) {
    masterOn(key, masterCloseRegisterButton, 'click', closeMasterRegisterScreen);
  }

  masterOn(key, masterForm, 'submit', async (event) => {
    event.preventDefault();
    const name = masterNameInput.value.trim();
    const surname = masterSurnameInput.value.trim();
    if (!name || !surname) {
      alert('Inserisci nome e cognome.');
      return;
    }

    const entries = getMaster();
    entries.push({
      id: `mas-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      surname,
      avatar: currentMasterAvatarData,
      createdAt: new Date().toISOString(),
    });

    await saveMaster(entries);
    masterCurrentPage = 1;
    renderMaster();

    masterForm.reset();
    currentMasterAvatarData = null;
    masterAvatarInput.value = '';
    updateMasterAvatarPreview();
    closeMasterRegisterScreen();
    showToast('Salvato!');
  });
}

masterWire('mezzofondo');
masterWire('master');


// ===================== "Programma allenamento" (solo C. Militari) =====================
// Elenco di voci a fisarmonica (titolo + testo), condiviso per tutta la
// sezione atleti militari — non legato a un singolo atleta. Ogni voce ha un
// corpo "contenteditable"; la formattazione (grassetto/corsivo/ecc.) si fa
// con i comandi nativi di iPhone sul testo selezionato, non con pulsanti
// nostri.
const STORAGE_KEY_TRAINING_NOTES = 'lapsi-training-notes';

const trainingNotesBackdrop = document.getElementById('training-notes-backdrop');
const trainingNotesOverlay = document.getElementById('training-notes-overlay');
const trainingNotesClose = document.getElementById('training-notes-close');
const trainingNotesList = document.getElementById('training-notes-list');
const trainingNotesAdd = document.getElementById('training-notes-add');
const trainingNotesSave = document.getElementById('training-notes-save');

let trainingActiveEditor = null;

function newTrainingEntryId() {
  return `tn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// Toglie tag/attributi pericolosi da un HTML prima di salvarlo o rimetterlo in
// pagina (l'editor produce solo b/i/u/font/div/br, ma un incolla potrebbe
// portare dentro altro).
function sanitizeTrainingHtml(html) {
  const temp = document.createElement('div');
  temp.innerHTML = html;
  const stripTags = ['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'form'];
  const walk = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === 1) {
        if (stripTags.includes(child.tagName.toLowerCase())) {
          child.remove();
          return;
        }
        [...child.attributes].forEach((attr) => {
          const isEventAttr = /^on/i.test(attr.name);
          const isUnsafeUrl = /^(href|src)$/i.test(attr.name) && /^\s*javascript:/i.test(attr.value);
          if (isEventAttr || isUnsafeUrl) {
            child.removeAttribute(attr.name);
          }
        });
        walk(child);
      } else if (child.nodeType !== 3) {
        child.remove();
      }
    });
  };
  walk(temp);
  return temp.innerHTML;
}

// Legge le voci salvate; converte automaticamente il vecchio formato (una
// singola stringa di testo semplice, con o senza marcatori **/*/_) in
// un'unica voce, senza perdere nulla.
function readTrainingEntries() {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY_TRAINING_NOTES);
  } catch (error) {
    console.warn('Errore lettura programma allenamento:', error);
    return [];
  }
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((entry) => entry && typeof entry === 'object')
        .map((entry) => ({
          id: entry.id || newTrainingEntryId(),
          title: String(entry.title || ''),
          html: String(entry.html || ''),
          date: entry.date ? String(entry.date) : '',
        }));
    }
  } catch (error) {
    // Non era JSON valido: è il vecchio formato a testo semplice, si migra sotto.
  }
  const legacyText = String(raw).trim();
  if (!legacyText) {
    return [];
  }
  return [{
    id: newTrainingEntryId(),
    title: 'Programma',
    html: escapeHtml(legacyText).replace(/\n/g, '<br>'),
  }];
}

function saveTrainingEntries(entries) {
  try {
    localStorage.setItem(STORAGE_KEY_TRAINING_NOTES, JSON.stringify(entries));
  } catch (error) {
    console.error('Impossibile salvare il programma allenamento:', error);
  }
}

// Allenamenti salvati dal simulatore "Ripetute brevi" dei C. Militari: qui
// dentro "Programma allenamento" compaiono raggruppati per mese, in automatico
// — un accordion per mese (il mese in corso già aperto), senza riferimenti
// agli atleti, solo nome e data di ciascun allenamento. I dati veri (blocchi,
// atleti) restano nel simulatore; qui è solo un promemoria.
const STORAGE_KEY_MIL_TRAININGS = 'lapsi-militari-trainings';
const IT_MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

function readMilTrainings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MIL_TRAININGS);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((t) => t && typeof t === 'object' && t.id && t.name && t.date)
      : [];
  } catch (error) {
    console.warn('Errore lettura allenamenti ripetute (militari):', error);
    return [];
  }
}

function saveMilTrainings(list) {
  try {
    localStorage.setItem(STORAGE_KEY_MIL_TRAININGS, JSON.stringify(list));
  } catch (error) {
    console.error('Impossibile salvare gli allenamenti ripetute (militari):', error);
  }
}

function milTrainingMonthKey(dateStr) {
  const t = parseItDate(dateStr);
  if (t === null) {
    return '0000-00';
  }
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function milTrainingMonthLabel(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  if (!year || !month) {
    return 'Senza data';
  }
  const name = IT_MONTHS[month - 1] || '';
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
}

// Nome del giorno abbreviato (Dom=0 ... Sab=6, come Date.getDay()), da
// anteporre alla data nelle righe di Programma allenamento.
const IT_WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];

function itWeekdayShort(dateStr) {
  const t = parseItDate(dateStr);
  return t === null ? '' : IT_WEEKDAYS_SHORT[new Date(t).getDay()];
}

function trainingDateLabel(dateStr) {
  const weekday = itWeekdayShort(dateStr);
  return weekday ? `${weekday} ${dateStr}` : dateStr;
}

// Lunedì della settimana di una data (chiave comparabile, per separare le
// voci di un mese in gruppi settimanali — vedi createMonthGroupElement).
// Null se la data non si legge, così quelle voci non spezzano nulla.
function weekStartKey(dateStr) {
  const t = parseItDate(dateStr);
  if (t === null) {
    return null;
  }
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  const isoWeekday = d.getDay() === 0 ? 7 : d.getDay(); // Lun=1 ... Dom=7
  d.setDate(d.getDate() - (isoWeekday - 1));
  return d.getTime();
}

function weekStartLabel(weekStartTime) {
  const d = new Date(weekStartTime);
  return `Settimana dal ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Anteprima in solo testo (senza tag) del contenuto html di una voce
// manuale, troncata via CSS (text-overflow) una volta mostrata — qui si
// toglie solo la formattazione, non la lunghezza.
function trainingEntryPreview(html) {
  const temp = document.createElement('div');
  temp.innerHTML = html || '';
  const text = (temp.textContent || '').replace(/\s+/g, ' ').trim();
  return text;
}

// Gruppi mese -> voci (allenamenti salvati dal simulatore + voci manuali
// insieme), mese in corso (o più recente) per primo, voci di ogni mese in
// ordine di data decrescente. Convivono nello stesso accordion di mese: può
// capitare un allenamento salvato dal simulatore E uno scritto a mano nello
// stesso mese.
function trainingMonthGroups() {
  const items = [
    ...readTrainingEntries().map((entry) => ({ kind: 'manual', ...entry })),
    ...readMilTrainings().map((training) => ({ kind: 'sim', ...training })),
  ];
  const groups = new Map();
  items.forEach((item) => {
    const key = milTrainingMonthKey(item.date);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(item);
  });
  return [...groups.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([key, groupItems]) => ({
      key,
      label: milTrainingMonthLabel(key),
      items: groupItems.sort((a, b) => (parseItDate(b.date) || 0) - (parseItDate(a.date) || 0)),
    }));
}

// Riga di un allenamento salvato dal simulatore "Crea allenamento":
// espandibile come le voci manuali (stesso .training-entry/toggle), ma il
// corpo mostra i tempi per atleta congelati al salvataggio invece di un
// editor — riusa milAthleteCompactRowMarkup, la stessa riga ultra-compatta
// già usata dentro il simulatore.
// Stesso riepilogo di masterTrainingWorkoutSummaryMarkup, ma per un
// allenamento salvato dai Militari: qui training.strength.items (non
// rawStrength) ha già il dettaglio di ogni esercizio, mai congelato via
// stime come i blocchi di Master.
function milTrainingWorkoutSummaryMarkup(training, resultBlocks) {
  const lines = [];

  // Stesso recupero "tra i blocchi" (gapBefore) mancante nel riepilogo
  // Master — vedi masterTrainingWorkoutSummaryMarkup.
  const gapSuffix = (block, skip) => {
    if (skip || !block.gapBefore || block.gapBefore.skip) {
      return '';
    }
    const rec = seriesParseRecSeconds(block.gapBefore.recDigits);
    if (!rec) {
      return '';
    }
    const label = seriesFormatRecMask(block.gapBefore.recDigits);
    const activeNote = block.gapBefore.recActive ? ' (attivo)' : '';
    return ` — pausa ${label}${activeNote} prima`;
  };
  // resultBlocks contiene già tutti i blocchi di ripetute espansi (sia i
  // "blocchi di corsa" del giorno di forza che quelli fuori, vedi
  // milTrainingSimRowMarkup): una riga per ogni copia espansa di un "×N",
  // stesso schema id/id-g2/id-g3 di masterSeriesExpandGroupedBlocks.
  const pushBlockGroupLines = (rawId, isFirstInSequence) => {
    resultBlocks
      .filter((b) => b.id === rawId || b.id.startsWith(`${rawId}-g`))
      .forEach((block, i) => {
        const prefix = block.kind === 'repeat' ? 'Corsa ' : '';
        const distRecLabel = masterTrainingDistRecLabel(block);
        lines.push(`${prefix}${masterTrainingBlockLabel(block)}, ${masterTrainingRecLabel(block)}${distRecLabel ? `, ${distRecLabel}` : ''}${gapSuffix(block, isFirstInSequence && i === 0)}`);
      });
  };

  // Giorno di forza: stesso ordine vero di training.strength.items
  // (riordinabile a mano) invece di raggruppare per tipo.
  if (training.strength && training.strength.enabled) {
    (training.strength.items || []).forEach((item, index) => {
      if (item.kind === 'repeat') {
        pushBlockGroupLines(item.id, index === 0);
      } else if (item.kind === 'rest') {
        lines.push(masterSeriesRestSummaryText(item));
      } else {
        lines.push(masterSeriesStrengthExerciseSummaryText(item));
      }
    });
  }

  // Blocchi fuori dal giorno di forza, nello stesso ordine di
  // training.blocks (raw, riordinabile a mano) invece di "prima tutte le
  // ripetute, poi i riposi".
  const rawMilBlocks = Array.isArray(training.blocks) ? training.blocks : [];
  rawMilBlocks.forEach((block, index) => {
    if (block.kind === 'rest') {
      lines.push(masterSeriesRestSummaryText(block));
    } else if (block.kind === 'fartlek') {
      lines.push(masterSeriesFartlekSummaryText(block));
    } else if (block.kind === 'curve') {
      lines.push(masterSeriesCurveSummaryText(block));
    } else {
      pushBlockGroupLines(block.id, index === 0);
    }
  });

  if (!lines.length) {
    return '';
  }
  return `
    <div class="mtrain-workout-summary">
      <div class="mtrain-workout-summary-title">Allenamento svolto</div>
      <ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
    </div>
  `;
}

function milTrainingSimRowMarkup(training) {
  const chevron = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
  // training.blocks è salvato raw/raggruppato (vedi handleMilSeriesSave):
  // qui per le previsioni va separato come nel simulatore live — vedi
  // masterSeriesExpandGroupedBlocks.
  const blocks = masterSeriesExpandGroupedBlocks(Array.isArray(training.blocks) ? training.blocks : []);
  // I "blocchi di corsa" del giorno di forza sono ripetute vere e proprie:
  // entrano anche loro nelle previsioni per atleta, prima dei blocchi
  // principali — altrimenti un allenamento fatto solo di giorno di forza
  // (o che finiva con uno di questi blocchi) restava vuoto nello storico,
  // pur avendo salvato tutto (vedi handleMilSeriesSave).
  const strength = training.strength && training.strength.enabled ? training.strength : null;
  const repeatItems = strength ? masterSeriesExpandGroupedBlocks((strength.items || []).filter((item) => item.kind === 'repeat')) : [];
  // Riposi/fartlek/curve non hanno un tempo da prevedere: fuori da qui
  // (restano comunque nel riepilogo "Allenamento svolto" sopra, vedi
  // milTrainingWorkoutSummaryMarkup).
  const resultBlocks = [...repeatItems, ...blocks.filter((block) => block.kind !== 'rest' && block.kind !== 'fartlek' && block.kind !== 'curve')];
  const athletes = Array.isArray(training.athletes) ? training.athletes : [];
  const totalKm = Number(training.totalKm) || 0;
  const athletesMarkup = (resultBlocks.length && athletes.length)
    ? `<div class="mil-ath-compact-list">${athletes.map((athlete) => milAthleteCompactRowMarkup(athlete, resultBlocks, totalKm, { readOnly: true })).join('')}</div>`
    : '';
  const { volumeLine, eccentricLine } = strength ? masterSeriesStrengthSummaryLines(strength) : { volumeLine: '', eccentricLine: '' };
  const strengthSummaryMarkup = strength ? `${volumeLine}${eccentricLine}` : '';
  const workoutSummaryMarkup = milTrainingWorkoutSummaryMarkup(training, resultBlocks);
  const bodyMarkup = (athletesMarkup || strengthSummaryMarkup || workoutSummaryMarkup)
    ? `${workoutSummaryMarkup}${strengthSummaryMarkup}${athletesMarkup}`
    : '<div class="mil-ath-empty">Nessun dettaglio salvato per questo allenamento.</div>';

  const item = document.createElement('div');
  item.className = 'training-entry training-entry-sim';
  item.dataset.id = training.id;
  item.innerHTML = `
    <div class="mil-training-row">
      <span class="mil-training-date">${escapeHtml(trainingDateLabel(training.date))}</span>
      <span class="mil-training-name" title="${escapeHtml(training.name)}">${escapeHtml(training.name)}</span>
      <button type="button" class="training-entry-toggle" aria-expanded="false" aria-label="Apri/chiudi dettagli">${chevron}</button>
      <button type="button" class="training-entry-date-edit" aria-label="Cambia la data di questo allenamento">${MTEST_CALENDAR_ICON}</button>
      <button type="button" class="mil-training-edit" data-id="${escapeHtml(training.id)}" aria-label="Modifica questo allenamento">${MTEST_EDIT_ICON}</button>
      <button type="button" class="mil-training-del" data-id="${escapeHtml(training.id)}" aria-label="Elimina questo allenamento">${MTEST_DEL_ICON}</button>
    </div>
    <div class="training-entry-body" hidden>${bodyMarkup}</div>
  `;
  return item;
}

// Il "guscio" di un mese: le voci manuali restano elementi DOM veri (servono
// per leggerne dopo titolo/testo al Salva), quelle del simulatore sono solo
// markup, non modificabili da qui.
function createMonthGroupElement(group, expanded) {
  const chevron = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
  const wrapper = document.createElement('div');
  wrapper.className = 'training-entry training-entry-month';
  wrapper.dataset.month = group.key;
  wrapper.innerHTML = `
    <div class="training-entry-header">
      <span class="training-entry-title training-entry-title-static">${escapeHtml(group.label)}</span>
      <button type="button" class="training-entry-toggle" aria-expanded="${expanded}" aria-label="Apri/chiudi mese">${chevron}</button>
    </div>
    <div class="training-entry-body" ${expanded ? '' : 'hidden'}></div>
  `;
  const body = wrapper.querySelector(':scope > .training-entry-body');
  if (!group.items.length) {
    body.innerHTML = '<div class="mil-training-empty">Nessun allenamento in questo mese.</div>';
  } else {
    // Un separatore quando la settimana cambia da una voce all'altra (le
    // voci sono già in ordine di data decrescente) — solo per orientarsi
    // dentro un mese con molti allenamenti, non tocca il raggruppamento
    // reale (resta tutto nello stesso mese).
    let lastWeek;
    group.items.forEach((item) => {
      const week = weekStartKey(item.date);
      if (week !== null && week !== lastWeek) {
        const divider = document.createElement('div');
        divider.className = 'training-week-divider';
        divider.textContent = weekStartLabel(week);
        body.appendChild(divider);
        lastWeek = week;
      }
      if (item.kind === 'sim') {
        body.appendChild(milTrainingSimRowMarkup(item));
      } else {
        body.appendChild(trainingEntryTemplate(item, { expanded: false }));
      }
    });
  }
  return wrapper;
}

function collectTrainingEntriesFromDom() {
  if (!trainingNotesList) {
    return [];
  }
  return [...trainingNotesList.querySelectorAll('.training-entry-manual')].map((el) => {
    const html = sanitizeTrainingHtml(el.querySelector('.training-entry-editor').innerHTML);
    return {
      id: el.dataset.id,
      date: el.dataset.date || '',
      title: trainingEntryPreview(html),
      html,
    };
  });
}

// Voce manuale già salvata (o che lo sta per essere): riga compatta uguale a
// quella del simulatore (data + testo troncato + cestino), con un asterisco
// distintivo e un toggle per apire/chiudere l'editor sotto — "Devono essere
// uguali", chiesto esplicitamente dall'utente, cambia solo il marcatore.
function trainingEntryTemplate(entry, { expanded = false } = {}) {
  const chevron = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
  const trash = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/></svg>';
  const preview = trainingEntryPreview(entry.html) || 'Voce senza testo';

  const item = document.createElement('div');
  item.className = 'training-entry training-entry-manual';
  item.dataset.id = entry.id;
  item.dataset.date = entry.date || '';
  item.innerHTML = `
    <div class="mil-training-row">
      <span class="mil-training-date">${escapeHtml(trainingDateLabel(entry.date))}</span>
      <span class="mil-training-name" title="${escapeHtml(preview)}">${escapeHtml(preview)} <span class="mil-training-manual-mark" title="Voce inserita manualmente">*</span></span>
      <button type="button" class="training-entry-toggle" aria-expanded="${expanded}" aria-label="Apri/chiudi voce">${chevron}</button>
      <button type="button" class="training-entry-date-edit" aria-label="Cambia la data di questa voce">${MTEST_CALENDAR_ICON}</button>
      <button type="button" class="training-entry-del" aria-label="Elimina voce">${trash}</button>
    </div>
    <div class="training-entry-body" ${expanded ? '' : 'hidden'}>
      <div class="training-entry-editor" contenteditable="true" data-placeholder="Scrivi qui…"></div>
      <div class="training-entry-manual-note"><em>* voce inserita manualmente</em></div>
    </div>
  `;
  item.querySelector('.training-entry-editor').innerHTML = entry.html || '';
  return item;
}

// Voce appena creata con "+ Nuova voce": solo il testo da scrivere, niente
// accordion/toggle (non c'è ancora nulla da richiudere) — prende l'aspetto
// della riga compatta solo al primo Salva, quando la lista viene rigenerata.
function trainingEntryNewTemplate(entry) {
  const trash = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 10v6M14 10v6"/></svg>';

  const item = document.createElement('div');
  item.className = 'training-entry training-entry-manual training-entry-new';
  item.dataset.id = entry.id;
  item.dataset.date = entry.date || '';
  item.innerHTML = `
    <div class="training-entry-new-header">
      <span class="mil-training-date">${escapeHtml(trainingDateLabel(entry.date))}</span>
      <button type="button" class="training-entry-del" aria-label="Annulla">${trash}</button>
    </div>
    <div class="training-entry-body">
      <div class="training-entry-editor" contenteditable="true" data-placeholder="Scrivi qui…"></div>
    </div>
  `;
  return item;
}

function renderTrainingEntries() {
  if (!trainingNotesList) {
    return;
  }
  trainingNotesList.innerHTML = '';
  trainingActiveEditor = null;
  const groups = trainingMonthGroups();
  if (!groups.length) {
    trainingNotesList.innerHTML = '<div class="training-notes-empty">Nessuna voce ancora. Tocca "+ Nuova voce" per aggiungerne una.</div>';
    return;
  }
  groups.forEach((group, index) => {
    trainingNotesList.appendChild(createMonthGroupElement(group, index === 0));
  });
}

// Una sola voce aperta per volta, ma per livello: aprirne una chiude solo le
// "sorelle" allo stesso livello (gli altri mesi, oppure le altre voci
// manuali dentro lo stesso mese) — due livelli di accordion ora che le voci
// manuali vivono dentro il mese, non più uno solo piatto.
function toggleTrainingEntry(entryEl) {
  const body = entryEl.querySelector(':scope > .training-entry-body');
  const toggleBtn = entryEl.querySelector(':scope > .training-entry-toggle, :scope > .training-entry-header .training-entry-toggle, :scope > .mil-training-row .training-entry-toggle');
  const wasOpen = body && !body.hidden;

  [...entryEl.parentElement.children].forEach((sibling) => {
    if (sibling === entryEl || !sibling.classList || !sibling.classList.contains('training-entry')) {
      return;
    }
    const otherBody = sibling.querySelector(':scope > .training-entry-body');
    const otherToggle = sibling.querySelector(':scope > .training-entry-toggle, :scope > .training-entry-header .training-entry-toggle, :scope > .mil-training-row .training-entry-toggle');
    if (otherBody) otherBody.hidden = true;
    if (otherToggle) otherToggle.setAttribute('aria-expanded', 'false');
  });

  if (wasOpen) {
    body.hidden = true;
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
    if (trainingActiveEditor && entryEl.contains(trainingActiveEditor)) {
      trainingActiveEditor = null;
    }
  } else {
    if (body) body.hidden = false;
    if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'true');
    const editor = entryEl.querySelector('.training-entry-editor');
    if (editor) {
      trainingActiveEditor = editor;
      editor.focus();
    }
  }
}

function openTrainingNotes() {
  if (!trainingNotesOverlay || !trainingNotesBackdrop || !trainingNotesList) {
    return;
  }
  renderTrainingEntries();
  trainingNotesBackdrop.hidden = false;
  trainingNotesOverlay.hidden = false;
  lockBodyScroll();
}

function closeTrainingNotes() {
  if (!trainingNotesOverlay || !trainingNotesBackdrop) {
    return;
  }
  trainingNotesOverlay.hidden = true;
  trainingNotesBackdrop.hidden = true;
  unlockBodyScroll();
}

if (trainingNotesFab) {
  trainingNotesFab.addEventListener('click', openTrainingNotes);
}
if (trainingNotesClose) {
  trainingNotesClose.addEventListener('click', closeTrainingNotes);
}
if (trainingNotesBackdrop) {
  trainingNotesBackdrop.addEventListener('click', closeTrainingNotes);
}
if (trainingNotesAdd) {
  trainingNotesAdd.addEventListener('click', () => {
    const emptyState = trainingNotesList.querySelector('.training-notes-empty');
    if (emptyState) {
      emptyState.remove();
    }
    const today = shortYearDate(getNowParts().date);
    const monthKey = milTrainingMonthKey(today);
    let monthEl = trainingNotesList.querySelector(`.training-entry-month[data-month="${monthKey}"]`);
    if (!monthEl) {
      monthEl = createMonthGroupElement({ key: monthKey, label: milTrainingMonthLabel(monthKey), items: [] }, true);
      // Mantiene l'ordine (mese più recente in cima) invece di accodarlo e basta.
      const existingMonths = [...trainingNotesList.querySelectorAll('.training-entry-month')];
      const before = existingMonths.find((el) => el.dataset.month < monthKey);
      trainingNotesList.insertBefore(monthEl, before || trainingNotesList.firstChild);
    }
    const body = monthEl.querySelector(':scope > .training-entry-body');
    const placeholder = body.querySelector('.mil-training-empty');
    if (placeholder) {
      placeholder.remove();
    }
    const item = trainingEntryNewTemplate({ id: newTrainingEntryId(), html: '', date: today });
    body.insertBefore(item, body.firstChild);
    if (monthEl.querySelector(':scope > .training-entry-body').hidden) {
      toggleTrainingEntry(monthEl);
    }
    const editor = item.querySelector('.training-entry-editor');
    trainingActiveEditor = editor;
    editor.focus();
    item.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });
}
if (trainingNotesSave) {
  trainingNotesSave.addEventListener('click', () => {
    const entries = collectTrainingEntriesFromDom()
      .filter((entry) => entry.html.replace(/<[^>]*>/g, '').trim());
    saveTrainingEntries(entries);
    renderTrainingEntries();
    showToast('Salvato!');
  });
}
if (trainingNotesList) {
  trainingNotesList.addEventListener('click', async (event) => {
    const toggleBtn = event.target.closest('.training-entry-toggle');
    const delBtn = event.target.closest('.training-entry-del');

    if (toggleBtn) {
      toggleTrainingEntry(toggleBtn.closest('.training-entry'));
      return;
    }

    const dateEditBtn = event.target.closest('.training-entry-date-edit');
    if (dateEditBtn) {
      const entryEl = dateEditBtn.closest('.training-entry');
      const isSim = entryEl.classList.contains('training-entry-sim');
      // Le voci manuali restano in sospeso nel DOM fino al "Salva" globale
      // (vedi collectTrainingEntriesFromDom), quelle del simulatore invece
      // si scrivono subito, come già fa mil-training-del.
      const currentDate = isSim
        ? (readMilTrainings().find((t) => t.id === entryEl.dataset.id) || {}).date
        : entryEl.dataset.date;
      const newDate = await showDateChangePrompt(currentDate);
      if (newDate === null) {
        return;
      }
      if (isSim) {
        saveMilTrainings(readMilTrainings().map((t) => (t.id === entryEl.dataset.id ? { ...t, date: newDate } : t)));
        renderTrainingEntries();
      } else {
        entryEl.dataset.date = newDate;
        entryEl.querySelector('.mil-training-date').textContent = trainingDateLabel(newDate);
      }
      return;
    }

    const milEditBtn = event.target.closest('.mil-training-edit');
    if (milEditBtn) {
      const training = readMilTrainings().find((t) => t.id === milEditBtn.dataset.id);
      if (!training) {
        return;
      }
      milSeriesState = {
        blocks: Array.isArray(training.blocks) ? JSON.parse(JSON.stringify(training.blocks)) : [masterSeriesDefaultBlock()],
        showResults: false,
        removedAthletes: new Set(),
        strength: training.strength ? JSON.parse(JSON.stringify(training.strength)) : masterSeriesDefaultStrength(),
        editingTrainingId: training.id,
      };
      closeTrainingNotes();
      openMilSeries();
      return;
    }

    const milDelBtn = event.target.closest('.mil-training-del');
    if (milDelBtn) {
      const row = milDelBtn.closest('.mil-training-row');
      const trainingName = row.querySelector('.mil-training-name').textContent.trim() || 'questo allenamento';
      const confirmed = await showConfirm(`Eliminare "${trainingName}"?`, {
        detail: "L'operazione non è reversibile.",
        confirmText: 'Elimina',
      });
      if (!confirmed) {
        return;
      }
      saveMilTrainings(readMilTrainings().filter((t) => t.id !== milDelBtn.dataset.id));
      renderTrainingEntries();
      return;
    }

    if (delBtn) {
      const entryEl = delBtn.closest('.training-entry');
      const editorEl = entryEl.querySelector('.training-entry-editor');
      const title = (editorEl && trainingEntryPreview(editorEl.innerHTML)) || 'questa voce';
      const confirmed = await showConfirm(`Eliminare "${title}"?`, {
        detail: 'Diventa definitivo solo premendo Salva.',
        confirmText: 'Elimina',
      });
      if (!confirmed) {
        return;
      }
      if (trainingActiveEditor && entryEl.contains(trainingActiveEditor)) {
        trainingActiveEditor = null;
      }
      const monthBody = entryEl.closest('.training-entry-month')?.querySelector(':scope > .training-entry-body');
      entryEl.remove();
      if (monthBody && !monthBody.children.length) {
        monthBody.innerHTML = '<div class="mil-training-empty">Nessun allenamento in questo mese.</div>';
      }
    }
  });
  trainingNotesList.addEventListener('focusin', (event) => {
    const editor = event.target.closest('.training-entry-editor');
    if (editor && editor !== trainingActiveEditor) {
      trainingActiveEditor = editor;
    }
  });
}

// ===================== "Ripetute brevi" nei C. Militari =====================
// Stesso costruttore a blocchi (reps × distanze, recupero, pause tra le
// serie) del simulatore dentro ogni card Master — riusa le sue funzioni pure
// (masterSeriesDefaultBlock, masterSeriesBlockRowMarkup, ecc., che prendono
// solo "block" come argomento e non toccano lo stato di Master) ma applicato
// a TUTTI gli atleti ancora in corso insieme, non a uno solo: non è legato a
// nessuna card, vive nel suo overlay (#mil-series-overlay), aperto dal FAB
// "Ripetute brevi" quando si è nella sezione C. Militari. Il simulatore
// dentro la card Master resta quello com'è, non lo tocca in nessun punto.
let milSeriesState = { blocks: [masterSeriesDefaultBlock()], showResults: false, removedAthletes: new Set(), strength: masterSeriesDefaultStrength() };

const milSeriesBackdrop = document.getElementById('mil-series-backdrop');
const milSeriesOverlay = document.getElementById('mil-series-overlay');
const milSeriesClose = document.getElementById('mil-series-close');
const milSeriesBody = document.getElementById('mil-series-body');

// Atleti ancora "in corso" (nessun esito concorso deciso) con un passo di
// riferimento: il tempo equivalente sul 1000 ricavato dal loro miglior
// risultato di corsa (stessa logica delle vecchie proiezioni — metri ÷
// tempo — ma qui alimenta il simulatore invece di una tabella a parte).
function milActiveAthletesWithPace() {
  return getAthletes()
    .filter((entry) => !entry.competitionResult)
    .map((entry) => {
      // L'ULTIMO risultato di corsa, non il migliore: un PB di mesi fa non
      // dice più nulla sul passo attuale dell'atleta.
      const timedRuns = getAthleteTimeRecords(entry)
        .filter((record) => record.activity !== 'Salto in alto' && parseTimeToSeconds(record.time) > 0);
      const latest = timedRuns.length ? timedRuns[timedRuns.length - 1] : null;
      if (!latest) {
        return null;
      }
      const seconds = parseTimeToSeconds(latest.time);
      const meters = getActivityMeters(latest.activity || entry.activity || '1km');
      if (!seconds || !meters) {
        return null;
      }
      const T = Math.round((seconds / meters) * 1000);
      // I militari non hanno un test VAM proprio: per il passo di recupero
      // in metri (vedi masterSeriesResolveRecovery) si stima dallo stesso T
      // già usato per i tempi delle ripetute, così resta coerente con quelli.
      return { id: entry.id, name: `${entry.name} ${entry.surname}`.trim() || 'Atleta', T, vam: MezzofondoCalc.vamFromThousand(T) };
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name, 'it'));
}

function milSeriesFindBlock(inputEl) {
  return milSeriesState.blocks.find((b) => b.id === inputEl.dataset.blockId)
    || milSeriesState.strength.items.find((it) => it.id === inputEl.dataset.blockId);
}

function milSeriesFindExercise(inputEl) {
  return milSeriesState.strength.items.find((it) => it.id === inputEl.dataset.exId);
}

function milSeriesEditorMarkup() {
  const mode = masterSeriesMode(milSeriesState);
  const blocksMarkup = mode === 'forza' ? '' : milSeriesState.blocks
    .map((block, index) => masterSeriesBlockUnitMarkup(block, index, null, mode === 'ripetute' && index !== 0))
    .join('');
  const modeMarkup = `
    <div class="mseries-mode-row">
      ${MASTER_MODES.map(([value, label]) => `
        <button type="button" class="mseries-mode-btn${mode === value ? ' mseries-mode-btn-active' : ''}" data-mode="${value}" id="mil-series-mode-${value}">${escapeHtml(label)}</button>
      `).join('')}
    </div>
  `;
  // Stesso grafico a barre già visibile mentre si costruisce la serie (vedi
  // masterSeriesBuilderMarkup) — qui i blocchi non sono ancora "espansi"
  // (×N resta un unico blocco finché non si salva/calcola).
  const repeatItems = milSeriesState.strength.enabled
    ? masterSeriesExpandGroupedBlocks(milSeriesState.strength.items.filter((item) => item.kind === 'repeat'))
    : [];
  const chartMarkup = masterSeriesWorkoutChartMarkup(masterSeriesWorkoutChartSegments([...repeatItems, ...masterSeriesExpandGroupedBlocks(milSeriesState.blocks)]));
  return `
    <div class="mil-series-panel">
      <p class="vsp-intro">Configura l'allenamento: vale per tutti gli atleti ancora in corso, ciascuno sul proprio passo.</p>
      ${modeMarkup}
      ${masterSeriesStrengthMarkup(milSeriesState.strength)}
      ${chartMarkup}
      <div class="mseries-blocks">${blocksMarkup}</div>
      ${mode !== 'ripetute' ? '' : `
        <div class="mseries-add-row">
          <button type="button" class="mseries-add-block-btn" id="mil-series-add-block">${MTEST_PLUS_ICON} Aggiungi blocco</button>
          ${masterSeriesBlockClipboard ? `<button type="button" class="mseries-block-paste-btn" id="mil-series-block-paste">${MTEST_COPY_ICON} Incolla</button>` : ''}
        </div>
      `}
      <button type="button" class="mseries-calc-btn" id="mil-series-calc-btn">Calcola serie</button>
      ${milSeriesState.editingTrainingId ? '<button type="button" class="mseries-cancel-edit-btn" id="mil-series-cancel-edit-btn">Annulla modifica</button>' : ''}
    </div>
  `;
}

// Tempi di un blocco, uno "span" per distanza con l'etichetta sempre
// incollata al tempo (es. "400m 1′24″") — mai solo il tempo nudo, altrimenti
// a riga già fatta non si capisce più a quale distanza si riferisce,
// soprattutto se il testo va a capo in mezzo a un gruppo.
function milCompactBlockPairs(block, T, totalKm, vam = null) {
  const distances = masterSeriesParseDistances(block.dist);
  const resolved = masterSeriesResolveRecovery(block, vam);
  if (!distances.length || !resolved) {
    return ['<span class="mil-time-pair mil-time-pair-invalid">blocco incompleto</span>'];
  }
  const effRec = resolved.effRec;
  return distances.map((dist) => {
    const seconds = RipeteCalc.repeatSecondsForDist(T, dist, totalKm, effRec);
    const time = escapeHtml(RipeteCalc.formatSeconds(seconds));
    return `<span class="mil-time-pair"><b>${dist}m</b><span class="mil-time-val">${time}</span><span class="mil-time-extra">${escapeHtml(masterSeriesPaceLabel(dist, seconds))} · ${escapeHtml(masterSeriesPer100Label(dist, seconds))}</span></span>`;
  });
}

// Una riga per distanza, impilate — invece che in fila su un unico rigo —
// così l'elenco resta ordinato anche con più distanze o più blocchi, senza
// bisogno di andare a capo in mezzo a un testo lungo. I blocchi diversi sono
// separati da un filo tratteggiato.
function milAthleteCompactRowMarkup(athlete, blocks, totalKm, { readOnly = false } = {}) {
  const timesHtml = blocks
    .map((block) => `<span class="mil-block-group">${milCompactBlockPairs(block, athlete.T, totalKm, athlete.vam).join('')}</span>`)
    .join('');
  const delButton = readOnly
    ? ''
    : `<button type="button" class="mil-ath-del" data-ath="${escapeHtml(athlete.id)}" aria-label="Togli ${escapeHtml(athlete.name)} da questo elenco" title="Togli dall'elenco">${MTEST_DEL_ICON}</button>`;
  // Nome+cestino su una riga a parte sopra i tempi (non più affiancati):
  // così i tempi partono sempre dallo stesso punto a sinistra per ogni
  // atleta, non spostati a seconda di quanto è lungo il nome — vedi
  // .mil-time-pair per l'allineamento a colonna di distanza/tempo/passo.
  return `
    <div class="mil-ath-compact-row" data-ath="${escapeHtml(athlete.id)}">
      <div class="mil-ath-compact-head">
        <span class="mil-ath-compact-name">${escapeHtml(athlete.name)}</span>
        ${delButton}
      </div>
      <span class="mil-ath-compact-times">${timesHtml}</span>
    </div>
  `;
}

function milSeriesResultsMarkup() {
  const state = milSeriesState;
  // Blocchi "×N" separati nei loro blocchi veri e propri — vedi
  // masterSeriesExpandGroupedBlocks e masterSeriesBuilderMarkup.
  const expandedBlocks = masterSeriesExpandGroupedBlocks(state.blocks);
  const totalMeters = expandedBlocks.reduce((sum, block) => sum + masterSeriesBlockVolume(block), 0);
  const gapDeductionKm = expandedBlocks.slice(1).reduce((sum, block) => sum + (block.gapBefore ? masterSeriesGapDeductionKm(block.gapBefore) : 0), 0);
  const restDeductionKm = masterSeriesRestDeductionKm(expandedBlocks, state.strength.items);
  const strengthKm = masterSeriesStrengthVolumeMeters(state.strength) / 1000;
  const totalKm = Math.max(0, totalMeters / 1000 - gapDeductionKm - restDeductionKm + strengthKm);
  const rawKm = totalMeters / 1000;
  const totalReps = expandedBlocks.reduce((sum, block) => sum + masterSeriesBlockRepCount(block), 0);
  const hasBlocks = expandedBlocks.some((block) => block.kind !== 'rest' && block.kind !== 'fartlek' && block.kind !== 'curve');
  // Stesso motivo di masterSeriesBuilderMarkup: i "blocchi di corsa" del
  // giorno di forza sono ripetute vere e proprie, vanno mostrati agli
  // atleti come previsione di tempo anche loro, non solo come volume già
  // conteggiato in strengthKm. I riposi invece non hanno un tempo da
  // prevedere, restano fuori da questo elenco (il loro effetto sul passo è
  // già dentro totalKm).
  const repeatItems = state.strength.enabled
    ? masterSeriesExpandGroupedBlocks(state.strength.items.filter((item) => item.kind === 'repeat'))
    : [];
  const resultBlocks = [...repeatItems, ...expandedBlocks.filter((block) => block.kind !== 'rest' && block.kind !== 'fartlek' && block.kind !== 'curve')];
  const volumeSuffixParts = [];
  if (gapDeductionKm > 0) {
    volumeSuffixParts.push('pause lunghe');
  }
  if (restDeductionKm > 0) {
    volumeSuffixParts.push('riposo');
  }
  if (strengthKm > 0) {
    volumeSuffixParts.push(`+${strengthKm.toFixed(2).replace('.', ',')} km giorno di forza`);
  }
  const usedVolumeSuffix = volumeSuffixParts.length
    ? ` → <b>${totalKm.toFixed(2).replace('.', ',')} km</b> usati (${volumeSuffixParts.join(', ')})`
    : '';
  // Solo giorno di forza (nessun blocco, nemmeno di corsa): niente previsioni
  // da mostrare, basta il riepilogo volume+eccentrico — vedi
  // masterSeriesBuilderMarkup per lo stesso ragionamento.
  const { volumeLine: strengthVolumeLine, eccentricLine: strengthEccentricLine } = state.strength.enabled
    ? masterSeriesStrengthSummaryLines(state.strength)
    : { volumeLine: '', eccentricLine: '' };

  const athletes = milActiveAthletesWithPace().filter((athlete) => !state.removedAthletes.has(athlete.id));
  const athletesMarkup = resultBlocks.length
    ? (athletes.length
      ? `<div class="mil-ath-compact-list">${athletes.map((athlete) => milAthleteCompactRowMarkup(athlete, resultBlocks, totalKm)).join('')}</div>`
      : '<div class="mil-ath-empty">Nessun atleta ancora in corso con un risultato di corsa registrato.</div>')
    : '';
  const chartSegments = masterSeriesWorkoutChartSegments([...repeatItems, ...expandedBlocks]);

  return `
    <div class="mil-series-panel">
      <div class="mseries-results">
        <div class="mseries-total-row">
          ${hasBlocks
            ? `<div class="mseries-total">Volume: <b>${rawKm.toFixed(2).replace('.', ',')} km</b> (${totalReps} ripetute)${usedVolumeSuffix}</div>`
            : strengthVolumeLine}
          <button type="button" class="mseries-reload-btn" id="mil-series-edit-btn" aria-label="Modifica allenamento" title="Modifica allenamento">✎</button>
        </div>
        ${masterSeriesWorkoutChartMarkup(chartSegments)}
        ${state.strength.enabled ? strengthEccentricLine : ''}
        <div class="mil-ath-list">${athletesMarkup}</div>
        <button type="button" class="mseries-save-btn" id="mil-series-save-btn">${MTEST_CHECK_ICON} ${state.editingTrainingId ? 'Aggiorna allenamento' : 'Salva allenamento'}</button>
        ${state.editingTrainingId ? '<button type="button" class="mseries-cancel-edit-btn" id="mil-series-cancel-edit-btn">Annulla modifica</button>' : ''}
      </div>
    </div>
  `;
}

function renderMilSeries() {
  if (!milSeriesBody) {
    return;
  }
  milSeriesBody.innerHTML = milSeriesState.showResults ? milSeriesResultsMarkup() : milSeriesEditorMarkup();
}

function openMilSeries() {
  if (!milSeriesOverlay || !milSeriesBackdrop) {
    return;
  }
  renderMilSeries();
  milSeriesBackdrop.hidden = false;
  milSeriesOverlay.hidden = false;
  lockBodyScroll();
}

function closeMilSeries() {
  if (!milSeriesOverlay || !milSeriesBackdrop) {
    return;
  }
  milSeriesOverlay.hidden = true;
  milSeriesBackdrop.hidden = true;
  unlockBodyScroll();
}

if (milSeriesClose) {
  milSeriesClose.addEventListener('click', closeMilSeries);
}
if (milSeriesBackdrop) {
  milSeriesBackdrop.addEventListener('click', closeMilSeries);
}

// Nome proposto per l'allenamento: compatto, senza spazi inutili né unità di
// misura ("3x200/300/400 + 3x400 + 1x500"), col recupero in fondo se è lo
// stesso su tutti i blocchi — e quello tra i blocchi se c'è più di un blocco
// (es. "rec 1'30" e 2'00" tra i blocchi"). Solo un suggerimento: il campo
// resta libero, lo si può sempre riscrivere.
function milDefaultTrainingName(blocks) {
  const blocksText = blocks
    .map((block) => `${Math.max(1, parseInt(block.reps, 10) || 1)}x${masterSeriesParseDistances(block.dist).join('/')}`)
    .join(' + ');

  // Per i blocchi col recupero in metri, una sigla breve al posto del tempo
  // — solo per questo nome suggerito, l'utente può comunque riscriverlo
  // prima di salvare. Il controllo va sulla MODALITÀ attiva, non sulla sola
  // presenza di recDigits: quel campo mantiene il suo valore di default
  // ('1\'30"') anche passando a un'altra modalità, quindi da solo non basta
  // a dire che il recupero è davvero "a tempo".
  const internalRecLabel = (block) => {
    const mode = block.recMode || 'time';
    if (mode === 'time') {
      return block.recDigits ? seriesFormatRecMask(block.recDigits) : '';
    }
    if (mode === 'meters-walk') return `${block.recMeters || 0}m cam.`;
    if (mode === 'meters-run') return `${block.recMeters || 0}m corsa`;
    if (mode === 'meters-mixed') return `${block.recMetersWalk || 0}+${block.recMetersRun || 0}m`;
    return '';
  };
  const internalRecs = [...new Set(blocks.map(internalRecLabel).filter(Boolean))];
  // I blocchi di corsa del giorno di forza non hanno gapBefore (vedi
  // masterSeriesDefaultStrengthRepeat): block.gapBefore può mancare.
  const gapRecs = [...new Set(blocks.slice(1).map((block) => (block.gapBefore ? seriesFormatRecMask(block.gapBefore.recDigits) : '')).filter(Boolean))];

  const recParts = [];
  if (internalRecs.length) {
    recParts.push(internalRecs.join('/'));
  }
  if (gapRecs.length) {
    recParts.push(`${gapRecs.join('/')} tra i blocchi`);
  }
  const recText = recParts.length ? ` rec ${recParts.join(' e ')}` : '';
  return `${blocksText}${recText}`;
}

// Nome dell'allenamento, poi via nello storico mensile di "Storico
// allenamenti" — con i tempi per atleta congelati a questo momento
// (vedi milTrainingSimRowMarkup), non nel simulatore stesso. Il simulatore
// torna a un blocco vuoto.
async function handleMilSeriesSave() {
  const editingId = milSeriesState.editingTrainingId || null;
  const existingTrainings = readMilTrainings();
  const editingTraining = editingId ? existingTrainings.find((t) => t.id === editingId) : null;
  // Blocchi "×N" separati nei loro blocchi veri e propri per il nome
  // suggerito e il calcolo — il salvataggio sotto (training.blocks) tiene
  // invece la versione raggruppata, raw, così riaprendolo in modifica il
  // gruppo torna com'era (vedi masterSeriesExpandGroupedBlocks).
  const expandedMilBlocks = masterSeriesExpandGroupedBlocks(milSeriesState.blocks);
  const repeatItemsForName = milSeriesState.strength.enabled
    ? masterSeriesExpandGroupedBlocks(milSeriesState.strength.items.filter((item) => item.kind === 'repeat'))
    : [];
  const milBlocksForName = expandedMilBlocks.filter((block) => block.kind !== 'rest' && block.kind !== 'fartlek' && block.kind !== 'curve');
  const milFartlekOrCurveName = milSeriesState.blocks.length === 1 && milSeriesState.blocks[0].kind === 'fartlek' ? 'Fartlek'
    : milSeriesState.blocks.length === 1 && milSeriesState.blocks[0].kind === 'curve' ? 'Curve'
    : '';
  const defaultName = editingTraining
    ? editingTraining.name
    : ([...repeatItemsForName, ...milBlocksForName].length ? milDefaultTrainingName([...repeatItemsForName, ...milBlocksForName]) : milFartlekOrCurveName);
  const result = await showTrainingSavePrompt("Nome dell'allenamento", {
    detail: 'Lo ritroverai in Storico allenamenti, nel mese scelto, con i tempi per atleta.',
    placeholder: 'es. Ripetute 400',
    defaultValue: defaultName,
    defaultDate: editingTraining ? editingTraining.date : undefined,
    confirmText: 'Salva',
  });
  if (result === null) {
    return;
  }
  const totalMeters = expandedMilBlocks.reduce((sum, block) => sum + masterSeriesBlockVolume(block), 0);
  const gapDeductionKm = expandedMilBlocks.slice(1).reduce((sum, block) => sum + (block.gapBefore ? masterSeriesGapDeductionKm(block.gapBefore) : 0), 0);
  const restDeductionKm = masterSeriesRestDeductionKm(expandedMilBlocks, milSeriesState.strength.items);
  const strengthKm = masterSeriesStrengthVolumeMeters(milSeriesState.strength) / 1000;
  const totalKm = Math.max(0, totalMeters / 1000 - gapDeductionKm - restDeductionKm + strengthKm);
  const athletes = milActiveAthletesWithPace()
    .filter((athlete) => !milSeriesState.removedAthletes.has(athlete.id))
    .map((athlete) => ({ id: athlete.id, name: athlete.name, T: athlete.T, vam: athlete.vam }));

  const now = getNowParts();
  const training = {
    id: editingTraining ? editingTraining.id : `miltr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: result.name,
    // La data dell'allenamento (quella con cui compare in Storico
    // allenamenti) può essere diversa da oggi — "Programma una data" nel
    // prompt di salvataggio, per allenamenti futuri o inseriti in ritardo.
    // createdAt resta sempre il momento vero del salvataggio, tranne
    // modificando un allenamento già salvato: lì si tiene quello originale.
    date: result.date,
    createdAt: editingTraining ? editingTraining.createdAt : now.iso,
    blocks: milSeriesState.blocks,
    strength: milSeriesState.strength,
    totalKm,
    athletes,
  };
  saveMilTrainings(editingTraining
    ? existingTrainings.map((t) => (t.id === editingTraining.id ? training : t))
    : [...existingTrainings, training]);

  milSeriesState = { blocks: [masterSeriesDefaultBlock()], showResults: false, removedAthletes: new Set(), strength: masterSeriesDefaultStrength() };
  renderMilSeries();
  showToast(editingTraining ? 'Allenamento aggiornato!' : 'Allenamento salvato!');
}

if (milSeriesBody) {
  milSeriesBody.addEventListener('click', async (event) => {
    const addBlockBtn = event.target.closest('#mil-series-add-block');
    if (addBlockBtn) {
      const block = masterSeriesDefaultBlock();
      milSeriesState.blocks.push(block);
      renderMilSeries();
      scrollNewBlockIntoView(milSeriesBody, block.id);
      return;
    }

    const modeBtn = event.target.closest('.mseries-mode-btn');
    if (modeBtn) {
      const mode = modeBtn.dataset.mode;
      if (masterSeriesMode(milSeriesState) !== mode) {
        if (mode === 'forza') {
          milSeriesState.strength.enabled = true;
          masterSeriesApplyStrengthToggle(milSeriesState);
        } else {
          milSeriesState.strength.enabled = false;
          if (mode === 'fartlek') {
            milSeriesState.blocks = [masterSeriesDefaultFartlek()];
          } else if (mode === 'curve') {
            milSeriesState.blocks = [masterSeriesDefaultCurve()];
          } else {
            milSeriesState.blocks = [masterSeriesDefaultBlock()];
          }
        }
        renderMilSeries();
      }
      return;
    }

    const delBlockBtn = event.target.closest('.mseries-del-block-btn');
    if (delBlockBtn && !delBlockBtn.disabled) {
      milSeriesState.blocks = milSeriesState.blocks.filter((b) => b.id !== delBlockBtn.dataset.blockId);
      milSeriesState.strength.items = milSeriesState.strength.items.filter((it) => it.id !== delBlockBtn.dataset.blockId);
      renderMilSeries();
      return;
    }

    const distSlashBtn = event.target.closest('.mseries-dist-slash-btn');
    if (distSlashBtn) {
      const distInput = distSlashBtn.closest('.mseries-dist-wrap').querySelector('.mseries-dist-input');
      const start = distInput.selectionStart != null ? distInput.selectionStart : distInput.value.length;
      const end = distInput.selectionEnd != null ? distInput.selectionEnd : distInput.value.length;
      const value = distInput.value;
      distInput.value = `${value.slice(0, start)}/${value.slice(end)}`;
      milSeriesFindBlock(distInput).dist = distInput.value;
      distInput.focus();
      distInput.setSelectionRange(start + 1, start + 1);
      return;
    }

    const calcBtn = event.target.closest('#mil-series-calc-btn');
    if (calcBtn) {
      milSeriesState.showResults = true;
      renderMilSeries();
      return;
    }

    const editBtn = event.target.closest('#mil-series-edit-btn');
    if (editBtn) {
      milSeriesState.showResults = false;
      renderMilSeries();
      return;
    }

    const athDelBtn = event.target.closest('.mil-ath-del');
    if (athDelBtn) {
      milSeriesState.removedAthletes.add(athDelBtn.dataset.ath);
      renderMilSeries();
      return;
    }

    const saveBtn = event.target.closest('#mil-series-save-btn');
    if (saveBtn) {
      await handleMilSeriesSave();
      return;
    }

    const cancelEditBtn = event.target.closest('#mil-series-cancel-edit-btn');
    if (cancelEditBtn) {
      milSeriesState.editingTrainingId = null;
      renderMilSeries();
      return;
    }

    const gapSkipInput = event.target.closest('.mseries-gap-skip-input');
    if (gapSkipInput) {
      milSeriesFindBlock(gapSkipInput).gapBefore.skip = gapSkipInput.checked;
      return;
    }

    const recActiveInput = event.target.closest('.mseries-rec-active-input');
    if (recActiveInput) {
      milSeriesFindBlock(recActiveInput).recActive = recActiveInput.checked;
      return;
    }

    const distRecActiveInput = event.target.closest('.mseries-dist-rec-active-input');
    if (distRecActiveInput) {
      milSeriesFindBlock(distRecActiveInput).distRecActive = distRecActiveInput.checked;
      return;
    }

    const gapRecActiveInput = event.target.closest('.mseries-gap-rec-active-input');
    if (gapRecActiveInput) {
      milSeriesFindBlock(gapRecActiveInput).gapBefore.recActive = gapRecActiveInput.checked;
      return;
    }

    const restRecActiveInput = event.target.closest('.mseries-rest-rec-active-input');
    if (restRecActiveInput) {
      milSeriesFindBlock(restRecActiveInput).recActive = restRecActiveInput.checked;
      return;
    }

    const strengthAddBtn = event.target.closest('.mseries-strength-add-btn');
    if (strengthAddBtn) {
      const item = masterSeriesDefaultStrengthExercise();
      milSeriesState.strength.items.push(item);
      renderMilSeries();
      scrollNewBlockIntoView(milSeriesBody, item.id);
      return;
    }

    const strengthAddRepeatBtn = event.target.closest('.mseries-strength-add-repeat-btn');
    if (strengthAddRepeatBtn) {
      const item = masterSeriesDefaultStrengthRepeat();
      milSeriesState.strength.items.push(item);
      renderMilSeries();
      scrollNewBlockIntoView(milSeriesBody, item.id);
      return;
    }

    const strengthAddRestBtn = event.target.closest('.mseries-strength-add-rest-btn');
    if (strengthAddRestBtn) {
      const item = masterSeriesDefaultRest();
      milSeriesState.strength.items.push(item);
      renderMilSeries();
      scrollNewBlockIntoView(milSeriesBody, item.id);
      return;
    }

    const strengthDelBtn = event.target.closest('.mseries-strength-del-btn');
    if (strengthDelBtn) {
      milSeriesState.strength.items = milSeriesState.strength.items.filter((it) => it.id !== strengthDelBtn.dataset.exId);
      renderMilSeries();
      return;
    }

    const strengthCopyBtn = event.target.closest('.mseries-strength-copy-btn');
    if (strengthCopyBtn) {
      const unit = strengthCopyBtn.closest(STRENGTH_DRAG_UNIT_SELECTOR);
      if (unit) {
        const id = strengthDragUnitId(unit);
        if (unit.classList.contains('mseries-block-unit')) {
          const block = milSeriesState.blocks.find((b) => b.id === id);
          if (block) {
            masterSeriesBlockClipboard = masterSeriesCloneStrengthItem(block);
            renderMilSeries();
          }
        } else {
          const item = milSeriesState.strength.items.find((it) => it.id === id);
          if (item) {
            masterSeriesStrengthClipboard = masterSeriesCloneStrengthItem(item);
            renderMilSeries();
          }
        }
      }
      return;
    }

    const groupBtn = event.target.closest('.mseries-strength-group-btn');
    if (groupBtn) {
      const unit = groupBtn.closest(STRENGTH_DRAG_UNIT_SELECTOR);
      if (unit) {
        const id = strengthDragUnitId(unit);
        const item = unit.classList.contains('mseries-block-unit')
          ? milSeriesState.blocks.find((b) => b.id === id)
          : milSeriesState.strength.items.find((it) => it.id === id);
        if (item) {
          const result = await showGroupRepeatPrompt(item.groupRepeat);
          if (result === 'dissolve') {
            item.groupRepeat = null;
            renderMilSeries();
          } else if (result) {
            item.groupRepeat = result;
            renderMilSeries();
          }
        }
      }
      return;
    }

    const strengthPasteBtn = event.target.closest('.mseries-strength-paste-btn');
    if (strengthPasteBtn && masterSeriesStrengthClipboard) {
      milSeriesState.strength.items.push(masterSeriesCloneStrengthItem(masterSeriesStrengthClipboard));
      renderMilSeries();
      return;
    }

    const blockPasteBtn = event.target.closest('.mseries-block-paste-btn');
    if (blockPasteBtn && masterSeriesBlockClipboard) {
      milSeriesState.blocks.push(masterSeriesCloneStrengthItem(masterSeriesBlockClipboard));
      renderMilSeries();
      return;
    }

    const strengthDescentRunInput = event.target.closest('.mseries-strength-descent-run-input');
    if (strengthDescentRunInput) {
      milSeriesFindExercise(strengthDescentRunInput).descentRun = strengthDescentRunInput.checked;
      renderMilSeries();
      return;
    }
  });

  milSeriesBody.addEventListener('change', (event) => {
    const curveFastInput = event.target.closest('.mseries-curve-fast-input');
    if (curveFastInput) {
      milSeriesFindBlock(curveFastInput).fastPart = curveFastInput.value;
      return;
    }
    const recModeInput = event.target.closest('.mseries-rec-mode-input');
    if (recModeInput) {
      milSeriesFindBlock(recModeInput).recMode = recModeInput.value;
      renderMilSeries();
      return;
    }
    const distRecModeInput = event.target.closest('.mseries-dist-rec-mode-input');
    if (distRecModeInput) {
      milSeriesFindBlock(distRecModeInput).distRecMode = distRecModeInput.value;
      renderMilSeries();
      return;
    }
    const strengthTypeInput = event.target.closest('.mseries-strength-type-input');
    if (strengthTypeInput) {
      masterSeriesExerciseTypeChanged(milSeriesFindExercise(strengthTypeInput), strengthTypeInput.value);
      renderMilSeries();
      return;
    }
    const strengthDescentTypeInput = event.target.closest('.mseries-strength-descent-type-input');
    if (strengthDescentTypeInput) {
      milSeriesFindExercise(strengthDescentTypeInput).descentType = strengthDescentTypeInput.value;
      renderMilSeries();
    }
  });

  milSeriesBody.addEventListener('focusin', (event) => {
    const input = event.target.closest('.mseries-reps-input, .mseries-dist-input, .mseries-rec-input, .mseries-gap-rec-input, .mseries-rest-rec-input, .mseries-rec-meters-input, .mseries-rec-meters-walk-input, .mseries-rec-meters-run-input, .mseries-rec-pace-input, .mseries-dist-rec-input, .mseries-dist-rec-meters-input, .mseries-dist-rec-meters-walk-input, .mseries-dist-rec-meters-run-input, .mseries-dist-rec-pace-input, .mseries-strength-meters-input, .mseries-strength-descent-pace-input, .mseries-strength-reps-input, .mseries-strength-descent-reps-input, .mseries-fartlek-hard-input, .mseries-fartlek-easy-input, .mseries-fartlek-reps-input, .mseries-curve-laps-input');
    if (input) {
      input.select();
    }
  });

  milSeriesBody.addEventListener('keydown', (event) => {
    const restRecInput = event.target.closest('.mseries-rest-rec-input');
    if (restRecInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      restRecInput.dataset.digits = (restRecInput.dataset.digits || '').slice(0, -1);
      restRecInput.value = seriesFormatRecMask(restRecInput.dataset.digits);
      const end = restRecInput.value.length;
      restRecInput.setSelectionRange(end, end);
      const restBlock = milSeriesFindBlock(restRecInput);
      restBlock.recDigits = restRecInput.dataset.digits;
      masterSeriesUpdateRestNote(restRecInput, restBlock);
      return;
    }
    const gapRecInput = event.target.closest('.mseries-gap-rec-input');
    if (gapRecInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      gapRecInput.dataset.digits = (gapRecInput.dataset.digits || '').slice(0, -1);
      gapRecInput.value = seriesFormatRecMask(gapRecInput.dataset.digits);
      const end = gapRecInput.value.length;
      gapRecInput.setSelectionRange(end, end);
      const gapBlock = milSeriesFindBlock(gapRecInput);
      gapBlock.gapBefore.recDigits = gapRecInput.dataset.digits;
      masterSeriesUpdateGapNote(gapRecInput, gapBlock.gapBefore);
      return;
    }
    const recInput = event.target.closest('.mseries-rec-input');
    if (recInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      recInput.dataset.digits = (recInput.dataset.digits || '').slice(0, -1);
      recInput.value = seriesFormatRecMask(recInput.dataset.digits);
      const end = recInput.value.length;
      recInput.setSelectionRange(end, end);
      milSeriesFindBlock(recInput).recDigits = recInput.dataset.digits;
      return;
    }
    const distRecInput = event.target.closest('.mseries-dist-rec-input');
    if (distRecInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      distRecInput.dataset.digits = (distRecInput.dataset.digits || '').slice(0, -1);
      distRecInput.value = seriesFormatRecMask(distRecInput.dataset.digits);
      const end = distRecInput.value.length;
      distRecInput.setSelectionRange(end, end);
      milSeriesFindBlock(distRecInput).distRecDigits = distRecInput.dataset.digits;
      return;
    }
    const recPaceInput = event.target.closest('.mseries-rec-pace-input');
    if (recPaceInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      recPaceInput.dataset.digits = (recPaceInput.dataset.digits || '').slice(0, -1);
      recPaceInput.value = seriesFormatRecMask(recPaceInput.dataset.digits);
      const end = recPaceInput.value.length;
      recPaceInput.setSelectionRange(end, end);
      const block = milSeriesFindBlock(recPaceInput);
      block.recPaceOverride = recPaceInput.dataset.digits;
      masterSeriesUpdateRecMetersNote(recPaceInput, block, null);
      return;
    }
    const distRecPaceInput = event.target.closest('.mseries-dist-rec-pace-input');
    if (distRecPaceInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      distRecPaceInput.dataset.digits = (distRecPaceInput.dataset.digits || '').slice(0, -1);
      distRecPaceInput.value = seriesFormatRecMask(distRecPaceInput.dataset.digits);
      const end = distRecPaceInput.value.length;
      distRecPaceInput.setSelectionRange(end, end);
      const distBlock = milSeriesFindBlock(distRecPaceInput);
      distBlock.distRecPaceOverride = distRecPaceInput.dataset.digits;
      masterSeriesUpdateDistRecMetersNote(distRecPaceInput, distBlock, null);
      return;
    }
    const strengthDescentPaceInput = event.target.closest('.mseries-strength-descent-pace-input');
    if (strengthDescentPaceInput) {
      if (event.key !== 'Backspace' && event.key !== 'Delete') {
        return;
      }
      event.preventDefault();
      strengthDescentPaceInput.dataset.digits = (strengthDescentPaceInput.dataset.digits || '').slice(0, -1);
      strengthDescentPaceInput.value = seriesFormatRecMask(strengthDescentPaceInput.dataset.digits);
      const end = strengthDescentPaceInput.value.length;
      strengthDescentPaceInput.setSelectionRange(end, end);
      const ex = milSeriesFindExercise(strengthDescentPaceInput);
      ex.descentPaceDigits = strengthDescentPaceInput.dataset.digits;
      masterSeriesUpdateStrengthPaceNote(strengthDescentPaceInput, ex);
      masterSeriesUpdateStrengthTotals(strengthDescentPaceInput, milSeriesState.strength);
    }
  });

  milSeriesBody.addEventListener('input', (event) => {
    const repsInput = event.target.closest('.mseries-reps-input');
    if (repsInput) {
      repsInput.value = repsInput.value.replace(/[^0-9]/g, '').slice(0, 2);
      const repsBlock = milSeriesFindBlock(repsInput);
      repsBlock.reps = repsInput.value;
      masterSeriesUpdateBlockVolumeNote(repsInput, repsBlock);
      masterSeriesUpdateRecSectionVisibility(repsInput, repsBlock);
      masterSeriesUpdateStrengthCorsaTotal(repsInput, milSeriesState.strength);
      return;
    }
    const distInput = event.target.closest('.mseries-dist-input');
    if (distInput) {
      distInput.value = distInput.value.replace(/[^0-9/]/g, '');
      const distBlock = milSeriesFindBlock(distInput);
      distBlock.dist = distInput.value;
      masterSeriesUpdateBlockVolumeNote(distInput, distBlock);
      masterSeriesUpdateRecSectionVisibility(distInput, distBlock);
      masterSeriesUpdateStrengthCorsaTotal(distInput, milSeriesState.strength);
      return;
    }
    const gapRecInput = event.target.closest('.mseries-gap-rec-input');
    if (gapRecInput) {
      gapRecInput.dataset.digits = gapRecInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      gapRecInput.value = seriesFormatRecMask(gapRecInput.dataset.digits);
      const end = gapRecInput.value.length;
      gapRecInput.setSelectionRange(end, end);
      const gapBlock = milSeriesFindBlock(gapRecInput);
      gapBlock.gapBefore.recDigits = gapRecInput.dataset.digits;
      masterSeriesUpdateGapNote(gapRecInput, gapBlock.gapBefore);
      return;
    }
    const restRecInput = event.target.closest('.mseries-rest-rec-input');
    if (restRecInput) {
      restRecInput.dataset.digits = restRecInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      restRecInput.value = seriesFormatRecMask(restRecInput.dataset.digits);
      const end = restRecInput.value.length;
      restRecInput.setSelectionRange(end, end);
      const restBlock = milSeriesFindBlock(restRecInput);
      restBlock.recDigits = restRecInput.dataset.digits;
      masterSeriesUpdateRestNote(restRecInput, restBlock);
      return;
    }
    const fartlekHardInput = event.target.closest('.mseries-fartlek-hard-input');
    if (fartlekHardInput) {
      milSeriesFindBlock(fartlekHardInput).hard = fartlekHardInput.value;
      return;
    }
    const fartlekEasyInput = event.target.closest('.mseries-fartlek-easy-input');
    if (fartlekEasyInput) {
      milSeriesFindBlock(fartlekEasyInput).easy = fartlekEasyInput.value;
      return;
    }
    const fartlekRepsInput = event.target.closest('.mseries-fartlek-reps-input');
    if (fartlekRepsInput) {
      fartlekRepsInput.value = fartlekRepsInput.value.replace(/[^0-9]/g, '').slice(0, 2);
      milSeriesFindBlock(fartlekRepsInput).reps = fartlekRepsInput.value;
      return;
    }
    const curveLapsInput = event.target.closest('.mseries-curve-laps-input');
    if (curveLapsInput) {
      curveLapsInput.value = curveLapsInput.value.replace(/[^0-9]/g, '').slice(0, 2);
      milSeriesFindBlock(curveLapsInput).laps = curveLapsInput.value;
      return;
    }
    const recInput = event.target.closest('.mseries-rec-input');
    if (recInput) {
      recInput.dataset.digits = recInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      recInput.value = seriesFormatRecMask(recInput.dataset.digits);
      const end = recInput.value.length;
      recInput.setSelectionRange(end, end);
      milSeriesFindBlock(recInput).recDigits = recInput.dataset.digits;
      return;
    }
    const distRecInput = event.target.closest('.mseries-dist-rec-input');
    if (distRecInput) {
      distRecInput.dataset.digits = distRecInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      distRecInput.value = seriesFormatRecMask(distRecInput.dataset.digits);
      const end = distRecInput.value.length;
      distRecInput.setSelectionRange(end, end);
      milSeriesFindBlock(distRecInput).distRecDigits = distRecInput.dataset.digits;
      return;
    }
    const recPaceInput = event.target.closest('.mseries-rec-pace-input');
    if (recPaceInput) {
      recPaceInput.dataset.digits = recPaceInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      recPaceInput.value = seriesFormatRecMask(recPaceInput.dataset.digits);
      const end = recPaceInput.value.length;
      recPaceInput.setSelectionRange(end, end);
      const paceBlock = milSeriesFindBlock(recPaceInput);
      paceBlock.recPaceOverride = recPaceInput.dataset.digits;
      masterSeriesUpdateRecMetersNote(recPaceInput, paceBlock, null);
      return;
    }
    const distRecPaceInput = event.target.closest('.mseries-dist-rec-pace-input');
    if (distRecPaceInput) {
      distRecPaceInput.dataset.digits = distRecPaceInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      distRecPaceInput.value = seriesFormatRecMask(distRecPaceInput.dataset.digits);
      const end = distRecPaceInput.value.length;
      distRecPaceInput.setSelectionRange(end, end);
      const distPaceBlock = milSeriesFindBlock(distRecPaceInput);
      distPaceBlock.distRecPaceOverride = distRecPaceInput.dataset.digits;
      masterSeriesUpdateDistRecMetersNote(distRecPaceInput, distPaceBlock, null);
      return;
    }
    const recMetersInput = event.target.closest('.mseries-rec-meters-input, .mseries-rec-meters-walk-input, .mseries-rec-meters-run-input');
    if (recMetersInput) {
      recMetersInput.value = recMetersInput.value.replace(/[^0-9]/g, '').slice(0, 5);
      const metersBlock = milSeriesFindBlock(recMetersInput);
      if (recMetersInput.classList.contains('mseries-rec-meters-walk-input')) {
        metersBlock.recMetersWalk = recMetersInput.value;
      } else if (recMetersInput.classList.contains('mseries-rec-meters-run-input')) {
        metersBlock.recMetersRun = recMetersInput.value;
      } else {
        metersBlock.recMeters = recMetersInput.value;
      }
      masterSeriesUpdateRecMetersNote(recMetersInput, metersBlock, null);
      return;
    }
    const distRecMetersInput = event.target.closest('.mseries-dist-rec-meters-input, .mseries-dist-rec-meters-walk-input, .mseries-dist-rec-meters-run-input');
    if (distRecMetersInput) {
      distRecMetersInput.value = distRecMetersInput.value.replace(/[^0-9]/g, '').slice(0, 5);
      const distMetersBlock = milSeriesFindBlock(distRecMetersInput);
      if (distRecMetersInput.classList.contains('mseries-dist-rec-meters-walk-input')) {
        distMetersBlock.distRecMetersWalk = distRecMetersInput.value;
      } else if (distRecMetersInput.classList.contains('mseries-dist-rec-meters-run-input')) {
        distMetersBlock.distRecMetersRun = distRecMetersInput.value;
      } else {
        distMetersBlock.distRecMeters = distRecMetersInput.value;
      }
      masterSeriesUpdateDistRecMetersNote(distRecMetersInput, distMetersBlock, null);
      return;
    }
    const strengthMetersInput = event.target.closest('.mseries-strength-meters-input');
    if (strengthMetersInput) {
      strengthMetersInput.value = strengthMetersInput.value.replace(/[^0-9]/g, '').slice(0, 5);
      const ex = milSeriesFindExercise(strengthMetersInput);
      ex.meters = strengthMetersInput.value;
      masterSeriesUpdateStrengthNote(strengthMetersInput, ex);
      masterSeriesUpdateStrengthPaceNote(strengthMetersInput, ex);
      masterSeriesUpdateStrengthTotals(strengthMetersInput, milSeriesState.strength);
      return;
    }
    const strengthDescentPaceInput = event.target.closest('.mseries-strength-descent-pace-input');
    if (strengthDescentPaceInput) {
      strengthDescentPaceInput.dataset.digits = strengthDescentPaceInput.value.replace(/[^0-9]/g, '').slice(0, 4);
      strengthDescentPaceInput.value = seriesFormatRecMask(strengthDescentPaceInput.dataset.digits);
      const end = strengthDescentPaceInput.value.length;
      strengthDescentPaceInput.setSelectionRange(end, end);
      const ex = milSeriesFindExercise(strengthDescentPaceInput);
      ex.descentPaceDigits = strengthDescentPaceInput.dataset.digits;
      masterSeriesUpdateStrengthNote(strengthDescentPaceInput, ex);
      masterSeriesUpdateStrengthPaceNote(strengthDescentPaceInput, ex);
      masterSeriesUpdateStrengthTotals(strengthDescentPaceInput, milSeriesState.strength);
      return;
    }
    const strengthRepsInput = event.target.closest('.mseries-strength-reps-input');
    if (strengthRepsInput) {
      strengthRepsInput.value = strengthRepsInput.value.replace(/[^0-9]/g, '').slice(0, 3);
      const ex = milSeriesFindExercise(strengthRepsInput);
      ex.reps = strengthRepsInput.value;
      masterSeriesUpdateStrengthNote(strengthRepsInput, ex);
      masterSeriesUpdateStrengthTotals(strengthRepsInput, milSeriesState.strength);
      return;
    }
    const strengthDescentRepsInput = event.target.closest('.mseries-strength-descent-reps-input');
    if (strengthDescentRepsInput) {
      strengthDescentRepsInput.value = strengthDescentRepsInput.value.replace(/[^0-9]/g, '').slice(0, 3);
      const ex = milSeriesFindExercise(strengthDescentRepsInput);
      ex.descentReps = strengthDescentRepsInput.value;
      masterSeriesUpdateStrengthNote(strengthDescentRepsInput, ex);
      masterSeriesUpdateStrengthTotals(strengthDescentRepsInput, milSeriesState.strength);
    }
  });

  milSeriesBody.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('.mseries-strength-drag-handle');
    if (!handle) {
      return;
    }
    event.preventDefault();
    const pointerId = event.pointerId;
    strengthDragClearHold();
    strengthDragHoldTimer = setTimeout(() => {
      const unit = handle.closest(STRENGTH_DRAG_UNIT_SELECTOR);
      if (!unit) {
        return;
      }
      const getItems = unit.classList.contains('mseries-block-unit') ? () => milSeriesState.blocks : () => milSeriesState.strength.items;
      strengthDragStart(handle, pointerId, getItems, renderMilSeries);
    }, STRENGTH_DRAG_HOLD_MS);
  });
  milSeriesBody.addEventListener('pointermove', strengthDragMove);
  milSeriesBody.addEventListener('pointerup', strengthDragEnd);
  milSeriesBody.addEventListener('pointercancel', strengthDragEnd);
}

// Controllo "giorno dopo": ogni atleta ancora "in corso" il cui concorso
// (data dell'ultimo risultato registrato) è passato da almeno un giorno viene
// chiesto uno per volta. "Non lo so ancora" rimanda la domanda a domani senza
// cambiare l'esito; una scelta definitiva (Superato/Non superato) non verrà
// più richiesta. Un atleta viene chiesto al massimo una volta al giorno.
async function checkExpiredConcorsi() {
  const todayKey = todayNativeDateValue();
  const todayMidnight = new Date();
  todayMidnight.setHours(0, 0, 0, 0);

  const pendingIds = getAthletes()
    .filter((entry) => {
      if (entry.competitionResult) {
        return false;
      }
      if (entry.competitionAskedOn === todayKey) {
        return false;
      }
      const concorsoStr = entry.concorsoDate || '';
      if (!concorsoStr || concorsoStr === '--/--/--') {
        return false;
      }
      const concorsoMs = parseItDate(concorsoStr);
      if (concorsoMs === null) {
        return false;
      }
      const concorsoDay = new Date(concorsoMs);
      concorsoDay.setHours(0, 0, 0, 0);
      const dayAfter = new Date(concorsoDay.getTime() + 24 * 60 * 60 * 1000);
      return todayMidnight.getTime() >= dayAfter.getTime();
    })
    .map((entry) => entry.id);

  if (!pendingIds.length) {
    return;
  }

  for (const id of pendingIds) {
    const athletes = getAthletes();
    const entry = athletes.find((item) => item.id === id);
    if (!entry) {
      continue;
    }
    const label = `${entry.name} ${entry.surname}`.trim() || 'questo atleta';
    const concorsoStr = entry.concorsoDate || '--/--/--';

    const choice = await showChoice(`Concorso di ${label} concluso`, {
      detail: `Il concorso del ${concorsoStr} risulta concluso. Come è andata?`,
      options: [
        { value: 'passed', label: 'Superato', className: 'app-btn-success', icon: thumbsUpIcon(16) },
        { value: 'failed', label: 'Non superato', className: 'app-btn-danger', icon: thumbsDownIcon(16) },
        { value: 'later', label: 'Non lo so ancora', className: 'app-btn-ghost' },
      ],
    });

    const current = getAthletes();
    const index = current.findIndex((item) => item.id === id);
    if (index === -1) {
      continue;
    }

    if (choice === 'passed' || choice === 'failed') {
      current[index] = { ...current[index], competitionResult: choice, competitionAskedOn: null };
    } else {
      // "Non lo so ancora" oppure popup chiuso senza scegliere: richiedi di nuovo domani.
      current[index] = { ...current[index], competitionAskedOn: todayKey };
    }
    await saveEntries(current);
  }

  renderEntries();
}

// Settimane dall'ultimo test di un atleta, oltre le quali vale la pena
// rifarlo.
const TEST_REMINDER_WEEKS = 6;
const TEST_REMINDER_MS = TEST_REMINDER_WEEKS * 7 * 24 * 60 * 60 * 1000;
// Non un semplice "mostrato oggi" ma una data fino a cui tacere: "Ho
// capito" rimanda a domani (si rifà la domanda, può essere cambiata idea
// nel frattempo), "Rimanda di 1/2 settimane" spinge la data più in là —
// a scelta di chi usa l'app, non fissa come prima.
const TEST_REMINDER_SNOOZE_KEY = 'lapsi-test-reminder-snooze-until';

// Data più recente tra più elenchi di test (vamTests/sogliaTests/..., o
// "times"/"tests" secondo la sezione) — null se l'atleta non ha ancora
// nessun test, così chi non ha mai testato non viene segnalato (non c'è
// "l'ultima volta" da confrontare).
function latestTestMs(testArrays) {
  let latest = null;
  testArrays.forEach((arr) => {
    (Array.isArray(arr) ? arr : []).forEach((t) => {
      const ms = parseItDate(t && t.date);
      if (ms !== null && (latest === null || ms > latest)) {
        latest = ms;
      }
    });
  });
  return latest;
}

function readRawStorageList(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

// Alert giornaliero (non per atleta: sarebbe troppo invasivo con più
// categorie insieme) con l'elenco di chi ha l'ultimo test più vecchio di
// TEST_REMINDER_WEEKS, in qualunque categoria — Settore giovanile (il
// test è il tempo sull'attività, "times"), Velocisti ("tests"/"sprintTests"),
// Master e Mezzofondo (vamTests/sogliaTests/thousandTests). I Militari
// condividono gli stessi atleti del Settore giovanile (vedi
// milActiveAthletesWithPace), quindi sono già coperti da quello.
async function checkStaleTests() {
  const todayKey = todayNativeDateValue();
  const snoozeUntil = localStorage.getItem(TEST_REMINDER_SNOOZE_KEY);
  if (snoozeUntil && todayKey < snoozeUntil) {
    return;
  }

  const now = Date.now();
  const stale = [];

  getAthletes().forEach((entry) => {
    // Un concorso già deciso (Superato o Non superato) non fa più parte
    // di un percorso attivo: rifare il test non ha più senso per quel
    // militare, va escluso a prescindere da quanto sia vecchio.
    if (entry.competitionResult) {
      return;
    }
    const latest = latestTestMs([entry.times]);
    if (latest !== null && now - latest >= TEST_REMINDER_MS) {
      stale.push(`${entry.name} ${entry.surname}`.trim() || 'Atleta');
    }
  });

  readVelocisti().forEach((entry) => {
    const latest = latestTestMs([entry.tests, entry.sprintTests]);
    if (latest !== null && now - latest >= TEST_REMINDER_MS) {
      stale.push(`${entry.name} ${entry.surname}`.trim() || 'Atleta');
    }
  });

  ['lapsi-master', 'lapsi-mezzofondo'].forEach((storageKey) => {
    readRawStorageList(storageKey).map(normalizeMasterAthlete).filter(Boolean).forEach((entry) => {
      const latest = latestTestMs([entry.vamTests, entry.sogliaTests, entry.thousandTests]);
      if (latest !== null && now - latest >= TEST_REMINDER_MS) {
        stale.push(`${entry.name} ${entry.surname}`.trim() || 'Atleta');
      }
    });
  });

  if (!stale.length) {
    return;
  }

  // Finché non si risponde, la domanda resta valida anche a cavallo di
  // mezzanotte (nessuna data di silenzio ancora impostata) — si rifà al
  // prossimo controllo se il popup viene chiuso senza scegliere.
  const uniqueStale = [...new Set(stale)];
  // Stesso calcolo (data locale, non UTC) di todayNativeDateValue, per
  // restare confrontabile con quella con un semplice confronto di stringhe.
  const addDays = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const choice = await showChoice('Test da rifare', {
    detailHtml: `L'ultimo test di questi atleti risale a più di ${TEST_REMINDER_WEEKS} settimane fa:<div class="app-confirm-list">${uniqueStale.map((name) => `<div>${escapeHtml(name)}</div>`).join('')}</div>`,
    options: [
      { value: 'ok', label: 'Ho capito', className: 'app-btn-success' },
      { value: 'snooze1', label: 'Rimanda di 1 settimana', className: 'app-btn-ghost' },
      { value: 'snooze2', label: 'Rimanda di 2 settimane', className: 'app-btn-ghost' },
    ],
  });

  const snoozeUntilNext = choice === 'snooze1' ? addDays(7)
    : choice === 'snooze2' ? addDays(14)
    : addDays(1); // "Ho capito" o chiuso senza scegliere: richiede di nuovo da domani.
  localStorage.setItem(TEST_REMINDER_SNOOZE_KEY, snoozeUntilNext);
}

// ===== Calcolatori di andature: hub + tre moduli (solo militari) =====
// I modelli di calcolo (formule, coefficienti, formattazione) vivono in tre
// moduli puri senza dipendenze dal DOM — ripetute-calc.js (RipeteCalc),
// velocisti-calc.js (VelocistiCalc), mezzofondo-calc.js (MezzofondoCalc) —
// per ritoccare un coefficiente si modifica solo quel file, mai questa UI.
// "VelocistiCalc" è il nome interno del modulo (coerente con la spec); in
// interfaccia la voce si chiama "Andature sprint" per non confondersi con la
// sezione atleti "Velocisti Ass./Master" già presente in Lapsi — sono due
// cose diverse, qui non si tocca alcun dato di atleti.
const calcBackdrop = document.getElementById('calc-backdrop');
const calcOverlay = document.getElementById('calc-overlay');
const calcClose = document.getElementById('calc-close');
const calcTitle = document.getElementById('calc-title');

const CALC_MODULE_TITLES = {
  ripetute: 'Ripetute brevi',
  velocisti: 'Andature sprint',
  mezzofondo: 'Mezzofondo e fondo',
};

// Formattazione automatica di un campo tempo mentre si digita: le ultime due
// cifre sono sempre i secondi (tra ' e "), quelle prima i minuti — stessa
// lettura di RipeteCalc.parseThousand, così "345" diventa "3'45"" e un tempo
// più lento con minuti a due cifre (es. "1035" -> "10'35"") resta corretto.
// Condivisa dal modulo 1 (sempre) e dal modulo 3 (solo quando si parte dal
// 1000 massimale) invece di duplicarla.
function formatTimeMask(digits) {
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, -2)}'${digits.slice(-2)}"`;
}

// Stessa idea di formatTimeMask ma per un valore con un solo decimale (VAM):
// la virgola compare dopo la seconda cifra digitata, con l'ultima cifra come
// decimale — "140" diventa "14,0". Usata dal modulo 3 quando si inserisce la
// VAM direttamente (non dal 1000 massimale, che usa invece formatTimeMask).
function formatVamMask(digits) {
  if (digits.length <= 1) {
    return digits;
  }
  return `${digits.slice(0, -1)},${digits.slice(-1)}`;
}

// Riga cliccabile condivisa dai tre moduli: resta evidenziata, una sola alla
// volta, in qualunque modulo sia attivo (solo una tabella è visibile per
// volta, quindi non serve distinguere per modulo).
function calcAllRows() {
  return calcOverlay ? [...calcOverlay.querySelectorAll('tbody tr')] : [];
}

function calcMarkRow(label) {
  calcAllRows().forEach((row) => {
    row.classList.toggle('is-on', label !== null && row.dataset.label === label);
  });
}

// Ogni calcolatore vive nella sua sezione (militari/velocisti/master) con un
// pulsante flottante dedicato, ma condividono lo stesso overlay: qui si
// sceglie solo quale dei tre corpi mostrare e si inizializza quel modulo.
function openCalcOverlay(name) {
  if (!calcOverlay || !calcBackdrop) {
    return;
  }
  document.querySelectorAll('.calc-module').forEach((el) => {
    el.hidden = el.id !== `calc-module-${name}`;
  });
  if (calcTitle) {
    calcTitle.textContent = CALC_MODULE_TITLES[name] || '';
  }
  if (name === 'ripetute') {
    initRipetuteModule();
  } else if (name === 'velocisti') {
    initCalcSprintModule();
  } else if (name === 'mezzofondo') {
    initCalcMezzofondoModule();
  }
  calcBackdrop.hidden = false;
  calcOverlay.hidden = false;
  lockBodyScroll();
}

function closeCalc() {
  if (!calcOverlay || !calcBackdrop) {
    return;
  }
  calcOverlay.hidden = true;
  calcBackdrop.hidden = true;
  unlockBodyScroll();
}

if (ripetuteFab) {
  ripetuteFab.addEventListener('click', () => {
    if (currentAppSection === 'militari') {
      openMilSeries();
    } else {
      openCalcOverlay('ripetute');
    }
  });
}
if (sprintFab) {
  sprintFab.addEventListener('click', () => openCalcOverlay('velocisti'));
}
if (fondoFab) {
  fondoFab.addEventListener('click', () => openCalcOverlay('mezzofondo'));
}
if (calcClose) {
  calcClose.addEventListener('click', closeCalc);
}
if (calcBackdrop) {
  calcBackdrop.addEventListener('click', closeCalc);
}
if (calcOverlay) {
  calcOverlay.addEventListener('click', (event) => {
    const row = event.target.closest('tbody tr');
    if (!row) {
      return;
    }
    const wasOn = row.classList.contains('is-on');
    calcAllRows().forEach((r) => r.classList.remove('is-on'));
    if (!wasOn) {
      row.classList.add('is-on');
    }
  });
  calcOverlay.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    const row = event.target.closest('tbody tr');
    if (!row) {
      return;
    }
    event.preventDefault();
    row.click();
  });
}

// --- Modulo 1: Ripetute brevi dal 1000 massimale --------------------------
const RIPETUTE_STORAGE_KEY = 'lapsi-calc-ripetute';

const ripetuteInput = document.getElementById('ripetute-t1000');
const ripetuteOutput = document.getElementById('ripetute-output');
const ripetuteVolChips = document.getElementById('ripetute-vol-chips');
const ripetuteRecChips = document.getElementById('ripetute-rec-chips');
const ripetuteStatus = document.getElementById('ripetute-status');
const ripetutePrintSettings = document.getElementById('ripetute-print-settings');
const ripetuteBodyA = document.getElementById('ripetute-body-a');
const ripetuteBodyB = document.getElementById('ripetute-body-b');

let ripetuteState = { t: '', vol: RipeteCalc.VOL_DEFAULT, rec: RipeteCalc.REC_DEFAULT };
// Le cifre "vere" del campo 1km, tenute a parte: il valore mostrato
// nell'input è sempre ricalcolato da qui, non letto/riscritto al contrario,
// per evitare ambiguità quando si cancella un carattere di formattazione.
let ripetuteDigits = '';

function applyRipetuteMask() {
  ripetuteInput.value = formatTimeMask(ripetuteDigits);
  const end = ripetuteInput.value.length;
  ripetuteInput.setSelectionRange(end, end);
}

function readRipetuteState() {
  try {
    const raw = localStorage.getItem(RIPETUTE_STORAGE_KEY);
    if (!raw) {
      return;
    }
    const saved = JSON.parse(raw);
    if (saved && typeof saved === 'object') {
      if (typeof saved.t === 'string') {
        ripetuteState.t = saved.t;
      }
      if (RipeteCalc.isValidVol(saved.vol)) {
        ripetuteState.vol = saved.vol;
      }
      if (RipeteCalc.isValidRec(saved.rec)) {
        ripetuteState.rec = saved.rec;
      }
    }
  } catch (error) {
    console.warn('Impossibile leggere le impostazioni di "Ripetute brevi":', error);
  }
}

function saveRipetuteState() {
  try {
    localStorage.setItem(RIPETUTE_STORAGE_KEY, JSON.stringify(ripetuteState));
  } catch (error) {
    console.warn('Impossibile salvare le impostazioni di "Ripetute brevi":', error);
  }
}

function buildRipetuteChips(container, options, key) {
  if (!container) {
    return;
  }
  container.innerHTML = options.map(([value, label]) => `
    <button type="button" class="fchip" data-value="${value}">${escapeHtml(label)}</button>
  `).join('');
  setChipGroupSelection(container, String(ripetuteState[key]));
}

function ripetuteRowMarkup(T) {
  const label = RipeteCalc.formatLabel(T);
  const cells = RipeteCalc.PCT.map(([dist, pct]) => (
    `<td>${RipeteCalc.formatSeconds(RipeteCalc.repeatSeconds(T, dist, pct, ripetuteState.vol, ripetuteState.rec))}</td>`
  )).join('');
  const isAnchor = T % 30 === 0;
  return `<tr${isAnchor ? ' class="calc-anchor"' : ''} data-label="${escapeHtml(label)}" tabindex="0"><th scope="row">${escapeHtml(label)}</th>${cells}</tr>`;
}

// Righe da 180 a 360s a passo di 5 (37 righe), spezzate in due blocchi
// (19 + 18) come nel prototipo di riferimento.
function renderRipetuteTable() {
  if (!ripetuteBodyA || !ripetuteBodyB) {
    return;
  }
  const rowsA = [];
  const rowsB = [];
  let i = 0;
  for (let T = 180; T <= 360; T += 5) {
    (i < 19 ? rowsA : rowsB).push(ripetuteRowMarkup(T));
    i += 1;
  }
  ripetuteBodyA.innerHTML = rowsA.join('');
  ripetuteBodyB.innerHTML = rowsB.join('');
}

function renderRipetute() {
  renderRipetuteTable();

  const T = RipeteCalc.parseThousand(ripetuteInput.value);
  const volEntry = RipeteCalc.VOL_OPTIONS.find(([v]) => v === ripetuteState.vol);
  const recEntry = RipeteCalc.REC_OPTIONS.find(([r]) => r === ripetuteState.rec);
  const ref = T || 240;
  const dec = (n) => (Math.round(n * 10) / 10).toFixed(1).replace('.', ',');
  const r200 = ripetuteState.rec / RipeteCalc.repeatSeconds(ref, 200, 0.93, ripetuteState.vol, ripetuteState.rec);
  const r600 = ripetuteState.rec / RipeteCalc.repeatSeconds(ref, 600, 1.01, ripetuteState.vol, ripetuteState.rec);
  if (ripetuteStatus) {
    ripetuteStatus.innerHTML = `Lavoro da ${escapeHtml(volEntry[1])}, recupero <b>${escapeHtml(recEntry[1])}</b> fisso tra le prove. `
      + `Su un 1000 da ${escapeHtml(RipeteCalc.formatLabel(ref))} vale ${dec(r200)} volte la durata del 200 e ${dec(r600)} volte quella del 600: `
      + 'per questo le prove lunghe escono più lente al 100.';
  }
  if (ripetutePrintSettings) {
    ripetutePrintSettings.textContent = `Impostazione: lavoro da ${volEntry[1]}, recupero ${recEntry[1]} tra le prove.`;
  }

  if (!T) {
    if (ripetuteOutput) {
      ripetuteOutput.hidden = true;
      ripetuteOutput.innerHTML = '';
    }
    calcMarkRow(null);
  } else {
    if (ripetuteOutput) {
      ripetuteOutput.hidden = false;
      ripetuteOutput.innerHTML = RipeteCalc.repeatTimesFor(T, ripetuteState.vol, ripetuteState.rec)
        .map(({ dist, seconds }) => `<div class="calc-out-tile"><b>${escapeHtml(RipeteCalc.formatSeconds(seconds))}</b><span>${dist} m</span>${masterSeriesPaceExtraMarkup(dist, seconds)}</div>`)
        .join('');
    }
    const near = Math.round(T / 5) * 5;
    calcMarkRow(near >= 180 && near <= 360 ? RipeteCalc.formatLabel(near) : null);
  }

  ripetuteState.t = ripetuteInput.value;
  saveRipetuteState();
}

function initRipetuteModule() {
  readRipetuteState();
  ripetuteDigits = String(ripetuteState.t || '').replace(/[^0-9]/g, '').slice(0, 4);
  applyRipetuteMask();
  buildRipetuteChips(ripetuteVolChips, RipeteCalc.VOL_OPTIONS, 'vol');
  buildRipetuteChips(ripetuteRecChips, RipeteCalc.REC_OPTIONS, 'rec');
  renderRipetute();
}

if (ripetuteInput) {
  // Backspace/Delete si intercettano PRIMA che tolgano un carattere dal
  // valore nativo: se l'ultimo carattere visibile è ' o " (formattazione,
  // non una cifra vera), lasciare fare al browser cancellerebbe solo quello
  // e la maschera lo riaggiungerebbe subito dopo — il tasto sembrerebbe non
  // fare nulla. Gestendo la cancellazione a mano sulle cifre "vere" invece
  // del testo visibile, un backspace toglie sempre una cifra.
  ripetuteInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Backspace' && event.key !== 'Delete') {
      return;
    }
    event.preventDefault();
    ripetuteDigits = ripetuteDigits.slice(0, -1);
    applyRipetuteMask();
    renderRipetute();
  });
  // Digitazione, incolla, autocompletamento: qui il valore nativo è già
  // corretto (il browser gestisce da solo selezione/sostituzione), basta
  // rileggere le sole cifre e riapplicare la maschera.
  ripetuteInput.addEventListener('input', () => {
    ripetuteDigits = ripetuteInput.value.replace(/[^0-9]/g, '').slice(0, 4);
    applyRipetuteMask();
    renderRipetute();
  });
}
[ripetuteVolChips, ripetuteRecChips].forEach((group) => {
  if (!group) {
    return;
  }
  group.addEventListener('click', (event) => {
    const chip = event.target.closest('.fchip');
    if (!chip) {
      return;
    }
    setChipGroupSelection(group, chip.dataset.value);
    if (group === ripetuteVolChips) {
      ripetuteState.vol = Number(chip.dataset.value);
    } else {
      ripetuteState.rec = Number(chip.dataset.value);
    }
    renderRipetute();
  });
});

// --- Modulo 2: Andature sprint dal massimale sui 100 -----------------------
const CALC_SPRINT_STORAGE_KEY = 'lapsi-calc-velocisti';
const CALC_SPRINT_DEFAULT = '12.00';

const calcSprintInput = document.getElementById('velocisti-t100');
const calcSprintOutput = document.getElementById('velocisti-output');
const calcSprintStatus = document.getElementById('velocisti-status');
const calcSprintPrintSettings = document.getElementById('velocisti-print-settings');
const calcSprintHeadA = document.getElementById('velocisti-head-a');
const calcSprintHeadB = document.getElementById('velocisti-head-b');
const calcSprintBodyA = document.getElementById('velocisti-body-a');
const calcSprintBodyB = document.getElementById('velocisti-body-b');

let calcSprintValue = CALC_SPRINT_DEFAULT;

function readCalcSprintState() {
  try {
    const raw = localStorage.getItem(CALC_SPRINT_STORAGE_KEY);
    if (!raw) {
      return;
    }
    const saved = JSON.parse(raw);
    if (saved && typeof saved.t100 === 'string') {
      calcSprintValue = saved.t100;
    }
  } catch (error) {
    console.warn('Impossibile leggere le impostazioni di "Andature sprint":', error);
  }
}

function saveCalcSprintState() {
  try {
    localStorage.setItem(CALC_SPRINT_STORAGE_KEY, JSON.stringify({ t100: calcSprintValue }));
  } catch (error) {
    console.warn('Impossibile salvare le impostazioni di "Andature sprint":', error);
  }
}

function calcSprintHeadMarkup() {
  return `<tr><th scope="col">dist.</th>${VelocistiCalc.PCTS.map((p) => `<th scope="col">${p}%</th>`).join('')}</tr>`;
}

function calcSprintRowMarkup(max100, dist, coef) {
  const label = `${dist} m`;
  const cells = VelocistiCalc.PCTS.map((pct) => `<td>${VelocistiCalc.formatSeconds(VelocistiCalc.timeAt(max100, coef, pct))}</td>`).join('');
  return `<tr${dist === 100 ? ' class="calc-anchor"' : ''} data-label="${escapeHtml(label)}" tabindex="0"><th scope="row">${escapeHtml(label)}</th>${cells}</tr>`;
}

// 12 righe (20-400m), spezzate in due blocchi da 6 come nel prototipo.
function renderCalcSprintTable(max100) {
  if (!calcSprintBodyA || !calcSprintBodyB) {
    return;
  }
  const rowsA = [];
  const rowsB = [];
  VelocistiCalc.COEF.forEach(([dist, coef], i) => {
    (i < 6 ? rowsA : rowsB).push(calcSprintRowMarkup(max100, dist, coef));
  });
  calcSprintBodyA.innerHTML = rowsA.join('');
  calcSprintBodyB.innerHTML = rowsB.join('');
}

function renderCalcSprint() {
  if (calcSprintHeadA) {
    calcSprintHeadA.innerHTML = calcSprintHeadMarkup();
  }
  if (calcSprintHeadB) {
    calcSprintHeadB.innerHTML = calcSprintHeadMarkup();
  }

  const max100 = VelocistiCalc.parseMax100(calcSprintInput.value);
  if (!max100) {
    if (calcSprintStatus) {
      calcSprintStatus.textContent = 'Inserisci il tempo sui 100 m, per esempio 12,00 oppure 11,85.';
    }
    if (calcSprintOutput) {
      calcSprintOutput.hidden = true;
      calcSprintOutput.innerHTML = '';
    }
    if (calcSprintBodyA) calcSprintBodyA.innerHTML = '';
    if (calcSprintBodyB) calcSprintBodyB.innerHTML = '';
    if (calcSprintPrintSettings) calcSprintPrintSettings.textContent = '';
    calcSprintValue = calcSprintInput.value;
    saveCalcSprintState();
    return;
  }

  renderCalcSprintTable(max100);
  // Il 100m è la distanza di riferimento diretta dell'input (coefficiente 1):
  // non serve "arrotondare alla riga più vicina" come negli altri moduli, è
  // sempre quella riga.
  calcMarkRow('100 m');

  const showDists = [60, 200, 300, 400];
  if (calcSprintOutput) {
    calcSprintOutput.hidden = false;
    calcSprintOutput.innerHTML = showDists.map((d) => {
      const coef = VelocistiCalc.COEF.find(([dd]) => dd === d)[1];
      return `<div class="calc-out-tile"><b>${escapeHtml(VelocistiCalc.formatSeconds(max100 * coef))}</b><span>${d} m</span></div>`;
    }).join('');
  }

  const kmh = (100 / max100 * 3.6).toFixed(1).replace('.', ',');
  if (calcSprintStatus) {
    calcSprintStatus.innerHTML = `Massimali stimati da un 100 in <b>${escapeHtml(VelocistiCalc.formatSeconds(max100))}</b> — velocità media sui 100: ${kmh} km/h.`;
  }
  if (calcSprintPrintSettings) {
    calcSprintPrintSettings.textContent = `Atleta con 100 m in ${VelocistiCalc.formatSeconds(max100)}. Tempi in percentuale del massimale sulla distanza.`;
  }

  calcSprintValue = calcSprintInput.value;
  saveCalcSprintState();
}

function initCalcSprintModule() {
  readCalcSprintState();
  calcSprintInput.value = calcSprintValue || CALC_SPRINT_DEFAULT;
  renderCalcSprint();
}

if (calcSprintInput) {
  calcSprintInput.addEventListener('input', renderCalcSprint);
}

// --- Modulo 3: Mezzofondo e fondo dalla VAM --------------------------------
const CALC_FONDO_STORAGE_KEY = 'lapsi-calc-mezzofondo';
const CALC_FONDO_SRC_OPTIONS = [['vam', 'VAM in km/h'], ['k', '1000 massimale']];

const calcFondoSrcChips = document.getElementById('mezzofondo-src-chips');
const calcFondoInput = document.getElementById('mezzofondo-val');
const calcFondoInputLabel = document.getElementById('mezzofondo-val-label');
const calcFondoWarning1000 = document.getElementById('mezzofondo-warning-1000');
const calcFondoOutput = document.getElementById('mezzofondo-output');
const calcFondoStatus = document.getElementById('mezzofondo-status');
const calcFondoPrintSettings = document.getElementById('mezzofondo-print-settings');
const calcFondoHeadA = document.getElementById('mezzofondo-head-a');
const calcFondoHeadB = document.getElementById('mezzofondo-head-b');
const calcFondoBodyA = document.getElementById('mezzofondo-body-a');
const calcFondoBodyB = document.getElementById('mezzofondo-body-b');

let calcFondoState = { src: 'vam', v: '14,0' };
// Cifre "vere" del campo, qualunque sia la sorgente — la maschera applicata
// cambia (formatVamMask per la VAM diretta, formatTimeMask per il 1000
// massimale) ma il meccanismo di cancellazione/backspace è lo stesso, vedi
// applyCalcFondoMask.
let calcFondoDigits = '';

function readCalcFondoState() {
  try {
    const raw = localStorage.getItem(CALC_FONDO_STORAGE_KEY);
    if (!raw) {
      return;
    }
    const saved = JSON.parse(raw);
    if (saved && typeof saved === 'object') {
      if (saved.src === 'vam' || saved.src === 'k') {
        calcFondoState.src = saved.src;
      }
      if (typeof saved.v === 'string') {
        calcFondoState.v = saved.v;
      }
    }
  } catch (error) {
    console.warn('Impossibile leggere le impostazioni di "Mezzofondo e fondo":', error);
  }
}

function saveCalcFondoState() {
  try {
    localStorage.setItem(CALC_FONDO_STORAGE_KEY, JSON.stringify(calcFondoState));
  } catch (error) {
    console.warn('Impossibile salvare le impostazioni di "Mezzofondo e fondo":', error);
  }
}

function buildCalcFondoSrcChips() {
  if (!calcFondoSrcChips) {
    return;
  }
  calcFondoSrcChips.innerHTML = CALC_FONDO_SRC_OPTIONS.map(([value, label]) => `
    <button type="button" class="fchip" data-value="${value}">${escapeHtml(label)}</button>
  `).join('');
  setChipGroupSelection(calcFondoSrcChips, calcFondoState.src);
}

function applyCalcFondoMask() {
  calcFondoInput.value = calcFondoState.src === 'k' ? formatTimeMask(calcFondoDigits) : formatVamMask(calcFondoDigits);
  const end = calcFondoInput.value.length;
  calcFondoInput.setSelectionRange(end, end);
}

function calcFondoCurrentVam() {
  return calcFondoState.src === 'vam'
    ? MezzofondoCalc.parseVam(calcFondoInput.value)
    : MezzofondoCalc.parseThousandToVam(calcFondoInput.value);
}

function calcFondoHeadMarkup() {
  return `<tr><th scope="col">VAM</th>${MezzofondoCalc.ZONES.map(([label]) => `<th scope="col">${escapeHtml(label)}</th>`).join('')}</tr>`;
}

function calcFondoRowMarkup(vam) {
  const label = vam.toFixed(1).replace('.', ',');
  const cells = MezzofondoCalc.ZONES.map(([, pct]) => `<td>${MezzofondoCalc.formatPace(MezzofondoCalc.paceMinPerKm(vam, pct))}</td>`).join('');
  const isAnchor = Math.abs(vam - Math.round(vam)) < 0.01;
  return `<tr${isAnchor ? ' class="calc-anchor"' : ''} data-label="${escapeHtml(label)}" tabindex="0"><th scope="row">${escapeHtml(label)}</th>${cells}</tr>`;
}

// VAM da 10,0 a 20,0 a passo 0,5 (21 righe), spezzate 11 + 10 come nel prototipo.
function renderCalcFondoTable() {
  if (!calcFondoBodyA || !calcFondoBodyB) {
    return;
  }
  const rowsA = [];
  const rowsB = [];
  let i = 0;
  for (let n = 100; n <= 200; n += 5) {
    const vam = n / 10;
    (i < 11 ? rowsA : rowsB).push(calcFondoRowMarkup(vam));
    i += 1;
  }
  calcFondoBodyA.innerHTML = rowsA.join('');
  calcFondoBodyB.innerHTML = rowsB.join('');
}

function renderCalcFondo() {
  if (calcFondoHeadA) calcFondoHeadA.innerHTML = calcFondoHeadMarkup();
  if (calcFondoHeadB) calcFondoHeadB.innerHTML = calcFondoHeadMarkup();
  renderCalcFondoTable();

  const isFromThousand = calcFondoState.src === 'k';
  if (calcFondoWarning1000) {
    calcFondoWarning1000.hidden = !isFromThousand;
  }

  const vam = calcFondoCurrentVam();
  const dec1 = (n) => n.toFixed(1).replace('.', ',');

  if (!vam) {
    if (calcFondoStatus) {
      calcFondoStatus.textContent = isFromThousand
        ? 'Inserisci il tempo sul 1000 corso al massimo, per esempio 4\'00".'
        : 'Inserisci la VAM in km/h, per esempio 14 oppure 13,5.';
    }
    if (calcFondoOutput) {
      calcFondoOutput.hidden = true;
      calcFondoOutput.innerHTML = '';
    }
    calcMarkRow(null);
    if (calcFondoPrintSettings) {
      calcFondoPrintSettings.textContent = '';
    }
    calcFondoState.v = calcFondoInput.value;
    saveCalcFondoState();
    return;
  }

  if (calcFondoOutput) {
    calcFondoOutput.hidden = false;
    calcFondoOutput.innerHTML = MezzofondoCalc.pacesForVam(vam)
      .map(({ label, minutes }) => `<div class="calc-out-tile"><b>${escapeHtml(MezzofondoCalc.formatPace(minutes))}</b><span>${escapeHtml(label)}</span></div>`)
      .join('');
  }

  const extra = isFromThousand
    ? `Dal 1000 in ${escapeHtml(calcFondoInput.value)} esce una VAM di <b>${dec1(vam)} km/h</b>. `
    : `VAM <b>${dec1(vam)} km/h</b>. `;
  if (calcFondoStatus) {
    calcFondoStatus.innerHTML = `${extra}Ritmi al chilometro; le ultime due colonne sono anche il tempo della ripetuta.`;
  }
  if (calcFondoPrintSettings) {
    calcFondoPrintSettings.textContent = `VAM di riferimento: ${dec1(vam)} km/h. Ritmi al chilometro.`;
  }

  const near = Math.round(vam * 2) / 2;
  calcMarkRow(near >= 10 && near <= 20 ? dec1(near) : null);

  calcFondoState.v = calcFondoInput.value;
  saveCalcFondoState();
}

function initCalcMezzofondoModule() {
  readCalcFondoState();
  buildCalcFondoSrcChips();
  if (calcFondoInputLabel) {
    calcFondoInputLabel.textContent = calcFondoState.src === 'vam' ? 'VAM' : '1000 in';
  }
  calcFondoInput.placeholder = calcFondoState.src === 'vam' ? '14,0' : '3\'47"';
  calcFondoDigits = String(calcFondoState.v || '').replace(/[^0-9]/g, '').slice(0, 4);
  applyCalcFondoMask();
  renderCalcFondo();
}

if (calcFondoSrcChips) {
  calcFondoSrcChips.addEventListener('click', (event) => {
    const chip = event.target.closest('.fchip');
    if (!chip || chip.dataset.value === calcFondoState.src) {
      return;
    }
    calcFondoState.src = chip.dataset.value;
    setChipGroupSelection(calcFondoSrcChips, calcFondoState.src);
    if (calcFondoInputLabel) {
      calcFondoInputLabel.textContent = calcFondoState.src === 'vam' ? 'VAM' : '1000 in';
    }
    if (calcFondoState.src === 'vam') {
      calcFondoInput.placeholder = '14,0';
      calcFondoDigits = '140';
    } else {
      calcFondoInput.placeholder = '3\'47"';
      calcFondoDigits = '400';
    }
    applyCalcFondoMask();
    renderCalcFondo();
  });
}
if (calcFondoInput) {
  calcFondoInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Backspace' && event.key !== 'Delete') {
      return;
    }
    event.preventDefault();
    calcFondoDigits = calcFondoDigits.slice(0, -1);
    applyCalcFondoMask();
    renderCalcFondo();
  });
  calcFondoInput.addEventListener('input', () => {
    calcFondoDigits = calcFondoInput.value.replace(/[^0-9]/g, '').slice(0, 4);
    applyCalcFondoMask();
    renderCalcFondo();
  });
}

// --- "Come funzionano i calcoli" -------------------------------------
// Documentazione generata leggendo le costanti VERE dei moduli di calcolo
// (RipeteCalc/MezzofondoCalc/VelocistiCalc, più le MSERIES_*/ACTIVE_REC_*
// del simulatore in questo file) invece di numeri ricopiati a mano: se un
// coefficiente cambia in uno di quei file, questa pagina cambia con lui al
// prossimo apri/chiudi, senza toccare questo testo. Quello che NON si
// aggiorna da solo è la prosa: quando si aggiunge una regola di calcolo
// nuova (non solo un numero diverso su una regola esistente), aggiungere
// qui la relativa sezione è responsabilità di chi la introduce.
const infoBackdrop = document.getElementById('info-backdrop');
const infoOverlay = document.getElementById('info-overlay');
const infoClose = document.getElementById('info-close');
const infoBody = document.getElementById('info-body');
const menuInfoButton = document.getElementById('menu-info');

function infoPct(x) {
  return `${Math.round(x * 100)}%`;
}

function renderInfoDoc() {
  if (!infoBody) {
    return;
  }

  const vamZonesRows = MezzofondoCalc.ZONES.map(([label, pct, duration]) => (
    `<tr><td>${escapeHtml(label)}</td><td>${infoPct(pct)}</td><td>${escapeHtml(duration)}</td></tr>`
  )).join('');

  const repeatPctRows = RipeteCalc.PCT.map(([dist, pct]) => (
    `<tr><td>${dist} m</td><td>${infoPct(pct)}</td></tr>`
  )).join('');

  const volOptionsLabel = RipeteCalc.VOL_OPTIONS.map(([, label]) => label).join(', ');
  const recOptionsLabel = RipeteCalc.REC_OPTIONS.map(([, label]) => label).join(', ');
  const volDefaultLabel = RipeteCalc.VOL_OPTIONS.find(([v]) => v === RipeteCalc.VOL_DEFAULT)[1];
  const recDefaultLabel = RipeteCalc.REC_OPTIONS.find(([r]) => r === RipeteCalc.REC_DEFAULT)[1];

  const sprintCoefRows = VelocistiCalc.COEF.map(([dist, coef]) => (
    `<tr><td>${dist} m</td><td>×${coef}</td></tr>`
  )).join('');
  const sprintPctsLabel = VelocistiCalc.PCTS.map((p) => `${p}%`).join(', ');

  const gapMedMin = MSERIES_GAP_MED_THRESHOLD / 60;
  const gapLongMin = MSERIES_GAP_LONG_THRESHOLD / 60;
  const gapMedKm = String(MSERIES_GAP_MED_DEDUCTION).replace('.', ',');
  const gapLongKm = String(MSERIES_GAP_LONG_DEDUCTION).replace('.', ',');

  const strengthCountLabel = { 'per-gamba': 'per gamba', 'per-lato': 'per lato', totale: 'totale', secondi: 'tempo diretto' };
  const strengthRows = RipeteCalc.STRENGTH_EXERCISES.map(([, label, intensity, secPerRip, countMode, ecc]) => (
    `<tr><td>${escapeHtml(label)}</td><td>×${String(intensity).replace('.', ',')}</td><td>${countMode === 'secondi' ? '—' : String(secPerRip).replace('.', ',')}</td><td>${escapeHtml(strengthCountLabel[countMode] || countMode)}</td><td>${String(ecc).replace('.', ',')}</td></tr>`
  )).join('');
  const strengthDescentRows = RipeteCalc.STRENGTH_DESCENTS.map(([, label, intensity, secPerRip, , ecc]) => (
    `<tr><td>${escapeHtml(label)}</td><td>×${String(intensity).replace('.', ',')}</td><td>${String(secPerRip).replace('.', ',')}</td><td>${String(ecc).replace('.', ',')}</td></tr>`
  )).join('');
  const strengthMetersTypes = Object.keys(RipeteCalc.STRENGTH_METERS_SPEED)
    .map((key) => RipeteCalc.STRENGTH_EXERCISES.find(([k]) => k === key)[1])
    .join(', ');
  const strengthGradoniTypes = RipeteCalc.STRENGTH_GRADONI_TYPES
    .map((key) => RipeteCalc.STRENGTH_EXERCISES.find(([k]) => k === key)[1])
    .join(', ');
  const strengthSalitaTypes = RipeteCalc.STRENGTH_SALITA_TYPES
    .map((key) => RipeteCalc.STRENGTH_EXERCISES.find(([k]) => k === key)[1])
    .join(', ');

  infoBody.innerHTML = `
    <p class="info-lede">Le formule usate nei calcolatori dell'app, lette in diretta dai file che le implementano: se un coefficiente cambia, questa pagina cambia con lui.</p>

    <details class="info-section" open>
      <summary>VAM (Velocità Aerobica Massima)</summary>
      <div class="info-section-body">
        <p>Si può inserire in tre modi:</p>
        <ul>
          <li><b>Diretta</b>: un valore in km/h, valido tra ${MezzofondoCalc.VAM_MIN} e ${MezzofondoCalc.VAM_MAX}.</li>
          <li><b>Da metri in 6 minuti</b>: VAM (km/h) = metri percorsi ÷ 100.</li>
          <li><b>Stimata dal Tempo sul 1000</b>: VAM = 3600 ÷ T(sec) × ${MezzofondoCalc.VAM_FROM_1000_COEF} — una stima, meno precisa di un test diretto (per questo l'app segnala quando la VAM mostrata è ricavata così invece che misurata).</li>
        </ul>
      </div>
    </details>

    <details class="info-section">
      <summary>Ritmi di allenamento (dalla VAM)</summary>
      <div class="info-section-body">
        <p>Ogni zona è una percentuale fissa della VAM; il ritmo al km è 60 ÷ (VAM × percentuale). La durata è quella tipica del lavoro in quella zona.</p>
        <table class="info-table info-table-zones"><thead><tr><th>Lavoro</th><th>% VAM</th><th>Durata tipica</th></tr></thead><tbody>${vamZonesRows}</tbody></table>
      </div>
    </details>

    <details class="info-section">
      <summary>Ripetute brevi (dal Tempo sul 1000)</summary>
      <div class="info-section-body">
        <p>Il tempo su ogni distanza è una percentuale del passo base (Tempo sul 1000 ÷ 10), corretta in base al volume totale di lavoro e al recupero:</p>
        <table class="info-table"><tbody>${repeatPctRows}</tbody></table>
        <ul>
          <li><b>Volume</b>: più lungo il lavoro totale, più le ripetute rallentano (oltre i 3 km la correzione pesa di più). Opzioni: ${volOptionsLabel} (default ${volDefaultLabel}).</li>
          <li><b>Recupero</b>: un recupero abbondante rispetto alla durata della prova la rallenta un po' (ci si "gestisce" meno); uno scarso la accelera leggermente, perché non c'è tempo di recuperare davvero. Opzioni: ${recOptionsLabel} (default ${recDefaultLabel}).</li>
        </ul>
      </div>
    </details>

    <details class="info-section">
      <summary>Simulatore ripetute (card Master)</summary>
      <div class="info-section-body">
        <p>Estende le ripetute brevi a una serie libera invece delle sole cinque distanze standard qui sopra:</p>
        <ul>
          <li><b>Distanze non standard</b>: la percentuale del passo base si ricava allungando la stessa retta della tabella (0,93 a 200 m, +0,02 ogni 100 m) anche oltre i 600 m o sotto i 200 m.</li>
          <li><b>Volume totale</b>: somma di ripetute × distanza su tutti i blocchi della serie (es. 10×400 + 3×200 = 4,6 km).</li>
          <li><b>Pause lunghe tra i blocchi</b>: sotto i ${gapMedMin}′ il volume conta per intero nel calcolo del passo; da ${gapMedMin}′ a meno di ${gapLongMin}′ si tolgono ${gapMedKm} km dal volume usato; da ${gapLongMin}′ in su se ne tolgono ${gapLongKm} (per ogni pausa in quella fascia — il volume "reale" della seduta mostrato in cima resta invariato).</li>
          <li><b>Recupero attivo</b> (corsetta blanda invece di stare fermi): vale in media il ${infoPct(RipeteCalc.ACTIVE_REC_LONG_FACTOR)} di un recupero passivo della stessa durata; sotto ${RipeteCalc.ACTIVE_REC_BREAKPOINT}″ l'effetto è più tenue (${infoPct(RipeteCalc.ACTIVE_REC_SHORT_FACTOR)}). Il recupero "equivalente fermo" così ottenuto sostituisce quello vero ovunque sopra (tempo target e soglie del volume), senza altre modifiche alle formule.</li>
          <li><b>Recupero tra le serie</b>: con una piramide di distanze diverse (es. 300/400/600) compare anche questo secondo recupero, da usare tra una distanza e l'altra della stessa ripetuta — solo informativo (tipo, quanto, se attivo), non cambia il tempo target né il volume usato nel calcolo.</li>
        </ul>
      </div>
    </details>

    <details class="info-section">
      <summary>Recupero in metri (tutti i simulatori di ripetute)</summary>
      <div class="info-section-body">
        <p>Il recupero tra le ripetute di un blocco si può scrivere anche in metri invece che in minuti, in tre modi:</p>
        <ul>
          <li><b>Metri, di corsa lenta</b>: il passo di recupero è quello della zona "Lenta" (vedi sopra) moltiplicato per ${MezzofondoCalc.RECOVERY_PACE_FROM_LENTA_COEF.toString().replace('.', ',')} — un po' più piano della corsa lenta vera e propria. I metri convertiti in tempo con quel passo passano poi dalla stessa conversione "recupero attivo" della riga sopra.</li>
          <li><b>Metri, camminando</b>: ${MezzofondoCalc.RECOVERY_WALK_SEC_PER_METER.toString().replace('.', ',')}″ per metro, sempre uguale per tutti (poca variabilità tra persone). Qui NON si applica la conversione attivo→fermo: camminare piano è già metabolicamente vicino allo stare fermi.</li>
          <li><b>Metri, misto</b>: i due sopra sommati, con un campo separato per i metri camminati e per quelli di corsa.</li>
        </ul>
        <p>Il passo di recupero stimato si vede sempre accanto al tempo calcolato, con la possibilità di scriverlo a mano al posto della stima. Nel simulatore di gruppo dei militari il calcolo è per singolo atleta, come i tempi delle ripetute: l'editor non mostra un tempo unico, ogni atleta vede il proprio nei risultati.</p>
      </div>
    </details>

    <details class="info-section">
      <summary>Giorno di forza (salite, gradoni, balzi)</summary>
      <div class="info-section-body">
        <p>Ogni esercizio, se abilitato nel simulatore, si somma come volume equivalente a quello delle ripetute (usato solo nel calcolo del passo, non nel volume "reale" mostrato in cima): volume (m) = secondi totali × intensità × ${RipeteCalc.STRENGTH_SCALE.toString().replace('.', ',')}. Il ${RipeteCalc.STRENGTH_SCALE.toString().replace('.', ',')} è solo un fattore di scala: un minuto a intensità 1,0 equivale a 210 m di corsa piana.</p>
        <p>Metà degli esercizi si contano a ripetizioni, non a tempo: secondi di una serie = ripetizioni × sec/rip × (2 se il conteggio è per gamba o per lato — il monopodalico costa più in durata, non in sforzo per ripetizione, quello lo dice solo l'intensità). I secondi di tutte le serie si sommano, SENZA contare i recuperi tra una serie e l'altra.</p>
        <table class="info-table"><thead><tr><th>Esercizio</th><th>Intensità</th><th>Sec/rip</th><th>Conteggio</th><th>Eccentrico</th></tr></thead><tbody>${strengthRows}</tbody></table>
        <ul>
          <li><b>Metri, in alternativa ai secondi</b> (solo ${strengthMetersTypes}): convertiti in secondi con una velocità stimata — comoda per chi preferisce pensare in distanza invece che in tempo. Gli esercizi a ripetizioni non hanno un equivalente in metri.</li>
          <li><b>Discesa dai gradoni</b> (solo ${strengthGradoniTypes}): una delle 3 discese qui sotto, calcolata come un esercizio a sé — propria intensità, proprie ripetizioni, proprio eccentrico — e sommata a quella dell'esercizio principale, mai mescolata nello stesso totale.</li>
          <li><b>Ritorno correndo</b> (solo ${strengthSalitaTypes}): un "Ritorno in corsa blanda" a intensità fissa 0,5, indipendente da quella della salita appena fatta — anche qui un pezzo a sé, non uno sconto sul tempo della salita. La sua durata si ricava dalla distanza della salita stessa e dal passo di ritorno scritto (mm′ss″/km), con la stessa formula del recupero in metri qui sopra — non da un tempo scritto a mano. Se il ritorno è a piedi non conta nulla.</li>
        </ul>
        <table class="info-table"><thead><tr><th>Discesa (solo gradoni)</th><th>Intensità</th><th>Sec/rip</th><th>Eccentrico</th></tr></thead><tbody>${strengthDescentRows}</tbody></table>
        <p>La colonna <b>Eccentrico</b> non entra nel volume: si somma a parte su tutti i pezzi della seduta (esercizio + discesa/ritorno) e segnala quanto la seduta scarica sui 2 giorni successivi — una discesa ha intensità bassa (costa poco "a caldo") ma eccentrico alto (indolenzisce il giorno dopo), per questo sono due colonne separate invece di un numero solo.</p>
        <table class="info-table"><thead><tr><th>Carico eccentrico totale</th><th>Lettura</th></tr></thead><tbody>
          <tr><td>&lt; 150</td><td>${escapeHtml(RipeteCalc.strengthEccentricoLabel(0))}</td></tr>
          <tr><td>150-350</td><td>${escapeHtml(RipeteCalc.strengthEccentricoLabel(200))}</td></tr>
          <tr><td>350-600</td><td>${escapeHtml(RipeteCalc.strengthEccentricoLabel(400))}</td></tr>
          <tr><td>&gt; 600</td><td>${escapeHtml(RipeteCalc.strengthEccentricoLabel(700))}</td></tr>
        </tbody></table>
      </div>
    </details>

    <details class="info-section">
      <summary>Andature sprint</summary>
      <div class="info-section-body">
        <p>Dal tempo sui 100 m da fermo (valido tra ${VelocistiCalc.MAX100_MIN} e ${VelocistiCalc.MAX100_MAX} s) si stima il massimale su altre distanze con un coefficiente tarato per ciascuna, poi si mostrano i tempi al ${sprintPctsLabel} di quel massimale:</p>
        <table class="info-table"><tbody>${sprintCoefRows}</tbody></table>
      </div>
    </details>
  `;
}

function openInfoOverlay() {
  if (!infoOverlay || !infoBackdrop) {
    return;
  }
  renderInfoDoc();
  infoBackdrop.hidden = false;
  infoOverlay.hidden = false;
  lockBodyScroll();
}

function closeInfoOverlay() {
  if (!infoOverlay || !infoBackdrop) {
    return;
  }
  infoOverlay.hidden = true;
  infoBackdrop.hidden = true;
  unlockBodyScroll();
}

if (menuInfoButton) {
  menuInfoButton.addEventListener('click', () => {
    setMenuOpen(false);
    openInfoOverlay();
  });
}
if (infoClose) {
  infoClose.addEventListener('click', closeInfoOverlay);
}
if (infoBackdrop) {
  infoBackdrop.addEventListener('click', closeInfoOverlay);
}

async function initializeApp() {
  populateInsertionFields();
  await readEntries();
  await checkExpiredConcorsi();
  renderEntries();
  readVelocisti();
  renderVelocisti();
  masterUse('mezzofondo');
  readMaster();
  renderMaster();
  masterUse('master');
  readMaster();
  renderMaster();
  await checkStaleTests();
}

initializeApp();
