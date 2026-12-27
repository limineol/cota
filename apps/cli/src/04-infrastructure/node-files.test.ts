import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, layer } from "@effect/vitest";
import { Effect, Option } from "effect";
import { Files } from "#02-application/interfaces/files.ts";
import * as NodeFiles from "./node-files.ts";

const directory = Effect.acquireRelease(
  Effect.sync(() => mkdtempSync(join(tmpdir(), "cota-files-"))),
  (path) => Effect.sync(() => rmSync(path, { recursive: true })),
);

layer(NodeFiles.layer)("the machine's files", (it) => {
  it.effect("link gives a file another name, in place of what it named", () =>
    Effect.gen(function* () {
      const files = yield* Files;
      const root = yield* directory;
      const [cota, claude] = [join(root, "cota"), join(root, "claude")];
      writeFileSync(cota, "cota");
      expect(yield* files.sameFile(claude, cota)).toBe(false);
      writeFileSync(claude, "cota");
      expect(yield* files.sameFile(claude, cota)).toBe(false);
      yield* files.link(claude, cota);
      expect(yield* files.sameFile(claude, cota)).toBe(true);
      yield* files.remove(claude);
      expect(yield* files.read(cota)).toEqual(Option.some("cota"));
    }),
  );

  it.effect("link keeps what a name had when the file cannot be linked", () =>
    Effect.gen(function* () {
      const files = yield* Files;
      const root = yield* directory;
      const claude = join(root, "claude");
      writeFileSync(claude, "the shim before");
      yield* Effect.flip(files.link(claude, join(root, "gone")));
      expect(yield* files.read(claude)).toEqual(Option.some("the shim before"));
      expect(yield* files.list(root)).toEqual(["claude"]);
    }),
  );
});
