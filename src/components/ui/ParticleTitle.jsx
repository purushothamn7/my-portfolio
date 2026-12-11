import React, { useEffect, useRef, useState } from "react";

/* ------------------------------------------------------------------ */
/* Maths & Palettes                                                   */
/* ------------------------------------------------------------------ */

const MODES = ["smoke", "vortex", "sand", "burst", "sweep", "absorb"];

const LIGHT = {
  ink: [25, 21, 16],
  page: [253, 253, 251],
  blobs: [
    { rgb: [176, 196, 214], a: 0.55, fx: 0.04, fy: 0.08, fw: 0.62, fh: 0.78 },
    { rgb: [255, 255, 255], a: 0.85, fx: 0.44, fy: 0.22, fw: 0.54, fh: 0.7 },
    { rgb: [226, 208, 196], a: 0.42, fx: 0.3, fy: 0.44, fw: 0.44, fh: 0.56 },
  ],
};

const DARK = {
  ink: [244, 244, 246],
  page: [12, 12, 14],
  blobs: [
    { rgb: [86, 112, 160], a: 0.5, fx: 0.04, fy: 0.08, fw: 0.62, fh: 0.78 },
    { rgb: [140, 130, 190], a: 0.28, fx: 0.44, fy: 0.22, fw: 0.54, fh: 0.7 },
    { rgb: [150, 104, 84], a: 0.34, fx: 0.3, fy: 0.44, fw: 0.44, fh: 0.56 },
  ],
};

function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};
const ease = (t) => {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

function createModeBag(seed) {
  const r = createRng(seed);
  let bag = [];
  let last = null;
  return () => {
    if (!bag.length) {
      bag = MODES.slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag[bag.length - 1] === last) {
        [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      }
    }
    last = bag.pop();
    return last;
  };
}

function blobStrength(b, A, x, y) {
  const bw = b.fw * A.w;
  const bh = b.fh * A.h;
  const cx = A.x + b.fx * A.w + bw / 2;
  const cy = A.y + b.fy * A.h + bh / 2;
  return (
    Math.max(0, 1 - Math.hypot((x - cx) / (bw / 2), (y - cy) / (bh / 2))) *
    b.a
  );
}

function rimMask(A, x, y) {
  const r = Math.hypot(
    (x - (A.x + A.w / 2)) / (A.w / 2),
    (y - (A.y + A.h / 2)) / (A.h / 2)
  );
  return r < 0.55 ? 1 : r >= 1 ? 0 : 1 - (r - 0.55) / 0.45;
}

function glowAt(pal, A, x, y) {
  let [r, g, b] = pal.page;
  let vis = 0;
  const m = rimMask(A, x, y);
  for (const bl of pal.blobs) {
    const s = blobStrength(bl, A, x, y) * m;
    r = mix(r, bl.rgb[0], s);
    g = mix(g, bl.rgb[1], s);
    b = mix(b, bl.rgb[2], s);
    vis = Math.max(vis, s);
  }
  return { c: [r, g, b], s: vis };
}

function sampleFieldPoint(pal, rand, f, A) {
  let best = null;
  for (let k = 0; k < 4; k++) {
    const a = rand() * 6.2832;
    const q = Math.pow(rand(), 0.6);
    const x = f.cx + Math.cos(a) * f.rx * q;
    const y = f.cy + Math.sin(a) * f.ry * q;
    const g = glowAt(pal, A, x, y);
    if (!best || g.s > best.s) best = { x, y, c: g.c, s: g.s };
  }
  return best;
}

function plan(mode, p, W, H) {
  switch (mode) {
    case "smoke":
      return {
        delay: (1 - clamp(p.ny)) * 0.35 + p.r3 * 0.25,
        bend: (p.r1 - 0.5) * 150,
      };
    case "vortex":
      return {
        delay:
          (Math.hypot(p.hx - W / 2, p.hy - H / 2) / Math.max(1, W)) * 0.9 +
          p.r3 * 0.15,
        bend: (p.r2 > 0.5 ? 1 : -1) * (90 + p.r1 * 140),
      };
    case "sand":
      return { delay: p.nx * 0.6 + p.r3 * 0.18, bend: (p.r1 - 0.5) * 60 };
    case "burst":
      return { delay: p.r3 * 0.1, bend: (p.r2 - 0.5) * 26 };
    case "sweep":
      return {
        delay: (1 - p.nx) * 0.6 + p.r3 * 0.18,
        bend: -(60 + p.r1 * 90),
      };
    default:
      return { delay: p.r1 * 0.55, bend: (p.r2 - 0.5) * 100 };
  }
}

function bowAt(ax, ay, bx, by, bend, t, outPt) {
  const e = ease(t);
  const dx = bx - ax;
  const dy = by - ay;
  const L = Math.hypot(dx, dy) || 1;
  const bow = Math.sin(e * Math.PI) * bend;
  outPt[0] = mix(ax, bx, e) + (-dy / L) * bow;
  outPt[1] = mix(ay, by, e) + (dx / L) * bow;
  outPt[2] = e;
}

const rgbStr = (a, b, t) => {
  const c = (i) =>
    Math.max(0, Math.min(255, Math.round(mix(a[i], b[i], t))));
  return `rgb(${c(0)},${c(1)},${c(2)})`;
};

const wrapCanvasLines = (ctx, text, maxW) => {
  const words = text.trim().split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || ctx.measureText(candidate).width <= maxW) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [text];
};

