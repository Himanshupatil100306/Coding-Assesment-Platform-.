# Image in which candidate code is compiled and run. Build from the "beckend" folder:
#   docker build -f sandbox/Dockerfile -t codezone-runner .
FROM eclipse-temurin:21-jdk AS jdk
FROM rust:1-bookworm AS rust

FROM mcr.microsoft.com/dotnet/sdk:8.0-bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 nodejs g++ \
    && rm -rf /var/lib/apt/lists/*
COPY --from=jdk /opt/java/openjdk /opt/java
COPY --from=rust /usr/local/rustup /usr/local/rustup
COPY --from=rust /usr/local/cargo /usr/local/cargo
ENV RUSTUP_HOME=/usr/local/rustup CARGO_HOME=/usr/local/cargo \
    PATH=/opt/java/bin:/usr/local/cargo/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

# the existing CodeZone compiler, reused as it is
COPY src/main/java/com/codeszone/judge/CodeRunner.java \
     src/main/java/com/codeszone/judge/SandboxProtocol.java \
     src/main/java/com/codeszone/judge/SandboxWorker.java /tmp/src/
RUN javac -d /opt/judge /tmp/src/*.java && rm -rf /tmp/src

USER 65534:65534
