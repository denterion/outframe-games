const dialog = document.querySelector('dialog');
const content = document.querySelector('#content');
const featured = document.querySelector('#featured');
const icon = id => `<svg aria-hidden="true"><use href="#${id}"/></svg>`;
const size = file => Math.round(file.size / 1e6) + ' МБ';
const formats = game => ['exe','zip'].filter(type => game.files[type]);
const primary = game => formats(game)[0];

function downloads(game) {
  return formats(game).map(type => {
    const file = game.files[type];
    return `<a class="action ${type === primary(game) ? 'primary' : ''}" href="${file.url}">
      ${icon('download')} Скачать .${type.toUpperCase()} <span>${size(file)}</span></a>`;
  }).join('');
}

function show(game, video = false) {
  content.innerHTML = `<h2 id="modal-title">${game.name}</h2>` + (video
    ? `<video controls autoplay playsinline src="${game.files.video.url}"></video>`
    : `<img src="${game.image}" alt=""><h3>${game.subtitle}</h3>
       <p>${game.description}</p>${downloads(game)}<p>Windows x64 · Запусти EXE или распакуй ZIP.</p>`);
  dialog.classList.toggle('cinema', video);
  dialog.showModal();
}
dialog.querySelector('button').onclick = () => dialog.close();
dialog.onclose = () => {
  dialog.onkeydown = null;
  content.replaceChildren();
};

function gallery(game) {
  const shots = game.screenshots;
  let index = 0;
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

function select(game) {
  const hero = document.querySelector('.hero');
  hero.style.setProperty('--art', `url("${game.image}")`);
  hero.classList.toggle('pulse', game.id === 'PulseShift');
  featured.innerHTML = `<span class="label">В центре внимания</span>
    <h2>${game.title}</h2><strong>${game.subtitle}</strong><p>${game.description}</p>
    <ul>${game.features.map((f,i)=>`<li>${icon(['cube','speed','gem'][i])}${f}</li>`).join('')}</ul>
    <a class="primary action" href="${game.files[primary(game)].url}">
    ${icon('download')} Скачать бесплатно (.${primary(game).toUpperCase()}) <span>${size(game.files[primary(game)])}</span></a>
    <div class="system">${icon('win')} Windows x64 · Без регистрации</div>
    <div class="buttons">${game.files.video ? '<button class="watch">▶ &nbsp; Смотреть видео</button>' : ''}
    ${game.screenshots?.length ? '<button class="shots">Скриншоты</button>' : ''}
    ${game.files.zip && game.files.exe ? `<a class="more" href="${game.files.zip.url}">Скачать ZIP</a>` : ''}</div>`;
  if (game.files.video) featured.querySelector('.watch').onclick = () => show(game,true);
  if (game.screenshots?.length) featured.querySelector('.shots').onclick = () => gallery(game);
  for (const card of document.querySelectorAll('.card')) {
    card.setAttribute('aria-pressed',card.id === game.id);
  }
}

async function start() {
  const response = await fetch('catalog.json');
  if (!response.ok) throw Error(response.status);
  const games = await response.json();
  for (const game of games) {
    const article = document.createElement('article');
    article.style.backgroundImage = `url("${game.image}")`;
    article.innerHTML = `<button class="card" id="${game.id}" aria-label="Показать игру ${game.name}">
        <strong>${game.name}</strong>${game.genre}
        <span>${icon('win')} ${formats(game).map(type => type.toUpperCase() + ' ' + size(game.files[type])).join(' · ')}</span>
      </button><button class="get" aria-label="Скачать ${game.name}">${icon('download')}</button>`;
    article.querySelector('.get').onclick = () => show(game);
    article.querySelector('.card').onclick = () => {
      select(game);
      if (featured.getBoundingClientRect().top < 0) featured.scrollIntoView({block:'center'});
    };
    document.querySelector('#cards').append(article);
  }
  select(games[0]);
}
start().catch(error => {
  console.error(error);
  featured.innerHTML = 'Не удалось открыть каталог. <a href="https://github.com/denterion/outframe-games/releases">Скачать игры с GitHub</a>';
});
