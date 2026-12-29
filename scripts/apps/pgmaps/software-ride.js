// The software path shares the CPU with pointer events and sheet animations.
// Submit at most one GPU frame at a time. Each draw reads the current Three.js
// scene, so a queued request always uses the latest camera, including in photo
// mode. Simulation and input updates keep their original timing.
export function softwareRide(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  if (!/swiftshader|llvmpipe|softpipe|software rasterizer/i.test(String(name))) return null;

  let fence = null;
  let frame = null;
  let readyAt = 0;
  let disposed = false;
  const busy = () => {
    if (!fence) return false;
    const status = gl.clientWaitSync(fence, 0, 0);
    if (status === gl.TIMEOUT_EXPIRED) return true;
    gl.deleteSync(fence);
    fence = null;
    return false;
  };
  const draw = (render) => {
    if (disposed || frame !== null || gl.isContextLost()) return;
    const start = performance.now();
    if (start < readyAt || busy()) {
      frame = requestAnimationFrame(() => {
        frame = null;
        draw(render);
      });
      return;
    }
    render();
    const end = performance.now();
    // Leave some time for layout and input if even issuing the draw calls
    // took several refresh intervals. The fence itself never blocks.
    if (end - start > 80) readyAt = end + Math.min(1500, (end - start) / 2);
    if (gl.fenceSync) {
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }
  };
  return {
    draw,
    dispose() {
      disposed = true;
      if (frame !== null) cancelAnimationFrame(frame);
      if (fence) gl.deleteSync(fence);
      fence = frame = null;
    },
  };
}
