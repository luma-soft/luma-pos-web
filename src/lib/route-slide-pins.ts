/**
 * While the route layer slides, its transform makes it the containing block of
 * the bars fixed inside it: a bottom bar then sits at the end of the content,
 * usually far below the screen, and pops in once the slide is over. These two
 * variables are the distance back to the screen's edges; globals.css applies
 * them to the pinned bars during the slide. Returns the cleanup.
 */
export function pinBarsWhileSliding(layer: HTMLElement) {
  const place = () => {
    const { top, bottom } = layer.getBoundingClientRect();
    layer.style.setProperty("--route-slide-top", `${-top}px`);
    layer.style.setProperty("--route-slide-bottom", `${window.innerHeight - bottom}px`);
  };
  place();
  // Content arriving mid-slide changes the layer's height; going back restores the scroll.
  const observer = new ResizeObserver(place);
  observer.observe(layer);
  window.addEventListener("scroll", place, { passive: true });
  return () => {
    observer.disconnect();
    window.removeEventListener("scroll", place);
    layer.style.removeProperty("--route-slide-top");
    layer.style.removeProperty("--route-slide-bottom");
  };
}
