<?php
/* étymos · punto de entrada de la API.  Uso: POST /apps/etymos/api/?a=<acción>  con cuerpo JSON. */
define('ETYMOS', 1);
require __DIR__ . '/nucleo.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function responde(int $estado, array $datos): void {
    http_response_code($estado);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR);
    exit;
}

$accion = (string)($_GET['a'] ?? '');
if (!preg_match('/^[a-z_]{2,20}$/', $accion)) responde(404, ['error' => 'No existe']);
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if (!in_array($accion, ['salud', 'datos'], true)) {
    // Defensa contra peticiones desde otras webs: exige una cabecera propia (los navegadores no la permiten entre sitios sin permiso)
    if (($_SERVER['HTTP_X_ETYMOS'] ?? '') !== '1') responde(403, ['error' => 'Petición no válida']);
    $tipo = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));
    if ($metodo === 'POST' && strpos($tipo, 'application/json') !== 0) responde(415, ['error' => 'Formato no válido']);
}

$entrada = [];
if ($metodo === 'POST') {
    $crudo = file_get_contents('php://input', false, null, 0, 65537);
    if ($crudo === false || strlen($crudo) > 65536) responde(413, ['error' => 'Petición demasiado grande']);
    $entrada = $crudo === '' ? [] : json_decode($crudo, true);
    if (!is_array($entrada)) responde(400, ['error' => 'JSON no válido']);
}

$bearer = null;
$cab = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? $_SERVER['HTTP_X_ETYMOS_SESION'] ?? '');
if (stripos($cab, 'Bearer ') === 0) $cab = substr($cab, 7);
if ($cab !== '') $bearer = trim($cab);

[$estado, $datos] = manejar($accion, $metodo, $entrada, $bearer);
responde($estado, $datos);
