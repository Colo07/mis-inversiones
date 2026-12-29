const test = require('node:test'), assert = require('node:assert');
const N = require('../js/nube.js');
const mov = (id, importe = 1) => ({ id, fecha: '2026-01-01', tipo: 'COMPRA', ticker: 'X', cantidad: 1, importe });
const datos = (...movimientos) => ({ version: 1, comision: 0.01, cajaInicial: { ARS: 5 }, activos: { X: { clase: 'CEDEAR', nombre: '' } }, precios: { X: { precio: 1, fuente: 'data912' }, Z: { precio: 9, fuente: 'manual' } }, movimientos });
const vacio = () => ({ version: 1, comision: 0.00665, cajaInicial: { ARS: 0 }, activos: {}, precios: {}, movimientos: [] });
// Nube en memoria. Devuelve las claves en otro orden, como jsonb.
const nube = () => { const f = new Map(); return { f, sinc(d) { const r = N.fusionar(d.D, d.base, [...f].map(([id, datos]) => ({ id, datos }))); r.subir.forEach(x => { f.set(x.id, x.datos && Object.fromEntries(Object.entries(x.datos).reverse())); r.base[x.id] = x.datos && N.canon(x.datos); }); d.D = r.D; d.base = r.base; return r.subir.length; } }; };
const ids = d => d.D.movimientos.map(m => m.id).sort().join();

test('la computadora sube todo y un celular vacío lo recibe', () => {
  const n = nube(), pc = { D: datos(mov('1'), mov('2')), base: {} }, cel = { D: vacio(), base: {} };
  assert.equal(n.sinc(cel), 0); n.sinc(pc); assert.ok(!n.f.has('p:X') && n.f.has('p:Z'));
  assert.equal(n.sinc(pc), 0); assert.equal(n.sinc(cel), 0);
  assert.equal(ids(cel), '1,2'); assert.equal(cel.D.cajaInicial.ARS, 5); assert.equal(cel.D.precios.Z.precio, 9); assert.equal(cel.D.comision, 0.01);
});
test('altas en los dos lados se juntan; las bajas y ediciones se propagan', () => {
  const n = nube(), a = { D: datos(mov('1'), mov('2')), base: {} }, b = { D: vacio(), base: {} }; n.sinc(a); n.sinc(b);
  a.D = { ...a.D, movimientos: [...a.D.movimientos, mov('3')] }; b.D = { ...b.D, movimientos: [mov('1', 50), mov('4')] };
  n.sinc(a); n.sinc(b); n.sinc(a);
  assert.equal(ids(a), '1,3,4'); assert.equal(ids(b), '1,3,4'); assert.equal(a.D.movimientos.find(m => m.id === '1').importe, 50); assert.equal(n.sinc(a) + n.sinc(b), 0);
});
test('conflictos: gana la última edición y una edición le gana a un borrado', () => {
  const n = nube(), a = { D: datos(mov('1'), mov('2')), base: {} }, b = { D: vacio(), base: {} }; n.sinc(a); n.sinc(b);
  a.D = { ...a.D, movimientos: [mov('1', 10), mov('2', 7)] }; b.D = { ...b.D, movimientos: [mov('1', 20)] };
  n.sinc(a); n.sinc(b); n.sinc(a);
  for (const d of [a, b]) { assert.equal(ids(d), '1,2'); assert.deepEqual(d.D.movimientos.map(m => [m.id, m.importe]).sort(), [['1', 20], ['2', 7]]); }
});
test('una copia vieja al conectarse por primera vez no pisa ni revive nada', () => {
  const n = nube(), a = { D: datos(mov('1'), mov('2')), base: {} }; n.sinc(a);
  a.D = { ...a.D, movimientos: [mov('1', 99)] }; n.sinc(a);
  const viejo = { D: datos(mov('1'), mov('2'), mov('5')), base: {} }; n.sinc(viejo); n.sinc(a);
  assert.equal(ids(viejo), '1,5'); assert.equal(ids(a), '1,5'); assert.equal(a.D.movimientos.find(m => m.id === '1').importe, 99);
});
test('un dispositivo que quedó sin datos no borra la nube', () => {
  const n = nube(), a = { D: datos(mov('1')), base: {} }; n.sinc(a); a.D = vacio(); n.sinc(a); assert.ok(n.f.get('m:1'));
});
