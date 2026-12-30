/**
 * PANEL DE JUGADORES (panel.html)
 * Solo para administradores: usa el código guardado en este navegador, el mismo del juego. Enseña el
 * nivel que eligió cada jugador, cómo le va de verdad (player-profile.js) y su evolución.
 */
import { DIFFICULTIES, difficultyOf } from './game/difficulty.js';
import { playerProfile, cityStruggle, FEELS } from './game/player-profile.js';

const app = document.getElementById('app');
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Math.round(n).toLocaleString('es');
const money = (n) => `${n < 0 ? '−' : ''}$${num(Math.abs(n))}`;
const date = (ms) => new Date(ms).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
const time = (s) => (s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toLocaleString('es', { maximumFractionDigits: 1 })} h`);
const levelName = (id) => (id ? `${difficultyOf(id).icon} ${difficultyOf(id).name}` : '—');

function ago(ms) {
  const mins = Math.floor((Date.now() - ms) / 60000);
  if (mins < 60) return mins < 2 ? 'ahora' : `hace ${mins} min`;
  if (mins < 1440) return `hace ${Math.floor(mins / 60)} h`;
  const days = Math.floor(mins / 1440);
  return days === 1 ? 'ayer' : `hace ${days} días`;
}

const EVENTS = {
  quiebra: '💸 El Estado entra en quiebra', recuperacion: '💚 Sale de la quiebra', exigencia: '📢 Exigencia sin atender', mision: '🎯 Misión cumplida',
  informe: '🐞 Informe del jugador', multa: '🕵️ Multa del inspector', criatura: '✅ Criatura contenida', rescate: '🚁 Rescate de la región', crisis: '🌊 Gran crisis',
};

async function api(path) {
  let code = null;
  try { code = JSON.parse(localStorage.getItem('isometrika_cloud_v1') || '{}').code; } catch (e) { /* sin estado */ }
  if (!code) throw new Error('Este navegador no tiene ningún jugador. Abre el juego, activa «Partida en la nube» y vuelve aquí.');
  const res = await fetch(`/api/admin/${path}`, { headers: { Authorization: `Bearer ${code}` }, cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (res.status === 403) throw new Error(`El jugador ${data.number} no tiene permiso para ver el panel.`);
  if (!res.ok) throw new Error('No se pudo leer la base de datos. Prueba a recargar.');
  return data;
}

// ---------------------------------------------------------------------------
// Lista
// ---------------------------------------------------------------------------

let players = [];

function showList() {
  const rows = players.map((p) => ({ p, r: playerProfile(p) }));
  const count = (id) => rows.filter((x) => x.r.feel.id === id).length;
  const levels = Object.values(DIFFICULTIES).map((d) => {
    const own = rows.filter((x) => x.r.city && x.r.city.difficulty === d.id);
    const scored = own.filter((x) => x.r.score !== null);
    const avg = scored.length ? Math.round(scored.reduce((s, x) => s + x.r.score, 0) / scored.length) : null;
    const cells = ['easy', 'balanced', 'tough', 'stuck'].map((f) => `<td class="num">${own.filter((x) => x.r.feel.id === f).length}</td>`).join('');
    return `<tr><td>${levelName(d.id)}</td><td class="num">${own.length}</td>${cells}<td class="num">${avg ?? '—'}</td></tr>`;
  }).join('');

  app.innerHTML = `
    <ul class="totals">
      <li><strong>${num(players.total)}</strong><span>jugadores</span></li>
      <li><strong>${rows.filter((x) => !x.r.away).length}</strong><span>activos en 7 días</span></li>
      <li><strong>${count('stuck') + count('tough')}</strong><span>con dificultades</span></li>
      <li><strong>${count('easy')}</strong><span>van sobrados</span></li>
    </ul>
    <h2>Cómo resulta cada nivel</h2>
    <div class="scroll"><table>
      <thead><tr><th>Nivel elegido</th><th class="num">Jugadores</th>${['easy', 'balanced', 'tough', 'stuck'].map((f) => `<th class="num">${FEELS[f].icon} ${FEELS[f].name}</th>`).join('')}<th class="num">Apuro medio</th></tr></thead>
      <tbody>${levels}</tbody></table></div>
    <h2>Jugadores</h2>
    ${rows.length ? `<div class="scroll"><table>
      <thead><tr><th>Jugador</th><th>Nivel elegido</th><th>Cómo le va</th><th class="num">Apuro</th><th>Por qué</th><th>Le encaja</th><th class="num">Día</th><th class="num">Tiempo</th><th>Última vez</th></tr></thead>
      <tbody>${rows.map(({ p, r }) => `<tr>
        <td><button class="player" data-id="${p.number}">${esc(p.name) || `Jugador ${p.number}`}</button>${p.name ? `<br><small>Jugador ${p.number}</small>` : ''}</td>
        <td>${levelName(r.city && r.city.difficulty)}</td>
        <td>${r.feel.icon} ${r.feel.name}</td>
        <td class="num">${r.score ?? '—'}</td>
        <td class="why">${esc(r.reasons.join(' · '))}</td>
        <td>${levelName(r.suggested)}</td>
        <td class="num">${r.city ? r.city.day : '—'}</td>
        <td class="num">${time(r.seconds)}</td>
        <td>${ago(p.lastSeen)}</td>
      </tr>`).join('')}</tbody></table></div>` : '<p class="note">Todavía no hay jugadores.</p>'}
    <p class="note">El apuro va de 0 (sin problemas) a 100. Se calcula con los días en números rojos, vecinos descontentos, población perdida, exigencias sin atender y crisis. Hacen falta 20 días de juego para opinar.</p>`;
}

// ---------------------------------------------------------------------------
// Detalle: una gráfica por medida, porque no comparten escala
// ---------------------------------------------------------------------------

const W = 320;
const H = 150;
const PAD = { l: 44, r: 10, t: 14, b: 22 };

function niceTicks(min, max) {
  const span = max - min || 1;
  const raw = span / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.floor(min / step) * step; v < max + step; v += step) out.push(v);
  return out;
}

const short = (v) => (Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString('es', { maximumFractionDigits: 1 })}k` : num(v));

