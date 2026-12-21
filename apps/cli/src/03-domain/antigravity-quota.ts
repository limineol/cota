import { Option } from "effect";

export const fiveHoursMs = 5 * 3_600_000;
export const sevenDaysMs = 7 * 24 * 3_600_000;
export const oneDayMs = 24 * 3_600_000;
export const thirtyDaysMs = 30 * 24 * 3_600_000;

export type AntigravityProcessKind = "cli" | "language-server";

/** A running Antigravity process parsed from a process list line. */
export interface AntigravityProcess {
  readonly pid: number;
  readonly kind: AntigravityProcessKind;
  readonly dataFolder: string;
  readonly csrfToken: Option.Option<string>;
  readonly hubPort: Option.Option<number>;
  readonly extensionPort: Option.Option<number>;
  readonly extensionCsrfToken: Option.Option<string>;
}

/** A configured Antigravity data folder with its canonical path when known. */
export interface ResolvedFolder {
  readonly folder: string;
  readonly canonical: string;
  readonly pool: string;
}

/** A single window ready to report to `POST /api/reported-quota`. */
export interface ReportedQuotaWindow {
  readonly lengthMs: number;
  readonly scope: string | null;
  readonly usedPercent: number;
  readonly resetsAt: string | null;
}

/** One observed-pool quota snapshot read locally from Antigravity. */
export interface ObservedQuotaSnapshot {
  readonly pool: string;
  readonly plan: string | null;
  readonly observedAt: string;
  readonly windows: ReadonlyArray<ReportedQuotaWindow>;
}

/** A pool matched to the running Antigravity processes using its configured data folders. */
export interface PoolProcesses {
  readonly pool: string;
  readonly processes: ReadonlyArray<AntigravityProcess>;
}

const isAbsolutePath = (path: string): boolean =>
  path.startsWith("/") || /^[A-Za-z]:[\\/]/.test(path);

/** Normalizes separators and strips trailing slashes (preserving root `/` or `C:/`). */
export const normalizePath = (path: string): string => {
  const slashed = path.trim().replaceAll("\\", "/").replaceAll(/\/+/g, "/");
  if (slashed === "/") return "/";
  if (/^[A-Za-z]:\/$/.test(slashed)) return slashed.toLowerCase();
  const stripped = slashed.replace(/\/+$/, "");
  return /^[A-Za-z]:\//.test(stripped) ? stripped.toLowerCase() : stripped;
};

const joinPath = (base: string, child: string): string => {
  const cleanBase = normalizePath(base);
  const cleanChild = child.trim().replaceAll("\\", "/").replace(/^\/+/, "");
  if (cleanBase === "/") return normalizePath(`/${cleanChild}`);
  return normalizePath(`${cleanBase}/${cleanChild}`);
};

/** Splits a process command line into arguments, respecting single and double quotes. */
export const tokenizeCommandLine = (command: string): ReadonlyArray<string> => {
  const tokens: Array<string> = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  let hasToken = false;

  for (let index = 0; index < command.length; index++) {
    const ch = command[index] ?? "";
    if (quote !== null) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      hasToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = "";
        hasToken = false;
      }
      continue;
    }
    current += ch;
    hasToken = true;
  }
  if (hasToken) tokens.push(current);
  return tokens;
};

const basenameOf = (token: string): string => {
  const normalized = token.replaceAll("\\", "/");
  const last = normalized.lastIndexOf("/");
  return (last >= 0 ? normalized.slice(last + 1) : normalized).toLowerCase();
};

const isLanguageServerName = (base: string): boolean =>
  /^language(?:_|-)server(?:[_-][a-z0-9]+)*(?:\.exe)?$/.test(base);

const isAgyCliName = (base: string): boolean =>
  base === "agy" ||
  base === "agy.exe" ||
  base === "antigravity-cli" ||
  base === "antigravity-cli.exe" ||
  base === "antigravity_cli" ||
  base === "antigravity_cli.exe";

/**
 * The name of the program a command line runs. `ps` prints arguments without
 * quotes, so a program whose path holds a space is spread over the first
 * tokens, up to a flag or another path.
 */
const programNameOf = (tokens: ReadonlyArray<string>): string => {
  let path = tokens[0] ?? "";
  if (!isAbsolutePath(path)) return basenameOf(path);
  for (const token of tokens.slice(1)) {
    const name = basenameOf(path);
    if (isLanguageServerName(name) || isAgyCliName(name)) return name;
    if (token.startsWith("-") || isAbsolutePath(token)) break;
    path = `${path} ${token}`;
  }
  return basenameOf(path);
};

