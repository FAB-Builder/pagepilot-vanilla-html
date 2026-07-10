/* Webinar calendar widget — simplified vanilla JS month-view calendar.
   Replaces react-big-calendar; not a 1:1 UI port (month view only, per
   product decision), but a 1:1 port of the data-fetch logic and query
   contract (bracket-notation filter params — the API ignores percent-encoded
   brackets, so this must NOT use URLSearchParams). */

(function () {
  const API_BASE = `${AHD_API_HOST}/api/tenant/${DEMO_WORKSPACE_ID}`;

  function buildWebinarUrl(id) {
    return `https://webinar-fab-builder.web.app/?w=${id}&type=webinar`;
  }

  function monthRange(date) {
    const start = new Date(date.getFullYear(), date.getMonth(), 1);
    const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
    return { start, end };
  }

  async function fetchOccurrences(start, end) {
    // Literal bracket-notation query params — URLSearchParams percent-encodes
    // '[' and ']' and the server ignores the filter if encoded.
    const qs = `filter[startTime]=${start.toISOString()}&filter[endTime]=${end.toISOString()}`;
    const res = await fetch(`${API_BASE}/get-webinars-schedule?${qs}`);
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    const payload = await res.json();
    return payload && payload.occurrences ? payload.occurrences : [];
  }

  function dateKey(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function fmtTime(d) {
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }

  function fmtDayHeading(d) {
    return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  }

  function fmtRange(start, end) {
    const dateStr = start.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    return `${dateStr} at ${fmtTime(start)} – ${fmtTime(end)}`;
  }

  class WebinarCalendar {
    constructor(root) {
      this.root = root;
      this.current = new Date();
      this.eventsByDay = new Map();
      this.loading = false;
      this.error = null;
      this.render();
      this.load();
    }

    async load() {
      this.loading = true;
      this.error = null;
      this.renderGrid();
      try {
        const { start, end } = monthRange(this.current);
        const occurrences = await fetchOccurrences(start, end);
        this.eventsByDay = new Map();
        occurrences.forEach((item) => {
          const startDate = new Date(item.occurrenceStart);
          const endDate = item.occurrenceEnd ? new Date(item.occurrenceEnd) : new Date(startDate.getTime() + 3600000);
          const key = dateKey(startDate);
          if (!this.eventsByDay.has(key)) this.eventsByDay.set(key, []);
          this.eventsByDay.get(key).push({
            id: item._id || item.id,
            title: item.name || 'Webinar',
            start: startDate,
            end: endDate,
            url: buildWebinarUrl(item._id || item.id),
          });
        });
      } catch (err) {
        this.error = err.message || 'Could not load schedule';
      } finally {
        this.loading = false;
        this.renderGrid();
      }
    }

    render() {
      this.root.innerHTML = `
        <div class="pp-cal-header flex items-center justify-between mb-4">
          <div class="flex items-center gap-2">
            <button type="button" class="pp-cal-prev rounded-md border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700">Back</button>
            <button type="button" class="pp-cal-today rounded-md border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700">Today</button>
            <button type="button" class="pp-cal-next rounded-md border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700">Next</button>
          </div>
          <span class="pp-cal-label text-base font-bold text-ink dark:text-slate-100"></span>
        </div>
        <div class="pp-cal-grid-wrap relative">
          <div class="pp-cal-grid"></div>
        </div>
      `;
      this.root.querySelector('.pp-cal-prev').addEventListener('click', () => {
        this.current = new Date(this.current.getFullYear(), this.current.getMonth() - 1, 1);
        this.load();
      });
      this.root.querySelector('.pp-cal-next').addEventListener('click', () => {
        this.current = new Date(this.current.getFullYear(), this.current.getMonth() + 1, 1);
        this.load();
      });
      this.root.querySelector('.pp-cal-today').addEventListener('click', () => {
        this.current = new Date();
        this.load();
      });
    }

    renderGrid() {
      const label = this.root.querySelector('.pp-cal-label');
      label.textContent = this.current.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

      const gridWrap = this.root.querySelector('.pp-cal-grid-wrap');
      const grid = this.root.querySelector('.pp-cal-grid');

      if (this.error) {
        grid.innerHTML = `<p class="p-6 text-sm text-rose-600">${this.error}</p>`;
        return;
      }

      const year = this.current.getFullYear();
      const month = this.current.getMonth();
      const firstOfMonth = new Date(year, month, 1);
      const startOffset = firstOfMonth.getDay();
      const gridStart = new Date(year, month, 1 - startOffset);
      const today = new Date();

      const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      let html = weekdayLabels.map((w) => `<div class="pp-cal-weekday">${w}</div>`).join('');

      for (let i = 0; i < 42; i++) {
        const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
        const key = dateKey(cellDate);
        const isOutside = cellDate.getMonth() !== month;
        const isToday = dateKey(today) === key;
        const dayEvents = this.eventsByDay.get(key) || [];
        const visible = dayEvents.slice(0, 3);
        const overflow = dayEvents.length - visible.length;

        html += `
          <div class="pp-cal-day ${isOutside ? 'pp-cal-outside-month' : ''} ${isToday ? 'pp-cal-today' : ''}" data-day="${key}">
            <span class="pp-cal-day-number">${cellDate.getDate()}</span>
            ${visible.map((ev) => `<button type="button" class="pp-cal-event-chip" data-event="${ev.id}" title="${ev.title}">${fmtTime(ev.start)} – ${ev.title}</button>`).join('')}
            ${overflow > 0 ? `<button type="button" class="pp-cal-more-chip" data-more="${key}">+${overflow} more</button>` : ''}
          </div>
        `;
      }

      grid.innerHTML = html;

      if (this.loading) {
        let overlay = gridWrap.querySelector('.pp-cal-loading-overlay');
        if (!overlay) {
          overlay = document.createElement('div');
          overlay.className = 'pp-cal-loading-overlay';
          overlay.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.7);z-index:5';
          overlay.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#5550ff" stroke-width="2" stroke-linecap="round" class="chd-spin"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';
          gridWrap.appendChild(overlay);
        }
      } else {
        const overlay = gridWrap.querySelector('.pp-cal-loading-overlay');
        if (overlay) overlay.remove();
      }

      grid.querySelectorAll('[data-event]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          const dayKey = el.closest('[data-day]').getAttribute('data-day');
          const events = this.eventsByDay.get(dayKey) || [];
          const ev = events.find((x) => x.id === el.getAttribute('data-event'));
          this.openDialog(ev ? [ev] : []);
        });
      });
      grid.querySelectorAll('[data-more]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          const key = el.getAttribute('data-more');
          this.openDialog(this.eventsByDay.get(key) || [], key);
        });
      });
    }

    openDialog(events, dayKey) {
      if (!events.length) return;
      const overlay = document.createElement('div');
      overlay.className = 'pp-cal-dialog-overlay';
      overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });

      const dialog = document.createElement('div');
      dialog.className = 'pp-cal-dialog';

      let heading = '';
      if (dayKey) {
        const [y, m, d] = dayKey.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        heading = `<div class="px-6 pt-2"><p class="text-base font-bold text-slate-800 dark:text-slate-100">${fmtDayHeading(dt)}</p><p class="text-sm text-slate-400">${events.length} webinar${events.length !== 1 ? 's' : ''}</p></div>`;
      }

      dialog.innerHTML = `
        <div class="flex justify-end p-3">
          <button type="button" class="pp-cal-dialog-close flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700" aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="flex justify-center pb-6">
          <div class="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-50 shadow dark:bg-slate-700">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#5550ff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"/></svg>
          </div>
        </div>
        ${heading}
        <div class="px-6 pb-6 space-y-5">
          ${events.map((ev, i) => `
            <div class="${i > 0 ? 'border-t border-slate-100 dark:border-slate-700 pt-5' : ''}">
              <p class="text-base font-bold text-slate-800 dark:text-slate-100">${ev.title}</p>
              <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">${fmtRange(ev.start, ev.end)}</p>
              <div class="mt-3 flex items-center gap-2 overflow-hidden">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5550ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0"><path d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244"/></svg>
                <a href="${ev.url}" target="_blank" rel="noreferrer" class="truncate text-sm text-brand underline underline-offset-2 hover:text-brand-dark">${ev.url}</a>
              </div>
              <a href="${ev.url}" target="_blank" rel="noreferrer" class="mt-4 block w-full rounded-lg bg-brand py-2.5 text-center text-sm font-bold text-white hover:bg-brand-dark">Join webinar</a>
            </div>
          `).join('')}
        </div>
      `;

      overlay.appendChild(dialog);
      document.body.appendChild(overlay);
      dialog.querySelector('.pp-cal-dialog-close').addEventListener('click', () => overlay.remove());
    }
  }

  window.WebinarCalendar = WebinarCalendar;
})();
