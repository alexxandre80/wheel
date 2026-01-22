<?php
header('Content-Type: application/json');

$file = __DIR__ . '/data/wheel-state.json';
@mkdir(dirname($file), 0777, true);

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
  if (!file_exists($file)) {
    echo json_encode([
      "participants" => [],
      "scores" => [],
      "uniqueRound" => true,      // toujours actif
      "skipExcludedOnWheel" => true,
      "lastPicked" => null
    ]);
    exit;
  }
  readfile($file);
  exit;
}

if ($method === 'POST' || $method === 'PUT') {
  $data = file_get_contents('php://input');
  if ($data === false) {
    http_response_code(400);
    echo json_encode(["error" => "no_input"]);
    exit;
  }

  // Écriture atomique
  $tmp = $file . '.tmp';
  file_put_contents($tmp, $data);
  rename($tmp, $file);

  echo json_encode(["ok" => true]);
  exit;
}

http_response_code(405);
