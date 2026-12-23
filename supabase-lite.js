// Mini-client Supabase (sans dépendance, sans clé secrète) : magic link + lecture/écriture de l'instantané "mirror".
// Partagé par l'appli locale (envoi) et la page de lecture (reader/). N'utilise QUE l'URL et la clé publique « anon ».
export function sbClient({ url, anonKey, email, storage = globalThis.localStorage, storageKey = 'sb-session', fetchFn = (...a) => fetch(...a) }) {
  const base = url.replace(/\/+$/, '');
  const hdr = extra => ({ apikey: anonKey, ...extra });
  const load = () => { try { return JSON.parse(storage.getItem(storageKey)); } catch { return null; } };
  const save = s => storage.setItem(storageKey, JSON.stringify(s));
  const fail = async (r, what) => { let m = ''; try { m = (await r.json()).msg || ''; } catch {} throw new Error(`${what} : erreur ${r.status}${m ? ' (' + m + ')' : ''}`); };

  return {
    // À appeler au démarrage : récupère la session quand on revient du lien magique (#access_token=…). Renvoie true si connecté par ce biais.
    consumeRedirect(hash = globalThis.location?.hash || '') {
      const p = new URLSearchParams(hash.replace(/^#\/?/, ''));
      if (!p.get('access_token') || !p.get('refresh_token')) return false;
      save({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_at: Date.now() + (Number(p.get('expires_in')) || 3600) * 1000 });
      return true;
    },
    hasSession: () => !!load(),
    logout: () => storage.removeItem(storageKey),
    async sendLink(redirectTo) {
      const r = await fetchFn(`${base}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`, { method: 'POST', headers: hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify({ email, create_user: false }) });
      if (!r.ok) await fail(r, "Envoi du lien");
    },
    async signInPassword(mail, password) {
      const r = await fetchFn(`${base}/auth/v1/token?grant_type=password`, { method: 'POST', headers: hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify({ email: mail, password }) });
      if (!r.ok) await fail(r, 'Connexion');
      const j = await r.json();
      save({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 });
    },
    async verifyCode(mail, token) {
      const r = await fetchFn(`${base}/auth/v1/verify`, { method: 'POST', headers: hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify({ type: 'email', email: mail, token }) });
      if (!r.ok) await fail(r, 'Code');
      const j = await r.json();
      save({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 });
    },
    async token() {
      let s = load(); if (!s) throw new Error('Non connecté à Supabase.');
      if (s.expires_at - Date.now() > 60_000) return s.access_token;
      const r = await fetchFn(`${base}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: hdr({ 'Content-Type': 'application/json' }), body: JSON.stringify({ refresh_token: s.refresh_token }) });
      if (!r.ok) { storage.removeItem(storageKey); throw new Error('Session expirée : demande un nouveau lien.'); }
      const j = await r.json();
      s = { access_token: j.access_token, refresh_token: j.refresh_token || s.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000 };
      save(s); return s.access_token;
    },
    async getSnapshot() {
      const r = await fetchFn(`${base}/rest/v1/mirror?id=eq.main&select=data,updated_at`, { headers: hdr({ Authorization: 'Bearer ' + await this.token() }) });
      if (!r.ok) await fail(r, 'Lecture');
      return (await r.json())[0] || null;
    },
    async putSnapshot(data) {
      const r = await fetchFn(`${base}/rest/v1/mirror?on_conflict=id`, { method: 'POST',
        headers: hdr({ Authorization: 'Bearer ' + await this.token(), 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify([{ id: 'main', data, updated_at: new Date().toISOString() }]) });
      if (!r.ok) await fail(r, 'Envoi');
    },
  };
}
