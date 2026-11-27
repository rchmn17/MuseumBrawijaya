<?php
/**
 * Endpoint lokal (XAMPP) untuk menyimpan perubahan kalibrasi langsung ke data/nodes.json
 * agar saat di-deploy ke hosting/Git, file data/nodes.json sudah berisi konfigurasi terbaru.
 */
header('Content-Type: application/json; charset=utf-8');

// Hanya izinkan penyimpanan dari localhost / jaringan lokal untuk keamanan
$remoteAddr = $_SERVER['REMOTE_ADDR'] ?? '';
$isLocal = in_array($remoteAddr, ['127.0.0.1', '::1'], true) || strpos($remoteAddr, '192.168.') === 0;
if (!$isLocal) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Hanya diizinkan di server lokal']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

$raw = file_get_contents('php://input');
if (!$raw) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Payload kosong']);
    exit;
}

$decoded = json_decode($raw, true);
if (!is_array($decoded) || !isset($decoded['nodes']) || !is_array($decoded['nodes'])) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Format JSON tidak valid']);
    exit;
}

$targetFile = __DIR__ . DIRECTORY_SEPARATOR . 'data' . DIRECTORY_SEPARATOR . 'nodes.json';
$formatted = json_encode($decoded, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

if ($formatted === false) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Gagal memformat JSON']);
    exit;
}

if (file_put_contents($targetFile, $formatted . "\n") === false) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Gagal menulis ke data/nodes.json']);
    exit;
}

echo json_encode(['ok' => true, 'message' => 'Tersimpan ke data/nodes.json']);
