/* Sincronización entre dispositivos. Compara lo local con lo último sincronizado y sube o baja solo las diferencias. */
(function (raiz) {
  const AUTO = ['data912', 'Binance', 'argentinadatos'];
  // JSON con las claves ordenadas: la base no conserva el orden original
  const canon = x => JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(c => [c, v[c]])) : v);

  function separar(D) {
    const f = {}; if (!D.movimientos.length) return f;
    D.movimientos.forEach(m => f['m:' + m.id] = m);
    for (const t in D.activos) f['a:' + t] = D.activos[t];
    for (const t in D.precios) if (!AUTO.includes(D.precios[t].fuente)) f['p:' + t] = D.precios[t];
    f['c:general'] = { cajaInicial: D.cajaInicial, comision: D.comision };
    return f;
  }
  function aplicar(D, cambios) {
    const movs = new Map(D.movimientos.map(m => [m.id, m])), d = { ...D, activos: { ...D.activos }, precios: { ...D.precios } };
    for (const { id, datos } of cambios) {
      const k = id.slice(2), donde = { m: movs, a: d.activos, p: d.precios }[id[0]];
      if (id === 'c:general') { if (datos) Object.assign(d, datos); }
      else if (id[0] === 'm') { if (datos) movs.set(k, datos); else movs.delete(k); }
      else if (id[0] === 'p' && !datos) { if (d.precios[k] && !AUTO.includes(d.precios[k].fuente)) delete d.precios[k]; }
      else if (donde) { if (datos) donde[k] = datos; else delete donde[k]; }
    }
    d.movimientos = [...movs.values()]; return d;
  }
  /* base: { id: texto canónico | null } de la última sincronización. Si algo cambió en los dos lados gana lo que se está
     guardando ahora, salvo la primera vez (gana la nube) o si acá se borró algo que en otro lado se editó. */
  function fusionar(D, base, filas) {
    const primera = !Object.keys(base).length, loc = separar(D), nueva = { ...base }, bajar = [], txt = {};
    for (const id in loc) txt[id] = canon(loc[id]);
    const cambio = id => (txt[id] ?? null) !== (base[id] ?? null);
    for (const { id, datos } of filas) {
      const r = datos == null ? null : canon(datos);
      if (r === (base[id] ?? null) && id in base) continue;
      nueva[id] = r; if (r === (txt[id] ?? null)) continue;
      if (primera || !cambio(id) || !(id in txt)) { bajar.push({ id, datos }); if (r == null) delete txt[id]; else txt[id] = r; }
    }
    const subir = [];
    if (Object.keys(txt).length) for (const id of new Set([...Object.keys(txt), ...Object.keys(nueva)])) if ((txt[id] ?? null) !== (nueva[id] ?? null)) subir.push({ id, datos: id in txt ? JSON.parse(txt[id]) : null });
    return { D: bajar.length ? aplicar(D, bajar) : D, base: nueva, subir, bajados: bajar.length };
  }

  if (typeof module !== 'undefined') { module.exports = { canon, separar, aplicar, fusionar }; return; }

  const CS = 'mis-inversiones-sesion', CB = 'mis-inversiones-nube', { url, clave } = raiz.NUBE || {};
  const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, escribir = (k, v) => v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k);
  class Fallo extends Error { constructor(tipo, m) { super(m); this.tipo = tipo; } }
  async function pedir(ruta, { token, ...o } = {}) {
    let r; const c = new AbortController(), t = setTimeout(() => c.abort(), 20000);
    try { r = await fetch(url + ruta, { ...o, signal: c.signal, headers: { apikey: clave, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...o.headers } }); if (r.ok) { const x = await r.text(); return x ? JSON.parse(x) : null; } }
    catch (e) { throw new Fallo('red', 'Sin conexión con la nube'); } finally { clearTimeout(t); }
    const e = await r.json().catch(() => ({}));
    if (e.error_code === 'invalid_credentials') throw new Fallo('clave', 'El mail o la contraseña no coinciden.');
    if (e.error_code === 'email_not_confirmed') throw new Fallo('clave', 'Falta confirmar el mail de este usuario en Supabase.');
    if (r.status === 429) throw new Fallo('red', 'Demasiados intentos. Esperá unos minutos.');
    throw new Fallo(r.status === 401 || r.status === 403 || /refresh_token|session/.test(e.error_code || '') ? 'sesion' : 'red', `La nube respondió con un error (${r.status}).`);
  }
  const guardarSesion = s => { const v = { token: s.access_token, renovar: s.refresh_token, vence: Date.now() + s.expires_in * 1000, mail: s.user.email, id: s.user.id }; escribir(CS, v); return v; };
  async function sesion() {
    let s = leer(CS); if (!s) throw new Fallo('sesion', 'Iniciá sesión.'); if (s.vence - Date.now() > 60000) return s;
    try { return guardarSesion(await pedir('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.renovar }) })); }
    catch (e) { if (e.tipo === 'sesion') { escribir(CS, null); throw new Fallo('sesion', 'La sesión venció. Volvé a entrar.'); } throw e; }
  }
  const N = raiz.Nube = {
    lista: !!(url && clave), estado: '', error: '', ultima: null, enCurso: false, repetir: false, reloj: 0,
    usuario: () => leer(CS)?.mail || '',
    async entrar(mail, pass) {
      const s = guardarSesion(await pedir('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: mail, password: pass }) }));
      if (leer(CB)?.usuario !== s.id) escribir(CB, null);
    },
    // Cambios de este dispositivo que todavía no llegaron a la nube
    pendientes: () => fusionar(N.datos(), leer(CB)?.base || {}, []).subir.length,
    async salir() { const s = leer(CS); escribir(CS, null); escribir(CB, null); N.ultima = null; N.error = ''; if (s) await pedir('/auth/v1/logout?scope=local', { method: 'POST', token: s.token }).catch(() => { }); },
    // Si se perdieron los datos locales, olvidar la base evita que eso se lea como "borré todo"
    olvidar() { escribir(CB, null); },
    pronto() { if (N.lista && N.usuario()) { clearTimeout(N.reloj); N.reloj = setTimeout(N.sincronizar, 1200); } },
    async sincronizar() {
      if (!N.lista || !N.usuario()) return; if (N.enCurso) { N.repetir = true; return; }
      N.enCurso = true; N.avisar();
      const tarea = async () => {
        const s = await sesion(), g = leer(CB), b = g?.usuario === s.id ? g : { usuario: s.id, base: {}, hasta: null }, filas = [];
        // Se retrocede unos minutos por si otro dispositivo estaba guardando en ese momento
        const desde = b.hasta ? '&actualizado=gt.' + encodeURIComponent(new Date(Date.parse(b.hasta) - 300000).toISOString()) : '';
        for (let n = 0; ; n += 500) { const p = await pedir(`/rest/v1/registros?select=id,datos,actualizado&order=id&limit=500&offset=${n}${desde}`, { token: s.token }); filas.push(...p); if (p.length < 500) break; }
        if (leer(CS)?.id !== s.id) return;
        const r = fusionar(N.datos(), b.base, filas); let hasta = filas.reduce((m, f) => f.actualizado > (m || '') ? f.actualizado : m, b.hasta);
        if (r.bajados && !N.recibir(r.D)) throw new Fallo('red', 'No hay espacio para guardar en este navegador.');
        escribir(CB, { usuario: s.id, base: r.base, hasta });
        for (let i = 0; i < r.subir.length; i += 300) {
          const l = r.subir.slice(i, i + 300);
          await pedir('/rest/v1/registros?on_conflict=usuario,id', { method: 'POST', token: s.token, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(l) });
          if (leer(CS)?.id !== s.id) return;
          l.forEach(f => r.base[f.id] = f.datos == null ? null : canon(f.datos)); escribir(CB, { usuario: s.id, base: r.base, hasta });
        }
        N.ultima = new Date(); N.error = '';
      };
      try { await (navigator.locks ? navigator.locks.request('mis-inversiones-nube', tarea) : tarea()); }
      catch (e) { N.error = e instanceof Fallo ? e.message : 'No se pudo sincronizar.'; if (!(e instanceof Fallo)) console.error(e); }
      finally { N.enCurso = false; N.avisar(); if (N.repetir) { N.repetir = false; N.pronto(); } }
    }
  };
})(typeof window === 'undefined' ? globalThis : window);
