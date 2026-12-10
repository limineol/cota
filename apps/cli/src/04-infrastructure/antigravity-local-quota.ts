import { realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { DateTime, Effect, Layer, Option } from "effect";
import { LocalQuota } from "#02-application/interfaces/local-quota.ts";
import * as AntigravityQuota from "#03-domain/antigravity-quota.ts";
import type { ReportedFolder } from "#03-domain/configuration.ts";

const summaryPath =
  "/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary";
const statusPath =
  "/exa.language_server_pb.LanguageServerService/GetUserStatus";

const userStatusBody = JSON.stringify({
  metadata: {
    ideName: "antigravity",
    extensionName: "antigravity",
    ideVersion: "unknown",
    locale: "en",
  },
});

const summaryBody = JSON.stringify({ forceRefresh: true });

export interface ProcessEntry {
  readonly pid: number;
  readonly commandLine: string;
}

export interface EndpointCandidate {
  readonly scheme: "https" | "http";
  readonly port: number;
  readonly csrfToken: Option.Option<string>;
}

/** Host discovery hooks, injectable so tests never probe the developer's own processes. */
export interface Discovery {
  readonly home: () => string;
  readonly listProcesses: () => Promise<ReadonlyArray<ProcessEntry>>;
  readonly listeningPorts: (
    pids: ReadonlyArray<number>,
  ) => Promise<ReadonlyMap<number, ReadonlyArray<number>>>;
  readonly canonicalPath: (path: string) => Promise<string>;
}

const runCommand = async (
  command: ReadonlyArray<string>,
  timeoutMs: number,
): Promise<string | null> => {
  try {
    const child = Bun.spawn([...command], {
      stdout: "pipe",
      stderr: "ignore",
    });
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // Process already exited.
      }
    }, timeoutMs);
    try {
      const [output, code] = await Promise.all([
        new Response(child.stdout).text(),
        child.exited,
      ]);
      return code === 0 ? output : null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
};

/** Parses `ps -axo pid=,command=` output into `{ pid, commandLine }` entries. */
export const parsePsOutput = (stdout: string): ReadonlyArray<ProcessEntry> => {
  const entries: Array<ProcessEntry> = [];
  for (const line of stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "") continue;
    const match = /^(\d+)\s+(.+)$/.exec(trimmed);
    if (match === null) continue;
    const pid = Number(match[1]);
    const commandLine = match[2] ?? "";
    if (Number.isInteger(pid) && pid > 0 && commandLine !== "") {
      entries.push({ pid, commandLine });
    }
  }
  return entries;
};

/** Parses `lsof -nP -a -p <pids> -iTCP -sTCP:LISTEN` output into loopback ports per PID. */
export const parseLsofOutput = (
  stdout: string,
): ReadonlyMap<number, ReadonlyArray<number>> => {
  const ports = new Map<number, Array<number>>();
  for (const line of stdout.split(/\r?\n/)) {
    const columns = line.trim().split(/\s+/);
    if (columns.length < 9) continue;
    const pid = Number(columns[1]);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    const match =
      /(?:127\.0\.0\.1|\[::1\]|localhost|\*):(\d+)\s+\(LISTEN\)$/.exec(
        line.trim(),
      );
    if (match === null) continue;
    const port = Number(match[1]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) continue;
    const existing = ports.get(pid) ?? [];
    if (!existing.includes(port)) existing.push(port);
    ports.set(pid, existing);
  }
  return ports;
};

/** Parses Linux `ss -tlnp` output into loopback ports per PID for systems without `lsof`. */
export const parseSsOutput = (
  stdout: string,
  wantedPids: ReadonlySet<number>,
): ReadonlyMap<number, ReadonlyArray<number>> => {
  const ports = new Map<number, Array<number>>();
  for (const line of stdout.split(/\r?\n/)) {
    const addrMatch =
      /(?:127\.0\.0\.1|\[::1\]|0\.0\.0\.0|\[::\]|\*):(\d+)\b/.exec(line);
    if (addrMatch === null) continue;
    const port = Number(addrMatch[1]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) continue;
    for (const pidMatch of line.matchAll(/pid=(\d+)/g)) {
      const pid = Number(pidMatch[1]);
      if (!wantedPids.has(pid)) continue;
      const existing = ports.get(pid) ?? [];
      if (!existing.includes(port)) existing.push(port);
      ports.set(pid, existing);
    }
  }
  return ports;
};

