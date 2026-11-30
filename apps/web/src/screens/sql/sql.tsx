import { Button } from "@cota/ui/components/button";
import {
  CodeEditor,
  CodeEditorBar,
  CodeEditorPanel,
  CodeEditorStatus,
  Kbd,
} from "@cota/ui/components/code-editor";
import { DataGridMessage, DataGridPanel } from "@cota/ui/components/data-grid";
import {
  BookOpen,
  History,
  LoaderCircle,
  Play,
  Table2,
} from "@cota/ui/components/icons";
import { Menu, MenuGroup, MenuItem, MenuNote } from "@cota/ui/components/menu";
import {
  Page,
  PageDescription,
  PageHeader,
  PageTitle,
} from "@cota/ui/components/page";
import { SchemaLayout, SchemaToggle } from "@cota/ui/components/schema-tree";
import { useNavigate, useSearch } from "@tanstack/solid-router";
import {
  createMemo,
  createSignal,
  For,
  Match,
  onSettled,
  Show,
  Switch,
} from "solid-js";
import { statementOf, tokensOf } from "#shared/domain/sql.ts";
import { NowProvider, useNow } from "#shared/now.tsx";
import { plural, when } from "#shared/words.ts";
import { Answer, elapsedOf } from "./answer.tsx";
import { examples } from "./examples.ts";
import { RunFailure } from "./failure.tsx";
import {
  keepDraft,
  keepRuns,
  type Run,
  readDraft,
  readRuns,
  withRun,
} from "./kept.ts";
import { type RunAnswer, useRun } from "./queries.ts";
import { Schema } from "./schema.tsx";

/** What the last run came to: its answer, its failure, or that it was cancelled. */
type Outcome =
  | {
      readonly kind: "answered";
      readonly sql: string;
      readonly answer: RunAnswer;
      /** Which run, counted from the first, gave it. */
      readonly run: number;
    }
  | {
      readonly kind: "failed";
      readonly sql: string;
      /** Where the statement begins in the editor's text, for a position ClickHouse gives. */
      readonly offset: number;
      readonly error: unknown;
    }
  | {
      readonly kind: "cancelled";
      readonly sql: string;
      readonly after: number;
    };

const firstExample = examples[0]?.sql ?? "SELECT 1";

const onMac = () =>
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.userAgent);

/** A name as SQL takes it: as it is when it is a plain identifier, else in backticks. */
const nameInSql = (name: string) =>
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(name)
    ? name
    : `\`${name.replaceAll("\\", "\\\\").replaceAll("`", "\\`")}\``;

export function Sql() {
  return (
    <NowProvider>
      <SqlPage />
    </NowProvider>
  );
}

const runDetail = (run: Run, now: number) => {
  const at = when(run.at, now);
  if (run.answered === null) return `${at} · failed`;
  return `${at} · ${plural(run.answered.rows, "row")}${run.answered.truncated ? ", cut" : ""} · ${elapsedOf(run.answered.elapsedMs)}`;
};

