package com.codeszone.judge;

import javax.tools.Diagnostic;
import javax.tools.DiagnosticCollector;
import javax.tools.JavaCompiler;
import javax.tools.JavaFileObject;
import javax.tools.StandardJavaFileManager;
import javax.tools.StandardLocation;
import javax.tools.ToolProvider;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.StringWriter;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Compiles (when the language needs it) and runs one submission.
 *
 * Flow: prepare(language, code) -> Prepared (compile errors are reported here),
 *       then run(prepared, stdin) once per test case.
 *
 * Every submission gets its own temp folder that is deleted by Prepared.close().
 *
 * NOTE: this runs user code as a normal child process of the server. It has a time limit
 * and an output limit, but it is NOT a security sandbox. For a public deployment run the
 * judge inside Docker (or use a service such as Judge0).
 */
public class CodeRunner {

    public record Config(String pythonCmd, String nodeCmd, String gppCmd, String rustcCmd,
                         String dotnetCmd, String dotnetFramework,
                         long compileTimeoutMs, long runTimeoutMs, int maxOutputBytes) {
        public static Config defaults() {
            return new Config("python", "node", "g++", "rustc", "dotnet", "net8.0",
                    30_000, 6_000, 64 * 1024);
        }
    }

    public record ExecResult(int exitCode, String stdout, String stderr, boolean timedOut,
                             String startError, long timeMs) {
        public boolean completedNormally() {
            return startError == null && !timedOut && exitCode == 0;
        }
    }

    /** A submission that has been compiled (or is ready to be interpreted). */
    public static final class Prepared implements AutoCloseable {
        private final Path dir;
        private final List<String> runCommand;
        private final String compileError;   // set -> the user's code does not compile
        private final String setupError;     // set -> server problem (tool missing...), not the user's fault
        private final String notRunnable;    // set -> compiled, but there is nothing to execute (no main method)

        private Prepared(Path dir, List<String> runCommand, String compileError, String setupError, String notRunnable) {
            this.dir = dir;
            this.runCommand = runCommand;
            this.compileError = compileError;
            this.setupError = setupError;
            this.notRunnable = notRunnable;
        }

        static Prepared ready(Path dir, List<String> cmd) { return new Prepared(dir, cmd, null, null, null); }
        static Prepared compileFailed(Path dir, String errors) { return new Prepared(dir, null, errors, null, null); }
        static Prepared setupFailed(Path dir, String reason) { return new Prepared(dir, null, null, reason, null); }
        static Prepared nothingToRun(Path dir, String reason) { return new Prepared(dir, null, null, null, reason); }

        public String compileError() { return compileError; }
        public String setupError() { return setupError; }
        public String notRunnable() { return notRunnable; }
        public boolean isReady() { return runCommand != null; }
        List<String> runCommand() { return runCommand; }

        @Override
        public void close() {
            deleteQuietly(dir);
        }
    }

    private static final ExecutorService IO_POOL = Executors.newCachedThreadPool(r -> {
        Thread t = new Thread(r, "judge-io");
        t.setDaemon(true);
        return t;
    });

    private static final boolean WINDOWS = System.getProperty("os.name", "").toLowerCase(Locale.ROOT).contains("win");
    private static final Pattern COMMENTS_AND_STRINGS =
            Pattern.compile("(?s)/\\*.*?\\*/|//[^\\n]*|\"(?:\\\\.|[^\"\\\\\\n])*\"|'(?:\\\\.|[^'\\\\\\n])*'");
    private static final Pattern PUBLIC_TYPE =
            Pattern.compile("\\bpublic\\s+(?:(?:final|abstract|strictfp|sealed)\\s+)*(?:class|interface|enum|record)\\s+([A-Za-z_$][\\w$]*)");
    private static final Pattern PACKAGE_DECL = Pattern.compile("(?m)^\\s*package\\s+[\\w.]+\\s*;");

    private final Config config;
    // Folders of compilers that were found outside PATH. Their helper programs and DLLs live there.
    private final String extraPath;

    public CodeRunner(Config configured) {
        this.config = WINDOWS ? locateTools(configured) : configured;
        this.extraPath = Stream.of(config.gppCmd(), config.rustcCmd())
                .map(CodeRunner::parentFolder)
                .filter(Objects::nonNull)
                .distinct()
                .collect(Collectors.joining(File.pathSeparator));
    }

    // ------------------------------------------------------------------ finding installed tools (Windows)

