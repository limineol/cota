import { HttpApiError } from "effect/http-api";

export class NoSuchTaskProblem extends HttpApiError.Problem<NoSuchTaskProblem>()(
  "NoSuchTaskProblem",
  {
    type: "urn:cota:no-such-task",
    status: 404,
    title: "There is no such task or subtask.",
  },
) {}

export class NoSuchTodoProblem extends HttpApiError.Problem<NoSuchTodoProblem>()(
  "NoSuchTodoProblem",
  {
    type: "urn:cota:no-such-todo",
    status: 404,
    title: "There is no such todo.",
  },
) {}

export class NoSuchTaskLinkProblem extends HttpApiError.Problem<NoSuchTaskLinkProblem>()(
  "NoSuchTaskLinkProblem",
  {
    type: "urn:cota:no-such-task-link",
    status: 404,
    title: "There is no such task link.",
  },
) {}

export class NoSuchFilingProblem extends HttpApiError.Problem<NoSuchFilingProblem>()(
  "NoSuchFilingProblem",
  {
    type: "urn:cota:no-such-filing",
    status: 404,
    title: "The session is filed under no task or subtask.",
  },
) {}

export class SessionFiledElsewhereProblem extends HttpApiError.Problem<SessionFiledElsewhereProblem>()(
  "SessionFiledElsewhereProblem",
  {
    type: "urn:cota:session-filed-elsewhere",
    status: 409,
    title: "The session is filed under another task or subtask.",
  },
) {}

export class SubtaskOfSubtaskProblem extends HttpApiError.Problem<SubtaskOfSubtaskProblem>()(
  "SubtaskOfSubtaskProblem",
  {
    type: "urn:cota:subtask-of-subtask",
    status: 400,
    title: "A subtask has no subtasks.",
  },
) {}

export class NotASiblingProblem extends HttpApiError.Problem<NotASiblingProblem>()(
  "NotASiblingProblem",
  {
    type: "urn:cota:not-a-sibling",
    status: 400,
    title: "A place names another of the same list to come after.",
  },
) {}
