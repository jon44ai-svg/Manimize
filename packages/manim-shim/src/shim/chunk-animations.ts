/**
 * Shim chunk: animations -> timeline tracks. IR tracks animate
 * opacity, transform.position/scale per axis, and circle radius;
 * anything else (rotation, colour, path following) refuses loudly.
 */
export const SHIM_CHUNK_ANIMATIONS = String.raw`

_RATE_FUNCS = {"linear": "linear", "smooth": "easeInOut", "double_smooth": "easeInOut",
               "rush_into": "easeIn", "rush_from": "easeOut", "slow_into": "easeOut",
               "there_and_back": "easeInOut", "wiggle": "easeInOut"}


def _easing(rate_func):
    if rate_func is None:
        return "easeInOut"
    name = rate_func if isinstance(rate_func, str) else getattr(rate_func, "__name__", "")
    if name in _RATE_FUNCS:
        return _RATE_FUNCS[name]
    raise UnsupportedError("rate_func %r" % (name,),
                           ["linear, smooth, rush_into, rush_from, slow_into"])


def _opacity_track(leaf, start, end, from_value, to_value, easing):
    leaf._add_keyframes("opacity", [(start, from_value, easing), (end, to_value, easing)])


def _position_track(leaf, start, end, from_pos, to_pos, easing):
    for axis, name in enumerate("xyz"):
        if from_pos[axis] != to_pos[axis]:
            leaf._add_keyframes("transform.position." + name,
                                [(start, from_pos[axis], easing), (end, to_pos[axis], easing)])


def _scale_track(leaf, start, end, from_scale, to_scale, easing):
    for axis, name in enumerate("xyz"):
        if from_scale[axis] != to_scale[axis]:
            leaf._add_keyframes("transform.scale." + name,
                                [(start, from_scale[axis], easing), (end, to_scale[axis], easing)])


class Animation:
    def __init__(self, mob=None, run_time=1.0, rate_func=None, lag_ratio=0.0, **kwargs):
        self.mob = mob
        self.run_time = float(run_time)
        self.easing = _easing(rate_func)
        self.lag_ratio = float(lag_ratio)

    def _duration(self, override=None):
        return float(override) if override is not None else self.run_time

    def _apply(self, scene, start, duration):
        for leaf in self.mob._leaves():
            leaf._register(scene)
            self._apply_leaf(leaf, scene, start, start + duration)

    def _apply_leaf(self, leaf, scene, start, end):
        raise NotImplementedError


class Create(Animation):
    """Partial: fade + slight grow; IR has no draw-on stroke reveal."""

    def _apply_leaf(self, leaf, scene, start, end):
        _opacity_track(leaf, start, end, 0.0, leaf._opacity, self.easing)
        node_scale = leaf._transform()["scale"]
        _scale_track(leaf, start, end, [v * 0.85 for v in node_scale], node_scale, self.easing)


ShowCreation = Create
DrawBorderThenFill = Create
Write = Create
Unwrite = None  # replaced below (needs FadeOut)


class FadeIn(Animation):
    def __init__(self, mob, shift=None, **kwargs):
        super().__init__(mob, **kwargs)
        self._shift = _vec(shift, "FadeIn shift") if shift is not None else None

    def _apply_leaf(self, leaf, scene, start, end):
        _opacity_track(leaf, start, end, 0.0, leaf._opacity, self.easing)
        if self._shift is not None:
            node_pos = leaf._transform()["position"]
            from_pos = [node_pos[i] + self._shift[i] for i in range(3)]
            _position_track(leaf, start, end, from_pos, node_pos, self.easing)


class FadeOut(Animation):
    def __init__(self, mob, shift=None, **kwargs):
        super().__init__(mob, **kwargs)
        self._shift = _vec(shift, "FadeOut shift") if shift is not None else None

    def _apply_leaf(self, leaf, scene, start, end):
        if "opacity" not in leaf._tracks and start > 0:
            leaf._appear(start)
        _opacity_track(leaf, start, end, leaf._opacity, 0.0, self.easing)
        if self._shift is not None:
            node_pos = leaf._transform()["position"]
            to_node = [node_pos[i] + self._shift[i] for i in range(3)]
            _position_track(leaf, start, end, node_pos, to_node, self.easing)
            leaf._pos = [leaf._pos[i] + self._shift[i] for i in range(3)]


Uncreate = FadeOut
Unwrite = FadeOut


class GrowFromCenter(Create):
    def _apply_leaf(self, leaf, scene, start, end):
        _opacity_track(leaf, start, end, 0.0, leaf._opacity, self.easing)
        node_scale = leaf._transform()["scale"]
        _scale_track(leaf, start, end, [v * 0.01 for v in node_scale], node_scale, self.easing)


class Indicate(Animation):
    """Partial: scale pulse; the colour flash is not tracked."""

    def _apply_leaf(self, leaf, scene, start, end):
        leaf._appear(start)
        base_scale = leaf._transform()["scale"]
        mid = (start + end) / 2
        for axis, name in enumerate("xyz"):
            leaf._add_keyframes("transform.scale." + name,
                                [(start, base_scale[axis], self.easing),
                                 (mid, base_scale[axis] * 1.2, self.easing),
                                 (end, base_scale[axis], self.easing)])
`;
