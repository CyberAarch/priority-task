const STORAGE_KEY = 'priority-focus:session';
const TASK_COUNT = 5;

/**
 * Returns local calendar date as YYYY-MM-DD.
 */
function getLocalDateKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createEmptySession() {
  return {
    dateKey: getLocalDateKey(),
    phase: 'capture',
    tasks: Array.from({ length: TASK_COUNT }, (_, index) => ({
      id: `task-${index + 1}-${Date.now()}`,
      title: '',
      priority: null,
      completed: false,
    })),
  };
}

function loadSession() {
  const today = getLocalDateKey();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptySession();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.dateKey !== today || !Array.isArray(parsed.tasks)) {
      return createEmptySession();
    }
    return parsed;
  } catch {
    return createEmptySession();
  }
}

function saveSession(session) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors in MVP
  }
}

let session = loadSession();
let captureError = '';
let justCompletedId = null;

const appEl = document.getElementById('app');

function formatDisplayDate(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHeader(subtitle) {
  return `
    <header class="brand-header">
      <div class="brand-row">
        <span class="brand-mark" aria-hidden="true"></span>
        <span class="brand-name">Priority Focus</span>
        <span class="date-pill">${escapeHtml(formatDisplayDate(session.dateKey))}</span>
      </div>
      ${subtitle ? `<p class="brand-subtitle">${escapeHtml(subtitle)}</p>` : ''}
    </header>
  `;
}

function renderCapture() {
  const filledCount = session.tasks.filter((t) => t.title.trim().length > 0).length;

  appEl.innerHTML = `
    <section class="view view-capture" data-phase="capture">
      ${renderHeader('List 5 tasks for today. We’ll help you find what truly matters.')}

      <div class="hero-copy">
        <h1>What’s on your plate today?</h1>
      </div>

      <form id="capture-form" class="capture-form" novalidate>
        <div class="capture-list">
          ${session.tasks
            .map(
              (task, i) => `
            <label class="capture-row">
              <span class="capture-index">${i + 1}</span>
              <input
                type="text"
                class="capture-input"
                name="task-${i}"
                data-index="${i}"
                value="${escapeHtml(task.title)}"
                placeholder="Task ${i + 1}…"
                maxlength="140"
                autocomplete="off"
                required
              />
            </label>
          `
            )
            .join('')}
        </div>

        ${
          captureError
            ? `<p class="form-error" role="alert">${escapeHtml(captureError)}</p>`
            : ''
        }

        <div class="capture-actions">
          <span class="capture-count">${filledCount} of ${TASK_COUNT} entered</span>
          <button type="submit" class="btn-primary">
            Begin ranking
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </form>
    </section>
  `;

  const form = document.getElementById('capture-form');
  const inputs = Array.from(form.querySelectorAll('.capture-input'));
  const countEl = form.querySelector('.capture-count');

  inputs.forEach((input, idx) => {
    input.addEventListener('input', (e) => {
      session.tasks[idx].title = e.target.value;
      saveSession(session);
      const count = session.tasks.filter((t) => t.title.trim().length > 0).length;
      countEl.textContent = `${count} of ${TASK_COUNT} entered`;
      if (captureError && count === TASK_COUNT) {
        captureError = '';
        const errEl = form.querySelector('.form-error');
        if (errEl) errEl.remove();
      }
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (idx < inputs.length - 1) {
          inputs[idx + 1].focus();
        } else {
          form.requestSubmit();
        }
      }
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const trimmed = session.tasks.map((t) => ({
      ...t,
      title: t.title.trim(),
    }));
    const emptyIdx = trimmed.findIndex((t) => t.title.length === 0);
    if (emptyIdx !== -1) {
      captureError = `Please enter all ${TASK_COUNT} tasks before continuing.`;
      render();
      const firstEmpty = document.querySelector(`.capture-input[data-index="${emptyIdx}"]`);
      if (firstEmpty) firstEmpty.focus();
      return;
    }

    captureError = '';
    session.tasks = trimmed;
    session.phase = 'rank';
    saveSession(session);
    render();
  });

  // Focus first empty input on initial load
  const firstEmpty = inputs.find((inp) => inp.value.trim() === '');
  if (firstEmpty) firstEmpty.focus();
}

function renderRank() {
  const ranked = session.tasks
    .filter((t) => t.priority !== null)
    .sort((a, b) => a.priority - b.priority);
  const remaining = session.tasks.filter((t) => t.priority === null);
  const nextPriority = ranked.length + 1;

  const promptText =
    nextPriority === 1
      ? 'Which task is most important today?'
      : `Which is next most important?`;

  appEl.innerHTML = `
    <section class="view view-rank" data-phase="rank">
      ${renderHeader('One choice at a time. No arbitrary numbers.')}

      <div class="rank-progress">
        <span class="rank-step">Choosing priority ${nextPriority} of ${TASK_COUNT}</span>
        <div class="progress-dots" aria-hidden="true">
          ${Array.from({ length: TASK_COUNT }, (_, i) => {
            const step = i + 1;
            const cls =
              step < nextPriority ? 'dot done' : step === nextPriority ? 'dot active' : 'dot';
            return `<span class="${cls}"></span>`;
          }).join('')}
        </div>
      </div>

      <div class="hero-copy">
        <h1>${escapeHtml(promptText)}</h1>
      </div>

      <div class="rank-choices" role="list">
        ${remaining
          .map(
            (task, i) => `
          <button
            type="button"
            class="rank-card"
            data-id="${escapeHtml(task.id)}"
            style="--stagger: ${i}"
          >
            <span class="rank-card-title">${escapeHtml(task.title)}</span>
            <span class="rank-card-cta">Pick as P${nextPriority}</span>
          </button>
        `
          )
          .join('')}
      </div>

      ${
        ranked.length > 0
          ? `
        <div class="ranked-trail" aria-label="Already ranked">
          <span class="trail-label">Locked in:</span>
          <div class="trail-chips">
            ${ranked
              .map(
                (t) => `
              <span class="trail-chip">
                <strong>P${t.priority}</strong> ${escapeHtml(t.title)}
              </span>
            `
              )
              .join('')}
          </div>
        </div>
      `
          : ''
      }
    </section>
  `;

  appEl.querySelectorAll('.rank-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const target = session.tasks.find((t) => t.id === id);
      if (!target || target.priority !== null) return;

      target.priority = nextPriority;

      const stillRemaining = session.tasks.filter((t) => t.priority === null);
      if (stillRemaining.length === 1) {
        stillRemaining[0].priority = TASK_COUNT;
        session.phase = 'focus';
      }

      saveSession(session);
      render();
    });
  });
}

