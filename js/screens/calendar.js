import {
  getWorkoutSessions, getCardioSessions, getNutritionEntries, getSleepEntries, getBodyMetrics,
  getSettings, getRoutines, getExercises,
} from '../db.js';
import { el, escapeHtml, isoDate, getWeekStart, addDays, parseLocalDate, formatDate } from '../util.js';
import { navigate } from '../router.js';
import { countInWeek } from '../streak.js';
import { workoutName } from '../workoutNames.js';

const DUMBBELL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 10h2v4H2zm3-2h2v8H5zm12 0h2v8h-2zm3 2h2v4h-2zM8 10.5h8v3H8z"/></svg>';
// Material "directions_walk" icon (Apache 2.0).
const WALKER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7"/></svg>';
const WEEK_ITEMS = [
  { key: 'nutrition', emoji: '🥗', label: 'Nutrition' },
  { key: 'sleep', emoji: '💤', label: 'Sleep' },
  { key: 'weight', emoji: '⚖️', label: 'Weight' },
];
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function groupByDay(entries) {
  const byDay = new Map();
  for (const entry of entries) {
    const day = isoDate(new Date(entry.date));
    byDay.set(day, [...(byDay.get(day) || []), entry]);
  }
  return byDay;
}

export async function renderCalendar(container) {
  const [sessions, cardio, nutrition, sleep, body, settings, routines, exercises] = await Promise.all([
    getWorkoutSessions(), getCardioSessions(), getNutritionEntries(), getSleepEntries(), getBodyMetrics(),
    getSettings(), getRoutines(), getExercises(),
  ]);
  // Oldest first, so a day with two workouts lists them in the order they happened.
  const workoutsByDay = groupByDay([...sessions].reverse());
  const cardioByDay = groupByDay([...cardio].reverse());
  const weekData = {
    nutrition: new Map(nutrition.map((e) => [e.weekStartDate, e])),
    sleep: new Map(sleep.map((e) => [e.weekStartDate, e])),
    weight: new Map(body.map((e) => [e.weekStartDate, e])),
  };
  const workoutGoal = settings.weeklyWorkoutGoal || 0;
  const cardioGoal = settings.cardioWeeklyGoal || 0;
  const exName = (id) => exercises.find((e) => e.id === id)?.name || 'Unknown exercise';

  const todayISO = isoDate(new Date());
  let selectedISO = todayISO;
  let month = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  container.appendChild(el(`
    <div class="screen">
      <div class="cal-header">
        <button type="button" class="icon-btn move-btn" id="cal-prev" aria-label="Previous month">‹</button>
        <h1 class="screen-title cal-title" id="cal-title"></h1>
        <button type="button" class="icon-btn move-btn" id="cal-next" aria-label="Next month">›</button>
        <button type="button" class="btn btn-ghost btn-sm" id="cal-today">Today</button>
      </div>
      <div class="cal-grid" id="cal-grid"></div>
      <div class="cal-legend">
        <span><span class="cal-ico cal-ico-workout">${DUMBBELL_SVG}</span> Workout</span>
        <span><span class="cal-ico cal-ico-cardio">${WALKER_SVG}</span> Cardio</span>
        <span>🥗 💤 ⚖️ logged that week</span>
        <span><span class="cal-key cal-key-workout"></span> Workout goal</span>
        <span><span class="cal-key cal-key-cardio"></span> Cardio goal</span>
      </div>
      <div id="cal-detail"></div>
      <div style="height:20px"></div>
    </div>
  `));

  const gridEl = container.querySelector('#cal-grid');
  const detailEl = container.querySelector('#cal-detail');

  function weekStatus(weekISO) {
    const workouts = countInWeek(sessions, weekISO);
    const cardioCount = countInWeek(cardio, weekISO);
    return {
      workouts,
      cardio: cardioCount,
      workoutMet: workoutGoal > 0 && workouts >= workoutGoal,
      cardioMet: cardioGoal > 0 && cardioCount >= cardioGoal,
    };
  }

  function drawGrid() {
    container.querySelector('#cal-title').textContent = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const lastOfMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    const lastWeek = getWeekStart(lastOfMonth);

    let html = `<div class="cal-row cal-dow">${DAY_NAMES.map((d) => `<span>${d}</span>`).join('')}<span>Wk</span></div>`;
    for (let week = getWeekStart(month); week <= lastWeek; week = addDays(week, 7)) {
      const weekISO = isoDate(week);
      const status = weekStatus(weekISO);
      const cells = [];
      for (let i = 0; i < 7; i++) {
        const day = addDays(week, i);
        const dayISO = isoDate(day);
        const hasWorkout = workoutsByDay.has(dayISO);
        const hasCardio = cardioByDay.has(dayISO);
        const classes = ['cal-day',
          day.getMonth() !== month.getMonth() ? 'is-outside' : '',
          dayISO === todayISO ? 'is-today' : '',
          dayISO === selectedISO ? 'is-selected' : ''].filter(Boolean).join(' ');
        const label = [formatDate(day, { weekday: 'long', month: 'long', day: 'numeric' }),
          hasWorkout ? 'workout' : '', hasCardio ? 'cardio' : ''].filter(Boolean).join(', ');
        cells.push(`
          <button type="button" class="${classes}" data-date="${dayISO}" aria-label="${label}">
            <span class="cal-num">${day.getDate()}</span>
            <span class="cal-icons">
              ${hasWorkout ? `<span class="cal-ico cal-ico-workout">${DUMBBELL_SVG}</span>` : ''}
              ${hasCardio ? `<span class="cal-ico cal-ico-cardio">${WALKER_SVG}</span>` : ''}
            </span>
          </button>`);
      }
      const weekCol = WEEK_ITEMS.map((item) => {
        const logged = weekData[item.key].has(weekISO);
        return `<span class="cal-week-item ${logged ? 'is-logged' : ''}" title="${item.label} ${logged ? 'logged' : 'not logged'}">${item.emoji}</span>`;
      }).join('');
      const rowClasses = ['cal-row', 'cal-week-row',
        status.workoutMet ? 'goal-workout' : '', status.cardioMet ? 'goal-cardio' : ''].filter(Boolean).join(' ');
      html += `<div class="${rowClasses}" data-week="${weekISO}">${cells.join('')}<span class="cal-week">${weekCol}</span></div>`;
    }
    gridEl.innerHTML = html;
    gridEl.querySelectorAll('.cal-day').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedISO = btn.dataset.date;
        const picked = parseLocalDate(selectedISO);
        if (picked.getMonth() !== month.getMonth()) month = new Date(picked.getFullYear(), picked.getMonth(), 1);
        drawGrid();
        drawDetail();
      });
    });
  }

  function drawDetail() {
    const day = parseLocalDate(selectedISO);
    const weekISO = isoDate(getWeekStart(day));
    const status = weekStatus(weekISO);
    const dayWorkouts = workoutsByDay.get(selectedISO) || [];
    const dayCardio = cardioByDay.get(selectedISO) || [];

    const workoutsHtml = dayWorkouts.map((s) => `
      <div class="cal-entry">
        <div class="row-between">
          <div class="cal-entry-title"><span class="cal-ico cal-ico-workout">${DUMBBELL_SVG}</span> ${escapeHtml(workoutName(s, routines, exercises))}</div>
          <button type="button" class="btn btn-secondary btn-sm cal-edit" data-id="${s.id}">Edit</button>
        </div>
        ${s.exercises.map((se) => `
          <div class="cal-set-line">
            <span class="cal-set-name">${escapeHtml(exName(se.exerciseId))}</span>
            <span class="cal-set-list">${se.sets.map((st) => `${st.weight}×${st.reps}`).join(', ')}</span>
          </div>`).join('')}
      </div>`).join('');

    const cardioHtml = dayCardio.map((c) => {
      const parts = [`${c.minutes} min`];
      if (c.incline != null) parts.push(`${c.incline}% incline`);
      if (c.distance != null) parts.push(`${c.distance} mi`);
      return `
        <div class="cal-entry">
          <div class="cal-entry-title"><span class="cal-ico cal-ico-cardio">${WALKER_SVG}</span> Zone 2 cardio</div>
          <div class="cal-set-line"><span class="cal-set-list">${escapeHtml(parts.join(' · '))}</span></div>
        </div>`;
    }).join('');

    const n = weekData.nutrition.get(weekISO);
    const sl = weekData.sleep.get(weekISO);
    const w = weekData.weight.get(weekISO);
    const weekLines = [
      ['🥗', n ? `${n.avgCalories ?? '–'} kcal · P${n.avgProtein ?? '–'} C${n.avgCarbs ?? '–'} F${n.avgFat ?? '–'}` : null],
      ['💤', sl ? `${sl.avgHoursSlept ?? '–'} h · quality ${sl.avgQuality ?? '–'}/5` : null],
      ['⚖️', w ? `${w.weight} lbs${w.bodyFatPercentage != null ? ` · ${w.bodyFatPercentage}% BF` : ''}` : null],
    ];

    detailEl.innerHTML = `
      <div class="card cal-detail">
        <h3>${formatDate(day, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</h3>
        ${workoutsHtml}${cardioHtml}
        ${!dayWorkouts.length && !dayCardio.length ? '<p class="text-dim text-sm">Nothing logged this day.</p>' : ''}
        <div class="cal-week-summary">
          <div class="section-title">This week</div>
          <div class="cal-goals">
            <span class="${status.workoutMet ? 'is-met-workout' : ''}">Workouts ${status.workouts}/${workoutGoal}${status.workoutMet ? ' ✓' : ''}</span>
            <span class="${status.cardioMet ? 'is-met-cardio' : ''}">Cardio ${status.cardio}/${cardioGoal}${status.cardioMet ? ' ✓' : ''}</span>
          </div>
          ${weekLines.map(([emoji, text]) => `
            <div class="cal-week-line ${text ? '' : 'is-missing'}"><span>${emoji}</span> ${text ? escapeHtml(text) : 'Not logged'}</div>`).join('')}
        </div>
      </div>`;
    detailEl.querySelectorAll('.cal-edit').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`/workout/edit/${btn.dataset.id}`));
    });
  }

  container.querySelector('#cal-prev').addEventListener('click', () => {
    month = new Date(month.getFullYear(), month.getMonth() - 1, 1);
    drawGrid();
  });
  container.querySelector('#cal-next').addEventListener('click', () => {
    month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    drawGrid();
  });
  container.querySelector('#cal-today').addEventListener('click', () => {
    selectedISO = todayISO;
    const today = new Date();
    month = new Date(today.getFullYear(), today.getMonth(), 1);
    drawGrid();
    drawDetail();
  });

  drawGrid();
  drawDetail();
}
