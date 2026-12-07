<?php
/* étymos · acceso a Google Sheets con una cuenta de servicio (sin librerías externas).
 * Lee la clave JSON desde el servidor (fuera de public) y firma el JWT con OpenSSL. Nada de esto sale al navegador. */
declare(strict_types=1);

function g_b64(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }

/** Construye y firma el JWT (RS256) que pide el token de acceso. Separado para poder probarlo sin red. */
function g_jwt(array $cuenta, int $ahora, string $scope = 'https://www.googleapis.com/auth/spreadsheets'): string {
    foreach (['client_email', 'private_key'] as $k) if (empty($cuenta[$k])) throw new RuntimeException('El JSON de la cuenta de servicio no tiene ' . $k);
    $cab = g_b64(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
    $car = g_b64(json_encode(['iss' => $cuenta['client_email'], 'scope' => $scope, 'aud' => 'https://oauth2.googleapis.com/token', 'iat' => $ahora, 'exp' => $ahora + 3300]));
    $firma = '';
    if (!openssl_sign("$cab.$car", $firma, $cuenta['private_key'], OPENSSL_ALGO_SHA256)) throw new RuntimeException('No se pudo firmar con la clave privada');
    return "$cab.$car." . g_b64($firma);
}

function g_cuenta(array $cfg): array {
    $ruta = $cfg['google_cuenta'] ?? '';
    if ($ruta === '' || !is_readable($ruta)) throw new RuntimeException('Falta google_cuenta en la configuración o el archivo no se puede leer');
    $c = json_decode((string)file_get_contents($ruta), true);
    if (!is_array($c)) throw new RuntimeException('El archivo de la cuenta de servicio no es un JSON válido');
    return $c;
}

function g_http(string $metodo, string $url, array $cab = [], ?string $cuerpo = null): array {
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $metodo, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25, CURLOPT_HTTPHEADER => $cab, CURLOPT_SSL_VERIFYPEER => true]);
    if ($cuerpo !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $cuerpo);
    $r = curl_exec($ch);
    if ($r === false) { $e = curl_error($ch); curl_close($ch); throw new RuntimeException('Sin conexión con Google: ' . $e); }
    $cod = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    $j = json_decode((string)$r, true);
    return [$cod, is_array($j) ? $j : []];
}

function g_token(array $cfg): string {
    static $cache = [null, 0];
    if ($cache[0] && $cache[1] > time() + 60) return $cache[0];
    $jwt = g_jwt(g_cuenta($cfg), time());
    [$cod, $j] = g_http('POST', 'https://oauth2.googleapis.com/token', ['Content-Type: application/x-www-form-urlencoded'],
        http_build_query(['grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion' => $jwt]));
    if ($cod !== 200 || empty($j['access_token'])) throw new RuntimeException('Google no ha dado acceso (' . $cod . '): ' . ($j['error_description'] ?? $j['error'] ?? '?'));
    $cache = [$j['access_token'], time() + (int)($j['expires_in'] ?? 3000)];
    return $cache[0];
}

function g_hoja(array $cfg, string $metodo, string $ruta, ?array $cuerpo = null): array {
    if (isset($GLOBALS['ETYMOS_HOJA_FALSA'])) return ($GLOBALS['ETYMOS_HOJA_FALSA'])($metodo, $ruta, $cuerpo);   // pruebas: sin red
    $id = $cfg['hoja_id'] ?? '';
    if (!preg_match('/^[A-Za-z0-9_-]{20,}$/', $id)) throw new RuntimeException('Falta hoja_id en la configuración');
    [$cod, $j] = g_http($metodo, "https://sheets.googleapis.com/v4/spreadsheets/$id$ruta",
        ['Authorization: Bearer ' . g_token($cfg), 'Content-Type: application/json'], $cuerpo === null ? null : json_encode($cuerpo, JSON_UNESCAPED_UNICODE));
    if ($cod >= 300) throw new RuntimeException('La hoja respondió ' . $cod . ': ' . ($j['error']['message'] ?? '?'));
    return $j;
}

/** Devuelve las filas (lista de listas de texto) de un rango, p. ej. «Palabras!A1:O1000». */
function hoja_leer(array $cfg, string $rango): array {
    $j = g_hoja($cfg, 'GET', '/values/' . rawurlencode($rango) . '?valueRenderOption=FORMATTED_VALUE');
    return $j['values'] ?? [];
}

/** Escribe valores en un rango (A1). $filas: lista de listas. Respeta el formato de la celda (no convierte textos en fechas ni números). */
function hoja_escribir(array $cfg, string $rango, array $filas): void {
    g_hoja($cfg, 'PUT', '/values/' . rawurlencode($rango) . '?valueInputOption=RAW', ['range' => $rango, 'majorDimension' => 'ROWS', 'values' => $filas]);
}
/** Añade filas al final de una pestaña. */
function hoja_anexar(array $cfg, string $rango, array $filas): void {
    g_hoja($cfg, 'POST', '/values/' . rawurlencode($rango) . ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS', ['majorDimension' => 'ROWS', 'values' => $filas]);
}