function renderFocus() {
  const sorted = [...session.tasks].sort((a, b) => (a.priority ?? 99) - (b.priority ?? 99));
  const topThree = sorted.filter((t) => t.priority !== null && t.priority <= 3);
  const secondary = sorted.filter((t) => t.priority !== null && t.priority > 3);
  const completedCount = topThree.filter((t) => t.completed).length;
  const allTopThreeDone = completedCount === 3;

  appEl.innerHTML = `
    <section class="view view-focus" data-phase="focus">
      ${renderHeader('Work your top 3. Everything else can wait.')}

      <div class="focus-top-bar">
        <div class="focus-heading">
          <span class="eyebrow">Today’s Top 3</span>
          <h1>${allTopThreeDone ? 'Top 3 complete.' : 'Focus on these three.'}</h1>
        </div>
        <button type="button" id="new-day-btn" class="btn-ghost">
          Start new day
        </button>
      </div>

      ${
        allTopThreeDone
          ? `
        <div class="celebration-banner" role="status">
          <span class="celebration-icon" aria-hidden="true">✦</span>
          <div>
            <strong>Well done today.</strong>
            <span>You finished all three of your highest-priority tasks.</span>
          </div>
        </div>
      `
          : ''
      }

      <div class="focus-primary-list">
        ${topThree
          .map((task, i) => {
            const isJustCompleted = justCompletedId === task.id;
            return `
            <article
              class="focus-card ${task.completed ? 'is-completed' : ''} ${
                isJustCompleted ? 'just-completed' : ''
              }"
              style="--stagger: ${i}"
            >
              <div class="focus-card-main">
                <span class="priority-badge">P${task.priority}</span>
                <span class="focus-title">${escapeHtml(task.title)}</span>
              </div>
              <div class="focus-card-action">
                ${
                  task.completed
                    ? `<span class="done-pill" aria-label="Completed">✓ Done</span>`
                    : `<button type="button" class="btn-complete" data-id="${escapeHtml(
                        task.id
                      )}">Complete</button>`
                }
              </div>
            </article>
          `;
          })
          .join('')}
      </div>

      <aside class="focus-secondary" aria-label="Lower priority tasks">
        <h2 class="secondary-heading">Later / Lower Priority</h2>
        <ul class="secondary-list">
          ${secondary
            .map(
              (task) => `
            <li class="secondary-item">
              <span class="secondary-badge">P${task.priority}</span>
              <span class="secondary-title">${escapeHtml(task.title)}</span>
            </li>
          `
            )
            .join('')}
        </ul>
      </aside>
    </section>
  `;

  justCompletedId = null;

  appEl.querySelectorAll('.btn-complete').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const target = session.tasks.find((t) => t.id === id);
      if (!target || target.priority === null || target.priority > 3 || target.completed) {
        return;
      }
      target.completed = true;
      target.completedAt = new Date().toISOString();
      justCompletedId = target.id;
      saveSession(session);
      render();
    });
  });

  const newDayBtn = document.getElementById('new-day-btn');
  newDayBtn.addEventListener('click', () => {
    session = createEmptySession();
    captureError = '';
    justCompletedId = null;
    saveSession(session);
    render();
  });
}

function render() {
  if (session.phase === 'capture') {
    renderCapture();
  } else if (session.phase === 'rank') {
    renderRank();
  } else {
    renderFocus();
  }
}

render();
