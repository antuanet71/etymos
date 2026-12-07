<?php
/* étymos · núcleo del servidor. No se ejecuta directamente: lo carga index.php. */
if (!defined('ETYMOS')) { http_response_code(404); exit; }

class ApiError extends Exception {
    public int $estado;
    public function __construct(int $estado, string $msg) { parent::__construct($msg); $this->estado = $estado; }
}

/* ---------- configuración ---------- */
function cfg(string $k, $def = null) {
    static $c = null;
    if ($c === null) {
        $c = [];
        $raiz = rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? ''), '/');
        $rutas = [getenv('ETYMOS_CONFIG') ?: '', dirname(__DIR__, 4) . '/etymos-config.php', __DIR__ . '/config.local.php'];
        if ($raiz !== '') { $rutas[] = dirname($raiz) . '/etymos-config.php'; $rutas[] = $raiz . '/../etymos-config.php'; }
        $GLOBALS['ETYMOS_RUTAS'] = $rutas;
        foreach ($rutas as $r) {
            if ($r !== '' && is_file($r)) { $x = require $r; if (is_array($x)) { $c = $x; break; } }
        }
        if (!$c) throw new ApiError(503, 'config');
    }
    return $c[$k] ?? $def;
}
function ahora(): int { return $GLOBALS['ETYMOS_AHORA'] ?? time(); }
function zona(): DateTimeZone { return new DateTimeZone(cfg('zona', 'Europe/Madrid')); }
function dia_de(int $ts): string { return (new DateTime('@' . $ts))->setTimezone(zona())->format('Y-m-d'); }
function hoy(): string { return dia_de(ahora()); }
function ayer(): string { return dia_de(ahora() - 86400); }
function dif_dias(string $a, string $b): int {
    return (int)round((strtotime($b . ' 12:00:00 UTC') - strtotime($a . ' 12:00:00 UTC')) / 86400);
}

/* ---------- reglas de puntos (se pueden cambiar en la configuración) ---------- */
function regla(string $k): int {
    static $d = ['guardar' => 1, 'quiz' => 2, 'quiz_sin_pista' => 1, 'corta_limpia' => 3, 'corta_con_fallos' => 1,
                 'constancia' => 2, 'racha_max' => 5, 'tope_diario' => 40, 'max_lote' => 200, 'max_guardadas' => 2000];
    $r = cfg('reglas', []);
    return (int)($r[$k] ?? $d[$k]);
}

