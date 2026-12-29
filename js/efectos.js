/* Movimiento de la interfaz. Tiempos y curvas tomados de las recetas de transitions.dev; todo respeta "reducir movimiento". */
(function () {
  const quieto = () => matchMedia('(prefers-reduced-motion:reduce)').matches, SUAVE = 'cubic-bezier(.22,1,.36,1)';
  const antes = {};
  window.Efectos = {
    // Fondo que se desliza hasta la opción elegida, aunque el grupo se haya vuelto a dibujar
    pildora(grupo, clave, elegido) {
      if (!grupo) return; let p = grupo.querySelector(':scope > .pildora');
      if (!p) { p = document.createElement('span'); p.className = 'pildora'; p.setAttribute('aria-hidden', 'true'); grupo.prepend(p); }
      if (!elegido) { p.hidden = true; return; } p.hidden = false;
      const g = grupo.getBoundingClientRect(), r = elegido.getBoundingClientRect(), n = { x: r.left - g.left - grupo.clientLeft + grupo.scrollLeft, y: r.top - g.top - grupo.clientTop, w: r.width, h: r.height };
      const poner = v => { p.style.width = v.w + 'px'; p.style.height = v.h + 'px'; p.style.transform = `translate(${v.x}px,${v.y}px)`; };
      const a = antes[clave]; p.style.transition = 'none'; poner(a || n); p.offsetWidth; p.style.transition = ''; if (a) poner(n); antes[clave] = n;
    },
    entrar(vista) { vista.classList.remove('entra'); vista.offsetWidth; vista.classList.add('entra'); },
    // Solo se mueven los dígitos que cambiaron
    numero(el, viejo) {
      const t = el.textContent; if (viejo == null || viejo === t || quieto()) return;
      let i = 0; const d = t.length - viejo.length;
      el.innerHTML = `<span class="oculto"></span><span aria-hidden="true"></span>`; el.firstChild.textContent = t;
      for (const [k, c] of [...t].entries()) { const s = document.createElement('span'); s.textContent = c; if (c !== viejo[k - d]) { s.className = 'digito'; s.style.setProperty('--i', i++); } el.lastChild.append(s); }
    },
    // Reordena filas deslizándolas desde su lugar anterior
    reordenar(filas, cambiar) {
      const y = new Map(filas().map(f => [f.dataset.fila, f.getBoundingClientRect().top])); cambiar(); if (quieto()) return;
      filas().forEach(f => { const r = f.getBoundingClientRect().top, d = (y.get(f.dataset.fila) ?? r) - r; if (d && (r < innerHeight + 100 || r + d < innerHeight + 100)) f.animate([{ transform: `translateY(${Math.max(-400, Math.min(400, d))}px)`, opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: SUAVE }); });
    },
    tema(cambiar) { if (document.startViewTransition && !quieto() && !document.hidden) { const t = document.startViewTransition(cambiar), nada = () => { }; t.ready.catch(nada); t.finished.catch(nada); t.updateCallbackDone.catch(nada); } else cambiar(); },
    sacudir(el) { if (!quieto()) el.animate([0, -6, 5, -3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 280, easing: 'ease-out' }); },
    aviso(texto) {
      const a = document.querySelector('#aviso'); a.textContent = texto; a.classList.add('ver'); clearTimeout(a.reloj); a.reloj = setTimeout(() => a.classList.remove('ver'), 2800);
    }
  };

  /* Mapa de rectángulos: reparte un área según el valor (algoritmo "squarified"). Devuelve porcentajes. */
  window.Mapa = {
    armar(items, ancho, alto) {
      const tot = items.reduce((s, x) => s + x.v, 0), l = items.map(x => ({ x, a: x.v / tot * ancho * alto })), res = []; let X = 0, Y = 0, W = ancho, H = alto;
      const peor = (f, s, lado) => Math.max(...f.map(q => Math.max(lado * lado * q.a / (s * s), s * s / (lado * lado * q.a))));
      while (l.length) {
        const lado = Math.min(W, H), f = [l.shift()]; let s = f[0].a;
        while (l.length && peor([...f, l[0]], s + l[0].a, lado) <= peor(f, s, lado)) { s += l[0].a; f.push(l.shift()); }
        const g = s / lado; let o = 0;
        for (const q of f) { const t = q.a / g; res.push({ item: q.x, x: (W >= H ? X : X + o) / ancho * 100, y: (W >= H ? Y + o : Y) / alto * 100, w: (W >= H ? g : t) / ancho * 100, h: (W >= H ? t : g) / alto * 100 }); o += t; }
        if (W >= H) { X += g; W -= g; } else { Y += g; H -= g; }
      }
      return res;
    }
  };
})();
