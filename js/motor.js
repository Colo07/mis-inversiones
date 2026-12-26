/* Motor de cálculo: precio promedio ponderado (PPP) en pesos y en dólares CCL.
   No toca la pantalla ni la red, así se puede testear con Node. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Motor = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  const EPS = 1e-6;
  const ORDEN = { INICIAL: 0, SPLIT: 1, DEPOSITO: 2, COMPRA: 3, VENTA: 4 };
  const INGRESOS = ['DIVIDENDO', 'RENTA', 'RETENCION', 'GASTO'];
  // Bonos y ONs cotizan cada 100 nominales
  const divisor = clase => (clase === 'Bono' || clase === 'ON' ? 100 : 1);
  const aARS = (m, x) => (m.moneda === 'ARS' ? x : x * m.ccl);
  const aUSD = (m, x) => (m.moneda === 'ARS' ? x / m.ccl : x);

  function ordenar(movs) {
    return movs.map((m, i) => [m, i]).sort(([a, i], [b, j]) =>
      a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 :
        (ORDEN[a.tipo] ?? 5) - (ORDEN[b.tipo] ?? 5) || i - j).map(x => x[0]);
  }

  function procesar(movs, cajaInicial) {
    const pos = {}, ventas = [], ingresos = [], errores = [];
    const caja = Object.assign({ ARS: 0, USD: 0, CCL: 0 }, cajaInicial);
    const nueva = m => ({ ticker: m.ticker, clase: m.clase, cantidad: 0, costoARS: 0, costoUSD: 0, estimado: false, sinCosto: false });
    for (const m of ordenar(movs)) {
      if (m.tipo !== 'SPLIT' && m.tipo !== 'INICIAL' && !(m.ccl > 0)) { errores.push({ m, texto: 'Falta el dólar CCL del día' }); continue; }
      if (m.tipo === 'COMPRA' || m.tipo === 'INICIAL') {
        const p = pos[m.ticker] || (pos[m.ticker] = nueva(m));
        p.cantidad += m.cantidad;
        p.costoARS += aARS(m, m.importe);
        p.costoUSD += aUSD(m, m.importe);
        if (m.estimado) p.estimado = true;
        if (m.sinCosto) p.sinCosto = true;
      } else if (m.tipo === 'VENTA') {
        const p = pos[m.ticker];
        if (!p || p.cantidad + EPS < m.cantidad) {
          errores.push({ m, texto: `Venta de ${m.cantidad} ${m.ticker} con tenencia de ${p ? p.cantidad : 0}` }); continue;
        }
        const f = m.cantidad / p.cantidad;
        const v = { m, ticker: m.ticker, clase: p.clase, fecha: m.fecha, cantidad: m.cantidad, estimado: p.estimado, sinCosto: p.sinCosto, netoARS: aARS(m, m.importe), netoUSD: aUSD(m, m.importe), costoARS: null, costoUSD: null, gananciaARS: null, gananciaUSD: null };
        if (!p.sinCosto) {
          v.costoARS = p.costoARS * f; v.costoUSD = p.costoUSD * f;
          v.gananciaARS = v.netoARS - v.costoARS; v.gananciaUSD = v.netoUSD - v.costoUSD;
        }
        ventas.push(v);
        p.cantidad -= m.cantidad; p.costoARS -= p.costoARS * f; p.costoUSD -= p.costoUSD * f;
        if (p.cantidad < EPS) delete pos[m.ticker];
      } else if (m.tipo === 'SPLIT') {
        if (pos[m.ticker]) pos[m.ticker].cantidad *= m.factor;
      } else if (INGRESOS.includes(m.tipo)) {
        ingresos.push({ m, ticker: m.ticker, fecha: m.fecha, tipo: m.tipo, ARS: aARS(m, m.importe), USD: aUSD(m, m.importe) });
      }
      if (m.caja && m.tipo !== 'SPLIT' && m.tipo !== 'INICIAL') caja[m.moneda] += (m.tipo === 'COMPRA' || (m.tipo === 'RETIRO' && m.importe > 0)) ? -m.importe : m.importe;
    }
    return { pos, ventas, ingresos, caja, errores };
  }

  function valuar(p, precio, ccl) {
    const d = divisor(p.clase), ok = precio != null && ccl > 0;
    const valorARS = ok ? p.cantidad * precio / d : null, valorUSD = ok ? valorARS / ccl : null;
    const g = ok && !p.sinCosto;
    return Object.assign({}, p, {
      precio, valorARS, valorUSD,
      ppcARS: p.sinCosto ? null : p.costoARS / p.cantidad * d,
      ppcUSD: p.sinCosto ? null : p.costoUSD / p.cantidad * d,
      gananciaARS: g ? valorARS - p.costoARS : null,
      gananciaUSD: g ? valorUSD - p.costoUSD : null,
      pctARS: g && p.costoARS ? valorARS / p.costoARS - 1 : null,
      pctUSD: g && p.costoUSD ? valorUSD / p.costoUSD - 1 : null
    });
  }

  /* Vender X y comprar Y. objetivo: {monto} en pesos o {cantidad}. */
  function simular({ origen, precioVenta, objetivo, destino, claseDestino, precioCompra, comision, ccl }) {
    const dv = divisor(origen.clase), dc = divisor(claseDestino);
    const entero = (x, clase) => clase === 'Fondo' || clase === 'Cripto' ? x : Math.floor(x + EPS);
    const pedida = objetivo.cantidad != null ? objetivo.cantidad : objetivo.monto * dv / precioVenta;
    const cantidad = Math.min(entero(pedida, origen.clase), origen.cantidad);
    if (!(cantidad > 0)) return null;
    const bruto = cantidad * precioVenta / dv, comVenta = bruto * comision, neto = bruto - comVenta;
    const f = cantidad / origen.cantidad;
    const costoARS = origen.sinCosto ? null : origen.costoARS * f, costoUSD = origen.sinCosto ? null : origen.costoUSD * f;
    const r = {
      cantidad, limitada: entero(pedida, origen.clase) > origen.cantidad + EPS, bruto, comVenta, neto, netoUSD: neto / ccl, costoARS, costoUSD,
      gananciaARS: costoARS == null ? null : neto - costoARS, gananciaUSD: costoUSD == null ? null : neto / ccl - costoUSD,
      quedan: origen.cantidad - cantidad, estimado: origen.estimado
    };
    if (precioCompra > 0) {
      const c = entero(neto * dc / (precioCompra * (1 + comision)), claseDestino);
      const b = c * precioCompra / dc, com = b * comision, total = b + com;
      const d = destino || { cantidad: 0, costoARS: 0, costoUSD: 0 };
      const q = d.cantidad + c;
      r.compra = {
        cantidad: c, bruto: b, comision: com, total, sobra: neto - total, cantidadFinal: q,
        ppcAntes: d.cantidad && !d.sinCosto ? d.costoARS / d.cantidad * dc : null,
        ppcARS: q && !d.sinCosto ? (d.costoARS + total) / q * dc : null,
        ppcUSD: q && !d.sinCosto ? (d.costoUSD + total / ccl) / q * dc : null
      };
      r.costoRotacion = comVenta + com;
    }
    return r;
  }

  return { procesar, valuar, simular, divisor, ordenar, INGRESOS };
});
