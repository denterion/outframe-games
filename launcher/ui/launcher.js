const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>'&#'+c.charCodeAt(0)+';');
const send=(action,id)=>window.ipc.postMessage(JSON.stringify({action,id}));
const paths={
 home:'M3 10 12 3 21 10V21H15V14H9V21H3Z', library:'M3 4H7V20H3ZM11 4V20M15 5L20 20',
 favorites:'M12 21L3 12C-2 4 8 0 12 7C16 0 26 4 21 12Z',downloads:'M12 3V16M6 10L12 16 18 10M3 17V21H21V17',
 news:'M5 10A7 7 0 0119 10V14L21 18H3L5 14ZM10 21H14',
 settings:'M3 7H8M13 7H21M3 17H12M17 17H21M8 5H13V9H8ZM12 15H17V19H12Z',
 search:'M18 10A8 8 0 112 10 8 8 0 0118 10M16 16L22 22',refresh:'M20 5V11H14M20 11A8 8 0 104 15 8 8 0 0019 17',
 left:'M15 5L8 12 15 19',right:'M9 5L16 12 9 19', play:'M6 3L21 12 6 21Z'
};
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>';
const menu={home:'Главная',library:'Библиотека',favorites:'Избранное',news:'Обновления',downloads:'Загрузки',settings:'Настройки'};
const btn=(key,text,id='',cls='',label='',disabled=false)=>'<button data-do="'+key+'" data-id="'+esc(id)+'" class="'+cls+'" '+(label?'aria-label="'+esc(label)+'" title="'+esc(label)+'"':'')+(disabled?' disabled':'')+'>'+text+'</button>';
const mb=n=>(n/1e6).toFixed(n<1e7?1:0)+' МБ';
const time=g=>g.activity.seconds<60?g.activity.seconds+' сек':Math.floor(g.activity.seconds/60)+' мин';
const hero=$('#hero'),page=$('#page'),search=$('input'),dialog=$('dialog');
let games=[],selected,featured,tab='home',active,root='',transfer,notice,slide=0,refreshing=true;
const issues=new Map();
const get=id=>games.find(g=>g.info.id===id);
$('#find').insertAdjacentHTML('afterbegin',icon('search'));
$('[data-do=refresh]').innerHTML=icon('refresh');
$('#settings').innerHTML=icon('settings')+'Настройки';
function motion(){
 document.documentElement.classList.toggle('static',localStorage.getItem('motion')==='off');
 document.dispatchEvent(new Event('scenechange'));
}
motion();
const still=()=>document.documentElement.classList.contains('static')||matchMedia('(prefers-reduced-motion: reduce)').matches;
function toast(message){
 clearTimeout(notice);
 $('#toast').textContent=message;
 $('#toast').hidden=false;
 notice=setTimeout(()=>$('#toast').hidden=true,6500);
}
function like(g){
 return btn('favorite',icon('favorites'),g.info.id,'like'+(g.activity.favorite?' on':''),g.activity.favorite?'Убрать из избранного':'В избранное');
}
function actions(g,more=true){
 const id=g.info.id;
 let primary='';
 if(g.playing)primary='<strong>В игре</strong>';
 else if(active===id)primary=btn('pause','Пауза',id);
 else{
  if(g.ready)primary=btn('play',icon('play')+'Играть',id,'primary');
  if((!g.ready||g.update)&&g.build){
   const label=g.pending?'Продолжить':issues.has(id)?'Повторить':g.update?'Обновить':'Установить';
   primary+=btn('install',label+' · '+mb(g.build.asset.size),id,g.ready?'':'primary','',!!active);
  }else if(!g.ready&&!g.build)primary=btn('refresh',refreshing?'Проверка…':'Повторить',id,'','',refreshing);
 }
 return '<div class="actions">'+primary+(more?btn('details','Об игре',id):btn('trailer','Трейлер ↗',id))+like(g)+'</div>';
}
function shelf(list,empty){
 if(!list.length)return '<div class="empty"><p>'+empty+'</p>'+btn('home','Все игры')+'</div>';
 return '<div class="shelf">'+list.map(g=>{
  const i=g.info;
  const state=g.playing?'В игре':active===i.id?'Скачивается':g.update?'Есть обновление':g.ready?'Установлена':g.pending?'На паузе':'Бесплатно';
  const picture=i.slug==='pulse-shift'?'pulse-cover.jpg':i.image;
  return '<div class="tile"><img src="'+picture+'" alt="">'+btn('details','<b>'+i.name+'</b><small>'+state+' · '+(g.activity.seconds?time(g)+' в игре':i.genre)+'</small>',i.id,'open')+
   '<div class="row">'+(g.ready&&!g.playing&&active!==i.id?btn('play',icon('play'),i.id,'play','Играть'):'')+like(g)+'</div></div>';
 }).join('')+'</div>';
}
function spotlight(g){
 const info=g.info;
 hero.hidden=false;
 let scene=document.getElementById(info.slug);
 if(!scene){
  scene=document.createElement('div');
  scene.className='scene';
  scene.id=info.slug;
  scene.style.setProperty('--art','url("'+info.image+'")');
  scene.style.setProperty('--halo',info.slug==='arthas'?'#ff933c52':'#871af888');
  scene.innerHTML='<div class="model" data-scene="'+info.slug+'" aria-hidden="true"></div>';
  $('#scenes').append(scene);
  if(window.WebGL2RenderingContext)import('./models.js').then(m=>m.mount(scene.firstChild)).catch(e=>console.warn(e));
 }
 for(const s of $('#scenes').children)s.hidden=s!==scene;
 $('.copy').innerHTML='<div class="tags">'+info.genre+'</div><h2>'+info.name+'</h2><small>'+info.subtitle+'</small><p>'+info.description+'</p>'+actions(g,!selected);
 $('.switch').innerHTML=selected?btn('back','← Назад'):'<span>'+(games.indexOf(g)+1)+' / '+games.length+'</span>'+btn('slideLeft',icon('left'),'','','Предыдущая игра')+btn('slideRight',icon('right'),'','','Следующая игра');
}
function releases(list){
 return list.filter(g=>g.build).map(g=>{
  const b=g.build;
  return '<article class="release"><small>'+esc(b.date.slice(0,10))+' · '+esc(b.tag)+'</small><b>'+esc(b.title)+'</b><p>'+esc(b.notes)+'</p>'+(tab==='news'&&!selected?actions(g):'')+'</article>';
 }).join('')||'<p>Для получения новостей обновите каталог.</p>';
}
function details(g){
 const i=g.info;
 return '<div class="shots">'+i.screenshots.map(([src,alt],n)=>btn('shot','<img src="'+src+'" alt="'+esc(alt)+'">',n)).join('')+'</div>'+
 (g.ready?'<div class="row"><small>В игре '+time(g)+(g.activity.last?' · Последний запуск '+new Date(g.activity.last*1000).toLocaleDateString('ru'):'')+'</small>'+btn('folder','Папка игры',i.id)+'</div>':'')+
 '<div class="columns"><section><h2>'+i.storyTitle+'</h2>'+i.story.map(p=>'<p>'+p+'</p>').join('')+'</section><section><h2>Как играть</h2><p>'+i.guide+'</p><dl>'+i.controls.map(([k,a])=>'<div><dt>'+k+'</dt><dd>'+a+'</dd></div>').join('')+'</dl></section></div><h2>Последнее обновление</h2>'+releases([g]);
}
function folder(){
 return '<div class="setting"><b>Папка для новых игр</b><span class="path">'+esc(root)+'</span><p>Установленные игры и начатые загрузки останутся в прежней папке.</p>'+btn('choose','Выбрать папку','','','',!!active)+'</div>';
}
function downloads(){
 return '<div id="progress"></div>'+games.map(g=>{
  const id=g.info.id;
  const note=issues.get(id);
  return '<div class="setting"><b>'+g.info.name+'</b><small class="path">'+esc(g.folder)+'</small>'+
   (note?'<p>'+esc(note)+'</p>':'')+(g.pending&&id!==active?'<p>Сохранено '+mb(g.pending)+' из '+mb(g.build.asset.size)+'</p>':'')+
   actions(g)+(g.ready?btn('folder','Открыть папку',id):'')+'</div>';
 }).join('')+folder();
}
function progress(){
 const t=transfer;
 $('#transfer').hidden=!t;
 if(!t)return;
 const percent=Math.min(100,Math.floor(t.bytes/t.total*100));
 const inner=get(t.id).info.name+' · '+percent+'%<progress value="'+t.bytes+'" max="'+t.total+'"></progress><small>'+esc(t.status)+'</small>';
 $('#transfer').innerHTML=inner;
 if($('#progress'))$('#progress').innerHTML='<b>'+inner+'</b><p>'+mb(t.bytes)+' из '+mb(t.total)+(t.speed?' · '+mb(t.speed)+'/с':'')+'</p>';
}
function render(){
 if(!games.length)return;
 $('[data-do=refresh]').disabled=refreshing||!!active;
 const query=search.value.trim().toLowerCase();
 const installed=games.filter(g=>g.ready).sort((a,b)=>b.activity.last-a.activity.last);
 const liked=games.filter(g=>g.activity.favorite);
 const counts={library:installed.length,favorites:liked.length,downloads:active?1:0,news:games.filter(g=>g.update).length};
 const current=!selected&&!query?tab:'';
 $('nav').innerHTML=Object.keys(menu).slice(0,5).map(k=>btn(k,icon(k)+menu[k]+(counts[k]?'<span>'+counts[k]+'</span>':''),'',current===k?'current':'')).join('');
 $('#quick').innerHTML=[...games].sort((a,b)=>b.activity.last-a.activity.last).map(({info:i})=>btn('details','<img src="'+i.image+'" alt="">'+i.name,i.id,i.id===selected?'current':'')).join('');
 $('#settings').classList.toggle('current',current==='settings');
 $('h1').textContent=query?'Поиск':selected?'Об игре':menu[tab];
 const news=[...games].sort((a,b)=>(b.build?.date||'').localeCompare(a.build?.date||''));
 hero.hidden=!!query||(!selected&&tab!=='home');
 if(query)page.innerHTML=shelf(games.filter(({info:i})=>(i.name+' '+i.genre).toLowerCase().includes(query)),'Ничего не найдено.');
 else if(selected){spotlight(get(selected));page.innerHTML=details(get(selected));}
 else if(tab==='home'){
  spotlight(get(featured));
  page.innerHTML='<h2>Все игры</h2>'+shelf(games)+'<h2>Последние релизы</h2>'+releases(news);
 }else if(tab==='library')page.innerHTML=shelf(installed,'Здесь будут установленные игры.');
 else if(tab==='favorites')page.innerHTML=shelf(liked,'Нажмите на сердце рядом с игрой, чтобы добавить её сюда.');
 else if(tab==='news')page.innerHTML=releases(news);
 else if(tab==='downloads')page.innerHTML=downloads();
 else page.innerHTML=folder()+'<div class="setting row"><div><b>Анимации</b><p>Учитываются системные настройки движения.</p></div>'+btn('motion',localStorage.getItem('motion')==='off'?'Включить':'Отключить')+'</div><p>OUTFRAME Launcher · 2.0.0 · Windows x64</p>';
 progress();
}
function showShot(n){
 const shots=get(selected).info.screenshots;
 slide=(n+shots.length)%shots.length;
 const [src,alt]=shots[slide];
 $('#shot').src=src;$('#shot').alt=alt;
 $('footer span').textContent=(slide+1)+' / '+shots.length+' · '+alt;
 if(!dialog.open)dialog.showModal();
}
dialog.onkeydown=e=>{
 if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();showShot(slide+(e.key==='ArrowRight'?1:-1));}
};
search.oninput=()=>{selected=null;render();$('#scroll').scrollTop=0;};
document.addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(!button)return;
 const {do:cmd,id}=button.dataset;
 if(Object.hasOwn(menu,cmd)){selected=null;tab=cmd;search.value='';}
 else if(cmd==='details'){selected=id;search.value='';}
 else if(cmd==='back'){selected=null;}
 else if(cmd==='motion'){localStorage.setItem('motion',localStorage.getItem('motion')==='off'?'on':'off');motion();}
 else if(cmd==='slideLeft'||cmd==='slideRight'){
  featured=games[(games.indexOf(get(featured))+(cmd==='slideLeft'?-1:1)+games.length)%games.length].info.id;
 }else if(cmd==='shot')return showShot(Number(id));
 else if(cmd==='next'||cmd==='prev')return showShot(slide+(cmd==='next'?1:-1));
 else if(cmd==='close')return dialog.close();
 else{
  if(cmd==='install')issues.delete(id);
  send(cmd,id);return;
 }
 render();
 const scroll=$('#scroll');
 scroll.scrollTop=0;
 scroll.classList.remove('enter');
 requestAnimationFrame(()=>requestAnimationFrame(()=>scroll.classList.add('enter')));
});
page.onpointermove=e=>{
 const card=e.target.closest('.tile');
 if(!card||still())return;
 const box=card.getBoundingClientRect();
 card.style.setProperty('--y',((e.clientX-box.left)/box.width-.5)*8+'deg');
 card.style.setProperty('--x',((e.clientY-box.top)/box.height-.5)*-8+'deg');
};
page.onpointerout=e=>{
 const card=e.target.closest('.tile');
 if(card&&!card.contains(e.relatedTarget))card.removeAttribute('style');
};
window.receive=v=>{
 if(v.type==='state'){
  games=v.games;root=v.root;active=v.active;
  featured??=[...games].sort((a,b)=>b.activity.last-a.activity.last)[0].info.id;
  render();
 }else if(v.type==='progress'){transfer=v;progress();}
 else if(v.type==='finished'){
  transfer=null;
  if(v.message!=='Игра установлена')issues.set(v.id,v.message);
  toast(v.message);
 }else if(v.type==='error')toast(v.message);
 else{
  refreshing=v.type==='refreshing';
  const online=v.type==='online';
  $('#network').textContent=refreshing?'Проверяем версии…':online?'Каталог обновлён':'Нет связи с каталогом';
  $('#network').classList.toggle('online',online);
  $('#network').title=v.message||'';
  $('[data-do=refresh]').disabled=refreshing||!!active;
 }
};
send('init');
