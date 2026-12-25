import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { uid, parse, addDays, today, weekStart, iso, load, dates, clash } from './data';
import './styles.css';

const fmt = (s, o) => parse(s).toLocaleDateString('en-GB', o);
const form = e => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].join('-');

function Auth({ onLogin }) {
  const [isNew, setNew] = useState(true), [err, setErr] = useState('');
  async function submit(e) {
    const { email, password } = form(e), key = email.trim().toLowerCase();
    const users = load('tp-users', {}), h = await hash(key + password);
    if (isNew && users[key]) return setErr('That email already has an account. Log in instead.');
    if (!isNew && users[key] !== h) return setErr('Email or password is wrong.');
    localStorage.setItem('tp-users', JSON.stringify({ ...users, [key]: h }));
    onLogin(key);
  }
  return <main className="auth">
    <h1>Tutor Planner</h1>
    <form onSubmit={submit}>
      <label>Email<input name="email" type="email" required /></label>
      <label>Password<input name="password" type="password" minLength="8" required /></label>
      {err && <p role="alert">{err}</p>}
      <button>{isNew ? 'Create account' : 'Log in'}</button>
    </form>
    <button className="link" onClick={() => { setNew(!isNew); setErr(''); }}>{isNew ? 'I already have an account' : 'Create a new account'}</button>
  </main>;
}

function Planner({ user, logout }) {
  const key = 'tp-data-' + user;
  const [db, setDb] = useState(() => load(key, { students: [], lessons: [], currency: 'EUR' }));
  const [tab, setTab] = useState('Today');
  const [open, setOpen] = useState(null); // lesson being added or edited
  useEffect(() => localStorage.setItem(key, JSON.stringify(db)), [db]);
  const names = ids => ids.map(i => db.students.find(s => s.id === i)?.name).join(', ');
  const money = n => `${n.toFixed(2)} ${db.currency}`;
  const sorted = [...db.lessons].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const List = ({ items }) => items.length ? <ul className="lessons">{items.map(l =>
    <li key={l.id}><button className={l.status} onClick={() => setOpen(l)}>
      <b>{l.time}</b><span>{names(l.students)}<small>{fmt(l.date, { weekday: 'short', day: 'numeric', month: 'short' })}, {l.duration} min, {money(l.price)}</small></span><em>{l.status}</em>
    </button></li>)}</ul> : <p className="empty">No lessons here.</p>;

  return <>
    <header>
      <strong>Tutor Planner</strong>
      <nav>{['Today', 'Calendar', 'Students', 'Income'].map(t => <button key={t} aria-current={tab === t} onClick={() => setTab(t)}>{t}</button>)}</nav>
      <button className="link" onClick={logout}>Log out</button>
    </header>
    <main>
      <div className="title"><h1>{tab}</h1><button onClick={() => setOpen({})}>Add a lesson</button></div>
      {tab === 'Today' && <List items={sorted.filter(l => l.date === today())} />}
      {tab === 'Calendar' && <Calendar lessons={sorted} List={List} names={names} open={setOpen} />}
      {tab === 'Students' && <Students db={db} setDb={setDb} lessons={sorted} List={List} />}
      {tab === 'Income' && <Income db={db} setDb={setDb} lessons={sorted} money={money} List={List} />}
    </main>
    {open && <Lesson lesson={open} db={db} setDb={setDb} close={() => setOpen(null)} names={names} />}
  </>;
}