    /**
     * A command left at its default name is looked up on PATH first, then in the usual install folders.
     * A command that was changed in application.properties is always used exactly as written.
     */
    private static Config locateTools(Config c) {
        String home = System.getProperty("user.home", "");
        String local = System.getenv().getOrDefault("LOCALAPPDATA", home + "\\AppData\\Local");

        List<String> python = new ArrayList<>(List.of("py"));
        python.addAll(childExes(Path.of(local, "Programs", "Python"), "Python3", "python.exe"));
        python.addAll(childExes(Path.of("C:\\"), "Python3", "python.exe"));

        return new Config(
                locate(c.pythonCmd(), "python", python),
                locate(c.nodeCmd(), "node", List.of("C:\\Program Files\\nodejs\\node.exe")),
                locate(c.gppCmd(), "g++", List.of("C:\\msys64\\mingw64\\bin\\g++.exe", "C:\\msys64\\ucrt64\\bin\\g++.exe",
                        "C:\\mingw64\\bin\\g++.exe", "C:\\MinGW\\bin\\g++.exe")),
                locate(c.rustcCmd(), "rustc", List.of(home + "\\.cargo\\bin\\rustc.exe")),
                locate(c.dotnetCmd(), "dotnet", List.of("C:\\Program Files\\dotnet\\dotnet.exe")),
                c.dotnetFramework(), c.compileTimeoutMs(), c.runTimeoutMs(), c.maxOutputBytes());
    }

    private static String locate(String configured, String defaultName, List<String> alternatives) {
        if (!configured.equals(defaultName)) return configured;
        if (onPath(configured)) return configured;
        for (String alt : alternatives) {
            boolean absolute = alt.contains("\\") || alt.contains("/");
            if (absolute ? Files.isRegularFile(Path.of(alt)) : onPath(alt)) return alt;
        }
        return configured;
    }

    /** True when PATH has a program with this name. The Microsoft Store shortcut folder is skipped: its "python" is only a stub. */
    private static boolean onPath(String name) {
        String path = System.getenv("PATH");
        if (path == null) return false;
        for (String dir : path.split(File.pathSeparator)) {
            if (dir.isBlank() || dir.toLowerCase(Locale.ROOT).contains("\\windowsapps")) continue;
            for (String ext : new String[]{".exe", ".cmd", ".bat"}) {
                try {
                    if (Files.isRegularFile(Path.of(dir, name + ext))) return true;
                } catch (InvalidPathException ignored) {
                    // a broken PATH entry
                }
            }
        }
        return false;
    }

    /** Programs named {@code exe} inside sub-folders of {@code parent} whose name starts with {@code prefix}, newest name first. */
    private static List<String> childExes(Path parent, String prefix, String exe) {
        try (Stream<Path> children = Files.list(parent)) {
            return children
                    .filter(p -> p.getFileName().toString().toLowerCase(Locale.ROOT).startsWith(prefix.toLowerCase(Locale.ROOT)))
                    .sorted(Comparator.reverseOrder())
                    .map(p -> p.resolve(exe))
                    .filter(Files::isRegularFile)
                    .map(Path::toString)
                    .toList();
        } catch (IOException | RuntimeException e) {
            return List.of();
        }
    }

    private static String parentFolder(String command) {
        try {
            Path p = Path.of(command);
            return p.isAbsolute() && p.getParent() != null ? p.getParent().toString() : null;
        } catch (InvalidPathException e) {
            return null;
        }
    }

    /** Environment for child processes: outputs in UTF-8, plus the compiler folders when they are not on PATH. */
    private Map<String, String> toolEnv(boolean utf8) {
        Map<String, String> env = new HashMap<>();
        if (utf8) env.put("PYTHONIOENCODING", "utf-8");
        if (!extraPath.isEmpty()) env.put("PATH", extraPath + File.pathSeparator + System.getenv().getOrDefault("PATH", ""));
        return env;
    }

    public static String normalizeLanguage(String language) {
        if (language == null) return "";
        return switch (language.trim().toLowerCase(Locale.ROOT)) {
            case "java" -> "java";
            case "python", "py", "python3" -> "python";
            case "cpp", "c++" -> "cpp";
            case "javascript", "js", "node" -> "javascript";
            case "csharp", "c#", "cs" -> "csharp";
            case "rust", "rs" -> "rust";
            default -> language.trim().toLowerCase(Locale.ROOT);
        };
    }

    // ------------------------------------------------------------------ prepare (compile)

    public Prepared prepare(String language, String code) {
        Path dir;
        try {
            dir = Files.createTempDirectory("codeszone-judge-");
        } catch (IOException e) {
            return Prepared.setupFailed(null, "Could not create a temporary folder: " + e.getMessage());
        }
        return prepareIn(dir, language, code);
    }

