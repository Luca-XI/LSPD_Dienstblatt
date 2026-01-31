-- Foreign Key Constraints mit CASCADE aktualisieren
-- Führe diese SQL-Befehle in HeidiSQL aus

USE lspd;

-- Zeige alle aktuellen Foreign Keys
SELECT 
    TABLE_NAME,
    CONSTRAINT_NAME,
    REFERENCED_TABLE_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE CONSTRAINT_SCHEMA = 'lspd' 
  AND REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY TABLE_NAME;

-- 1. time_stamps: Prüfen und ggf. korrigieren
SET @exist_old := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE CONSTRAINT_SCHEMA = 'lspd' AND TABLE_NAME = 'time_stamps' AND CONSTRAINT_NAME = '1');
  
SET @exist_new := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE CONSTRAINT_SCHEMA = 'lspd' AND TABLE_NAME = 'time_stamps' AND CONSTRAINT_NAME = 'fk_time_stamps_user');

-- Nur wenn alter Constraint existiert und neuer nicht
SET @sql := IF(@exist_old > 0 AND @exist_new = 0, 
  'ALTER TABLE time_stamps DROP FOREIGN KEY `1`, ADD CONSTRAINT fk_time_stamps_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE', 
  'SELECT "time_stamps bereits korrekt" AS Info');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. dienstblatt: Prüfen und ggf. korrigieren
SET @exist_old2 := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE CONSTRAINT_SCHEMA = 'lspd' AND TABLE_NAME = 'dienstblatt' AND CONSTRAINT_NAME = 'dienstblatt_ibfk_1');
  
SET @exist_new2 := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE CONSTRAINT_SCHEMA = 'lspd' AND TABLE_NAME = 'dienstblatt' AND CONSTRAINT_NAME = 'fk_dienstblatt_updated_by');

SET @sql2 := IF(@exist_old2 > 0 AND @exist_new2 = 0, 
  'ALTER TABLE dienstblatt DROP FOREIGN KEY dienstblatt_ibfk_1, ADD CONSTRAINT fk_dienstblatt_updated_by FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL', 
  'SELECT "dienstblatt bereits korrekt" AS Info');
PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;

-- 3. announcements: Prüfen und ggf. korrigieren
SET @exist_old3 := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE CONSTRAINT_SCHEMA = 'lspd' AND TABLE_NAME = 'announcements' AND CONSTRAINT_NAME = 'announcements_ibfk_1');
  
SET @exist_new3 := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE CONSTRAINT_SCHEMA = 'lspd' AND TABLE_NAME = 'announcements' AND CONSTRAINT_NAME = 'fk_announcements_author');

SET @sql3 := IF(@exist_old3 > 0 AND @exist_new3 = 0, 
  'ALTER TABLE announcements DROP FOREIGN KEY announcements_ibfk_1, ADD CONSTRAINT fk_announcements_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL', 
  'SELECT "announcements bereits korrekt" AS Info');
PREPARE stmt3 FROM @sql3;
EXECUTE stmt3;
DEALLOCATE PREPARE stmt3;

-- 4. logs: Prüfen und ggf. korrigieren
SET @exist_old4 := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE CONSTRAINT_SCHEMA = 'lspd' AND TABLE_NAME = 'logs' AND CONSTRAINT_NAME = 'logs_ibfk_1');
  
SET @exist_new4 := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE CONSTRAINT_SCHEMA = 'lspd' AND TABLE_NAME = 'logs' AND CONSTRAINT_NAME = 'fk_logs_user');

SET @sql4 := IF(@exist_old4 > 0 AND @exist_new4 = 0, 
  'ALTER TABLE logs DROP FOREIGN KEY logs_ibfk_1, ADD CONSTRAINT fk_logs_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL', 
  'SELECT "logs bereits korrekt" AS Info');
PREPARE stmt4 FROM @sql4;
EXECUTE stmt4;
DEALLOCATE PREPARE stmt4;

-- Zeige finale Foreign Keys
SELECT 
    TABLE_NAME,
    CONSTRAINT_NAME,
    REFERENCED_TABLE_NAME,
    DELETE_RULE
FROM information_schema.REFERENTIAL_CONSTRAINTS
WHERE CONSTRAINT_SCHEMA = 'lspd'
ORDER BY TABLE_NAME;

SELECT '✓ Fertig! Prüfe die Ergebnisse oben.' AS Status;
