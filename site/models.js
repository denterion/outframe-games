import * as T from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';

const tau = Math.PI * 2;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const flat = color => new T.MeshBasicMaterial({color});
const lacquer = (color, specular = 0xffffff) =>
  new T.MeshPhongMaterial({color, specular, shininess: 44});

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geometry, material);
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}

function ring(parent, radius, width, material) {
  return mesh(parent, new T.TorusGeometry(radius, width, 10, 96), material);
}

function texture(canvas) {
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshBasicMaterial({map});
}

// Wrap each case in its own printed jacket, including the narrow spine.
async function jacket(pulse) {
  const image = new Image();
  image.src = pulse ? 'pulse.png' : 'arthas.png';
  const mark = new Image();
  mark.src = 'mark.svg';
  await Promise.all([image.decode(), mark.decode(), document.fonts.load('700 26px Unbounded')]);
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  const accent = pulse ? '#6dfffa' : '#f9cd81';
  const h = image.height * (pulse ? .83 : 1);
  const w = h * 768 / 1080;
  const x = pulse ? (image.width-w)/2 : image.width - w;
  ctx.drawImage(image, x, image.height-h, w, h, 0, 0, 768, 1080);
  const shade = ctx.createLinearGradient(0,0,0,1080);
  shade.addColorStop(0,'#06061755');
  shade.addColorStop(.38,'transparent');
  shade.addColorStop(.82,'#050610f5');
  shade.addColorStop(1,'#060613');
  ctx.fillStyle = shade;
  ctx.fillRect(0,0,768,1080);
  ctx.fillStyle = '#090914';
  ctx.fillRect(0,0,768,75);
  ctx.drawImage(mark, 24, 13, 48, 48);
  ctx.fillStyle = '#fff';
  ctx.font = '700 26px Unbounded';
  ctx.fillText('OUTFRAME', 82, 47);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px Arial';
  ctx.fillText('PC   /   WINDOWS', 538, 49);
  ctx.fillStyle = accent;
  ctx.fillRect(0,75,768,5);
  ctx.textAlign = 'center';
  ctx.shadowColor = '#050109';
  ctx.shadowBlur = 20;
  if (pulse) {
    ctx.fillStyle = '#fff';
    ctx.font = 'italic 1000 168px Arial Black, Arial';
    ctx.fillText('PULSE', 374, 798, 670);
    ctx.fillStyle = accent;
    ctx.fillText('SHIFT', 366, 940, 640);
  } else {
    ctx.fillStyle = '#fff2d6';
    ctx.font = 'bold 152px Georgia';
    ctx.fillText('ARTHAS', 384, 822, 682);
    ctx.fillStyle = accent;
    ctx.font = 'bold 58px Georgia';
    ctx.fillText('Ч Е Р Е З   М И Р Ы', 384, 909, 636);
  }
  ctx.shadowBlur = 0;
  ctx.font = 'bold 22px Arial';
  ctx.fillStyle = '#eee';
  ctx.fillText(pulse ? 'Р И Т М   /   А Р К А Д А' : 'Т Р И   Г Л А В Ы    /    0 . 4 . 0', 384, 1024);
  const gloss = ctx.createLinearGradient(0,0,768,0);
  gloss.addColorStop(0,'#ffffff45');
  gloss.addColorStop(.03,'#00000060');
  gloss.addColorStop(.05,'#ffffff24');
  gloss.addColorStop(.3,'transparent');
  gloss.addColorStop(.97,'transparent');
  gloss.addColorStop(1,'#ffffff45');
  ctx.fillStyle = gloss;
  ctx.fillRect(0,0,768,1080);
  return texture(canvas);
}

async function gameCase(group, pulse) {
  const shell = lacquer(0x171625, 0x9294ad);
  const accent = flat(pulse ? 0x77fffd : 0xf3b665);
  mesh(group, new RoundedBoxGeometry(2.42,3.4,.36,3,.066),shell);
  mesh(group, new T.PlaneGeometry(2.33,3.29),await jacket(pulse),0,0,.182);
  const side = pulse ? -1 : 1;
  for (const y of [-1.46,1.43]) {
    mesh(group, new T.BoxGeometry(.012,.026,.26),accent,side*1.21,y);
  }
  const label = document.createElement('canvas');
  label.width = 768;
  label.height = 78;
  const pen = label.getContext('2d');
  pen.fillStyle = '#161322';
  pen.fillRect(0,0,768,78);
  pen.fillStyle = '#fff';
  pen.font = 'italic bold 40px Arial';
  pen.textAlign = 'center';
  pen.fillText(pulse ? 'P U L S E   S H I F T' : 'A R T H A S',384,53);
  const spine = mesh(group, new T.PlaneGeometry(2.76,.255),texture(label),side*1.212);
  spine.rotation.set(0,side*Math.PI/2,Math.PI/2);
  return (time,x,y) => {
    group.rotation.set(.07+y*.16, -side*.49+x*.27, -side*.105 + Math.sin(time*.6)*.025);
    group.position.y = Math.sin(time*1.3+side)*.065;
  };
}

