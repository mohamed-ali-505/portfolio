// Smooth scrolling for the wheel and the trackpad (Lenis). Keys, find in page and the scroll bar stay the browser's own.
import Lenis from 'lenis';

const root = document.documentElement;
const lenis = new Lenis({
  autoRaf: true,
  lerp: 0.07, // how fast it catches up: lower is heavier
  wheelMultiplier: 0.65, // how far one step of the wheel goes
  anchors: true,
  stopInertiaOnNavigate: true,
  // Nothing to do under the opening terminal or the open menu; a sideways push belongs to the carousels.
  virtualScroll: ({ deltaX, deltaY }) => !root.classList.contains('intro') && !document.querySelector('#menu:popover-open, dialog[open]') && Math.abs(deltaX) <= Math.abs(deltaY),
});
// A new page or a step back: nothing of the old push goes on.
addEventListener('jump', () => lenis.scrollTo(scrollY, { immediate: true, force: true }));
// A key wins over a push of the wheel that still glides.
addEventListener('keydown', () => { if (lenis.isScrolling === 'smooth') lenis.scrollTo(lenis.scroll, { immediate: true, force: true }); });
