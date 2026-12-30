import unittest
from datetime import date, timedelta
from actualizar import *

H = date.today(); Q = [(H - timedelta(days=60 + 91 * i)).isoformat() for i in range(28)]   # fines de trimestre
def dur(i0, i1, v, filed=None, form="10-Q"): return dict(start=(F(Q[i0]) + timedelta(days=1)).isoformat(), end=Q[i1], val=v, filed=filed or (F(Q[i1]) + timedelta(days=30)).isoformat(), form=form)
def serie(f):
    """Trimestre i vale f(i). Cierre anual en los i = 2, 6, 10... y acumulados intermedios."""
    r = []
    for a in range(2, 23, 4):
        r.append(dur(a + 4, a, sum(f(j) for j in range(a, a + 4)), form="10-K"))
        for k in (1, 2, 3):
            if a - k >= 0: r.append(dur(a, a - k, sum(f(j) for j in range(a - k, a))))
    return r
def facts(neto, ventas, acc=1e7, extra=None, unidad="USD", form=None):
    g = {"NetIncomeLoss": {"units": {unidad: serie(neto)}}, "Revenues": {"units": {unidad: serie(ventas)}}, "WeightedAverageNumberOfDilutedSharesOutstanding": {"units": {"shares": serie(lambda i: acc / 4)}}}
    for x in g["WeightedAverageNumberOfDilutedSharesOutstanding"]["units"]["shares"]: x["val"] = acc
    if form:
        for x in g["NetIncomeLoss"]["units"][unidad]: x["form"] = form
    if acc == 1e7:                                  # montos en millones, para que la empresa tenga un tamanio real
        for k in ("NetIncomeLoss", "Revenues"):
            for x in g[k]["units"][unidad]: x["val"] *= 1e6
    g.update(extra or {}); return {"facts": {"us-gaap": g}}
MES = [((H - timedelta(days=30 * i)).isoformat(), 80.) for i in range(60, -1, -1)]