function glow(parent, color, size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const fade = ctx.createRadialGradient(64,64,0,64,64,64);
  fade.addColorStop(0,'white');
  fade.addColorStop(.24,'#ffffff9a');
  fade.addColorStop(1,'#ffffff00');
  ctx.fillStyle = fade;
  ctx.fillRect(0,0,128,128);
  const sprite = new T.Sprite(new T.SpriteMaterial({
    map: new T.CanvasTexture(canvas), blending: T.AdditiveBlending, color, depthWrite:false
  }));
  sprite.scale.setScalar(size);
  parent.add(sprite);
  return sprite;
}

function pulseCore(group) {
  const body = new T.Group();
  group.add(body);
  const violet = lacquer(0x38246f,0xccaaff);
  const dark = lacquer(0x100d2b,0x454998);
  const cyan = flat(0x5ffbff);
  const pink = flat(0xff54dd);
  const shell = new RoundedBoxGeometry(1.58,1.58,1.58,3,.22);
  mesh(body,shell,dark);
  const panel = new RoundedBoxGeometry(1.35,1.35,.105,2,.05);
  const rim = new RoundedBoxGeometry(1.39,1.39,.06,2,.03);
  const face = new RoundedBoxGeometry(1.15,.85,.13,3,.065);
  const eye = new RoundedBoxGeometry(.17,.39,.07,2,.034);
  for (const [rx,ry] of [[0,0],[0,Math.PI/2],[0,-Math.PI/2],[-Math.PI/2,0],[Math.PI/2,0]]) {
    const plate = new T.Group();
    body.add(plate);
    plate.rotation.set(rx,ry,0);
    mesh(plate,rim,ry ? pink : cyan,0,0,.78);
    mesh(plate,panel,violet,0,0,.815);
    if (!rx && !ry) {
      mesh(plate,face,dark,0,.02,.87);
      for (const x of [-.235,.235]) {
        mesh(plate,eye,cyan,x,.04,.95);
        glow(plate,0x00eeff,.73).position.set(x,.04,1.01);
      }
    } else {
      mesh(plate,new T.BoxGeometry(.44,.44,.03),ry ? pink : cyan,0,0,.88).rotation.z = Math.PI/4;
    }
  }
  const path = new T.Group();
  group.add(path);
  const orbit = ring(path,1.8,.013,cyan);
  const outside = ring(path,1.89,.006,pink);
  outside.rotation.x = .055;
  const chip = new T.BoxGeometry(.15,.15,.15);
  for (let i=0;i<12;i++) {
    const a = i*tau/12;
    const c = mesh(orbit,chip,i%3 ? pink : cyan,1.8*Math.sin(a),1.8*Math.cos(a));
    c.rotation.set(a,.56,a);
    c.scale.setScalar(i%3 ? .38 : 1);
  }
  return (t,x,y) => {
    path.rotation.set(1.25,-.2,0);
    path.rotateY(.36);
    orbit.rotation.z = t*.35;
    body.rotation.set(.32+y*.45+Math.sin(t)*.05,-.51+x*.63+Math.sin(t*.8)*.16,-.18);
    group.position.y = Math.sin(t*1.7)*.09;
  };
}

function astrolabe(group) {
  const gold = lacquer(0xbd712c,0xffdb94);
  const light = lacquer(0xf1ba57,0xffeeaa);
  const amber = flat(0xffdf96);
  const outer = ring(group,1.54,.063,gold);
  ring(outer,1.66,.018,light);
  ring(outer,1.42,.012,amber);
  const tick = new T.BoxGeometry(.018,.09,.03);
  const point = new T.OctahedronGeometry(.17);
  for (let i=0;i<72;i++) {
    const angle = tau*i/72;
    const dir = new T.Vector3(Math.cos(angle),Math.sin(angle),0);
    const notch = mesh(outer,tick,i%6 ? light : amber);
    notch.position.copy(dir).multiplyScalar(1.57);
    notch.position.z = .064;
    notch.rotation.z = angle-Math.PI/2;
    if (i%6 === 0) {
      notch.scale.y = 2.45;
      const pin = mesh(outer,point,light);
      pin.position.copy(dir).multiplyScalar(1.68);
      pin.rotation.z = angle;
      pin.scale.set(i%18 ? 1 : 2,.65,.7);
    }
  }
  const meridian = ring(group,1.29,.049,light);
  ring(meridian,1.23,.012,amber);
  const equator = ring(group,1.12,.044,gold);
  ring(equator,1.03,.012,light);
  for (const sign of [-1,1]) {
    mesh(meridian,new T.SphereGeometry(.097,16,12),amber,0,sign*1.29);
    mesh(group,point,gold,0,sign*.91).scale.set(.8,1.4,.8);
  }
  const gem = mesh(group,new T.OctahedronGeometry(.59),lacquer(0x1ab5b7,0xbfffff));
  gem.scale.y = 1.42;
  gem.material.flatShading = true;
  const edges = new T.LineSegments(new T.EdgesGeometry(gem.geometry),new T.LineBasicMaterial({color:0xbffff7}));
  gem.add(edges);
  glow(group,0x16f7e1,2.4).position.z = -.5;
  glow(group,0x4abbbb,.95).position.set(0,0,.6);
  return (t,x,y) => {
    group.rotation.set(.13+y*.43,.24+x*.6+Math.sin(t*.6)*.15,.18);
    outer.rotation.z = t*.08;
    meridian.rotation.set(0,1.02+Math.sin(t*.7)*.31,0,'ZXY');
    meridian.rotation.z = -.62+t*.22;
    equator.rotation.set(1.18,0,.36-t*.25,'ZXY');
    gem.rotation.y = t*.6+.34;
    group.position.y = Math.sin(t*1.3)*.06;
  };
}

