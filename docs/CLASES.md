# Modo clase de étymos: puesta en marcha (una sola vez)

El modo clase necesita una base de datos y un archivo de configuración. Se hace una vez; después todo se actualiza solo desde GitHub.

## 1. Crear las tablas
1. DonDominio → Bases de datos → phpMyAdmin → entra en tu base.
2. Pestaña **Importar** → elige `servidor/schema.sql` → **Continuar**.
   (Es seguro repetirlo: no borra nada.)

## 2. Crear el archivo de configuración (fuera de la web)
1. Con la cuenta FTP **principal** (`ftp.acercate.pro`, directorio `/`), sube `etymos-config.php`
   a la raíz, **al lado de la carpeta `public`**, no dentro. Así nadie puede descargarlo desde internet.
   Ruta final: `/var/www/acercate.pro/etymos-config.php`.
2. Dentro hay que poner la contraseña de la base de datos. Nunca se sube a GitHub.
   Plantilla: `web/api/config.ejemplo.php`.

## 3. Comprobar
Abre `https://acercate.pro/apps/etymos/api/?a=salud`. Debe salir `{"ok":true,...}`.
Si sale `"motivo":"config"` falta el archivo del paso 2 (o está en otra carpeta);
`"motivo":"bd"` es que el servidor o la contraseña de la base de datos no son correctos
(prueba con `localhost` o con el host que indique DonDominio); `"motivo":"esquema"` es que falta el paso 1.

## 4. Limpieza automática (opcional pero recomendado)
En DonDominio → Tareas programadas (cron), una vez al día:
`php /var/www/acercate.pro/public/apps/etymos/api/limpiar.php`
Borra las clases caducadas (31 de agosto) y los datos antiguos.

## Qué guarda el servidor
Solo: nombre de clase, curso, alias de cada ficha, un código cifrado y los puntos/progreso.
No guarda nombres, correos ni IP (los límites de intentos usan un resumen cifrado de la IP que se borra a diario).
Los nombres que pega el profe para imprimir las fichas se quedan en su navegador.
