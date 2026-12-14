<?php
/**
 * Hapus gambar informasi. Body JSON: { "paths": ["uploads/info/xxxx.webp", ...] }
 */
require __DIR__ . '/_bootstrap.php';
require_post();

$body = json_decode(file_get_contents('php://input'), true);
$paths = is_array($body) && isset($body['paths']) && is_array($body['paths']) ? $body['paths'] : [];

$deleted = [];
foreach ($paths as $p) {
    // Hanya nama file hasil upload yang valid di dalam uploads/info/
    if (!is_string($p) || !preg_match('#^uploads/info/[a-f0-9]{16}\.(jpg|png|webp)$#', $p)) {
        continue;
    }
    $full = root_dir() . '/' . $p;
    if (is_file($full) && @unlink($full)) {
        $deleted[] = $p;
    }
}

json_out(['ok' => true, 'deleted' => $deleted]);
