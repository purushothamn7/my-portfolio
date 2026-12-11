import React, { useEffect, useRef, useState } from "react";

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);

function Face({ card }) {
  return (
    <>
      <div className="ca-cd-layer">{card.content}</div>
      {/* Same face filled with accent tint, masked from top-right corner as card flies in and drains after landing */}
      <div
        className="ca-cd-layer ca-cd-layer-lit"
        style={{
          "--deal-bg": "var(--tint)",
          "--deal-ink": "var(--tint-ink)",
          "--deal-mute": "color-mix(in srgb, var(--tint-ink) 78%, transparent)",
          "--deal-border": "color-mix(in srgb, var(--tint-ink) 28%, transparent)",
          "--deal-badge-bg": "rgba(255, 255, 255, 0.96)",
          maskImage:
            "radial-gradient(circle at 100% 0%, #000 calc(var(--fill) * 150% - 40%), transparent calc(var(--fill) * 150%))",
          WebkitMaskImage:
            "radial-gradient(circle at 100% 0%, #000 calc(var(--fill) * 150% - 40%), transparent calc(var(--fill) * 150%))",
        }}
      >
        {card.content}
      </div>
      <span
        className="ca-cd-shade"
        style={{ background: "var(--shade)", opacity: "var(--sh)" }}
      />
      <span
        className="ca-cd-shade"
        style={{
          background: "linear-gradient(270deg, var(--shade), transparent 45%)",
          opacity: "var(--edge-r)",
        }}
      />
      <span
        className="ca-cd-shade"
        style={{
          background: "linear-gradient(90deg, var(--shade), transparent 45%)",
          opacity: "var(--edge-l)",
        }}
      />
    </>
  );
}

function Strip({ card, side, k, seg }) {
  const half = seg / 2;
  const a = side > 0 ? 0.5 + k / seg : 0.5 - (k + 1) / seg;
  const turn =
    side > 0
      ? `rotateY(calc(var(--r) * ${k === 0 ? 0.5 : 1}deg))`
      : `rotateY(calc(var(--l) * ${k === 0 ? -0.5 : -1}deg))`;

  return (
    <div
      className="ca-cd-strip"
      style={{
        width: k === 0 ? `${100 / seg}%` : "100%",
        ...(side > 0
          ? { left: k === 0 ? "50%" : "100%", transformOrigin: "0 50%" }
          : { right: k === 0 ? "50%" : "100%", transformOrigin: "100% 50%" }),
        transform: turn,
      }}
    >
      <div className="ca-cd-strip-window">
        <div className="ca-cd-strip-ref">
          <div
            className="ca-cd-strip-slice"
            style={{
              left: `${(-a * seg * 100).toFixed(3)}%`,
              width: `${seg * 100}%`,
              borderRadius: "var(--radius)",
            }}
          >
            <Face card={card} />
          </div>
        </div>
      </div>
      {k + 1 < half && (
        <div className="ca-cd-strip-next">
          <Strip card={card} side={side} k={k + 1} seg={seg} />
        </div>
      )}
    </div>
  );
}

/**
 * Cards dealt smoothly on scroll with 24-strip 3D paper curl, top-right radial light fill/drain,
 * pointer-tracking backlight glow, and responsive 1-column mobile pan.
 */
