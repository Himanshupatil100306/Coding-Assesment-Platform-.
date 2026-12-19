package com.codeszone.judge;

import com.codeszone.judge.CodeRunner.ExecResult;

import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Messages between the CodeZone server and the execution service. Expected outputs are never part of a
 * request: the execution side only receives code and inputs, and the server compares the outputs itself.
 */
public final class SandboxProtocol {

    static final int MAX_STRING = 1_000_000;
    static final int MAX_CASES = 60;

    public record Request(String language, String code, int timeLimitMs, int memoryMb, List<String> inputs) {
    }

    /** At most one of the three messages is set. Otherwise there is one result per input. */
    public record Response(String setupError, String compileError, String notRunnable, List<ExecResult> results) {
        static Response setup(String message) { return new Response(message, null, null, List.of()); }
    }

    private SandboxProtocol() {
    }

    public static void write(OutputStream out, Request r) throws IOException {
        DataOutputStream d = new DataOutputStream(out);
        text(d, r.language());
        text(d, r.code());
        d.writeInt(r.timeLimitMs());
        d.writeInt(r.memoryMb());
        list(d, r.inputs());
        d.flush();
    }

    public static Request readRequest(InputStream in) throws IOException {
        DataInputStream d = new DataInputStream(in);
        return new Request(text(d), text(d), d.readInt(), d.readInt(), list(d));
    }

    public static void write(OutputStream out, Response r) throws IOException {
        DataOutputStream d = new DataOutputStream(out);
        text(d, r.setupError());
        text(d, r.compileError());
        text(d, r.notRunnable());
        d.writeInt(r.results().size());
        for (ExecResult e : r.results()) {
            d.writeInt(e.exitCode());
            text(d, e.stdout());
            text(d, e.stderr());
            d.writeBoolean(e.timedOut());
            text(d, e.startError());
            d.writeLong(e.timeMs());
        }
        d.flush();
    }

    public static Response readResponse(InputStream in) throws IOException {
        DataInputStream d = new DataInputStream(in);
        String setup = text(d), compile = text(d), nothing = text(d);
        int n = count(d.readInt());
        List<ExecResult> results = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            results.add(new ExecResult(d.readInt(), text(d), text(d), d.readBoolean(), text(d), d.readLong()));
        }
        return new Response(setup, compile, nothing, results);
    }

    static void text(DataOutputStream d, String s) throws IOException {
        if (s == null) {
            d.writeInt(-1);
            return;
        }
        byte[] b = s.getBytes(StandardCharsets.UTF_8);
        if (b.length > MAX_STRING) throw new IOException("Message part too large");
        d.writeInt(b.length);
        d.write(b);
    }

    static String text(DataInputStream d) throws IOException {
        int n = d.readInt();
        if (n == -1) return null;
        if (n < 0 || n > MAX_STRING) throw new IOException("Bad length");
        byte[] b = new byte[n];
        d.readFully(b);
        return new String(b, StandardCharsets.UTF_8);
    }

    static void list(DataOutputStream d, List<String> items) throws IOException {
        d.writeInt(items.size());
        for (String s : items) text(d, s);
    }

    static List<String> list(DataInputStream d) throws IOException {
        int n = count(d.readInt());
        List<String> items = new ArrayList<>();
        for (int i = 0; i < n; i++) items.add(text(d));
        return items;
    }

    private static int count(int n) throws IOException {
        if (n < 0 || n > MAX_CASES) throw new IOException("Bad count");
        return n;
    }
}
