/**
 * Shim chunk: ValueTracker (slider parameter), the np stand-in,
 * and numeric-slot conversion shared by mobjects and the scene.
 */
export const SHIM_CHUNK_TRACKER = String.raw`

class _TrackerAnimate:
    """tracker.animate.set_value(...) has no IR equivalent; play() refuses it."""

    def __init__(self, tracker):
        self.tracker = tracker

    def set_value(self, value):
        return self

    def __getattr__(self, name):
        raise UnsupportedError("ValueTracker.animate." + name,
                               ["the tracker becomes a slider the viewer drags",
                                "animate a mobject property instead, e.g. mob.animate.shift(RIGHT)"])


class ValueTracker(Sym):
    """A slider parameter. Extension kwargs: name/label/min/max/step.

    Bind it where IR has a numeric slot: inside a plot expression
    (axes.plot(lambda x: sin(tracker.get_value() * x))), as
    Circle(radius=tracker), or as a Text/MathTex font_size.
    """

    def __init__(self, value=0.0, name=None, label=None, min=None, max=None, step=None):
        trackers = _STATE["trackers"]
        base = _slug(name, "tracker%d" % (len(trackers) + 1))
        if base == "x":
            base = "tracker_x"
        taken = {t.param_id for t in trackers}
        param_id, suffix = base, 2
        while param_id in taken:
            param_id = "%s-%d" % (base, suffix)
            suffix += 1
        super().__init__(param_id)
        self.param_id = param_id
        self._value = float(value)
        span = abs(self._value) if self._value != 0 else 1.0
        self._min = float(min) if min is not None else self._value - span
        self._max = float(max) if max is not None else self._value + span
        if self._min >= self._max:
            raise ValueError("ValueTracker min must be below max")
        self._value = _clamp(self._value, self._min, self._max)
        self._step = float(step) if step is not None else None
        self._label = label or name or param_id
        trackers.append(self)

    def get_value(self):
        return self

    def set_value(self, value):
        """Sets the slider default (construct-time only; no timeline)."""
        self._value = _clamp(float(value), self._min, self._max)
        return self

    @property
    def animate(self):
        return _TrackerAnimate(self)

    def _parameter(self):
        param = {"id": self.param_id, "label": str(self._label)[:200], "kind": "number",
                 "min": round(self._min, 6), "max": round(self._max, 6),
                 "default": round(self._value, 6)}
        if self._step is not None:
            param["step"] = round(self._step, 6)
        return param


class _Np:
    """Minimal numpy stand-in: enough for plot lambdas, nothing else."""

    pi = PI; e = _math.e
    sin = staticmethod(sin); cos = staticmethod(cos); tan = staticmethod(tan)
    exp = staticmethod(exp); log = staticmethod(log); sqrt = staticmethod(sqrt)
    abs = staticmethod(abs); floor = staticmethod(floor); ceil = staticmethod(ceil)

    def __getattr__(self, name):
        raise UnsupportedError("np." + name,
                               ["np.sin/cos/exp/log/sqrt inside axes.plot lambdas",
                                "plain Python lists and math for numeric work"])


np = _Np()


def _num(value, slot):
    """IR numeric slot: literal, or {param} for a bare ValueTracker."""
    if isinstance(value, ValueTracker):
        return {"param": value.param_id}
    if isinstance(value, Sym):
        if value.const is not None:
            return round(float(value.const), 6)
        raise UnsupportedError("symbolic expression as " + slot,
                               ["a bare ValueTracker binds as a slider there",
                                "expressions belong in axes.plot(lambda x: ...)"])
    return round(float(value), 6)


def _vec(value, what="point"):
    """[x, y, z] of numbers; symbolic components refuse with guidance."""
    if isinstance(value, Mobject):
        value = value.get_center()
    items = list(value)
    if len(items) == 2:
        items.append(0.0)
    if len(items) != 3:
        raise ValueError(what + " must have 2 or 3 components, got %r" % (value,))
    out = []
    for item in items:
        if isinstance(item, Sym) and item.const is None:
            raise UnsupportedError("slider-bound " + what,
                                   ["IR positions are fixed numbers; bind the tracker in a plot expression",
                                    "Circle(radius=tracker) or Text(font_size=tracker)"])
        out.append(round(float(item), 6))
    return out


def always_redraw(func):
    """Evaluate func() once; tracker references inside become slider bindings."""
    mob = func()
    if not isinstance(mob, Mobject):
        raise TypeError("always_redraw must return a mobject, got %r" % (mob,))
    return mob
`;
