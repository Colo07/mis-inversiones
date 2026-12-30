const test = require('node:test'), assert = require('node:assert');
const { calcular } = require('../js/fundamentos.js');
const e = (x = {}) => ({ us: 'X', neto: 100, netoAntes: 90, ventas: 1000, ventasAntes: 900, acciones: 10, precio: 200, pe5: 20, ps5: 2, ...x });
test('barata, normal y cara contra su propia historia', () => {
  assert.equal(calcular(e()).sello, 'normal'); assert.equal(calcular(e(), 150).sello, 'barata'); assert.equal(calcular(e(), 260).sello, 'cara'); assert.equal(calcular(e(), 260).pe, 26);
});
test('con pérdidas compara por ventas y nunca muestra precio/ganancia', () => {
  const c = calcular(e({ neto: -50 })); assert.equal(c.pe, null); assert.equal(c.base, 'ventas'); assert.ok(c.avisos[0].includes('Perdió'));
});
test('un salto de precio compatible con un split no cambia la valuación', () => {
  const c = calcular(e(), 20); assert.equal(c.precio, 200); assert.equal(c.enVivo, false);
});
test('sin historia o sin acciones no dice cara ni barata', () => {
  assert.equal(calcular(e({ pe5: undefined })).sello, null); assert.equal(calcular(e({ acciones: undefined })).sello, null);
});
test('datos faltantes no se toman como cero', () => {
  const c = calcular(e({ ventasAntes: undefined, netoAntes: -5 })); assert.equal(c.crece, null); assert.equal(c.creceNeto, null); assert.equal(c.neta, null);
});
test('avisa si la ganancia cae o la deuda es alta', () => {
  assert.ok(calcular(e({ netoAntes: 200 })).avisos[0].includes('cayó')); assert.ok(calcular(e({ deuda: 900, caja: 100, libre: 100 })).avisos.some(a => a.includes('5 años')));
});
test('avisa cuando la ganancia supera a la del negocio', () => {
  assert.ok(calcular(e({ oper: 80 })).avisos.some(a => a.includes('no viene del negocio'))); assert.equal(calcular(e({ oper: 130 })).avisos.length, 0);
});