function Lesson({ lesson, db, setDb, close, names }) {
  const isNew = !lesson.id;
  const [err, setErr] = useState('');
  function save(e) {
    const f = form(e), days = new FormData(e.target).getAll('day').map(Number);
    const students = [...db.students];
    const ids = [...new Set(f.students.split(',').map(n => n.trim()).filter(Boolean).map(n => {
      let s = students.find(x => x.name.toLowerCase() === n.toLowerCase());
      if (!s) students.push(s = { id: uid(), name: n });
      return s.id;
    }))];
    if (!ids.length) return setErr('Enter at least one student.');
    if (f.end && f.end < f.date) return setErr('The end date is before the start date.');
    const base = { time: f.time, duration: +f.duration, price: +f.price, students: ids };
    let lessons;
    if (isNew) {
      const series = days.length ? uid() : null;
      const added = dates(f.date, days, f.end).map(date => ({ ...base, id: uid(), date, series, status: 'scheduled', history: [] }));
      if (!added.length) return setErr('No selected weekday falls in that date range.');
      const bad = added.find(a => db.lessons.some(b => clash(a, b)));
      if (bad) return setErr(`Overlaps another lesson on ${bad.date}.`);
      lessons = [...db.lessons, ...added];
    } else {
      const next = { ...lesson, ...base, date: f.date };
      const moved = next.date !== lesson.date || next.time !== lesson.time;
      if (moved) next.history = [...lesson.history, `Moved from ${lesson.date} ${lesson.time}`];
      const future = f.scope === 'future';
      const changed = db.lessons.map(l => l.id === lesson.id ? next :
        future && l.series === lesson.series && l.date > lesson.date && l.status === 'scheduled' ? { ...l, ...base } : l);
      if (next.status === 'scheduled' && changed.some(b => clash(next, b))) return setErr('That time overlaps another lesson.');
      lessons = changed;
    }
    setDb({ ...db, students, lessons });
    close();
  }
  const setStatus = status => {
    if (status !== 'completed' && status !== 'scheduled' && !confirm(`Mark this lesson as ${status}?`)) return;
    if (status === 'scheduled' && db.lessons.some(b => clash({ ...lesson, status }, b))) return setErr('That time is now taken.');
    setDb({ ...db, lessons: db.lessons.map(l => l.id === lesson.id ? { ...l, status, history: [...l.history, `${today()}: ${l.status} to ${status}`] } : l) });
    close();
  };
  return <div className="overlay"><section role="dialog" aria-modal="true">
    <h2>{isNew ? 'Add a lesson' : 'Edit or reschedule'}</h2>
    <form onSubmit={save}>
      <label>Students (separate names with commas)<input name="students" list="names" required defaultValue={isNew ? '' : names(lesson.students)} /></label>
      <datalist id="names">{db.students.map(s => <option key={s.id} value={s.name} />)}</datalist>
      <div className="row">
        <label>Date<input name="date" type="date" required defaultValue={lesson.date || today()} /></label>
        <label>Start<input name="time" type="time" required defaultValue={lesson.time || '16:00'} /></label>
        <label>Minutes<input name="duration" type="number" min="5" max="480" required defaultValue={lesson.duration || 60} /></label>
        <label>Price per lesson<input name="price" type="number" min="0" step="0.01" required defaultValue={lesson.price ?? ''} /></label>
      </div>
      {isNew && <>
        <fieldset><legend>Repeat weekly on</legend>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d, i) =>
          <label key={d} className="check"><input type="checkbox" name="day" value={(i+1)%7} />{d}</label>)}</fieldset>
        <label>Repeat until (blank means 26 weeks)<input name="end" type="date" /></label>
      </>}
      {lesson.series && <label>Apply to<select name="scope"><option value="one">This lesson only</option><option value="future">This and later lessons (time, price, students)</option></select></label>}
      {err && <p role="alert">{err}</p>}
      <div className="actions"><button>Save lesson</button><button type="button" className="link" onClick={close}>Close</button></div>
    </form>
    {!isNew && <>
      <div className="actions">{['completed','cancelled','skipped','scheduled'].filter(s => s !== lesson.status).map(s =>
        <button key={s} className="alt" onClick={() => setStatus(s)}>{{ completed: 'Complete', cancelled: 'Cancel lesson', skipped: 'Skip', scheduled: 'Restore' }[s]}</button>)}</div>
      {lesson.history.map((h, i) => <small key={i}>{h}</small>)}
    </>}
  </section></div>;
}

