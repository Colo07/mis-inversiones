"""Prepara fundamentos/datos.js con las cuentas oficiales (SEC) de las empresas que tienen CEDEAR.

Cubre todos los CEDEARs, no solo los propios, para que el archivo publicado no revele la cartera.
La SEC pide un contacto: se lee de la variable SEC_CONTACTO, se envia solo a sec.gov y no se guarda.
Uso (PowerShell):  $env:SEC_CONTACTO = "tu-correo"; python fundamentos/actualizar.py
"""
import gzip, json, math, os, re, statistics, sys, tempfile, threading, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

AQUI = Path(__file__).parent
# Tickers de BYMA que se llaman distinto en EE. UU.
ALIAS = {"DISN": "DIS", "BRKB": "BRK-B", "NOKA": "NOK", "AKO.B": "AKO-B"}
# Cotizan 1 a 1 con la accion y presentan en dolares, aunque usen el formulario 20-F
UNO_A_UNO = {"NU", "VIST"}
# Fondos y notas que figuran en la SEC pero no son empresas (VXX y similares traen las cuentas del banco emisor)
FONDO = re.compile(r"\b(ETF|ETN|FUND|ISHARES|SPDR|TEUCRIUM)\b", re.I); NO_EMPRESA = {"VXX", "BARCLAYS BANK PLC"}
# Tienen depositos o seguros, pero no son bancos ni aseguradoras
NO_FINANCIERA = {"GE", "HOG", "JMIA"}
FORMULARIOS = ("10-K", "10-Q", "20-F", "40-F", "6-K", "8-K", "S-", "F-", "424B")   # deja afuera, por ejemplo, la DEF 14A
# Cambiaron de sociedad: la historia sigue en la ficha anterior de la SEC
ANTERIOR = {"XOM": 34088, "SYY": 96021}
COPIA = Path(tempfile.gettempdir()) / "mis-inversiones-sec"
VENTAS = ["Revenues", "RevenuesNetOfInterestExpense", "RevenueFromContractWithCustomerExcludingAssessedTax", "RevenueFromContractWithCustomerIncludingAssessedTax", "SalesRevenueNet", "Revenue", "RevenueFromContractsWithCustomers"]
NETO = ["NetIncomeLoss", "ProfitLossAttributableToOwnersOfParent", "NetIncomeLossAvailableToCommonStockholdersBasic", "ProfitLoss"]
OPER = ["OperatingIncomeLoss", "ProfitLossFromOperatingActivities"]
FLUJO = ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations", "CashFlowsFromUsedInOperatingActivities"]
CAPEX = ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets", "PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities"]
ACCIONES = ["WeightedAverageNumberOfDilutedSharesOutstanding", "AdjustedWeightedAverageShares"]
F = date.fromisoformat

# ---------- calculo (sin red) ----------
def periodos(hechos, hasta=None, publicado=None):
    """{(inicio, fin): (valor, publicado)} con la version mas nueva conocida en la fecha 'publicado'."""
    r = {}
    for x in hechos:
        if "start" not in x or (hasta and x["end"] > hasta) or (publicado and x["filed"] > publicado): continue
        k = (x["start"], x["end"])
        if k not in r or x["filed"] >= r[k][1]: r[k] = (x["val"], x["filed"])
    return r

dias = lambda a, b: (F(b) - F(a)).days
def doce_meses(hechos, hasta=None, publicado=None):
    """Ultimos 12 meses = ultimo anio + acumulado del anio en curso - mismo acumulado del anio anterior."""
    p = periodos(hechos, hasta, publicado)
    an = [k for k in p if 350 <= dias(*k) <= 380]
    if not an: return None
    a = max(an, key=lambda k: k[1]); v = p[a][0]; fin = a[1]
    act = [k for k in p if abs(dias(a[1], k[0]) - 1) <= 7 and k[1] > a[1] and dias(*k) < 350]
    if act:
        y = max(act, key=lambda k: k[1])
        ant = [k for k in p if abs(dias(a[0], k[0])) <= 7 and abs(dias(*k) - dias(*y)) <= 10]
        if not ant: return None                     # sin el acumulado anterior no se puede calcular bien
        v += p[y][0] - p[min(ant, key=lambda k: abs(dias(*k) - dias(*y)))][0]; fin = y[1]
    return v, fin