function chart(title, days, series, format, range = null) {
  const values = days.flatMap((d) => series.map((s) => d[s.key]));
  const ticks = range || niceTicks(Math.min(0, ...values), Math.max(1, ...values));
  const [lo, hi] = [ticks[0], ticks[ticks.length - 1]];
  const [d0, d1] = [days[0].day, days[days.length - 1].day];
  const x = (d) => PAD.l + ((d - d0) / Math.max(1, d1 - d0)) * (W - PAD.l - PAD.r);
  const y = (v) => H - PAD.b - ((v - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const el = document.createElement('div');
  el.className = 'chart';
  el.innerHTML = `<h3>${title}</h3>
    ${series.length > 1 ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${s.name}</span>`).join('')}</div>` : ''}
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${title} por día">
      ${ticks.map((t) => `<line x1="${PAD.l}" x2="${W - PAD.r}" y1="${y(t)}" y2="${y(t)}" stroke="var(${t === 0 ? '--axis' : '--grid'})"/><text x="${PAD.l - 6}" y="${y(t) + 4}" text-anchor="end">${short(t)}</text>`).join('')}
      <text x="${PAD.l}" y="${H - 6}">día ${d0}</text><text x="${W - PAD.r}" y="${H - 6}" text-anchor="end">día ${d1}</text>
      ${series.map((s) => `<polyline points="${days.map((d) => `${x(d.day)},${y(d[s.key])}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round"/>`).join('')}
      <g class="cursor" visibility="hidden"><line y1="${PAD.t}" y2="${H - PAD.b}" stroke="var(--axis)"/>${series.map((s) => `<circle r="4" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`).join('')}</g>
    </svg><div class="tip"></div>`;
  const svg = el.querySelector('svg');
  const cursor = el.querySelector('.cursor');
  const tip = el.querySelector('.tip');
  svg.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const d = days.reduce((a, b) => (Math.abs(x(b.day) - px) < Math.abs(x(a.day) - px) ? b : a));
    cursor.setAttribute('visibility', 'visible');
    cursor.firstElementChild.setAttribute('x1', x(d.day));
    cursor.firstElementChild.setAttribute('x2', x(d.day));
    cursor.querySelectorAll('circle').forEach((c, i) => { c.setAttribute('cx', x(d.day)); c.setAttribute('cy', y(d[series[i].key])); });
    tip.textContent = `Día ${d.day}: ${series.map((s) => format(d[s.key])).join(' · ')}`;
  });
  svg.addEventListener('pointerleave', () => { cursor.setAttribute('visibility', 'hidden'); tip.textContent = ''; });
  return el;
}

async function showPlayer(id) {
  const player = players.find((p) => p.number === id);
  app.innerHTML = '<p class="note">Cargando…</p>';
  const { cities } = await api(`player?id=${id}`);
  app.innerHTML = `<p><button class="back">◀ Todos los jugadores</button></p><h2>${esc(player && player.name) || `Jugador ${id}`}</h2>`;
  if (!cities.length) app.insertAdjacentHTML('beforeend', '<p class="note">Aún no ha enviado ninguna ciudad.</p>');
  for (const c of cities) {
    const r = cityStruggle(c);
    app.insertAdjacentHTML('beforeend', `
      <h2>Ciudad del ${date(c.startedAt)} · ${levelName(c.difficulty)} · ${r.feel.icon} ${r.feel.name}${r.score === null ? '' : ` (${r.score})`}</h2>
      <p class="note">Día ${c.day} · ${c.population} habitantes (máximo ${c.stats.peak || 0}) · Estado ${money(c.stateFunds)} · Empresa ${money(c.corpFunds)} · felicidad ${c.happiness} % · ${c.stats.missions || 0} misiones · ${time(c.stats.seconds || 0)} de juego${r.reasons.length ? `<br>Problemas: ${esc(r.reasons.join(' · '))}` : ''}</p>`);
    if (c.days.length > 1) {
      const box = document.createElement('div');
      box.className = 'charts';
      box.append(
        chart('Habitantes', c.days, [{ key: 'population', color: 'var(--blue)' }], num),
        chart('Felicidad (%)', c.days, [{ key: 'happiness', color: 'var(--blue)' }], (v) => `${v} %`, [0, 25, 50, 75, 100]),
        chart('Dinero', c.days, [{ key: 'stateFunds', name: 'Estado', color: 'var(--blue)' }, { key: 'corpFunds', name: 'Empresa', color: 'var(--orange)' }], money),
      );
      app.append(box);
    }
    if (c.events.length) {
      app.insertAdjacentHTML('beforeend', `<h2>Momentos destacados</h2><ul class="events">${c.events.map((e) => `<li><b>Día ${e.day}</b> ${EVENTS[e.type] || esc(e.type)}${e.detail ? ` <span class="note">${esc(e.detail)}</span>` : ''}</li>`).join('')}</ul>`);
    }
  }
}

const fail = (e) => { app.innerHTML = `<p>${esc(e.message)}</p>`; };

app.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.classList.contains('back')) showList();
  else if (btn.dataset.id) showPlayer(Number(btn.dataset.id)).catch(fail);
});

api('players').then((data) => {
  players = data.players;
  players.total = data.total;
  showList();
}).catch(fail);
