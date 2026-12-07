<?php
/* étymos · limpieza diaria (tarea programada de DonDominio). Solo se ejecuta desde la línea de comandos.
   Borra las clases caducadas, las sesiones antiguas y los contadores de límites. */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('ETYMOS', 1);
require __DIR__ . '/nucleo.php';
$hoy = hoy();
$n = 0;
foreach (filas('SELECT id FROM clases WHERE caduca < ?', [$hoy]) as $c) { borrar_clase((int)$c['id']); $n++; }
q('DELETE FROM espacios WHERE id NOT IN (SELECT espacio_id FROM clases WHERE espacio_id IS NOT NULL)');
q('DELETE FROM sesiones WHERE creada < ?', [dia_de(ahora() - 400 * 86400)]);
q('DELETE FROM limites WHERE desde < ?', [ahora() - 86400]);
q('DELETE FROM propuestas WHERE fecha < ? AND estado <> ?', [dia_de(ahora() - 365 * 86400), 'nueva']);
echo "Clases caducadas borradas: $n\n";
