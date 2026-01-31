-- In HeidiSQL ausführen (mit deiner bestehenden Verbindung).
-- Erstellt einen User "lspd" mit Passwort-Auth, den Node.js/mysql2 nutzen kann.

CREATE USER IF NOT EXISTS 'lspd'@'localhost'
  IDENTIFIED VIA mysql_native_password
  USING PASSWORD('lspd123');

GRANT ALL PRIVILEGES ON *.* TO 'lspd'@'localhost';
FLUSH PRIVILEGES;

-- Danach in server/.env eintragen:
-- DB_USER=lspd
-- DB_PASSWORD=lspd123
