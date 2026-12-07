<?php
/* étymos · construye y publica las palabras a partir de la hoja de cálculo.
 * La hoja es la fuente; el panel de administración la edita y publica. El juego lee el archivo publicado. */
if (!defined('ETYMOS')) { http_response_code(404); exit; }

function d_norm(string $s): string {   // sin acentos ni signos, en minúsculas (no depende de iconv ni de la configuración regional)
    $t = strtr(mb_strtolower($s, 'UTF-8'), ['á' => 'a', 'à' => 'a', 'ä' => 'a', 'é' => 'e', 'è' => 'e', 'ë' => 'e', 'í' => 'i', 'ì' => 'i', 'ï' => 'i', 'ó' => 'o', 'ò' => 'o', 'ö' => 'o', 'ú' => 'u', 'ù' => 'u', 'ü' => 'u', 'ñ' => 'n', 'ç' => 'c']);
    return trim(preg_replace('/[^a-z0-9 ]/', '', $t));
}
function d_idioma(string $t): string {   // «griego y latín» cuenta como griego, como hasta ahora
    $n = d_norm($t); return strpos($n, 'griego') === 0 ? 'g' : (strpos($n, 'latin') === 0 ? 'l' : '');
}
function d_limpia(string $s): string { return trim(preg_replace('/\s+/u', ' ', $s)); }
function d_curso(string $t): int {
    if (!preg_match('/^\s*(\d)\s*[ºo°]?\s*(eso|bach\w*|b)?/iu', $t, $m)) return 0;
    $n = (int)$m[1]; $b = isset($m[2]) && stripos($m[2], 'b') === 0;
    return $b && in_array($n, [1, 2], true) ? 4 + $n : ($n >= 1 && $n <= 4 ? $n : 0);
}
function d_texto_ok(string $s): bool { return $s !== '' && !preg_match('/[<>]/', $s) && mb_strlen($s) <= 400; }

function datos_ruta(): string {
    $d = cfg('datos_dir', '');
    if ($d === '') { $d = dirname((string)cfg('google_cuenta', '')) . '/etymos-data'; }
    return rtrim($d, '/') . '/palabras-publicadas.json';
}
function datos_publicados(): ?array {
    $f = datos_ruta();
    $j = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
    return is_array($j) && !empty($j['palabras']) ? $j : null;
}