/* ------------------------------------------------------------------ */
/* Scroll-Driven & Interactive Particle Canvas Engine                 */
/* ------------------------------------------------------------------ */

const FONT_STACK = 'Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
const INTRO_DURATION = 1150;

function createScrollParticleEngine(cv, wrap, text, pal, getScrollTarget) {
  const ctx = cv.getContext("2d");
  if (!ctx) return null;
  const textCv = document.createElement("canvas");
  const nextMode = createModeBag((Date.now() & 0xffff) ^ 0x5a5a);

  let W = 0;
  let H = 0;
  let dpr = 1;
  let field = { cx: 0, cy: 0, rx: 0, ry: 0 };
  let box = { x: 0, y: 0, w: 0, h: 0 };
  let parts = [];
  let mode = nextMode();
  let peakReached = false;

  let curProg = 0;
  let targetProg = 0;
  let introActive = false;
  let introStart = 0;
  let then = performance.now();
  let raf = 0;
  let active = true;
  let destroyed = false;

  const reroll = () => {
    const r = createRng((Math.random() * 1e9) | 0);
    for (const p of parts) {
      const q = sampleFieldPoint(pal, r, field, box);
      const pl = plan(mode, p, W, H);
      p.fx = q.x;
      p.fy = q.y;
      p.fc = q.c;
      p.delay = pl.delay;
      p.bend = pl.bend;
    }
  };

  const build = () => {
    W = Math.max(1, cv.clientWidth);
    H = Math.max(1, cv.clientHeight);
    dpr = Math.min(W < 640 ? 1.5 : 2, window.devicePixelRatio || 1);
    cv.width = Math.max(1, Math.round(W * dpr));
    cv.height = Math.max(1, Math.round(H * dpr));
    textCv.width = cv.width;
    textCv.height = cv.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const hostW = Math.max(260, wrap.clientWidth || W);
    const fs =
      hostW >= 780
        ? Math.min(44, Math.max(32, hostW * 0.048))
        : Math.max(24, Math.min(32, hostW * 0.072));
    const maxLineW = Math.min(720, hostW * 0.94);

    box = { x: 0, y: 0, w: W, h: H };
    field = {
      cx: W / 2,
      cy: H / 2,
      rx: Math.min(500, hostW * 0.48),
      ry: Math.min(hostW < 640 ? 68 : 112, H * 0.38),
    };

    const o = textCv.getContext("2d");
    o.setTransform(dpr, 0, 0, dpr, 0, 0);
    o.clearRect(0, 0, W, H);
    o.font = `700 ${fs}px ${FONT_STACK}`;
    o.textAlign = "center";
    o.textBaseline = "middle";
    o.fillStyle = `rgba(${pal.ink.join(",")},0.96)`;

    const lines = wrapCanvasLines(o, text, maxLineW);
    const lineH = fs * 1.24;
    const totalTextH = lines.length * lineH;
    const topCenterY = H / 2 - ((lines.length - 1) * lineH) / 2;

    let maxMeasuredW = 0;
    lines.forEach((line, idx) => {
      const m = o.measureText(line);
      maxMeasuredW = Math.max(maxMeasuredW, m.width);
      const tx = W / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2;
      o.fillText(line, tx, topCenterY + idx * lineH);
    });

    const X0 = Math.max(0, Math.floor((W / 2 - maxMeasuredW / 2 - 12) * dpr));
    const X1 = Math.min(
      cv.width,
      Math.ceil((W / 2 + maxMeasuredW / 2 + 12) * dpr)
    );
    const Y0 = Math.max(0, Math.floor((H / 2 - totalTextH / 2 - fs * 0.5) * dpr));
    const Y1 = Math.min(
      cv.height,
      Math.ceil((H / 2 + totalTextH / 2 + fs * 0.5) * dpr)
    );
    const d = o.getImageData(0, 0, cv.width, cv.height).data;

    const maxPts = W < 640 ? 780 : 2400;
    let cs = Math.max(2, Math.round((W < 640 ? 4.2 : 3) * dpr));
    let pts = [];
    for (;;) {
      pts = [];
      for (let y = Y0; y < Y1; y += cs) {
        for (let x = X0; x < X1; x += cs) {
          const w = Math.min(cs, cv.width - x);
          const h = Math.min(cs, cv.height - y);
          let hit = false;
          for (let yy = y; yy < y + h && !hit; yy++) {
            for (let xx = x; xx < x + w; xx++) {
              if (d[(yy * cv.width + xx) * 4 + 3] > 20) {
                hit = true;
                break;
              }
            }
          }
          if (hit) pts.push([x, y, w, h, 0, 0]);
        }
      }
      if (pts.length <= maxPts) break;
      cs += 1;
    }

    let minX = 1e9;
    let maxX = -1e9;
    const blockTop = H / 2 - totalTextH / 2;
    for (const p of pts) {
      p[4] = (p[0] + p[2] / 2) / dpr;
      p[5] = (p[1] + p[3] / 2) / dpr;
      if (p[4] < minX) minX = p[4];
      if (p[4] > maxX) maxX = p[4];
    }

    const r = createRng(7);
    parts = pts.map((p) => {
      const u = r();
      const size =
        u < 0.62 ? 0.9 + r() * 0.8 : u < 0.9 ? 1.8 + r() * 1.4 : 3.4 + r() * 3.2;
      return {
        rx: p[0],
        ry: p[1],
        rw: p[2],
        rh: p[3],
        hx: p[4],
        hy: p[5],
        nx: (p[4] - minX) / Math.max(1, maxX - minX),
        ny: clamp((p[5] - blockTop) / Math.max(1, totalTextH)),
        r1: r(),
        r2: r(),
        r3: r(),
        size,
        fx: 0,
        fy: 0,
        fc: [0, 0, 0],
        delay: 0,
        lt: 0,
        bend: 0,
        pa: 0,
      };
    });

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    reroll();
  };

  const drawRealText = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.globalAlpha = 1;
    ctx.drawImage(textCv, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const renderState = (prog, out) => {
    if (prog <= 0.001 && out) {
      drawRealText();
      return;
    }
    if (prog >= 0.999 && !out) {
      drawRealText();
      return;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);

    for (const p of parts) {
      const lt = clamp((prog - p.delay * 0.42) / 0.58);
      p.lt = lt;
      p.pa = out ? 1 - smooth(lt / 0.22) : smooth((lt - 0.78) / 0.22);
      if (p.pa <= 0.002) continue;
      ctx.globalAlpha = p.pa;
      ctx.drawImage(textCv, p.rx, p.ry, p.rw, p.rh, p.rx, p.ry, p.rw, p.rh);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const q = [0, 0, 0];
    for (const p of parts) {
      const lt = p.lt;
      if (lt <= 0 || lt >= 1) continue;
      if (out) {
        bowAt(p.hx, p.hy, p.fx, p.fy, p.bend, lt, q);
      } else {
        bowAt(p.fx, p.fy, p.hx, p.hy, -p.bend, lt, q);
      }
      const e = out ? q[2] : 1 - q[2];
      let alpha = 0.22 + 0.78 * (1 - smooth((e - 0.5) / 0.5));
      alpha *= out
        ? 1 - smooth((lt - 0.86) / 0.14)
        : smooth(lt / 0.15) * (1 - p.pa);
      if (alpha <= 0.004) continue;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.fillStyle = rgbStr(pal.ink, p.fc, smooth(e * 0.78) * 0.72);
      ctx.beginPath();
      ctx.arc(q[0], q[1], (p.size * mix(1, 1.75, smooth(e))) / 2, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };

  const frame = (now) => {
    raf = 0;
    if (destroyed || !active) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - then) / 1000));
    then = now;

    targetProg = clamp(getScrollTarget());
    // If user scrolls immediately, yield cleanly from gather intro straight into scroll dissolve
    if (introActive && targetProg > 0.02) {
      introActive = false;
    }

    if (introActive) {
      const introProg = clamp((now - introStart) / INTRO_DURATION);
      renderState(introProg, false);
      if (introProg >= 1) {
        introActive = false;
        drawRealText();
      } else {
        raf = requestAnimationFrame(frame);
      }
      return;
    }

    curProg += (targetProg - curProg) * (1 - Math.exp(-dt * (W < 640 ? 15 : 11)));
    if (Math.abs(targetProg - curProg) < 0.0008) {
      curProg = targetProg;
    }

    if (curProg > 0.18) {
      peakReached = true;
    } else if (peakReached && curProg < 0.015 && targetProg < 0.015) {
      peakReached = false;
      mode = nextMode();
      reroll();
    }

    renderState(curProg, true);

    cv.dataset.particleProg = curProg.toFixed(4);
    cv.dataset.particleMode = mode;

    if (Math.abs(targetProg - curProg) > 0.0005) {
      raf = requestAnimationFrame(frame);
    }
  };

  const wake = () => {
    if (destroyed || !active || raf) return;
    then = performance.now();
    raf = requestAnimationFrame(frame);
  };

  build();
  const initialScroll = clamp(getScrollTarget());
  if (initialScroll > 0.02) {
    curProg = initialScroll;
    targetProg = initialScroll;
    renderState(curProg, true);
    cv.dataset.particleProg = curProg.toFixed(4);
  } else {
    introActive = true;
    introStart = performance.now();
    wake();
  }

  return {
    getState: () => ({ mode, prog: curProg }),
    onScroll: () => wake(),
    setActive(on) {
      if (on === active || destroyed) return;
      active = on;
      if (on) {
        wake();
      } else {
        cancelAnimationFrame(raf);
        raf = 0;
        if (!introActive) {
          targetProg = clamp(getScrollTarget());
          curProg = targetProg;
          renderState(curProg, true);
          cv.dataset.particleProg = curProg.toFixed(4);
        }
      }
    },
    resize() {
      if (destroyed) return;
      cancelAnimationFrame(raf);
      raf = 0;
      build();
      if (introActive) {
        then = performance.now();
        wake();
      } else {
        targetProg = clamp(getScrollTarget());
        curProg = targetProg;
        renderState(curProg, true);
      }
    },
    destroy() {
      destroyed = true;
      active = false;
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}

/* ------------------------------------------------------------------ */
/* React Component                                                    */
/* ------------------------------------------------------------------ */

function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduce(mq.matches);
    on();
    if (mq.addEventListener) mq.addEventListener("change", on);
    else mq.addListener(on);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", on);
      else mq.removeListener(on);
    };
  }, []);
  return reduce;
}

function useIsDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const read = () => {
      const explicit =
        root.classList.contains("dark") || root.dataset.theme === "dark"
          ? true
          : root.classList.contains("light") || root.dataset.theme === "light"
            ? false
            : null;
      setDark(explicit ?? false);
      if (explicit === null && mq.matches && root.dataset.forceDark === "true") {
        setDark(true);
      }
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["class", "data-theme"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

const rgbaCss = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/**
 * Scroll-driven glowing particle dust headline.
 * Gathers into crisp readable text at scrollY = 0 and smoothly dissolves through 6 particle trajectories as you scroll down.
 */
export function ParticleTitle({
  text = "Turning ideas into powerful digital experiences.",
  ready = true,
  className = "",
}) {
  const reduce = usePrefersReducedMotion();
  const dark = useIsDark();
  const pal = dark ? DARK : LIGHT;
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const cv = canvasRef.current;
    const wrap = wrapRef.current;
    if (reduce || !cv || !wrap || !ready) return undefined;

    const getScrollY = () =>
      window.scrollY ?? window.pageYOffset ?? document.documentElement.scrollTop ?? 0;
    const measureTravel = () => {
      const restBottom = wrap.getBoundingClientRect().bottom + getScrollY();
      return Math.min(480, Math.max(220, restBottom - 56));
    };
    let travelDist = measureTravel();
    const getScrollTarget = () => clamp(getScrollY() / travelDist);

    const engine = createScrollParticleEngine(
      cv,
      wrap,
      text,
      dark ? DARK : LIGHT,
      getScrollTarget
    );
    if (!engine) return undefined;

    let visible = true;
    let size = `${cv.clientWidth}x${cv.clientHeight}`;

    const sync = () => engine.setActive(visible && !document.hidden);
    const onScroll = () => {
      if (!visible && getScrollY() <= travelDist + 160) {
        visible = true;
        sync();
      }
      engine.onScroll();
    };

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        sync();
      },
      { rootMargin: "120px" }
    );
    io.observe(cv);

    let rz = 0;
    const ro = new ResizeObserver(() => {
      const next = `${cv.clientWidth}x${cv.clientHeight}`;
      if (next === size) return;
      size = next;
      clearTimeout(rz);
      rz = window.setTimeout(() => {
        travelDist = measureTravel();
        engine.resize();
      }, 180);
    });
    ro.observe(cv);

    let disposed = false;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (!disposed) engine.resize();
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", sync);
    sync();

    return () => {
      disposed = true;
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", sync);
      clearTimeout(rz);
      io.disconnect();
      ro.disconnect();
      engine.destroy();
    };
  }, [reduce, dark, text, ready]);

  return (
    <div
      ref={wrapRef}
      className={`ca-pt-root ${className}`}
      aria-label={text}
    >
      <div aria-hidden="true" className="ca-pt-aura">
        {pal.blobs.map((b, i) => (
          <div
            key={i}
            className={`ca-pt-blob ca-pt-blob-${i}`}
            style={{
              background: `radial-gradient(closest-side, ${rgbaCss(b.rgb, b.a)}, ${rgbaCss(b.rgb, 0)} 100%)`,
            }}
          />
        ))}
      </div>

      {!reduce && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="ca-pt-canvas"
          data-particle-prog="0"
        />
      )}

      <h1
        className={reduce ? "ca-pt-fallback-title" : "ca-sr-only"}
        style={{ color: rgbaCss(pal.ink, 0.96) }}
      >
        {text}
      </h1>
    </div>
  );
}

export default ParticleTitle;
