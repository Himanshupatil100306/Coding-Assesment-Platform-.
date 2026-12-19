package com.codeszone.judge;

import com.codeszone.judge.CodeRunner.ExecResult;
import com.codeszone.judge.SandboxProtocol.Request;
import com.codeszone.judge.SandboxProtocol.Response;

import java.io.ByteArrayInputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * Executes one job in throw-away Docker containers: one to compile, then a fresh one for every input, so a
 * program never sees another test case. Containers have no network, a read-only file system, no
 * capabilities, an unprivileged user and CPU, memory, process, file-size and time limits.
 */
public final class Sandbox {

    public record Settings(String docker, String image, Path workRoot, List<String> extraArgs, long jobBudgetMs) {
    }

    static final String LABEL = "codezone.sandbox";
    private static final int OUTPUT_CAP = 64 * 1024;
    private static final long STARTUP_ALLOWANCE_MS = 15_000;

    private final Settings settings;

    public Sandbox(Settings settings) {
        this.settings = settings;
    }

    public Response execute(Request request) {
        String language = CodeRunner.normalizeLanguage(request.language());
        if (!List.of("java", "python", "cpp", "javascript", "csharp", "rust").contains(language)) {
            return Response.setup("Unsupported language.");
        }
        int timeMs = clamp(request.timeLimitMs(), 100, 6_000);
        // the Java and .NET runtimes cannot start in very small containers
        int floor = language.equals("java") || language.equals("csharp") ? 256 : 64;
        int memory = clamp(request.memoryMb(), floor, 512);
        long end = System.currentTimeMillis() + settings.jobBudgetMs();
        Path dir = null;
        try {
            dir = Files.createTempDirectory(settings.workRoot(), "job-");
            openToContainer(dir);

            ExecResult built = container(dir, false, 768, 2, 128, request.code(), 100_000,
                    List.of("java", "-Xmx256m", "-cp", "/opt/judge", SandboxWorker.class.getName(), language));
            if (built.startError() != null || built.exitCode() == 125) {
                System.err.println("Sandbox could not start a container: " + built.startError() + " " + built.stderr());
                return Response.setup("The isolated runner could not start.");
            }
            int at = built.stdout().lastIndexOf(SandboxWorker.MARK);
            if (at < 0) {
                return new Response(null, "Compilation exceeded the time or memory limit.", null, List.of());
            }
            String encoded = built.stdout().substring(at + SandboxWorker.MARK.length()).strip();
            DataInputStream d = new DataInputStream(new ByteArrayInputStream(Base64.getDecoder().decode(encoded)));
            String setup = SandboxProtocol.text(d), compile = SandboxProtocol.text(d), nothing = SandboxProtocol.text(d);
            List<String> command = SandboxProtocol.list(d);
            if (setup != null || compile != null || nothing != null) {
                return new Response(setup, compile, nothing, List.of());
            }

            List<ExecResult> results = new ArrayList<>();
            for (String input : request.inputs()) {
                if (System.currentTimeMillis() > end) { // the whole job has a limit too
                    results.add(new ExecResult(-1, "", "", true, null, timeMs));
                    continue;
                }
                List<String> limited = new ArrayList<>(List.of("timeout", "-s", "KILL", String.valueOf(timeMs / 1000.0)));
                limited.addAll(command);
                ExecResult r = container(dir, true, memory, 1, 64, input, timeMs + STARTUP_ALLOWANCE_MS, limited);
                if (r.startError() != null || r.exitCode() == 125) {
                    return Response.setup("The isolated runner could not start.");
                }
                boolean timedOut = r.timedOut() || ((r.exitCode() == 137 || r.exitCode() == 124) && r.timeMs() >= timeMs);
                String error = r.exitCode() == 137 && !timedOut ? "Killed: the memory limit was exceeded." : r.stderr();
                results.add(new ExecResult(r.exitCode(), r.stdout(), error, timedOut, null, r.timeMs()));
            }
            return new Response(null, null, null, results);
        } catch (IOException | IllegalArgumentException e) {
            System.err.println("Sandbox error: " + e);
            return Response.setup("The isolated runner failed.");
        } finally {
            if (dir != null) cleanUp(dir);
        }
    }

    /** The full docker command for one container. Visible for tests. */
    List<String> command(String name, Path dir, boolean readOnlyWork, int memoryMb, int cpus, int pids, List<String> inside) {
        List<String> c = new ArrayList<>(List.of(settings.docker(), "run", "--rm", "-i",
                "--name", name, "--label", LABEL,
                "--network", "none",
                "--read-only", "--tmpfs", "/tmp:rw,nosuid,nodev,size=64m",
                "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
                "--user", "65534:65534", "--ipc", "none",
                "--cpus", String.valueOf(cpus),
                "--memory", memoryMb + "m", "--memory-swap", memoryMb + "m",
                "--pids-limit", String.valueOf(pids),
                "--ulimit", "nofile=256:256", "--ulimit", "fsize=67108864", "--ulimit", "core=0",
                "--log-driver", "none",
                "-e", "HOME=/tmp", "-e", "PYTHONIOENCODING=utf-8", "-e", "DOTNET_CLI_TELEMETRY_OPTOUT=1",
                "-e", "DOTNET_NOLOGO=1",
                "-v", dir.toAbsolutePath() + ":/work:" + (readOnlyWork ? "ro" : "rw"), "-w", "/work"));
        c.addAll(settings.extraArgs());
        c.add(settings.image());
        c.addAll(inside);
        return c;
    }

    private ExecResult container(Path dir, boolean readOnly, int memoryMb, int cpus, int pids, String stdin,
                                 long timeoutMs, List<String> inside) {
        String name = "cz-" + UUID.randomUUID();
        boolean finished = false;
        try {
            ExecResult r = CodeRunner.execute(command(name, dir, readOnly, memoryMb, cpus, pids, inside),
                    settings.workRoot(), stdin == null ? "" : stdin, timeoutMs, Map.of(), OUTPUT_CAP);
            finished = !r.timedOut() && r.startError() == null;
            return r;
        } finally {
            if (!finished) docker("rm", "-f", name); // killing the client does not stop the container
        }
    }

    /** Removes containers left behind by a crash. */
    public void removeLeftovers() {
        ExecResult r = docker("ps", "-aq", "--filter", "label=" + LABEL);
        for (String id : r.stdout().split("\\s+")) {
            if (!id.isBlank()) docker("rm", "-f", id);
        }
    }

    ExecResult docker(String... args) {
        List<String> c = new ArrayList<>(List.of(settings.docker()));
        c.addAll(List.of(args));
        return CodeRunner.execute(c, settings.workRoot(), "", 20_000, Map.of(), OUTPUT_CAP);
    }

    private void cleanUp(Path dir) {
        // files made inside the container belong to its user, so a container empties the folder first
        container(dir, false, 64, 1, 32, "", 20_000, List.of("find", "/work", "-mindepth", "1", "-delete"));
        try (Stream<Path> walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
        } catch (IOException e) {
            System.err.println("Could not delete " + dir + ": " + e.getMessage());
        }
    }

    private static void openToContainer(Path dir) throws IOException {
        if (dir.getFileSystem().supportedFileAttributeViews().contains("posix")) {
            Files.setPosixFilePermissions(dir, PosixFilePermissions.fromString("rwxrwxrwx"));
        }
    }

    private static int clamp(int v, int low, int high) {
        return Math.max(low, Math.min(high, v));
    }
}