/** $pal y $pz: filas de la hoja (con la cabecera). $base: datos anteriores, de donde se toma la escritura griega. */
function datos_de_hojas(array $pal, array $pz, array $base): array {
    $griego = [];
    foreach (($base['palabras'] ?? []) as $w) foreach (($w['p'] ?? []) as $x) if (!empty($x['r'])) $griego[d_norm($x['t']) . '|' . $x['l']] = [$x['r'], $x['tr'] ?? ''];
    $col = function (array $cab): array { $m = []; foreach ($cab as $i => $c) $m[d_norm((string)$c)] = $i; return $m; };
    $c = $col($pal[0] ?? []);
    foreach (['palabra', 'parte 1', 'significado 1', 'idioma 1', 'parte 2', 'significado 2', 'idioma 2', 'significado literal', 'uso', 'tema', 'curso', 'estado'] as $n)
        if (!isset($c[$n])) throw new RuntimeException("Falta la columna «$n» en la pestaña Palabras");
    $v = fn(array $f, string $n) => isset($c[$n], $f[$c[$n]]) ? d_limpia((string)$f[$c[$n]]) : '';
    $palabras = []; $omitidas = [];
    foreach (array_slice($pal, 1) as $f) {
        $pa = $v($f, 'palabra'); if ($pa === '') continue;
        if (d_norm($v($f, 'estado')) !== 'ok') { $omitidas[] = $pa; continue; }
        $partes = [];
        foreach (['1', '2'] as $n) {
            $t = $v($f, "parte $n"); $s = $v($f, "significado $n"); $i = d_idioma($v($f, "idioma $n"));
            if (!d_texto_ok($t) || !d_texto_ok($s) || $i === '') { $partes = null; break; }
            [$r, $tr] = $griego[d_norm($t) . '|' . $i] ?? ['', ''];
            $partes[] = ['t' => $t, 's' => $s, 'l' => $i, 'r' => $r, 'tr' => $tr];
        }
        $lit = $v($f, 'significado literal'); $uso = $v($f, 'uso'); $tema = $v($f, 'tema');
        if (!$partes || !d_texto_ok($lit) || !d_texto_ok($uso) || preg_match('/[<>]/', $tema)) { $omitidas[] = $pa . ' (incompleta)'; continue; }
        $ej = isset($c['ejemplo']) && in_array(d_norm($v($f, 'ejemplo')), ['si', 'x', 'true', '1', 'verdadero'], true);
        $palabras[] = ['guion' => $tema, 'p' => $partes, 'lit' => $lit, 'uso' => $uso, 'curso' => d_curso($v($f, 'curso')), 'ejemplo' => $ej];
    }
    $c = $col($pz[0] ?? []);
    $v = fn(array $f, string $n) => isset($c[$n], $f[$c[$n]]) ? d_limpia((string)$f[$c[$n]]) : '';   // (las flechas copian $c al crearse: se rehace con las columnas de esta pestaña)
    foreach (['clave', 'forma', 'tipo', 'idioma', 'significado', 'estado'] as $n) if (!isset($c[$n])) throw new RuntimeException("Falta la columna «$n» en Prefijos y sufijos");
    $tipos = ['prefijo' => 'p', 'sufijo' => 's', 'raiz' => 'r'];
    $elem = []; $alias = []; $vars = [];
    foreach (array_slice($pz, 1) as $f) {
        $k = $v($f, 'clave'); if ($k === '' || !preg_match('/^[a-z0-9]{1,16}$/', $k)) continue;
        if (in_array(d_norm($v($f, 'estado')), ['descartada', 'descartado', 'revisar', 'propuesta'], true)) continue;
        $t = $tipos[d_norm($v($f, 'tipo'))] ?? ''; $o = d_idioma($v($f, 'idioma'));
        $forma = $v($f, 'forma'); $s = $v($f, 'significado');
        if ($t === '' || $o === '' || !d_texto_ok($forma) || !d_texto_ok($s)) continue;
        $elem[] = ['clave' => $k, 'forma' => $forma, 'tipo' => $t, 'o' => $o, 's' => $s];
        if (in_array(d_norm($v($f, 'alias')), ['true', 'verdadero', 'si', 'x', '1'], true)) $alias[] = $k;
        $vs = array_values(array_filter(array_map('trim', preg_split('/[,;]/', $v($f, 'variantes')))));
        if ($vs) $vars[$k] = $vs;
    }
    $claves = array_column($elem, 'clave'); $sim = [];   // variantes simétricas: si a↔b, las dos fichas lo muestran
    foreach ($vars as $a => $lista) foreach ($lista as $b) if (in_array($b, $claves, true) && $a !== $b) { $sim[$a][$b] = 1; $sim[$b][$a] = 1; }
    foreach ($elem as &$e) if (!empty($sim[$e['clave']])) $e['v'] = array_keys($sim[$e['clave']]);
    unset($e);
    return ['version' => (int)($base['version'] ?? 1), 'palabras' => $palabras, 'elementos' => $elem, 'alias' => $alias, 'omitidas' => $omitidas];
}

function datos_publicar(array $gcfg): array {
    $base = datos_publicados() ?? json_decode((string)@file_get_contents(__DIR__ . '/../datos/palabras.json'), true) ?? [];
    $d = datos_de_hojas(hoja_leer($gcfg, 'Palabras!A1:Z2000'), hoja_leer($gcfg, "'Prefijos y sufijos'!A1:Z2000"), $base);
    // freno de seguridad: una hoja vacía o rota no puede dejar el juego sin palabras
    if (count($d['palabras']) < 100 || count($d['elementos']) < 100) throw new RuntimeException('La hoja tiene muy pocas palabras (' . count($d['palabras']) . ') o piezas (' . count($d['elementos']) . '): no publico');
    $omitidas = $d['omitidas']; unset($d['omitidas']);
    $d['publicado'] = date('c');
    $f = datos_ruta(); $dir = dirname($f);
    if (!is_dir($dir) && !@mkdir($dir, 0750, true)) throw new RuntimeException('No puedo crear la carpeta de datos');
    $tmp = $f . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (file_put_contents($tmp, json_encode($d, JSON_UNESCAPED_UNICODE)) === false || !@rename($tmp, $f)) { @unlink($tmp); throw new RuntimeException('No puedo guardar los datos publicados'); }
    $mazo = count(array_filter($d['palabras'], fn($w) => !$w['ejemplo']));
    return ['palabras' => count($d['palabras']), 'mazo' => $mazo, 'piezas' => count($d['elementos']), 'alias' => count($d['alias']), 'omitidas' => $omitidas, 'fecha' => $d['publicado']];
}
