<?php
/* Prueba de conexión con la hoja. Solo dice si funciona; no muestra claves ni datos. BÓRRALO del servidor después de probar. */
declare(strict_types=1);
header('Content-Type: text/plain; charset=utf-8'); header('Cache-Control: no-store');
define('ETYMOS', 1);
require __DIR__ . '/nucleo.php';
require __DIR__ . '/google.php';
try {
    $cfg = ["hoja_id" => (string)cfg("hoja_id", ""), "google_cuenta" => (string)cfg("google_cuenta", "")];
    foreach (['openssl_sign', 'curl_init'] as $f) if (!function_exists($f)) throw new RuntimeException("Al PHP del servidor le falta $f");
    $cuenta = g_cuenta($cfg);
    echo "1. Clave de la cuenta de servicio leída (" . ($cuenta['client_email'] ?? '?') . ")\n";
    g_token($cfg); echo "2. Google ha dado acceso\n";
    $f = hoja_leer($cfg, 'Palabras!A1:B2');
    echo "3. Hoja leída: la primera celda es «" . ($f[0][0] ?? '') . "» y hay " . count(hoja_leer($cfg, 'Palabras!A:A')) . " filas en Palabras\n";
    echo "\nTODO BIEN. Ya puedes borrar comprobar_hoja.php del servidor.\n";
} catch (Throwable $e) { http_response_code(500); echo 'FALLA: ' . ($e instanceof ApiError && $e->getMessage() === 'config' ? 'no se encuentra etymos-config.php' : $e->getMessage()) . "\n"; }
