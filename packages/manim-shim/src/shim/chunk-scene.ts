/**
 * Shim chunk: Scene (clock, add/play/wait, IR assembly), the
 * fake `manim` module, and __manimize_run__ — the single entry point
 * a sandbox runner calls. Returns a JSON envelope string:
 * {ok:true, scene} or {ok:false, error:{kind, message, ...}}.
 */
export const SHIM_CHUNK_SCENE = String.raw`

class Scene:
    title = None
    background = "#0f1115"

    def __init__(self, title=None, background=None, **kwargs):
        if kwargs:
            raise UnsupportedError("Scene(%s=...)" % next(iter(kwargs)),
                                   ["Scene(title=..., background=...)"])
        if title is not None:
            self.title = title
        if background is not None:
            self.background = background
        self._clock = 0.0
        self._mobjects = []

    def construct(self):
        raise NotImplementedError("define construct(self) in your Scene subclass")

    def add(self, *mobjects):
        for mob in mobjects:
            for leaf in mob._leaves():
                leaf._register(self)
                leaf._appear(self._clock)
            mob._register(self)
        return self

    def remove(self, *mobjects):
        for mob in mobjects:
            for leaf in mob._leaves():
                if leaf._scene is self:
                    leaf._add_keyframes("opacity", [(self._clock, 0.0, "step")])
        return self

    def clear(self):
        return self.remove(*list(self._mobjects))

    def wait(self, duration=1.0):
        self._clock += float(duration)
        return self

    pause = wait

    def play(self, *animations, run_time=None, **kwargs):
        if kwargs:
            raise UnsupportedError("play(%s=...)" % next(iter(kwargs)), ["play(anim, run_time=seconds)"])
        normalized = []
        for anim in animations:
            if isinstance(anim, _TrackerAnimate):
                raise UnsupportedError(
                    "play(tracker.animate.set_value(...))",
                    ["the tracker becomes a slider the viewer drags",
                     "animate a mobject: mob.animate.shift(RIGHT)"])
            if isinstance(anim, _AnimateBuilder):
                anim = _AnimateAnimation(anim)
            if not isinstance(anim, Animation):
                raise TypeError("play() expects animations, got %r" % (anim,))
            normalized.append(anim)
        duration = max([anim._duration(run_time) for anim in normalized], default=0.0)
        for anim in normalized:
            anim._apply(self, self._clock, anim._duration(run_time))
        self._clock += duration
        return self

    def to_ir(self):
        nodes = [mob._node() for mob in self._mobjects]
        tracks = []
        for mob in self._mobjects:
            for prop, keyframes in mob._tracks.items():
                ordered = sorted(keyframes, key=lambda kf: kf[0])
                deduped = []
                for keyframe in ordered:
                    if deduped and deduped[-1][0] == keyframe[0]:
                        deduped[-1] = keyframe
                    else:
                        deduped.append(keyframe)
                tracks.append({
                    "id": mob._id + "-" + _slug(prop, "track"),
                    "targetId": mob._id, "property": prop,
                    "keyframes": [{"time": round(t, 6), "value": round(v, 6),
                                   **({} if e == "easeInOut" else {"easing": e})}
                                  for t, v, e in deduped]})
        blob = _json.dumps({"nodes": nodes, "tracks": tracks})
        parameters = [tracker._parameter() for tracker in _STATE["trackers"]
                      if ('"param": "' + tracker.param_id + '"') in blob
                      or _re.search(r"\b" + _re.escape(tracker.param_id) + r"\b", blob)]
        title = self.title or _re.sub(r"(?<!^)(?=[A-Z])", " ", type(self).__name__)
        return {"version": 1, "id": _slug(title.lower(), "python-scene"),
                "title": str(title)[:300], "seed": 0, "fps": 60,
                "size": {"width": 1280, "height": 720},
                "background": _color(self.background) or "#0f1115",
                "parameters": parameters,
                "timeline": {"duration": round(max(self._clock, 0.5), 6), "tracks": tracks},
                "nodes": nodes}
`;
