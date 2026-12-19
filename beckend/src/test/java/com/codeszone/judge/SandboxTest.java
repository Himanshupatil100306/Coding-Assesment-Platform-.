package com.codeszone.judge;

import org.junit.jupiter.api.Test;

import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** No Docker needed: checks the isolation flags and that nothing runs when the service is not configured. */
class SandboxTest {

    @Test
    void everyContainerIsLockedDown() {
        Sandbox sandbox = new Sandbox(new Sandbox.Settings("docker", "img", Path.of("."), List.of(), 1000));
        String command = String.join(" ", sandbox.command("n", Path.of("."), true, 128, 1, 64, List.of("x")));
        for (String flag : List.of("--network none", "--read-only", "--cap-drop ALL", "--security-opt no-new-privileges",
                "--user 65534:65534", "--memory 128m", "--memory-swap 128m", "--cpus 1", "--pids-limit 64", ":/work:ro")) {
            assertTrue(command.contains(flag), flag);
        }
    }

    @Test
    void failsClosedWithoutService() {
        assertTrue(new SandboxClient("", "").execute(null).setupError() != null);
    }
}
