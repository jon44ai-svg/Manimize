import { tasksFromRows, type EvalTask, type EvalTaskRow } from "./evalTypes";

/** Eval tasks 1–50: function plots, calculus, linear algebra, physics, probability. */

const FUNCTION_PLOTS: readonly EvalTaskRow[] = [
  ["Plot sin(x) with an amplitude slider", "scene", ["sin"]],
  ["Plot a parabola y=x^2 with a coefficient slider", "scene", ["x^2", "parabola", "quadratic"]],
  ["Show exp(x) and ln(x) on the same axes", "scene", ["exp", "ln", "log"]],
  ["Plot |x| with a shift slider", "scene", ["abs", "|x|"]],
  ["Animate a sine wave traveling over time", "scene", ["sin", "wave"]],
  ["Plot 1/x showing the asymptote", "scene", ["1/x", "asymptote"]],
  ["Show a Gaussian bell curve with sigma slider", "scene", ["gauss", "exp", "bell"]],
  ["Plot tan(x) over one period", "scene", ["tan"]],
  ["Compare x, x^2 and x^3 growth", "scene", ["x^2", "x^3"]],
  ["Plot a damped oscillation e^-t cos(t)", "scene", ["cos", "damp"]],
];

const CALCULUS: readonly EvalTaskRow[] = [
  ["Visualize derivative as a moving tangent line", "scene", ["tangent", "derivative"]],
  ["Show integral as area under a curve with bounds slider", "scene", ["integral", "area"]],
  ["Animate Riemann sum rectangles refining", "scene", ["riemann", "rectangle", "sum"]],
  ["Show limit of sin(x)/x near zero", "scene", ["sin", "limit"]],
  ["Plot a function and its derivative together", "scene", ["derivative"]],
  ["Visualize Taylor series approximating e^x", "scene", ["taylor", "exp"]],
  ["Show gradient descent on a parabola", "scene", ["gradient", "descent"]],
  ["Animate the chain rule with nested functions", "scene", ["chain"]],
  ["Show arc length accumulating along a curve", "scene", ["arc", "length"]],
  ["Visualize a double integral over a rectangle", "scene", ["integral", "double"]],
];

const LINEAR_ALGEBRA: readonly EvalTaskRow[] = [
  ["Animate a matrix transforming the plane grid", "scene", ["matrix", "transform"]],
  ["Show eigenvectors staying on their line under a matrix", "scene", ["eigen"]],
  ["Visualize two vectors and their sum", "scene", ["vector"]],
  ["Show a rotation matrix rotating a square", "scene", ["rotation", "rotate"]],
  ["Animate projection of a vector onto a line", "scene", ["projection", "project"]],
  ["Show determinant as area scaling of a parallelogram", "scene", ["determinant", "area"]],
  ["Visualize solving a 2x2 linear system as intersecting lines", "scene", ["line", "system"]],
  ["Show a shear transformation", "scene", ["shear"]],
  ["Animate basis vectors changing coordinates", "scene", ["basis"]],
  ["Show dot product as angle between vectors", "scene", ["dot", "angle"]],
];

const PHYSICS: readonly EvalTaskRow[] = [
  ["Animate projectile motion with gravity slider", "scene", ["projectile", "gravity"]],
  ["Show a pendulum with length slider", "scene", ["pendulum"]],
  ["Visualize wave interference from two sources", "scene", ["interference", "wave"]],
  ["Animate a mass on a spring oscillating", "scene", ["spring", "oscill"]],
  ["Show circular motion with velocity vector", "scene", ["circular", "velocity"]],
  ["Visualize refraction bending a light ray", "scene", ["refraction", "ray"]],
  ["Animate falling ball with air resistance", "scene", ["fall", "resistance", "drag"]],
  ["Show electric field lines around a charge", "scene", ["field", "charge"]],
  ["Visualize torque on a lever with force slider", "scene", ["torque", "lever"]],
  ["Animate two colliding balls exchanging momentum", "scene", ["momentum", "collision", "collid"]],
];

const PROBABILITY: readonly EvalTaskRow[] = [
  ["Plot a normal distribution with mean slider", "scene", ["normal", "distribution"]],
  ["Show binomial distribution bars for coin flips", "scene", ["binomial", "coin"]],
  ["Visualize Bayes theorem updating a prior", "scene", ["bayes", "prior"]],
  ["Animate Galton board balls forming a bell curve", "scene", ["galton", "bell"]],
  ["Show uniform vs exponential distributions", "scene", ["uniform", "exponential"]],
  [
    "Visualize law of large numbers coin average converging",
    "scene",
    ["average", "converge", "coin"],
  ],
  ["Plot Poisson distribution with lambda slider", "scene", ["poisson", "lambda"]],
  ["Show two dice sum distribution", "scene", ["dice", "sum"]],
  ["Visualize confidence interval widening with sigma", "scene", ["confidence", "interval"]],
  ["Animate random walk steps", "scene", ["random", "walk"]],
];

export const EVAL_TASKS_A: readonly EvalTask[] = [
  ...tasksFromRows("function-plots", FUNCTION_PLOTS),
  ...tasksFromRows("calculus", CALCULUS),
  ...tasksFromRows("linear-algebra", LINEAR_ALGEBRA),
  ...tasksFromRows("physics", PHYSICS),
  ...tasksFromRows("probability", PROBABILITY),
];
