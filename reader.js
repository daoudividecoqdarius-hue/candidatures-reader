// Page de lecture (miroir Supabase). Aucune donnée dans le code : tout vient de Supabase après connexion par magic link.
import { sbClient } from './supabase-lite.js';
import cfg from './config.js';

const app = document.getElementById('app');
const h = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) { if (v == null || v === false) continue; if (n.startsWith('on')) e.addEventListener(n.slice(2), v); else if (n === 'class') e.className = v; else e.setAttribute(n, v); } for (const c of k.flat(Infinity)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c)); return e; };
const sb = sbClient({ url: cfg.url, anonKey: cfg.anonKey, email: '', storageKey: 'reader-session' });
const CACHE = 'reader-snapshot';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const days = date => { const [y, m, d] = date.split('-').map(Number), [a, b, c] = today().split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(a, b - 1, c)) / 864e5); };
const fmt = s => s ? new Date(s + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
const cd = (date, done) => !date ? h('span', { class: 'badge cd' }, 'Sans date') : done ? h('span', { class: 'badge cd gr' }, 'Fait') : (n => h('span', { class: 'badge cd ' + (n < 7 ? 'red' : n < 30 ? 'or' : 'gr') }, n < 0 ? `Retard ${-n} j` : n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : `J-${n}`))(days(date));
const box = done => h('span', { 'aria-hidden': 'true' }, done ? '☑' : '☐');

function loginScreen(msg, codeStep) {
  const inp = (id, type, ph, ac, val = '') => h('input', { id, type, autocomplete: ac, placeholder: ph, value: val, style: 'width:100%;box-sizing:border-box;margin-bottom:10px;padding:10px' });
  const mailVal = () => document.getElementById('mail').value.trim();
  const client = mail => sbClient({ url: cfg.url, anonKey: cfg.anonKey, email: mail, storageKey: 'reader-session' });
  app.replaceChildren(h('div', { class: 'card', style: 'max-width:380px;margin:12vh auto' }, h('h1', {}, '🎓 Candidatures master'),
    h('p', { class: 'muted small' }, 'Lecture seule. Connecte-toi avec ton e-mail et ton mot de passe, ou reçois un lien de connexion.'),
    inp('mail', 'email', 'ton adresse e-mail', 'username', localStorage.getItem('reader-email') || ''),
    inp('pwd', 'password', 'mot de passe', 'current-password'),
    h('button', { class: 'primary', style: 'width:100%;margin-bottom:10px', onclick: async e => { const mail = mailVal(), pw = document.getElementById('pwd').value; if (!mail || !pw) return loginScreen('Entre ton e-mail et ton mot de passe.'); e.target.disabled = true; localStorage.setItem('reader-email', mail); try { await client(mail).signInPassword(mail, pw); location.reload(); } catch (x) { loginScreen(x.message.includes('400') ? 'E-mail ou mot de passe incorrect.' : x.message); } } }, 'Se connecter'),
    codeStep ? h('div', {}, inp('code', 'text', 'code reçu par e-mail', 'one-time-code'), h('button', { class: 'primary', style: 'width:100%;margin-bottom:10px', onclick: async e => { const mail = mailVal(), c = document.getElementById('code').value.replace(/\s/g, ''); if (!mail || !c) return loginScreen('Entre ton e-mail et le code.', true); e.target.disabled = true; try { await client(mail).verifyCode(mail, c); location.reload(); } catch (x) { loginScreen('Code incorrect ou expiré. Demande-en un nouveau.', true); } } }, 'Valider le code')) : null,
    h('button', { style: 'width:100%;margin-bottom:10px', onclick: async e => { const mail = mailVal(); if (!mail) return loginScreen('Entre ton e-mail.'); e.target.disabled = true; localStorage.setItem('reader-email', mail); try { await client(mail).sendLink(location.origin + location.pathname); loginScreen('Code envoyé : saisis-le ci-dessus (le lien dans le mail marche aussi, sur cet appareil).', true); } catch (x) { loginScreen(x.message); } } }, 'Recevoir un code par e-mail'),
    h('button', { style: 'display:none', onclick: async e => { const mail = mailVal(); if (!mail) return loginScreen('Entre ton e-mail.'); e.target.disabled = true; localStorage.setItem('reader-email', mail); try { await client(mail).sendLink(location.origin + location.pathname); loginScreen('Lien envoyé : ouvre-le depuis ta boîte mail, sur cet appareil.'); } catch (x) { loginScreen(x.message); } } }, 'Recevoir un lien de connexion'),
    msg ? h('p', { class: 'small' }, msg) : null));
}

function render(snap, at, fromCache) {
  const events = [];
  for (const p of snap.programmes) for (const d of p.deadlines) if (!d.done && !['Écarté', 'Refusé'].includes(p.status)) events.push({ date: d.date, label: `${p.school} : ${d.label}`, unv: d.unverified });
  for (const t of snap.tasks) if (t.due_date && !t.done) events.push({ date: t.due_date, label: '✅ ' + t.title });
  events.sort((a, b) => a.date.localeCompare(b.date));
  const active = snap.programmes.filter(p => !['Écarté', 'Refusé'].includes(p.status));
  const tot = active.reduce((a, p) => ({ d: a.d + p.progress.done, t: a.t + p.progress.total }), { d: 0, t: 0 });
  app.replaceChildren(
    h('div', { class: 'row spread' }, h('h1', {}, '🎓 Candidatures master'), h('div', { class: 'row' }, h('button', { onclick: () => location.reload() }, '↻'), h('button', { onclick: () => { sb.logout(); localStorage.removeItem(CACHE); loginScreen(); } }, 'Quitter'))),
    fromCache ? h('div', { class: 'banner' }, '📴 Hors connexion : copie du ', new Date(at).toLocaleString('fr-FR'), '.') : h('p', { class: 'muted small' }, 'Mis à jour le ', new Date(at).toLocaleString('fr-FR'), ' (lecture seule)'),
    h('div', { class: 'card' }, h('b', {}, `Documents prêts : ${tot.t ? Math.round(100 * tot.d / tot.t) : 0} %`, ` (${tot.d}/${tot.t})`), h('div', { class: 'bar' }, h('i', { style: `width:${tot.t ? Math.round(100 * tot.d / tot.t) : 0}%` }))),
    h('h2', {}, 'Prochaines échéances'), h('div', { class: 'card' }, h('ul', {}, events.slice(0, 15).map(e => h('li', {}, cd(e.date), h('div', { class: 't' }, e.label, ' ', e.unv ? h('span', { class: 'badge warn' }, 'à confirmer') : null, h('div', { class: 'small muted' }, fmt(e.date))))))),
    h('h2', {}, 'Programmes'),
    ...active.sort((a, b) => a.priority - b.priority).map(p => h('details', { class: 'card' },
      h('summary', {}, h('div', { class: 'row spread' }, h('div', {}, h('b', {}, p.school), h('div', { class: 'small muted' }, p.name)), h('div', { class: 'row' }, h('span', { class: 'badge' }, p.status), h('span', { class: 'small' }, p.progress.pct + ' %')))),
      h('p', { class: 'small muted' }, [p.city, p.country, p.language, p.duration, p.fees].filter(Boolean).join(' · ')), p.conditions ? h('p', { class: 'small' }, p.conditions) : null,
      p.url ? h('p', { class: 'small' }, h('a', { href: p.url, rel: 'noopener noreferrer', target: '_blank' }, 'Site officiel ↗')) : null,
      h('ul', {}, p.deadlines.map(d => h('li', { class: d.done ? 'done' : '' }, cd(d.date, d.done), h('div', { class: 't' }, d.label, d.time ? ` (${d.time}${d.timezone ? ', ' + d.timezone : ''})` : '', ' ', d.unverified ? h('span', { class: 'badge warn' }, 'à confirmer') : null, h('div', { class: 'small muted' }, fmt(d.date)))))),
      h('ul', {}, p.checklist.map(c => h('li', { class: c.done ? 'done' : '' }, box(c.done), h('div', { class: 't' }, c.name, c.note ? h('div', { class: 'small muted' }, c.note) : null)))))),
    h('h2', {}, 'Tâches'), h('div', { class: 'card' }, h('ul', {}, snap.tasks.filter(t => !t.done).map(t => h('li', {}, cd(t.due_date), h('div', { class: 't' }, t.title, h('div', { class: 'small muted' }, fmt(t.due_date))))))),
    h('h2', {}, 'Recommandations'), h('div', { class: 'card' }, h('ul', {}, snap.recommenders.map(r => h('li', {}, h('span', { class: 'badge ' + (r.received_on ? 'gr' : r.requested_on ? 'or' : '') }, r.received_on ? 'Reçue' : r.requested_on ? 'Demandée' : 'À demander'), h('div', { class: 't' }, r.name, h('div', { class: 'small muted' }, r.role)))))));
}

async function main() {
  if (sb.consumeRedirect()) history.replaceState(null, '', location.pathname);
  if (!sb.hasSession()) return loginScreen();
  try {
    const row = await sb.getSnapshot();
    if (!row) return app.replaceChildren(h('div', { class: 'card' }, 'Aucune donnée envoyée pour l\'instant : lance l\'envoi depuis l\'appli sur ton PC.'));
    localStorage.setItem(CACHE, JSON.stringify(row));
    render(row.data, row.updated_at, false);
  } catch (e) {
    const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
    if (c && !sb.hasSession()) return loginScreen(e.message);
    if (c) return render(c.data, c.updated_at, true);
    sb.hasSession() ? app.replaceChildren(h('div', { class: 'card' }, e.message)) : loginScreen(e.message);
  }
}
main();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
