<?php
/* étymos · plantilla de configuración del servidor.
 *
 * 1. Copia este archivo con el nombre  etymos-config.php  y colócalo UNA carpeta por ENCIMA de "public"
 *    (en tu hosting: /var/www/acercate.pro/etymos-config.php), es decir, fuera de lo que se ve en internet.
 *    Si no puedes, ponlo en la carpeta api/ con el nombre config.local.php (el servidor bloquea su descarga).
 * 2. Rellena los datos de tu base de datos y genera un "pepper" (texto largo y aleatorio). NUNCA se sube a GitHub.
 */
return [
    // Opción A (recomendada si MySQL no es accesible desde el hosting): un archivo SQLite fuera de public
    // 'dsn'     => 'sqlite:/var/www/acercate.pro/etymos-data/etymos.sqlite',

    // Opción B: MySQL / MariaDB
    'bd_host'    => 'localhost',
    'bd_nombre'  => 'NOMBRE_DE_LA_BASE',
    'bd_usuario' => 'USUARIO_DE_LA_BASE',
    'bd_clave'   => 'CONTRASEÑA_DE_LA_BASE',

    // Texto largo aleatorio (mínimo 32 caracteres). Cámbialo solo si quieres invalidar todos los códigos.
    'pepper'     => 'PEGA_AQUI_UN_TEXTO_LARGO_ALEATORIO_DE_MAS_DE_32_CARACTERES',

    'zona'       => 'Europe/Madrid',

    // Hoja de cálculo del banco de palabras y clave de la cuenta de servicio de Google (JSON guardado FUERA de public)
    'hoja_id'       => 'ID_DE_LA_HOJA',
    'google_cuenta' => '/var/www/acercate.pro/etymos-google.json',

    // Panel de administración: clave larga (24 caracteres o más) y enlace al revisor (Apps Script)
    // 'admin_clave' => '...',
    // 'revisor_url' => 'dirección del revisor (la que empieza por https y termina en /exec)',
    // IA (clave de la consola de Anthropic)
    // 'anthropic_clave' => 'sk-ant-...',
    // Avisos al móvil cuando llega una propuesta (opcionales): un tema de ntfy (app gratuita) y/o un correo
    // 'aviso_ntfy'   => 'dirección del tema de ntfy: https, el servidor de ntfy, una barra y un texto largo aleatorio',
    // 'aviso_correo' => 'tu@correo.es',
];
