# Optimization — reproduction + speed

Why Manim slow: see RESEARCH.md (Cairo CPU repaint/frame, Python per-object loop, serial encode, TeX subprocesses, coarse cache).

Fixes by design:
1. **Templates/classes**: closed typed vocabulary (Pendulum, VectorField, FunctionPlot, Orbit, SortingBars…), params not code; shared geometry/TeX assets; golden-frame tests. (Wrapping same mobjects ≠ faster — templates must cut object count/share assets.)
2. **JSON IR**: canonical, content-hash identity; segment/frame parallelization; exact reproduction = IR + renderer version + fps/res + fonts/assets + seed pinned in artifact manifest.
3. **Multi-level cache**: TeX/KaTeX→SVG, tessellation, static layers, segments, frames — keyed content+style+res+renderer version.
4. **Incremental/dirty rendering**: dependency graph object→time-range; checkpoints at segment boundaries; slider change re-renders only affected layer/frames; static layer compositing; dirty-rect/tiles.
5. **GPU**: retained buffers, instancing, shader Bézier fill/stroke, delta uploads; WebGL2 baseline, WebGPU enhancement; CPU golden path for pixel-reproducibility (cross-GPU not bit-identical → tolerance tests).
6. **Encode**: parallel segment encode, HW encoder for preview, libx264 CRF final; skip encode for static/wait (hold frame).
7. **Math**: KaTeX→SVG cached by string hash; real TeX only optional sidecar.
Benchmarks to run: same scene ManimCE/ManimGL/IR-prototype (1080p30, time-to-first-frame, full render, slider-change latency); target: preview 60fps, slider <16ms, export ≥2× realtime.