const flagValue = (
  tokens: ReadonlyArray<string>,
  names: ReadonlyArray<string>,
): Option.Option<string> => {
  for (let index = 1; index < tokens.length; index++) {
    const token = tokens[index] ?? "";
    for (const name of names) {
      if (token === name) {
        const next = tokens[index + 1];
        if (next !== undefined && next !== "" && !next.startsWith("-")) {
          return Option.some(next);
        }
      }
      const prefix = `${name}=`;
      if (token.startsWith(prefix)) {
        const value = token.slice(prefix.length);
        if (value !== "") return Option.some(value);
      }
    }
  }
  return Option.none();
};

const hasFlag = (
  tokens: ReadonlyArray<string>,
  names: ReadonlyArray<string>,
): boolean =>
  tokens
    .slice(1)
    .some((token) =>
      names.some((name) => token === name || token.startsWith(`${name}=`)),
    );

const parsePort = (raw: Option.Option<string>): Option.Option<number> =>
  Option.flatMap(raw, (text) => {
    if (!/^\d+$/.test(text)) return Option.none();
    const port = Number(text);
    return Number.isInteger(port) && port >= 1 && port <= 65535
      ? Option.some(port)
      : Option.none();
  });

const resolveDataFolder = (
  kind: AntigravityProcessKind,
  geminiDir: Option.Option<string>,
  appDataDir: Option.Option<string>,
  defaultHome: string,
): Option.Option<string> => {
  const defaultSubdir =
    kind === "language-server" ? "antigravity" : "antigravity-cli";
  if (Option.isSome(appDataDir) && isAbsolutePath(appDataDir.value)) {
    return Option.some(normalizePath(appDataDir.value));
  }
  if (Option.isSome(geminiDir)) {
    return Option.some(
      joinPath(
        geminiDir.value,
        Option.getOrElse(appDataDir, () => defaultSubdir),
      ),
    );
  }
  if (defaultHome.trim() === "") return Option.none();
  return Option.some(
    joinPath(
      joinPath(defaultHome, ".gemini"),
      Option.getOrElse(appDataDir, () => defaultSubdir),
    ),
  );
};

/**
 * Parses one process entry (`pid` + `commandLine`) into an `AntigravityProcess`
 * when it is a local Antigravity CLI (`agy`) or Antigravity language server
 * process whose data folder can be determined.
 */
export const parseAntigravityProcess = (
  pid: number,
  commandLine: string,
  defaultHome: string,
): Option.Option<AntigravityProcess> => {
  if (!Number.isInteger(pid) || pid <= 0) return Option.none();
  const tokens = tokenizeCommandLine(commandLine);
  const base = programNameOf(tokens);
  const lower = commandLine.toLowerCase();

  let kind: AntigravityProcessKind | null = null;
  if (isLanguageServerName(base)) {
    const looksAntigravity =
      lower.includes("antigravity") ||
      Option.exists(
        flagValue(tokens, ["--app_data_dir", "--app-data-dir"]),
        (value) => value.toLowerCase().includes("antigravity"),
      );
    if (looksAntigravity) kind = "language-server";
  } else if (isAgyCliName(base)) {
    kind = "cli";
  }
  if (kind === null) return Option.none();

  const csrfToken = flagValue(tokens, ["--csrf_token", "--csrf-token"]);
  const isHubMode = hasFlag(tokens, ["--hub"]);
  if ((kind === "language-server" || isHubMode) && Option.isNone(csrfToken)) {
    return Option.none();
  }

  const geminiDir = flagValue(tokens, ["--gemini-dir", "--gemini_dir"]);
  const appDataDir = flagValue(tokens, ["--app-data-dir", "--app_data_dir"]);
  const dataFolder = resolveDataFolder(
    kind,
    geminiDir,
    appDataDir,
    defaultHome,
  );
  if (Option.isNone(dataFolder)) return Option.none();

  return Option.some({
    pid,
    kind,
    dataFolder: dataFolder.value,
    csrfToken,
    hubPort: parsePort(flagValue(tokens, ["--hub-port", "--hub_port"])),
    extensionPort: parsePort(
      flagValue(tokens, ["--extension_server_port", "--extension-server-port"]),
    ),
    extensionCsrfToken: flagValue(tokens, [
      "--extension_server_csrf_token",
      "--extension-server-csrf-token",
    ]),
  });
};

/**
 * Matches running Antigravity processes strictly to the configured observed
 * pools whose data folder they own. Processes with no matching folder are
 * ignored so two accounts never cross pools.
 */
