package com.codeszone.judge;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * The isolated execution service. It is a separate program from the web server, ideally on a separate
 * machine, and the only part that talks to Docker. Settings come from environment variables:
 * SANDBOX_TOKEN (required), SANDBOX_HOST, SANDBOX_PORT, SANDBOX_IMAGE, SANDBOX_DOCKER, SANDBOX_WORK_DIR,
 * SANDBOX_MAX_CONCURRENT.
 */
public final class SandboxServer {

    static final String TOKEN_HEADER = "X-Sandbox-Token";
    private static final int MAX_BODY = 4_000_000;

    private SandboxServer() {
    }

    public static void main(String[] args) throws IOException {
        String token = env("SANDBOX_TOKEN", "");
        if (token.length() < 24) {
            System.err.println("Set SANDBOX_TOKEN to a random value of at least 24 characters.");
            System.exit(1);
        }
        Path work = Path.of(env("SANDBOX_WORK_DIR", System.getProperty("java.io.tmpdir") + "/codezone-sandbox"));
        Files.createDirectories(work);
        Sandbox sandbox = new Sandbox(new Sandbox.Settings(env("SANDBOX_DOCKER", "docker"),
                env("SANDBOX_IMAGE", "codezone-runner"), work, List.of(), 150_000));
        if (sandbox.docker("image", "inspect", env("SANDBOX_IMAGE", "codezone-runner")).exitCode() != 0) {
            System.err.println("Docker is not running, or the runner image has not been built.");
            System.exit(1);
        }
        sandbox.removeLeftovers();
        int port = Integer.parseInt(env("SANDBOX_PORT", "8090"));
        start(sandbox, token, env("SANDBOX_HOST", "127.0.0.1"), port,
                Integer.parseInt(env("SANDBOX_MAX_CONCURRENT", "2")));
        System.out.println("CodeZone sandbox listening on port " + port);
    }

    static HttpServer start(Sandbox sandbox, String token, String host, int port, int concurrent) throws IOException {
        Semaphore slots = new Semaphore(Math.max(1, concurrent), true);
        HttpServer server = HttpServer.create(new InetSocketAddress(host, port), 50);
        server.setExecutor(Executors.newFixedThreadPool(16));
        server.createContext("/execute", x -> handle(x, sandbox, token, slots));
        server.start();
        return server;
    }

    private static void handle(HttpExchange x, Sandbox sandbox, String token, Semaphore slots) throws IOException {
        try (x) {
            String given = x.getRequestHeaders().getFirst(TOKEN_HEADER);
            if (given == null || !MessageDigest.isEqual(given.getBytes(StandardCharsets.UTF_8),
                    token.getBytes(StandardCharsets.UTF_8))) {
                x.sendResponseHeaders(401, -1);
                return;
            }
            if (!"POST".equals(x.getRequestMethod())) {
                x.sendResponseHeaders(405, -1);
                return;
            }
            byte[] body = x.getRequestBody().readNBytes(MAX_BODY + 1);
            if (body.length > MAX_BODY) {
                x.sendResponseHeaders(413, -1);
                return;
            }
            SandboxProtocol.Request request;
            try {
                request = SandboxProtocol.readRequest(new ByteArrayInputStream(body));
            } catch (IOException e) {
                x.sendResponseHeaders(400, -1);
                return;
            }
            SandboxProtocol.Response response;
            if (!acquire(slots)) {
                response = SandboxProtocol.Response.setup("The runner is busy. Try again in a moment.");
            } else {
                try {
                    response = sandbox.execute(request);
                } finally {
                    slots.release();
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            SandboxProtocol.write(out, response);
            x.sendResponseHeaders(200, out.size());
            x.getResponseBody().write(out.toByteArray());
        }
    }

    private static boolean acquire(Semaphore slots) {
        try {
            return slots.tryAcquire(20, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    private static String env(String name, String fallback) {
        String v = System.getenv(name);
        return v == null || v.isBlank() ? fallback : v;
    }
}
