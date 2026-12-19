/**
 * Shim chunk: Transform (crossfade + move), animation groups,
 * the .animate adapter, and refusing stubs for unmappable animations.
 */
export const SHIM_CHUNK_TRANSFORM = String.raw`

class Transform(Animation):
    """Partial: source moves/scales toward target while crossfading.

    True shape morphing is not in the IR; position, scale and opacity
    tracks approximate it. ReplacementTransform is identical here.
    """

    def __init__(self, mob, target, **kwargs):
        super().__init__(mob, **kwargs)
        self.target = target

    def _apply(self, scene, start, duration):
        end = start + duration
        sources, targets = self.mob._leaves(), self.target._leaves()
        for leaf in targets:
            leaf._register(scene)
            _opacity_track(leaf, start, end, 0.0, leaf._opacity, self.easing)
        for index, leaf in enumerate(sources):
            leaf._register(scene)
            if "opacity" not in leaf._tracks and start > 0:
                leaf._appear(start)
            paired = targets[index] if index < len(targets) else self.target
            paired._register(scene)
            _position_track(leaf, start, end, leaf._transform()["position"],
                            paired._transform()["position"], self.easing)
            _scale_track(leaf, start, end, leaf._transform()["scale"],
                         paired._transform()["scale"], self.easing)
            _opacity_track(leaf, start, end, leaf._opacity, 0.0, self.easing)
            leaf._pos = paired.get_center()


ReplacementTransform = Transform
FadeTransform = Transform


class _AnimationGroup(Animation):
    _mode = "parallel"

    def __init__(self, *animations, lag_ratio=0.05, **kwargs):
        super().__init__(None, lag_ratio=lag_ratio, **kwargs)
        self.animations = list(animations)

    def _duration(self, override=None):
        durations = [anim._duration(override) for anim in self.animations] or [0.0]
        if self._mode == "sequential":
            return sum(durations)
        if self._mode == "lagged":
            return max(durations) + self.lag_ratio * max(durations) * max(0, len(durations) - 1)
        return max(durations)

    def _apply(self, scene, start, duration):
        offset = 0.0
        for anim in self.animations:
            anim_duration = anim._duration()
            if self._mode == "lagged":
                anim._apply(scene, start + offset, anim_duration)
                offset += self.lag_ratio * anim_duration
            elif self._mode == "sequential":
                anim._apply(scene, start + offset, anim_duration)
                offset += anim_duration
            else:
                anim._apply(scene, start, anim_duration)


class AnimationGroup(_AnimationGroup):
    _mode = "parallel"


class LaggedStart(_AnimationGroup):
    _mode = "lagged"


class Succession(_AnimationGroup):
    _mode = "sequential"


class Wait(Animation):
    def __init__(self, run_time=1.0, **kwargs):
        super().__init__(None, run_time=run_time, **kwargs)

    def _apply(self, scene, start, duration):
        pass


class _AnimateAnimation(Animation):
    """Adapter: mob.animate ops become position/scale/opacity tracks."""

    def __init__(self, builder):
        super().__init__(builder.mob)
        self.builder = builder

    def _apply_leaf(self, leaf, scene, start, end):
        leaf._appear(start)
        offset = leaf._node_offset()
        pos = leaf._transform()["position"]
        scale, opacity = leaf._transform()["scale"], leaf._opacity
        for name, args, _ in self.builder.ops:
            if name == "shift":
                delta = [0.0, 0.0, 0.0]
                for vector in args:
                    point = _vec(vector, "animate shift")
                    delta = [delta[i] + point[i] for i in range(3)]
                new_pos = [pos[i] + delta[i] for i in range(3)]
                _position_track(leaf, start, end, pos, new_pos, self.easing)
                pos = new_pos
            elif name == "move_to":
                target = _vec(args[0], "animate move_to")
                new_pos = [target[i] + offset[i] for i in range(3)]
                _position_track(leaf, start, end, pos, new_pos, self.easing)
                pos = new_pos
            elif name == "scale":
                new_scale = [value * float(args[0]) for value in scale]
                _scale_track(leaf, start, end, scale, new_scale, self.easing)
                scale = new_scale
            elif name == "set_opacity":
                _opacity_track(leaf, start, end, opacity, float(args[0]), self.easing)
                opacity = float(args[0])
        leaf._pos = [pos[i] - offset[i] for i in range(3)]
        leaf._opacity = opacity


def _anim_stub(name, *alternatives):
    class Stub(Animation):
        def __init__(self, *args, **kwargs):
            raise UnsupportedError(name, alternatives)
    Stub.__name__ = name
    return Stub


Rotate = _anim_stub("Rotate", "mob.rotate(angle) before add() (static)",
                    "Transform(mob, rotated_copy)")
MoveAlongPath = _anim_stub("MoveAlongPath", "mob.animate.shift(...)/move_to(...)")
ApplyMethod = _anim_stub("ApplyMethod", "mob.animate.shift(...)/scale(...)/set_opacity(...)")
Homotopy = _anim_stub("Homotopy", "Transform(mob, target)")
Flash = _anim_stub("Flash", "Indicate(mob)")
Circumscribe = _anim_stub("Circumscribe", "Create(Rectangle around the mob)")
`;
