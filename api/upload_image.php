<?php
/**
 * Upload gambar informasi ke uploads/info/ (field form: "image").
 */
require __DIR__ . '/_bootstrap.php';
require_post();

const MAX_BYTES = 8 * 1024 * 1024;

if (!isset($_FILES['image']) || $_FILES['image']['error'] !== UPLOAD_ERR_OK) {
    json_out(['ok' => false, 'error' => 'Upload gagal atau tidak ada file'], 400);
}

$file = $_FILES['image'];
if ($file['size'] > MAX_BYTES) {
    json_out(['ok' => false, 'error' => 'Ukuran gambar melebihi 8 MB'], 400);
}

// Cek tipe dari isi file, bukan ekstensi
$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = $finfo->file($file['tmp_name']);
$allowed = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
if (!isset($allowed[$mime])) {
    json_out(['ok' => false, 'error' => 'Hanya JPG, PNG, atau WEBP yang diizinkan'], 400);
}
if (@getimagesize($file['tmp_name']) === false) {
    json_out(['ok' => false, 'error' => 'File bukan gambar yang valid'], 400);
}

$dir = root_dir() . '/uploads/info';
if (!is_dir($dir) && !@mkdir($dir, 0775, true)) {
    json_out(['ok' => false, 'error' => 'Gagal membuat folder uploads/info'], 500);
}

$name = bin2hex(random_bytes(8)) . '.' . $allowed[$mime];
if (!move_uploaded_file($file['tmp_name'], $dir . '/' . $name)) {
    json_out(['ok' => false, 'error' => 'Gagal menyimpan file (cek permission uploads/)'], 500);
}

json_out(['ok' => true, 'path' => 'uploads/info/' . $name]);