def elegir(gaap, nombres, unidad):
    """Concepto con el dato mas reciente; los demas completan periodos viejos. Asi se cubren cambios de etiqueta."""
    c = [(n, [x for x in gaap[n]["units"][unidad] if x["form"].startswith(FORMULARIOS)]) for n in nombres if unidad in gaap.get(n, {}).get("units", {})]
    c = [x for x in c if x[1]]
    if not c: return []
    c.sort(key=lambda x: (-F(max(y["end"] for y in x[1])).toordinal(), nombres.index(x[0])))
    out = list(c[0][1]); hay = {(x.get("start"), x["end"]) for x in out}
    for _, l in c[1:]:
        nuevos = [x for x in l if (x.get("start"), x["end"]) not in hay]; out += nuevos; hay |= {(x.get("start"), x["end"]) for x in nuevos}
    return out

def ajustar(valor, publicado, splits):
    for f, r in splits:
        if f > publicado: valor *= r
    return valor

def misma_escala(hechos, referencia):
    """Algunas empresas informan las acciones en miles o millones, a veces solo en algunos balances."""
    if not referencia or referencia <= 0: return hechos
    return [dict(x, val=x["val"] * min((1, 1e3, 1e6), key=lambda f: abs(math.log(x["val"] * f / referencia)))) if x["val"] > 0 else x for x in hechos]

def acciones(hechos, splits, publicado=None):
    p = periodos(hechos, None, publicado)
    if not p: return None
    k = max(p, key=lambda k: (k[1], -dias(*k)))      # el periodo mas corto que termina ultimo
    return ajustar(p[k][0], p[k][1], splits)

def saldo(gaap, nombres, unidad, fin):
    for n in nombres:
        l = [x for x in gaap.get(n, {}).get("units", {}).get(unidad, []) if x["end"] == fin]
        if l: return max(l, key=lambda x: x["filed"])["val"]
    return None

def unir(facts, viejo):
    for ns, cs in (viejo or {}).get("facts", {}).items():
        for c, d in cs.items():
            u = facts["facts"].setdefault(ns, {}).setdefault(c, {"units": {}})["units"]
            for k, l in d["units"].items(): u[k] = l + u.get(k, [])

