import { expect, layer } from "@effect/vitest";
import { Effect, Layer, Option } from "effect";
import { Environment } from "#02-application/interfaces/environment.ts";
import { Files } from "#02-application/interfaces/files.ts";
import * as FindCommand from "#02-application/queries/find-command.query.ts";
import * as LocateShellFiles from "#02-application/queries/locate-shell-files.query.ts";
import * as ReadConfiguration from "#02-application/queries/read-configuration.query.ts";
import type { Paths } from "#03-domain/paths.ts";
import * as MachinePaths from "#03-domain/paths.ts";
import * as InMemoryFiles from "#05-tests/fakes/in-memory-files.ts";
import * as InMemoryUserPath from "#05-tests/fakes/in-memory-user-path.ts";
import * as InstallShims from "./install-shims.command.ts";
import * as RemoveShims from "./remove-shims.command.ts";

const program = "C:\\Programs\\cota\\cota.exe";
const realClaude = "C:\\bin\\claude.exe";
const variables = {
  APPDATA: "C:\\Users\\me\\AppData\\Roaming",
  LOCALAPPDATA: "C:\\Users\\me\\AppData\\Local",
  USERPROFILE: "C:\\Users\\me",
};

const file = (text: string) => ({ kind: "file", text, mode: 0o755 }) as const;
const directory = { kind: "directory", mode: 0o755 } as const;

const windows = () =>
  Layer.mergeAll(InstallShims.layer, RemoveShims.layer, FindCommand.layer).pipe(
    Layer.provide(
      Layer.mergeAll(LocateShellFiles.layer, ReadConfiguration.layer),
    ),
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryFiles.make([
          ["C:", directory],
          ["C:\\Programs\\cota", directory],
          ["C:\\bin", directory],
          [program, file("cota")],
          [realClaude, file("claude")],
        ]).layer,
        InMemoryUserPath.make().layer,
        Layer.succeed(
          Environment,
          Environment.of({
            system: "win32",
            variables,
            hostName: "studio",
            workingDirectory: "C:\\work",
            program,
          }),
        ),
      ),
    ),
  );

const paths: Effect.Effect<Paths, unknown> = Effect.fromResult(
  MachinePaths.pathsOf("win32", variables),
);

layer(windows())("the shims on Windows", (it) => {
  it.effect(
    "give Claude Code alone an .exe that is cota, found again as a shim and never as the client, and removed with the .cmd",
    () =>
      Effect.gen(function* () {
        const files = yield* Files;
        const install = yield* InstallShims.InstallShims;
        const find = yield* FindCommand.FindCommand;
        const where = yield* paths;
        const claude = `${where.shims}\\claude.exe`;

        yield* install.execute(where);
        expect(yield* files.sameFile(claude, program)).toBe(true);
        expect(yield* files.list(where.shims)).toEqual([
          "claude.cmd",
          "claude.exe",
          "codex.cmd",
          "opencode.cmd",
          "pi.cmd",
        ]);
        expect(yield* install.execute(where)).toEqual([
          "cota: the shims and their PATH line were in place already.",
        ]);
        expect(
          yield* find.execute(
            "claude",
            { PATH: `${where.shims};C:\\bin`, PATHEXT: ".EXE;.CMD" },
            Option.none(),
          ),
        ).toEqual(Option.some(realClaude));

        yield* files.write(program, "a newer cota", 0o755);
        yield* install.execute(where);
        expect(yield* files.read(claude)).toEqual(Option.some("a newer cota"));

        yield* (yield* RemoveShims.RemoveShims).execute(where);
        expect(yield* files.list(where.shims)).toEqual([]);
        expect(yield* files.executable(program)).toBe(true);
      }),
  );
});