/* ---------- base de datos ---------- */
function bd(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $dsn = cfg('dsn');
    if ($dsn && strpos($dsn, 'sqlite:') === 0 && $dsn !== 'sqlite::memory:') {
        $dir = dirname(substr($dsn, 7));
        if (!is_dir($dir)) @mkdir($dir, 0700, true);
        if (!is_dir($dir) || !is_writable($dir)) { $GLOBALS['ETYMOS_BDMSG'] = 'La carpeta de datos no existe o no se puede escribir'; throw new ApiError(503, 'bd'); }
    }
    if (!$dsn) $dsn = 'mysql:host=' . cfg('bd_host', 'localhost') . ';dbname=' . cfg('bd_nombre') . ';charset=utf8mb4';
    try {
        $pdo = new PDO($dsn, cfg('bd_usuario'), cfg('bd_clave'), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    } catch (PDOException $e) { error_log('etymos bd: ' . $e->getMessage()); $GLOBALS['ETYMOS_BDERR'] = (string)($e->errorInfo[1] ?? $e->getCode()); $GLOBALS['ETYMOS_BDMSG'] = substr(preg_replace('/\s+/', ' ', $e->getMessage()), 0, 200); throw new ApiError(503, 'bd'); }
    if (strpos($dsn, 'sqlite') === 0) {
        $pdo->exec('PRAGMA foreign_keys=ON'); $pdo->exec('PRAGMA busy_timeout=8000');
        try { $pdo->exec('PRAGMA journal_mode=WAL'); } catch (Throwable $e) {}
        // Primera vez: crea las tablas solo si faltan
        $hay = $pdo->query("SELECT name FROM sqlite_master WHERE type='table' AND name='clases'")->fetch();
        if (!$hay) foreach (esquema('sqlite') as $sql) $pdo->exec($sql);
        else { // bases creadas antes de los espacios de profe
            $esp = $pdo->query("SELECT name FROM sqlite_master WHERE type='table' AND name='espacios'")->fetch();
            if (!$esp) {
                $pdo->exec("CREATE TABLE IF NOT EXISTS espacios (id INTEGER PRIMARY KEY AUTOINCREMENT, codigo_hash CHAR(64) NOT NULL UNIQUE, centro VARCHAR(60) NOT NULL DEFAULT '', localidad VARCHAR(60) NOT NULL DEFAULT '', creada CHAR(10) NOT NULL, caduca CHAR(10) NOT NULL)");
                try { $pdo->exec('ALTER TABLE clases ADD COLUMN espacio_id INTEGER NULL'); } catch (Throwable $e) {}
            }
        }
        // propuestas: de qué pieza es el ejemplo (bases anteriores)
        $cols = array_column($pdo->query('PRAGMA table_info(propuestas)')->fetchAll(), 'name');
        if ($cols && !in_array('ejemplo_de', $cols, true)) { try { $pdo->exec("ALTER TABLE propuestas ADD COLUMN ejemplo_de VARCHAR(20) NOT NULL DEFAULT ''"); } catch (Throwable $e) {} }
    }
    return $pdo;
}
function es_mysql(): bool { return bd()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql'; }
function q(string $sql, array $p = []): PDOStatement { $s = bd()->prepare($sql); $s->execute($p); return $s; }
function fila(string $sql, array $p = []): ?array { $r = q($sql, $p)->fetch(); return $r ?: null; }
function filas(string $sql, array $p = []): array { return q($sql, $p)->fetchAll(); }
function bloqueo(): string { return es_mysql() ? ' FOR UPDATE' : ''; }
function marcas(array $a): string { return implode(',', array_fill(0, count($a), '?')); }

function esquema_opiniones(string $motor): string {
    $my = $motor === 'mysql';
    return 'CREATE TABLE IF NOT EXISTS opiniones (id ' . ($my ? 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT') . ", fecha CHAR(10) NOT NULL, estrellas TINYINT NOT NULL, texto VARCHAR(500) NOT NULL DEFAULT '', estado VARCHAR(12) NOT NULL DEFAULT 'nueva')"
        . ($my ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin' : '');
}
function esquema(string $motor): array {
    $my = $motor === 'mysql';
    $pk = $my ? 'INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $u = $my ? 'INT UNSIGNED' : 'INTEGER';
    $fin = $my ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin' : '';
    return [
        "CREATE TABLE IF NOT EXISTS espacios (id $pk, codigo_hash CHAR(64) NOT NULL UNIQUE, centro VARCHAR(60) NOT NULL DEFAULT '', localidad VARCHAR(60) NOT NULL DEFAULT '', creada CHAR(10) NOT NULL, caduca CHAR(10) NOT NULL)$fin",
        "CREATE TABLE IF NOT EXISTS clases (id $pk, nombre VARCHAR(60) NOT NULL, curso TINYINT NOT NULL DEFAULT 0, token_hash CHAR(64) NOT NULL UNIQUE, creada CHAR(10) NOT NULL, caduca CHAR(10) NOT NULL, espacio_id $u NULL)$fin",
        "CREATE TABLE IF NOT EXISTS alumnos (id $pk, clase_id $u NOT NULL, alias VARCHAR(20) NOT NULL, codigo_hash CHAR(64) NOT NULL UNIQUE, puntos INT NOT NULL DEFAULT 0, racha INT NOT NULL DEFAULT 0, mejor INT NOT NULL DEFAULT 0, ultimo CHAR(10) NOT NULL DEFAULT '', hoy_pts INT NOT NULL DEFAULT 0, hoy_dia CHAR(10) NOT NULL DEFAULT '', creado CHAR(10) NOT NULL, UNIQUE (clase_id, alias), FOREIGN KEY (clase_id) REFERENCES clases(id) ON DELETE CASCADE)$fin",
        "CREATE TABLE IF NOT EXISTS sesiones (token_hash CHAR(64) NOT NULL PRIMARY KEY, alumno_id $u NOT NULL, creada CHAR(10) NOT NULL, FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE)$fin",
        "CREATE TABLE IF NOT EXISTS guardadas (alumno_id $u NOT NULL, palabra VARCHAR(60) NOT NULL, dia CHAR(10) NOT NULL, PRIMARY KEY (alumno_id, palabra), FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE)$fin",
        "CREATE TABLE IF NOT EXISTS vistas (alumno_id $u NOT NULL, palabra VARCHAR(60) NOT NULL, hasta CHAR(10) NOT NULL, PRIMARY KEY (alumno_id, palabra), FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE)$fin",
        "CREATE TABLE IF NOT EXISTS eventos (id $pk, alumno_id $u NOT NULL, dia CHAR(10) NOT NULL, tipo CHAR(1) NOT NULL, palabra VARCHAR(60) NOT NULL, res VARCHAR(12) NOT NULL, pts INT NOT NULL DEFAULT 0, uid VARCHAR(40) NOT NULL, UNIQUE (alumno_id, uid), FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE)$fin",
        "CREATE INDEX IF NOT EXISTS idx_eventos_dia ON eventos (alumno_id, dia)",
        "CREATE INDEX IF NOT EXISTS idx_eventos_palabra ON eventos (palabra)",
        "CREATE TABLE IF NOT EXISTS limites (clave CHAR(64) NOT NULL PRIMARY KEY, desde INT NOT NULL, n INT NOT NULL)$fin",
        "CREATE TABLE IF NOT EXISTS propuestas (id $pk, fecha CHAR(10) NOT NULL, palabra VARCHAR(60) NOT NULL, nota VARCHAR(300) NOT NULL, clase_id $u NULL, estado VARCHAR(12) NOT NULL DEFAULT 'nueva', ejemplo_de VARCHAR(20) NOT NULL DEFAULT '')$fin",
    ];
}

/* ---------- utilidades de seguridad ---------- */
function hmac(string $s): string {
    $p = cfg('pepper');
    if (!is_string($p) || strlen($p) < 32) throw new ApiError(503, 'config');
    return hash_hmac('sha256', $s, $p);
}
function token(int $bytes = 24): string { return rtrim(strtr(base64_encode(random_bytes($bytes)), '+/', '-_'), '='); }
function ip(): string { return $_SERVER['REMOTE_ADDR'] ?? 'cli'; }

function limite_ok(string $acc, int $max, int $seg): bool {
    $r = fila('SELECT desde, n FROM limites WHERE clave=?', [hmac('l|' . $acc . '|' . ip())]);
    if (!$r || ahora() - (int)$r['desde'] > $seg) return true;
    return (int)$r['n'] < $max;
}
function limite_sumar(string $acc, int $seg): void {
    $k = hmac('l|' . $acc . '|' . ip());
    $r = fila('SELECT desde, n FROM limites WHERE clave=?', [$k]);
    if (!$r || ahora() - (int)$r['desde'] > $seg) {
        q('DELETE FROM limites WHERE clave=?', [$k]);
        q('INSERT INTO limites (clave, desde, n) VALUES (?,?,1)', [$k, ahora()]);
    } else q('UPDATE limites SET n=n+1 WHERE clave=?', [$k]);
}

/* ---------- datos del juego (palabras válidas y alias posibles) ---------- */
require_once __DIR__ . '/datos.php';
function datos_juego(): array {
    static $d = null;
    if ($d !== null) return $d;
    $j = null;
    if (function_exists('datos_publicados')) $j = datos_publicados();
    if (!$j) { $f = __DIR__ . '/../datos/palabras.json'; $j = is_file($f) ? json_decode((string)file_get_contents($f), true) : null; }
    $d = ['palabras' => [], 'alias' => []];
    if (!is_array($j)) return $d;
    foreach (($j['palabras'] ?? []) as $w) $d['palabras'][implode('', array_column($w['p'] ?? [], 't'))] = 1;
    if (!empty($j['alias'])) { foreach ($j['alias'] as $c) if (preg_match('/^[a-z]{3,10}$/', (string)$c)) $d['alias'][$c] = 1; }
    else foreach (($j['elementos'] ?? []) as $e) {
        $c = (string)($e['clave'] ?? '');
        if (preg_match('/^[a-z]{3,10}$/', $c)) $d['alias'][$c] = 1;
    }
    $d['alias'] = array_keys($d['alias']);
    return $d;
}

/* ---------- códigos de alumno ---------- */
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function sufijo(int $n = 6): string { $s = ''; for ($i = 0; $i < $n; $i++) $s .= ALFABETO[random_int(0, 31)]; return $s; }
function normaliza_codigo(string $c): ?string {
    $c = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $c));
    return preg_match('/^[A-HJ-NP-Z2-9]{6}$/', $c) ? $c : null;
}

function normaliza_profe(string $c): ?string {
    $c = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $c));
    return preg_match('/^[A-HJ-NP-Z2-9]{9}$/', $c) ? $c : null;
}