export const matchProcessesToFolders = (
  processes: ReadonlyArray<AntigravityProcess>,
  folders: ReadonlyArray<ResolvedFolder>,
): ReadonlyArray<PoolProcesses> => {
  const byPool = new Map<string, Array<AntigravityProcess>>();
  for (const folder of folders) {
    const targets = new Set([
      normalizePath(folder.folder),
      normalizePath(folder.canonical),
    ]);
    const matched = processes.filter((process) =>
      targets.has(normalizePath(process.dataFolder)),
    );
    if (matched.length === 0) continue;
    const list = byPool.get(folder.pool) ?? [];
    for (const process of matched) {
      if (!list.some((existing) => existing.pid === process.pid)) {
        list.push(process);
      }
    }
    byPool.set(folder.pool, list);
  }
  return [...byPool.entries()].map(([pool, list]) => ({
    pool,
    processes: list,
  }));
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const trimmedString = (value: unknown): Option.Option<string> => {
  if (typeof value !== "string") return Option.none();
  const trimmed = value.trim();
  return trimmed === "" ? Option.none() : Option.some(trimmed);
};

/** Turns a remaining fraction (`0..1`) into a clamped used percentage (`0..100`), rounded to 2 decimals. */
export const usedPercentFromRemaining = (remainingFraction: number): number => {
  const clamped = Math.min(1, Math.max(0, remainingFraction));
  return Math.round((1 - clamped) * 100 * 100) / 100;
};

const remainingFractionOf = (
  bucket: Record<string, unknown>,
): Option.Option<number> => {
  if (
    typeof bucket.remainingFraction === "number" &&
    Number.isFinite(bucket.remainingFraction)
  ) {
    return Option.some(bucket.remainingFraction);
  }
  if (isRecord(bucket.remaining)) {
    const nested = bucket.remaining.remainingFraction;
    if (typeof nested === "number" && Number.isFinite(nested)) {
      return Option.some(nested);
    }
    if (
      bucket.remaining.case === "remainingFraction" &&
      typeof bucket.remaining.value === "number" &&
      Number.isFinite(bucket.remaining.value)
    ) {
      return Option.some(bucket.remaining.value);
    }
  }
  return Option.none();
};

const resetIsoOf = (value: unknown): string | null => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    const ms = value > 20_000_000_000 ? value : value * 1000;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    const date = new Date(trimmed);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  return null;
};

const lengthMsOfBucket = (
  bucket: Record<string, unknown>,
): Option.Option<number> => {
  const fiveHourAliases = new Set([
    "5h",
    "5-hour",
    "five-hour",
    "five hour",
    "session",
  ]);
  const candidates: Array<string> = [];
  for (const field of [bucket.window, bucket.bucketId, bucket.displayName]) {
    if (typeof field !== "string") continue;
    const normalized = field.trim().toLowerCase().replaceAll("_", "-");
    if (normalized === "") continue;
    candidates.push(normalized);
    if (normalized.endsWith(" limit")) {
      candidates.push(normalized.slice(0, -" limit".length));
    }
  }
  for (const candidate of candidates) {
    if (candidate === "weekly" || candidate.endsWith("-weekly")) {
      return Option.some(sevenDaysMs);
    }
    if (
      fiveHourAliases.has(candidate) ||
      [...fiveHourAliases].some((alias) => candidate.endsWith(`-${alias}`))
    ) {
      return Option.some(fiveHoursMs);
    }
    if (
      candidate === "daily" ||
      candidate === "24h" ||
      candidate.endsWith("-daily")
    ) {
      return Option.some(oneDayMs);
    }
    if (
      candidate === "monthly" ||
      candidate === "30d" ||
      candidate.endsWith("-monthly")
    ) {
      return Option.some(thirtyDaysMs);
    }
  }
  return Option.none();
};

const scopeOfGroup = (displayName: unknown): string | null => {
  const raw = trimmedString(displayName);
  if (Option.isNone(raw)) return null;
  const lower = raw.value.toLowerCase();
  if (/^gemini(?:\s+models)?$/.test(lower)) return "Gemini";
  if (lower.includes("claude") || lower.includes("gpt")) return "Claude/GPT";
  return raw.value;
};

/**
 * Parses `RetrieveUserQuotaSummary`'s JSON answer into quota windows.
 * Disabled buckets, buckets with no numeric `remainingFraction`, and buckets
 * with an unknown window length are skipped (never invented).
 */
export const parseQuotaSummary = (
  raw: unknown,
): ReadonlyArray<ReportedQuotaWindow> => {
  if (!isRecord(raw)) return [];
  const root = isRecord(raw.response)
    ? raw.response
    : isRecord(raw.summary)
      ? raw.summary
      : raw;
  const groups = Array.isArray(root.groups) ? root.groups : [];
  const kept = new Map<string, ReportedQuotaWindow>();
  for (const group of groups) {
    if (!isRecord(group)) continue;
    const scope = scopeOfGroup(group.displayName);
    const buckets = Array.isArray(group.buckets) ? group.buckets : [];
    for (const bucket of buckets) {
      if (!isRecord(bucket)) continue;
      if (bucket.disabled === true) continue;
      const lengthMs = lengthMsOfBucket(bucket);
      const remaining = remainingFractionOf(bucket);
      if (Option.isNone(lengthMs) || Option.isNone(remaining)) continue;
      const key = `${scope ?? ""}\u0000${lengthMs.value}`;
      if (kept.has(key)) continue;
      kept.set(key, {
        lengthMs: lengthMs.value,
        scope,
        usedPercent: usedPercentFromRemaining(remaining.value),
        resetsAt: resetIsoOf(bucket.resetTime),
      });
    }
  }
  return [...kept.values()];
};

