import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });
}

/**
 * Cards dealt smoothly on scroll 100% driven by GSAP ScrollTrigger + GPU transforms:
 * native compositor sticky frame (zero mobile pin jitter), scrubbed 3D arc flight,
 * periwinkle light wash/drain, mobile flowing backlight + desktop quickTo pointer glow.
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
  curl = 100,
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

      // Native sticky container spans full sticky travel without JS position:fixed swaps
      sec.style.height = `${H + scrollTravel}px`;

      const aura = pane.querySelector(".ca-cd-scroll-aura");
      const bottomSeal = pane.querySelector(".ca-cd-bottom-seal");
      const bloomWrap = pane.querySelector(".ca-cd-bloom-wrap");
      const stickyScrim = pane.querySelector(".ca-cd-sticky-top-scrim");
      const eyebrow = pane.querySelector(".ca-cd-eyebrow");
      const introWrap = pane.querySelector(".ca-cd-intro");
      const introInner = pane.querySelector(".ca-cd-intro-inner");

      const tiltMult = Math.min(1.4, Math.max(0.4, cfg.curl / 100));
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
            visibility: "visible",
            transformPerspective: perspective,
            transformOrigin: "50% 50%",
            force3D: true,
          });

          return {
            el,
            x,
            y,
            s,
            litEl: el.querySelector("[data-card-lit]"),
            shadeEl: el.querySelector("[data-card-shade]"),
            sheenEl: el.querySelector("[data-card-sheen]"),
          };
        });

        // Pre-entry glide so headline & sky aura animate live as section scrolls into view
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

        // Master GSAP scrubbed choreography mapped cleanly over native sticky travel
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

        // Intro exits smoothly as cards immediately start dealing upward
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
          // On touch/mobile, flow the pastel spotlight gently down the card stack
          if (phone && !reduced) {
            tl.fromTo(
              lightEl,
              { "--gy": 26 },
              { "--gy": 74, duration: 6.5, ease: "sine.inOut" },
              1.0
            );
          }
        }

        // Overlapping silky 3D wind deal (2+ cards continuously in smooth flight)
        slots.forEach(({ el, x, y, s, litEl, shadeEl, sheenEl }, i) => {
          const cardStart = 0.25 + i * 1.15;
          const flight = 3.05;

          if (reduced) {
            gsap.set(el, {
              x,
              y: y + 24,
              z: 0,
              scale: 0.98,
              rotationX: 0,
              rotationY: 0,
              rotationZ: 0,
              autoAlpha: 0,
            });
            if (litEl) gsap.set(litEl, { autoAlpha: 0 });
            if (shadeEl) gsap.set(shadeEl, { autoAlpha: 0 });
            if (sheenEl) gsap.set(sheenEl, { autoAlpha: 0 });

            tl.to(
              el,
              { y, scale: 1, autoAlpha: 1, duration: flight * 0.72, ease: "power2.out" },
              cardStart
            );
            return;
          }

          const spreadX = phone ? W * 0.085 : W * 0.21;
          const riseY = phone ? Math.round(H * 0.52) : H * 0.62 + cardH * 0.65;
          const startZ = phone ? -60 : -140;
          const peakZ = phone ? 36 : 92;
          const rotX = (phone ? 20 : 28) * tiltMult;
          const rotY = -s * (phone ? 22 : 46) * tiltMult;
          const rotZ = -s * (phone ? 11 : 24) * tiltMult;
          const peakRotY = s * (phone ? 5 : 10) * tiltMult;
          const peakRotZ = s * (phone ? 2.5 : 4.5) * tiltMult;

          gsap.set(el, {
            x: x + s * spreadX,
            y: phone ? y + riseY : riseY,
            z: startZ,
            scale: phone ? 0.86 : 0.8,
            rotationX: rotX,
            rotationY: rotY,
            rotationZ: rotZ,
            autoAlpha: 0,
          });

          if (litEl) gsap.set(litEl, { autoAlpha: 1 });
          if (shadeEl) gsap.set(shadeEl, { autoAlpha: 0.26 });
          if (sheenEl) gsap.set(sheenEl, { xPercent: -75, autoAlpha: 0 });

          // Silky emergence on start
          tl.to(el, { autoAlpha: 1, duration: flight * 0.22, ease: "power1.out" }, cardStart);

          // Split X/Y ease curves form a natural curved wind arc
          tl.to(el, { x, duration: flight, ease: "power2.out" }, cardStart);
          tl.to(el, { y, duration: flight, ease: "power3.out" }, cardStart);

          // Gentle mid-flight paper swell & buttery flatten into cell
          tl.to(
            el,
            {
              z: peakZ,
              scale: phone ? 1.02 : 1.035,
              rotationX: (phone ? 7 : 11) * tiltMult,
              rotationY: peakRotY,
              rotationZ: peakRotZ,
              duration: flight * 0.44,
              ease: "sine.inOut",
            },
            cardStart
          ).to(
            el,
            {
              z: 0,
              scale: 1,
              rotationX: 0,
              rotationY: 0,
              rotationZ: 0,
              duration: flight * 0.56,
              ease: "power3.out",
            },
            cardStart + flight * 0.44
          );

          if (shadeEl) {
            tl.to(shadeEl, { autoAlpha: 0, duration: flight, ease: "power2.out" }, cardStart);
          }

          if (sheenEl) {
            tl.to(
              sheenEl,
              {
                xPercent: 145,
                autoAlpha: 0.46,
                duration: flight * 0.55,
                ease: "sine.out",
              },
              cardStart + flight * 0.22
            ).to(
              sheenEl,
              {
                autoAlpha: 0,
                duration: flight * 0.35,
                ease: "power1.in",
              },
              cardStart + flight * 0.7
            );
          }

          // Smooth cobalt/periwinkle wash drain slightly after card settles
          if (litEl) {
            tl.to(
              litEl,
              { autoAlpha: 0, duration: 1.15, ease: "power2.inOut" },
              cardStart + flight * 0.65
            );
          }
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

        // Gentle hold on settled cards before unsticking to outro
        tl.to({}, { duration: 1.4 }, 8.6);

        // Outro bottom seal dissolve back into ruled notebook background
        if (bottomSeal) {
          gsap.fromTo(
            bottomSeal,
            { autoAlpha: 1, y: 0 },
            {
              autoAlpha: 0,
              y: H * 0.34,
              ease: "sine.inOut",
              immediateRender: false,
              scrollTrigger: {
                trigger: sec,
                start: "bottom bottom",
                end: "bottom 42%",
                scrub: phone ? 0.55 : 0.78,
                invalidateOnRefresh: true,
              },
            }
          );
        }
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

    // Desktop pointer spotlight smoothed through GSAP quickTo (no manual rAF loop)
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
  }, [cards.length]);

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
              <div className="ca-cd-card-plain" style={{ borderRadius: "var(--radius)" }}>
                {card.content}
              </div>
              <div
                data-card-lit=""
                className="ca-cd-card-lit ca-cd-layer-lit"
                style={{
                  borderRadius: "var(--radius)",
                  "--deal-bg": "var(--tint)",
                  "--deal-ink": "var(--tint-ink)",
                  "--deal-mute": "color-mix(in srgb, var(--tint-ink) 78%, transparent)",
                  "--deal-border": "color-mix(in srgb, var(--tint-ink) 28%, transparent)",
                  "--deal-badge-bg": "rgba(255, 255, 255, 0.96)",
                }}
              >
                {card.content}
              </div>
              <span
                data-card-shade=""
                className="ca-cd-shade"
                style={{
                  borderRadius: "var(--radius)",
                  background: "linear-gradient(135deg, var(--shade), transparent 65%)",
                }}
              />
              <span
                data-card-sheen=""
                className="ca-cd-sheen"
                style={{ borderRadius: "var(--radius)" }}
              />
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
