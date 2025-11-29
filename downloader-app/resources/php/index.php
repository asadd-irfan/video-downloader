<?php
header("Access-Control-Allow-Origin: http://localhost:3000");
header("Access-Control-Allow-Methods: POST, GET, OPTIONS");
header("Access-Control-Allow-Headers: Content-Type, Authorization");

// Handle preflight OPTIONS request
if ($_SERVER['REQUEST_METHOD'] == 'OPTIONS') {
    http_response_code(200);
    exit();
}
?>
<?php
// index.php - simple upload endpoints and static file serving
$uploadDir = __DIR__ . "/uploads";
@mkdir($uploadDir . "/csv", 0777, true);
@mkdir($uploadDir . "/logos", 0777, true);
@mkdir($uploadDir . "/fonts", 0777, true);

$path = $_SERVER['REQUEST_URI'];

if ($path === "/upload_csv" && $_SERVER['REQUEST_METHOD']==='POST') {
    if (!isset($_FILES['file'])) { http_response_code(400); echo json_encode(["error"=>"no file"]); exit; }
    $tmp = $_FILES['file']['tmp_name'];
    $name = basename($_FILES['file']['name']);
    $target = "$uploadDir/csv/" . time() . "_" . $name;
    move_uploaded_file($tmp, $target);
    header('Content-Type: application/json');
    echo json_encode(["url" => "http://localhost:8000/uploads/csv/" . basename($target)]);
    exit;
}
if ($path === "/upload_logo" && $_SERVER['REQUEST_METHOD']==='POST') {
    $tmp = $_FILES['file']['tmp_name'];
    $name = basename($_FILES['file']['name']);
    $target = "$uploadDir/logos/" . time() . "_" . $name;
    move_uploaded_file($tmp, $target);
    header('Content-Type: application/json');
    echo json_encode(["url" => "http://localhost:8000/uploads/logos/" . basename($target)]);
    exit;
}
if ($path === "/upload_font" && $_SERVER['REQUEST_METHOD']==='POST') {
    $tmp = $_FILES['file']['tmp_name'];
    $name = basename($_FILES['file']['name']);
    $target = "$uploadDir/fonts/" . time() . "_" . $name;
    move_uploaded_file($tmp, $target);
    header('Content-Type: application/json');
    echo json_encode(["url" => "http://localhost:8000/uploads/fonts/" . basename($target)]);
    exit;
}

// Serve uploaded files from /uploads
$full = __DIR__ . $path;
if (file_exists($full) && is_file($full)) {
    $mime = mime_content_type($full);
    header("Content-Type: $mime");
    readfile($full);
    exit;
}

http_response_code(404);
echo "Not found";