def analizar(facts, precios=(), splits=(), uno_a_uno=False, no_fin=False):
    """facts: respuesta 'companyfacts'. precios: [(fecha, cierre ajustado por splits)] mensuales."""
    todo = facts.get("facts", {}); g = {**todo.get("ifrs-full", {}), **todo.get("us-gaap", {})}
    uni = {}
    for n in NETO:
        for u, l in g.get(n, {}).get("units", {}).items():
            l = [x["end"] for x in l if x["form"].startswith(FORMULARIOS)]
            if len(u) == 3 and l: uni[u] = max(uni.get(u, ""), max(l))
    if not uni: return None
    m = max(uni, key=lambda u: (uni[u], u == "USD"))
    neto, ventas, oper, flujo, capex = (elegir(g, x, m) for x in (NETO, VENTAS, OPER, FLUJO, CAPEX))
    n = doce_meses(neto)
    if not n: return None
    fin = n[1]
    if (date.today() - F(fin)).days > 550: return None                      # dejo de presentar
    igual = lambda x: x[0] if x and abs(dias(x[1], fin)) <= 7 else None
    v, op, fl, cx = (igual(doce_meses(x)) for x in (ventas, oper, flujo, capex))
    prev = (F(fin) - timedelta(days=350)).isoformat()
    anterior = lambda h: (lambda x: x[0] if x and 350 <= dias(x[1], fin) <= 380 else None)(doce_meses(h, hasta=prev))
    ult = max((x for x in neto if x["end"] == fin), key=lambda x: x["filed"])
    pres = min(x["filed"] for x in neto if x["end"] == fin); form = ult["form"].split("/")[0]
    fina = not no_fin and any(saldo(g, [c], m, fin) is not None for c in ("Deposits", "DepositsFromCustomers", "LiabilityForFuturePolicyBenefits", "LiabilityForClaimsAndClaimsAdjustmentExpense"))
    r = dict(moneda=m, form=form, fin=fin, publicado=pres, ventas=v, ventasAntes=anterior(ventas), neto=n[0], netoAntes=anterior(neto), oper=op, financiera=fina)
    if not fina:
        r["libre"] = fl - cx if fl is not None and cx is not None else None
        largo, corto = saldo(g, ["LongTermDebtNoncurrent", "LongTermDebtAndCapitalLeaseObligations"], m, fin), saldo(g, ["DebtCurrent", "LongTermDebtCurrent", "LongTermDebtAndCapitalLeaseObligationsCurrent"], m, fin)
        if largo is None: largo, corto = saldo(g, ["LongTermDebt"], m, fin), saldo(g, ["DebtCurrent"], m, fin)
        if largo is not None:
            pap = 0 if saldo(g, ["DebtCurrent"], m, fin) is not None else saldo(g, ["CommercialPaper", "ShortTermBorrowings"], m, fin) or 0
            r["deuda"] = largo + (corto or 0) + pap
        caja = saldo(g, ["CashAndCashEquivalentsAtCarryingValue", "CashAndCashEquivalents"], m, fin)
        if caja is not None: r["caja"] = caja + (saldo(g, ["MarketableSecuritiesCurrent", "ShortTermInvestments", "AvailableForSaleSecuritiesDebtSecuritiesCurrent"], m, fin) or 0)
    an = {}
    for k, h in (("v", ventas), ("n", neto)):
        for (a, b), (x, _) in periodos(h).items():
            if 350 <= dias(a, b) <= 380: an.setdefault(b, {})[k] = x
    r["anios"] = [[b, an[b].get("v"), an[b].get("n")] for b in sorted(an) if "n" in an[b]][-5:]
    # Valuacion: solo si el precio en EE. UU. y las acciones son comparables (dolares y sin relacion de ADR desconocida)
    if m != "USD" or not (form.startswith("10-") or form == "40-F" or form == "6-K" and uno_a_uno or uno_a_uno): r["sinValor"] = "extranjera"; return r
    eps = [dict(x, val=x["val"] / ajustar(1, x["filed"], splits)) for x in elegir(g, ["EarningsPerShareDiluted", "DilutedEarningsLossPerShare"], "USD/shares")]
    e = igual(doce_meses(eps))
    hacc = misma_escala(elegir(g, ACCIONES, "shares"), n[0] / e if e else None); acc = acciones(hacc, splits)
    if not acc: r["sinValor"] = "acciones"; return r
    c = n[0] / acc
    if e is not None and abs(e - c) > max(.15 * abs(e), .1): r["sinValor"] = "control"; return r   # no cuadra con lo que informa la empresa
    if precios and acc * precios[-1][1] < 2e8: r["sinValor"] = "control"; return r      # unidades mal informadas
    if (date.today() - F(fin)).days > 200: r["sinValor"] = "vieja"; return r           # compararia el precio de hoy con cuentas viejas
    r["acciones"] = acc
    pe, ps, corte = [], [], (date.today() - timedelta(days=5 * 365 + 20)).isoformat()
    for f, px in precios:
        if f < corte or not px: continue
        a = acciones(hacc, splits, f); x = doce_meses(neto, publicado=f); y = doce_meses(ventas, publicado=f)
        if a and x and dias(x[1], f) < 400 and x[0] > 0: pe.append(px * a / x[0])
        if a and y and dias(y[1], f) < 400 and y[0] > 0: ps.append(px * a / y[0])
    for k, l in (("pe5", pe), ("ps5", ps)):
        if len(l) >= 36: r[k] = round(statistics.median(l), 3)
    if precios: r["precio"], r["precioAl"] = round(precios[-1][1], 4), precios[-1][0]
    return r

# ---------- red ----------
_turno, _prox = threading.Lock(), {}
def pedir(url, cabeceras, pausa):
    host = url.split("/")[2]
    for i in range(3):
        with _turno:
            t = max(time.monotonic(), _prox.get(host, 0)); _prox[host] = t + pausa
        time.sleep(max(0, t - time.monotonic()))
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"Accept-Encoding": "gzip", **cabeceras}), timeout=40) as r:
                b = r.read(); return json.loads(gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b)
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            if e.code == 403 or i == 2: raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if i == 2: raise
        time.sleep(2 + 3 * i)

def con_copia(nombre, traer):
    """Guarda lo descargado un dia en la carpeta temporal, para poder recalcular sin volver a pedirlo."""
    f = COPIA / (nombre + ".json.gz")
    if f.exists() and time.time() - f.stat().st_mtime < 86400: return json.loads(gzip.decompress(f.read_bytes()))
    d = traer()
    if d is not None: COPIA.mkdir(exist_ok=True); t = f.with_suffix(".tmp"); t.write_bytes(gzip.compress(json.dumps(d).encode(), 3)); t.replace(f)
    return d

def yahoo(us):
    d = pedir(f"https://query1.finance.yahoo.com/v8/finance/chart/{us}?range=10y&interval=1mo&events=split", {"User-Agent": "Mozilla/5.0"}, .15)
    if not d: return [], []
    d = d["chart"]["result"][0]; iso = lambda t: datetime.fromtimestamp(t, timezone.utc).date()
    ts, cl = d.get("timestamp", []), d["indicators"]["quote"][0].get("close", []); pr = []
    for i, (t, c) in enumerate(zip(ts, cl)):
        if c: pr.append((min(date.today(), iso(ts[i + 1]) - timedelta(days=1) if i + 1 < len(ts) else date.today()).isoformat(), c))
    sp = sorted((iso(x["date"]).isoformat(), x["numerator"] / x["denominator"]) for x in d.get("events", {}).get("splits", {}).values())
    return pr, sp

