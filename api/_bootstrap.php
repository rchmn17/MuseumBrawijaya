<?php
/**
 * Helper bersama untuk endpoint admin LOKAL.
 * Semua endpoint hanya boleh diakses dari localhost (XAMPP di komputer sendiri).
 * Folder api/ tidak ikut di-deploy ke Vercel (lihat .vercelignore).
 */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function json_out($data, $status = 200) {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function require_local() {
    $remote = $_SERVER['REMOTE_ADDR'] ?? '';
    if (!in_array($remote, ['127.0.0.1', '::1'], true)) {
        json_out(['ok' => false, 'error' => 'Mode admin hanya bisa diakses dari localhost'], 403);
    }
}

function require_post() {
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        json_out(['ok' => false, 'error' => 'Method not allowed'], 405);
    }
}

function root_dir() {
    return dirname(__DIR__);
}

require_local();