const formatAntigravityPlan = (raw: string): string => {
  const trimmed = raw.trim();
  if (/^google\s+ai\s+/i.test(trimmed)) {
    return trimmed.replace(/^google\s+/i, "");
  }
  return trimmed;
};

/** Extracts the concise plan name from `GetUserStatus`'s JSON answer, or null. */
export const parseUserStatusPlan = (raw: unknown): string | null => {
  if (!isRecord(raw)) return null;
  const status = isRecord(raw.userStatus) ? raw.userStatus : null;
  if (status === null) return null;
  const tier = isRecord(status.userTier) ? status.userTier : null;
  const planStatus = isRecord(status.planStatus) ? status.planStatus : null;
  const planInfo =
    planStatus !== null && isRecord(planStatus.planInfo)
      ? planStatus.planInfo
      : null;

  const candidates = [
    tier?.name,
    tier?.description,
    planInfo?.planDisplayName,
    planInfo?.displayName,
    planInfo?.productName,
    planInfo?.planName,
    planInfo?.planShortName,
  ];
  for (const candidate of candidates) {
    const text = trimmedString(candidate);
    if (Option.isSome(text)) return formatAntigravityPlan(text.value);
  }
  return null;
};

const legacyScopeOfModel = (label: string, modelId: string): string => {
  const lower = `${label} ${modelId}`.toLowerCase();
  if (lower.includes("claude") || lower.includes("gpt")) return "Claude/GPT";
  if (lower.includes("gemini") && lower.includes("flash"))
    return "Gemini Flash";
  if (lower.includes("gemini") && lower.includes("pro")) return "Gemini Pro";
  if (lower.includes("gemini")) return "Gemini";
  return label.trim() || modelId.trim();
};

/**
 * Fallback parser for older Antigravity servers that do not expose
 * `RetrieveUserQuotaSummary`, reading `cascadeModelConfigData.clientModelConfigs`
 * from `GetUserStatus` as weekly windows grouped by model family (lowest
 * remaining fraction per group wins).
 */
export const parseLegacyUserStatusWindows = (
  raw: unknown,
): ReadonlyArray<ReportedQuotaWindow> => {
  if (!isRecord(raw)) return [];
  const status = isRecord(raw.userStatus) ? raw.userStatus : null;
  const cascade =
    status !== null && isRecord(status.cascadeModelConfigData)
      ? status.cascadeModelConfigData
      : null;
  const configs =
    cascade !== null && Array.isArray(cascade.clientModelConfigs)
      ? cascade.clientModelConfigs
      : [];

  const grouped = new Map<
    string,
    { readonly remaining: number; readonly resetsAt: string | null }
  >();
  for (const config of configs) {
    if (!isRecord(config)) continue;
    const modelOrAlias = isRecord(config.modelOrAlias)
      ? config.modelOrAlias
      : null;
    const modelId = trimmedString(modelOrAlias?.model);
    if (Option.isNone(modelId)) continue;
    const quotaInfo = isRecord(config.quotaInfo) ? config.quotaInfo : null;
    if (quotaInfo === null) continue;
    const remaining = remainingFractionOf(quotaInfo);
    if (Option.isNone(remaining)) continue;
    const label = Option.getOrElse(
      trimmedString(config.label),
      () => modelId.value,
    );
    const scope = legacyScopeOfModel(label, modelId.value);
    const resetsAt = resetIsoOf(quotaInfo.resetTime);
    const existing = grouped.get(scope);
    if (
      existing === undefined ||
      remaining.value < existing.remaining ||
      (remaining.value === existing.remaining &&
        resetsAt !== null &&
        (existing.resetsAt === null || resetsAt < existing.resetsAt))
    ) {
      grouped.set(scope, { remaining: remaining.value, resetsAt });
    }
  }
  return [...grouped.entries()].map(([scope, { remaining, resetsAt }]) => ({
    lengthMs: sevenDaysMs,
    scope,
    usedPercent: usedPercentFromRemaining(remaining),
    resetsAt,
  }));
};

/** Formats an observed quota snapshot into the JSON body of `POST /api/reported-quota`. */
export const quotaReportBodyOf = (snapshot: ObservedQuotaSnapshot): string =>
  JSON.stringify({
    pool: snapshot.pool,
    plan: snapshot.plan,
    observedAt: snapshot.observedAt,
    windows: snapshot.windows,
  });
