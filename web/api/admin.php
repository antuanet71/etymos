<?php
/* étymos · acciones del panel de administración. Todas exigen la clave de administrador (etymos-config.php → admin_clave). */
if (!defined('ETYMOS')) { http_response_code(404); exit; }
require_once __DIR__ . '/google.php';
require_once __DIR__ . '/datos.php';
require_once __DIR__ . '/ia.php';

function admin_auth(array $in): void {
    $clave = (string)cfg('admin_clave', '');
    if (strlen($clave) < 20) throw new ApiError(503, 'admin');          // sin clave larga configurada, el panel está apagado
    if (!limite_ok('admin', 10, 900)) throw new ApiError(429, 'Demasiados intentos. Espera unos minutos.');
    $dada = (string)($in['clave'] ?? '');
    if (!hash_equals($clave, $dada)) { limite_sumar('admin', 900); throw new ApiError(401, 'clave'); }
}
function g_cfg(): array { return ['hoja_id' => (string)cfg('hoja_id', ''), 'google_cuenta' => (string)cfg('google_cuenta', '')]; }
function g_seguro(callable $f) {
    try { return $f(); }
    catch (RuntimeException $e) { error_log('etymos admin: ' . $e->getMessage()); throw new ApiError(502, $e->getMessage()); }
}

function a_datos(): array {
    $d = datos_publicados();
    if (!$d) throw new ApiError(404, 'sin datos publicados');
    unset($d['omitidas']);
    return $d;
}

function a_admin_estado(array $in): array {
    admin_auth($in);
    $p = datos_publicados();
    $n = fila('SELECT COUNT(*) AS n FROM propuestas WHERE estado=?', ['nueva']);
    return ['publicado' => $p ? ['fecha' => $p['publicado'] ?? '', 'palabras' => count($p['palabras']), 'piezas' => count($p['elementos']), 'alias' => count($p['alias'] ?? []),
            'mazo' => count(array_filter($p['palabras'], fn($w) => empty($w['ejemplo'])))] : null,
        'propuestas_nuevas' => (int)($n['n'] ?? 0)];
}
function a_admin_publicar(array $in): array {
    admin_auth($in);
    return g_seguro(fn() => datos_publicar(g_cfg()));
}
const ESTADOS_OK = ['pendiente', 'ok', 'revisar', 'descartada', 'por completar'];
function a_admin_palabras(array $in): array {
    admin_auth($in);
    $filas = g_seguro(fn() => hoja_leer(g_cfg(), 'Palabras!A1:O2000'));
    $out = [];
    foreach (array_slice($filas, 1) as $i => $f) {
        $f = array_pad($f, 15, '');
        if (trim((string)$f[1]) === '') continue;
        $out[] = ['id' => (string)$f[0], 'palabra' => $f[1], 'partes' => trim($f[2] . ' + ' . $f[5]), 'lit' => $f[8], 'curso' => $f[11], 'estado' => $f[12], 'ejemplo' => $f[14], 'nota' => $f[13]];
    }
    return ['palabras' => $out];
}
/** Cambia estado / ejemplo / curso de una palabra (por su Id) y vuelve a publicar. */
function a_admin_palabra(array $in): array {
    admin_auth($in);
    $id = trim((string)($in['id'] ?? ''));
    if (!preg_match('/^\d{1,6}$/', $id)) throw new ApiError(400, 'Id no válido');
    return g_seguro(function () use ($in, $id) {
        $g = g_cfg();
        $col = hoja_leer($g, 'Palabras!A1:A2000');
        $fila = null; foreach ($col as $i => $r) if (($r[0] ?? '') === $id) { $fila = $i + 1; break; }
        if (!$fila) throw new ApiError(404, 'No existe esa palabra en la hoja');
        if (isset($in['estado'])) {
            $e = (string)$in['estado']; if (!in_array($e, ESTADOS_OK, true)) throw new ApiError(400, 'Estado no válido');
            hoja_escribir($g, "Palabras!M$fila", [[$e]]);
        }
        if (isset($in['ejemplo'])) hoja_escribir($g, "Palabras!O$fila", [[$in['ejemplo'] ? 'sí' : '']]);
        if (isset($in['curso'])) {
            $c = (string)$in['curso']; if (!in_array($c, ['', '1º ESO', '2º ESO', '3º ESO', '4º ESO'], true)) throw new ApiError(400, 'Curso no válido');
            hoja_escribir($g, "Palabras!L$fila", [[$c]]);
        }
        return datos_publicar($g);
    });
}
function a_admin_propuestas(array $in): array {
    admin_auth($in);
    return ['propuestas' => filas('SELECT p.id, p.fecha, p.palabra, p.nota, p.estado FROM propuestas p WHERE p.estado=? ORDER BY p.id DESC LIMIT 200', ['nueva'])];
}
/** Pasa una propuesta del alumnado al Buzón de la hoja y la marca como enviada. */
function a_admin_propuesta(array $in): array {
    admin_auth($in);
    $p = fila('SELECT * FROM propuestas WHERE id=?', [(int)($in['id'] ?? 0)]);
    if (!$p) throw new ApiError(404, 'No existe esa propuesta');
    $accion = (string)($in['accion'] ?? '');
    if ($accion === 'descartar') { q('UPDATE propuestas SET estado=? WHERE id=?', ['descartada', $p['id']]); return ['ok' => true]; }
    if ($accion !== 'buzon') throw new ApiError(400, 'Acción no válida');
    g_seguro(fn() => hoja_anexar(g_cfg(), 'Buzón!A:D', [[$p['fecha'], $p['palabra'], $p['nota'], 'nueva']]));
    q('UPDATE propuestas SET estado=? WHERE id=?', ['enviada', $p['id']]);
    return ['ok' => true];
}

/** Prueba de la IA con una palabra: devuelve la propuesta, sin escribir nada en la hoja. */
function a_admin_ia_probar(array $in): array {
    admin_auth($in);
    if (!limite_ok('ia', 60, 3600)) throw new ApiError(429, 'Muchas consultas a la IA en la última hora');
    $p = trim((string)($in['palabra'] ?? ''));
    limite_sumar('ia', 3600);
    return g_seguro(fn() => ['propuesta' => ia_propuesta_palabra($p), 'aviso' => 'Propuesta de la IA, sin verificar']);
}