/** Alias ya usados en el mismo colegio (espacio del profe): no se repiten entre sus clases, pero sí pueden repetirse en otros colegios. */
function alias_usados(int $clase_id, int $excluir = 0): array {
    $c = fila('SELECT espacio_id FROM clases WHERE id=?', [$clase_id]);
    $esp = $c && $c['espacio_id'] !== null ? (int)$c['espacio_id'] : 0;
    $filas = $esp
        ? filas('SELECT a.alias FROM alumnos a JOIN clases c ON c.id=a.clase_id WHERE c.espacio_id=? AND a.id<>?', [$esp, $excluir])
        : filas('SELECT alias FROM alumnos WHERE clase_id=? AND id<>?', [$clase_id, $excluir]);
    return array_column($filas, 'alias');
}

function crear_alumnos(int $clase_id, int $n): array {
    $pool = datos_juego()['alias'];
    if (count($pool) < 30) throw new ApiError(500, 'alias');
    $usados = alias_usados($clase_id);
    $libres = array_values(array_diff($pool, $usados));
    if (count($libres) < $n) throw new ApiError(400, 'No caben tantos alumnos');
    shuffle($libres);
    $tarjetas = [];
    for ($i = 0; $i < $n; $i++) {
        $alias = $libres[$i];
        for ($intento = 0; $intento < 8; $intento++) {
            $codigo = sufijo();
            try {
                q('INSERT INTO alumnos (clase_id, alias, codigo_hash, creado) VALUES (?,?,?,?)', [$clase_id, $alias, hmac('c|' . $codigo), hoy()]);
                $tarjetas[] = ['id' => (int)bd()->lastInsertId(), 'alias' => $alias, 'codigo' => $codigo];
                break;
            } catch (PDOException $e) { if ($intento === 7) throw $e; }
        }
    }
    return $tarjetas;
}

function caducidad(): string {
    $y = (int)substr(hoy(), 0, 4); $m = (int)substr(hoy(), 5, 2);
    return ($m >= 9 ? $y + 1 : $y) . '-08-31';
}

/* ---------- autenticación ---------- */
function espacio_auth(?string $cod): array {
    if (!limite_ok('profe', 20, 600)) throw new ApiError(429, 'Demasiados intentos. Espera unos minutos.');
    $c = is_string($cod) ? normaliza_profe($cod) : null;
    $e = $c ? fila('SELECT * FROM espacios WHERE codigo_hash=?', [hmac('p|' . $c)]) : null;
    if (!$e) { limite_sumar('profe', 600); throw new ApiError(401, 'clave'); }
    return $e;
}
function clase_de(array $esp, $cid): array {
    $c = fila('SELECT * FROM clases WHERE id=? AND espacio_id=?', [(int)$cid, $esp['id']]);
    if (!$c) throw new ApiError(404, 'No existe esa clase en tu espacio');
    return $c;
}
function alumno_de(array $esp, $aid): array {
    $a = fila('SELECT a.id, a.alias, a.clase_id FROM alumnos a JOIN clases c ON c.id=a.clase_id WHERE a.id=? AND c.espacio_id=?', [(int)$aid, $esp['id']]);
    if (!$a) throw new ApiError(404, 'No existe ese alumno en tu espacio');
    return $a;
}
function jugador_auth(?string $tok): array {
    if (!$tok || strlen($tok) < 20 || strlen($tok) > 80) throw new ApiError(401, 'sesion');
    $a = fila('SELECT a.* FROM sesiones s JOIN alumnos a ON a.id=s.alumno_id WHERE s.token_hash=?', [hmac('s|' . $tok)]);
    if (!$a) throw new ApiError(401, 'sesion');
    return $a;
}

/* ---------- progreso y puntos ---------- */
function registra_dia(array &$a): int {
    $h = hoy();
    if ($a['hoy_dia'] !== $h) { $a['hoy_pts'] = 0; $a['hoy_dia'] = $h; }
    if ($a['ultimo'] === $h) return 0;
    $a['racha'] = $a['ultimo'] === ayer() ? (int)$a['racha'] + 1 : 1;
    if ($a['racha'] > $a['mejor']) $a['mejor'] = $a['racha'];
    $a['ultimo'] = $h;
    $bono = regla('constancia') + min($a['racha'] - 1, regla('racha_max'));
    $a['puntos'] = (int)$a['puntos'] + $bono;
    return $bono;
}
function guarda_alumno(array $a): void {
    q('UPDATE alumnos SET puntos=?, racha=?, mejor=?, ultimo=?, hoy_pts=?, hoy_dia=? WHERE id=?',
      [$a['puntos'], $a['racha'], $a['mejor'], $a['ultimo'], $a['hoy_pts'], $a['hoy_dia'], $a['id']]);
}
function progreso(array $a): array {
    $g = []; foreach (filas('SELECT palabra, dia FROM guardadas WHERE alumno_id=?', [$a['id']]) as $r) $g[$r['palabra']] = $r['dia'];
    $v = []; foreach (filas('SELECT palabra, hasta FROM vistas WHERE alumno_id=?', [$a['id']]) as $r) $v[$r['palabra']] = $r['hasta'];
    $c = fila('SELECT curso FROM clases WHERE id=?', [$a['clase_id']]);
    return ['alias' => $a['alias'], 'curso' => (int)($c['curso'] ?? 0), 'puntos' => (int)$a['puntos'], 'racha' => (int)$a['racha'], 'mejor' => (int)$a['mejor'],
            'hoy' => (int)$a['hoy_pts'], 'guardadas' => (object)$g, 'pospuestas' => (object)$v];
}

