package com.codeszone.judge;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Base64;
import java.util.List;

/**
 * Runs INSIDE the compile container: compiles the code from standard input into /work with the existing
 * CodeRunner and prints how to run it. The candidate's program is not executed here.
 */
public final class SandboxWorker {

    static final String MARK = "CZWORKER:";

    private SandboxWorker() {
    }

    public static void main(String[] args) throws IOException {
        String code = new String(System.in.readAllBytes(), StandardCharsets.UTF_8);
        CodeRunner runner = new CodeRunner(new CodeRunner.Config("python3", "node", "g++", "rustc", "dotnet", "net8.0",
                45_000, 6_000, 64 * 1024));
        CodeRunner.Prepared p = runner.prepareIn(Path.of("/work"), args[0], code);
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        DataOutputStream d = new DataOutputStream(bytes);
        SandboxProtocol.text(d, p.setupError());
        SandboxProtocol.text(d, p.compileError() == null ? null : shorten(p.compileError()));
        SandboxProtocol.text(d, p.notRunnable());
        SandboxProtocol.list(d, p.isReady() ? p.runCommand() : List.of());
        System.out.println(MARK + Base64.getEncoder().encodeToString(bytes.toByteArray()));
    }

    private static String shorten(String s) {
        return s.length() <= 8_000 ? s : s.substring(0, 8_000) + "\n... (truncated)";
    }
}
