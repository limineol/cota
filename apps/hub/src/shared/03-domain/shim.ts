/** The words that mark a file as one of `cota`'s shims, in its second line (`docs/specs/cli/spec.md`, Shims). */
export const shimMarker = "cota: this shim launches its client through cota";

/** How much of the start of a file is read to tell one of `cota`'s shims. */
export const shimHeadBytes = 512;

/** The file that carries a command's marker: on Windows a shim's `<client>.exe` is `cota` itself, and the `<client>.cmd` beside it says so. */
export const markedFileOf = (path: string): string =>
  path.replace(/\.exe$/i, ".cmd");

/** Whether the start of a file says it is one of `cota`'s shims, which a client's real command never is. */
export const isShim = (head: string): boolean => head.includes(shimMarker);
