import { DateTime, Duration, Effect, Layer, Option, Schema } from "effect";
import { ReportedQuotas } from "#modules/quota/02-application/interfaces/reported-quotas.ts";
import * as Quota from "#modules/quota/03-domain/quota.ts";
import * as ReportedQuota from "#modules/quota/03-domain/reported-quota.ts";
import { PoolId } from "#shared/03-domain/ids.ts";
import {
  HubStore,
  type Step,
} from "#shared/04-infrastructure/hub-store/hub-store.ts";

export const steps: ReadonlyArray<Step> = [
  {
    name: "quota/0003-reported-quota",
    sql: `CREATE TABLE reported_quota (
  pool TEXT PRIMARY KEY,
  plan TEXT,
  windows TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  reported_at TEXT NOT NULL,
  reported_by TEXT NOT NULL,
  machine TEXT NOT NULL
)`,
  },
];

const StoredWindow = Schema.Struct({
  lengthMs: Schema.Int.check(Schema.isGreaterThan(0)),
  scope: Schema.NullOr(Schema.String),
  used: Quota.Percentage,
  resetsAt: Schema.NullOr(Schema.DateTimeUtcFromString),
});

const StoredWindows = Schema.fromJsonString(Schema.Array(StoredWindow));

const Row = Schema.Struct({
  pool: PoolId,
  plan: Schema.NullOr(Schema.String),
  windows: StoredWindows,
  observedAt: Schema.DateTimeUtcFromString,
  reportedAt: Schema.DateTimeUtcFromString,
  reportedBy: Schema.String,
  machine: Schema.String,
});

const decodeRow = Schema.decodeUnknownSync(Row);
const encodeWindows = Schema.encodeSync(StoredWindows);

const snapshotOf = (row: typeof Row.Type): ReportedQuota.ReportedQuota => ({
  pool: row.pool,
  plan: Option.fromNullOr(row.plan),
  windows: ReportedQuota.windowsOf(
    row.windows.map((window) => ({
      lengthMs: window.lengthMs,
      scope: Option.fromNullOr(window.scope),
      usedPercent: window.used,
      resetsAt: Option.fromNullOr(window.resetsAt),
    })),
    row.observedAt,
  ),
  observedAt: row.observedAt,
  reportedAt: row.reportedAt,
  reportedBy: row.reportedBy,
  machine: row.machine,
});

/**
 * Latest reported quota snapshot per observed pool in the hub store's
 * `reported_quota` table. `observed_at` is stored as ISO 8601 UTC with
 * milliseconds so text comparison orders chronologically.
 */
export const layer: Layer.Layer<ReportedQuotas, never, HubStore> = Layer.effect(
  ReportedQuotas,
  Effect.gen(function* () {
    const store = yield* HubStore;
    return ReportedQuotas.of({
      all: store.use((database) => {
        const rows = database
          .query(
            `SELECT pool, plan, windows, observed_at AS observedAt, reported_at AS reportedAt, reported_by AS reportedBy, machine
FROM reported_quota ORDER BY pool`,
          )
          .all()
          .map((row) => snapshotOf(decodeRow(row)));
        return new Map(rows.map((row) => [row.pool, row]));
      }),
      keep: (snapshot) =>
        store.use((database) => {
          const encoded = encodeWindows(
            snapshot.windows.map((window) => ({
              lengthMs: Math.floor(Duration.toMillis(window.length)),
              scope: Option.getOrNull(window.scope),
              used: window.used,
              resetsAt: window.span?.reset ?? null,
            })),
          );
          const result = database
            .query(
              `INSERT INTO reported_quota (pool, plan, windows, observed_at, reported_at, reported_by, machine)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (pool) DO UPDATE SET
  plan = excluded.plan,
  windows = excluded.windows,
  observed_at = excluded.observed_at,
  reported_at = excluded.reported_at,
  reported_by = excluded.reported_by,
  machine = excluded.machine
WHERE excluded.observed_at >= reported_quota.observed_at`,
            )
            .run(
              snapshot.pool,
              Option.getOrNull(snapshot.plan),
              encoded,
              DateTime.formatIso(snapshot.observedAt),
              DateTime.formatIso(snapshot.reportedAt),
              snapshot.reportedBy,
              snapshot.machine,
            );
          return result.changes > 0;
        }),
    });
  }),
);
