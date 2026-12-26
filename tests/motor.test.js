const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const M = require('../js/motor.js');
const mov = (fecha, tipo, cantidad, importe, extra = {}) => ({ fecha, tipo, ticker: 'X', clase: 'CEDEAR', cantidad, importe, moneda: 'ARS', ccl: 1000, ...extra });
const cerca = (a, b, t = 0.01) => assert.ok(Math.abs(a - b) <= t, `${a} != ${b}`);

test('PPP: cantidades iguales y distintas', () => {
  cerca(M.valuar(M.procesar([mov('2026-01-01', 'COMPRA', 1, 5), mov('2026-01-02', 'COMPRA', 1, 15)]).pos.X, 12, 1000).ppcARS, 10);
  cerca(M.valuar(M.procesar([mov('2026-01-01', 'COMPRA', 10, 50), mov('2026-01-02', 'COMPRA', 2, 30)]).pos.X, 12, 1000).ppcARS, 6.667);
});
test('una venta parcial realiza ganancia y no cambia el PPC', () => {
  const r = M.procesar([mov('2026-01-01', 'COMPRA', 10, 100), mov('2026-02-01', 'VENTA', 4, 48)]);
  cerca(r.ventas[0].gananciaARS, 8); cerca(r.pos.X.costoARS / r.pos.X.cantidad, 10); assert.equal(r.pos.X.cantidad, 6);
});
test('puede haber ganancia en pesos y pérdida en dólares', () => {
  const v = M.procesar([mov('2026-01-01', 'COMPRA', 1, 1000), mov('2026-02-01', 'VENTA', 1, 1500, { ccl: 2000 })]).ventas[0];
  cerca(v.gananciaARS, 500); cerca(v.gananciaUSD, -0.25);
});
test('split conserva el costo; vender de más es error', () => {
  const r = M.procesar([mov('2026-01-01', 'COMPRA', 2, 100), { fecha: '2026-01-05', tipo: 'SPLIT', ticker: 'X', factor: 10 }, mov('2026-02-01', 'VENTA', 21, 1)]);
  assert.equal(r.pos.X.cantidad, 20); assert.equal(r.pos.X.costoARS, 100); assert.equal(r.errores.length, 1);
});
test('compra y venta el mismo día se ordenan bien; vender todo cierra la posición', () => {
  const r = M.procesar([mov('2026-01-01', 'VENTA', 3, 40), mov('2026-01-01', 'COMPRA', 3, 30)]);
  assert.equal(r.errores.length, 0); assert.equal(r.pos.X, undefined); cerca(r.ventas[0].gananciaARS, 10);
});
test('costo desconocido no inventa ganancia', () => {
  const r = M.procesar([mov('2026-01-01', 'INICIAL', 1, 0, { sinCosto: true }), mov('2026-02-01', 'VENTA', 1, 40)]);
  assert.equal(r.ventas[0].gananciaARS, null);
});
test('ONs y bonos se valúan cada 100 nominales', () => {
  cerca(M.valuar({ clase: 'ON', cantidad: 10, costoARS: 100, costoUSD: 1 }, 158390, 1000).valorARS, 15839);
});
test('caja en tres monedas', () => {
  const r = M.procesar([mov('2026-01-01', 'DEPOSITO', 0, 100, { caja: true }), mov('2026-01-02', 'COMPRA', 1, 60, { caja: true }), mov('2026-01-03', 'DIVIDENDO', 0, 2, { caja: true, moneda: 'CCL' }), mov('2026-01-03', 'RETIRO', 0, 10, { caja: true }), mov('2026-01-04', 'RETIRO', 0, -5, { caja: true })], { ARS: 1 });
  assert.deepEqual(r.caja, { ARS: 26, USD: 0, CCL: 2 });
});
test('simulador: comisiones, enteros, sobrante y nuevo PPC', () => {
  const o = { clase: 'CEDEAR', cantidad: 10, costoARS: 500, costoUSD: 0.5 };
  const s = M.simular({ origen: o, precioVenta: 100, objetivo: { monto: 550 }, destino: { cantidad: 1, costoARS: 40, costoUSD: 0.04 }, claseDestino: 'CEDEAR', precioCompra: 60, comision: 0.01, ccl: 1000 });
  assert.equal(s.cantidad, 5); cerca(s.neto, 495); cerca(s.gananciaARS, 245); assert.equal(s.compra.cantidad, 8);
  cerca(s.compra.total, 484.8); cerca(s.compra.sobra, 10.2); cerca(s.compra.ppcARS, 58.31);
  const t = M.simular({ origen: o, precioVenta: 100, objetivo: { monto: 5000 }, precioCompra: 0, comision: 0, ccl: 1000 });
  assert.equal(t.cantidad, 10); assert.ok(t.limitada);
});
test('cripto: fracciones en el motor y en el simulador', () => {
  const r = M.procesar([mov('2026-01-01', 'COMPRA', 0.00311937, 250000, { clase: 'Cripto' }), mov('2026-02-01', 'VENTA', 0.001, 90000, { clase: 'Cripto' })]);
  cerca(r.pos.X.cantidad, 0.00211937, 1e-12); cerca(r.ventas[0].gananciaARS, 90000 - 250000 / 3.11937);
  const s = M.simular({ origen: { clase: 'Cripto', cantidad: 0.01, costoARS: 1, costoUSD: 1 }, precioVenta: 1e8, objetivo: { monto: 250000 }, claseDestino: 'Cripto', precioCompra: 1e6, comision: 0, ccl: 1000 });
  cerca(s.cantidad, 0.0025, 1e-12); cerca(s.compra.cantidad, 0.25, 1e-12);
});
