import { tasksFromRows, type EvalTask, type EvalTaskRow } from "./evalTypes";

/** Eval tasks 51–100: CS, paper concepts, patches, explain, python shim. */

const CS_ALGORITHMS: readonly EvalTaskRow[] = [
  ["Animate bubble sort bars swapping", "scene", ["sort", "bubble"]],
  ["Show binary search narrowing over an array", "scene", ["binary", "search"]],
  ["Visualize BFS expanding over a grid", "scene", ["bfs", "breadth"]],
  ["Animate quicksort partitioning", "scene", ["quicksort", "partition"]],
  ["Show a binary tree traversal highlighting nodes", "scene", ["tree", "traversal"]],
  ["Visualize Dijkstra shortest path on a graph", "scene", ["dijkstra", "path"]],
  ["Animate stack push and pop operations", "scene", ["stack", "push"]],
  ["Show hash table buckets with collisions", "scene", ["hash", "bucket"]],
  ["Visualize recursion splitting into subproblems", "scene", ["recursion", "recursive"]],
  ["Animate merge sort merging halves", "scene", ["merge", "sort"]],
];

const PAPER_CONCEPTS: readonly EvalTaskRow[] = [
  ["Visualize attention weights in a transformer", "scene", ["attention"]],
  ["Show Fourier series approximating a square wave", "scene", ["fourier"]],
  ["Animate gradient flow through a neural network layer", "scene", ["gradient", "network"]],
  ["Visualize diffusion noising then denoising an image grid", "scene", ["diffusion", "noise"]],
  [
    "Show positional encoding sine waves at different frequencies",
    "scene",
    ["positional", "encoding"],
  ],
  ["Animate convolution kernel sliding over a grid", "scene", ["convolution", "kernel"]],
  ["Visualize softmax turning scores into probabilities", "scene", ["softmax"]],
  ["Show learning rate schedule decaying over steps", "scene", ["learning", "rate", "decay"]],
  ["Animate k-means clusters converging", "scene", ["k-means", "cluster"]],
  ["Visualize PCA projecting points onto first component", "scene", ["pca", "component"]],
];

const PATCH_EDITS: readonly EvalTaskRow[] = [
  ["Make the background dark blue", "patch", ["background", "blue"]],
  ["Make the title bigger", "patch", ["title", "size", "font"]],
  ["Change the curve color to red", "patch", ["red", "color"]],
  ["Add a slider for speed", "patch", ["slider", "speed", "parameter"]],
  ["Slow the animation down by half", "patch", ["duration", "speed"]],
  ["Move the axes to the center", "patch", ["axes", "center"]],
  ["Rename the title to Wave Motion", "patch", ["wave", "title"]],
  ["Make the line thicker", "patch", ["stroke", "width", "thick"]],
  ["Add grid lines", "patch", ["grid"]],
  ["Remove the text label", "patch", ["remove", "label", "text"]],
];

const EXPLAIN: readonly EvalTaskRow[] = [
  ["Explain what a derivative means", "explain", ["derivative", "rate"]],
  ["Explain why pendulum period depends on length", "explain", ["pendulum", "period"]],
  ["Explain Bayes theorem in plain words", "explain", ["bayes", "prior"]],
  ["Explain what an eigenvector is", "explain", ["eigen"]],
  ["Explain big-O notation", "explain", ["big-o", "growth", "complexity"]],
  ["Explain why dividing by zero is undefined", "explain", ["zero", "undefined"]],
  ["Explain entropy intuitively", "explain", ["entropy", "disorder"]],
  ["Explain the difference between speed and velocity", "explain", ["velocity", "speed"]],
  ["Explain what a limit is", "explain", ["limit", "approach"]],
  ["Explain how attention works in transformers", "explain", ["attention"]],
];

const PYTHON_SHIM: readonly EvalTaskRow[] = [
  ["Use Python to compute and plot prime gaps", "python", ["prime"]],
  ["Use Python to simulate coin flips and chart counts", "python", ["coin", "flip"]],
  ["Use Python to draw a Sierpinski triangle", "python", ["sierpinski", "triangle"]],
  ["Use Python to integrate sin numerically and show steps", "python", ["sin", "integr"]],
  ["Use Python to generate a Mandelbrot set image data", "python", ["mandelbrot"]],
  ["Use Python to sort random bars and animate swaps", "python", ["sort"]],
  ["Use Python to compute Fibonacci ratios converging to phi", "python", ["fibonacci", "phi"]],
  ["Use Python to simulate a random walk in 2D", "python", ["random", "walk"]],
  ["Use Python to fit a line to noisy points", "python", ["fit", "line"]],
  ["Use Python to draw a Koch snowflake", "python", ["koch", "snowflake"]],
];

export const EVAL_TASKS_B: readonly EvalTask[] = [
  ...tasksFromRows("cs-algorithms", CS_ALGORITHMS),
  ...tasksFromRows("paper-concepts", PAPER_CONCEPTS),
  ...tasksFromRows("patch-edits", PATCH_EDITS),
  ...tasksFromRows("explain", EXPLAIN),
  ...tasksFromRows("python-shim", PYTHON_SHIM),
];
