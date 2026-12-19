package com.codeszone.judge;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/** Used by the web server to reach the execution service. It never falls back to running code locally. */
public final class SandboxClient {

    private final String url;
    private final String token;
    private final HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(Duration.ofSeconds(5)).build();

    public SandboxClient(String url, String token) {
        this.url = url == null ? "" : url.strip().replaceAll("/+$", "");
        this.token = token == null ? "" : token.strip();
    }

    /** True when both the address and the token of the execution service are set. */
    public boolean configured() {
        return !url.isEmpty() && !token.isEmpty();
    }

    public SandboxProtocol.Response execute(SandboxProtocol.Request request) {
        if (url.isEmpty() || token.isEmpty()) {
            return SandboxProtocol.Response.setup("The isolated code runner is not configured.");
        }
        try {
            ByteArrayOutputStream body = new ByteArrayOutputStream();
            SandboxProtocol.write(body, request);
            HttpResponse<byte[]> r = http.send(HttpRequest.newBuilder(URI.create(url + "/execute"))
                    .timeout(Duration.ofSeconds(200))
                    .header(SandboxServer.TOKEN_HEADER, token)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()))
                    .build(), HttpResponse.BodyHandlers.ofByteArray());
            if (r.statusCode() != 200) {
                return SandboxProtocol.Response.setup("The isolated code runner refused the request.");
            }
            return SandboxProtocol.readResponse(new ByteArrayInputStream(r.body()));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return SandboxProtocol.Response.setup("The request was interrupted.");
        } catch (IOException | IllegalArgumentException e) {
            return SandboxProtocol.Response.setup("The isolated code runner cannot be reached.");
        }
    }
}