    /** Compiles into a folder chosen by the caller (the sandbox worker uses the folder mounted into its container). */
    Prepared prepareIn(Path dir, String language, String code) {
        try {
            return switch (normalizeLanguage(language)) {
                case "java" -> prepareJava(dir, code);
                case "python" -> prepareInterpreted(dir, "solution.py", code,
                        List.of(config.pythonCmd(), "-m", "py_compile", "solution.py"),
                        List.of(config.pythonCmd(), "solution.py"), "Python", config.pythonCmd());
                case "javascript" -> prepareInterpreted(dir, "solution.js", code,
                        List.of(config.nodeCmd(), "--check", "solution.js"),
                        List.of(config.nodeCmd(), "solution.js"), "Node.js", config.nodeCmd());
                case "cpp" -> prepareNative(dir, "solution.cpp", code,
                        List.of(config.gppCmd(), "-std=c++17", "-O2", "-o", exeName(), "solution.cpp"),
                        "C++ (g++)", config.gppCmd());
                case "rust" -> prepareNative(dir, "solution.rs", code,
                        List.of(config.rustcCmd(), "--edition", "2021", "-O", "-o", exeName(), "solution.rs"),
                        "Rust (rustc)", config.rustcCmd());
                case "csharp" -> prepareCSharp(dir, code);
                default -> Prepared.setupFailed(dir, "Unsupported language: " + language);
            };
        } catch (IOException e) {
            return Prepared.setupFailed(dir, "Judge error: " + e.getMessage());
        }
    }

    private Prepared prepareJava(Path dir, String code) throws IOException {
        JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
        if (compiler == null) {
            return Prepared.setupFailed(dir,
                    "The backend is running on a JRE. Start it with a JDK (Java 21) so Java code can be compiled.");
        }

        // A "package x;" line would put the class in a folder we do not run from.
        String source = PACKAGE_DECL.matcher(code).replaceAll("");
        String fileName = publicTypeName(source).orElse("Main") + ".java";
        Path src = dir.resolve(fileName);
        Files.writeString(src, source, StandardCharsets.UTF_8);

        DiagnosticCollector<JavaFileObject> diags = new DiagnosticCollector<>();
        boolean ok;
        try (StandardJavaFileManager fm = compiler.getStandardFileManager(diags, Locale.ENGLISH, StandardCharsets.UTF_8)) {
            fm.setLocation(StandardLocation.CLASS_OUTPUT, List.of(dir.toFile()));
            List<String> options = List.of("-proc:none", "-Xlint:none", "-cp", dir.toString());
            ok = compiler.getTask(new StringWriter(), fm, diags, options, null,
                    fm.getJavaFileObjects(src.toFile())).call();
        }

        if (!ok) {
            String[] lines = source.split("\\R", -1);
            StringBuilder sb = new StringBuilder();
            for (Diagnostic<? extends JavaFileObject> d : diags.getDiagnostics()) {
                if (d.getKind() != Diagnostic.Kind.ERROR) continue;
                long line = d.getLineNumber();
                sb.append(fileName);
                if (line > 0) sb.append(':').append(line);
                sb.append(": error: ").append(d.getMessage(Locale.ENGLISH)).append('\n');
                if (line > 0 && line <= lines.length) {
                    sb.append("    ").append(lines[(int) line - 1]).append('\n');
                    long col = d.getColumnNumber();
                    if (col > 0) sb.append("    ").append(" ".repeat((int) Math.min(col - 1, 200))).append("^\n");
                }
            }
            String errors = sb.length() == 0 ? "Compilation failed." : sb.toString().stripTrailing();
            return Prepared.compileFailed(dir, errors);
        }

        Optional<String> main = findMainClass(dir);
        if (main.isEmpty()) {
            return Prepared.nothingToRun(dir,
                    "Your code compiled, but there is no \"public static void main(String[] args)\" method. "
                            + "Read the input from standard input (e.g. Scanner) and print the answer.");
        }
        String javaBin = Path.of(System.getProperty("java.home"), "bin", WINDOWS ? "java.exe" : "java").toString();
        return Prepared.ready(dir, List.of(javaBin, "-Xmx256m", "-Xss64m", "-XX:+UseSerialGC",
                "-XX:TieredStopAtLevel=1", "-cp", dir.toString(), main.get()));
    }

