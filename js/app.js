(function () {
  const CLAVE = 'mis-inversiones-v1', $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const vacio = () => ({ version: 1, comision: 0.00665, cajaInicial: { ARS: 0, USD: 0, CCL: 0 }, activos: {}, precios: {}, cclActual: { valor: 0 }, ccl: {}, movimientos: [] });
  let D, R, P, ui = { moneda: 'ARS', vista: 'resumen', orden: 'valor', dir: -1, clase: '', busca: '', tipo: '', lim: 100, anio: '', sim: null };
  const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(D)); Nube.pronto(); return true; } catch (e) { alert('No se pudo guardar en este navegador: exportá una copia desde "Datos".'); return false; } };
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

  const VISTAS = { resumen: 'Resumen', tenencia: 'Activos', simulador: 'Simulador', movimientos: 'Movimientos', fundamentos: 'Fundamentos', ventas: 'Ventas', ingresos: 'Dividendos', datos: 'Datos' }, EXTRA = ['fundamentos', 'ventas', 'ingresos', 'datos'];
  const ICONOS = { fundamentos: 'M3.5 16.5h13M4.5 13l3.5-4 3 2.5 5-6.5M12.5 5H16v3.5', resumen: 'M3.5 9.2 10 3.8l6.5 5.4V16a.8.8 0 0 1-.8.8H4.3a.8.8 0 0 1-.8-.8zM8 16.8v-5h4v5', tenencia: 'M3.5 16.5h13M5.5 13.5V9M10 13.5V4M14.5 13.5V7', simulador: 'M4 7h11.5M12.5 4l3 3-3 3M16 13H4.5M7.5 10l-3 3 3 3', movimientos: 'M7.5 5.5h9M7.5 10h9M7.5 14.5h9M3.7 5.5h.1M3.7 10h.1M3.7 14.5h.1', ventas: 'M4 14.5 8.5 10l2.5 2.5 5-5.5M12.5 7H16v3.5', ingresos: 'M10 3.5v13M13.4 6.4c-.6-1-1.8-1.5-3.4-1.5-2 0-3.3.9-3.3 2.4 0 3.4 7 1.8 7 5.3 0 1.6-1.5 2.6-3.7 2.6-1.8 0-3.1-.7-3.7-1.8', datos: 'M4 5.8c0-1.3 2.7-2.3 6-2.3s6 1 6 2.3-2.7 2.3-6 2.3-6-1-6-2.3zM4 5.8v8.4c0 1.3 2.7 2.3 6 2.3s6-1 6-2.3V5.8M4 10c0 1.3 2.7 2.3 6 2.3s6-1 6-2.3' };
  function pintar() {
    recalcular();
    const nav = $('#nav');
    if (!nav.children.length) {
      const bt = k => `<button type="button" data-vista="${k}"><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="${ICONOS[k]}"/></svg><span>${VISTAS[k]}</span></button>`;
      nav.innerHTML = Object.keys(VISTAS).filter(k => !EXTRA.includes(k)).map(bt).join('') + `<div class="extra">${EXTRA.map(bt).join('')}</div><button type="button" class="mas" data-menu><svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M4 10h12M4 14h12"/></svg><span>Más</span></button>`;
    }
    $$('button', nav).forEach(b => { const si = b.dataset.vista ? b.dataset.vista === ui.vista : EXTRA.includes(ui.vista); if (si) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    $('.mas', nav).setAttribute('aria-expanded', !!ui.menu); nav.classList.toggle('abierto', !!ui.menu);
    $$('[data-moneda]').forEach(b => b.setAttribute('aria-pressed', b.dataset.moneda === ui.moneda));
    const f = D.cclActual.fecha;
    $('#estado-precios').textContent = `CCL $ ${num(D.cclActual.valor)}` + (D.preciosAl ? ` consultado el ${new Date(D.preciosAl).toLocaleString('es-AR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}` : f ? ` del ${fecha(f.slice(0, 10))}` : '');
    $('#vista').innerHTML = (R.errores.length ? `<p class="aviso">Hay ${R.errores.length} movimiento(s) con problemas: ${h(R.errores.map(e => fecha(e.m.fecha) + ' ' + e.texto).join('; '))}</p>` : '') + (D.movimientos.length || ui.vista === 'datos' ? PINTAR[ui.vista]() : BIENVENIDA());
    if (D.movimientos.length && ui.vista === 'simulador') calcularSim();
    marcar();
    const tot = $('.total'); if (tot) { const t = tot.textContent; Efectos.numero(tot, ui.total); ui.total = t; }
    if (ui.pintada !== ui.vista) { if (ui.pintada) Efectos.entrar($('#vista')); ui.pintada = ui.vista; }
  }
  const celu = matchMedia('(max-width:860px)');
  function marcar() {
    const nav = $('#nav'), act = EXTRA.includes(ui.vista) && celu.matches ? $('.mas', nav) : $(`[data-vista="${ui.vista}"]`, nav);
    Efectos.pildora(nav, 'nav', act); Efectos.pildora($('#monedas'), 'moneda', $('#monedas [aria-pressed=true]')); Efectos.pildora($('.chips'), 'chips', $('.chips [aria-pressed=true]'));
  }
  const tono = x => x == null ? 'n0' : x <= -.2 ? 'b2' : x < -.05 ? 'b1' : x <= .05 ? 'n0' : x < .5 ? 's1' : 's2';
  function mapa() {
    const l = P.filter(p => p.valorARS > 0).sort((a, b) => b.valorARS - a.valorARS), n = celu.matches ? 16 : 26, t = suma(l, p => p.valorARS);
    const it = l.slice(0, n).map(p => ({ p, v: p.valorARS })), otros = l.slice(n); if (otros.length > 1) it.push({ otros: otros.length, v: suma(otros, p => p.valorARS) }); else if (otros.length) it.push({ p: otros[0], v: otros[0].valorARS });
    const plano = m => m.replace(/<[^>]+>/g, '');
    return `<div class="mapa">${Mapa.armar(it, celu.matches ? 100 : 175, 100).map(({ item: i, x, y, w, h: al }) => {
      const p = i.p, peso = num(i.v / t * 100, 1) + '% de lo invertido', st = `left:${x.toFixed(3)}%;top:${y.toFixed(3)}%;width:${w.toFixed(3)}%;height:${al.toFixed(3)}%`;
      if (!p) return `<button type="button" class="n0" style="${st}" data-vista="tenencia" data-tip="${i.otros} activos más\n${peso}"><span><b>+${i.otros}</b></span></button>`;
      const g = M$(p, 'pct'), tx = `${p.ticker}${nombre(p.ticker) ? ', ' + nombre(p.ticker) : ''}\n${plata(M$(p, 'valor'), ui.moneda, 0)}, ${peso}\n${g == null ? 'Costo sin datos' : 'Ganancia ' + plano(pct(g))}`;
      return `<button type="button" class="${tono(g)}" style="${st}" data-ir="${h(p.ticker)}" aria-label="${h(tx.replace(/\n/g, '. '))}" data-tip="${h(tx)}"><span style="--c:${p.ticker.length}"><b>${h(p.ticker)}</b><i>${plano(pct(g))}</i></span></button>`;
    }).join('')}</div><div class="leyenda" aria-hidden="true"><span><i class="b2"></i>Pierde más de 20%</span><span><i class="b1"></i>Pierde</span><span><i class="n0"></i>Entre −5% y 5%</span><span><i class="s1"></i>Gana</span><span><i class="s2"></i>Gana más de 50%</span></div>`;
  }
  function barras(filas) {
    const max = Math.max(...filas.map(f => f.v), 1), tot = suma(filas, f => f.v);
    return filas.map(f => `<div class="bar"><span>${h(f.n)}</span><span>${plata(f.v, ui.moneda, 0)}</span><b>${num(f.v / (f.total || tot) * 100, 1, 1)}%</b><span class="pista"><i style="width:${(f.v / max * 100).toFixed(1)}%"></i></span></div>`).join('');
  }

  const detalle = (p, ab = true) => `<tr class="detalle" data-abierto="${ab}"><td colspan="8"><div class="pliegue"><div><dl><dt>Cantidad</dt><dd>${cant(p.cantidad, p.clase)}</dd><dt>Costo promedio</dt><dd>${plata(p.ppcARS, 'ARS', 2)}</dd><dt>Precio hoy</dt><dd>${plata(p.precio, 'ARS', 2)}</dd>
    <dt>Ganancia en pesos</dt><dd>${gan(p.gananciaARS, 'ARS')} ${pct(p.pctARS)}</dd><dt>Ganancia en dólares</dt><dd>${gan(p.gananciaUSD, 'USD')} ${pct(p.pctUSD)}</dd></dl>
    <div class="acciones"><button type="button" class="pri" data-simular="${h(p.ticker)}">Simular venta</button><button type="button" data-ver="${h(p.ticker)}">Ver sus movimientos</button>${p.clase === 'CEDEAR' && Fundamentos.de(p.ticker) ? `<button type="button" data-fund-ir="${h(p.ticker)}">Ver fundamentos</button>` : ''}</div></div></div></td></tr>`;

  const textoNube = () => Nube.enCurso ? 'Sincronizando' : Nube.error ? Nube.error : Nube.ultima ? 'Sincronizado a las ' + Nube.ultima.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false }) : 'Sin sincronizar todavía';
  const BIENVENIDA = () => `<section class="panel hoja"><h2>Todavía no hay datos en este dispositivo</h2>${Nube.lista ? '<p>Si ya sincronizás en otro dispositivo, entrá con el mismo mail y aparece todo.</p><div class="filtros"><button type="button" class="pri" data-cuenta>Iniciar sesión</button></div>' : ''}<p>También podés pasar una copia: en el otro dispositivo entrá a "Datos", tocá "Exportar copia", pasate el archivo e importalo acá. Queda guardado solo en este navegador.</p>
    <div class="filtros"><button type="button" data-importar>Importar copia</button><button type="button" data-nuevo>Empezar de cero</button><input type="file" id="archivo" accept=".json,application/json" hidden></div></section>`;
  const PINTAR = {
    fundamentos() {
      Fundamentos.traerPrecios().then(si => { if (si && ui.vista === 'fundamentos' && !$('#vista').contains(document.activeElement)) pintar(); });
      return Fundamentos.vista({ ui, num, pct, h, fecha, nombre, tuyos: P.filter(p => p.clase === 'CEDEAR').map(p => p.ticker) });
    },
    resumen() {
      const inv = suma(P, p => M$(p, 'valor')), caja = cajaTotal()[ui.moneda];
      const sc = R.ventas.filter(v => v.sinCosto).length;
      const cl = {}; P.forEach(p => cl[p.clase] = (cl[p.clase] || 0) + (M$(p, 'valor') || 0)); cl['Efectivo'] = caja;
      const sinP = P.filter(p => p.valorARS == null);
      const g = P.filter(p => M$(p, 'ganancia') != null).sort((a, b) => M$(b, 'ganancia') - M$(a, 'ganancia'));
      const lista = l => `<table>${l.map(p => `<tr><td><button type="button" class="activo" data-ir="${h(p.ticker)}">${h(p.ticker)}</button><small>${h(nombre(p.ticker))}</small></td><td>${gan(M$(p, 'ganancia'))}</td><td>${pct(M$(p, 'pct'))}</td></tr>`).join('')}</table>`;
      const otra = ui.moneda === 'ARS' ? 'USD' : 'ARS', tot = m => suma(P, p => p['valor' + m]) + cajaTotal()[m];
      const linea = (n, f, nota = '') => `<tr><td>${n}${nota && `<small>${nota}</small>`}</td><td>${gan(f('ARS'), 'ARS', 0)}</td><td>${gan(f('USD'), 'USD', 0)}</td></tr>`;
      const fN = m => suma(P, p => p['ganancia' + m]), fV = m => suma(R.ventas, v => v['ganancia' + m]), fI = m => suma(R.ingresos, i => i[m]);
      return `<section class="portada"><div><div>Hoy tenés</div><div class="total">${plata(inv + caja, ui.moneda, 0)}</div><div class="otra">${plata(tot(otra), otra, 0)}</div>
        <p class="sub">${plata(inv, ui.moneda, 0)} invertidos y ${plata(caja, ui.moneda, 0)} en efectivo.</p></div>
        <div><table><thead><tr><th>Tu ganancia</th><th>Pesos</th><th>Dólares</th></tr></thead><tbody>
        ${linea('Sin vender', fN)}${linea('Por ventas', fV, sc ? `Faltan ${sc} sin costo conocido` : '')}${linea('Dividendos y renta', fI)}</tbody>
        <tfoot>${linea('Total', m => fN(m) + fV(m) + fI(m))}</tfoot></table><p class="sub">En dólares es estimada: algunas compras viejas no tienen fecha.</p></div></section>
        ${sinP.length ? `<p class="aviso">Sin precio: ${h(sinP.map(p => p.ticker).join(', '))}. Cargalo en "Datos".</p>` : ''}
        <div class="dos ancha"><section class="panel hoja"><h2>El mapa de tu cartera</h2><p class="sub">Más grande es más plata invertida. El color muestra la ganancia en ${ui.moneda === 'ARS' ? 'pesos' : 'dólares'}. Tocá un activo para ver el detalle.</p>${mapa()}</section>
        <section class="panel hoja"><h2>En qué está tu plata</h2>${barras(Object.entries(cl).filter(x => x[1] > 0).map(([n, v]) => ({ n, v })).sort((a, b) => b.v - a.v))}</section>
        </div><div class="dos"><section class="panel hoja"><h2>Los que más ganan</h2><div class="tabla">${lista(g.slice(0, 5))}</div></section>
        <section class="panel hoja"><h2>Los que más pierden</h2><div class="tabla">${lista(g.filter(p => M$(p, 'ganancia') < 0).slice(-5).reverse())}</div></section></div>`;
    },
    tenencia() {
      const val = { ticker: p => p.ticker, cantidad: p => p.cantidad, ppc: p => M$(p, 'ppc'), precio: p => p.precio, valor: p => p.valorARS, ganancia: p => M$(p, 'ganancia'), pct: p => M$(p, 'pct') };
      const b = ui.busca.toLowerCase(), f = P.filter(p => (!ui.clase || p.clase === ui.clase) && (p.ticker + ' ' + nombre(p.ticker)).toLowerCase().includes(b));
      f.sort((x, y) => { const a = val[ui.orden](x), c = val[ui.orden](y); return a == null ? 1 : c == null ? -1 : (a > c ? 1 : a < c ? -1 : 0) * ui.dir; });
      const th = (k, t, c = '') => `<th class="${c}" aria-sort="${ui.orden === k ? (ui.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-orden="${k}">${t}${ui.orden === k ? (ui.dir > 0 ? ' ↑' : ' ↓') : ''}</button></th>`;
      return `<section class="panel hoja"><div class="filtros"><input id="busca" type="search" placeholder="Buscar" aria-label="Buscar activo" value="${h(ui.busca)}"><div class="chips" role="group" aria-label="Tipo de activo">${['', ...CLASES.filter(c => P.some(p => p.clase === c))].map(c => `<button type="button" data-clase="${c}" aria-pressed="${ui.clase === c}">${c || 'Todos'}</button>`).join('')}</div></div>
        <div class="tabla"><table><thead><tr>${th('ticker', 'Activo')}${th('cantidad', 'Cantidad', 'aux')}${th('ppc', 'Costo promedio', 'aux')}${th('precio', 'Precio hoy', 'aux')}${th('valor', 'Valor')}${th('ganancia', 'Ganancia')}${th('pct', '%', 'aux')}<th class="aux"></th></tr></thead><tbody>
        ${f.map(p => `<tr data-fila="${h(p.ticker)}"><td><button type="button" class="activo" data-abrir="${h(p.ticker)}" aria-expanded="${ui.abierto === p.ticker}">${h(p.ticker)}</button>${p.estimado && ui.moneda === 'USD' ? est : ''}<small>${h(nombre(p.ticker) || p.clase)}</small></td><td class="aux">${cant(p.cantidad, p.clase)}</td><td class="aux">${plata(M$(p, 'ppc'), ui.moneda, 2)}</td><td class="aux">${plata(p.precio == null ? null : ui.moneda === 'ARS' ? p.precio : p.precio / D.cclActual.valor, ui.moneda, 2)}</td><td>${plata(M$(p, 'valor'))}</td><td>${gan(M$(p, 'ganancia'))}<small class="solo-cel">${pct(M$(p, 'pct'))}</small></td><td class="aux">${pct(M$(p, 'pct'))}</td><td class="aux"><button type="button" data-simular="${h(p.ticker)}">Simular</button></td></tr>${ui.abierto === p.ticker ? detalle(p) : ''}`).join('')}
        </tbody><tfoot><tr><td>Total (${f.length})</td><td class="aux"></td><td class="aux"></td><td class="aux"></td><td>${plata(suma(f, p => M$(p, 'valor')))}</td><td>${gan(suma(f, p => M$(p, 'ganancia')))}</td><td class="aux"></td><td class="aux"></td></tr></tfoot></table></div>
        <p class="sub">Tocá un activo para ver el detalle. Bonos y ONs muestran costo y precio cada 100 nominales. La ganancia no descuenta la comisión de una venta futura.</p></section>`;
    },
    simulador() {
      const orden = [...P].filter(p => p.precio != null).sort((a, b) => a.ticker < b.ticker ? -1 : 1);
      if (!orden.length) return '<section class="panel hoja">Cargá una compra para poder simular.</section>';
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
      return `<section class="panel hoja"><div class="filtros"><input id="busca" type="search" placeholder="Buscar" aria-label="Buscar movimiento" value="${h(ui.busca)}">
        <select id="f-tipo" aria-label="Tipo"><option value="">Todos los tipos</option>${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}" ${ui.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select>${selClase()}<span class="sub">${l.length} movimientos</span></div>
        <div class="tabla"><table><thead><tr><th>Fecha</th><th class="izq">Tipo</th><th class="izq aux">Activo</th><th class="aux">Cantidad</th><th class="aux">Precio</th><th class="aux">Comisión</th><th>Importe</th><th class="aux">CCL</th><th class="izq aux">Origen</th><th></th></tr></thead><tbody>
        ${l.slice(0, ui.lim).map(m => `<tr><td>${fecha(m.fecha)}</td><td class="izq">${TIPOS[m.tipo]}<small class="solo-cel">${h(m.ticker)}</small></td><td class="izq aux">${h(m.ticker)}</td><td class="aux">${m.tipo === 'SPLIT' ? '× ' + num(m.factor) : m.cantidad ? (m.cuotasEst ? '≈ ' : '') + cant(m.cantidad, m.clase) : ''}</td><td class="aux">${m.precio ? plata(m.precio, m.moneda, 2) : ''}</td><td class="aux">${m.comision ? plata(m.comision, m.moneda, 2) : ''}</td><td>${m.tipo === 'SPLIT' ? '' : m.sinCosto ? 'Costo sin datos' : plata(m.importe, m.moneda, 2)}</td><td class="aux">${m.ccl ? num(m.ccl, 0) + (m.estimado ? ' est.' : '') : ''}</td><td class="izq aux">${h(m.fuente)}<small>${h(m.nota)}</small></td><td><button type="button" data-editar="${h(m.id)}">Editar</button></td></tr>`).join('')}
        </tbody></table></div>${l.length > ui.lim ? '<div class="acciones"><button type="button" data-mas>Mostrar más</button></div>' : ''}</section>`;
    },
    ventas() {
      const an = [...new Set(R.ventas.map(v => v.fecha.slice(0, 4)))].sort().reverse(), l = R.ventas.filter(v => !ui.anio || v.fecha.startsWith(ui.anio)).slice().reverse(), sc = l.filter(v => v.sinCosto), ok = l.filter(v => !v.sinCosto);
      const f = v => `<tr><td>${fecha(v.fecha)}</td><td class="izq">${h(v.ticker)}${v.estimado && !v.sinCosto ? est : ''}</td><td class="aux">${cant(v.cantidad, v.clase)}</td><td class="aux">${plata(v.costoARS, 'ARS')}</td><td class="aux">${plata(v.netoARS, 'ARS')}</td><td>${gan(v.gananciaARS, 'ARS')}<small class="solo-cel">${pct(v.costoARS ? v.gananciaARS / v.costoARS : null)}</small></td><td class="aux">${pct(v.costoARS ? v.gananciaARS / v.costoARS : null)}</td><td>${gan(v.gananciaUSD, 'USD')}<small class="solo-cel">${pct(v.costoUSD ? v.gananciaUSD / v.costoUSD : null)}</small></td><td class="aux">${pct(v.costoUSD ? v.gananciaUSD / v.costoUSD : null)}</td></tr>`;
      const cA = suma(ok, v => v.costoARS), gA = suma(ok, v => v.gananciaARS), cU = suma(ok, v => v.costoUSD), gU = suma(ok, v => v.gananciaUSD);
      return `<section class="panel hoja"><div class="filtros"><h2 style="margin:0">Ganancia realizada</h2><select id="f-anio" aria-label="Año"><option value="">Todos los años</option>${an.map(a => `<option ${a === ui.anio ? 'selected' : ''}>${a}</option>`).join('')}</select></div>
        ${sc.length ? `<p class="aviso">${sc.length} ventas no suman al total porque no se conoce el costo de compra: ${h(sc.map(v => v.ticker).join(', '))}. Si lo encontrás, editá su saldo inicial en "Movimientos".</p>` : ''}
        <div class="tabla"><table><thead><tr><th>Fecha</th><th class="izq">Activo</th><th class="aux">Cantidad</th><th class="aux">Costo</th><th class="aux">Cobrado neto</th><th>Ganancia $</th><th class="aux">% $</th><th>Ganancia USD</th><th class="aux">% USD</th></tr></thead><tbody>${l.map(f).join('') || '<tr><td colspan="9">Todavía no hay ventas.</td></tr>'}</tbody>
        <tfoot><tr><td colspan="2">Total<small>Con costo conocido</small></td><td class="aux"></td><td class="aux">${plata(cA, 'ARS')}</td><td class="aux">${plata(suma(ok, v => v.netoARS), 'ARS')}</td><td>${gan(gA, 'ARS')}</td><td class="aux">${pct(cA ? gA / cA : null)}</td><td>${gan(gU, 'USD')}</td><td class="aux">${pct(cU ? gU / cU : null)}</td></tr></tfoot></table></div></section>`;
    },
    ingresos() {
      const g = {}; R.ingresos.forEach(i => { const k = i.ticker || 'Otros', x = g[k] || (g[k] = { t: k, n: 0, ARS: 0, USD: 0, u: '' }); if (i.ARS > 0) x.n++; x.ARS += i.ARS; x.USD += i.USD; if (i.fecha > x.u) x.u = i.fecha; });
      const l = Object.values(g).sort((a, b) => b.USD - a.USD);
      return `<section class="panel hoja"><h2>Dividendos, cupones y amortizaciones por activo</h2><div class="tabla"><table><thead><tr><th>Activo</th><th class="aux">Cobros</th><th class="aux">Último</th><th>Neto en $</th><th>Neto en USD</th></tr></thead><tbody>
        ${l.map(x => `<tr><td>${h(x.t)}</td><td class="aux">${x.n}</td><td class="aux">${fecha(x.u)}</td><td>${plata(x.ARS, 'ARS')}</td><td>${plata(x.USD, 'USD')}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td class="aux"></td><td class="aux"></td><td>${plata(suma(l, x => x.ARS), 'ARS')}</td><td>${plata(suma(l, x => x.USD), 'USD')}</td></tr></tfoot></table></div>
        <p class="sub">Neto de retenciones y gastos. Bull Market informa juntas la renta y la amortización de las ONs.</p></section>`;
    },
    datos() {
      const u = Nube.usuario();
      const man = P.filter(p => !['data912', 'Binance'].includes(D.precios[p.ticker]?.fuente) && p.clase !== 'Fondo' || !D.precios[p.ticker]);
      return `<section class="panel hoja"><h2>Copia de seguridad</h2><p>${u ? 'Aunque sincronices, conviene exportar una copia cada tanto.' : 'Los datos están guardados solo en este navegador. Exportá una copia cada vez que cargues movimientos.'}</p><div class="filtros"><button type="button" class="pri" data-exportar>Exportar copia</button><button type="button" data-importar>Importar copia</button><input type="file" id="archivo" accept=".json,application/json" hidden>${window.DATOS_INICIALES ? '<button type="button" data-restaurar>Volver a los datos importados</button>' : ''}</div></section>
        <section class="panel hoja"><h2>Efectivo en Bull Market</h2><dl><dt>Pesos</dt><dd>${plata(R.caja.ARS, 'ARS', 2)}</dd><dt>Dólares MEP</dt><dd>${plata(R.caja.USD, 'USD')}</dd><dt>Dólares cable</dt><dd>${plata(R.caja.CCL, 'CCL')}</dd></dl></section>
        <section class="panel hoja"><h2>Precios sin actualización automática</h2>${man.length ? `<div class="campos">${man.map(p => `<label>${h(p.ticker)} ($${Motor.divisor(p.clase) > 1 ? ' cada 100' : ''})<input type="number" step="any" min="0" data-precio="${h(p.ticker)}" value="${D.precios[p.ticker]?.precio ?? ''}"></label>`).join('')}</div>` : '<p>Todos tus activos tienen precio automático.</p>'}</section>`;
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
      <label data-c="cantidad"><span id="et-cantidad">Cantidad</span><input name="cantidad" type="number" step="any" min="0" value="${x.cuotasEst ? '' : x.cantidad || ''}"></label>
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
  // Los fondos se operan por importe. Si no se sabe la cantidad, se estima con el último valor de cuotaparte.
  const esFondo = f => opera(f.tipo.value) && f.clase.value === 'Fondo';
  function cuotas(f) {
    const tk = f.ticker.value.trim().toUpperCase(), imp = +f.importe.value || 0, c = +f.cantidad.value || 0, e = editando;
    if (c > 0) return { cantidad: c, est: false };
    if (e?.cuotasEst && e.ticker === tk && e.importe === imp && e.fecha === f.fecha.value) return { cantidad: e.cantidad, est: true };
    const v = D.precios[tk]; return v?.precio > 0 && imp > 0 && f.moneda.value === 'ARS' ? { cantidad: +(imp / v.precio).toFixed(6), est: true, valor: v } : { cantidad: 0 };
  }
  function campos() {
    const f = $('#form-mov').elements, t = f.tipo.value;
    const fondo = esFondo(f), ver = fondo ? ['ticker', 'clase', 'moneda', 'importe', 'cantidad', 'ccl'] : opera(t) ? ['ticker', 'clase', 'moneda', 'cantidad', 'precio', 'comision', 'ccl'] : t === 'SPLIT' ? ['ticker', 'factor'] : t === 'INICIAL' ? ['ticker', 'clase', 'cantidad', 'importe', 'ccl'] : t === 'DEPOSITO' || t === 'RETIRO' ? ['moneda', 'importe', 'ccl'] : ['ticker', 'moneda', 'importe', 'ccl'];
    $$('#form-mov [data-c]').forEach(e => e.hidden = !ver.includes(e.dataset.c)); $$('#form-mov [data-c]').forEach(e => e.style.display = e.hidden ? 'none' : '');
    const d = Motor.divisor(f.clase.value), b = (+f.cantidad.value || 0) * (+f.precio.value || 0) / d;
    $('#et-precio').textContent = d > 1 ? 'Precio cada 100' : 'Precio'; $('#et-importe').textContent = t === 'INICIAL' ? 'Costo total en pesos' : 'Importe';
    $('#et-cantidad').textContent = fondo ? 'Cuotapartes' : 'Cantidad'; f.cantidad.placeholder = fondo ? 'Opcional' : '';
    if (fondo) {
      const c = cuotas(f), imp = +f.importe.value || 0;
      $('#total').textContent = c.cantidad && imp ? `${c.est ? 'Aproximadamente ' : ''}${num(c.cantidad, 4)} cuotapartes a ${plata(imp / c.cantidad, f.moneda.value, 4)}${c.valor ? ', valor del ' + fecha(c.valor.fecha) : ''}.${c.est ? ' Cuando la orden se liquide, editá el movimiento y poné la cantidad real.' : ''}` : imp && f.ticker.value.trim() ? 'No hay un valor publicado para este fondo: completá las cuotapartes.' : '';
    } else if (opera(t)) { if (!comManual) f.comision.value = f.clase.value === 'Fondo' ? 0 : +(b * (f.clase.value === 'Cripto' ? 0.005 : D.comision)).toFixed(2); $('#total').textContent = b ? `${t === 'COMPRA' ? 'Pagás' : 'Cobrás'} ${plata(b + (t === 'COMPRA' ? 1 : -1) * (+f.comision.value || 0), f.moneda.value, 2)}` : ''; } else $('#total').textContent = '';
  }
  function enviar(ev) {
    ev.preventDefault(); const f = $('#form-mov').elements, t = f.tipo.value, tk = f.ticker.value.trim().toUpperCase(), err = s => { const e = $('.error', $('#form-mov')); e.textContent = s; Efectos.sacudir(e); };
    const n = k => +f[k].value || 0, conTicker = !['DEPOSITO', 'RETIRO'].includes(t);
    if (!f.fecha.value || f.fecha.value > hoy()) return err('Poné una fecha válida, que no sea futura.');
    if (conTicker && !tk) return err('Falta el activo.');
    const fondo = esFondo(f), cu = fondo ? cuotas(f) : null;
    if (fondo && !(n('importe') > 0)) return err('Falta el importe.');
    if (fondo && !cu.cantidad) return err('No hay un valor publicado para este fondo: completá las cuotapartes.');
    if (opera(t) && !fondo && !(n('cantidad') > 0 && n('precio') > 0)) return err('Completá cantidad y precio.');
    if (t === 'SPLIT' && !(n('factor') > 0)) return err('Falta el multiplicador.');
    if (t === 'INICIAL' && !(n('cantidad') > 0)) return err('Falta la cantidad.');
    if (t !== 'SPLIT' && !(n('ccl') > 0)) return err('Falta el dólar CCL del día.');
    if (!opera(t) && t !== 'SPLIT' && t !== 'INICIAL' && !n('importe')) return err('Falta el importe.');
    const clase = opera(t) || t === 'INICIAL' ? f.clase.value : D.activos[tk]?.clase || '', b = n('cantidad') * n('precio') / Motor.divisor(clase);
    let imp = n('importe'); if (['RETENCION', 'GASTO'].includes(t)) imp = -Math.abs(imp);
    const m = { ...(editando || { id: nuevoId(), caja: true, fuente: 'Carga manual' }), fecha: f.fecha.value, tipo: t, ticker: conTicker ? tk : '', clase: conTicker ? clase : '', moneda: t === 'INICIAL' ? 'ARS' : f.moneda.value, cantidad: opera(t) || t === 'INICIAL' ? n('cantidad') : 0, precio: opera(t) ? n('precio') : null, comision: opera(t) ? n('comision') : 0, importe: opera(t) ? b + (t === 'COMPRA' ? 1 : -1) * n('comision') : t === 'SPLIT' ? 0 : imp, ccl: n('ccl'), nota: f.nota.value.trim() };
    delete m.cuotasEst;
    if (fondo) { Object.assign(m, { cantidad: cu.cantidad, precio: imp / cu.cantidad, comision: 0, importe: imp }); if (cu.est) m.cuotasEst = true; }
    if (t === 'SPLIT') m.factor = n('factor'); if (t === 'INICIAL') m.sinCosto = !(imp > 0);
    if (!fondo && editando && t === editando.tipo && opera(t) && m.cantidad === editando.cantidad && m.precio === editando.precio && Math.abs(m.comision - editando.comision) < 0.006) { m.importe = editando.importe; m.comision = editando.comision; }
    if (!editando && clase === 'Cripto') m.caja = false; // la cripto no pasa por el efectivo de Bull
    const lista = editando ? D.movimientos.map(x => x.id === editando.id ? m : x) : [...D.movimientos, m];
    if (!aplicar(lista, err)) return;
    if (m.ticker && clase && !D.activos[m.ticker]) D.activos[m.ticker] = { clase, nombre: '' };
    if (opera(t) && !D.precios[m.ticker] && m.moneda === 'ARS') D.precios[m.ticker] = { precio: m.precio, fecha: m.fecha, fuente: 'manual' };
    guardar(); $('#dlg').close(); pintar(); Efectos.aviso('Movimiento guardado');
  }
  function aplicar(lista, err) {
    const antes = R.errores.length, r = Motor.procesar(lista, D.cajaInicial);
    if (r.errores.length > antes) { err('No se puede guardar: ' + r.errores[r.errores.length - 1].texto + '.'); return false; }
    D.movimientos = lista; return true;
  }

  /* ---------- nube ---------- */
  Nube.datos = () => D;
  Nube.recibir = n => {
    const antes = D; D = n; try { localStorage.setItem(CLAVE, JSON.stringify(D)); } catch (e) { D = antes; return false; }
    ui.sim = ui.sim && D.movimientos.length ? ui.sim : null;
    if ($('#dlg').open || $('#vista').contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) recalcular(); else pintar();
    if (!antes.movimientos.length) actualizar(); return true;
  };
  function pintarCuenta() {
    const u = Nube.usuario();
    $('#dlg-cuenta').innerHTML = u ? `<h2 id="cuenta-titulo">Tu cuenta</h2><p>Entraste como ${h(u)}. Lo que cargues acá aparece en tus otros dispositivos al abrir la app.</p><p class="sub" id="nube-detalle" role="status">${h(textoNube())}</p>
      <div class="acciones"><button type="button" data-cerrar>Cerrar</button><button type="button" data-salir>Cerrar sesión</button><button type="button" class="pri" data-sincronizar>Sincronizar ahora</button></div>`
      : `<h2 id="cuenta-titulo">Iniciar sesión</h2><p>Entrá con tu mail para ver lo mismo en la computadora y en el celular.</p><form id="form-nube"><label>Mail<input name="mail" type="email" autocomplete="username" required></label><label>Contraseña<input name="pass" type="password" autocomplete="current-password" required></label></form><p class="error" role="alert" id="nube-error">${h(Nube.error)}</p>
      <div class="acciones"><button type="button" data-cerrar>Cancelar</button><button type="submit" form="form-nube" class="pri">Entrar</button></div>`;
  }
  Nube.avisar = () => {
    const c = $('#btn-cuenta'), u = Nube.usuario(); c.hidden = !Nube.lista; c.classList.toggle('dentro', !!u); c.classList.toggle('falla', !!u && !!Nube.error);
    c.setAttribute('aria-label', u ? 'Tu cuenta' : 'Iniciar sesión'); c.title = u ? 'Tu cuenta' : 'Iniciar sesión';
    const b = $('#nube-estado'); b.hidden = !Nube.lista || !Nube.usuario() && !Nube.error; b.textContent = textoNube();
    const d = $('#nube-detalle'); if (d) { if (Nube.usuario()) d.textContent = textoNube(); else pintarCuenta(); }
  };
  async function entrar(f) {
    const b = $('[form=form-nube]'), err = $('#nube-error'), mail = f.elements.mail.value.trim(), pass = f.elements.pass.value; b.disabled = true; err.textContent = '';
    try { await Nube.entrar(mail, pass); Nube.error = ''; $('#dlg-cuenta').close(); pintar(); await Nube.sincronizar(); if (!Nube.error) Efectos.aviso('Sincronización lista'); }
    catch (e) { err.textContent = e.message; Efectos.sacudir(err); b.disabled = false; }
  }
  // Al salir se sube lo que falte y se borran los datos de este dispositivo
  async function cerrarSesion(b) {
    b.disabled = true; await Nube.sincronizar(); while (Nube.enCurso) await new Promise(r => setTimeout(r, 200));
    b.disabled = false; if (!Nube.usuario()) return pintarCuenta();
    const n = Nube.pendientes();
    if (!confirm(n ? `${n === 1 ? 'Hay 1 cambio que no se pudo subir y se pierde' : `Hay ${n} cambios que no se pudieron subir y se pierden`} si cerrás sesión ahora. ¿Cerrar sesión igual?` : 'Tus datos se borran de este dispositivo y siguen en la nube. Para verlos, volvé a entrar. ¿Cerrar sesión?')) return;
    D = { ...vacio(), revision: window.DATOS_INICIALES?.revision || 1 }; ui.sim = null;
    localStorage.setItem(CLAVE, JSON.stringify(D)); localStorage.removeItem(CLAVE + '-anterior');
    const fin = Nube.salir(); $('#dlg-cuenta').close(); Nube.avisar(); pintar(); actualizar(); await fin;
  }
  // Si se cerró sesión en otra pestaña, esta también deja de mostrar los datos
  addEventListener('storage', e => { if (e.key === 'mis-inversiones-sesion' && !e.newValue) location.reload(); });
  addEventListener('online', () => Nube.sincronizar());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && D) Nube.sincronizar(); else if (Nube.reloj) { clearTimeout(Nube.reloj); Nube.reloj = 0; Nube.sincronizar(); } });

  /* ---------- precios ---------- */
  async function actualizar() {
    const b = $('#btn-precios'); b.disabled = true; b.lastChild.textContent = 'Actualizando';
    try {
      const fs = Object.keys(D.ccl).sort(), x = await Precios.actualizar(fs[fs.length - 1] || '2020-01-01', D.cclActual.valor);
      const usar = new Set([...Object.keys(D.activos), ...D.movimientos.map(m => m.ticker)]);
      for (const t in x.precios) if (usar.has(t)) D.precios[t] = x.precios[t];
      if (x.cclActual) D.cclActual = x.cclActual; Object.assign(D.ccl, x.cclNuevo);
      if (x.fallas.length < 9) D.preciosAl = x.ahora;
      if (ui.sim) { ui.sim.pv = ui.sim.pvManual ? ui.sim.pv : null; ui.sim.pc = ui.sim.pcManual ? ui.sim.pc : null; }
      guardar(); if (!$('#dlg').open && !$('#vista').contains(document.activeElement)) pintar(); else recalcular();
      if (x.fallas.length) $('#estado-precios').textContent += '. Sin respuesta: ' + [...new Set(x.fallas)].join(', ');
    } finally { b.disabled = false; b.lastChild.textContent = 'Actualizar precios'; }
  }

  const ponerTema = t => { document.documentElement.dataset.tema = t; const b = $('#btn-tema'); b.title = t === 'oscuro' ? 'Pasar a modo claro' : 'Pasar a modo oscuro'; b.setAttribute('aria-label', b.title); };
  ponerTema(document.documentElement.dataset.tema || 'claro');
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', e => { let g = null; try { g = localStorage.getItem('mis-inversiones-tema'); } catch (x) { } if (!g) ponerTema(e.matches ? 'oscuro' : 'claro'); });
  // Abre o cierra el detalle sin volver a dibujar la tabla, para que se despliegue con suavidad
  const alternar = t => {
    const cerrar = $('tr.detalle[data-abierto=true]'), fila = $(`tr[data-fila="${CSS.escape(t)}"]`), abrir = ui.abierto !== t; ui.abierto = abrir ? t : null;
    $$('[data-abrir]').forEach(b => b.setAttribute('aria-expanded', b.dataset.abrir === ui.abierto));
    if (cerrar) { cerrar.dataset.abierto = false; setTimeout(() => cerrar.remove(), 260); }
    if (abrir && fila) { fila.insertAdjacentHTML('afterend', detalle(P.find(p => p.ticker === t), false)); const n = fila.nextElementSibling; n.offsetWidth; n.dataset.abierto = true; }
  };
  const abrirFund = t => { ui.fundAbierto = ui.fundAbierto === t ? null : t; pintar(); $(`[data-fund-abrir="${CSS.escape(t)}"]`).focus({ preventScroll: true }); };
  addEventListener('resize', marcar); celu.addEventListener('change', () => { if (!$('#vista').contains(document.activeElement)) pintar(); });
  document.fonts?.ready.then(marcar);

  const menu = si => { ui.menu = si; $('#nav').classList.toggle('abierto', si); $('#nav .mas').setAttribute('aria-expanded', si); };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ui.menu) { menu(false); $('#nav .mas').focus(); } });

  /* ---------- eventos ---------- */
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (ui.menu && !e.target.closest('#nav')) menu(false); if (!b) { const f = e.target.closest('tr[data-fila],tr[data-fund-fila]'); if (f && !String(getSelection())) f.dataset.fila ? alternar(f.dataset.fila) : abrirFund(f.dataset.fundFila); return; } const d = b.dataset;
    if (b.id === 'btn-precios') actualizar();
    else if (d.moneda) { ui.moneda = d.moneda; pintar(); }
    else if (b.id === 'btn-tema') { const t = document.documentElement.dataset.tema === 'oscuro' ? 'claro' : 'oscuro'; try { localStorage.setItem('mis-inversiones-tema', t); } catch (x) { } Efectos.tema(() => ponerTema(t)); }
    else if ('menu' in d) menu(!ui.menu);
    else if (d.ir) { ui.vista = 'tenencia'; ui.abierto = d.ir; ui.busca = ui.clase = ''; pintar(); $('#tip').hidden = true; const f = $(`[data-abrir="${CSS.escape(d.ir)}"]`); f.focus({ preventScroll: true }); f.closest('tr').scrollIntoView({ block: 'center' }); }
    else if ('clase' in d) { ui.clase = d.clase; pintar(); $(`[data-clase="${d.clase}"]`).focus(); }
    else if (d.abrir) alternar(d.abrir);
    else if (d.fundAbrir) abrirFund(d.fundAbrir);
    else if (d.fund) { ui.fund = d.fund; ui.fundAbierto = null; ui.lim = 100; pintar(); $(`[data-fund="${d.fund}"]`).focus(); }
    else if (d.fundIr) { ui.vista = 'fundamentos'; ui.fund = 'tuyos'; ui.fundAbierto = d.fundIr; ui.busca = ''; pintar(); const f = $(`[data-fund-abrir="${CSS.escape(d.fundIr)}"]`); f.focus({ preventScroll: true }); f.closest('tr').scrollIntoView({ block: 'center' }); }
    else if (d.ver) { ui.vista = 'movimientos'; ui.busca = d.ver; ui.tipo = ui.clase = ''; ui.lim = 100; pintar(); scrollTo(0, 0); }
    else if (d.vista) { ui.menu = false; ui.abierto = null; scrollTo(0, 0); ui.vista = d.vista; ui.busca = ui.tipo = ui.clase = ''; ui.lim = 100; pintar(); }
    else if (d.orden) { ui.dir = ui.orden === d.orden ? -ui.dir : d.orden === 'ticker' ? 1 : -1; ui.orden = d.orden; const k = d.orden; Efectos.reordenar(() => $$('tr[data-fila]'), pintar); $(`[data-orden="${k}"]`).focus({ preventScroll: true }); }
    else if (d.simular) { ui.sim = { de: d.simular, a: '', modo: 'cantidad', valor: R.pos[d.simular].cantidad }; ui.vista = 'simulador'; pintar(); scrollTo(0, 0); }
    else if ('registrarSim' in d) registrarSim();
    else if ('nuevo' in d) abrir();
    else if (d.editar) abrir(D.movimientos.find(m => m.id === d.editar));
    else if ('cerrar' in d) b.closest('dialog').close();
    else if ('cuenta' in d) { pintarCuenta(); $('#dlg-cuenta').showModal(); }
    else if ('borrar' in d) { if (confirm('¿Eliminar este movimiento de la app?') && aplicar(D.movimientos.filter(m => m.id !== editando.id), s => { $('.error', $('#form-mov')).textContent = s; })) { guardar(); $('#dlg').close(); pintar(); Efectos.aviso('Movimiento eliminado'); } }
    else if ('mas' in d) { ui.lim += 200; pintar(); }
    else if ('sincronizar' in d) Nube.sincronizar();
    else if ('salir' in d) cerrarSesion(b);
    else if ('exportar' in d) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(D)], { type: 'application/json' })); a.download = `mis-inversiones-${hoy()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
    else if ('importar' in d) $('#archivo').click();
    else if ('restaurar' in d) { if (confirm('Se pierden los movimientos que cargaste a mano en la app' + (Nube.usuario() ? ', también en tus otros dispositivos' : '') + '. ¿Seguir?')) { D = structuredClone(window.DATOS_INICIALES); guardar(); pintar(); actualizar(); } }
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
    if (t.id === 'f-clase') { ui.clase = t.value; pintar(); } else if (t.id === 'f-tipo') { ui.tipo = t.value; pintar(); } else if (t.id === 'f-fund') { ui.fundOrden = t.value; pintar(); $('#f-fund').focus(); } else if (t.id === 'f-anio') { ui.anio = t.value; pintar(); }
    else if (t.dataset.precio && +t.value > 0) { D.precios[t.dataset.precio] = { precio: +t.value, fecha: hoy(), fuente: 'manual' }; guardar(); recalcular(); }
    else if (t.id === 'archivo' && t.files[0]) t.files[0].text().then(x => { const n = JSON.parse(x); if (n.version !== 1 || !Array.isArray(n.movimientos) || !n.ccl || !n.precios || !n.activos) throw 0; if (confirm(`La copia tiene ${n.movimientos.length} movimientos y reemplaza los datos actuales${Nube.usuario() ? ', también en tus otros dispositivos' : ''}. ¿Seguir?`)) { D = n; guardar(); pintar(); } }).catch(() => alert('Ese archivo no es una copia válida de la app.')).finally(() => { t.value = ''; });
  });
  $('#form-mov').addEventListener('submit', enviar);
  document.addEventListener('submit', e => { if (e.target.id === 'form-nube') { e.preventDefault(); entrar(e.target); } });
  const tip = $('#tip'), mostrar = (el, x, y) => { tip.hidden = !el; if (el) { tip.textContent = el.dataset.tip; tip.style.left = Math.max(8, Math.min(x + 12, innerWidth - tip.offsetWidth - 8)) + 'px'; tip.style.top = (y + 16 + tip.offsetHeight > innerHeight ? y - tip.offsetHeight - 10 : y + 16) + 'px'; } };
  document.addEventListener('pointermove', e => mostrar(e.target.closest?.('[data-tip]'), e.clientX, e.clientY));
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) { const r = el.getBoundingClientRect(); mostrar(el, r.left + 110, r.top + 10); } else tip.hidden = true; });

  const previo = cargar(); if (!previo) Nube.olvidar();
  D = previo || (window.DATOS_INICIALES ? structuredClone(window.DATOS_INICIALES) : vacio());
  pintar(); actualizar(); Nube.avisar(); Nube.sincronizar();
})();