function con_transaccion(callable $f) {
    $pdo = bd(); $pdo->beginTransaction();
    try { $r = $f(); $pdo->commit(); return $r; }
    catch (Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
}

function carga_bloqueada(int $id): array {
    $a = fila('SELECT * FROM alumnos WHERE id=?' . bloqueo(), [$id]);
    if (!$a) throw new ApiError(401, 'sesion');
    return $a;
}

/* ---------- acciones ---------- */
function a_salud(): array {
    $r = ['ok' => false, 'version' => 1];
    try { bd(); $r['bd'] = true; }
    catch (ApiError $e) {
        $r['motivo'] = $e->getMessage();
        if ($e->getMessage() === 'bd') { $r['pdo_sqlite'] = extension_loaded('pdo_sqlite'); $r['pdo_mysql'] = extension_loaded('pdo_mysql'); $r['codigo_bd'] = $GLOBALS['ETYMOS_BDERR'] ?? ''; $r['host'] = (string)cfg('bd_host', ''); $r['usuario'] = (string)cfg('bd_usuario', ''); $r['detalle'] = $GLOBALS['ETYMOS_BDMSG'] ?? ''; }
        if ($e->getMessage() === 'config') $r['buscado'] = array_values(array_filter($GLOBALS['ETYMOS_RUTAS'] ?? [])); // solo para poder diagnosticar la instalación
        return $r;
    }
    try { q('SELECT 1 FROM clases LIMIT 1'); q('SELECT 1 FROM eventos LIMIT 1'); $r['ok'] = true; }
    catch (Throwable $e) { $r['motivo'] = 'esquema'; }
    return $r;
}

function texto_corto(array $in, string $k, int $max, bool $obligatorio, string $etq): string {
    $v = trim((string)($in[$k] ?? ''));
    if ($obligatorio && $v === '') throw new ApiError(400, "$etq: escribe algo");
    if (mb_strlen($v) > $max) throw new ApiError(400, "$etq: máximo $max caracteres");
    if (preg_match('/[<>]/', $v)) throw new ApiError(400, "$etq tiene caracteres no válidos");
    return $v;
}
/* Sin código de profe: crea un espacio nuevo y su primera clase. Con código: añade otra clase al espacio. */
function a_clase_crear(array $in): array {
    if (!limite_ok('crear', 10, 3600)) throw new ApiError(429, 'Has creado muchas clases seguidas. Inténtalo más tarde.');
    $nombre = texto_corto($in, 'nombre', 40, true, 'El nombre de la clase');
    $curso = (int)($in['curso'] ?? 0);
    $n = (int)($in['n'] ?? 0);
    if ($curso < 0 || $curso > 6) throw new ApiError(400, 'Curso no válido');
    if ($n < 1 || $n > 80) throw new ApiError(400, 'El número de alumnos debe estar entre 1 y 80');
    $nuevo = empty($in['token']); $centro = ''; $loc = ''; $esp = null;
    if ($nuevo) { $centro = texto_corto($in, 'centro', 60, false, 'El centro'); $loc = texto_corto($in, 'localidad', 60, false, 'La localidad'); }
    else {
        $esp = espacio_auth($in['token']);
        if ((int)fila('SELECT COUNT(*) n FROM clases WHERE espacio_id=?', [$esp['id']])['n'] >= 15) throw new ApiError(400, 'Un espacio admite como máximo 15 clases');
    }
    limite_sumar('crear', 3600);
    return con_transaccion(function () use ($nuevo, $nombre, $curso, $n, &$esp, $in, $centro, $loc) {
        $cod = null;
        if ($nuevo) {
            for ($i = 0; $i < 8 && !$cod; $i++) {
                $c = sufijo(9);
                try { q('INSERT INTO espacios (codigo_hash, centro, localidad, creada, caduca) VALUES (?,?,?,?,?)', [hmac('p|' . $c), $centro, $loc, hoy(), caducidad()]); $cod = $c; }
                catch (PDOException $e) { if ($i === 7) throw $e; }
            }
            $esp = fila('SELECT * FROM espacios WHERE id=?', [(int)bd()->lastInsertId()]);
        }
        q('INSERT INTO clases (nombre, curso, token_hash, creada, caduca, espacio_id) VALUES (?,?,?,?,?,?)', [$nombre, $curso, hmac('k|' . token(24)), hoy(), $esp['caduca'], $esp['id']]);
        $id = (int)bd()->lastInsertId();
        return ['token' => $cod ?? normaliza_profe((string)$in['token']), 'caduca' => $esp['caduca'], 'clase' => ['id' => $id, 'nombre' => $nombre, 'curso' => $curso], 'tarjetas' => crear_alumnos($id, $n)];
    });
}

function a_entrar(array $in): array {
    if (!limite_ok('entrar', 30, 600)) throw new ApiError(429, 'Demasiados intentos. Espera unos minutos.');
    $cod = normaliza_codigo((string)($in['codigo'] ?? ''));
    $a = $cod ? fila('SELECT * FROM alumnos WHERE codigo_hash=?', [hmac('c|' . $cod)]) : null;
    if (!$a) { limite_sumar('entrar', 600); throw new ApiError(401, 'Ese código no es correcto'); }
    $tok = token(24);
    return con_transaccion(function () use ($a, $tok) {
        q('INSERT INTO sesiones (token_hash, alumno_id, creada) VALUES (?,?,?)', [hmac('s|' . $tok), $a['id'], hoy()]);
        $a = carga_bloqueada((int)$a['id']);
        $bono = registra_dia($a);
        guarda_alumno($a);
        if ($bono) q('INSERT INTO eventos (alumno_id, dia, tipo, palabra, res, pts, uid) VALUES (?,?,?,?,?,?,?)', [$a['id'], hoy(), 'e', 'racha ' . $a['racha'], '', $bono, 'e' . hoy()]);
        return ['sesion' => $tok, 'bono' => $bono] + progreso($a);
    });
}

function a_yo(?string $bearer): array {
    $a0 = jugador_auth($bearer);
    return con_transaccion(function () use ($a0) {
        $a = carga_bloqueada((int)$a0['id']);
        $bono = registra_dia($a);
        guarda_alumno($a);
        if ($bono) q('INSERT INTO eventos (alumno_id, dia, tipo, palabra, res, pts, uid) VALUES (?,?,?,?,?,?,?)', [$a['id'], hoy(), 'e', 'racha ' . $a['racha'], '', $bono, 'e' . hoy()]);
        return ['bono' => $bono] + progreso($a);
    });
}

function a_salir(?string $bearer): array {
    jugador_auth($bearer);
    q('DELETE FROM sesiones WHERE token_hash=?', [hmac('s|' . $bearer)]);
    return ['ok' => true];
}

function a_lote(?string $bearer, array $in): array {
    $a0 = jugador_auth($bearer);
    $lote = $in['lote'] ?? null;
    if (!is_array($lote)) throw new ApiError(400, 'Lote no válido');
    $lote = array_slice(array_values($lote), 0, regla('max_lote'));
    $validas = datos_juego()['palabras'];
    return con_transaccion(function () use ($a0, $lote, $validas) {
        $a = carga_bloqueada((int)$a0['id']);
        $ganados = registra_dia($a);
        $filas = [];
        if ($ganados) $filas[] = ['e', 'racha ' . $a['racha'], '', $ganados, 'e' . hoy()];
        $uids = [];
        foreach ($lote as $ev) if (is_array($ev) && isset($ev['i']) && is_string($ev['i'])) $uids[] = substr($ev['i'], 0, 40);
        $vistos = [];
        if ($uids) foreach (filas('SELECT uid FROM eventos WHERE alumno_id=? AND uid IN (' . marcas($uids) . ')', array_merge([$a['id']], $uids)) as $r) $vistos[$r['uid']] = 1;
        $nuevos = [];
        $guardadas = array_column(filas('SELECT palabra FROM guardadas WHERE alumno_id=?', [$a['id']]), 'palabra', 'palabra');
        $suma = function (int $p) use (&$a, &$ganados): int {
            $n = max(0, min($p, regla('tope_diario') - (int)$a['hoy_pts']));
            $a['hoy_pts'] += $n; $a['puntos'] += $n; $ganados += $n; return $n;
        };
        foreach ($lote as $ev) {
            if (!is_array($ev) || !isset($ev['i'], $ev['t'], $ev['k']) || !is_string($ev['i']) || !is_string($ev['t']) || !is_string($ev['k'])) continue;
            $uid = substr($ev['i'], 0, 40);
            if ($uid === '' || isset($vistos[$uid]) || isset($nuevos[$uid])) continue;
            $k = trim($ev['k']);
            if ($k === '' || mb_strlen($k) > 60 || !isset($validas[$k])) continue;
            $n = 0; $res = ''; $t = $ev['t'];
            if ($t === 'g') {
                if (!isset($guardadas[$k])) {
                    if (count($guardadas) >= regla('max_guardadas')) continue;
                    q('INSERT INTO guardadas (alumno_id, palabra, dia) VALUES (?,?,?)', [$a['id'], $k, hoy()]);
                    $guardadas[$k] = $k;
                    $n = $suma(regla('guardar'));
                }
                q('DELETE FROM vistas WHERE alumno_id=? AND palabra=?', [$a['id'], $k]);
                $res = 'guardada';
            } elseif ($t === 'v') {
                $h = (string)($ev['h'] ?? '');
                if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $h)) continue;
                if (!isset($guardadas[$k])) {
                    q('DELETE FROM vistas WHERE alumno_id=? AND palabra=?', [$a['id'], $k]);
                    q('INSERT INTO vistas (alumno_id, palabra, hasta) VALUES (?,?,?)', [$a['id'], $k, $h]);
                }
                $res = 'vista';
            } elseif ($t === 'q') {
                $ok = !empty($ev['ok']);
                if ($ok) $n = $suma(regla('quiz') + ((int)($ev['p'] ?? 1) === 0 ? regla('quiz_sin_pista') : 0));
                $res = $ok ? 'acierto' : 'fallo';
            } elseif ($t === 'c') {
                $l = !empty($ev['l']);
                $n = $suma($l ? regla('corta_limpia') : regla('corta_con_fallos'));
                $res = $l ? 'limpia' : 'con fallos';
            } else continue;
            $nuevos[$uid] = 1;
            $filas[] = [$t, $k, $res, $n, $uid];
        }
        foreach ($filas as $f) q('INSERT INTO eventos (alumno_id, dia, tipo, palabra, res, pts, uid) VALUES (?,?,?,?,?,?,?)', [$a['id'], hoy(), $f[0], $f[1], $f[2], $f[3], $f[4]]);
        guarda_alumno($a);
        return ['ganados' => $ganados] + progreso($a);
    });
}