class T(unittest.TestCase):
    def test_doce_meses(self):
        self.assertEqual(doce_meses(serie(lambda i: 100 - i)), (100 + 99 + 98 + 97, Q[0]))
    def test_sin_acumulado_anterior_no_inventa(self):
        self.assertIsNone(doce_meses([dur(6, 2, 400), dur(2, 1, 100)]))
    def test_correccion_posterior_manda_y_no_se_usa_antes(self):
        s = [dur(6, 2, 400, "2020-01-01"), dur(6, 2, 390, "2021-01-01")]
        self.assertEqual(doce_meses(s)[0], 390); self.assertEqual(doce_meses(s, publicado="2020-06-01")[0], 400)
    def test_valuacion_y_mediana(self):
        r = analizar(facts(lambda i: 25, lambda i: 100), MES)
        self.assertEqual((r["neto"], r["ventas"], r["acciones"]), (1e8, 4e8, 1e7)); self.assertAlmostEqual(r["pe5"], 8); self.assertAlmostEqual(r["ps5"], 2)
    def test_split_posterior_ajusta_acciones(self):
        r = analizar(facts(lambda i: 25, lambda i: 100), MES, [(H.isoformat(), 4.)]); self.assertEqual(r["acciones"], 4e7)
    def test_perdidas_no_dan_pe(self):
        r = analizar(facts(lambda i: -5, lambda i: 100), MES); self.assertNotIn("pe5", r); self.assertIn("ps5", r)
    def test_extranjera_sin_valuacion(self):
        self.assertEqual(analizar(facts(lambda i: 25, lambda i: 100, unidad="EUR", form="20-F"), MES)["sinValor"], "extranjera")
        self.assertEqual(analizar(facts(lambda i: 25, lambda i: 100, form="20-F"), MES)["sinValor"], "extranjera")
        self.assertIn("pe5", analizar(facts(lambda i: 25, lambda i: 100, form="20-F"), MES, uno_a_uno=True))
    def test_eps_que_no_cuadra_bloquea(self):
        x = {"EarningsPerShareDiluted": {"units": {"USD/shares": serie(lambda i: 9)}}}
        self.assertEqual(analizar(facts(lambda i: 25, lambda i: 100, extra=x), MES)["sinValor"], "control")
    def test_crecimiento(self):
        r = analizar(facts(lambda i: 25, lambda i: 110 if i < 4 else 100), MES); self.assertEqual((r["ventas"], r["ventasAntes"]), (4.4e8, 4e8))
    def test_banco_sin_deuda_ni_caja(self):
        x = {"Deposits": {"units": {"USD": [dict(end=Q[0], val=1, filed=Q[0])]}}, "LongTermDebt": {"units": {"USD": [dict(end=Q[0], val=5, filed=Q[0])]}}}
        r = analizar(facts(lambda i: 25, lambda i: 100, extra=x), MES); self.assertTrue(r["financiera"]); self.assertNotIn("deuda", r)
    def test_deuda_desconocida_no_es_cero(self):
        self.assertNotIn("deuda", analizar(facts(lambda i: 25, lambda i: 100), MES))
    def test_empresa_que_dejo_de_presentar(self):
        f = facts(lambda i: 25, lambda i: 100); u = f["facts"]["us-gaap"]["NetIncomeLoss"]["units"]; u["USD"] = [x for x in u["USD"] if x["end"] < (H - timedelta(days=700)).isoformat()]
        self.assertIsNone(analizar(f, MES))
    def test_ignora_formularios_que_no_son_balances(self):
        f = facts(lambda i: 25, lambda i: 100); f["facts"]["us-gaap"]["NetIncomeLoss"]["units"]["USD"].append(dur(6, 2, 9999, H.isoformat(), "DEF 14A"))
        self.assertEqual(analizar(f, MES)["neto"], 1e8)
    def test_cuentas_viejas_no_se_comparan(self):
        f = facts(lambda i: 25, lambda i: 100, form="10-K")
        for l in f["facts"]["us-gaap"].values():
            for u in l["units"]: l["units"][u] = [x for x in l["units"][u] if x["end"] <= Q[2]]
        self.assertEqual(analizar(f, MES)["sinValor"], "vieja")
    def test_unidades_mal_informadas(self):
        self.assertEqual(analizar(facts(lambda i: 25, lambda i: 100, acc=1000), MES)["sinValor"], "control")
    def test_acciones_en_millones(self):
        f = facts(lambda i: 25, lambda i: 100, extra={"EarningsPerShareDiluted": {"units": {"USD/shares": serie(lambda i: 2.5)}}})
        for x in f["facts"]["us-gaap"]["WeightedAverageNumberOfDilutedSharesOutstanding"]["units"]["shares"][::2]: x["val"] = 10
        r = analizar(f, MES); self.assertEqual(r["acciones"], 1e7); self.assertAlmostEqual(r["pe5"], 8)
    def test_une_la_historia_de_la_sociedad_anterior(self):
        f, v = facts(lambda i: 25, lambda i: 100), facts(lambda i: 25, lambda i: 100)
        for l in f["facts"]["us-gaap"].values():
            for u in l["units"]: l["units"][u] = [x for x in l["units"][u] if x["end"] == Q[0]]
        self.assertIsNone(analizar(f, MES)); unir(f, v); self.assertEqual(analizar(f, MES)["neto"], 1e8)
    def test_una_corrida_con_fallas_no_pisa_los_datos(self):
        import tempfile
        buenas = {str(i): {"pe5": 20} for i in range(100)}
        with tempfile.TemporaryDirectory() as d:
            a = Path(d) / "datos.js"; self.assertFalse(empeora(buenas, a))
            a.write_text("window.FUNDAMENTALES=" + json.dumps({"empresas": buenas}) + ";\n", encoding="utf8")
            self.assertFalse(empeora(buenas, a)); self.assertFalse(empeora(dict(list(buenas.items())[:95]), a))
            self.assertTrue(empeora({k: {} for k in buenas}, a)); self.assertTrue(empeora(dict(list(buenas.items())[:80]), a))
if __name__ == "__main__": unittest.main()