const listProcessesHost = async (): Promise<ReadonlyArray<ProcessEntry>> => {
  if (process.platform === "win32") {
    const output = await runCommand(
      [
        "powershell.exe",
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        'Get-CimInstance Win32_Process | Where-Object { $_.CommandLine } | ForEach-Object { "$($_.ProcessId) $($_.CommandLine)" }',
      ],
      4_000,
    );
    return output === null ? [] : parsePsOutput(output);
  }
  const output = await runCommand(["ps", "-axo", "pid=,command="], 3_000);
  return output === null ? [] : parsePsOutput(output);
};

const listeningPortsHost = async (
  pids: ReadonlyArray<number>,
): Promise<ReadonlyMap<number, ReadonlyArray<number>>> => {
  if (pids.length === 0) return new Map();
  if (process.platform === "win32") {
    const pidList = pids.join(",");
    const output = await runCommand(
      [
        "powershell.exe",
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Get-NetTCPConnection -State Listen -OwningProcess ${pidList} -ErrorAction SilentlyContinue | ForEach-Object { "$($_.OwningProcess) $($_.LocalPort)" }`,
      ],
      4_000,
    );
    const ports = new Map<number, Array<number>>();
    if (output === null) return ports;
    for (const line of output.split(/\r?\n/)) {
      const match = /^(\d+)\s+(\d+)$/.exec(line.trim());
      if (match === null) continue;
      const pid = Number(match[1]);
      const port = Number(match[2]);
      if (port < 1 || port > 65535) continue;
      const list = ports.get(pid) ?? [];
      if (!list.includes(port)) list.push(port);
      ports.set(pid, list);
    }
    return ports;
  }
  const lsof = await runCommand(
    ["lsof", "-nP", "-a", "-p", pids.join(","), "-iTCP", "-sTCP:LISTEN"],
    3_000,
  );
  if (lsof !== null) return parseLsofOutput(lsof);
  const ss = await runCommand(["ss", "-tlnp"], 3_000);
  return ss === null ? new Map() : parseSsOutput(ss, new Set(pids));
};

const hostDiscovery: Discovery = {
  home: () => homedir(),
  listProcesses: listProcessesHost,
  listeningPorts: listeningPortsHost,
  canonicalPath: (path) => realpath(path).catch(() => path),
};

const candidatesOf = (
  processInfo: AntigravityQuota.AntigravityProcess,
  ports: ReadonlyArray<number>,
): ReadonlyArray<EndpointCandidate> => {
  const raw: Array<EndpointCandidate> = [];
  if (Option.isSome(processInfo.hubPort)) {
    raw.push({
      scheme: "https",
      port: processInfo.hubPort.value,
      csrfToken: processInfo.csrfToken,
    });
    raw.push({
      scheme: "http",
      port: processInfo.hubPort.value,
      csrfToken: processInfo.csrfToken,
    });
  }
  for (const port of ports) {
    raw.push({ scheme: "https", port, csrfToken: processInfo.csrfToken });
    raw.push({ scheme: "http", port, csrfToken: processInfo.csrfToken });
  }
  if (Option.isSome(processInfo.extensionPort)) {
    raw.push({
      scheme: "http",
      port: processInfo.extensionPort.value,
      csrfToken: Option.orElse(
        processInfo.extensionCsrfToken,
        () => processInfo.csrfToken,
      ),
    });
  }
  const seen = new Set<string>();
  return raw.filter((candidate) => {
    const key = `${candidate.scheme}:${candidate.port}:${Option.getOrElse(candidate.csrfToken, () => "")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const callConnectRpc = async (
  candidate: EndpointCandidate,
  path: string,
  body: string,
  timeoutMs: number,
): Promise<unknown | null> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      "connect-protocol-version": "1",
    };
    if (Option.isSome(candidate.csrfToken)) {
      headers["x-codeium-csrf-token"] = candidate.csrfToken.value;
    }
    const init: RequestInit & { tls?: { rejectUnauthorized: boolean } } = {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: controller.signal,
      ...(candidate.scheme === "https"
        ? { tls: { rejectUnauthorized: false } }
        : {}),
    };
    const response = await fetch(
      `${candidate.scheme}://127.0.0.1:${candidate.port}${path}`,
      init,
    );
    if (response.status !== 200) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const probeCandidates = async (
  pool: string,
  candidates: ReadonlyArray<EndpointCandidate>,
  observedAt: string,
): Promise<AntigravityQuota.ObservedQuotaSnapshot | null> => {
  for (const candidate of candidates) {
    const summary = await callConnectRpc(
      candidate,
      summaryPath,
      summaryBody,
      2_500,
    );
    if (summary === null) continue;
    const windows = AntigravityQuota.parseQuotaSummary(summary);
    if (windows.length === 0) continue;
    const status = await callConnectRpc(
      candidate,
      statusPath,
      userStatusBody,
      1_500,
    );
    const plan = AntigravityQuota.parseUserStatusPlan(status);
    return { pool, plan, observedAt, windows };
  }
  // Legacy fallback for Antigravity servers without RetrieveUserQuotaSummary.
  for (const candidate of candidates) {
    const status = await callConnectRpc(
      candidate,
      statusPath,
      userStatusBody,
      2_500,
    );
    if (status === null) continue;
    const windows = AntigravityQuota.parseLegacyUserStatusWindows(status);
    if (windows.length === 0) continue;
    const plan = AntigravityQuota.parseUserStatusPlan(status);
    return { pool, plan, observedAt, windows };
  }
  return null;
};

/**
 * Local Antigravity quota reader over the given discovery hooks: matches
 * running local processes to configured observed pools by data folder and
 * queries their loopback Connect-RPC service without touching OAuth tokens
 * or any file inside a data folder.
 */
export const layerOf = (discovery: Discovery): Layer.Layer<LocalQuota> =>
  Layer.succeed(
    LocalQuota,
    LocalQuota.of({
      readAntigravity: Effect.fn("LocalQuota.readAntigravity")(function* (
        folders: ReadonlyArray<ReportedFolder>,
      ) {
        if (folders.length === 0) return [];
        const now = yield* DateTime.now;
        const observedAt = DateTime.formatIso(now);
        return yield* Effect.tryPromise({
          try: async () => {
            const [resolvedFolders, entries] = await Promise.all([
              Promise.all(
                folders.map(async (entry) => ({
                  folder: entry.folder,
                  canonical: await discovery.canonicalPath(entry.folder),
                  pool: entry.pool,
                })),
              ),
              discovery.listProcesses(),
            ]);
            const home = discovery.home();
            const processes = entries.flatMap((entry) =>
              Option.match(
                AntigravityQuota.parseAntigravityProcess(
                  entry.pid,
                  entry.commandLine,
                  home,
                ),
                {
                  onNone: () => [],
                  onSome: (parsed) => [parsed],
                },
              ),
            );
            const matched = AntigravityQuota.matchProcessesToFolders(
              processes,
              resolvedFolders,
            );
            if (matched.length === 0) return [];
            const allPids = matched.flatMap(({ processes }) =>
              processes.map(({ pid }) => pid),
            );
            const portsByPid = await discovery.listeningPorts(allPids);
            const snapshots = await Promise.all(
              matched.map(async ({ pool, processes }) => {
                const candidates = processes.flatMap((processInfo) =>
                  candidatesOf(
                    processInfo,
                    portsByPid.get(processInfo.pid) ?? [],
                  ),
                );
                if (candidates.length === 0) return null;
                return probeCandidates(pool, candidates, observedAt);
              }),
            );
            return snapshots.filter(
              (snapshot): snapshot is AntigravityQuota.ObservedQuotaSnapshot =>
                snapshot !== null,
            );
          },
          catch: () => [],
        }).pipe(Effect.orElseSucceed(() => []));
      }),
    }),
  );

export const layer: Layer.Layer<LocalQuota> = layerOf(hostDiscovery);
