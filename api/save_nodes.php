<?php
/**
 * Simpan data/nodes.json (dengan backup otomatis & penulisan atomik).
 */
require __DIR__ . '/_bootstrap.php';
require_post();

const MAX_BACKUPS = 20;

$raw = file_get_contents('php://input');
if (!$raw) {
    json_out(['ok' => false, 'error' => 'Payload kosong'], 400);
}

$decoded = json_decode($raw, true);
if (!is_array($decoded) || !isset($decoded['nodes']) || !is_array($decoded['nodes']) || !isset($decoded['meta']) || !is_array($decoded['meta'])) {
    json_out(['ok' => false, 'error' => 'Format JSON tidak valid'], 400);
}
if (count($decoded['nodes']) < 1) {
    json_out(['ok' => false, 'error' => 'Data node kosong, penyimpanan dibatalkan'], 400);
}

$dataDir = root_dir() . '/data';
$target = $dataDir . '/nodes.json';
$backupDir = $dataDir . '/backup';

$formatted = json_encode($decoded, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
if ($formatted === false) {
    json_out(['ok' => false, 'error' => 'Gagal memformat JSON'], 500);
}

// Backup file lama
if (is_file($target)) {
    if (!is_dir($backupDir)) {
        @mkdir($backupDir, 0775, true);
    }
    @copy($target, $backupDir . '/nodes-' . date('Ymd-His') . '.json');

    $files = glob($backupDir . '/nodes-*.json') ?: [];
    sort($files);
    while (count($files) > MAX_BACKUPS) {
        @unlink(array_shift($files));
    }
}

// Tulis atomik: file sementara lalu rename
$tmp = $target . '.tmp';
if (file_put_contents($tmp, $formatted . "\n", LOCK_EX) === false) {
    json_out(['ok' => false, 'error' => 'Gagal menulis file sementara (cek permission folder data/)'], 500);
}
if (!rename($tmp, $target)) {
    @unlink($tmp);
    json_out(['ok' => false, 'error' => 'Gagal mengganti data/nodes.json'], 500);
}

json_out(['ok' => true, 'message' => 'Tersimpan ke data/nodes.json']);
