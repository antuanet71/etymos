# Modo clase de étymos: puesta en marcha (una sola vez)

El modo clase usa una base de datos SQLite (un archivo) y un archivo de configuración. Se hace una vez; después todo se actualiza solo desde GitHub. Las tablas se crean solas la primera vez, y las bases antiguas se actualizan solas.

## 1. Archivo de configuración (fuera de la web)
1. Con la cuenta FTP **principal** (`ftp.acercate.pro`, directorio `/`), sube `etymos-config.php`
   a la raíz, **al lado de la carpeta `public`**, no dentro. Así nadie puede descargarlo desde internet.
   Ruta final: `/var/www/acercate.pro/etymos-config.php`.
2. Dentro van la ruta del archivo de datos (`dsn`), la clave secreta (`pepper`) y la zona horaria.
   Nunca se sube a GitHub. Plantilla: `web/api/config.ejemplo.php`.

## 2. Comprobar
Abre `https://acercate.pro/apps/etymos/api/?a=salud`. Debe salir `{"ok":true,...}`.
`"motivo":"config"`: falta el archivo del paso 1 (o está en otra carpeta). `"motivo":"bd"`: la carpeta de datos no existe o no se puede escribir.

## 3. Códigos
- **Alumnado:** 6 letras y números (por ejemplo `K7M-2PQ`). Se escribe en mayúsculas o minúsculas y el guion sale solo.
- **Profe:** 9 letras y números (por ejemplo `K7M-2PQ-H4X`). Da acceso al panel de todas sus clases (un «espacio»). No se puede recuperar si se pierde: apuntarlo en la agenda. El enlace `…/profe/#K7M-2PQ-H4X` también vale.
- Un espacio admite hasta 15 clases; cada clase, hasta 120 alumnos.

## 4. Limpieza automática (opcional pero recomendado)
En DonDominio → Tareas programadas (cron), una vez al día:
`php /var/www/acercate.pro/public/apps/etymos/api/limpiar.php`
Borra las clases caducadas (31 de agosto), los espacios vacíos y los datos antiguos.

## 5. Copia de seguridad
Descarga de vez en cuando por FTP el archivo `etymos.sqlite` de la carpeta de datos.

## Qué guarda el servidor
Solo: centro y localidad del profe (opcionales), nombre de clase, curso, alias de cada ficha, códigos cifrados y los puntos/progreso.
No guarda nombres, correos ni IP (los límites de intentos usan un resumen cifrado de la IP que se borra a diario).
Los nombres que pega el profe para imprimir las fichas se quedan en su navegador.
