/* Fundamentos de los CEDEARs: cuentas de la SEC (fundamentos/datos.js) y precio en dólares de EE. UU.
   "Barata" y "cara" comparan a la empresa con su propia historia de 5 años. No es una recomendación. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Fundamentos = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  const div = (a, b) => a != null && b > 0 ? a / b : null;
  // Si parte de casi cero, el porcentaje no dice nada
  const variacion = (a, b) => a != null && b > 0 && a / b < 11 ? a / b - 1 : null;

  function calcular(e, vivo) {
    // Si el precio nuevo difiere demasiado del guardado puede haber un split: se usa el guardado
    const r0 = vivo > 0 && e.precio > 0 ? vivo / e.precio : null, enVivo = r0 != null && r0 > .6 && r0 < 1.7;
    const precio = enVivo ? vivo : e.precio ?? null, valor = precio && e.acciones ? precio * e.acciones : null;
    const pe = e.neto > 0 ? div(valor, e.neto) : null, ps = div(valor, e.ventas);
    const usaPe = pe != null && e.pe5 > 0, usaPs = !usaPe && !(e.neto > 0) && ps != null && e.ps5 > 0;
    const ratio = usaPe ? pe / e.pe5 : usaPs ? ps / e.ps5 : null;
    const r = {
      precio, enVivo, valor, pe, ps, ratio, base: usaPe ? 'ganancia' : usaPs ? 'ventas' : null,
      sello: ratio == null ? null : ratio < .8 ? 'barata' : ratio > 1.2 ? 'cara' : 'normal',
      crece: variacion(e.ventas, e.ventasAntes), creceNeto: e.neto > 0 ? variacion(e.neto, e.netoAntes) : null, margen: div(e.neto, e.ventas),
      neta: e.deuda != null && e.caja != null ? e.deuda - e.caja : null, avisos: []
    };
    r.aniosDeuda = r.neta > 0 && e.libre > 0 ? r.neta / e.libre : null;
    if (e.neto <= 0) r.avisos.push('Perdió plata en los últimos 12 meses.');
    else if (r.creceNeto != null && r.creceNeto < -.15) r.avisos.push('Su ganancia cayó más de 15% en un año. Puede parecer cara, o estar barata, por ese motivo.');
    else if (r.creceNeto > 1 && r.sello) r.avisos.push('Su ganancia más que se duplicó. Puede incluir algo extraordinario que la haga parecer barata.');
    if (e.neto > 0 && e.oper > 0 && e.neto > e.oper && !e.financiera) r.avisos.push('Buena parte de su ganancia no viene del negocio, sino de inversiones, impuestos u otros ingresos que quizás no se repitan. Puede parecer más barata de lo que está.');
    if (r.crece < -.05) r.avisos.push('Vende menos que hace un año.');
    if (e.libre < 0) r.avisos.push('Gasta más efectivo del que genera.');
    if (r.aniosDeuda > 5) r.avisos.push('Tardaría más de 5 años en pagar su deuda con el efectivo que genera.');
    return r;
  }

  let precios = {}, pedido = 0;
  async function traerPrecios() {
    if (Date.now() - pedido < 6e5) return false;
    pedido = Date.now(); const n = {};
    await Promise.all(['usa_stocks', 'usa_adrs'].map(async x => {
      try { const r = await fetch('https://data912.com/live/' + x, { referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000) }); if (r.ok) (await r.json()).forEach(y => { if (y.c > 0) n[y.symbol] = y.c; }); } catch (e) { }
    }));
    if (!Object.keys(n).length) { pedido = 0; return false; }
    precios = n; return true;
  }
  const datos = () => (typeof window !== 'undefined' && window.FUNDAMENTALES) || null;
  function de(t) { const e = datos()?.empresas[t]; return e ? { t, e, c: calcular(e, precios[e.us] ?? precios[e.us.replace('-', '.')]) } : null; }

  /* ---------- pantalla ---------- */
  const SELLO = { barata: 'Más barata que lo habitual', normal: 'En línea con lo habitual', cara: 'Más cara que lo habitual' }, CORTO = { barata: 'Barata', normal: 'Normal', cara: 'Cara' };
  const MOTIVO = { vieja: 'Las últimas cuentas disponibles tienen más de seis meses, así que compararlas con el precio de hoy sería engañoso.', extranjera: 'Presenta sus cuentas como empresa extranjera, y no se puede comparar bien su precio en EE. UU. con su ganancia por acción.', acciones: 'No informa la cantidad de acciones de una forma que se pueda usar.', control: 'Las cuentas no coinciden con la ganancia por acción que informa la empresa, así que no se muestra la comparación.' };
  const sello = (c, largo) => c.sello ? `<span class="sello ${c.sello}">${(largo ? SELLO : CORTO)[c.sello]}</span>` : '<span class="sello sin">Sin comparar</span>';

  function vista({ ui, num, pct, h, fecha, nombre, tuyos }) {
    const d = datos();
    if (!d) return '<section class="panel hoja"><h2>Fundamentos</h2><p>Todavía no están los datos de las empresas. Se generan en la computadora con <code>fundamentos/actualizar.py</code>.</p></section>';
    const veces = x => x == null ? '—' : num(x, x < 10 ? 1 : 0), nom = x => nombre(x.t) || x.e.nombre;
    const grande = (x, m) => { if (x == null) return 'Sin dato'; const a = Math.abs(x), [n, u] = a >= 1e9 ? [a / 1e9, 'mil M'] : [a / 1e6, 'M']; return `${x < 0 ? '−' : ''}${m === 'USD' ? 'USD' : h(m)} ${num(n, n < 100 ? 1 : 0)} ${u}`; };
    const todas = ui.fund === 'todas' || !tuyos.length, b = ui.busca.toLowerCase(), base = todas ? Object.keys(d.empresas) : tuyos;
    const l = base.map(de).filter(x => x && (x.t + ' ' + nom(x)).toLowerCase().includes(b)), falta = todas ? [] : tuyos.filter(t => !d.empresas[t]);
    const K = { barata: x => x.c.ratio, cara: x => x.c.ratio == null ? null : -x.c.ratio, crece: x => x.c.crece == null ? null : -x.c.crece, az: x => x.t }, k = K[ui.fundOrden] || K.barata;
    l.sort((x, y) => { const p = k(x), q = k(y); return p == null ? (q == null ? 0 : 1) : q == null ? -1 : p < q ? -1 : p > q ? 1 : 0; });
    const lim = todas ? ui.lim : Infinity;

    const frase = ({ e, c }) => c.base === 'ganancia' ? `Hoy se pagan <b>${veces(c.pe)} veces</b> lo que gana en un año. En los últimos 5 años lo habitual fue ${veces(e.pe5)}.`
      : c.base === 'ventas' ? `Como no tiene ganancias, se compara con sus ventas: hoy se pagan <b>${num(c.ps, 1)} veces</b> sus ventas de un año. Lo habitual fue ${num(e.ps5, 1)}.`
        : e.sinValor ? MOTIVO[e.sinValor] : c.pe != null ? `Hoy se pagan <b>${veces(c.pe)} veces</b> lo que gana en un año. No tiene historia suficiente para comparar.` : 'No hay datos suficientes para decir si está cara o barata.';
    const anios = e => { const m = Math.max(...e.anios.map(a => Math.abs(a[2]))); return e.anios.length < 2 ? '' : `<h3>Ganancia por año</h3>${e.anios.map(a => `<div class="bar"><span>${a[0].slice(0, 4)}</span><span></span><b class="${a[2] < 0 ? 'baja' : ''}">${grande(a[2], e.moneda)}</b><span class="pista"><i class="${a[2] < 0 ? 'neg' : ''}" style="width:${(Math.abs(a[2]) / m * 100).toFixed(1)}%"></i></span></div>`).join('')}`; };
    const det = x => { const { e, c } = x; return `<tr class="detalle" data-abierto="true"><td colspan="7"><div class="pliegue"><div><div class="ficha"><div><p>${sello(c, true)}</p><p>${frase(x)}</p>${c.avisos.map(a => `<p class="aviso">${a}</p>`).join('')}
      <dl><dt>Ventas en 12 meses</dt><dd>${grande(e.ventas, e.moneda)} ${pct(c.crece)}</dd><dt>Ganancia en 12 meses</dt><dd>${grande(e.neto, e.moneda)} ${pct(c.creceNeto)}</dd><dt>De cada 100 que vende, gana</dt><dd>${c.margen == null ? 'Sin dato' : num(c.margen * 100, 1)}</dd>
      ${e.financiera ? '' : `<dt>Efectivo libre generado</dt><dd>${grande(e.libre, e.moneda)}</dd><dt>Efectivo e inversiones cortas</dt><dd>${grande(e.caja, e.moneda)}</dd><dt>Deuda financiera</dt><dd>${grande(e.deuda, e.moneda)}</dd>`}
      ${c.precio && !e.sinValor ? `<dt>Precio de la acción en EE. UU.</dt><dd>USD ${num(c.precio, 2, 2)}</dd>` : ''}</dl><p class="sub">Balance al ${fecha(e.fin)}, presentado el ${fecha(e.publicado)}.${e.financiera ? ' Es una entidad financiera: su deuda y efectivo no se comparan con los de otras empresas.' : ''}</p></div><div>${anios(e)}</div></div></div></div></td></tr>`; };

    return `<section class="panel hoja"><h2>¿Está cara o barata?</h2><p class="sub">Compara lo que se paga hoy por cada empresa con lo que se pagó por ella en los últimos 5 años. Barata no quiere decir que convenga comprarla: mirá también si crece y si gana plata.</p>
      <div class="filtros"><input id="busca" type="search" placeholder="Buscar" aria-label="Buscar empresa" value="${h(ui.busca)}">${tuyos.length ? `<div class="chips" role="group" aria-label="Empresas"><button type="button" data-fund="tuyos" aria-pressed="${!todas}">Las tuyas</button><button type="button" data-fund="todas" aria-pressed="${todas}">Todas</button></div>` : ''}
      <select id="f-fund" aria-label="Orden">${[['barata', 'Más baratas primero'], ['cara', 'Más caras primero'], ['crece', 'Las que más crecen'], ['az', 'Por nombre']].map(([v, t]) => `<option value="${v}" ${v === (ui.fundOrden || 'barata') ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="tabla"><table><thead><tr><th>Empresa</th><th>Precio</th><th class="aux">Precio / ganancia</th><th class="aux">Lo habitual</th><th>Ventas<small>en un año</small></th><th class="aux">Ganancia<small>en un año</small></th><th class="aux">Margen</th></tr></thead><tbody>
      ${l.slice(0, lim).map(x => { const { e, c, t } = x, ab = ui.fundAbierto === t; return `<tr data-fund-fila="${h(t)}"><td><button type="button" class="activo" data-fund-abrir="${h(t)}" aria-expanded="${ab}">${h(t)}</button><small class="nom">${h(nom(x))}</small></td><td>${sello(c)}</td><td class="aux">${c.pe != null ? veces(c.pe) : e.neto <= 0 ? 'Pierde' : '—'}</td><td class="aux">${veces(e.pe5)}</td><td>${pct(c.crece)}</td><td class="aux">${pct(c.creceNeto)}</td><td class="aux">${c.margen == null ? '—' : num(c.margen * 100, 1) + '%'}</td></tr>${ab ? det(x) : ''}`; }).join('') || '<tr><td colspan="7">No hay empresas que coincidan.</td></tr>'}</tbody></table></div>
      ${l.length > lim ? '<div class="acciones"><button type="button" data-mas>Mostrar más</button></div>' : ''}
      ${falta.length ? `<p class="sub">Sin balances: ${h(falta.join(', '))}. Los ETF no son empresas, y de algunas extranjeras la SEC todavía no ofrece cuentas recientes en este formato.</p>` : ''}
      <p class="sub">"Barata" es al menos 20% menos que lo habitual y "Cara", al menos 20% más. Cuentas presentadas ante la SEC, reunidas el ${fecha(d.generado)}. Es información para analizar, no una recomendación.</p></section>`;
  }
  return { calcular, traerPrecios, de, vista, sello };
});
