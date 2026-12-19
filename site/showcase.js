const slots = document.querySelectorAll('[data-scene="pulse-shift"],[data-scene="arthas"]');
if (slots.length && window.WebGL2RenderingContext) {
  const { mount } = await import('./models.js');
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (isIntersecting) {
        observer.unobserve(target);
        mount(target).catch(error => console.error('3D preview unavailable', error));
      }
    }
  }, {rootMargin:'180px'});
  slots.forEach(slot => observer.observe(slot));
}
