// ---------------------------------------------------------------------------
// Swiping between Week, Board and History
//
// The three screens sit side by side in a strip (.pages) that follows the
// finger. Let go and it glides on to the nearest screen, or to the next one
// after a quick flick, starting at the speed the finger had. Past the first
// and the last screen it gives like a rubber band. Up and down stays the
// browser's own scrolling (touch-action: pan-y in app.css), so a swipe only
// starts when the finger first moves more sideways than up or down.
//
// Touching the strip while it glides catches it, as on iOS: it stops under
// the finger and can be dragged on from there.
// ---------------------------------------------------------------------------

const SLOP = 8; // px a finger moves before it counts as a swipe or a scroll
const FLICK = 0.3; // px per ms: a flick this fast turns the page however short it was

export function createPager(root, { count, go }) {
  let shown = 0; // the screen the strip rests on
  let drag = null; // the finger on the strip
  let glide = null; // the strip on its way to a screen
  let quietUntil = 0; // a tap that only ended a swipe or caught a glide opens nothing

  const strip = () => root.querySelector(".pages");
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

  function place(el, x, transition = "none") {
    el.style.transition = transition;
    el.style.transform = `translate3d(${x}px, 0, 0)`;
  }

  // Where the strip is right now, in the middle of a glide too.
  function position(el) {
    const transform = getComputedStyle(el).transform;
    return transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m41;
  }

  // Pulled past the first or last screen, the strip moves less and less the
  // further the finger goes, the way iOS lists do.
  function rubber(over, width) {
    return (1 - 1 / ((over * 0.55) / width + 1)) * width;
  }

  // Which screen the tab bar lights up and which one takes taps, at once,
  // before the glide has ended.
  function mark(index) {
    strip()?.querySelectorAll(":scope > .view").forEach((view, i) => (view.inert = i !== index));
    root.querySelectorAll(".tabbar .tab-item").forEach((tab, i) => {
      tab.classList.toggle("on", i === index);
      if (i === index) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    });
  }

  function stopGlide() {
    if (glide) clearTimeout(glide.timer);
    glide = null;
  }

  function settle(target, velocity = 0) {
    const el = strip();
    if (!el) return;
    stopGlide();
    const width = el.parentElement.clientWidth;
    const from = position(el);
    const to = -target * width;
    const distance = Math.abs(to - from);
    mark(target);
    if (distance < 1) return finish(target);
    // Longer ways take a little longer. A flick shortens the glide, and the
    // curve starts at the flick's own speed, so there is no jolt on letting go.
    const speed = Math.max(0, velocity * Math.sign(to - from));
    let ms = 220 + 160 * Math.min(1, distance / width);
    if (speed) ms = clamp((3 * distance) / speed, 160, ms);
    const slope = clamp((speed * ms) / distance, 1, 3.3);
    place(el, from);
    el.getBoundingClientRect();
    place(el, to, `transform ${Math.round(ms)}ms cubic-bezier(0.3, ${(0.3 * slope).toFixed(3)}, 0.25, 1)`);
    glide = { target, timer: setTimeout(() => finish(target), ms + 40) };
  }

  function finish(target) {
    stopGlide();
    shown = target;
    const el = strip();
    if (el) {
      el.style.setProperty("--page", target);
      el.style.transition = "";
      el.style.transform = "";
    }
    go(target);
  }

  function nearest(el, width) {
    return clamp(Math.round(-position(el) / width), 0, count - 1);
  }

  root.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") return;
    const el = strip();
    if (!el || !el.contains(event.target)) return;
    if (!event.isPrimary || drag) {
      // A second finger: that is a pinch, not a swipe.
      if (drag && (drag.moving || drag.held)) settle(nearest(el, drag.width));
      drag = null;
      return;
    }
    const width = el.parentElement.clientWidth;
    let index = shown;
    let offset = 0;
    const held = Boolean(glide);
    if (held) {
      const x = position(el);
      index = glide.target;
      stopGlide();
      place(el, x);
      offset = x + index * width;
      shown = index;
      el.style.setProperty("--page", index);
      go(index);
    }
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, index, offset, width, held, moving: false, samples: [] };
  });

  root.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const el = strip();
    if (!el) return;
    if (!drag.moving) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        // Up or down: the screen scrolls, and a caught strip glides on.
        if (drag.held) settle(drag.index);
        drag = null;
        return;
      }
      // Count from here, so the strip doesn't jump by the slop.
      drag.moving = true;
      drag.x = event.clientX;
    }
    const { width, index, offset } = drag;
    const last = -(count - 1) * width;
    let x = -index * width + offset + (event.clientX - drag.x);
    if (x > 0) x = rubber(x, width);
    else if (x < last) x = last - rubber(last - x, width);
    place(el, x);
    drag.samples.push([event.timeStamp, event.clientX]);
    while (drag.samples.length > 2 && event.timeStamp - drag.samples[0][0] > 100) drag.samples.shift();
  });

  // The finger's speed over its last few moves, in px per ms; nothing if it
  // had come to rest before letting go.
  function velocity(samples, now) {
    if (samples.length < 2) return 0;
    const [t0, x0] = samples[0];
    const [t1, x1] = samples.at(-1);
    if (now - t1 > 60 || t1 - t0 < 1) return 0;
    return (x1 - x0) / (t1 - t0);
  }

  function end(event, cancelled) {
    if (!drag || event.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    const el = strip();
    if (!el) return;
    if (!d.moving) {
      if (d.held) {
        quietUntil = performance.now() + 400;
        settle(d.index);
      }
      return;
    }
    quietUntil = performance.now() + 400;
    const v = cancelled ? 0 : velocity(d.samples, event.timeStamp);
    const page = -position(el) / d.width;
    // A flick goes on to the next screen in its direction. Flicking a strip
    // that was caught mid-glide counts from where it was gliding to, so two
    // quick flicks turn two pages.
    let target = Math.round(page);
    if (v < -FLICK) target = d.held ? d.index + 1 : Math.ceil(page);
    if (v > FLICK) target = d.held ? d.index - 1 : Math.floor(page);
    target = clamp(target, Math.max(0, d.index - 1), Math.min(count - 1, d.index + 1));
    settle(target, v);
  }

  root.addEventListener("pointerup", (event) => end(event, false));
  root.addEventListener("pointercancel", (event) => end(event, true));

  root.addEventListener(
    "click",
    (event) => {
      if (performance.now() < quietUntil && strip()?.contains(event.target)) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );

  // The app shows a screen: at start, after a tap on the tab bar, or once a
  // swipe has landed. A tap on the tab bar mid-glide wins over the glide.
  function show(index) {
    const el = strip();
    if (!el) return;
    const busy = glide ? glide.target : drag?.moving || drag?.held ? drag.index : null;
    if (busy !== null && busy !== index) {
      stopGlide();
      drag = null;
      el.style.transition = "";
      el.style.transform = "";
    }
    shown = index;
    el.style.setProperty("--page", index);
    el.querySelectorAll(":scope > .view").forEach((view, i) => (view.inert = i !== index));
  }

  return { show };
}
