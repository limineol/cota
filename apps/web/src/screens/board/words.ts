import type { Activity, Status } from "#shared/domain/board.ts";
import type { TaskChange } from "./queries.ts";

export const statusWord: Record<Status, string> = {
  todo: "To do",
  "in-progress": "In progress",
  done: "Done",
  dropped: "Dropped",
};

export const activityWord: Record<Activity, string> = {
  asked: "Asked you",
  stalled: "Stalled",
  "your-turn": "Your turn",
  working: "Working",
  idle: "Idle",
};

/** Activity counted in a sentence: `2 asked you`, `1 working`. */
export const activityCounted: Record<Activity, string> = {
  asked: "asked you",
  stalled: "stalled",
  "your-turn": "your turn",
  working: "working",
  idle: "idle",
};

const quoted = (text: string) => `“${text}”`;

/** What a change did, as the end of a sentence whose subject is who made it: `ticked “Back off”`. */
export const didOf = (change: TaskChange): string => {
  switch (change.what) {
    case "task":
      if (change.before === null) {
        return change.after?.task === null || change.after === null
          ? "made the task"
          : `made the subtask under #${change.after.task}`;
      }
      if (change.after === null) return "removed it";
      return "changed it";
    case "title":
      return `renamed it ${quoted(change.after)}, from ${quoted(change.before)}`;
    case "notes":
      return change.after === "" ? "cleared the notes" : "rewrote the notes";
    case "rank":
      return "moved it in the order";
    case "status":
      return `set it ${statusWord[change.after].toLowerCase()}, from ${statusWord[change.before].toLowerCase()}`;
    case "todo": {
      const { before, after } = change;
      if (before === null) {
        return after === null
          ? "changed a todo"
          : `added the todo ${quoted(after.text)}`;
      }
      if (after === null) return `removed the todo ${quoted(before.text)}`;
      if (before.text !== after.text) {
        return `rewrote the todo ${quoted(before.text)} as ${quoted(after.text)}`;
      }
      if (before.ticked !== after.ticked) {
        return `${after.ticked ? "ticked" : "unticked"} ${quoted(after.text)}`;
      }
      return `moved the todo ${quoted(after.text)}`;
    }
    case "link": {
      const { before, after } = change;
      if (before === null)
        return after === null ? "changed a link" : `attached ${after.url}`;
      if (after === null) return `took off ${before.url}`;
      return before.url === after.url
        ? `labelled ${after.url} ${quoted(after.label)}`
        : `changed the link ${before.url} to ${after.url}`;
    }
    case "filing": {
      const { before, after, of } = change;
      const place = (number: number) => (number === of ? "it" : `#${number}`);
      if (before === null) return `filed a session under ${place(after ?? of)}`;
      if (after === null) return `took a session off ${place(before)}`;
      return `moved a session from ${place(before)} to ${place(after)}`;
    }
  }
};
