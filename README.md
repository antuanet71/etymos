# étymos

Las palabras de la ciencia, partidas en sus raíces griegas y latinas. Juego web para alumnado de secundaria.

- **Web:** https://acercate.pro/apps/etymos/
- Se puede instalar en el móvil y funciona sin conexión.
- Versión pública: no recoge ningún dato. El progreso se queda en el dispositivo.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `fuente/` | El diseño de la app (un solo `index.html`). Aquí se hacen los cambios de aspecto. |
| `web/` | Lo que se publica. Se genera con `python3 scripts/build_publica.py`. |
| `web/datos/palabras.json` | Las palabras y las piezas (prefijos, sufijos, raíces). |
| `scripts/` | Construcción y comprobaciones de seguridad. |
| `docs/` | Despliegue y decisiones de privacidad. |

## Actualizar

1. Cambia lo que quieras en `fuente/` o en `web/datos/`.
2. Ejecuta `python3 scripts/build_publica.py`.
3. Sube los cambios a `main`. GitHub los publica solos en un minuto (ver `docs/DESPLIEGUE.md`).

## Privacidad y seguridad

- Sin cookies, sin analíticas, sin servicios de terceros. Las tipografías van en el propio servidor.
- Política de seguridad del navegador estricta (`web/.htaccess`): solo se carga lo que es del propio sitio.
- Antes de publicar se comprueba que `web/` no contiene enlaces externos ni secretos.
- Las claves (FTP, base de datos) **nunca** se suben al repositorio: van en *Secrets* de GitHub y en el servidor.
