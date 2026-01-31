# LSPD Dienstblatt – IslandV RP

Internes Dienstblatt (Dienstplan) für das LSPD im GTA RP-Server IslandV. Mehrere Nutzer können sich anmelden und den Dienstplan einsehen sowie bearbeiten. **Änderungen werden live** an alle angemeldeten Clients übertragen (WebSockets).

## Funktionen

- **Login**: JWT-basierte Anmeldung
- **Dienstplan**: Einträge nach Datum und Schicht mit Beamtenname, Rang, Notizen
- **Ankündigungen**: Team-Ankündigungen mit Autor und Zeitstempel
- **Live-Updates**: Änderungen am Dienstplan oder an Ankündigungen erscheinen bei allen Nutzern sofort (Socket.io)
- **Mehrbenutzer**: Mehrere Personen können gleichzeitig zugreifen und bearbeiten

## Voraussetzungen

- **Node.js** (z. B. 18 oder 20)
- **npm**
- **MariaDB** (lokal oder Server) – Zugriff z. B. mit **HeidiSQL**

## Installation

```bash
# Im Projektordner
npm install

# Server-Abhängigkeiten
cd server && npm install && cd ..

# Client-Abhängigkeiten
cd client && npm install && cd ..
```

## Konfiguration (Server)

Im Ordner `server` eine Datei `.env` anlegen (Kopie von `server/.env.example`). Wichtig für MariaDB:

- `PORT` – Port des Backends (Standard: 3001)
- `JWT_SECRET` – Geheimes Token für JWT (in Produktion unbedingt setzen!)
- `INIT_ADMIN_PASSWORD` – Passwort für den ersten Admin-Login (nur beim ersten Start verwendet)
- **MariaDB:** `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_DATABASE` (Standard: `lspd`)

Beim **ersten Start** legt der Server die Datenbank `lspd` und die Tabellen automatisch an. Anschließend wird ein Admin-User angelegt:
- **Benutzername:** `admin`
- **Passwort:** Wert von `INIT_ADMIN_PASSWORD` oder `admin123`

**HeidiSQL:** Mit denselben Zugangsdaten wie in `.env` (Host, Port, User, Passwort) verbinden. Die Datenbank heißt `lspd`. Dort kannst du Tabellen einsehen, Daten bearbeiten und weitere Nutzer anlegen.

## Starten

**Entwicklung (Backend + Frontend gleichzeitig):**

```bash
npm run dev
```

- **Frontend:** http://localhost:5173  
- **Backend-API:** http://localhost:3001  
- Vite leitet `/api` und `/socket.io` an den Server weiter.

**Nur Backend:**

```bash
npm run dev:server
```

**Nur Frontend (mit laufendem Backend):**

```bash
npm run dev:client
```

**Produktion:**

```bash
cd client && npm run build && cd ..
cd server && npm run start
```

Frontend-Build liegt in `client/dist`. Diesen Ordner z. B. mit einem Webserver (nginx, Apache) oder mit `npm run preview` im Client-Ordner ausliefern. Backend unter `PORT` (z. B. 3001) laufen lassen und in der Frontend-Konfiguration die API-URL anpassen (z. B. Umgebungsvariable).

## Technik

- **Backend:** Node.js, Express, MariaDB (mysql2), JWT, Socket.io
- **Frontend:** React 18, Vite, React Router, Tailwind CSS, Socket.io-Client
- **Daten:** MariaDB – Datenbank `lspd`, Zugriff z. B. mit HeidiSQL

## Lizenz

Privat/Projekt – IslandV RP.
