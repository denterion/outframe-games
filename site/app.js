const dialog = document.querySelector('dialog');
const content = document.querySelector('#content');
const catalog = document.querySelector('#games');
const icon = id => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const size = file => Math.round(file.size / 1e6) + ' МБ';
const formats = game => ['exe','zip'].filter(type => game.files[type]);


function downloads(game) {
  return formats(game).map(type => {
    const file = game.files[type];
    return `<a class="action ${type === formats(game)[0] ? 'primary' : ''}" href="${file.url}">
      ${icon('download')} Скачать .${type.toUpperCase()} <span>${size(file)}</span></a>`;
  }).join('');
}

function show(game, video = false) {
  content.innerHTML = `<h2 id="modal-title">${game.name}</h2>` + (video
    ? `<video controls autoplay playsinline src="${game.files.video.url}"></video>`
    : `<img src="${game.image}" alt=""><h3>${game.subtitle}</h3>
       <ul>${game.features.map(feature => `<li>${feature}</li>`).join('')}</ul>${downloads(game)}<p>Windows x64 · Запусти EXE или распакуй ZIP.</p>`);
  dialog.classList.toggle('cinema', video);
  dialog.showModal();
}
dialog.querySelector('button').onclick = () => dialog.close();
dialog.onclose = () => {
  dialog.onkeydown = null;
  content.replaceChildren();
};

function gallery(game, index) {
  const shots = game.screenshots;

  content.innerHTML = `<h2 id="modal-title">${game.name} · Скриншоты</h2>
    <img class="shot" alt="">
    <div class="pager">
      <button aria-label="Предыдущий скриншот">←</button>
      <span aria-live="polite"></span>
      <button aria-label="Следующий скриншот">→</button>
    </div>`;
  const image = content.querySelector('.shot');
  function move(step) {
    index = (index + step + shots.length) % shots.length;
    const [url, caption] = shots[index];
    image.src = url;
    image.alt = caption;
    content.querySelector('.pager span').textContent = `${index + 1} / ${shots.length} · ${caption}`;
  }
  const [prev,next] = content.querySelectorAll('button');
  prev.onclick = () => move(-1);
  next.onclick = () => move(1);
  dialog.onkeydown = event => {
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  };
  move(0);
  dialog.classList.add('cinema');
  dialog.showModal();
}

function selectGallery(game) {
  for (const tab of document.querySelectorAll('#tabs button')) {
    tab.setAttribute('aria-pressed', tab.dataset.game === game.id);
  }
  const previews = game.screenshots.map(([url, caption], index) => {
    const button = document.createElement('button');
    button.innerHTML = `<img src="${url}" alt="${caption}">`;
    button.onclick = () => gallery(game, index);
    return button;
  });
  document.querySelector('#previews').replaceChildren(...previews);
}

function panel(game) {
  const article = document.createElement('article');
  article.id = game.id;
  article.style.setProperty('--cover', `url("${game.image}")`);
  article.innerHTML = `
    <div class="copy">
      <span class="genre">${game.genre}</span>
      <h2>${game.title} <small>${game.name.slice(game.title.length).trim()}</small></h2>
      <strong>${game.subtitle}</strong>
      <p>${game.description}</p>
      <div class="actions">
        <button class="primary" aria-label="Скачать ${game.name}">${icon('download')}Скачать бесплатно</button>
        ${game.files.video ? `<button class="watch" aria-label="Смотреть трейлер ${game.name}">${icon('play')}Трейлер</button>` : ''}
      </div>
      <div class="system">${icon('win')} Windows x64 <span>·</span> ${formats(game).map(type => type.toUpperCase() + ' ' + size(game.files[type])).join(' · ')}</div>
    </div>`;
  article.querySelector('.primary').onclick = () => show(game);
  if (game.files.video) article.querySelector('.watch').onclick = () => show(game,true);
  return article;
}

async function start() {
  const response = await fetch('catalog.json');
  if (!response.ok) throw Error(response.status);
  const games = await response.json();
  catalog.replaceChildren(...games.map(panel));
  const galleries = games.filter(game => game.screenshots?.length);
  for (const game of galleries) {
    const tab = document.createElement('button');
    tab.textContent = game.name;
    tab.dataset.game = game.id;
    tab.onclick = () => selectGallery(game);
    document.querySelector('#tabs').append(tab);
  }
  if (galleries.length) {
    const selected = galleries.find(game => '#' + game.id + '-shots' === location.hash);
    selectGallery(selected || galleries[0]);
    document.querySelector('#gallery').hidden = false;
    if (selected) document.querySelector('#gallery').scrollIntoView();
  }
  const trailer = games.find(game => location.hash === '#' + game.id + '-trailer');
  if (trailer?.files.video) show(trailer, true);
  else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
start().catch(error => {
  console.error(error);
  catalog.innerHTML = '<p class="status">Не удалось открыть каталог. <a href="https://github.com/denterion/outframe-games/releases">Скачать игры с GitHub</a></p>';
});