    private Prepared prepareInterpreted(Path dir, String file, String code, List<String> checkCmd,
                                        List<String> runCmd, String label, String tool) throws IOException {
        Files.writeString(dir.resolve(file), code, StandardCharsets.UTF_8);
        ExecResult check = exec(checkCmd, dir, "", config.compileTimeoutMs(), Map.of("PYTHONIOENCODING", "utf-8"));
        if (check.startError() != null) return Prepared.setupFailed(dir, missingTool(label, tool, check.startError()));
        if (check.timedOut()) return Prepared.compileFailed(dir, "Syntax check timed out.");
        if (check.exitCode() != 0) {
            return Prepared.compileFailed(dir, clean(dir, firstNonBlank(check.stderr(), check.stdout())));
        }
        return Prepared.ready(dir, runCmd);
    }

    private Prepared prepareNative(Path dir, String file, String code, List<String> compileCmd,
                                   String label, String tool) throws IOException {
        Files.writeString(dir.resolve(file), code, StandardCharsets.UTF_8);
        ExecResult build = exec(compileCmd, dir, "", config.compileTimeoutMs(), toolEnv(false));
        if (build.startError() != null) return Prepared.setupFailed(dir, missingTool(label, tool, build.startError()));
        if (build.timedOut()) return Prepared.compileFailed(dir, "Compilation timed out.");
        if (build.exitCode() != 0) {
            return Prepared.compileFailed(dir, clean(dir, firstNonBlank(build.stderr(), build.stdout())));
        }
        return Prepared.ready(dir, List.of(dir.resolve(exeName()).toString()));
    }

    private Prepared prepareCSharp(Path dir, String code) throws IOException {
        Files.writeString(dir.resolve("Program.cs"), code, StandardCharsets.UTF_8);
        Files.writeString(dir.resolve("judge.csproj"), """
                <Project Sdk="Microsoft.NET.Sdk">
                  <PropertyGroup>
                    <OutputType>Exe</OutputType>
                    <TargetFramework>%s</TargetFramework>
                    <ImplicitUsings>enable</ImplicitUsings>
                    <Nullable>disable</Nullable>
                    <InvariantGlobalization>true</InvariantGlobalization>
                    <AssemblyName>judge</AssemblyName>
                  </PropertyGroup>
                </Project>
                """.formatted(config.dotnetFramework()), StandardCharsets.UTF_8);

        ExecResult build = exec(List.of(config.dotnetCmd(), "build", "judge.csproj", "-c", "Release", "-o", "out",
                        "--nologo", "-v", "q"), dir, "", Math.max(config.compileTimeoutMs(), 90_000),
                Map.of("DOTNET_CLI_TELEMETRY_OPTOUT", "1", "DOTNET_NOLOGO", "1"));
        if (build.startError() != null) return Prepared.setupFailed(dir, missingTool("C# (.NET SDK)", config.dotnetCmd(), build.startError()));
        if (build.timedOut()) return Prepared.compileFailed(dir, "Compilation timed out.");
        if (build.exitCode() != 0) {
            Set<String> errors = new LinkedHashSet<>();
            for (String line : (build.stdout() + "\n" + build.stderr()).split("\\R")) {
                if (line.contains(": error ")) {
                    errors.add(line.replaceAll("\\s*\\[[^\\]]*\\.csproj]\\s*$", "").trim());
                }
            }
            String text = errors.isEmpty() ? firstNonBlank(build.stdout(), build.stderr()) : String.join("\n", errors);
            return Prepared.compileFailed(dir, clean(dir, text));
        }
        return Prepared.ready(dir, List.of(config.dotnetCmd(), dir.resolve("out").resolve("judge.dll").toString()));
    }

    // ------------------------------------------------------------------ run

    public ExecResult run(Prepared prepared, String stdin) {
        if (!prepared.isReady()) {
            throw new IllegalStateException("Submission is not ready to run");
        }
        ExecResult r = exec(prepared.runCommand, prepared.dir, stdin == null ? "" : stdin,
                config.runTimeoutMs(), toolEnv(true));
        return new ExecResult(r.exitCode(), r.stdout(), clean(prepared.dir, r.stderr()), r.timedOut(), r.startError(), r.timeMs());
    }

    // ------------------------------------------------------------------ helpers

    private ExecResult exec(List<String> cmd, Path dir, String stdin, long timeoutMs, Map<String, String> env) {
        return execute(cmd, dir, stdin, timeoutMs, env, config.maxOutputBytes());
    }

