<?php

$host = getenv('DB_HOST');
$db   = getenv('DB_DATABASE');
$user = getenv('DB_USERNAME');
$pass = getenv('DB_PASSWORD');

try {
    $pdo = new PDO(
        "mysql:host=$host;dbname=$db;charset=utf8mb4",
        $user,
        $pass
    );

    $users = $pdo->query("SELECT * FROM users")->fetchAll();

} catch (PDOException $e) {
    http_response_code(503);
    exit("Database unavailable. Please try again.");
}

?>

<h1>Docker Swarm Demo</h1>

<p>Container: <?= gethostname() ?></p>

<h2>Users</h2>

<ul>
    <?php foreach ($users as $user): ?>
        <li><?= htmlspecialchars($user['name']) ?></li>
    <?php endforeach; ?>
</ul>