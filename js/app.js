(function () {
  const CLAVE = 'mis-inversiones-v1', $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const vacio = () => ({ version: 1, comision: 0.00665, cajaInicial: { ARS: 0, USD: 0, CCL: 0 }, activos: {}, precios: {}, cclActual: { valor: 0 }, ccl: {}, movimientos: [] });
  let D, R, P, ui = { moneda: 'ARS', vista: 'resumen', orden: 'valor', dir: -1, clase: '', busca: '', tipo: '', lim: 100, anio: '', sim: null };
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(D)); return true; } catch (e) { alert('No se pudo guardar en este navegador: exportá una copia desde "Datos".'); return false; } };
  const cargar = () => {
    let g; try { g = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { return null; }
    const n = window.DATOS_INICIALES; if (!g || !n || (g.revision || 1) >= (n.revision || 1)) return g;
    // Importación más nueva: se conserva lo cargado a mano y se guarda una copia de lo anterior
    try { localStorage.setItem(CLAVE + '-anterior', JSON.stringify(g)); } catch (e) { return g; }
    const d = structuredClone(n); d.movimientos.push(...g.movimientos.filter(m => m.id.startsWith('u')));
    d.activos = { ...g.activos, ...d.activos }; for (const t in g.precios) if (!d.precios[t] || g.precios[t].fuente === 'manual') d.precios[t] = g.precios[t];
    try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch (e) { } return d;
  };

  const num = (x, d = 2, min = 0) => x == null || !isFinite(x) ? '—' : x.toLocaleString('es-AR', { minimumFractionDigits: min, maximumFractionDigits: d });
  const plata = (x, m = ui.moneda, d) => x == null ? '—' : (x < 0 ? '−' : '') + (m === 'ARS' ? '$ ' : m === 'CCL' ? 'USD cable ' : 'USD ') + num(Math.abs(x), d ?? (m === 'ARS' ? 0 : 2), d ?? (m === 'ARS' ? 0 : 2));
  const cant = (x, clase) => num(x, clase === 'Cripto' ? 8 : 2);
  const signo = x => x == null ? '' : x > 0 ? 'sube' : x < 0 ? 'baja' : '';
  const gan = (x, m, d) => x == null ? '—' : `<span class="${signo(x)}">${x > 0 ? '+' : ''}${plata(x, m, d)}</span>`;
  const pct = x => x == null ? '—' : `<span class="${signo(x)}">${x > 0 ? '+' : ''}${num(x * 100, 1, 1).replace('-', '−')}%</span>`;
  const fecha = f => f.split('-').reverse().join('/');
  const hoy = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const est = '<span class="est" title="Incluye un saldo inicial cuyo dólar de compra es estimado">USD est.</span>';
  const M$ = (o, k) => o[k + ui.moneda];
  const suma = (l, f) => l.reduce((s, x) => s + (f(x) || 0), 0);
  const cclDe = f => { let u = null; for (const k in D.ccl) if (k <= f && D.ccl[k] > 0 && (!u || k > u)) u = k; return u && f <= hoy() ? (f === hoy() && !D.ccl[f] ? D.cclActual.valor : D.ccl[u]) : D.cclActual.valor; };
  const nombre = t => D.activos[t]?.nombre || '';
  const nuevoId = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function recalcular() {
    R = Motor.procesar(D.movimientos, D.cajaInicial);
    P = Object.values(R.pos).map(p => Motor.valuar(p, D.precios[p.ticker]?.precio, D.cclActual.valor));
  }
  const cajaTotal = () => { const c = D.cclActual.valor, a = R.caja.ARS + (R.caja.USD + R.caja.CCL) * c; return { ARS: a, USD: c ? a / c : 0 }; };

  const VISTAS = { resumen: 'Resumen', tenencia: 'Activos', simulador: 'Simulador', movimientos: 'Movimientos', ventas: 'Ventas', ingresos: 'Dividendos', datos: 'Datos' }, EXTRA = ['ventas', 'ingresos', 'datos'];
  function pintar() {
    recalcular();
    $('#nav').innerHTML = Object.entries(VISTAS).map(([k, v]) => `<button type="button" data-vista="${k}" ${EXTRA.includes(k) ? 'class="extra"' : ''} ${ui.vista === k ? 'aria-current="page"' : ''}>${v}</button>`).join('') + `<button type="button" class="mas" data-menu aria-expanded="${!!ui.menu}" ${EXTRA.includes(ui.vista) ? 'aria-current="page"' : ''}>Más</button>`;
    $('#nav').classList.toggle('abierto', !!ui.menu);
    $$('[data-moneda]').forEach(b => b.setAttribute('aria-pressed', b.dataset.moneda === ui.moneda));
    const f = D.cclActual.fecha;
    $('#estado-precios').textContent = `CCL $ ${num(D.cclActual.valor)}` + (D.preciosAl ? ` · consultado ${new Date(D.preciosAl).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}` : f ? ` · ${fecha(f.slice(0, 10))}` : '');
    $('#vista').innerHTML = (R.errores.length ? `<p class="aviso">Hay ${R.errores.length} movimiento(s) con problemas: ${h(R.errores.map(e => fecha(e.m.fecha) + ' ' + e.texto).join('; '))}</p>` : '') + (D.movimientos.length || ui.vista === 'datos' ? PINTAR[ui.vista]() : BIENVENIDA);
    if (D.movimientos.length && ui.vista === 'simulador') calcularSim();
  }
  function barras(filas) {
    const max = Math.max(...filas.map(f => f.v), 1), tot = suma(filas, f => f.v);
    return filas.map(f => `<div class="bar"><span>${h(f.n)}</span><span>${plata(f.v, ui.moneda, 0)}</span><b>${num(f.v / (f.total || tot) * 100, 1, 1)}%</b><span class="pista"><i style="width:${(f.v / max * 100).toFixed(1)}%"></i></span></div>`).join('');
  }

  const detalle = p => `<tr class="detalle"><td colspan="8"><dl><dt>Cantidad</dt><dd>${cant(p.cantidad, p.clase)}</dd><dt>Costo promedio</dt><dd>${plata(p.ppcARS, 'ARS', 2)}</dd><dt>Precio hoy</dt><dd>${plata(p.precio, 'ARS', 2)}</dd>
    <dt>Ganancia en pesos</dt><dd>${gan(p.gananciaARS, 'ARS')} ${pct(p.pctARS)}</dd><dt>Ganancia en dólares</dt><dd>${gan(p.gananciaUSD, 'USD')} ${pct(p.pctUSD)}</dd></dl>
    <div class="acciones"><button type="button" class="pri" data-simular="${h(p.ticker)}">Simular venta</button><button type="button" data-ver="${h(p.ticker)}">Ver sus movimientos</button></div></td></tr>`;

  const BIENVENIDA = `<section class="panel hoja"><h2>Todavía no hay datos en este dispositivo</h2><p>Si ya usás la app en otro lado, entrá ahí a "Datos", tocá "Exportar copia", pasate el archivo e importalo acá. Queda guardado solo en este navegador.</p>
    <div class="filtros"><button type="button" class="pri" data-importar>Importar copia</button><button type="button" data-nuevo>Empezar de cero</button><input type="file" id="archivo" accept=".json,application/json" hidden></div></section>`;
  const PINTAR = {
    resumen() {
      const inv = suma(P, p => M$(p, 'valor')), caja = cajaTotal()[ui.moneda];
      const sc = R.ventas.filter(v => v.sinCosto).length;
      const cl = {}; P.forEach(p => cl[p.clase] = (cl[p.clase] || 0) + (M$(p, 'valor') || 0)); cl['Efectivo'] = caja;
      const top = [...P].sort((a, b) => b.valorARS - a.valorARS).slice(0, 10), sinP = P.filter(p => p.valorARS == null);
      const g = P.filter(p => M$(p, 'ganancia') != null).sort((a, b) => M$(b, 'ganancia') - M$(a, 'ganancia'));
      const lista = l => `<table>${l.map(p => `<tr><td>${h(p.ticker)}<small>${h(nombre(p.ticker))}</small></td><td>${gan(M$(p, 'ganancia'))}</td><td>${pct(M$(p, 'pct'))}</td></tr>`).join('')}</table>`;
      const otra = ui.moneda === 'ARS' ? 'USD' : 'ARS', tot = m => suma(P, p => p['valor' + m]) + cajaTotal()[m];
      const linea = (n, f, nota = '') => `<tr><td>${n}${nota && `<small>${nota}</small>`}</td><td>${gan(f('ARS'), 'ARS', 0)}</td><td>${gan(f('USD'), 'USD', 0)}</td></tr>`;
      const fN = m => suma(P, p => p['ganancia' + m]), fV = m => suma(R.ventas, v => v['ganancia' + m]), fI = m => suma(R.ingresos, i => i[m]);
      return `<section class="portada"><div><div>Hoy tenés</div><div class="total">${plata(inv + caja, ui.moneda, 0)}</div><div class="otra">${plata(tot(otra), otra, 0)}</div>
        <p class="sub">${plata(inv, ui.moneda, 0)} invertidos y ${plata(caja, ui.moneda, 0)} en efectivo.</p></div>
        <div><table><thead><tr><th>Tu ganancia</th><th>Pesos</th><th>Dólares</th></tr></thead><tbody>
        ${linea('Sin vender', fN)}${linea('Por ventas', fV, sc ? `Faltan ${sc} sin costo conocido` : '')}${linea('Dividendos y renta', fI)}</tbody>
        <tfoot>${linea('Total', m => fN(m) + fV(m) + fI(m))}</tfoot></table><p class="sub">En dólares es estimada: algunas compras viejas no tienen fecha.</p></div></section>
        ${sinP.length ? `<p class="aviso">Sin precio: ${h(sinP.map(p => p.ticker).join(', '))}. Cargalo en "Datos".</p>` : ''}
        <div class="dos"><section class="panel"><h2>En qué está tu plata</h2>${barras(Object.entries(cl).filter(x => x[1] > 0).map(([n, v]) => ({ n, v })).sort((a, b) => b.v - a.v))}</section>
        <section class="panel"><h2>Tus 10 activos más grandes</h2>${barras(top.filter(p => p.valorARS).map(p => ({ n: p.ticker, v: M$(p, 'valor'), total: inv + caja })))}<p class="sub">Porcentaje sobre el patrimonio total.</p></section>
        <section class="panel"><h2>Los que más ganan</h2><div class="tabla">${lista(g.slice(0, 5))}</div></section>
        <section class="panel"><h2>Los que más pierden</h2><div class="tabla">${lista(g.filter(p => M$(p, 'ganancia') < 0).slice(-5).reverse())}</div></section></div>`;
    },
    tenencia() {
      const val = { ticker: p => p.ticker, cantidad: p => p.cantidad, ppc: p => M$(p, 'ppc'), precio: p => p.precio, valor: p => p.valorARS, ganancia: p => M$(p, 'ganancia'), pct: p => M$(p, 'pct') };
      const b = ui.busca.toLowerCase(), f = P.filter(p => (!ui.clase || p.clase === ui.clase) && (p.ticker + ' ' + nombre(p.ticker)).toLowerCase().includes(b));
      f.sort((x, y) => { const a = val[ui.orden](x), c = val[ui.orden](y); return a == null ? 1 : c == null ? -1 : (a > c ? 1 : a < c ? -1 : 0) * ui.dir; });
      const th = (k, t, c = '') => `<th class="${c}" aria-sort="${ui.orden === k ? (ui.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-orden="${k}">${t}${ui.orden === k ? (ui.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
      return `<section class="panel"><div class="filtros"><input id="busca" type="search" placeholder="Buscar" aria-label="Buscar activo" value="${h(ui.busca)}"><div class="chips" role="group" aria-label="Tipo de activo">${['', ...CLASES.filter(c => P.some(p => p.clase === c))].map(c => `<button type="button" data-clase="${c}" aria-pressed="${ui.clase === c}">${c || 'Todos'}</button>`).join('')}</div></div>
        <div class="tabla"><table><thead><tr>${th('ticker', 'Activo')}${th('cantidad', 'Cantidad', 'aux')}${th('ppc', 'Costo promedio', 'aux')}${th('precio', 'Precio hoy', 'aux')}${th('valor', 'Valor')}${th('ganancia', 'Ganancia')}${th('pct', '%', 'aux')}<th class="aux"></th></tr></thead><tbody>
        ${f.map(p => `<tr data-fila="${h(p.ticker)}"><td><button type="button" class="activo" data-abrir="${h(p.ticker)}" aria-expanded="${ui.abierto === p.ticker}">${h(p.ticker)}</button>${p.estimado && ui.moneda === 'USD' ? est : ''}<small>${h(nombre(p.ticker) || p.clase)}</small></td><td class="aux">${cant(p.cantidad, p.clase)}</td><td class="aux">${plata(M$(p, 'ppc'), ui.moneda, 2)}</td><td class="aux">${plata(p.precio == null ? null : ui.moneda === 'ARS' ? p.precio : p.precio / D.cclActual.valor, ui.moneda, 2)}</td><td>${plata(M$(p, 'valor'))}</td><td>${gan(M$(p, 'ganancia'))}<small class="solo-cel">${pct(M$(p, 'pct'))}</small></td><td class="aux">${pct(M$(p, 'pct'))}</td><td class="aux"><button type="button" data-simular="${h(p.ticker)}">Simular</button></td></tr>${ui.abierto === p.ticker ? detalle(p) : ''}`).join('')}
        </tbody><tfoot><tr><td>Total (${f.length})</td><td class="aux"></td><td class="aux"></td><td class="aux"></td><td>${plata(suma(f, p => M$(p, 'valor')))}</td><td>${gan(suma(f, p => M$(p, 'ganancia')))}</td><td class="aux"></td><td class="aux"></td></tr></tfoot></table></div>
        <p class="sub">Tocá un activo para ver el detalle. Bonos y ONs muestran costo y precio cada 100 nominales. La ganancia no descuenta la comisión de una venta futura.</p></section>`;
    },
    simulador() {
      const orden = [...P].filter(p => p.precio != null).sort((a, b) => a.ticker < b.ticker ? -1 : 1);
      if (!orden.length) return '<section class="panel">Cargá una compra para poder simular.</section>';
      const s = ui.sim || (ui.sim = { de: R.pos.AAPL ? 'AAPL' : orden[0].ticker, a: R.pos.GOOGL ? 'GOOGL' : '', modo: 'monto', valor: 1000000 });
      if (!R.pos[s.de]) s.de = orden[0].ticker;
      if (s.pv == null) s.pv = D.precios[s.de]?.precio; if (s.pc == null) s.pc = D.precios[s.a]?.precio;
      if (s.com == null) s.com = +(D.comision * 100).toFixed(3);
      return `<div class="dos"><section class="panel hoja"><h2>¿Y si vendo esto y compro aquello?</h2><form id="sim" class="campos">
        <label>Vender<select name="de">${orden.map(p => `<option ${p.ticker === s.de ? 'selected' : ''}>${h(p.ticker)}</option>`).join('')}</select></label>
        <label>Precio de venta ($)<input name="pv" type="number" step="any" min="0" value="${s.pv ?? ''}"></label>
        <label>Definir por<select name="modo"><option value="monto" ${s.modo === 'monto' ? 'selected' : ''}>Monto en pesos</option><option value="cantidad" ${s.modo === 'cantidad' ? 'selected' : ''}>Cantidad</option></select></label>
        <label><span id="et-valor">${s.modo === 'monto' ? 'Monto a vender ($)' : 'Cantidad a vender'}</span><input name="valor" type="number" step="any" min="0" value="${s.valor}"></label>
        <label>Comprar<input name="a" list="tickers" autocomplete="off" value="${h(s.a)}"></label>
        <label>Precio de compra ($)<input name="pc" type="number" step="any" min="0" value="${s.pc ?? ''}"></label>
        <label>Comisión con IVA y derechos (%)<input name="com" type="number" step="any" min="0" value="${s.com}"></label></form>${datalist()}
        <p class="sub" style="margin-top:12px">Solo calcula: no envía órdenes a ningún broker. No incluye impuestos.</p></section>
        <section class="panel hoja" id="sim-res" aria-live="polite"></section></div>`;
    },
    movimientos() {
      const b = ui.busca.toLowerCase(), l = Motor.ordenar(D.movimientos).reverse().filter(m => (!ui.tipo || m.tipo === ui.tipo) && (!ui.clase || m.clase === ui.clase) && ((m.ticker || '') + ' ' + (m.nota || '')).toLowerCase().includes(b));
      return `<section class="panel"><div class="filtros"><input id="busca" type="search" placeholder="Buscar" aria-label="Buscar movimiento" value="${h(ui.busca)}">
        <select id="f-tipo" aria-label="Tipo"><option value="">Todos los tipos</option>${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}" ${ui.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select>${selClase()}<span class="sub">${l.length} movimientos</span></div>
        <div class="tabla"><table><thead><tr><th>Fecha</th><th class="izq">Tipo</th><th class="izq aux">Activo</th><th class="aux">Cantidad</th><th class="aux">Precio</th><th class="aux">Comisión</th><th>Importe</th><th class="aux">CCL</th><th class="izq aux">Origen</th><th></th></tr></thead><tbody>
        ${l.slice(0, ui.lim).map(m => `<tr><td>${fecha(m.fecha)}</td><td class="izq">${TIPOS[m.tipo]}<small class="solo-cel">${h(m.ticker)}</small></td><td class="izq aux">${h(m.ticker)}</td><td class="aux">${m.tipo === 'SPLIT' ? '× ' + num(m.factor) : m.cantidad ? cant(m.cantidad, m.clase) : ''}</td><td class="aux">${m.precio ? plata(m.precio, m.moneda, 2) : ''}</td><td class="aux">${m.comision ? plata(m.comision, m.moneda, 2) : ''}</td><td>${m.tipo === 'SPLIT' ? '' : m.sinCosto ? 'Costo sin datos' : plata(m.importe, m.moneda, 2)}</td><td class="aux">${m.ccl ? num(m.ccl, 0) + (m.estimado ? ' est.' : '') : ''}</td><td class="izq aux">${h(m.fuente)}<small>${h(m.nota)}</small></td><td><button type="button" data-editar="${h(m.id)}">Editar</button></td></tr>`).join('')}
        </tbody></table></div>${l.length > ui.lim ? '<div class="acciones"><button type="button" data-mas>Mostrar más</button></div>' : ''}</section>`;
    },
    ventas() {
      const an = [...new Set(R.ventas.map(v => v.fecha.slice(0, 4)))].sort().reverse(), l = R.ventas.filter(v => !ui.anio || v.fecha.startsWith(ui.anio)).slice().reverse(), sc = l.filter(v => v.sinCosto), ok = l.filter(v => !v.sinCosto);
      const f = v => `<tr><td>${fecha(v.fecha)}</td><td class="izq">${h(v.ticker)}${v.estimado && !v.sinCosto ? est : ''}</td><td class="aux">${cant(v.cantidad, v.clase)}</td><td class="aux">${plata(v.costoARS, 'ARS')}</td><td class="aux">${plata(v.netoARS, 'ARS')}</td><td>${gan(v.gananciaARS, 'ARS')}<small class="solo-cel">${pct(v.costoARS ? v.gananciaARS / v.costoARS : null)}</small></td><td class="aux">${pct(v.costoARS ? v.gananciaARS / v.costoARS : null)}</td><td>${gan(v.gananciaUSD, 'USD')}<small class="solo-cel">${pct(v.costoUSD ? v.gananciaUSD / v.costoUSD : null)}</small></td><td class="aux">${pct(v.costoUSD ? v.gananciaUSD / v.costoUSD : null)}</td></tr>`;
      const cA = suma(ok, v => v.costoARS), gA = suma(ok, v => v.gananciaARS), cU = suma(ok, v => v.costoUSD), gU = suma(ok, v => v.gananciaUSD);
      return `<section class="panel"><div class="filtros"><h2 style="margin:0">Ganancia realizada</h2><select id="f-anio" aria-label="Año"><option value="">Todos los años</option>${an.map(a => `<option ${a === ui.anio ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
        ${sc.length ? `<p class="aviso">${sc.length} ventas no suman al total porque no se conoce el costo de compra: ${h(sc.map(v => v.ticker).join(', '))}. Si lo encontrás, editá su saldo inicial en "Movimientos".</p>` : ''}
        <div class="tabla"><table><thead><tr><th>Fecha</th><th class="izq">Activo</th><th class="aux">Cantidad</th><th class="aux">Costo</th><th class="aux">Cobrado neto</th><th>Ganancia $</th><th class="aux">% $</th><th>Ganancia USD</th><th class="aux">% USD</th></tr></thead><tbody>${l.map(f).join('') || '<tr><td colspan="9">Todavía no hay ventas.</td></tr>'}</tbody>
        <tfoot><tr><td colspan="2">Total<small>Con costo conocido</small></td><td class="aux"></td><td class="aux">${plata(cA, 'ARS')}</td><td class="aux">${plata(suma(ok, v => v.netoARS), 'ARS')}</td><td>${gan(gA, 'ARS')}</td><td class="aux">${pct(cA ? gA / cA : null)}</td><td>${gan(gU, 'USD')}</td><td class="aux">${pct(cU ? gU / cU : null)}</td></tr></tfoot></table></div></section>`;
    },
    ingresos() {
      const g = {}; R.ingresos.forEach(i => { const k = i.ticker || 'Otros', x = g[k] || (g[k] = { t: k, n: 0, ARS: 0, USD: 0, u: '' }); if (i.ARS > 0) x.n++; x.ARS += i.ARS; x.USD += i.USD; if (i.fecha > x.u) x.u = i.fecha; });
      const l = Object.values(g).sort((a, b) => b.USD - a.USD);
      return `<section class="panel"><h2>Dividendos, cupones y amortizaciones por activo</h2><div class="tabla"><table><thead><tr><th>Activo</th><th class="aux">Cobros</th><th class="aux">Último</th><th>Neto en $</th><th>Neto en USD</th></tr></thead><tbody>
        ${l.map(x => `<tr><td>${h(x.t)}</td><td class="aux">${x.n}</td><td class="aux">${fecha(x.u)}</td><td>${plata(x.ARS, 'ARS')}</td><td>${plata(x.USD, 'USD')}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="aux"></td><td class="aux"></td><td>${plata(suma(l, x => x.ARS), 'ARS')}</td><td>${plata(suma(l, x => x.USD), 'USD')}</td></tr></tfoot></table></div>
        <p class="sub">Neto de retenciones y gastos. Bull Market informa juntas la renta y la amortización de las ONs.</p></section>`;
    },
    datos() {
      const man = P.filter(p => !['data912', 'Binance'].includes(D.precios[p.ticker]?.fuente) && p.clase !== 'Fondo' || !D.precios[p.ticker]);
      return `<section class="panel"><h2>Copia de seguridad</h2><p>Los datos están guardados solo en este navegador. Exportá una copia cada vez que cargues movimientos.</p><div class="filtros"><button type="button" class="pri" data-exportar>Exportar copia</button><button type="button" data-importar>Importar copia</button><input type="file" id="archivo" accept=".json,application/json" hidden>${window.DATOS_INICIALES ? '<button type="button" data-restaurar>Volver a los datos importados</button>' : ''}</div></section>
        <section class="panel"><h2>Efectivo en Bull Market</h2><dl><dt>Pesos</dt><dd>${plata(R.caja.ARS, 'ARS', 2)}</dd><dt>Dólares MEP</dt><dd>${plata(R.caja.USD, 'USD')}</dd><dt>Dólares cable</dt><dd>${plata(R.caja.CCL, 'CCL')}</dd></dl></section>
        <section class="panel"><h2>Precios sin actualización automática</h2>${man.length ? `<div class="campos">${man.map(p => `<label>${h(p.ticker)} ($${Motor.divisor(p.clase) > 1 ? ' cada 100' : ''})<input type="number" step="any" min="0" data-precio="${h(p.ticker)}" value="${D.precios[p.ticker]?.precio ?? ''}"></label>`).join('')}</div>` : '<p>Todos tus activos tienen precio automático.</p>'}</section>`;
    }
  };
  const TIPOS = { COMPRA: 'Compra', VENTA: 'Venta', DIVIDENDO: 'Dividendo', RENTA: 'Renta / amortización', RETENCION: 'Retención', GASTO: 'Gasto', DEPOSITO: 'Depósito', RETIRO: 'Retiro', SPLIT: 'Split', INICIAL: 'Saldo inicial' };
  const CLASES = ['CEDEAR', 'Acción', 'Fondo', 'Bono', 'ON', 'Cripto'];
  const selClase = () => `<select id="f-clase" aria-label="Tipo de activo"><option value="">Todos los activos</option>${CLASES.map(c => `<option ${c === ui.clase ? 'selected' : ''}>${c}</option>`).join('')}</select>`;
  const datalist = () => `<datalist id="tickers">${Object.keys(D.activos).sort().map(t => `<option value="${h(t)}">${h(nombre(t))}</option>`).join('')}</datalist>`;

  /* ---------- simulador ---------- */
  function calcularSim() {
    const s = ui.sim, res = $('#sim-res'); if (!s || !res) return;
    const o = R.pos[s.de], a = s.a.trim().toUpperCase(), ccl = D.cclActual.valor;
    const r = o && s.pv > 0 && s.valor > 0 ? Motor.simular({ origen: o, precioVenta: +s.pv, objetivo: s.modo === 'monto' ? { monto: +s.valor } : { cantidad: +s.valor }, destino: R.pos[a], claseDestino: D.activos[a]?.clase || 'CEDEAR', precioCompra: a ? +s.pc || 0 : 0, comision: (+s.com || 0) / 100, ccl }) : null;
    ui.simRes = null;
    if (!r) { res.innerHTML = '<h2>Resultado</h2><p>Completá precio y monto. Si el monto no alcanza para una unidad, no hay venta posible.</p>'; return; }
    if (a === s.de) { res.innerHTML = '<h2>Resultado</h2><p>Elegí un activo distinto para comprar.</p>'; return; }
    const c = r.compra; ui.simRes = { r, a, s: { ...s } };
    res.innerHTML = `<h2>Resultado</h2>${r.limitada ? `<p class="aviso">Tenés ${cant(o.cantidad, o.clase)} ${h(s.de)}: se simula vender todo.</p>` : ''}
      <h3>Venta de ${cant(r.cantidad, o.clase)} ${h(s.de)}</h3><dl><dt>Total</dt><dd>${plata(r.bruto, 'ARS')}</dd><dt>Comisión</dt><dd>${plata(-r.comVenta, 'ARS')}</dd><dt class="fuerte">Cobrás</dt><dd class="fuerte">${plata(r.neto, 'ARS')} (${plata(r.netoUSD, 'USD')})</dd><dt>Costo de lo vendido</dt><dd>${plata(r.costoARS, 'ARS')}</dd>
      <dt class="fuerte">Ganancia en pesos</dt><dd class="fuerte">${gan(r.gananciaARS, 'ARS')} ${r.costoARS ? pct(r.gananciaARS / r.costoARS) : ''}</dd><dt class="fuerte">Ganancia en dólares${r.estimado ? est : ''}</dt><dd class="fuerte">${gan(r.gananciaUSD, 'USD')} ${r.costoUSD ? pct(r.gananciaUSD / r.costoUSD) : ''}</dd><dt>Te quedan</dt><dd>${cant(r.quedan, o.clase)} ${h(s.de)}</dd></dl>
      ${c ? `<h3 style="margin-top:18px">Compra de ${cant(c.cantidad, D.activos[a]?.clase)} ${h(a)}</h3>${c.cantidad ? `<dl><dt>Total con comisión</dt><dd>${plata(c.total, 'ARS')}</dd><dt>Te sobra</dt><dd>${plata(c.sobra, 'ARS')}</dd><dt>Pasás a tener</dt><dd>${cant(c.cantidadFinal, D.activos[a]?.clase)} ${h(a)}</dd><dt>PPC de ${h(a)}</dt><dd>${c.ppcAntes ? plata(c.ppcAntes, 'ARS') + ' → ' : ''}${plata(c.ppcARS, 'ARS')}</dd><dt class="fuerte">Comisiones de la rotación</dt><dd class="fuerte">${plata(r.costoRotacion, 'ARS')}</dd></dl>` : '<p>Lo cobrado no alcanza para comprar una unidad.</p>'}` : ''}
      <div class="acciones"><button type="button" data-registrar-sim>Ya la hice: registrar movimientos</button></div>`;
  }
  function registrarSim() {
    const { r, a, s } = ui.simRes, f = hoy(), ccl = cclDe(f), base = { fecha: f, moneda: 'ARS', caja: true, fuente: 'Simulador', nota: '', ccl };
    if (!confirm(`Se van a registrar en la app: venta de ${cant(r.cantidad, R.pos[s.de].clase)} ${s.de}${r.compra?.cantidad ? ` y compra de ${cant(r.compra.cantidad, D.activos[a]?.clase)} ${a}` : ''}, con fecha de hoy. Después podés corregir precio y fecha.`)) return;
    D.movimientos.push({ ...base, caja: R.pos[s.de].clase !== 'Cripto', id: nuevoId(), tipo: 'VENTA', ticker: s.de, clase: R.pos[s.de].clase, cantidad: r.cantidad, precio: +s.pv, comision: r.comVenta, importe: r.neto });
    if (r.compra?.cantidad) { const clase = D.activos[a]?.clase || 'CEDEAR'; D.activos[a] = D.activos[a] || { clase, nombre: '' }; if (!D.precios[a]) D.precios[a] = { precio: +s.pc, fecha: f, fuente: 'manual' }; D.movimientos.push({ ...base, caja: clase !== 'Cripto', id: nuevoId(), tipo: 'COMPRA', ticker: a, clase, cantidad: r.compra.cantidad, precio: +s.pc, comision: r.compra.comision, importe: r.compra.total }); }
    guardar(); ui.vista = 'movimientos'; ui.busca = ui.tipo = ui.clase = ''; pintar();
  }

  /* ---------- alta y edición ---------- */
  let editando = null;
  function abrir(m) {
    editando = m || null; const x = m || { fecha: hoy(), tipo: 'COMPRA', ticker: '', clase: 'CEDEAR', moneda: 'ARS' };
    const op = (l, v) => l.map(([k, t]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${t}</option>`).join('');
    $('#form-mov').innerHTML = `<h2>${m ? 'Editar' : 'Cargar'} movimiento</h2><div class="campos">
      <label>Tipo<select name="tipo">${op(Object.entries(TIPOS).filter(([k]) => k !== 'INICIAL' || x.tipo === 'INICIAL'), x.tipo)}</select></label>
      <label>Fecha<input name="fecha" type="date" required value="${x.fecha}"></label>
      <label data-c="ticker">Activo (ticker)<input name="ticker" list="tickers" autocomplete="off" value="${h(x.ticker)}"></label>
      <label data-c="clase">Tipo de activo<select name="clase">${op(CLASES.map(c => [c, c]), x.clase || 'CEDEAR')}</select></label>
      <label data-c="moneda">Moneda<select name="moneda">${op([['ARS', 'Pesos'], ['USD', 'Dólar MEP'], ['CCL', 'Dólar cable']], x.moneda)}</select></label>
      <label data-c="cantidad">Cantidad<input name="cantidad" type="number" step="any" min="0" value="${x.cantidad || ''}"></label>
      <label data-c="precio"><span id="et-precio">Precio</span><input name="precio" type="number" step="any" min="0" value="${x.precio || ''}"></label>
      <label data-c="comision">Comisión total<input name="comision" type="number" step="any" min="0" value="${m ? +(x.comision || 0).toFixed(2) : ''}"></label>
      <label data-c="importe"><span id="et-importe">Importe</span><input name="importe" type="number" step="any" value="${x.sinCosto ? '' : x.importe ?? ''}"></label>
      <label data-c="factor">Multiplicador (3 = 3 a 1)<input name="factor" type="number" step="any" min="0" value="${x.factor || ''}"></label>
      <label data-c="ccl">Dólar CCL del día<input name="ccl" type="number" step="any" min="0" value="${x.ccl || cclDe(x.fecha) || ''}"></label>
      <label>Nota<input name="nota" value="${h(x.nota)}"></label></div>${datalist()}<p id="total" class="sub"></p><p class="error" role="alert"></p>
      <div class="acciones">${m ? '<button type="button" data-borrar style="margin-right:auto">Eliminar</button>' : ''}<button type="button" data-cerrar>Cancelar</button><button type="submit" class="pri">Guardar</button></div>`;
    comManual = !!m; campos(); if (!$('#dlg').open) $('#dlg').showModal();
  }
  let comManual = false;
  const opera = t => t === 'COMPRA' || t === 'VENTA';
  function campos() {
    const f = $('#form-mov').elements, t = f.tipo.value;
    const ver = opera(t) ? ['ticker', 'clase', 'moneda', 'cantidad', 'precio', 'comision', 'ccl'] : t === 'SPLIT' ? ['ticker', 'factor'] : t === 'INICIAL' ? ['ticker', 'clase', 'cantidad', 'importe', 'ccl'] : t === 'DEPOSITO' || t === 'RETIRO' ? ['moneda', 'importe', 'ccl'] : ['ticker', 'moneda', 'importe', 'ccl'];
    $$('#form-mov [data-c]').forEach(e => e.hidden = !ver.includes(e.dataset.c)); $$('#form-mov [data-c]').forEach(e => e.style.display = e.hidden ? 'none' : '');
    const d = Motor.divisor(f.clase.value), b = (+f.cantidad.value || 0) * (+f.precio.value || 0) / d;
    $('#et-precio').textContent = d > 1 ? 'Precio cada 100' : 'Precio'; $('#et-importe').textContent = t === 'INICIAL' ? 'Costo total en pesos' : 'Importe';
    if (opera(t)) { if (!comManual) f.comision.value = f.clase.value === 'Fondo' ? 0 : +(b * (f.clase.value === 'Cripto' ? 0.005 : D.comision)).toFixed(2); $('#total').textContent = b ? `${t === 'COMPRA' ? 'Pagás' : 'Cobrás'} ${plata(b + (t === 'COMPRA' ? 1 : -1) * (+f.comision.value || 0), f.moneda.value, 2)}` : ''; } else $('#total').textContent = '';
  }
  function enviar(ev) {
    ev.preventDefault(); const f = $('#form-mov').elements, t = f.tipo.value, tk = f.ticker.value.trim().toUpperCase(), err = s => { $('.error', $('#form-mov')).textContent = s; };
    const n = k => +f[k].value || 0, conTicker = !['DEPOSITO', 'RETIRO'].includes(t);
    if (!f.fecha.value || f.fecha.value > hoy()) return err('Poné una fecha válida, que no sea futura.');
    if (conTicker && !tk) return err('Falta el activo.');
    if (opera(t) && !(n('cantidad') > 0 && n('precio') > 0)) return err('Completá cantidad y precio.');
    if (t === 'SPLIT' && !(n('factor') > 0)) return err('Falta el multiplicador.');
    if (t === 'INICIAL' && !(n('cantidad') > 0)) return err('Falta la cantidad.');
    if (t !== 'SPLIT' && !(n('ccl') > 0)) return err('Falta el dólar CCL del día.');
    if (!opera(t) && t !== 'SPLIT' && t !== 'INICIAL' && !n('importe')) return err('Falta el importe.');
    const clase = opera(t) || t === 'INICIAL' ? f.clase.value : D.activos[tk]?.clase || '', b = n('cantidad') * n('precio') / Motor.divisor(clase);
    let imp = n('importe'); if (['RETENCION', 'GASTO'].includes(t)) imp = -Math.abs(imp);
    const m = { ...(editando || { id: nuevoId(), caja: true, fuente: 'Carga manual' }), fecha: f.fecha.value, tipo: t, ticker: conTicker ? tk : '', clase: conTicker ? clase : '', moneda: t === 'INICIAL' ? 'ARS' : f.moneda.value, cantidad: opera(t) || t === 'INICIAL' ? n('cantidad') : 0, precio: opera(t) ? n('precio') : null, comision: opera(t) ? n('comision') : 0, importe: opera(t) ? b + (t === 'COMPRA' ? 1 : -1) * n('comision') : t === 'SPLIT' ? 0 : imp, ccl: n('ccl'), nota: f.nota.value.trim() };
    if (t === 'SPLIT') m.factor = n('factor'); if (t === 'INICIAL') m.sinCosto = !(imp > 0);
    if (editando && t === editando.tipo && opera(t) && m.cantidad === editando.cantidad && m.precio === editando.precio && Math.abs(m.comision - editando.comision) < 0.006) { m.importe = editando.importe; m.comision = editando.comision; }
    if (!editando && clase === 'Cripto') m.caja = false; // la cripto no pasa por el efectivo de Bull
    const lista = editando ? D.movimientos.map(x => x.id === editando.id ? m : x) : [...D.movimientos, m];
    if (!aplicar(lista, err)) return;
    if (m.ticker && clase && !D.activos[m.ticker]) D.activos[m.ticker] = { clase, nombre: '' };
    if (opera(t) && !D.precios[m.ticker] && m.moneda === 'ARS') D.precios[m.ticker] = { precio: m.precio, fecha: m.fecha, fuente: 'manual' };
    guardar(); $('#dlg').close(); pintar();
  }
  function aplicar(lista, err) {
    const antes = R.errores.length, r = Motor.procesar(lista, D.cajaInicial);
    if (r.errores.length > antes) { err('No se puede guardar: ' + r.errores[r.errores.length - 1].texto + '.'); return false; }
    D.movimientos = lista; return true;
  }

  /* ---------- precios ---------- */
  async function actualizar() {
    const b = $('#btn-precios'); b.disabled = true; b.textContent = 'Actualizando…';
    try {
      const fs = Object.keys(D.ccl).sort(), x = await Precios.actualizar(fs[fs.length - 1] || '2020-01-01', D.cclActual.valor);
      const usar = new Set([...Object.keys(D.activos), ...D.movimientos.map(m => m.ticker)]);
      for (const t in x.precios) if (usar.has(t)) D.precios[t] = x.precios[t];
      if (x.cclActual) D.cclActual = x.cclActual; Object.assign(D.ccl, x.cclNuevo);
      if (x.fallas.length < 9) D.preciosAl = x.ahora;
      if (ui.sim) { ui.sim.pv = ui.sim.pvManual ? ui.sim.pv : null; ui.sim.pc = ui.sim.pcManual ? ui.sim.pc : null; }
      guardar(); if (!$('#dlg').open && !$('#vista').contains(document.activeElement)) pintar(); else recalcular();
      if (x.fallas.length) $('#estado-precios').textContent += ' · sin respuesta: ' + [...new Set(x.fallas)].join(', ');
    } finally { b.disabled = false; b.textContent = 'Actualizar precios'; }
  }

  const ponerTema = t => { document.documentElement.dataset.tema = t; $('#btn-tema').textContent = t === 'oscuro' ? 'Modo claro' : 'Modo oscuro'; };
  ponerTema(document.documentElement.dataset.tema || 'claro');
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', e => { let g = null; try { g = localStorage.getItem('mis-inversiones-tema'); } catch (x) { } if (!g) ponerTema(e.matches ? 'oscuro' : 'claro'); });
  const alternar = t => { ui.abierto = ui.abierto === t ? null : t; pintar(); $(`[data-abrir="${t}"]`)?.focus({ preventScroll: true }); };

  /* ---------- eventos ---------- */
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) { const f = e.target.closest('tr[data-fila]'); if (f && !String(getSelection())) alternar(f.dataset.fila); return; } const d = b.dataset;
    if (b.id === 'btn-precios') actualizar();
    else if (d.moneda) { ui.moneda = d.moneda; pintar(); }
    else if (b.id === 'btn-tema') { const t = document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro'; try { localStorage.setItem('mis-inversiones-tema', t); } catch (x) { } ponerTema(t); }
    else if ('menu' in d) { ui.menu = !ui.menu; pintar(); }
    else if ('clase' in d) { ui.clase = d.clase; pintar(); $(`[data-clase="${d.clase}"]`).focus(); }
    else if (d.abrir) alternar(d.abrir);
    else if (d.ver) { ui.vista = 'movimientos'; ui.busca = d.ver; ui.tipo = ui.clase = ''; ui.lim = 100; pintar(); scrollTo(0, 0); }
    else if (d.vista) { ui.menu = false; ui.abierto = null; scrollTo(0, 0); ui.vista = d.vista; ui.busca = ui.tipo = ui.clase = ''; ui.lim = 100; pintar(); }
    else if (d.orden) { ui.dir = ui.orden === d.orden ? -ui.dir : d.orden === 'ticker' ? 1 : -1; ui.orden = d.orden; pintar(); }
    else if (d.simular) { ui.sim = { de: d.simular, a: '', modo: 'cantidad', valor: R.pos[d.simular].cantidad }; ui.vista = 'simulador'; pintar(); scrollTo(0, 0); }
    else if ('registrarSim' in d) registrarSim();
    else if ('nuevo' in d) abrir();
    else if (d.editar) abrir(D.movimientos.find(m => m.id === d.editar));
    else if ('cerrar' in d) $('#dlg').close();
    else if ('borrar' in d) { if (confirm('¿Eliminar este movimiento de la app?') && aplicar(D.movimientos.filter(m => m.id !== editando.id), s => { $('.error', $('#form-mov')).textContent = s; })) { guardar(); $('#dlg').close(); pintar(); } }
    else if ('mas' in d) { ui.lim += 200; pintar(); }
    else if ('exportar' in d) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D)], { type: 'application/json' })); a.download = `mis-inversiones-${hoy()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
    else if ('importar' in d) $('#archivo').click();
    else if ('restaurar' in d) { if (confirm('Se pierden los movimientos que cargaste a mano en la app. ¿Seguir?')) { D = structuredClone(window.DATOS_INICIALES); guardar(); pintar(); actualizar(); } }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'busca') { ui.busca = t.value; const p = t.selectionStart; pintar(); const n = $('#busca'); n.focus(); n.setSelectionRange(p, p); }
    else if (t.form?.id === 'sim') {
      const s = ui.sim, k = t.name; s[k] = t.value;
      if (k === 'de') { s.pv = D.precios[t.value]?.precio; s.pvManual = false; t.form.pv.value = s.pv ?? ''; }
      if (k === 'a') { s.pc = D.precios[t.value.trim().toUpperCase()]?.precio; s.pcManual = false; t.form.pc.value = s.pc ?? ''; }
      if (k === 'pv' || k === 'pc') s[k + 'Manual'] = true;
      if (k === 'modo') { s.valor = t.value === 'monto' ? 1000000 : R.pos[s.de].cantidad; t.form.valor.value = s.valor; $('#et-valor').textContent = t.value === 'monto' ? 'Monto a vender ($)' : 'Cantidad a vender'; }
      calcularSim();
    } else if (t.form?.id === 'form-mov') {
      const f = t.form.elements; if (t.name === 'comision') comManual = true;
      if (t.name === 'fecha' && t.value) f.ccl.value = cclDe(t.value) || '';
      if (t.name === 'ticker') { const a = D.activos[t.value.trim().toUpperCase()]; if (a) f.clase.value = a.clase; }
      campos();
    }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'f-clase') { ui.clase = t.value; pintar(); } else if (t.id === 'f-tipo') { ui.tipo = t.value; pintar(); } else if (t.id === 'f-anio') { ui.anio = t.value; pintar(); }
    else if (t.dataset.precio && +t.value > 0) { D.precios[t.dataset.precio] = { precio: +t.value, fecha: hoy(), fuente: 'manual' }; guardar(); recalcular(); }
    else if (t.id === 'archivo' && t.files[0]) t.files[0].text().then(x => { const n = JSON.parse(x); if (n.version !== 1 || !Array.isArray(n.movimientos) || !n.ccl || !n.precios || !n.activos) throw 0; if (confirm(`La copia tiene ${n.movimientos.length} movimientos y reemplaza los datos actuales. ¿Seguir?`)) { D = n; guardar(); pintar(); } }).catch(() => alert('Ese archivo no es una copia válida de la app.')).finally(() => { t.value = ''; });
  });
  $('#form-mov').addEventListener('submit', enviar);
  const tip = $('#tip'), mostrar = (el, x, y) => { tip.hidden = !el; if (el) { tip.textContent = el.dataset.tip; tip.style.left = Math.min(x + 12, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = y + 14 + 'px'; } };
  document.addEventListener('pointermove', e => mostrar(e.target.closest?.('[data-tip]'), e.clientX, e.clientY));
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) { const r = el.getBoundingClientRect(); mostrar(el, r.left + 110, r.top + 10); } else tip.hidden = true; });

  D = cargar() || (window.DATOS_INICIALES ? structuredClone(window.DATOS_INICIALES) : vacio());
  pintar(); actualizar();
})();