function SqlPage() {
  const search = useSearch({ from: "/sql" });
  const navigate = useNavigate({ from: "/sql" });
  const now = useNow();
  let editor: HTMLTextAreaElement | undefined;
  const [sql, setSql] = createSignal(readDraft() ?? firstExample);
  const [selecting, setSelecting] = createSignal(false);
  const [schemaOpen, setSchemaOpen] = createSignal(false);
  const [runs, setRuns] = createSignal(readRuns());
  const [outcome, setOutcome] = createSignal<Outcome | null>(null);
  const [startedAt, setStartedAt] = createSignal(0);
  const [asked, setAsked] = createSignal(0);
  const run = useRun();
  let abandon: AbortController | null = null;
  const pieces = createMemo(() => tokensOf(sql()));
  const shortcut = onMac() ? "⌘↵" : "Ctrl ↵";

  const edit = (text: string) => {
    setSql(text);
    keepDraft(text);
  };

  const remember = (entry: Run) => {
    const next = withRun(runs(), entry);
    keepRuns(next);
    setRuns(next);
  };

  const start = (statement: string, offset: number) => {
    if (statement === "") return;
    abandon?.abort();
    const controller = new AbortController();
    abandon = controller;
    void navigate({ search: { q: statement }, replace: true });
    const at = Date.now();
    const count = asked() + 1;
    setStartedAt(at);
    setAsked(count);
    run.mutate(
      { sql: statement, signal: controller.signal },
      {
        onSuccess: (answer) => {
          setOutcome({
            kind: "answered",
            sql: statement,
            answer,
            run: count,
          });
          remember({
            sql: statement,
            at,
            answered: {
              rows: answer.rows.length,
              elapsedMs: answer.elapsedMs,
              truncated: answer.truncated,
            },
          });
        },
        onError: (error) => {
          if (controller.signal.aborted) return;
          setOutcome({ kind: "failed", sql: statement, offset, error });
          remember({ sql: statement, at, answered: null });
        },
      },
    );
  };

  const runEditor = () => {
    const text = sql();
    const from = editor?.selectionStart ?? 0;
    const to = editor?.selectionEnd ?? 0;
    const statement = statementOf(text, from, to);
    const selected = text.slice(Math.min(from, to), Math.max(from, to));
    const offset = text.indexOf(
      statement,
      selected.trim() === "" ? 0 : Math.min(from, to),
    );
    start(statement, offset);
  };

  const cancel = () => {
    abandon?.abort();
    abandon = null;
    const statement = run.variables?.sql ?? "";
    const after = Math.max(0, Date.now() - startedAt());
    run.reset();
    setOutcome({ kind: "cancelled", sql: statement, after });
  };

  const readSelection = () => {
    if (editor === undefined || document.activeElement !== editor) return;
    setSelecting(editor.selectionStart !== editor.selectionEnd);
  };

  onSettled(() => {
    const linked = search().q;
    if (linked !== undefined) {
      setSql(linked);
      start(linked, 0);
    }
    document.addEventListener("selectionchange", readSelection);
    return () => {
      document.removeEventListener("selectionchange", readSelection);
      abandon?.abort();
    };
  });

  const insert = (name: string) => {
    const field = editor;
    if (field === undefined) return;
    field.setRangeText(
      nameInSql(name),
      field.selectionStart,
      field.selectionEnd,
      "end",
    );
    edit(field.value);
    field.focus();
  };

  const showAt = (failed: Extract<Outcome, { kind: "failed" }>) => {
    const { offset } = failed;
    if (
      offset < 0 ||
      sql().slice(offset, offset + failed.sql.length) !== failed.sql
    ) {
      return null;
    }
    return (position: number) => {
      const field = editor;
      if (field === undefined) return;
      const at = offset + Math.min(position - 1, failed.sql.length);
      field.focus();
      field.setSelectionRange(at, at);
    };
  };

  const choose = (text: string) => {
    edit(text);
    editor?.focus();
  };

  const seconds = () =>
    run.isPending ? Math.max(0, Math.floor((now() - startedAt()) / 1000)) : 0;
  const lines = () => sql().split("\n").length;
  const answered = () => {
    const shown = outcome();
    return shown?.kind === "answered" ? shown : undefined;
  };
  const failed = () => {
    const shown = outcome();
    return shown?.kind === "failed" ? shown : undefined;
  };
  const cancelled = () => {
    const shown = outcome();
    return shown?.kind === "cancelled" ? shown : undefined;
  };

  return (
    <Page class="@container">
      <PageHeader>
        <div>
          <PageTitle>SQL</PageTitle>
          <PageDescription>
            Read-only ClickHouse SQL over the request log.
          </PageDescription>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <SchemaToggle>
            <Button
              variant="outline"
              size="sm"
              aria-expanded={schemaOpen() ? "true" : "false"}
              aria-controls="sql-schema"
              onClick={() => setSchemaOpen(!schemaOpen())}
            >
              <Table2 aria-hidden="true" />
              Schema
            </Button>
          </SchemaToggle>
          <Menu label="Examples" icon={<BookOpen aria-hidden="true" />}>
            <For each={examples}>
              {(example) => (
                <MenuItem
                  title={example.title}
                  detail={example.detail}
                  onClick={() => choose(example.sql)}
                />
              )}
            </For>
          </Menu>
          <Menu label="History" icon={<History aria-hidden="true" />}>
            <MenuGroup label="This browser's last runs, kept here only">
              <For
                each={runs()}
                fallback={
                  <MenuNote>Nothing has been run in this browser yet</MenuNote>
                }
              >
                {(each) => (
                  <MenuItem
                    code
                    title={each.sql.replaceAll(/\s+/g, " ")}
                    detail={runDetail(each, now())}
                    onClick={() => choose(each.sql)}
                  />
                )}
              </For>
            </MenuGroup>
          </Menu>
        </div>
      </PageHeader>

      <SchemaLayout>
        <Schema open={schemaOpen()} onInsert={insert} />
        <div class="flex min-w-0 flex-col gap-4">
          <CodeEditorPanel>
            <CodeEditor
              ref={(element) => {
                editor = element;
              }}
              aria-label="SQL"
              value={sql()}
              pieces={pieces()}
              onValueChange={edit}
              onRun={runEditor}
              onSelect={readSelection}
            />
            <CodeEditorBar>
              <Show
                when={run.isPending}
                fallback={
                  <Button size="sm" onClick={runEditor}>
                    <Play aria-hidden="true" />
                    {selecting() ? "Run selection" : "Run"}{" "}
                    <Kbd>{shortcut}</Kbd>
                  </Button>
                }
              >
                <Button size="sm" disabled>
                  <LoaderCircle
                    aria-hidden="true"
                    // oxlint-disable-next-line shadcn/no-restyle -- the run's spinner turns as lucide's did; icons.tsx has no turning variant yet
                    class="motion-safe:animate-spin"
                  />
                  Running… {seconds()}s
                </Button>
                <Button variant="outline" size="sm" onClick={cancel}>
                  Cancel
                </Button>
              </Show>
              <CodeEditorStatus>{plural(lines(), "line")}</CodeEditorStatus>
            </CodeEditorBar>
          </CodeEditorPanel>
          <div aria-live="polite" class="sr-only">
            {run.isPending ? "Running the query" : ""}
          </div>
          <Switch>
            <Match when={outcome() === null && !run.isPending}>
              <DataGridPanel>
                <DataGridMessage>
                  <p>Run the query to see its rows here.</p>
                </DataGridMessage>
              </DataGridPanel>
            </Match>
            <Match when={answered()}>
              {(shown) => (
                <Show when={shown().sql} keyed>
                  <Answer
                    answer={shown().answer}
                    stale={run.isPending && shown().run !== asked()}
                  />
                </Show>
              )}
            </Match>
            <Match when={failed()}>
              {(shown) => (
                <RunFailure
                  error={shown().error}
                  sql={shown().sql}
                  onShow={showAt(shown())}
                  onRetry={() => start(shown().sql, shown().offset)}
                />
              )}
            </Match>
            <Match when={cancelled()}>
              {(shown) => (
                <DataGridPanel>
                  <DataGridMessage>
                    <p>
                      The run was cancelled after {elapsedOf(shown().after)}.
                      Its answer, should the hub send one, is not shown.
                    </p>
                  </DataGridMessage>
                </DataGridPanel>
              )}
            </Match>
          </Switch>
        </div>
      </SchemaLayout>
    </Page>
  );
}
