# Mis inversiones

App web para seguir CEDEARs, acciones, fondos, bonos, ONs y cripto: tenencia, ganancia realizada y no realizada (pesos y dólar CCL), dividendos y simulador de rotación.

- **Abrir:** doble clic en `index.html`. No necesita instalación.
- **Tests:** `node --test tests/`
- **Datos personales:** están en `datos/` y en el navegador. `.gitignore` los excluye: no se suben a GitHub.
- **Costo:** precio promedio ponderado, con comisiones.
- **Movimiento:** transiciones basadas en las recetas de [transitions.dev](https://transitions.dev), adaptadas en `js/efectos.js`.
- **Precios:** data912, dolarapi, argentinadatos y Binance (cripto, en dólares × CCL). Gratuitos; los tres primeros no son oficiales.
- **Sincronización (opcional):** crear un proyecto en Supabase, ejecutar `base/supabase.sql`, crear el usuario en Authentication y completar `js/nube-config.js` con la dirección y la clave pública. Sin eso, los datos se pasan con "Exportar copia" e "Importar copia".
