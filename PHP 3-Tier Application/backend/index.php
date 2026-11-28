<?php
header('Content-Type: application/json');
try {
    $pdo = new PDO(
        'mysql:host=' . getenv('DB_HOST') . ';dbname=' . getenv('DB_DATABASE') . ';charset=utf8mb4',
        getenv('DB_USERNAME'), getenv('DB_PASSWORD'),
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
    switch ($_SERVER['REQUEST_METHOD']) {
        case 'GET':
            echo json_encode($pdo->query('SELECT * FROM tasks ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC));
            break;
        case 'POST':
            $data = json_decode(file_get_contents('php://input'), true);
            $title = trim((string) ($data['title'] ?? ''));
            if ($title === '' || strlen($title) > 255) {
                http_response_code(400);
                echo json_encode(['error' => 'Enter a task up to 255 bytes']);
                break;
            }
            $pdo->prepare('INSERT INTO tasks (title) VALUES (?)')->execute([$title]);
            http_response_code(201);
            echo json_encode(['id' => $pdo->lastInsertId()]);
            break;
        case 'DELETE':
            $id = filter_input(INPUT_GET, 'id', FILTER_VALIDATE_INT);
            if (!$id || $id < 1) {
                http_response_code(400);
                echo json_encode(['error' => 'Invalid ID']);
                break;
            }
            $pdo->prepare('DELETE FROM tasks WHERE id = ?')->execute([$id]);
            echo json_encode(['message' => 'Delete completed']);
            break;
        default:
            http_response_code(405);
            echo json_encode(['error' => 'Method not allowed']);
    }
} catch (Throwable $e) {
    error_log($e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'Server error']);
}