function Calendar({ lessons, List, names, open }) {
  const [view, setView] = useState('Week'), [day, setDay] = useState(today());
  const step = n => {
    if (view !== 'Month') return setDay(addDays(day, n * (view === 'Week' ? 7 : 1)));
    const d = parse(day); d.setDate(1); d.setMonth(d.getMonth() + n); setDay(iso(d));
  };
  const start = weekStart(view === 'Month' ? day.slice(0, 8) + '01' : day);
  const cells = Array.from({ length: view === 'Week' ? 7 : 42 }, (_, i) => addDays(start, i));
  return <>
    <div className="actions">
      {['Day','Week','Month'].map(v => <button key={v} className="alt" aria-current={view === v} onClick={() => setView(v)}>{v}</button>)}
      <button className="alt" onClick={() => step(-1)}>Previous</button><button className="alt" onClick={() => setDay(today())}>Today</button><button className="alt" onClick={() => step(1)}>Next</button>
    </div>
    <h2>{fmt(day, view === 'Month' ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long', year: 'numeric' })}</h2>
    {view === 'Day' ? <List items={lessons.filter(l => l.date === day)} /> :
      <div className="scroll"><div className="grid">{cells.map(c =>
        <div key={c} className={view === 'Month' && c.slice(0,7) !== day.slice(0,7) ? 'dim' : ''}>
          <button className="link" onClick={() => { setDay(c); setView('Day'); }}>{fmt(c, { weekday: 'short', day: 'numeric' })}</button>
          {lessons.filter(l => l.date === c).map(l => <button key={l.id} className={'chip ' + l.status} onClick={() => open(l)}>{l.time} {names(l.students)}</button>)}
        </div>)}</div></div>}
  </>;
}

function Students({ db, setDb, lessons, List }) {
  const [q, setQ] = useState(''), [id, setId] = useState(null);
  const s = db.students.find(x => x.id === id);
  function save(e) {
    const f = form(e), name = f.name.trim();
    if (!name || db.students.some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return alert('Use a unique, non-empty name.');
    setDb({ ...db, students: db.students.map(x => x.id === id ? { ...x, ...f, name } : x) });
    alert('Profile saved');
  }
  function remove() {
    if (!confirm('Delete this student and remove them from all lessons?')) return;
    setDb({ ...db, students: db.students.filter(x => x.id !== id), lessons: db.lessons.map(l => ({ ...l, students: l.students.filter(i => i !== id) })).filter(l => l.students.length) });
    setId(null);
  }
  if (s) return <>
    <button className="link" onClick={() => setId(null)}>Back to all students</button>
    <form key={id} onSubmit={save}>
      {[['name','Name'],['contact','Contact'],['age','Age'],['materials','Learning materials'],['notes','Notes']].map(([k, label]) =>
        <label key={k}>{label}<input name={k} defaultValue={s[k] || ''} /></label>)}
      <div className="actions"><button>Save profile</button><button type="button" className="alt" onClick={remove}>Delete student</button></div>
    </form>
    <h2>Lesson history</h2><List items={lessons.filter(l => l.students.includes(id))} />
  </>;
  return <>
    <label>Search students<input value={q} onChange={e => setQ(e.target.value)} /></label>
    {db.students.filter(x => x.name.toLowerCase().includes(q.toLowerCase())).map(x => <button key={x.id} className="student" onClick={() => setId(x.id)}>{x.name}</button>)}
    {!db.students.length && <p className="empty">Add a lesson to create your first student.</p>}
  </>;
}

function Income({ db, setDb, lessons, money, List }) {
  const [from, setFrom] = useState(today().slice(0, 8) + '01');
  const [to, setTo] = useState(() => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)); });
  const range = lessons.filter(l => l.date >= from && l.date <= to);
  const by = s => range.filter(l => l.status === s);
  function exportData() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }));
    a.download = 'tutor-planner.json'; a.click();
  }
  return <>
    <div className="row">
      <label>From<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label>
      <label>To<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label>
      <label>Currency<select value={db.currency} onChange={e => setDb({ ...db, currency: e.target.value })}>{['EUR','SEK','USD','GBP'].map(c => <option key={c}>{c}</option>)}</select></label>
    </div>
    <dl>{[['completed','Earned'],['scheduled','Still scheduled'],['cancelled','Cancelled value'],['skipped','Skipped value']].map(([s, label]) =>
      <div key={s}><dt>{label} ({by(s).length})</dt><dd>{money(by(s).reduce((n, l) => n + l.price, 0))}</dd></div>)}</dl>
    <h2>Cancelled and skipped</h2><List items={[...by('cancelled'), ...by('skipped')]} />
    <button className="alt" onClick={exportData}>Export my data</button>
  </>;
}

function App() {
  const [user, setUser] = useState(() => load('tp-session', null));
  const login = u => { localStorage.setItem('tp-session', JSON.stringify(u)); setUser(u); };
  return user ? <Planner key={user} user={user} logout={() => login(null)} /> : <Auth onLogin={login} />;
}
createRoot(document.getElementById('root')).render(<App />);
