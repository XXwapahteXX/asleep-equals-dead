/* ═══════════════════════════════════════════════
   asleep = dead — logic: pseudo, chat, challenge
   ═══════════════════════════════════════════════ */

'use strict';

/* ─────────── Shared state ─────────── */
let pseudo = sessionStorage.getItem('pseudo') || '';
const chatInput = document.getElementById('chat-input');
const chatForm = document.getElementById('chat-form');
const chatMessages = document.getElementById('chat-messages');
const chatStatus = document.getElementById('chat-status');

/* MQTT chat (public broker, no backend) */
const MQTT_URL = 'wss://broker.emqx.io:8084/mqtt';
const TOPIC = 'soutenance-these/asleep-equals-dead/chat';
let client = null;
const myId = Math.random().toString(36).slice(2, 10);

/* ─────────── Utilities ─────────── */
function htmlEscape(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

/* Short click sound (WebAudio, no audio file needed) */
function playClick() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.1);
    osc.onended = () => ctx.close();
  } catch (e) { /* sound is optional */ }
}

/* ═══════════ Pseudo gate ═══════════ */
const gate = document.getElementById('gate');
const gateForm = document.getElementById('gate-form');
const gateInput = document.getElementById('pseudo-input');
const gateError = document.getElementById('gate-error');

if (pseudo) {
  gate.classList.add('hidden');
  connectChat();
} else {
  gate.classList.remove('hidden');
  gateInput.focus();
}

gateForm.addEventListener('submit', e => {
  e.preventDefault();
  const name = gateInput.value.trim();
  if (!name) {
    gateError.textContent = 'Il faut un pseudo pour entrer.';
    gateError.classList.remove('hidden');
    return;
  }
  pseudo = name;
  sessionStorage.setItem('pseudo', pseudo);
  gate.classList.add('hidden');
  connectChat();
});

/* ═══════════ Chat (MQTT over WebSocket) ═══════════ */
function addSystemMsg(text) {
  const div = document.createElement('div');
  div.className = 'chat-system';
  div.textContent = text;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addChatMsg(nick, text, time, self) {
  const div = document.createElement('div');
  div.className = 'chat-msg' + (self ? ' self' : '');
  const t = time ? new Date(time) : new Date();
  const hh = String(t.getHours()).padStart(2, '0');
  const mm = String(t.getMinutes()).padStart(2, '0');
  div.innerHTML =
    '<span class="nick">' + htmlEscape(nick) + '</span>' +
    '<span class="time">' + hh + ':' + mm + '</span>' +
    '<div class="body">' + htmlEscape(text) + '</div>';
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function connectChat() {
  addSystemMsg('Bienvenue, ' + pseudo + '. Connexion au chat…');
  if (typeof mqtt === 'undefined') {
    chatStatus.textContent = 'Chat indisponible (bibliothèque non chargée).';
    return;
  }
  try {
    client = mqtt.connect(MQTT_URL, {
      clientId: 'asleep-' + myId,
      clean: true,
      reconnectPeriod: 3000,
      connectTimeout: 8000
    });
  } catch (err) {
    chatStatus.textContent = 'Chat indisponible.';
    return;
  }

  client.on('connect', () => {
    chatStatus.textContent = 'Connecté';
    client.subscribe(TOPIC, { qos: 0 });
  });

  client.on('message', (_topic, payload) => {
    let data;
    try { data = JSON.parse(payload.toString()); } catch { return; }
    if (!data || !data.nick || typeof data.text !== 'string') return;
    if (data.id === myId) return; /* our own echo */
    addChatMsg(data.nick, data.text, data.time ? new Date(data.time) : null, false);
  });

  client.on('error', () => {
    chatStatus.textContent = 'Erreur de connexion, nouvelle tentative…';
  });

  client.on('close', () => {
    if (chatStatus) chatStatus.textContent = 'Reconnexion…';
  });
}

chatForm.addEventListener('submit', e => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text || !client || !client.connected) return;
  client.publish(TOPIC, JSON.stringify({ id: myId, nick: pseudo, text, time: Date.now() }), { qos: 0 });
  addChatMsg(pseudo, text, new Date(), true);
  chatInput.value = '';
});

/* ═══════════ Challenge quiz ═══════════ */
const cupButton = document.getElementById('cup-button');
const quizOverlay = document.getElementById('quiz-overlay');
const quizStage = document.getElementById('quiz-stage');
const quizClose = document.getElementById('quiz-close');

const EVA_LINK = 'https://www.eva.gg/fr-FR/booking-groups/909b104c-5382-4915-875e-e08bdbef7668';
const MAP_EMBED =
  'https://www.openstreetmap.org/export/embed.html?bbox=-0.6100%2C44.7750%2C-0.5500%2C44.8050&layer=mapnik&marker=44.7896%2C-0.5800';

cupButton.addEventListener('click', () => {
  playClick();
  quizOverlay.classList.remove('hidden');
  stageIntro();
});
quizClose.addEventListener('click', () => quizOverlay.classList.add('hidden'));
quizOverlay.addEventListener('click', e => {
  if (e.target === quizOverlay) quizOverlay.classList.add('hidden');
});

function clearStage() {
  quizStage.innerHTML = '';
  quizStage.classList.remove('celebrate');
}