/* ---------- panel de la clase (solo alias, nunca nombres) ---------- */
function a_panel(array $in): array {
    $esp = espacio_auth($in['token'] ?? null);
    $hoy = hoy();
    $clases = filas('SELECT c.id, c.nombre, c.curso, (SELECT COUNT(*) FROM alumnos a WHERE a.clase_id=c.id) AS alumnos FROM clases c WHERE c.espacio_id=? ORDER BY c.curso, c.nombre, c.id', [$esp['id']]);
    $sel = (int)($in['clase_id'] ?? 0);                       // 0 = todas las clases del espacio
    if ($sel) clase_de($esp, $sel);
    $al = $sel
        ? filas('SELECT id, clase_id, alias, puntos, racha, mejor, ultimo FROM alumnos WHERE clase_id=? ORDER BY alias', [$sel])
        : filas('SELECT a.id, a.clase_id, a.alias, a.puntos, a.racha, a.mejor, a.ultimo FROM alumnos a JOIN clases c ON c.id=a.clase_id WHERE c.espacio_id=? ORDER BY c.curso, c.nombre, a.alias', [$esp['id']]);
    $ids = array_map(fn($x) => (int)$x['id'], $al);
    $res = ['espacio' => ['centro' => $esp['centro'], 'localidad' => $esp['localidad'], 'caduca' => $esp['caduca'], 'creada' => $esp['creada']],
            'clases' => array_map(fn($c) => ['id' => (int)$c['id'], 'nombre' => $c['nombre'], 'curso' => (int)$c['curso'], 'alumnos' => (int)$c['alumnos']], $clases), 'sel' => $sel, 'hoy' => $hoy,
            'alumnos' => [], 'fallos' => [], 'actividad' => [], 'masGuardadas' => []];
    if (!$ids) return $res;
    $m = marcas($ids);
    $stat = [];
    foreach (filas("SELECT alumno_id,
        SUM(CASE WHEN tipo='q' THEN 1 ELSE 0 END) AS qn, SUM(CASE WHEN tipo='q' AND res='acierto' THEN 1 ELSE 0 END) AS qo,
        SUM(CASE WHEN tipo='c' THEN 1 ELSE 0 END) AS cn, SUM(CASE WHEN tipo='c' AND res='limpia' THEN 1 ELSE 0 END) AS cl
        FROM eventos WHERE alumno_id IN ($m) GROUP BY alumno_id", $ids) as $r) $stat[(int)$r['alumno_id']] = $r;
    $d7 = []; $desde7 = dia_de(ahora() - 6 * 86400);
    foreach (filas("SELECT alumno_id, COUNT(DISTINCT dia) AS n FROM eventos WHERE tipo<>'e' AND dia>=? AND alumno_id IN ($m) GROUP BY alumno_id", array_merge([$desde7], $ids)) as $r) $d7[(int)$r['alumno_id']] = (int)$r['n'];
    $hoyAct = [];
    foreach (filas("SELECT DISTINCT alumno_id FROM eventos WHERE tipo<>'e' AND dia=? AND alumno_id IN ($m)", array_merge([$hoy], $ids)) as $r) $hoyAct[(int)$r['alumno_id']] = 1;
    $gu = [];
    foreach (filas("SELECT alumno_id, COUNT(*) AS n FROM guardadas WHERE alumno_id IN ($m) GROUP BY alumno_id", $ids) as $r) $gu[(int)$r['alumno_id']] = (int)$r['n'];
    foreach ($al as $a) {
        $i = (int)$a['id']; $s = $stat[$i] ?? null;
        $estado = $a['ultimo'] === '' ? 'sinentrar' : (function ($x) { return $x <= 2 ? 'activo' : ($x <= 7 ? 'flojo' : 'inactivo'); })(dif_dias($a['ultimo'], $hoy));
        $res['alumnos'][] = ['id' => $i, 'clase_id' => (int)$a['clase_id'], 'alias' => $a['alias'], 'puntos' => (int)$a['puntos'], 'racha' => (int)$a['racha'], 'mejor' => (int)$a['mejor'], 'ultimo' => $a['ultimo'],
            'guardadas' => $gu[$i] ?? 0, 'quizN' => (int)($s['qn'] ?? 0), 'quizOk' => (int)($s['qo'] ?? 0), 'cortaN' => (int)($s['cn'] ?? 0), 'cortaL' => (int)($s['cl'] ?? 0),
            'dias7' => $d7[$i] ?? 0, 'hoy' => isset($hoyAct[$i]) ? 1 : 0, 'estado' => $estado];
    }
    $minInt = 5; $fal = [];
    foreach (filas("SELECT palabra, COUNT(*) AS n,
        SUM(CASE WHEN (tipo='q' AND res='fallo') OR (tipo='c' AND res<>'limpia') THEN 1 ELSE 0 END) AS f,
        COUNT(DISTINCT CASE WHEN (tipo='q' AND res='fallo') OR (tipo='c' AND res<>'limpia') THEN alumno_id END) AS al
        FROM eventos WHERE tipo IN ('q','c') AND alumno_id IN ($m) GROUP BY palabra", $ids) as $r) {
        if ((int)$r['n'] >= $minInt && (int)$r['f'] > 0) $fal[] = ['palabra' => $r['palabra'], 'intentos' => (int)$r['n'], 'fallos' => (int)$r['f'], 'pct' => (int)round(100 * $r['f'] / $r['n']), 'alumnos' => (int)$r['al']];
    }
    usort($fal, fn($x, $y) => [$y['pct'], $y['fallos']] <=> [$x['pct'], $x['fallos']]);
    $res['fallos'] = array_slice($fal, 0, 15);
    $act = [];
    foreach (filas("SELECT dia, COUNT(*) AS e, COUNT(DISTINCT alumno_id) AS a FROM eventos WHERE tipo<>'e' AND dia>=? AND alumno_id IN ($m) GROUP BY dia", array_merge([dia_de(ahora() - 13 * 86400)], $ids)) as $r) $act[$r['dia']] = $r;
    for ($i = 13; $i >= 0; $i--) {
        $d = dia_de(ahora() - $i * 86400);
        $res['actividad'][] = ['dia' => $d, 'e' => (int)($act[$d]['e'] ?? 0), 'a' => (int)($act[$d]['a'] ?? 0)];
    }
    foreach (filas("SELECT palabra, COUNT(*) AS n FROM guardadas WHERE alumno_id IN ($m) GROUP BY palabra ORDER BY n DESC, palabra LIMIT 10", $ids) as $r) $res['masGuardadas'][] = ['palabra' => $r['palabra'], 'n' => (int)$r['n']];
    return $res;
}

function a_mas_tarjetas(array $in): array {
    $esp = espacio_auth($in['token'] ?? null);
    $c = clase_de($esp, $in['clase_id'] ?? 0);
    $n = (int)($in['n'] ?? 0);
    if ($n < 1 || $n > 80) throw new ApiError(400, 'Número no válido');
    $total = (int)fila('SELECT COUNT(*) AS n FROM alumnos WHERE clase_id=?', [$c['id']])['n'];
    if ($total + $n > 120) throw new ApiError(400, 'Una clase admite como máximo 120 alumnos');
    return con_transaccion(fn() => ['tarjetas' => crear_alumnos((int)$c['id'], $n)]);
}

function a_nuevo_codigo(array $in): array {
    $esp = espacio_auth($in['token'] ?? null);
    $a = alumno_de($esp, $in['id'] ?? 0);
    return con_transaccion(function () use ($a) {
        $codigo = sufijo();
        q('UPDATE alumnos SET codigo_hash=? WHERE id=?', [hmac('c|' . $codigo), $a['id']]);
        q('DELETE FROM sesiones WHERE alumno_id=?', [$a['id']]);
        return ['id' => (int)$a['id'], 'alias' => $a['alias'], 'codigo' => $codigo];
    });
}

function a_quitar(array $in): array {
    $esp = espacio_auth($in['token'] ?? null);
    $a = alumno_de($esp, $in['id'] ?? 0);
    return ['quitados' => q('DELETE FROM alumnos WHERE id=?', [$a['id']])->rowCount()];
}

function a_clase_borrar(array $in): array {
    $esp = espacio_auth($in['token'] ?? null);
    $c = clase_de($esp, $in['clase_id'] ?? 0);
    if (($in['confirmo'] ?? '') !== $c['nombre']) throw new ApiError(400, 'Para borrar la clase escribe su nombre exacto');
    borrar_clase((int)$c['id']);
    $queda = (int)fila('SELECT COUNT(*) n FROM clases WHERE espacio_id=?', [$esp['id']])['n'];
    if (!$queda) q('DELETE FROM espacios WHERE id=?', [$esp['id']]);
    return ['ok' => true, 'quedan' => $queda];
}
function borrar_clase(int $id): void {
    con_transaccion(function () use ($id) {
        $ids = array_column(filas('SELECT id FROM alumnos WHERE clase_id=?', [$id]), 'id');
        foreach (['sesiones', 'guardadas', 'vistas', 'eventos'] as $t) if ($ids) q("DELETE FROM $t WHERE alumno_id IN (" . marcas($ids) . ')', $ids);
        q('DELETE FROM alumnos WHERE clase_id=?', [$id]);
        q('DELETE FROM clases WHERE id=?', [$id]);
    });
}

function a_alias_libres(?string $bearer): array {
    $a = jugador_auth($bearer);
    $usados = array_flip(alias_usados((int)$a['clase_id'], (int)$a['id']));
    $libres = array_values(array_filter(datos_juego()['alias'], fn($x) => !isset($usados[$x])));
    sort($libres);
    return ['actual' => $a['alias'], 'libres' => $libres];
}
function a_elegir_alias(?string $bearer, array $in): array {
    $a0 = jugador_auth($bearer);
    $nuevo = strtolower(trim((string)($in['alias'] ?? '')));
    if (!in_array($nuevo, datos_juego()['alias'], true)) throw new ApiError(400, 'Esa pieza no está en la lista');
    if (!limite_ok('alias', 30, 3600)) throw new ApiError(429, 'Has cambiado muchas veces. Inténtalo más tarde.');
    limite_sumar('alias', 3600);
    return con_transaccion(function () use ($a0, $nuevo) {
        $a = carga_bloqueada((int)$a0['id']);
        if ($a['alias'] !== $nuevo) {
            if (in_array($nuevo, alias_usados((int)$a['clase_id'], (int)$a['id']), true)) throw new ApiError(409, 'Esa pieza ya la tiene otra persona de tu colegio');
            try { q('UPDATE alumnos SET alias=? WHERE id=?', [$nuevo, $a['id']]); }
            catch (PDOException $e) { throw new ApiError(409, 'Esa pieza acaba de elegirla otra persona de tu clase'); } // dos a la vez: gana el primero
            $a['alias'] = $nuevo;
        }
        return progreso($a);
    });
}

function a_proponer(?string $bearer, array $in): array {
    $a = jugador_auth($bearer);
    $pal = mb_strtolower(trim((string)($in['palabra'] ?? '')), 'UTF-8'); $nota = trim((string)($in['nota'] ?? ''));
    if ($pal === '' || mb_strlen($pal) > 60 || mb_strlen($nota) > 300) throw new ApiError(400, 'Texto no válido');
    $de = strtolower(trim((string)($in['ejemplo_de'] ?? '')));
    if ($de !== '' && !preg_match('/^[a-z0-9]{1,16}$/', $de)) $de = '';   // clave de la pieza de la que es ejemplo (opcional)
    if (isset(datos_juego()['palabras'][$pal])) return ['duplicada' => true, 'motivo' => 'ya está entre las palabras de étymos.'];
    if (!limite_ok('proponer', 60, 3600)) throw new ApiError(429, 'Has enviado muchas propuestas. Inténtalo más tarde.');
    limite_sumar('proponer', 3600);
    insertar_propuesta($pal, $nota, $a['clase_id'], $de);
    avisar_propuesta($pal, $de);
    propuesta_a_la_hoja();
    return ['duplicada' => false];
}

/** Guarda la propuesta; si la base es anterior y le falta la columna ejemplo_de (MySQL o SQLite), la crea y reintenta. */
function insertar_propuesta(string $pal, string $nota, $clase, string $de): void {
    q('UPDATE propuestas SET estado=? WHERE palabra=? AND estado=?', ['descartada', $pal, 'buzon']);   // si la reenvían (p. ej. porque la borraron de la hoja), la nueva sustituye a la copia anterior
    $sql = 'INSERT INTO propuestas (fecha, palabra, nota, clase_id, ejemplo_de) VALUES (?,?,?,?,?)'; $p = [hoy(), $pal, $nota, $clase, $de];
    try { q($sql, $p); return; } catch (PDOException $e) { error_log('etymos propuesta: ' . $e->getMessage()); }
    try { bd()->exec("ALTER TABLE propuestas ADD COLUMN ejemplo_de VARCHAR(20) NOT NULL DEFAULT ''"); } catch (Throwable $e) { error_log('etymos alter: ' . $e->getMessage()); }
    q($sql, $p);
}

/** Manda la propuesta al Buzón de la hoja (sin datos personales) y la marca como enviada. Si falla, queda «nueva» para el panel. Nunca rompe el envío. */
function propuesta_a_la_hoja(?int $id = null): void {
    try {
        if ((string)cfg('hoja_id', '') === '' && !isset($GLOBALS['ETYMOS_HOJA_FALSA'])) return;
        require_once __DIR__ . '/admin.php';
        $ps = $id ? filas('SELECT * FROM propuestas WHERE id=? AND estado=?', [$id, 'nueva']) : filas('SELECT * FROM propuestas WHERE estado=? ORDER BY id LIMIT 100', ['nueva']);
        if (!$ps) return;
        $filas = array_map(fn($p) => [$p['fecha'], $p['palabra'], (($p['ejemplo_de'] ?? '') !== '' ? '[ejemplo de ' . $p['ejemplo_de'] . '] ' : '') . $p['nota'], 'nueva'], $ps);
        g_seguro(fn() => hoja_anexar(g_cfg(), 'Buzón!A:D', $filas));
        foreach ($ps as $p) q('UPDATE propuestas SET estado=? WHERE id=?', ['buzon', $p['id']]);   // copiada al Buzón; sigue visible en el panel hasta completarla o descartarla
    } catch (Throwable $e) { error_log('etymos buzon: ' . $e->getMessage()); }
}

/** Avisa al móvil del profe (ntfy y/o correo, según la configuración) de que hay una propuesta nueva. Nunca rompe el envío. */
function avisar_propuesta(string $pal, string $de): void {
    try {
        $topic = (string)cfg('aviso_ntfy', ''); $correo = (string)cfg('aviso_correo', '');
        if ($topic === '' && $correo === '') return;
        $k = hmac('aviso'); $r = fila('SELECT desde, n FROM limites WHERE clave=?', [$k]);   // tope: 20 avisos por hora entre todos
        if ($r && ahora() - (int)$r['desde'] <= 3600) { if ((int)$r['n'] >= 20) return; q('UPDATE limites SET n=n+1 WHERE clave=?', [$k]); }
        else { q('DELETE FROM limites WHERE clave=?', [$k]); q('INSERT INTO limites (clave, desde, n) VALUES (?,?,1)', [$k, ahora()]); }
        $n = (int)(fila("SELECT COUNT(*) AS n FROM propuestas WHERE estado IN ('nueva','buzon')")['n'] ?? 0);
        $texto = $pal !== '' ? 'Nueva propuesta en étymos: ' . $pal . ($de !== '' ? ' (ejemplo de ' . $de . ')' : '') . ($n > 1 ? ". Hay $n por revisar." : '.') : $de;   // $pal vacío: $de lleva el texto del aviso
        if (isset($GLOBALS['ETYMOS_AVISO_FALSO'])) { ($GLOBALS['ETYMOS_AVISO_FALSO'])($texto); return; }
        if (strpos($topic, 'https://') === 0) {
            $ch = curl_init($topic);
            curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $texto, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 4, CURLOPT_CONNECTTIMEOUT => 3,
                CURLOPT_HTTPHEADER => ['Title: etymos', 'Click: ' . (string)cfg('aviso_enlace', ''), 'Content-Type: text/plain; charset=utf-8']]);
            curl_exec($ch); curl_close($ch);
        }
        if ($correo !== '' && filter_var($correo, FILTER_VALIDATE_EMAIL)) {
            @mail($correo, '=?UTF-8?B?' . base64_encode('étymos: nueva propuesta') . '?=', $texto, 'Content-Type: text/plain; charset=UTF-8' . "\r\n" . 'From: ' . (string)cfg('aviso_de', 'etymos@acercate.pro'));
        }
    } catch (Throwable $e) { error_log('etymos aviso: ' . $e->getMessage()); }
}

/** Opinión de quien usa la app: de 1 a 5 estrellas y un comentario opcional. Anónima: no se guarda nada que identifique a nadie. */
function a_opinar(array $in): array {
    $e = (int)($in['estrellas'] ?? 0); $t = trim((string)($in['texto'] ?? ''));
    $t = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $t));
    if ($e < 1 || $e > 5) throw new ApiError(400, 'Elige de 1 a 5 estrellas');
    if (mb_strlen($t, 'UTF-8') > 500) throw new ApiError(400, 'El comentario es demasiado largo (máximo 500 caracteres)');
    if (!limite_ok('opinar', 5, 3600)) throw new ApiError(429, 'Has enviado varias opiniones seguidas. Inténtalo más tarde.');
    limite_sumar('opinar', 3600);
    $sql = 'INSERT INTO opiniones (fecha, estrellas, texto) VALUES (?,?,?)';
    try { q($sql, [hoy(), $e, $t]); }
    catch (PDOException $x) { bd()->exec(esquema_opiniones(es_mysql() ? 'mysql' : 'sqlite')); q($sql, [hoy(), $e, $t]); }   // bases anteriores: se crea la tabla y se reintenta
    avisar_propuesta('', str_repeat('★', $e) . str_repeat('☆', 5 - $e) . ' en étymos' . ($t !== '' ? ': ' . mb_substr($t, 0, 120, 'UTF-8') : '.'));
    return ['gracias' => true];
}

