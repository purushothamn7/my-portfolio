import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
}

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function Face({ card }) {
  return (
    <>
      <div className="ca-cd-layer">{card.content}</div>
      {/* Same face filled with periwinkle/cobalt accent tint, masked from top-right corner as card folds & opens */}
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
 * Cards dealt smoothly on scroll 100% driven by GSAP ScrollTrigger:
 * hinged 3D paper curve folding before cards flatten straight, top-right cobalt tint wash/drain,
 * native compositor sticky framing, flowing mobile spotlight, and GSAP quickTo desktop glow.
 */
export function CardDeal({
  cards,
  columns = 2,
  aspect = 0.58,
  radius = 20,
  length = 3.2,
  tint = "#748ef5",
  tintInk = "#ffffff",
  shade = "rgba(64, 78, 136, 0.42)",
  curl = 120,
  headroom = 0.18,
  footroom = 0.1,
  onLayout,
  children,
  className = "",
}) {
  const sectionRef = useRef(null);
  const panelRef = useRef(null);
  const stageRef = useRef(null);
  const lightRef = useRef(null);

  // 12 curved hinges on mobile for liquid 60fps fold, 20 on desktop
  const [seg, setSeg] = useState(() =>
    typeof window !== "undefined" && window.innerWidth < 640 ? 12 : 20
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
    const sync = () => setSeg(mq.matches ? 12 : 20);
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
    const stage = stageRef.current;
    const lightEl = lightRef.current;
    if (!sec || !pane || !stage) return undefined;

    let ctx = null;
    let resizeTimer = 0;
    let lastW = 0;
    let lastH = 0;
    const halfSeg = seg / 2;

    const buildTimeline = () => {
      if (ctx) {
        ctx.revert();
        ctx = null;
      }

      const W = pane.clientWidth || window.innerWidth;
      const H = pane.clientHeight || window.innerHeight;
      if (W <= 0 || H <= 0) return;
      lastW = W;
      lastH = H;

      const cfg = settingsRef.current;
      const phone = W < 640;
      const cardEls = [...stage.querySelectorAll("[data-card]")];
      const n = cardEls.length;
      const cols = phone ? 1 : Math.min(cfg.columns, n || 1);
      const rows = Math.ceil(n / cols);
      const gap = phone ? 10 : Math.min(22, Math.max(12, W * 0.015));
      const availW = Math.min(W * (phone ? 0.92 : 0.9), 1080);
      const hr = phone ? 0.135 : cfg.headroom;
      const fr = phone ? 0.035 : cfg.footroom;
      const effAspect = phone ? Math.min(cfg.aspect, 0.485) : cfg.aspect;
      const availH = H * (1 - hr - fr);

      const cardW = phone
        ? Math.min(availW, 500)
        : Math.min(
            (availW - gap * (cols - 1)) / cols,
            (availH - gap * (rows - 1)) / rows / effAspect
          );
      const cardH = cardW * effAspect;
      const totalW = cols * cardW + (cols - 1) * gap;
      const totalH = rows * cardH + (rows - 1) * gap;
      const overflow = Math.max(0, totalH - availH);
      const topOffset = H * hr + Math.max(0, (availH - totalH) / 2) - H / 2;
      const perspective = Math.max(950, W * 1.15);

      const effLength = phone ? Math.min(cfg.length, 2.65) : Math.min(cfg.length, 2.95);
      const scrollTravel = Math.round(
        Math.max(H * 1.35, (effLength - 1) * H + overflow * (phone ? 1.25 : 1.5))
      );

      // Computed pixel height ensures native compositor sticky works reliably across WebViews
      sec.style.height = `${H + scrollTravel}px`;

      const aura = pane.querySelector(".ca-cd-scroll-aura");
      const bottomSeal = pane.querySelector(".ca-cd-bottom-seal");
      const bloomWrap = pane.querySelector(".ca-cd-bloom-wrap");
      const stickyScrim = pane.querySelector(".ca-cd-sticky-top-scrim");
      const eyebrow = pane.querySelector(".ca-cd-eyebrow");
      const introWrap = pane.querySelector(".ca-cd-intro");
      const introInner = pane.querySelector(".ca-cd-intro-inner");

      const effCurl = Number(cfg.curl || 120);
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      ctx = gsap.context(() => {
        gsap.set(stage, {
          perspective,
          x: 0,
          y: 0,
          force3D: true,
        });

        const slots = cardEls.map((el, i) => {
          const r = Math.floor(i / cols);
          const c = i % cols;
          const x = -totalW / 2 + c * (cardW + gap) + cardW / 2;
          const y = topOffset + r * (cardH + gap) + cardH / 2;
          const s = cols === 1 ? (i % 2 ? 1 : -1) : c < cols / 2 ? -1 : 1;

          gsap.set(el, {
            width: cardW,
            height: cardH,
            marginTop: -cardH / 2,
            marginLeft: -cardW / 2,
          });

          return {
            el,
            stripsEl: el.querySelector("[data-strips]"),
            flatEl: el.querySelector("[data-flat]"),
            x,
            y,
            s,
          };
        });

        // Pre-entry glide so headline & sky aura animate live as section enters view
        if (aura || stickyScrim || bloomWrap || (introWrap && !reduced)) {
          if (aura) gsap.set(aura, { y: H * 0.08, autoAlpha: 0.22 });
          if (stickyScrim) gsap.set(stickyScrim, { autoAlpha: 0 });
          if (bloomWrap) gsap.set(bloomWrap, { y: H * 0.16, autoAlpha: 0.14 });
          if (introWrap && !reduced) gsap.set(introWrap, { y: 38, autoAlpha: 0.25 });

          const entryTl = gsap.timeline({
            scrollTrigger: {
              trigger: sec,
              start: "top 86%",
              end: "top top",
              scrub: phone ? 0.45 : 0.7,
              invalidateOnRefresh: true,
            },
          });

          if (introWrap && !reduced) {
            entryTl.to(introWrap, { y: 0, autoAlpha: 1, duration: 0.75, ease: "power2.out", force3D: true }, 0);
          }
          if (aura) {
            entryTl.to(aura, { y: 0, autoAlpha: 0.82, duration: 0.65, ease: "sine.out" }, 0);
            entryTl.to(aura, { autoAlpha: 0, duration: 0.35, ease: "power1.in" }, 0.65);
          }
          if (stickyScrim) {
            entryTl.to(stickyScrim, { autoAlpha: 1, duration: 0.3, ease: "power2.inOut" }, 0.7);
          }
        }

        // Master GSAP scrubbed timeline mapped across native sticky travel
        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: sec,
            start: "top top",
            end: "bottom bottom",
            scrub: phone ? 0.52 : 0.82,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              pane.style.setProperty("--p", self.progress.toFixed(4));
            },
          },
        });

        if (introInner) {
          tl.fromTo(
            introInner,
            { y: 0, scale: 1, autoAlpha: 1 },
            {
              y: reduced ? -20 : -80,
              scale: reduced ? 1 : 0.94,
              autoAlpha: 0,
              duration: 1.15,
              ease: "power2.inOut",
              force3D: true,
            },
            0
          );
        }

        if (eyebrow) {
          tl.fromTo(
            eyebrow,
            { y: 12, autoAlpha: 0 },
            { y: 0, autoAlpha: 1, duration: 0.85, ease: "power3.out", force3D: true },
            0.25
          );
        }

        if (bloomWrap) {
          tl.to(
            bloomWrap,
            { y: 0, autoAlpha: 1, duration: 5.8, ease: "sine.inOut", force3D: true },
            0.4
          );
        }

        if (lightEl) {
          tl.fromTo(
            lightEl,
            { autoAlpha: 0 },
            { autoAlpha: 0.76, duration: 4.5, ease: "sine.out" },
            1.6
          );
          if (phone && !reduced) {
            tl.fromTo(
              lightEl,
              { "--gy": 26 },
              { "--gy": 74, duration: 6.5, ease: "sine.inOut" },
              1.0
            );
          }
        }

        // Card-by-card hinged 3D curved folding before opening straight into grid
        slots.forEach(({ el, stripsEl, flatEl, x, y, s }, i) => {
          const cardStart = 0.25 + i * 1.15;
          const flight = 3.05;

          if (reduced) {
            if (stripsEl) stripsEl.style.visibility = "hidden";
            if (flatEl) flatEl.style.visibility = "";
            el.style.setProperty("--fill", "0");
            gsap.set(el, {
              x,
              y: y + 24,
              z: 0,
              rotationX: 0,
              rotationY: 0,
              rotationZ: 0,
              autoAlpha: 0,
              force3D: true,
            });
            tl.to(el, { y, autoAlpha: 1, duration: flight * 0.72, ease: "power2.out" }, cardStart);
            return;
          }

          const proxy = { t: 0, fill: 0 };
          let settled = false;

          const fromX = x + s * W * (phone ? 0.11 : 0.2);
          const fromY = H / 2 + cardH * 0.72 + H * 0.08;
          const viaX = x + s * W * (phone ? 0.025 : 0.03);
          const viaY = y + H * (phone ? 0.24 : 0.3);

          const renderCard = () => {
            const t = clamp(proxy.t);
            const fill = clamp(proxy.fill);

            if (t <= 0.001) {
              if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
              settled = false;
              return;
            }

            if (el.style.visibility !== "visible") el.style.visibility = "visible";

            const e = 1 - Math.pow(1 - t, 1.45);
            const u = 1 - e;
            const cx = u * u * fromX + 2 * u * e * viaX + e * e * x;
            const cy = u * u * fromY + 2 * u * e * viaY + e * e * y;
            const cz = Math.sin(Math.PI * t) * (phone ? 72 : 140);

            const v = Math.pow(1 - t, 1.5);
            const rx = (phone ? 24 : 28) * v;
            const ry = -s * (phone ? 46 : 62) * Math.pow(v, 1.3);
            const rz = -s * (phone ? 38 : 58) * Math.pow(v, 1.2);

            el.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, ${cz.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;

            // Sculptural paper bend curls deeply early in flight, then unfolds crisp & flat before settling
            const bend = effCurl * Math.pow(1 - t, 1.2);
            const flat = bend < 0.25;
            const nowSettled = flat && fill <= 0.001 && t >= 0.999;

            if (!nowSettled || !settled) {
              if (stripsEl) stripsEl.style.visibility = flat ? "hidden" : "";
              if (flatEl) flatEl.style.visibility = flat ? "" : "hidden";

              if (!flat) {
                const inner = bend / halfSeg;
                const outer = (bend * 0.09) / halfSeg;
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
              settled = nowSettled;
            }
          };

          renderCard();

          // Flight progress scrubbed monotonically so quadratic arc + strip unfolding track butter-smoothly
          tl.to(
            proxy,
            {
              t: 1,
              duration: flight,
              ease: "none",
              onUpdate: renderCard,
            },
            cardStart
          );

          // Top-right radial cobalt wash swells during curved fold and drains smoothly once straight
          tl.to(
            proxy,
            {
              fill: 1,
              duration: flight * 0.55,
              ease: "sine.out",
              onUpdate: renderCard,
            },
            cardStart
          ).to(
            proxy,
            {
              fill: 0,
              duration: 1.05,
              ease: "power2.inOut",
              onUpdate: renderCard,
            },
            cardStart + flight * 0.68
          );
        });

        // Smooth 1-column mobile stack pan when viewport height leaves vertical overflow
        if (overflow > 0) {
          tl.to(
            stage,
            { y: -overflow, duration: 3.9, ease: "sine.inOut", force3D: true },
            4.2
          );
          if (eyebrow && overflow > 36) {
            tl.to(
              eyebrow,
              { y: -12, autoAlpha: 0, duration: 1.1, ease: "power2.in", force3D: true },
              4.2
            );
          }
        }

        // Gentle hold on settled cards + softly fade lower mist out BEFORE unsticking so no hard seam appears
        if (bottomSeal) {
          tl.fromTo(
            bottomSeal,
            { autoAlpha: 1, y: 0 },
            { autoAlpha: 0, y: H * 0.14, duration: 2.2, ease: "sine.inOut", force3D: true },
            7.4
          );
        }

        if (stickyScrim) {
          tl.to(
            stickyScrim,
            { autoAlpha: 0, duration: 1.8, ease: "sine.inOut" },
            8.2
          );
        }

        tl.to({}, { duration: 1.4 }, 8.6);
      }, sec);

      if (typeof cfg.onLayout === "function") {
        cfg.onLayout();
      }
    };

    buildTimeline();

    // Debounced resize handler ignores mobile browser toolbar height micro-jitter (< 110px)
    const ro = new ResizeObserver(() => {
      const nextW = pane.clientWidth;
      const nextH = pane.clientHeight;
      if (nextW <= 0 || nextH <= 0) return;
      if (Math.abs(nextW - lastW) < 2 && Math.abs(nextH - lastH) < 110) return;
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        buildTimeline();
        ScrollTrigger.refresh();
      }, 120);
    });
    ro.observe(pane);

    // Desktop pointer spotlight smoothed through GSAP quickTo
    let setGx = null;
    let setGy = null;
    if (lightEl) {
      setGx = gsap.quickTo(lightEl, "--gx", { duration: 0.65, ease: "power3.out" });
      setGy = gsap.quickTo(lightEl, "--gy", { duration: 0.65, ease: "power3.out" });
      gsap.set(lightEl, { "--gx": 50, "--gy": 52 });
    }

    const onMove = (e) => {
      if (e.pointerType === "touch" || !setGx || !setGy) return;
      const b = pane.getBoundingClientRect();
      if (!b.width || !b.height) return;
      setGx(((e.clientX - b.left) / b.width) * 100);
      setGy(((e.clientY - b.top) / b.height) * 100);
    };

    const onLeave = () => {
      if (!setGx || !setGy) return;
      setGx(50);
      setGy(52);
    };

    pane.addEventListener("pointermove", onMove);
    pane.addEventListener("pointerleave", onLeave);

    return () => {
      clearTimeout(resizeTimer);
      ro.disconnect();
      pane.removeEventListener("pointermove", onMove);
      pane.removeEventListener("pointerleave", onLeave);
      if (ctx) ctx.revert();
    };
  }, [cards.length, seg]);

  return (
    <section ref={sectionRef} className={`ca-cd-section ${className}`}>
      <div
        ref={panelRef}
        className="ca-cd-panel"
        style={{
          "--tint": tint,
          "--tint-ink": tintInk,
          "--shade": shade,
          "--radius": `${radius}px`,
          "--p": 0,
        }}
      >
        {children}
        <div
          ref={lightRef}
          data-light=""
          aria-hidden="true"
          className="ca-cd-light"
          style={{
            background:
              "radial-gradient(circle 34vmax at calc(var(--gx, 50) * 1%) calc(var(--gy, 50) * 1%), color-mix(in srgb, var(--tint) 90%, white) 0%, color-mix(in srgb, var(--tint) 45%, transparent) 38%, transparent 70%)",
          }}
        />
        <div ref={stageRef} className="ca-cd-stage" aria-hidden="true">
          {cards.map((card, i) => (
            <div
              key={i}
              data-card=""
              className="ca-cd-card"
              style={{ visibility: "hidden" }}
            >
              {/* Bent in wind: hinged chain of strips; straight & settled: single flat surface */}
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