    /** Starts a process with a time limit and an output limit. */
    static ExecResult execute(List<String> cmd, Path dir, String stdin, long timeoutMs, Map<String, String> env, int cap) {
        ProcessBuilder pb = new ProcessBuilder(cmd).directory(dir.toFile());
        pb.environment().putAll(env);
        long start = System.nanoTime();
        Process p;
        try {
            p = pb.start();
        } catch (IOException e) {
            return new ExecResult(-1, "", "", false, e.getMessage(), 0);
        }

        CompletableFuture<String> out = CompletableFuture.supplyAsync(() -> drain(p.getInputStream(), cap), IO_POOL);
        CompletableFuture<String> err = CompletableFuture.supplyAsync(() -> drain(p.getErrorStream(), cap), IO_POOL);
        IO_POOL.execute(() -> {
            try (OutputStream os = p.getOutputStream()) {
                os.write(stdin.getBytes(StandardCharsets.UTF_8));
            } catch (IOException ignored) {
                // the program may exit (or never read) before all input is written
            }
        });

        boolean finished;
        try {
            finished = p.waitFor(timeoutMs, TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            finished = false;
        }
        if (!finished) {
            p.descendants().forEach(ProcessHandle::destroyForcibly);
            p.destroyForcibly();
            try {
                p.waitFor(2, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        long ms = (System.nanoTime() - start) / 1_000_000;
        return new ExecResult(finished ? p.exitValue() : -1, await(out), await(err), !finished, null, ms);
    }

    private static String await(CompletableFuture<String> f) {
        try {
            return f.get(2, TimeUnit.SECONDS);
        } catch (Exception e) {
            return "";
        }
    }

    /** Reads everything (so the child never blocks on a full pipe) but keeps only the first {@code cap} bytes. */
    private static String drain(InputStream in, int cap) {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        try (in) {
            int n;
            while ((n = in.read(chunk)) != -1) {
                int room = cap - buf.size();
                if (room > 0) buf.write(chunk, 0, Math.min(n, room));
            }
        } catch (IOException ignored) {
            // process was killed
        }
        return buf.toString(StandardCharsets.UTF_8);
    }

    private static Optional<String> publicTypeName(String source) {
        Matcher m = PUBLIC_TYPE.matcher(blankOutCommentsAndStrings(source));
        return m.find() ? Optional.of(m.group(1)) : Optional.empty();
    }

    /** Replaces comments and string literals with spaces so keywords inside them are not matched. */
    private static String blankOutCommentsAndStrings(String source) {
        Matcher m = COMMENTS_AND_STRINGS.matcher(source);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            m.appendReplacement(sb, Matcher.quoteReplacement(" ".repeat(m.end() - m.start())));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    /** Looks through the compiled classes for a public static void main(String[]) (classes are loaded, not initialised). */
    private static Optional<String> findMainClass(Path dir) throws IOException {
        List<String> names = new ArrayList<>();
        try (Stream<Path> files = Files.list(dir)) {
            files.map(p -> p.getFileName().toString())
                    .filter(n -> n.endsWith(".class") && !n.contains("$"))
                    .sorted()
                    .forEach(n -> names.add(n.substring(0, n.length() - ".class".length())));
        }
        URL[] urls = {dir.toUri().toURL()};
        try (URLClassLoader loader = new URLClassLoader(urls, null)) { // null parent: only the user's classes
            for (String name : names) {
                try {
                    Class<?> c = Class.forName(name, false, loader);
                    Method m = c.getDeclaredMethod("main", String[].class);
                    if (Modifier.isStatic(m.getModifiers()) && Modifier.isPublic(m.getModifiers())) {
                        return Optional.of(name);
                    }
                } catch (ReflectiveOperationException | LinkageError ignored) {
                    // not a class with a usable main
                }
            }
        }
        return Optional.empty();
    }

    private static String exeName() {
        return WINDOWS ? "prog.exe" : "prog";
    }

    private static String missingTool(String label, String tool, String detail) {
        return label + " is not available on the server (could not start \"" + tool + "\": " + detail
                + "). Install it, or set its command in application.properties. On Windows you can run setup-languages.ps1 from the project folder.";
    }

    private static String firstNonBlank(String a, String b) {
        return a != null && !a.isBlank() ? a : (b == null ? "" : b);
    }

    /** Hides the server's temp folder path from compiler output. */
    private static String clean(Path dir, String text) {
        if (text == null) return "";
        String result = text;
        if (dir != null) {
            String d = dir.toString();
            result = result.replace(d + File.separator, "").replace(d.replace('\\', '/') + "/", "").replace(d, "");
        }
        return result.stripTrailing();
    }

    private static void deleteQuietly(Path dir) {
        if (dir == null) return;
        try (Stream<Path> walk = Files.walk(dir)) {
            walk.sorted(Comparator.reverseOrder()).forEach(p -> {
                try {
                    Files.deleteIfExists(p);
                } catch (IOException ignored) {
                    // best effort
                }
            });
        } catch (IOException ignored) {
            // best effort
        }
    }
}
