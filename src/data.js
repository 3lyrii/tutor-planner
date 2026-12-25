export const uid = () => Math.random().toString(36).slice(2, 10);
export const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export const parse = s => new Date(s + 'T12:00'); // noon avoids daylight-saving shifts
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate()+n); return iso(d); };
export const today = () => iso(new Date());
export const weekStart = s => addDays(s, -((parse(s).getDay()+6)%7));
export const load = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f; } catch { return f; } };

// Dates for a new lesson. Without an end date, a series covers 26 weeks.
export function dates(start, days, end) {
  if (!days.length) return [start];
  const last = end || addDays(start, 181), out = [];
  for (let d = start; d <= last; d = addDays(d, 1))
    if (days.includes(parse(d).getDay())) out.push(d);
  return out;
}
const mins = t => +t.slice(0,2)*60 + +t.slice(3);
export const clash = (a, b) => a.id !== b.id && a.date === b.date && a.status !== 'cancelled' && a.status !== 'skipped' &&
  mins(a.time) < mins(b.time)+b.duration && mins(b.time) < mins(a.time)+a.duration;
