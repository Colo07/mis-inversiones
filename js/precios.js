/* Precios desde fuentes públicas gratuitas. No se envía ningún dato personal: solo se piden listas completas. */
(function () {
  const FONDOS = { BULMAAA: 'Bull Market Acciones Argentinas - Clase A', CONIOLA: 'Adcap Acciones - Clase A', RJMULIA: 'Delta Multimercado I - Clase A' };
  // Cripto: precio en dólares de Binance, pasado a pesos al CCL
  const CRIPTO = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'DOT', 'LTC', 'TRX', 'AVAX', 'LINK'];
  const pedir = async u => {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
    try { const r = await fetch(u, { signal: c.signal, referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); }
  };
  window.Precios = {
    async actualizar(ultimaFechaCCL, cclPrevio) {
      const precios = {}, fallas = [], cclNuevo = {}, usd = {}; let cclActual = null; const ahora = new Date().toISOString();
      const intento = (nombre, p) => p.catch(() => fallas.push(nombre));
      const lista = (n, ruta) => intento(n, pedir('https://data912.com/live/' + ruta).then(l => l.forEach(x => { if (x.c > 0) precios[x.symbol] = { precio: x.c, fecha: ahora, fuente: 'data912' }; })));
      const fondos = h => intento('fondos', pedir(`https://api.argentinadatos.com/v1/finanzas/fci/${h}/ultimo`).then(l => {
        for (const [t, n] of Object.entries(FONDOS)) { const f = l.find(x => x.fondo === n); if (f && f.vcp > 0) precios[t] = { precio: f.vcp / 1000, fecha: f.fecha, fuente: 'argentinadatos' }; }
      }));
      await Promise.all([
        lista('CEDEARs', 'arg_cedears'), lista('acciones', 'arg_stocks'), lista('ONs', 'arg_corp'), lista('bonos', 'arg_bonds'),
        fondos('rentaVariable'), fondos('rentaMixta'),
        intento('cripto', pedir('https://api.binance.com/api/v3/ticker/price?symbols=' + encodeURIComponent(JSON.stringify(CRIPTO.map(c => c + 'USDT')))).then(l => l.forEach(x => { if (+x.price > 0) usd[x.symbol.slice(0, -4)] = +x.price; }))),
        intento('dólar CCL', pedir('https://dolarapi.com/v1/dolares/contadoconliqui').then(d => { if (d.venta > 0) cclActual = { valor: d.venta, fecha: d.fechaActualizacion }; })),
        intento('CCL histórico', pedir('https://api.argentinadatos.com/v1/cotizaciones/dolares/contadoconliqui').then(l => l.forEach(x => { if (x.fecha > ultimaFechaCCL && x.venta > 0) cclNuevo[x.fecha] = x.venta; })))
      ]);
      const ccl = cclActual?.valor || cclPrevio;
      if (usd.BTC) usd['BTC-BINANCE'] = usd.BTC;
      if (ccl > 0) for (const t in usd) if (!precios[t]) precios[t] = { precio: usd[t] * ccl, fecha: ahora, fuente: 'Binance' };
      return { precios, cclActual, cclNuevo, fallas, ahora };
    }
  };
})();
