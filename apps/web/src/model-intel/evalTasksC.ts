import { tasksFromRows, type EvalTask, type EvalTaskRow } from "./evalTypes";

/**
 * Eval tasks 101-110: multi-diagram artifacts (create + block patch).
 * Patch prompts name the current artifact's blocks inline so the task is
 * self-contained without artifact history in the harness.
 */

const ARTIFACTS: readonly EvalTaskRow[] = [
  [
    "Create an artifact comparing sine and cosine in two diagrams with explanation text between them",
    "artifact",
    ["sine", "cosine"],
  ],
  [
    "Build an artifact that walks through gradient descent in stages: the loss curve diagram, text, then the parameter path diagram",
    "artifact",
    ["gradient", "descent", "loss"],
  ],
  [
    "Make an artifact with a pendulum diagram and a sine wave diagram plus text explaining how they connect",
    "artifact",
    ["pendulum", "sine", "wave"],
  ],
  [
    "Create an artifact showing before and after a matrix transform as two diagrams with a text block between",
    "artifact",
    ["matrix", "transform"],
  ],
  [
    "Build an artifact explaining Bayes theorem with a prior diagram, text, and a posterior diagram",
    "artifact",
    ["bayes", "prior", "posterior"],
  ],
  [
    "The current artifact has blocks intro (text) and diagram-1 (diagram). Add a text block after the diagram explaining the result",
    "artifact-patch",
    ["add-text"],
  ],
  [
    "The current artifact has one diagram block diagram-1. Add another diagram block showing the derivative, with a text block before it",
    "artifact-patch",
    ["add-diagram"],
  ],
  [
    "The current artifact has blocks intro (text) and diagram-1 (diagram). Reorder the blocks so the diagram comes first",
    "artifact-patch",
    ["move-block"],
  ],
  [
    "The current artifact has a text block intro. Edit the intro text block to be shorter and clearer",
    "artifact-patch",
    ["edit-text"],
  ],
  [
    "Set the artifact prompt for the current artifact to: always keep identical axes across diagrams",
    "artifact-patch",
    ["set-artifact-prompt"],
  ],
];

export const EVAL_TASKS_C: readonly EvalTask[] = tasksFromRows("artifacts", ARTIFACTS);