/** Propuesta desde el modo libre (sin clase): sin datos personales, con límites por IP y tope de pendientes. */
function a_proponer_libre(array $in): array {
    $pal = mb_strtolower(trim((string)($in['palabra'] ?? '')), 'UTF-8'); $nota = trim((string)($in['nota'] ?? ''));
    $de = strtolower(trim((string)($in['ejemplo_de'] ?? ''))); if ($de !== '' && !preg_match('/^[a-z0-9]{1,16}$/', $de)) $de = '';
    if (!preg_match('/^[\p{L}\-]{3,40}$/u', $pal) || mb_strlen($nota) > 300) throw new ApiError(400, 'Escribe una sola palabra, solo con letras');
    if (isset(datos_juego()['palabras'][$pal])) return ['duplicada' => true, 'motivo' => 'ya está entre las palabras de étymos.'];
    if (fila('SELECT id FROM propuestas WHERE palabra=? AND estado=?', [$pal, 'nueva'])) return ['duplicada' => true, 'motivo' => 'ya la han propuesto y está pendiente de revisar.'];
    if (!limite_ok('proponer_libre', 30, 3600)) throw new ApiError(429, 'Has enviado muchas propuestas. Inténtalo más tarde.');
    if ((int)(fila("SELECT COUNT(*) AS n FROM propuestas WHERE estado='nueva' AND clase_id IS NULL")['n'] ?? 0) >= 500) throw new ApiError(429, 'Ahora mismo hay demasiadas propuestas pendientes. Inténtalo más adelante.');
    limite_sumar('proponer_libre', 3600);
    insertar_propuesta($pal, $nota, null, $de);
    avisar_propuesta($pal, $de);
    propuesta_a_la_hoja();
    return ['duplicada' => false];
}

