const dialog = document.querySelector('dialog');
const content = document.querySelector('#content');
const watch = document.querySelector('.watch');
const shots = [...document.querySelectorAll('#previews img')];

// Preserve links from the original single-page site.
const legacy = location.hash.match(/^#(PulseShift|Arthas_Chapter_I)(?:-(shots|trailer))?$/);
if (legacy) {
  const slug = legacy[1] === 'PulseShift' ? 'pulse-shift' : 'arthas';
  location.replace(slug + '.html' + (legacy[2] ? '#' + legacy[2] : ''));
}

function openMedia(label, markup) {
  content.innerHTML = '<h2 id="modal-title"></h2>' + markup;
  content.querySelector('h2').textContent = document.querySelector('h1').textContent + ' · ' + label;
  dialog.showModal();
}

dialog.querySelector('.close').onclick = () => dialog.close();
dialog.onclose = () => {
  dialog.onkeydown = null;
  content.replaceChildren();
};

const preview = document.querySelector('.screen');
if (preview) {
  preview.onclick = () => {
    openMedia('Лаунчер 2.0', '<img class="shot" src="launcher.jpg" alt="Главная страница лаунчера">');
  };
}

if (watch) {
  watch.onclick = () => {
    openMedia('Трейлер', '<video controls autoplay playsinline></video>');
    content.querySelector('video').src = watch.dataset.video;
  };
  if (location.hash === '#trailer') watch.click();
}

function gallery(index) {
  openMedia('Кадры из игры', `<img class="shot" alt="">
    <div class="pager">
      <button aria-label="Предыдущий кадр">←</button>
      <span aria-live="polite"></span>
      <button aria-label="Следующий кадр">→</button>
    </div>`);
  const image = content.querySelector('.shot');
  function move(step) {
    index = (index + step + shots.length) % shots.length;
    image.src = shots[index].src;
    image.alt = shots[index].alt;
    content.querySelector('.pager span').textContent = `${index + 1} / ${shots.length} · ${image.alt}`;
  }
  const [prev,next] = content.querySelectorAll('button');
  prev.onclick = () => move(-1);
  next.onclick = () => move(1);
  dialog.onkeydown = event => {
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  };
  move(0);
}
shots.forEach((image,index) => {
  image.parentElement.onclick = () => gallery(index);
});
