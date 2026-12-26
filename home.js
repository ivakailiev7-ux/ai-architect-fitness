/* Начален екран: сцена, показатели за деня, следваща тренировка.
   Чете същите записи като останалите страници, не създава нови ключове. */
const MUSCLE_NAMES = { Chest: 'Гърди', Back: 'Гръб', Shoulders: 'Рамене', 'Rear Delts': 'Задно рамо', Biceps: 'Бицепс', Triceps: 'Трицепс', Quads: 'Бедра отпред', Hamstrings: 'Задно бедро', Glutes: 'Седалище', Calves: 'Прасци', Core: 'Корем' };
const muscleName = m => MUSCLE_NAMES[m] || m || '';
const REST_DAYS = 2;            // колко почивни дни между тренировките са по план
const DAY = 864e5;

// ── дати ──
const midnight = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dayGap = (a, b) => Math.round((midnight(a) - midnight(b)) / DAY);   // цели дни, вярно и при смяна на часа
const count = (n, one, many) => `${n.toLocaleString('bg-BG')}\u00a0${n === 1 ? one : many}`;
const ago = n => n <= 0 ? 'днес' : n === 1 ? 'вчера' : n === 2 ? 'завчера' : `преди ${n}\u00a0дни`;
const inDay = d => { const w = d.getDay(); return (w === 2 ? 'във ' : 'в ') + ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота'][w]; };

// ── ритъм: серията брои тренировки и почивки, докато паузата е по план ──
function trainedDays() {
  const s = new Set(getHistory().map(w => midnight(w.date).getTime()).filter(Number.isFinite));
  return [...s].sort((a, b) => a - b);
}
function calcStreak() {
  const d = trainedDays(); if (!d.length) return 0;
  const today = midnight(new Date()); if (dayGap(today, d[d.length - 1]) > REST_DAYS + 1) return 0;
  let first = d.length - 1; while (first > 0 && dayGap(d[first], d[first - 1]) <= REST_DAYS + 1) first--;
  return dayGap(today, d[first]) + 1;
}
/** done: тренирал днес · train: днес е ред · rest: почивка по план, wait: след колко дни */
function planToday() {
  const d = trainedDays(), today = midnight(new Date()); if (!d.length) return { kind: 'train', wait: 0 };
  const last = d[d.length - 1], gap = dayGap(today, last), pair = d.length > 1 && dayGap(last, d[d.length - 2]) === 1;
  if (gap <= 0) return { kind: 'done', wait: pair ? REST_DAYS + 1 : 1 };
  if (!pair && gap <= REST_DAYS || gap > REST_DAYS) return { kind: 'train', wait: 0 };
  return { kind: 'rest', wait: REST_DAYS + 1 - gap };
}
function nextSession() {
  const h = getHistory(), last = [...h].reverse().find(w => PROGRAMS.some(p => p.id === w.programId));
  const program = PROGRAMS.find(p => p.id === (last ? last.programId : '')) || PROGRAMS[0];
  const i = last ? program.days.findIndex(x => x.name === last.dayName) : -1;
  return { program, index: (i + 1) % program.days.length, day: program.days[(i + 1) % program.days.length] };
}

// ── показатели за деня ──
function todayNumbers() {
  const food = getTodayFood(), sum = { cal: 0, protein: 0 };
  food.meals.forEach(m => m.forEach(f => { sum.cal += +f.cal || 0; sum.protein += +f.protein || 0; }));
  const p = profile || {}, night = [...getSleepLog()].reverse().find(s => dayGap(new Date(), s.date) === 0), plan = planToday();
  const part = (now, goal) => goal > 0 ? Math.max(0, Math.min(1, now / goal)) : 0;
  return {
    plan, food, water: food.water || 0, protein: Math.round(sum.protein), cal: Math.round(sum.cal), sleep: night ? +night.hours : null, proteinGoal: p.proteinG || 0, calGoal: p.calTarget || 0,
    parts: {
      train: plan.kind === 'train' ? 0 : 1, water: part(food.water || 0, 8), protein: part(sum.protein, p.proteinG), cal: part(sum.cal, p.calTarget), sleep: night ? part(+night.hours, 7) : 0
    }
  };
}
const dayScore = n => { const v = Object.values(n.parts); return v.reduce((a, b) => a + b, 0) / v.length; };

function headline(n) { // едно изречение: какво остава за днес
  const left = [];
  if (n.plan.kind === 'train') left.push({ t: (activeWorkout ? activeWorkout.dayName : nextSession().day.name).replace(/ /g, '\u00a0'), one: true });
  const p = Math.ceil(n.proteinGoal - n.protein), w = 8 - n.water, c = n.calGoal - n.cal;
  if (n.proteinGoal && p > 0) left.push({ t: `${p}\u00a0г\u00a0протеин` });
  if (w > 0) left.push({ t: count(w, 'чаша\u00a0вода', 'чаши\u00a0вода'), one: w === 1 });
  if (n.calGoal && c > 0) left.push({ t: `${c.toLocaleString('bg-BG')}\u00a0ккал` });
  if (n.sleep == null) left.push({ t: 'записът за съня', one: true });
  if (!left.length) return 'Денят е изпълнен.';
  const two = left.slice(0, 2);
  return `${two.length === 1 && two[0].one ? 'Остава' : 'Остават'} ${two.map(x => x.t).join(' и ')}.`;
}

// ── мускули: колко силно свети всяка група ──
function muscleLoad() {
  const out = {}, now = new Date();
  getHistory().forEach(w => {
    const gap = dayGap(now, w.date); if (!(gap >= 0) || gap > 60) return;
    w.exercises.forEach(e => {
      const m = out[e.muscle] || (out[e.muscle] = { last: 99, lastSets: 0, week: 0 }), k = e.sets.length;
      if (gap < m.last) { m.last = gap; m.lastSets = k; } else if (gap === m.last) m.lastSets += k;
      if (gap < 7) m.week += k;
    });
  });
  return out;
}
const HEAT = [1, .68, .4, .2];   // днес, вчера, завчера, преди 3 дни
const heatOf = m => m && m.last < HEAT.length ? HEAT[m.last] * (.62 + .38 * Math.min(1, m.lastSets / 6)) : 0;

// ── сцена ──
const Scene = {
  fig: null, back: false, picked: '', load: {}, started: false,
  async start() {
    if (this.started) return; this.started = true;
    const el = document.getElementById('scene'), cv = document.getElementById('figure');
    try { this.fig = await PrimeFigure(cv, './figure/', () => this.labels()); } catch (e) { el.classList.add('still'); logAppError('figure', e); this.paintLabels(); return; }
    cv.addEventListener('figure-lost', () => el.classList.add('still'));
    this.gestures(cv); this.place(); this.feed(true); cv.classList.add('on');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { this.fig.state.yaw = -.62; this.fig.turn(0); }
    new ResizeObserver(() => this.place()).observe(el);
  },
  place() {
    const el = document.getElementById('scene'); if (!this.fig || !el.offsetHeight) return;
    const box = el.getBoundingClientRect(), top = document.querySelector('.scene-top').getBoundingClientRect().bottom - box.top, floor = document.getElementById('gauges').getBoundingClientRect().top - box.top;
    const feet = floor - 34, height = Math.min(feet - top - 12, el.offsetWidth * 1.22); this.fig.layout({ feet, height });
    document.getElementById('turnBtn').style.top = (floor - 52) + 'px'; this.shape = '';
  },
  feed(first) {
    const n = todayNumbers(), glow = {}; this.load = muscleLoad(); Object.keys(MUSCLE_NAMES).forEach(m => { glow[m] = heatOf(this.load[m]); }); this.glow = glow;
    if (this.fig) { if (first) this.fig.state.day = 0; this.fig.set({ day: dayScore(n), glow }); } this.paintLabels();
  },
  turn(back) { this.back = back; if (this.fig) this.fig.turn(back ? Math.PI * Math.round(this.fig.state.yaw / Math.PI + (Math.cos(this.fig.state.yaw) > 0 ? 1 : 0) || 1) : Math.round(this.fig.state.yaw / (2 * Math.PI)) * 2 * Math.PI); this.pick(''); this.button(); },
  button() {
    const hidden = Object.keys(MUSCLE_NAMES).some(m => (this.glow || {})[m] > .1 && (['Back', 'Rear Delts', 'Triceps', 'Glutes', 'Hamstrings', 'Calves'].includes(m)) !== this.back);
    const b = document.getElementById('turnBtn'); b.querySelector('span').textContent = this.back ? 'Отпред' : 'Гръб'; b.classList.toggle('hot', hidden); b.setAttribute('aria-label', this.back ? 'Покажи отпред' : 'Покажи гърба');
  },
  pick(name) { this.picked = MUSCLE_NAMES[name] ? name : ''; if (this.fig) this.fig.mark(this.picked); this.paintLabels(); },
  gestures(cv) {
    let x0 = 0, x = 0, y0 = 0, t = 0, v = 0, on = false, moved = false;
    cv.addEventListener('pointerdown', e => { on = true; moved = false; x0 = x = e.clientX; y0 = e.clientY; t = performance.now(); v = 0; });
    cv.addEventListener('pointermove', e => {
      if (!on) return; if (!moved && Math.abs(e.clientX - x0) < 7) return;
      if (!moved) { moved = true; x = e.clientX; try { cv.setPointerCapture(e.pointerId); } catch (_) {} }
      const now = performance.now(), dx = e.clientX - x; v = .7 * v + .3 * dx / Math.max(1, now - t) * 16; x = e.clientX; t = now; this.fig.dragBy(dx);
    });
    const end = e => {
      if (!on) return; on = false;
      if (moved) { this.fig.release(performance.now() - t > 90 ? 0 : v * .085); this.back = Math.cos(this.fig.state.goal) < 0; this.button(); return; }
      if (e.type === 'pointerup' && Math.abs(e.clientY - y0) < 9) { const b = cv.getBoundingClientRect(), g = this.fig.pick(e.clientX - b.left, e.clientY - b.top); this.pick(g === this.picked ? '' : g); }
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  },
  // надписи с линия до мускула
  paintLabels() {
    this.shape = ''; const box = document.getElementById('callouts'); if (!this.glow) return;
    const back = this.back, side = m => this.fig ? (this.fig.project(m, 1) || {}).front : (back ? -1 : 1);
    let list = this.picked ? [this.picked] : Object.keys(MUSCLE_NAMES).filter(m => this.glow[m] > .1 && side(m) > .5).sort((a, b) => this.glow[b] - this.glow[a]).slice(0, 4);
    const ys = m => this.fig ? this.fig.project(m, 1).y : 0; list.sort((a, b) => ys(a) - ys(b)); this.list = list;
    box.innerHTML = list.map((m, i) => {
      const l = this.load[m], sets = l && l.last < 60 ? count(l.lastSets, 'серия', 'серии') : '';
      const text = !sets ? 'няма запис' : this.picked ? `${sets} ${ago(l.last)}<br>${count(l.week, 'серия', 'серии')} за 7 дни` : l.last < 3 ? `${sets} ${ago(l.last)}` : ago(l.last);
      return `<button class="callout ${i % 2 ? 'r' : ''}" data-m="${m}"><b>${muscleName(m)}</b>${text}</button>`;
    }).join('');
    this.button(); this.labels();
  },
  labels() {
    const el = document.getElementById('scene'), svg = document.getElementById('leads'); if (!this.fig || !this.list) return;
    const yaw = this.fig.state.yaw, turning = this.fig.state.drag || Math.abs(Math.cos(yaw)) < .93; el.classList.toggle('turning', turning); if (turning) { this.shape = 'x'; return; }
    if (this.shape === 'x') { this.shape = ''; const b = Math.cos(yaw) < 0; if (b !== this.back || !this.picked) { this.back = b; this.paintLabels(); return; } }
    const items = [...document.querySelectorAll('#callouts .callout')], W = this.fig.width, key = yaw.toFixed(3) + W + this.list.join(); if (key === this.shape) return; this.shape = key;
    const last = [-99, -99]; let out = '';
    items.forEach((it, i) => {
      const right = i % 2, flip = Math.cos(yaw) < 0 ? -1 : 1, p = this.fig.project(this.list[i], (right ? 1 : -1) * flip); const away = !p || p.front < .3; it.style.visibility = away ? 'hidden' : ''; if (away) return;
      const w = it.offsetWidth, hh = it.offsetHeight; let y = Math.max(p.y - 16, last[right] + 10); last[right] = y + hh; const x = right ? W - 14 - w : 14; it.style.transform = `translate(${x}px,${Math.round(y)}px)`;
      const bw = it.querySelector('b'), r = document.createRange(); r.selectNodeContents(bw); const tw = r.getBoundingClientRect().width, sx = right ? W - 14 - tw - 6 : 14 + tw + 6, sy = Math.round(y + 13) + .5, ex = p.x, ey = p.y, bend = right ? Math.max(ex + Math.abs(ey - sy) * .6, ex + 4) : Math.min(ex - Math.abs(ey - sy) * .6, ex - 4);
      const bx = right ? Math.min(bend, sx) : Math.max(bend, sx); out += `<path d="M${sx.toFixed(1)} ${sy}H${bx.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}"/><circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="2.2"/>`;
    });
    svg.innerHTML = out;
  }
};

// ── листове отдолу (вместо системните прозорци) ──
function openSheet(html, wire) {
  const s = document.createElement('div'); s.className = 'modal-overlay'; s.style.zIndex = 450;
  s.innerHTML = `<div class="modal fit" role="dialog" aria-modal="true"><div class="modal-handle"></div>${html}</div>`;
  const close = () => { s.classList.remove('show'); setTimeout(() => s.remove(), 260); };
  s.addEventListener('click', e => { if (e.target === s || e.target.closest('[data-close]')) close(); });
  document.body.appendChild(s); void s.offsetWidth; s.classList.add('show'); if (wire) wire(s, close); return close;
}
function stepperSheet({ title, value, step, min, max, unit, digits = 0, extra = '', save, wire }) {
  let v = value; const fmt = () => v.toLocaleString('bg-BG', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  openSheet(`<div class="modal-header"><h3>${title}</h3></div><div class="modal-body"><div class="stepper"><button type="button" data-d="-1" aria-label="По-малко">−</button><output aria-live="polite"></output><button type="button" data-d="1" aria-label="Повече">+</button></div>${extra}<button type="button" class="ob-btn" data-save>Запиши</button></div>`, (s, close) => {
    const out = s.querySelector('output'), draw = () => { out.innerHTML = `${fmt()}<small>${unit}</small>`; }; draw(); let hold;
    const go = d => { v = Math.min(max, Math.max(min, Math.round((v + d * step) / step) * step)); draw(); };
    s.querySelectorAll('[data-d]').forEach(b => {
      b.addEventListener('click', e => { if (!e.detail || !b.held) go(+b.dataset.d); b.held = false; });
      b.addEventListener('pointerdown', () => { hold = setTimeout(() => { b.held = true; hold = setInterval(() => go(+b.dataset.d), 70); }, 380); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => b.addEventListener(n, () => { clearTimeout(hold); clearInterval(hold); }));
    });
    if (wire) wire(s); s.querySelector('[data-save]').addEventListener('click', () => { save(v, s); close(); });
  });
}
function askSure(title, text, yes, action) {
  openSheet(`<div class="modal-header"><h3>${title}</h3></div><div class="modal-body"><p style="color:var(--text2)">${text}</p><button type="button" class="ob-btn" data-yes>${yes}</button><button type="button" class="btn-cancel" style="width:100%" data-close>Назад</button></div>`, (s, close) => s.querySelector('[data-yes]').addEventListener('click', () => { close(); action(); }));
}
function logSleep() {
  const last = getSleepLog().slice(-1)[0]; let q = last ? last.quality : 3;
  stepperSheet({
    title: 'Колко спа снощи?', value: last ? +last.hours : 7.5, step: .5, min: 0, max: 14, unit: 'ч', digits: 1,
    extra: `<p class="field-name">Качество на съня</p><div class="pick">${['Лош', 'Слаб', 'Среден', 'Добър', 'Отличен'].map((t, i) => `<button type="button" data-q="${i + 1}" aria-pressed="${i + 1 === q}" style="font-size:14px">${t}</button>`).join('')}</div>`,
    wire: s => s.querySelectorAll('[data-q]').forEach(b => b.addEventListener('click', () => { q = +b.dataset.q; s.querySelectorAll('[data-q]').forEach(x => x.setAttribute('aria-pressed', x === b)); })),
    save: v => { // един запис на нощ: вторият поправя първия
      const log = getSleepLog(), i = log.findIndex(e => dayGap(new Date(), e.date) === 0), fresh = i < 0, row = { date: new Date().toISOString(), hours: v, quality: q }; if (fresh) log.push(row); else log[i] = row;
      LS.set('sleepLog', log); renderSleepTracker(); renderRecoveryScore(); updateDashboard(); if (fresh) addXP(5, 'Сънят е записан'); else showToast('✓', 'Сънят е поправен');
    }
  });
}
function logWeight() {
  const wl = getWeightLog(), last = wl.length ? +wl[wl.length - 1].weight : (profile && +profile.weight) || 80;
  stepperSheet({ title: 'Тегло днес', value: last, step: .1, min: 30, max: 250, unit: 'кг', digits: 1, save: v => {
    v = Math.round(v * 10) / 10; const log = getWeightLog(); log.push({ date: new Date().toISOString(), weight: v }); LS.set('weightLog', log); if (profile) { profile.weight = v; LS.set('profile', profile); }
    updateProfile(); showToast('✓', 'Теглото е записано', v.toLocaleString('bg-BG') + ' кг'); if (document.getElementById('page-progress').classList.contains('active')) renderProgress();
  } });
}
function showDayParts() {
  const n = todayNumbers(), p = n.parts, plan = { done: 'направена', rest: 'почивка по план', train: 'предстои' }[n.plan.kind];
  const rows = [['Тренировка', p.train, plan], ['Вода', p.water, `${n.water} от 8`], ['Протеин', p.protein, `${n.protein} от ${n.proteinGoal} г`], ['Калории', p.cal, `${n.cal.toLocaleString('bg-BG')} от ${n.calGoal.toLocaleString('bg-BG')}`], ['Сън', p.sleep, n.sleep == null ? 'не е записан' : `${n.sleep.toLocaleString('bg-BG')} ч`]];
  openSheet(`<div class="modal-header"><h3>${Math.round(dayScore(n) * 100)}% от деня</h3><p style="color:var(--text2);font-size:15px;margin-top:4px">Всяка от петте цели носи по 20%. Слънцето изгрява с тях.</p></div><div class="modal-body"><div class="parts">${rows.map(([t, v, s]) => `<div class="part ${v >= 1 ? 'done' : ''}"><b>${t}</b><div><i style="width:${Math.round(v * 100)}%"></i></div><span>${s}</span></div>`).join('')}</div></div>`);
}

// ── рисуване ──
function updateDashboard() {
  if (!profile) return;
  [drawScene, drawNext, drawMeals, drawMonth].forEach(f => { try { f(); } catch (e) { logAppError(f.name, e); } });
}
function drawScene() {
  const n = todayNumbers(), id = x => document.getElementById(x);
  id('sceneDate').textContent = new Date().toLocaleDateString('bg-BG', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase());
  id('sceneLine').textContent = headline(n); id('dayPct').textContent = Math.round(dayScore(n) * 100);
  const g = (name, v, num, small) => { const b = document.querySelector(`[data-gauge="${name}"]`); b.style.setProperty('--v', v); b.classList.toggle('full', v >= 1); b.classList.toggle('zero', v <= 0); b.querySelector('b').textContent = num; b.querySelector('small').textContent = small; };
  g('water', n.parts.water, n.water, 'от 8 чаши'); g('protein', n.parts.protein, n.protein, `от ${n.proteinGoal} г`); g('cal', n.parts.cal, n.cal.toLocaleString('bg-BG'), `от ${n.calGoal.toLocaleString('bg-BG')}`);
  g('sleep', n.parts.sleep, n.sleep == null ? '–' : n.sleep.toLocaleString('bg-BG'), n.sleep == null ? 'запиши' : 'часа');
  requestAnimationFrame(() => { Scene.start(); Scene.place(); Scene.feed(); });
}
function drawNext() {
  const box = document.getElementById('nextCard'), plan = planToday(), s = nextSession(), d = s.day, sets = d.exercises.reduce((a, e) => a + (+e.sets || 0), 0), info = `${count(d.exercises.length, 'упражнение', 'упражнения')}, ${count(sets, 'серия', 'серии')}`;
  let h, p, btn, quiet = '';
  if (activeWorkout) { h = `${activeWorkout.dayName} е започната`; p = `${activeWorkout.exercises.reduce((a, e) => a + e.sets.filter(x => x.done).length, 0)} от ${activeWorkout.exercises.reduce((a, e) => a + e.sets.length, 0)} серии`; btn = 'Продължи'; }
  else if (plan.kind === 'done') { const w = getHistory().filter(x => dayGap(new Date(), x.date) === 0).pop(), k = w.exercises.reduce((a, e) => a + e.sets.length, 0), vol = w.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + x.kg * x.reps, 0), 0); h = `${w.dayName || 'Тренировката'} е готова`; p = `${count(k, 'серия', 'серии')}, ${Math.round(vol).toLocaleString('bg-BG')} кг за ${Math.round(w.duration / 60)} мин`; btn = 'Виж'; quiet = 'quiet'; }
  else if (plan.kind === 'rest') { const t = new Date(); t.setDate(t.getDate() + plan.wait); h = 'Почивка по план'; p = `${d.name} следва ${plan.wait === 1 ? 'утре' : inDay(t)}`; btn = 'Започни'; quiet = 'quiet'; }
  else { h = `Днес е ${d.name}`; p = info; btn = 'Започни'; }
  // 14 дни: десет назад, днес, три напред
  const days = new Set(trainedDays()), today = midnight(new Date()), ahead = []; { let run = plan.kind === 'done' ? (plan.wait > 1 ? 2 : 1) : plan.kind === 'train' && days.has(midnight(new Date(today.getTime() - DAY / 2)).getTime()) ? 1 : 0, wait = plan.wait; for (let i = plan.kind === 'train' ? 0 : 1; i < 4; i++) { if (i < wait) ahead[i] = 'fr'; else { if (run >= 2) run = 0; ahead[i] = 'ft'; run++; if (run === 2) { wait = i + 1 + REST_DAYS; run = 0; } } } }
  let gap = 99, cells = ''; for (let i = -24; i <= 3; i++) { const t = new Date(today); t.setDate(t.getDate() + i); const on = days.has(t.getTime()); gap = on ? 0 : gap + 1; if (i < -10) continue; const c = on ? 't' : i > 0 ? ahead[i] : i === 0 && plan.kind === 'train' ? 'ft' : gap <= REST_DAYS || (i === 0 && plan.kind === 'rest') ? 'r' : gap < 40 ? 'miss' : 'fr'; cells += `<i class="${c}${i === 0 ? ' now' : ''}"></i>`; }
  const streak = calcStreak();
  box.innerHTML = `<div class="next-row"><div><h2>${h}</h2><p>${p}</p></div><button class="go ${quiet}" id="goBtn">${btn}</button></div><div class="rhythm" role="img" aria-label="Последните 10 дни и следващите 3">${cells}</div><div class="rhythm-note"><span>${streak ? `<b>${count(streak, 'ден', 'дни')}</b> по план` : days.size ? `Нова серия започва с ${d.name}` : 'Серията започва с първата тренировка'}</span><span>2 дни тренировка, 2 почивка</span></div>`;
  document.getElementById('goBtn').onclick = () => { if (activeWorkout) { showPage('active-workout'); renderActiveWorkout(); return; } if (plan.kind === 'done') return showPage('progress'); currentProgram = s.program; currentDay = s.index; showPage('program'); renderProgramDetail(); };
}
function drawMeals() {
  const food = getTodayFood();
  document.getElementById('homeMealSummary').innerHTML = MEALS.map((m, i) => {
    const it = food.meals[i] || [], cal = Math.round(it.reduce((a, f) => a + (+f.cal || 0), 0)), names = it.map(f => String(f.name).split('(')[0].trim()).join(', ').replace(/[<&]/g, c => ({ '<': '&lt;', '&': '&amp;' }[c]));
    return `<div class="meal-row"><button class="open" onclick="showPage('nutrition')"><b>${m}</b><span>${names || 'още нищо'}</span></button>${cal ? `<em>${cal}</em>` : ''}<button class="add" onclick="openFoodModal(${i})" aria-label="Добави към ${m}">+</button></div>`;
  }).join('');
}
function drawMonth() {
  const h = getHistory(), now = new Date(), from = new Date(now.getFullYear(), now.getMonth(), 1), prev = new Date(now.getFullYear(), now.getMonth() - 1, 1), sameDay = new Date(prev); sameDay.setDate(Math.min(now.getDate(), new Date(now.getFullYear(), now.getMonth(), 0).getDate())); sameDay.setHours(23, 59, 59);
  const vol = l => l.reduce((a, w) => a + w.exercises.reduce((b, e) => b + e.sets.reduce((c, s) => c + s.kg * s.reps, 0), 0), 0), sets = l => l.reduce((a, w) => a + w.exercises.reduce((b, e) => b + e.sets.length, 0), 0);
  const cur = h.filter(w => new Date(w.date) >= from), old = h.filter(w => { const d = new Date(w.date); return d >= prev && d <= sameDay; }), v = vol(cur), o = vol(old), id = x => document.getElementById(x);
  id('sbnWorkouts').textContent = cur.length; id('sbnVolume').textContent = (v / 1000).toLocaleString('bg-BG', { maximumFractionDigits: 1 }); id('sbnSets').textContent = sets(cur);
  const show = h.length >= 2; id('trendCard').style.display = show ? 'flex' : 'none'; if (!show) return;
  const ch = o > 0 ? Math.round((v - o) / o * 100) : null; id('trendValue').textContent = ch == null ? `${(v / 1000).toLocaleString('bg-BG', { maximumFractionDigits: 1 })} т` : `${ch > 0 ? '+' : ch < 0 ? '−' : ''}${Math.abs(ch)}%`; id('trendNote').textContent = ch == null ? 'обем досега този месец' : 'обем спрямо същите дни на миналия месец'; renderTrendMiniChart();
}