/* ---------- enrutador ---------- */
function manejar(string $accion, string $metodo, array $in, ?string $bearer): array {
    try {
        if ($accion === 'salud') return [200, a_salud()];
        if ($accion === 'datos') { require_once __DIR__ . '/admin.php'; return [200, a_datos()]; }
        if ($metodo !== 'POST') throw new ApiError(405, 'Método no permitido');
        if (strpos($accion, 'admin_') === 0) {
            require_once __DIR__ . '/admin.php';
            switch ($accion) {
                case 'admin_estado': return [200, a_admin_estado($in)];
                case 'admin_publicar': return [200, a_admin_publicar($in)];
                case 'admin_palabras': return [200, a_admin_palabras($in)];
                case 'admin_rev_cargar': return [200, a_admin_rev_cargar($in)];
                case 'admin_rev_guardar': return [200, a_admin_rev_guardar($in)];
                case 'admin_rev_guardar_pieza': return [200, a_admin_rev_guardar_pieza($in)];
                case 'admin_propuestas': return [200, a_admin_propuestas($in)];
                case 'admin_opiniones': return [200, a_admin_opiniones($in)];
                case 'admin_opinion': return [200, a_admin_opinion($in)];
                case 'admin_propuesta': return [200, a_admin_propuesta($in)];
                case 'admin_ia_probar': return [200, a_admin_ia_probar($in)];
                case 'admin_ia_anadir': return [200, a_admin_ia_anadir($in)];
                case 'admin_ia_completar': return [200, a_admin_ia_completar($in)];
            }
            throw new ApiError(404, 'No existe');
        }
        switch ($accion) {
            case 'clase_crear': return [200, a_clase_crear($in)];
            case 'entrar': return [200, a_entrar($in)];
            case 'yo': return [200, a_yo($bearer)];
            case 'salir': return [200, a_salir($bearer)];
            case 'lote': return [200, a_lote($bearer, $in)];
            case 'proponer': return [200, a_proponer($bearer, $in)];
            case 'proponer_libre': return [200, a_proponer_libre($in)];
            case 'opinar': return [200, a_opinar($in)];
            case 'alias_libres': return [200, a_alias_libres($bearer)];
            case 'elegir_alias': return [200, a_elegir_alias($bearer, $in)];
            case 'panel': return [200, a_panel($in)];
            case 'mas_tarjetas': return [200, a_mas_tarjetas($in)];
            case 'nuevo_codigo': return [200, a_nuevo_codigo($in)];
            case 'quitar': return [200, a_quitar($in)];
            case 'clase_borrar': return [200, a_clase_borrar($in)];
        }
        throw new ApiError(404, 'No existe');
    } catch (ApiError $e) {
        if ($e->estado === 503) return [503, ['error' => 'El servidor de clases todavía no está listo (' . $e->getMessage() . '). Avisa a quien administra étymos.']];
        return [$e->estado, ['error' => $e->getMessage()]];
    } catch (Throwable $e) {
        error_log('etymos: ' . $e->getMessage());
        return [500, ['error' => 'Error del servidor']];
    }
}
