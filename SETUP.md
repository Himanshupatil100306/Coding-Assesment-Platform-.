# CodeZone: Setup

Online Coding Practice and Skill Assessment Management Platform.
Backend: Java 21, Spring Boot, PostgreSQL. Frontend: React, Vite.

## Secrets are not in this repository

Real passwords and keys are never committed. You create them on your own computer.

### Backend
1. Create a PostgreSQL database named `codeszone_db`.
2. In `beckend/src/main/resources/`, copy `application-local.properties.example` to `application-local.properties`.
3. Fill in your own values. This file is ignored by Git.

| Setting | Environment variable | Meaning |
|---|---|---|
| `spring.datasource.password` | `DB_PASSWORD` | PostgreSQL password |
| `jwt.secret` | `JWT_SECRET` | Random text, at least 32 characters |
| `google.client-id` | `GOOGLE_CLIENT_ID` | Optional. Leave empty to turn Google sign-in off |
| `app.admin.email` | `ADMIN_EMAIL` | First admin account email |
| `app.admin.password` | `ADMIN_PASSWORD` | First admin account password |
| `spring.mail.username` | `MAIL_USERNAME` | Optional. Gmail address for emails |
| `spring.mail.password` | `MAIL_PASSWORD` | Optional. Gmail App Password |

You can set the environment variables instead of using the file. Environment variables win if both exist.

Run the backend from `beckend`: `mvnw spring-boot:run` (port 8080).

### Frontend
1. In `frontend/codeszone-ui`, copy `.env.example` to `.env.local`.
2. Set `VITE_GOOGLE_CLIENT_ID` (optional).
3. Run `npm install`, then `npm run dev` (port 5173).

### Languages for the code judge
Java needs nothing extra. Python, Node.js, g++, Rust and .NET must be installed and on PATH
(on Windows, `setup-languages.ps1` installs them).