function makeRow(label, input = true) {
  const wrap = document.createElement('div');
  wrap.className = 'stage-content';
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '0.8rem';
  wrap.style.alignItems = 'center';
  wrap.innerHTML = (label || '') + (input
    ? '<form class="quiz-form" style="display:flex;gap:0.5rem;max-width:320px;width:100%">' +
      '<input type="text" class="quiz-input" placeholder="Votre réponse…" autocomplete="off" />' +
      '<button type="submit">OK</button></form>'
    : '');
  quizStage.appendChild(wrap);
  const inp = wrap.querySelector('.quiz-input');
  if (inp) inp.focus();
  return wrap;
}

/* — Stage 0 : intro — */
function stageIntro() {
  clearStage();
  const wrap = makeRow(
    '<h3>Le Challenge</h3>' +
    '<p class="question">Quatre questions vous séparent de la gloire.<br/>Avez-vous bien écouté la soutenance ?</p>', false);
  const start = document.createElement('button');
  start.textContent = 'Commencer';
  start.addEventListener('click', () => stageQ1());
  wrap.appendChild(start);
}

/* — Stage 1 : LCA — */
function stageQ1() {
  clearStage();
  makeRow(
    '<h3>Question 1 / 4</h3>' +
    '<p class="question">La discipline de recherche de cette thèse est l\'analyse de cycle de vie. ' +
    'C\'est une méthode qui permet de connaître les impacts environnementaux des systèmes économiques étudiés. ' +
    'Comment forme-t-on l\'abréviation de l\'analyse de cycle de vie en anglais ?</p>');
  bindAnswer('form.quiz-form', v => {
    if (v.replace(/[\s.]/g, '').toLowerCase() === 'lca') {
      success('☕', 'Bravo, c\'est un bon début, vous êtes un as.', stageQ2);
    } else wrong();
  });
}

/* — Stage 2 : Resources — */
function stageQ2() {
  clearStage();
  makeRow(
    '<h3>Question 2 / 4</h3>' +
    '<p class="question">La recherche présentée se concentre sur la quantification des impacts de nos sociétés ' +
    'sur un objet de protection. Quel est-il ?</p>');
  bindAnswer('form.quiz-form', v => {
    const norm = v.trim().toLowerCase();
    const ok = ['resources', 'resource', 'natural resources', 'natural resource',
      'ressource naturelle', 'ressources naturelles', 'ressources', 'ressource', 'exergie'].includes(norm);
    if (ok) {
      success('🌈', 'Bravo, maintenant ciao les daltoniens pour la suite…', stageQ3);
    } else wrong();
  });
}

/* — Stage 3 : rouge — */
function stageQ3() {
  clearStage();
  makeRow(
    '<h3>Question 3 / 4</h3>' +
    '<p class="question">Quelle couleur a été utilisée pour représenter les flux dissipés ?</p>');
  bindAnswer('form.quiz-form', v => {
    const norm = v.trim().toLowerCase();
    if (norm === 'rouge' || norm === 'red') {
      clearStage();
      makeRow(
        '<h3>Bon pour la suite</h3>' +
        '<p class="question">Maintenant, ça devient très dur. Bravo, vous êtes arrivés jusqu\'ici. ' +
        'La question est la suivante…</p>', false);
      setTimeout(() => stageQ4(), 3000);
    } else wrong();
  });
}

/* — Stage 4 : le chapitre manquant — */
function stageQ4() {
  clearStage();
  makeRow(
    '<h3>Question finale</h3>' +
    '<p class="question">Quel est le numéro du chapitre manquant sur le manuscrit posé sur le pupitre à l\'entrée ?</p>');
  bindAnswer('form.quiz-form', v => {
    const norm = v.trim().toLowerCase();
    if (norm === '4' || norm === 'quatre') {
      success('📖', 'Exactement, le chapitre 4 manquait à l\'appel.', finalStage);
    } else wrong();
  });
}

/* — Final : booking + map — */
function finalStage() {
  clearStage();
  quizStage.classList.add('celebrate');
  const wrap = makeRow(
    '<h3>🏆 Challenge réussi !</h3>' +
    '<p class="question">Dernière chose : êtes-vous disponible à 17h00 de l\'après-midi ?</p>' +
    '<p class="question"><strong>Suis ce lien et inscris-toi :</strong></p>' +
    '<a class="booking" href="' + EVA_LINK + '" target="_blank" rel="noopener">Réserver ma place à l\'EVA</a>', false);
  const fig = document.createElement('figure');
  fig.className = 'map-card';
  fig.innerHTML =
    '<iframe title="Carte de Villenave-d\'Ornon" src="' + MAP_EMBED + '" loading="lazy"></iframe>' +
    '<figcaption>EVA — Villenave-d\'Ornon, près de Bordeaux</figcaption>';
  wrap.appendChild(fig);
}

/* — quiz helpers — */
function bindAnswer(sel, check) {
  const form = document.querySelector(sel);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const v = form.querySelector('input').value;
    if (!v.trim()) return;
    check(v);
  });
}

function wrong() {
  const wrap = quizStage.querySelector('.stage-content');
  wrap.classList.add('wrong');
  const note = document.createElement('p');
  note.className = 'hint muted';
  note.textContent = 'Raté. Un indice : la réponse est dans la soutenance.';
  if (!wrap.querySelector('.hint')) wrap.appendChild(note);
  const inp = wrap.querySelector('input');
  if (inp) { inp.value = ''; inp.focus(); }
  setTimeout(() => wrap.classList.remove('wrong'), 400);
}

function success(emoji, message, next) {
  clearStage();
  quizStage.classList.add('celebrate');
  makeRow(
    '<p class="big-emoji">' + emoji + '</p>' +
    '<p class="question">' + message + '</p>', false);
  if (next) setTimeout(next, 2200);
}
