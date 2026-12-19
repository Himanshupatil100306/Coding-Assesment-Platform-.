# CodeZone isolated execution service

Assessment code runs only through this service. If it is not configured or not running, "Run code"
reports that the runner is unavailable and grading waits. Nothing falls back to the web server.

Needs Docker and a JDK 21. For real exams, run it on a separate machine from the web server.

1. Compile the backend: `mvnw compile`
2. Build the runner image (in `beckend`): `docker build -f sandbox/Dockerfile -t codezone-runner .`
3. Start the service (PowerShell), with a long random token:

       $env:SANDBOX_TOKEN = "<random value, 24+ characters>"
       java -cp target/classes com.codeszone.judge.SandboxServer

4. Start the backend with the same token in its environment:

       $env:SANDBOX_URL = "http://127.0.0.1:8090"
       $env:SANDBOX_TOKEN = "<same value>"

Other settings of the service: SANDBOX_HOST (default 127.0.0.1), SANDBOX_PORT (8090),
SANDBOX_IMAGE (codezone-runner), SANDBOX_WORK_DIR, SANDBOX_MAX_CONCURRENT (2).
The service speaks plain HTTP: if it is on another machine, keep it on a private network or behind TLS,
and never expose it to the internet. Rebuild the image after changing CodeRunner.

Development shortcut (no Docker): start the backend with `SANDBOX_ALLOW_LOCAL=true` and without SANDBOX_URL.
Exam code then runs directly on the backend machine, as contests do. It is isolated from nothing, so use it
only on your own computer, never for real candidates or on a shared server.