export async function mount(slot) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2',{alpha:true,antialias:true});
  if (!context) return;
  const renderer = new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(29,1,.1,30);
  const group = new T.Group();
  scene.add(group, new T.HemisphereLight(0xfffaff,0x8173ca,1.3));
  const pulse = slot.dataset.scene === 'pulse-shift';
  const box = slot.parentElement.classList.contains('case');
  const key = new T.DirectionalLight(0xfff4dd,2.3);
  key.position.set(-4,6,3);
  const edge = new T.DirectionalLight(pulse ? 0xa977ff : 0xffc167,3.2);
  edge.position.set(3,1,-2);
  scene.add(key,edge);
  const update = box ? await gameCase(group,pulse) : pulse ? pulseCore(group) : astrolabe(group);
  const hit = slot.parentElement;
  // The sparks are a single draw call, shared by the website and launcher.
  const positions = [];
  for (let i=0;i<96;i++) {
    const angle=i*2.39996, radius=1.5+(i%17)/12;
    positions.push(Math.cos(angle)*radius,Math.sin(angle)*radius,(i%13)*.17-1.6);
  }
  const field = new T.BufferGeometry();
  field.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const sparks = new T.Points(field,new T.PointsMaterial({color:pulse?0xb7faff:0xffdc90,size:.018,transparent:true,opacity:.8}));
  scene.add(sparks);
  const start = performance.now();
  let tx=0, ty=0, x=0, y=0, visible=false, frame, last=0, entered=-Infinity;
  function draw(ms) {
    const still = motion.matches || document.documentElement.classList.contains('static');
    if(document.hidden || !visible || document.querySelector('dialog[open]')) return;
    if (visible && !still) frame = requestAnimationFrame(draw);
    if (ms-last < (ms-entered<1200 ? 20 : 39)) return;
    last = ms;
    x += (tx-x)*.09;
    y += (ty-y)*.09;
    group.rotation.y = 0;
    update(still ? 0 : ms/1000,still ? 0 : x,still ? 0 : y);
    // Ease the actual model into its resting pose before pointer control takes over.
    const arrival = still ? 0 : Math.pow(1 - Math.min(1, (ms-start)/1050), 3);
    group.rotation.y += arrival * (pulse ? -1 : 1) * (box ? .55 : 2.4);
    const wave=still ? 0 : Math.sin(Math.PI*Math.min(1,(ms-entered)/950));
    group.rotation.y += wave*.26;
    group.scale.setScalar(1 - arrival * .32 + wave*.045);
    sparks.rotation.z=still ? 0 : ms*.00004;
    sparks.scale.setScalar(1+wave*.15);
    renderer.render(scene,camera);
  }
  function refresh() {
    cancelAnimationFrame(frame);
    last = -Infinity;
    draw(performance.now());
  }
  hit.addEventListener('pointerenter',()=>{entered=performance.now()});
  hit.addEventListener('pointermove',event => {
    const bounds = hit.getBoundingClientRect();
    tx = (event.clientX-bounds.left)/bounds.width*2-1;
    ty = (event.clientY-bounds.top)/bounds.height*2-1;
  });
  hit.addEventListener('pointerleave',() => { tx=ty=0; });
  new ResizeObserver(() => {
    const {clientWidth:w,clientHeight:h} = slot;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.4,Math.sqrt(640000/(w*h))));
    renderer.setSize(w,h,false);
    camera.aspect = w/h;
    camera.position.z = box ? Math.max(8.35,5.95/camera.aspect) : Math.max(8.9,8.5/camera.aspect);
    camera.updateProjectionMatrix();
    refresh();
  }).observe(slot);
  new IntersectionObserver(([entry]) => {
    visible=entry.isIntersecting;
    refresh();
    if(visible) slot.classList.add('ready');
  }).observe(slot);
  motion.addEventListener('change',refresh);
  document.addEventListener('visibilitychange',refresh);
  document.addEventListener('scenechange',refresh);
  document.addEventListener('close',refresh,true);
  canvas.addEventListener('webglcontextlost',() => {
    cancelAnimationFrame(frame);
    slot.classList.remove('ready');
  });
  canvas.addEventListener('webglcontextrestored',() => {
    refresh();
    slot.classList.add('ready');
  });
  slot.append(canvas);
}
