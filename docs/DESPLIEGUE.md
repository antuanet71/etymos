# Despliegue automático (GitHub → DonDominio)

Cada vez que se sube un cambio a `main`, GitHub reconstruye `web/`, la comprueba y la sube por FTPS a `acercate.pro/apps/etymos/`.

## Una sola vez: guardar los datos de la cuenta FTP

1. En DonDominio crea una cuenta FTP **solo para esta carpeta** (`apps/etymos`). Así, si una clave se filtrara, no daría acceso al resto de tu web.
2. En GitHub: repositorio → **Settings → Secrets and variables → Actions → New repository secret**. Crea estos cuatro:

| Nombre | Valor |
|---|---|
| `FTP_SERVIDOR` | `ftp.acercate.pro` |
| `FTP_USUARIO` | el usuario de esa cuenta FTP |
| `FTP_CLAVE` | su contraseña |
| `FTP_CARPETA` | `./` si la cuenta ya arranca dentro de `apps/etymos`; si no, `/apps/etymos/` |

3. Ve a **Actions → Desplegar → Run workflow** para la primera subida.

Mientras no exista `FTP_CLAVE`, el flujo reconstruye y comprueba pero no sube nada.

## Si algo falla

- *Login incorrecto*: revisa usuario, clave y `FTP_CARPETA`.
- *Error de TLS/FTPS*: dímelo y se cambia el protocolo en `.github/workflows/desplegar.yml`.
- Para volver atrás: en GitHub, revierte el último cambio (botón *Revert*) y se vuelve a publicar la versión anterior.
