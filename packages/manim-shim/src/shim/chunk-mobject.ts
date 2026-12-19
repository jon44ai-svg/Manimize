/**
 * Shim chunk: Mobject base — style, positioning, timeline track
 * recording, and the .animate builder. Node conversion lives here;
 * concrete shapes in chunk-shapes.ts, axes/plots in chunk-axes.ts.
 */
export const SHIM_CHUNK_MOBJECT = String.raw`

_COSMETIC_KWARGS = {"joint_type", "sheen_factor", "sheen_direction", "background_stroke_width",
                    "background_stroke_color", "background_stroke_opacity", "close_new_points",
                    "pre_function_handle_to_anchor_scale_factor", "make_smooth_after_applying_functions"}
_UNSUPPORTED_METHODS = {
    "add_updater": ["always_redraw(lambda: ...) with a ValueTracker"],
    "become": ["Transform(mob, target) inside play()"],
    "apply_function": ["axes.plot(lambda x: ...) for function graphs"],
    "set_points": ["Line/Polygon with explicit points"],
    "save_state": ["mob.copy()"],
    "restore": ["Transform(mob, saved_copy)"],
}


class _AnimateBuilder:
    """mob.animate.shift(...).scale(...) recorded for Scene.play()."""

    def __init__(self, mob):
        self.mob = mob
        self.ops = []

    def shift(self, *vectors):
        self.ops.append(("shift", vectors, {}))
        return self

    def move_to(self, point):
        self.ops.append(("move_to", (point,), {}))
        return self

    def scale(self, factor):
        self.ops.append(("scale", (factor,), {}))
        return self

    def set_opacity(self, opacity):
        self.ops.append(("set_opacity", (opacity,), {}))
        return self

    def set_color(self, color):
        raise UnsupportedError("animate.set_color",
                               ["Transform(mob, mob.copy().set_color(...)) crossfades colour"])

    def rotate(self, angle, **kwargs):
        raise UnsupportedError("animate.rotate",
                               ["mob.rotate(angle) before add() for a static rotation",
                                "Transform(mob, rotated_copy)"])

    def __getattr__(self, name):
        raise UnsupportedError("animate." + name,
                               ["animate.shift/move_to/scale/set_opacity"])


class Mobject:
    _kind = "group"

    def __init__(self, color=None, fill_color=None, stroke_color=None, fill_opacity=None,
                 stroke_opacity=None, stroke_width=None, opacity=None, name=None, **kwargs):
        for key in kwargs:
            if key not in _COSMETIC_KWARGS:
                raise UnsupportedError("%s(%s=...)" % (type(self).__name__, key),
                                       ["see docs/MANIM-SHIM.md for the supported subset"])
        _STATE["mob_counter"] += 1
        self._id = "%s-%d" % (self._kind, _STATE["mob_counter"])
        self.name = name
        self._pos = [0.0, 0.0, 0.0]
        self._scale = [1.0, 1.0, 1.0]
        self._rotation = [0.0, 0.0, 0.0]
        self._stroke = _color(stroke_color if stroke_color is not None else color)
        self._fill = _color(fill_color)
        base_opacity = opacity
        if base_opacity is None:
            base_opacity = fill_opacity if fill_opacity is not None else stroke_opacity
        self._opacity = 1.0 if base_opacity is None else float(base_opacity)
        self._line_width = float(stroke_width) if stroke_width is not None else None
        self._children = []
        self._scene = None
        self._base = None  # (pos, scale, opacity) snapshot at registration
        self._tracks = {}

    # -- structure ------------------------------------------------------
    def _leaves(self):
        if not self._children:
            return [self]
        leaves = []
        for child in self._children:
            leaves.extend(child._leaves())
        return leaves

    def _register(self, scene):
        if self._scene is None:
            self._scene = scene
            self._base = (list(self._pos), list(self._scale), self._opacity)
            scene._mobjects.append(self)
        for child in self._children:
            child._register(scene)

    def copy(self):
        clone = _copy.deepcopy(self)
        _STATE["mob_counter"] += 1
        clone._id = "%s-%d" % (clone._kind, _STATE["mob_counter"])
        for mob in [clone] + clone._all_descendants():
            mob._scene = None
            mob._base = None
            mob._tracks = {}
        return clone

    def _all_descendants(self):
        out = []
        for child in self._children:
            out.append(child)
            out.extend(child._all_descendants())
        return out

    def __getattr__(self, name):
        alternatives = _UNSUPPORTED_METHODS.get(name)
        if alternatives is not None:
            def refuse(*args, **kwargs):
                raise UnsupportedError(type(self).__name__ + "." + name, alternatives)
            return refuse
        raise AttributeError(name)

    # -- timeline recording ---------------------------------------------
    def _add_keyframes(self, prop, keyframes):
        track = self._tracks.setdefault(prop, [])
        track.extend(keyframes)

    def _appear(self, time):
        """Opacity keyframes so the mob is hidden before time."""
        if "opacity" in self._tracks:
            self._add_keyframes("opacity", [(time, self._opacity, "step")])
        elif time > 0:
            self._add_keyframes("opacity", [(0.0, 0.0, "step"), (time, self._opacity, "step")])

    def _step_mutation(self, prop, old, new):
        """Instant change at the scene clock (plain mutation after add)."""
        time = self._scene._clock
        if prop not in self._tracks and time > 0:
            self._add_keyframes(prop, [(0.0, old, "step")])
        self._add_keyframes(prop, [(max(0.0, time - 0.001), old, "step"), (time, new, "step")])

    def _mutated(self):
        return self._scene is not None and self._scene._clock > 0
`;
