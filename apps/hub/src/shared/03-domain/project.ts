import { Option } from "effect";

const schemeForm = /^(https?|ssh|git):\/\/([^/]*)(\/.*)?$/i;

/** `[<user>@]<host>:<path>`, where neither the user nor the host holds a `/`; a single letter before the colon is a Windows drive. */
const shortForm = /^(?:[^@/]+@)?(\[[^\]/]+\]|[^@/:[\]]{2,}):(.*)$/;

const projectOfPath = (path: string): Option.Option<string> => {
  const project = path
    .replace(/^[/~]+/, "")
    .replace(/\/+$/, "")
    .replace(/\.git$/i, "")
    .toLowerCase();
  return project === "" ? Option.none() : Option.some(project);
};

/**
 * The project of a git remote: its path after the host, without a leading
 * `/` or `~`, a trailing `/` and then `.git`, lowercased. A remote's user
 * information, which can hold a token, is never part of it. A remote that is
 * a local path, a `file://` address or has no path gives none.
 */
export const ofRemote = (remote: string): Option.Option<string> => {
  const written = remote.trim();
  const url = written.match(schemeForm);
  if (url !== null) return projectOfPath(url[3] ?? "");
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(written)) return Option.none();
  const short = written.match(shortForm);
  return short === null ? Option.none() : projectOfPath(short[2] ?? "");
};
