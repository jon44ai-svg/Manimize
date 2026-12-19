/**
 * Shim chunk: public names, fake manim module, __manimize_run__ entry.
 */
export const SHIM_CHUNK_RUN = String.raw`

__all__ = ["Scene", "Mobject", "VGroup", "Group", "Circle", "Dot", "Ellipse", "Line",
           "DashedLine", "Arrow", "Vector", "Square", "Rectangle", "Polygon", "Triangle",
           "RegularPolygon", "Arc", "ParametricFunction", "Text", "MathTex", "Tex", "Title",
           "DecimalNumber", "Integer", "Axes", "NumberPlane", "FunctionGraph", "Cross",
           "Underline", "ValueTracker", "always_redraw", "Animation", "Create", "ShowCreation",
           "DrawBorderThenFill", "Write", "Unwrite", "FadeIn", "FadeOut", "Uncreate",
           "GrowFromCenter", "Indicate", "Transform", "ReplacementTransform", "FadeTransform",
           "AnimationGroup", "LaggedStart", "Succession", "Wait", "UnsupportedError",
           "sin", "cos", "tan", "asin", "acos", "atan", "exp", "log", "log10", "sqrt",
           "floor", "ceil", "abs", "np", "UP", "DOWN", "LEFT", "RIGHT", "ORIGIN", "UL",
           "UR", "DL", "DR", "PI", "TAU", "DEGREES", "WHITE", "BLACK", "BLUE", "BLUE_B",
           "BLUE_C", "BLUE_D", "GREEN", "GREEN_B", "YELLOW", "GOLD", "RED", "RED_B",
           "PURPLE", "ORANGE", "PINK", "TEAL", "GREY", "GRAY", "GREY_B", "MAROON",
           "Surface", "ThreeDAxes", "Sphere", "Cube", "ImageMobject", "SVGMobject", "Table",
           "Matrix", "Brace", "Annulus", "Sector", "NumberLine", "Code", "Paragraph",
           "MarkupText", "Variable", "BarChart", "ImplicitFunction", "Rotate",
           "MoveAlongPath", "ApplyMethod", "Homotopy", "Flash", "Circumscribe"]


def _install_fake_manim():
    module = _types.ModuleType("manim")
    for name in __all__:
        setattr(module, name, globals()[name])
    module.__all__ = list(__all__)

    def missing(name):
        if name.startswith("__"):
            raise AttributeError(name)
        raise UnsupportedError("manim." + name,
                               ["supported subset: " + ", ".join(__all__[:24]) + ", ...",
                                "see docs/MANIM-SHIM.md"])
    module.__getattr__ = missing
    _sys.modules["manim"] = module
    _sys.modules["manimlib"] = module


def _error_envelope(kind, message, feature=None, alternatives=(), traceback_text=None):
    error = {"kind": kind, "message": message, "feature": feature,
             "alternatives": list(alternatives), "traceback": traceback_text}
    return _json.dumps({"ok": False, "error": error})


def __manimize_run__(code):
    """Exec user code against the shim; return the JSON envelope string."""
    _reset_state()
    _install_fake_manim()
    namespace = {name: globals()[name] for name in __all__}
    namespace["math"] = _math
    namespace["__name__"] = "manim_scene"
    try:
        exec(compile(code, "<manim-scene>", "exec"), namespace)
        instances = [v for v in namespace.values() if isinstance(v, Scene)]
        classes = [v for v in namespace.values()
                   if isinstance(v, type) and issubclass(v, Scene) and v is not Scene]
        if instances:
            scene = instances[-1]
            if not scene._mobjects:
                scene.construct()
        elif classes:
            scene = classes[-1]()
            scene.construct()
        else:
            return _error_envelope(
                "no-scene", "no Scene found: define class MyScene(Scene) with construct(self)",
                alternatives=["class MyScene(Scene): def construct(self): ..."])
        return _json.dumps({"ok": True, "scene": scene.to_ir()})
    except UnsupportedError as error:
        return _error_envelope("unsupported", str(error), error.feature, error.alternatives)
    except NameError as error:
        return _error_envelope(
            "unsupported", "unknown name %r (not in the shim subset)" % (error.name,),
            feature=error.name,
            alternatives=["supported subset: " + ", ".join(__all__[:24]) + ", ...",
                          "see docs/MANIM-SHIM.md"])
    except SyntaxError as error:
        return _error_envelope("syntax", "line %s: %s" % (error.lineno, error.msg))
    except Exception as error:  # user code: report, never propagate
        return _error_envelope("runtime", "%s: %s" % (type(error).__name__, error),
                               traceback_text="".join(_tb.format_exception(error))[-2000:])
`;
