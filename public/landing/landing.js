// Landing de Morlaco: revela secciones al hacer scroll y pone el año del pie.
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = String(new Date().getFullYear());

const reveals = document.querySelectorAll('.reveal');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if ('IntersectionObserver' in window && !reduceMotion) {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );
  reveals.forEach((el) => observer.observe(el));
} else {
  reveals.forEach((el) => el.classList.add('is-visible'));
}

// Lista de espera: envía el mail a Formspree y muestra el resultado sin recargar.
const waitlistForm = document.getElementById('waitlist-form');
const waitlistStatus = document.getElementById('waitlist-status');
if (waitlistForm && waitlistStatus) {
  waitlistForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = waitlistForm.querySelector('button[type="submit"]');
    waitlistStatus.textContent = 'Enviando…';
    if (submit) submit.disabled = true;
    try {
      const res = await fetch(waitlistForm.action, {
        method: 'POST',
        body: new FormData(waitlistForm),
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      waitlistForm.reset();
      waitlistStatus.textContent = '¡Listo! Te avisamos cuando puedas entrar.';
    } catch {
      waitlistStatus.textContent = 'No pudimos guardar tu mail. Probá de nuevo en un rato.';
    } finally {
      if (submit) submit.disabled = false;
    }
  });
}
