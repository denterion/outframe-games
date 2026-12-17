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
dialog.onclose = () => content.replaceChildren();

function select(game) {
  document.querySelector('.hero').style.setProperty('--art', `url("${game.image}")`);
  featured.innerHTML = `<span class="label">В центре внимания</span>
    <h2>${game.title}</h2><strong>${game.subtitle}</strong><p>${game.description}</p>
    <ul>${game.features.map((f,i)=>`<li>${icon(['cube','speed','gem'][i])}${f}</li>`).join('')}</ul>
    <a class="primary action" href="${game.files[primary(game)].url}">
    ${icon('download')} Скачать бесплатно (.${primary(game).toUpperCase()}) <span>${size(game.files[primary(game)])}</span></a>
    <div class="system">${icon('win')} Windows x64 · Без регистрации</div>
    <div class="buttons">${game.files.video ? '<button class="watch">▶ &nbsp; Смотреть видео</button>' : ''}
    <button class="more">${game.files.zip && game.files.exe ? 'Скачать ZIP' : 'Подробнее'}</button></div>`;
  featured.querySelector('.more').onclick = () => show(game);
  if (game.files.video) featured.querySelector('.watch').onclick = () => show(game,true);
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
        <span>${icon('win')} ${formats(game).join(' / ').toUpperCase()} · ${size(game.files[primary(game)])}</span>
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
