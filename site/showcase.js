const slots = document.querySelectorAll('[data-scene="pulse-shift"],[data-scene="arthas"]');
if (slots.length && window.WebGL2RenderingContext) {
  let module;
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (isIntersecting) {
        observer.unobserve(target);
        module ??= import('./models.js');
        module.then(({mount})=>mount(target)).catch(error => console.error('3D preview unavailable', error));
      }
    }
  }, {rootMargin:'180px'});
  slots.forEach(slot => observer.observe(slot));
}