export function CardDeal({
  cards,
  columns = 2,
  aspect = 0.58,
  radius = 20,
  length = 3.2,
  tint = "#748ef5",
  tintInk = "#ffffff",
  shade = "rgba(62, 78, 138, 0.44)",
  curl = 100,
  headroom = 0.17,
  footroom = 0.11,
  onLayout,
  children,
  className = "",
}) {
  const sectionRef = useRef(null);
  const panelRef = useRef(null);
  const [seg, setSeg] = useState(() =>
    typeof window !== "undefined" && window.innerWidth < 640 ? 6 : 24
  );
  const settingsRef = useRef({
    columns,
    aspect,
    length,
    curl,
    headroom,
    footroom,
    onLayout,
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setSeg(mq.matches ? 6 : 24);
    sync();
    if (mq.addEventListener) mq.addEventListener("change", sync);
    else mq.addListener(sync);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", sync);
      else mq.removeListener(sync);
    };
  }, []);

  useEffect(() => {
    settingsRef.current = {
      columns,
      aspect,
      length,
      curl,
      headroom,
      footroom,
      onLayout,
    };
  });

  useEffect(() => {
    const sec = sectionRef.current;
    const pane = panelRef.current;
    if (!sec || !pane) return undefined;

    const els = [...pane.querySelectorAll("[data-card]")];
    const light = pane.querySelector("[data-light]");
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const n = els.length;
    let raf = 0;
    let then = performance.now();
    let P = -1;
    let Enter = -1;
    let Exit = -1;
    let W = 0;
    let H = 0;
    let phone = false;
    let size = { w: 0, h: 0 };
    let grid = [];
    let overflow = 0;
    let side = [];
    let box = { x: 0, y: 0, w: 0, h: 0 };
    const glow = { x: 0, y: 0, tx: 0, ty: 0 };
    const halfSeg = seg / 2;
    const prevSettled = new Array(n).fill(false);

    const layout = () => {
      const nextW = pane.clientWidth;
      const nextH = pane.clientHeight;
      if (nextW <= 0 || nextH <= 0) return;
      if (nextW === W && Math.abs(nextH - H) < 2 && box.w > 0) return;
      W = nextW;
      H = nextH;
      const cfg = settingsRef.current;
      phone = W < 640;
      const cols = phone ? 1 : Math.min(cfg.columns, n || 1);
      const rows = Math.ceil(n / cols);
      const gap = phone ? 10 : Math.min(22, Math.max(12, W * 0.015));
      const availW = Math.min(W * (phone ? 0.92 : 0.9), 1080);
      const hr = phone ? 0.135 : cfg.headroom;
      const fr = phone ? 0.035 : cfg.footroom;
      const effAspect = phone ? Math.min(cfg.aspect, 0.485) : cfg.aspect;
      const availH = H * (1 - hr - fr);
      const w = phone
        ? Math.min(availW, 500)
        : Math.min(
            (availW - gap * (cols - 1)) / cols,
            (availH - gap * (rows - 1)) / rows / effAspect
          );
      size = { w, h: w * effAspect };
      const totalW = cols * w + (cols - 1) * gap;
      const totalH = rows * size.h + (rows - 1) * gap;
      overflow = Math.max(0, totalH - availH);
      const top = H * hr + Math.max(0, (availH - totalH) / 2) - H / 2;

      side = els.map((_, i) =>
        cols === 1 ? (i % 2 ? 1 : -1) : i % cols < cols / 2 ? -1 : 1
      );
      grid = els.map((_, i) => {
        const r = Math.floor(i / cols);
        const c = i % cols;
        return {
          x: -totalW / 2 + c * (w + gap) + w / 2,
          y: top + r * (size.h + gap) + size.h / 2,
        };
      });
      box = { x: -totalW / 2, y: top, w: totalW, h: totalH };
      els.forEach((el) => {
        el.style.width = `${w}px`;
        el.style.height = `${size.h}px`;
        el.style.margin = `${-size.h / 2}px 0 0 ${-w / 2}px`;
      });
      pane.style.perspective = `${Math.max(900, W * 1.1)}px`;
      const effLength = phone ? Math.min(cfg.length, 2.85) : cfg.length;
      // Use computed pixels instead of 100svh so older mobile WebViews lacking svh preserve full scroll travel
      sec.style.height = `${Math.round(effLength * H + overflow * (phone ? 1.2 : 1.6))}px`;
      if (typeof cfg.onLayout === "function") cfg.onLayout();
    };

    let running = false;
    let visible = true;

    const frame = (now) => {
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      const { curl: curCurl } = settingsRef.current;

      const rect = sec.getBoundingClientRect();
      const target = reduced
        ? 1
        : clamp(-rect.top / Math.max(1, rect.height - H));
      const enterTarget = reduced
        ? 1
        : clamp((H - rect.top) / Math.max(1, H));
      const exitTarget = reduced
        ? 1
        : clamp(1 - (rect.bottom - 0.92 * H) / Math.max(1, 0.33 * H));
      const damp = 1 - Math.exp(-dt * (phone ? 13 : 8));
      const dampEdge = 1 - Math.exp(-dt * (phone ? 14 : 9));
      P = P < 0 ? target : P + (target - P) * damp;
      Enter = Enter < 0 ? enterTarget : Enter + (enterTarget - Enter) * dampEdge;
      Exit = Exit < 0 ? exitTarget : Exit + (exitTarget - Exit) * dampEdge;
      pane.style.setProperty("--p", P.toFixed(4));
      pane.style.setProperty("--enter", Enter.toFixed(4));
      pane.style.setProperty("--exit", Exit.toFixed(4));

      const START = 0.04;
      const FLIGHT = n > 1 ? (0.8 - START) / (1 + (n - 1) * 0.32) : 0.76;
      const STEP = FLIGHT * 0.32;
      const pt = clamp(
        (P - (START + FLIGHT * 0.8)) / Math.max(0.05, 0.95 - (START + FLIGHT * 0.8))
      );
      const pan = overflow * smooth(pt);
      pane.style.setProperty("--pan", pan.toFixed(1));

      let landed = 0;
      els.forEach((el, i) => {
        const g = { x: grid[i].x, y: grid[i].y - pan };
        const s = side[i];
        const run = reduced ? 9 : (P - START - i * STEP) / FLIGHT;
        const t = clamp(run);
        if (t <= 0) {
          if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
          prevSettled[i] = false;
          return;
        }
        const e = 1 - (1 - t) ** 1.45;
        const u = 1 - e;
        const from = {
          x: g.x + s * W * 0.2,
          y: H / 2 + size.h * 0.75 + H * 0.08,
        };
        const via = { x: g.x + s * W * 0.03, y: g.y + H * 0.3 };
        const x = u * u * from.x + 2 * u * e * via.x + e * e * g.x;
        const y = u * u * from.y + 2 * u * e * via.y + e * e * g.y;
        const z = Math.sin(Math.PI * t) * 140;
        const v = (1 - t) ** 1.5;
        const rx = 28 * v;
        const ry = -s * 62 * v ** 1.3;
        const rz = -s * 58 * v ** 1.2;

        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
        if (el.style.visibility !== "visible") el.style.visibility = "visible";

        const bend = reduced ? 0 : curCurl * (1 - t) ** 1.2;
        const flat = bend < 0.25;
        const fill = reduced
          ? 0
          : smooth(clamp(t / 0.55)) * (1 - smooth(clamp((run - 0.95) / 0.4)));
        const settledNow = flat && fill <= 0.001 && t >= 1;

        if (!settledNow || !prevSettled[i]) {
          const inner = bend / halfSeg;
          const outer = (bend * 0.08) / halfSeg;
          el.children[0].style.visibility = flat ? "hidden" : "";
          el.children[1].style.visibility = flat ? "" : "hidden";
          if (!flat) {
            el.style.setProperty("--r", (s < 0 ? inner : outer).toFixed(3));
            el.style.setProperty("--l", (s < 0 ? outer : inner).toFixed(3));
            const face =
              Math.cos((ry * Math.PI) / 180) * Math.cos((rx * Math.PI) / 180);
            el.style.setProperty("--sh", (0.35 * (1 - face * face)).toFixed(3));
            const edge = Math.min(0.32, bend / 320).toFixed(3);
            el.style.setProperty("--edge-r", s < 0 ? edge : "0");
            el.style.setProperty("--edge-l", s < 0 ? "0" : edge);
          }
          el.style.setProperty("--fill", fill.toFixed(3));
          prevSettled[i] = settledNow;
        }
        landed += smooth(clamp((t - 0.6) / 0.4)) / n;
      });
      pane.style.setProperty("--form", landed.toFixed(3));

      const k = 1 - Math.exp(-dt * 6);
      glow.x += (glow.tx - glow.x) * k;
      glow.y += (glow.ty - glow.y) * k;
      if (light) {
        light.style.setProperty("--gx", `${(W / 2 + glow.x).toFixed(1)}px`);
        light.style.setProperty("--gy", `${(H / 2 + glow.y).toFixed(1)}px`);
      }

      const moving =
        Math.abs(target - P) > 1e-4 ||
        Math.abs(enterTarget - Enter) > 1e-4 ||
        Math.abs(exitTarget - Exit) > 1e-4 ||
        Math.abs(glow.tx - glow.x) + Math.abs(glow.ty - glow.y) > 0.5;
      if (visible && moving) {
        raf = requestAnimationFrame(frame);
      } else {
        running = false;
      }
    };

    const wake = () => {
      if (running || !visible) return;
      running = true;
      then = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const onScrollWake = () => {
      // Fallback visibility check so mobile anchor jumps or fast swipes never stall waiting for IntersectionObserver
      if (!visible) {
        const r = sec.getBoundingClientRect();
        if (r.bottom > -280 && r.top < window.innerHeight + 280) {
          visible = true;
        }
      }
      wake();
    };

    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        wake();
      },
      { rootMargin: "280px" }
    );
    io.observe(sec);
    window.addEventListener("scroll", onScrollWake, { passive: true });

    layout();
    const ro = new ResizeObserver(() => {
      layout();
      wake();
    });
    ro.observe(pane);
    wake();

    const onMove = (e) => {
      if (e.pointerType === "touch") return;
      const b = pane.getBoundingClientRect();
      glow.tx = e.clientX - b.left - b.width / 2;
      glow.ty = e.clientY - b.top - b.height / 2;
      wake();
    };
    const onLeave = () => {
      glow.tx = 0;
      glow.ty = box.y + box.h / 2;
      wake();
    };
    onLeave();
    pane.addEventListener("pointermove", onMove);
    pane.addEventListener("pointerleave", onLeave);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("scroll", onScrollWake);
      ro.disconnect();
      pane.removeEventListener("pointermove", onMove);
      pane.removeEventListener("pointerleave", onLeave);
    };
  }, [cards.length, seg]);

  return (
    <section
      ref={sectionRef}
      className={`ca-cd-section ${className}`}
      style={{ height: `calc(${seg < 24 ? Math.min(length, 2.85) : length} * 100vh)` }}
    >
      <div
        ref={panelRef}
        className="ca-cd-panel"
        style={{
          "--tint": tint,
          "--tint-ink": tintInk,
          "--shade": shade,
          "--radius": `${radius}px`,
          "--p": 0,
          "--enter": 0,
          "--exit": 0,
          "--form": 0,
          "--pan": 0,
        }}
      >
        {children}
        <div
          data-light=""
          aria-hidden="true"
          className="ca-cd-light"
          style={{
            opacity:
              "calc(var(--form) * 0.72 * (1 - clamp(0, (var(--exit, 0) - 0.65) * 2.2, 0.75)))",
            background:
              "radial-gradient(circle 34vmax at var(--gx, 50%) var(--gy, 50%), color-mix(in srgb, var(--tint) 90%, white) 0%, color-mix(in srgb, var(--tint) 45%, transparent) 38%, transparent 70%)",
          }}
        />
        <div className="ca-cd-stage" aria-hidden="true">
          {cards.map((card, i) => (
            <div
              key={i}
              data-card=""
              className="ca-cd-card"
              style={{ visibility: "hidden" }}
            >
              <div data-strips="" className="ca-cd-strips">
                <Strip card={card} side={1} k={0} seg={seg} />
                <Strip card={card} side={-1} k={0} seg={seg} />
              </div>
              <div
                data-flat=""
                className="ca-cd-flat"
                style={{ borderRadius: "var(--radius)", visibility: "hidden" }}
              >
                <Face card={card} />
              </div>
            </div>
          ))}
        </div>
        <ul className="ca-sr-only">
          {cards.map((c, i) => (
            <li key={i}>{c.label}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default CardDeal;
