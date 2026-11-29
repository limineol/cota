import { ofRemote } from "@cota/hub/project";
import { Option } from "effect";

/** The longest project, in code points. */
export const longestProject = 200;

/** The url of the `origin` remote in a repository's own configuration file (`.git/config`), when it names one. */
export const originOfConfig = (text: string): Option.Option<string> => {
  let inOrigin = false;
  for (const line of text.split(/\r?\n/)) {
    const section = line.match(/^\s*\[([^\]]*)\]/);
    if (section !== null) {
      inOrigin = /^\s*remote\s+"origin"\s*$/.test(section[1] ?? "");
      continue;
    }
    const url = inOrigin ? line.match(/^\s*url\s*=\s*(.*?)\s*$/) : null;
    if (url !== null) {
      const value = (url[1] ?? "").replace(/^"(.*)"$/, "$1");
      return value === "" ? Option.none() : Option.some(value);
    }
  }
  return Option.none();
};

/** What a launch knows that names its project. */
export interface Sources {
  /** `COTA_PROJECT`, when it is set. */
  readonly given: string | undefined;
  /** The `origin` remote of the repository holding the working directory, when there is one. */
  readonly remote: Option.Option<string>;
  /** The working directory's name. */
  readonly directory: string;
}

/** A launch's project: `COTA_PROJECT`, else the `origin` remote's, else the working directory's name, cut to 200 code points. */
export const projectOf = ({ given, remote, directory }: Sources): string => {
  const named = given?.trim() ?? "";
  const project =
    named !== ""
      ? named
      : Option.getOrElse(Option.flatMap(remote, ofRemote), () => directory);
  return [...project].slice(0, longestProject).join("");
};