def con_valuacion(empresas): return sum("pe5" in x or "ps5" in x for x in empresas.values())

def empeora(nuevas, archivo):
    """Una corrida con fallas (p. ej. Yahoo rechaza los pedidos) no debe pisar datos mejores."""
    if not archivo.exists(): return False
    viejas = json.loads(archivo.read_text(encoding="utf8").split("=", 1)[1].strip().rstrip(";"))["empresas"]
    return len(nuevas) < len(viejas) * .9 or con_valuacion(nuevas) < con_valuacion(viejas) * .9

def main():
    contacto = os.environ.get("SEC_CONTACTO", "").strip()
    if "@" not in contacto and "--copia" not in sys.argv: sys.exit('Falta tu correo para la SEC. En PowerShell:  $env:SEC_CONTACTO = "tu-correo"')
    sec = {"User-Agent": f"Mis inversiones {contacto}"}
    def de_sec(nombre, url):
        def traer():
            if "@" not in contacto: raise RuntimeError("no esta en la copia")
            return pedir(url, sec, .2)
        return con_copia(nombre, traer)
    emp = {v["ticker"]: (v["cik_str"], v["title"]) for v in de_sec("lista", "https://www.sec.gov/files/company_tickers.json").values()}
    ced = {x["symbol"] for x in con_copia("cedears", lambda: pedir("https://data912.com/live/arg_cedears", {"User-Agent": "Mozilla/5.0"}, .2))}
    raiz = sorted(x for x in ced if not (x[-1] in "DCB" and x[:-1] in ced) and ALIAS.get(x, x) in emp and x not in NO_EMPRESA and not FONDO.search(emp[ALIAS.get(x, x)][1]))
    print(f"{len(raiz)} CEDEARs con ficha en la SEC. Tarda unos minutos.", flush=True)
    listo, falla, vacias = {}, [], []
    def uno(t):
        us = ALIAS.get(t, t); cik, nom = emp[us]
        try:
            fx = de_sec(us, f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json")
            if not fx: vacias.append(t); return
            if t in ANTERIOR:
                try: unir(fx, de_sec(us + "-anterior", f"https://data.sec.gov/api/xbrl/companyfacts/CIK{ANTERIOR[t]:010d}.json"))
                except Exception: falla.append(f"{t} (historia)")
            try: pr, sp = con_copia("px-" + us, lambda: yahoo(us))
            except Exception: pr, sp = [], []; falla.append(f"{t} (precios)")
            r = analizar(fx, pr, sp, t in UNO_A_UNO, t in NO_FINANCIERA)
            if r: listo[t] = dict(nombre=nom, us=us, **{k: v for k, v in r.items() if v is not None})
            else: vacias.append(t)
        except urllib.error.HTTPError as e:
            if e.code == 403: raise
            falla.append(t)
        except Exception as e: falla.append(f"{t} ({type(e).__name__})")
    with ThreadPoolExecutor(4) as ex:
        for i, _ in enumerate(ex.map(uno, raiz), 1):
            if i % 40 == 0: print(f"  {i} de {len(raiz)}", flush=True)
    if len(listo) < len(raiz) * .5: sys.exit(f"Solo respondieron {len(listo)} empresas: no se reemplaza el archivo anterior. Fallas: {falla[:10]}")
    if empeora(listo, AQUI / "datos.js"): sys.exit(f"Llegaron {len(listo)} empresas, {con_valuacion(listo)} con valuacion: bastante menos que antes. No se reemplaza el archivo anterior. Fallas: {falla[:10]}")
    txt = json.dumps(dict(generado=date.today().isoformat(), empresas=dict(sorted(listo.items()))), ensure_ascii=False, separators=(",", ":"))
    tmp = AQUI / "datos.tmp"; tmp.write_text("window.FUNDAMENTALES=" + txt + ";\n", encoding="utf8"); tmp.replace(AQUI / "datos.js")
    print(f"Listo: {len(listo)} empresas, {con_valuacion(listo)} con valuacion historica. Fallaron: {', '.join(falla) or 'ninguna'}. Sin cuentas utilizables: {', '.join(sorted(vacias)) or 'ninguna'}")

if __name__ == "__main__": main()
