import {localInfluence,dogDeformation} from './deformation.js';
import {contactReaction,StrokeMeter,reactionText,paddedHit} from './reactions.js';
import { SoftBody } from './soft-body.js';
import { CatRenderer } from './renderer.js';
import { mapContact, touchOffset, headPoint } from './interaction.js';
const $ = (s) => document.querySelector(s);
const canvas = $('#cat'), renderer = new CatRenderer(canvas), ctx = renderer.ctx, stage = $('#stage');
const tissue = new SoftBody();
const hand = $('#hand'), particles = $('#particles');
const furCanvas=document.createElement('canvas');furCanvas.id='fur-overlay';furCanvas.setAttribute('aria-hidden','true');stage.append(furCanvas);const furCtx=furCanvas.getContext('2d');
const defaults = { size: 96, width: 100, night: false, name: 'シトリン', character: 'real', profiles: {}, touchMode:'direct', background:'tatami' };
let saved = {}; try { saved = JSON.parse(localStorage.getItem('my-cat-settings') || '{}'); } catch {}
const settings = { ...defaults, ...saved };
// Apply the owner's supplied name once; future edits remain editable.
if(!settings.dogLargeApplied){settings.profiles={...settings.profiles,dog:{size:115,width:100}};if(settings.character==='dog'){settings.size=115;settings.width=100;}settings.dogLargeApplied=true;}
if(!settings.citrinNameApplied){settings.name='シトリン';settings.citrinNameApplied=true;}
if(!['real','a','b','dog'].includes(settings.character))settings.character='real';
if(!['direct','offset'].includes(settings.touchMode))settings.touchMode='direct';
const backgrounds={
  tatami:{label:'畳',color:'#b2ab79'},
  'old-tatami':{label:'年季の入った畳',color:'#b29a64'},
  pink:{label:'ピンクの絨毯',color:'#ddb3c0'},
  wood:{label:'フローリング',color:'#c89e75'},
  blanket:{label:'ブランケット',color:'#bac6cc'},
  zabuton:{label:'抹茶色の座布団',color:'#29452e'}
};
if(!Object.hasOwn(backgrounds,settings.background))settings.background='tatami';
const sceneImage=$('#scene-background');
function updateBackground(announce=false){
  const key=settings.background,choice=backgrounds[key];
  stage.dataset.background=key;
  stage.style.setProperty('--scene-color',choice.color);
  for(const b of document.querySelectorAll('[data-background-choice]'))b.setAttribute('aria-pressed',String(b.dataset.backgroundChoice===key));
  if(sceneImage.dataset.scene!==key){sceneImage.dataset.scene=key;sceneImage.hidden=false;sceneImage.src=window.__asset('assets/backgrounds/'+key+'.webp');}
  if(announce)$('#background-status').textContent=choice.label+'に切り替えました';
}
sceneImage.addEventListener('load',()=>{sceneImage.hidden=false;});
sceneImage.addEventListener('error',()=>{sceneImage.hidden=true;$('#background-status').textContent='背景画像を読み込めませんでした。再読み込みしてください。';});
for(const button of document.querySelectorAll('[data-background-choice]'))button.addEventListener('click',()=>{
  endPointer();settings.background=button.dataset.backgroundChoice;persist();updateBackground(true);
});
const characters={
  real:{label:'うちの猫',headX:260,neckX:425,tailX:1130,fitWidth:1536,files:{back:'real-photo-back',belly:'real-photo-belly'}},
  a:{label:'ねこA',headX:650,neckX:760,tailX:950,fitWidth:640,files:{back:'a-back',belly:'a-belly'}},
  dog:{label:'サモエド',headX:330,neckX:500,tailX:1200,fitWidth:1100,files:{back:'samoyed',belly:'samoyed'}},
  b:{label:'ねこB',headX:650,neckX:760,tailX:950,fitWidth:640,files:{back:'b-back',belly:'b-belly'}}
};
const state = { pose: 'back', amount: 0, x: 650, y: 220, dx: 0, dy: 0, tail: 0, pointer: false, head: false, keyContact: 0, lastPet: 0, lastHeart: 0, sound: false, loaded: false, custom: {back:false, belly:false} };
const imageSets={real:{},a:{},b:{},dog:{}},baseSets={real:{},a:{},b:{},dog:{}},customSets={dog:{back:false,belly:false},real:{back:false,belly:false},a:{back:false,belly:false},b:{back:false,belly:false}};

const hitMasks=new WeakMap();let furTiles=[];
function prepareFur(image){
 const source=document.createElement('canvas');source.width=1536;source.height=512;source.getContext('2d').drawImage(image,0,0,1536,512);
 furTiles=[];for(let y=40;y<490;y+=38)for(let x=220;x<1420;x+=42){
  if(imageAlpha(image,x,y)<245)continue;
  const tile=document.createElement('canvas');tile.width=64;tile.height=64;const c=tile.getContext('2d');c.drawImage(source,x-32,y-32,64,64,0,0,64,64);c.globalCompositeOperation='destination-in';const mask=c.createRadialGradient(32,32,6,32,32,31);mask.addColorStop(0,'#fff');mask.addColorStop(1,'#fff0');c.fillStyle=mask;c.fillRect(0,0,64,64);furTiles.push({tile,x,y});
 }
}

const expressions={real:{},a:{},b:{}},strokeMeter=new StrokeMeter();
let reaction={kind:'idle',until:0,lastSound:-3000};
function resetReaction(){reaction.kind='idle';reaction.until=0;strokeMeter.reset();$('#reaction-bubble').hidden=true;stage.dataset.reaction='idle';}
function positionBubble(){
 const bubble=$('#reaction-bubble');if(bubble.hidden)return;
 if(!['a','b'].includes(settings.character)){bubble.style.top='19%';bubble.style.left='50%';return;}
 const scale=viewport.scale*settings.size/100,headX=viewport.width/2+(anatomy.headX-768)*Math.cos(viewport.angle)*scale;
 const headY=viewport.centerY+(anatomy.headX-768)*Math.sin(viewport.angle)*scale;
 const headTop=headY-190*scale,bubbleHeight=bubble.offsetHeight||46;
 bubble.style.top=Math.max(58,headTop-bubbleHeight-40)+'px';
 const half=(bubble.offsetWidth||150)/2;bubble.style.left=Math.max(half+12,Math.min(viewport.width-half-12,headX))+'px';
}
function react(kind,now){reaction.kind=kind;reaction.until=now+(kind==='bad'?1350:950);stage.dataset.reaction=kind;const bubble=$('#reaction-bubble');bubble.hidden=false;const text=reactionText(settings.character,kind);if(bubble.textContent!==text)bubble.textContent=text;positionBubble();$('#mood').textContent=kind==='bad'?'ちょっと、いや！':kind==='blush'?'ぽっ…':'きもちよさそう';if(kind==='bad'&&now-reaction.lastSound>2000){reaction.lastSound=now;playProtest();} }
function reactionImage(){if(state.custom[state.pose]||reaction.kind==='idle')return images[state.pose];return expressions[settings.character]?.[state.pose]?.[reaction.kind]||images[state.pose];}
let images=imageSets[settings.character],baseImages=baseSets[settings.character];state.custom=customSets[settings.character];
let anatomy=characters[settings.character];tissue.neckX=anatomy.neckX;tissue.localRadius=settings.character==='real'?190:['a','b'].includes(settings.character)?135:0;
let viewport = { width: 0, height: 0, scale: 1, angle: 0 }, frameTime = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function persist() { try { localStorage.setItem('my-cat-settings', JSON.stringify(settings)); } catch {} }
function loadImage(src) { src=window.__asset(src); return new Promise((resolve, reject) => { const im = new Image(); im.onload = () => resolve(im); im.onerror = reject; im.src = src; }); }
function updateLabels() {
  tissue.localRadius=settings.character==='real'?190:['a','b'].includes(settings.character)?135:0;
  updateBackground();
  if(settings.character==='dog')state.pose='back';
  for(const b of document.querySelectorAll('[data-pose]')){b.hidden=settings.character==='dog'&&b.dataset.pose==='belly';b.disabled=b.hidden;b.textContent=b.dataset.pose==='back'?(settings.character==='dog'?'ふせ':'おせなか'):'ヘソ天';const active=b.dataset.pose===state.pose;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}
  $('#pose-label').textContent=settings.character==='dog'?'ふせ':state.pose==='back'?'おせなか':'ヘソ天';
  $('#cat-name').textContent = settings.character==='real'?(settings.name || 'うちの猫'):anatomy.label;
  canvas.setAttribute('aria-label',settings.character==='dog'?'サモエドの毛をなでる。指でなぞるかスペースキー。':(state.pose==='back'?'背中':'お腹')+'をなでる猫。Hキーで頭を包む。');
  stage.dataset.character=settings.character;
  stage.dataset.touchMode=settings.touchMode;
  for(const button of document.querySelectorAll('[data-touch-mode]'))button.setAttribute('aria-pressed',String(button.dataset.touchMode===settings.touchMode));
  $('#touch-explanation').textContent=settings.touchMode==='offset'?'指より少し上が撫で位置。猫を隠さずに遊べます':'触ったところを、そのままなでる';
  $('#touch-hint span').textContent=settings.touchMode==='offset'?'撫でたい場所の、少し下を触ってみて':(settings.character==='dog'?'毛並みにそって、ふさふさ':'背中をなでる · 頭は包んで、わしゃわしゃ');
  $('#sample-badge').hidden = true;
  $('#sample-badge').textContent='';
  for (const key of ['size', 'width']) { $('#'+key).value = settings[key]; $('#'+key+'-out').textContent = settings[key]+'%'; }
  document.body.classList.toggle('night', settings.night);
  $('#night').setAttribute('aria-pressed', String(settings.night));
  $('#name-input').value = settings.name;
  $('#name-input').closest('label').hidden=settings.character!=='real';
  $('#belly-preview').closest('label').hidden=settings.character==='dog';
  $('#photo-dialog h2').textContent=settings.character==='real'?'うちの子にする':anatomy.label+'の画像';
  for(const b of document.querySelectorAll('[data-character]')){const active=b.dataset.character===settings.character;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}
  for (const pose of ['back','belly']) $('#'+pose+'-preview').style.backgroundImage = `url("${images[pose]?.src || window.__asset('assets/'+pose+'.webp')}")`;
}
function measure() {
  const rect = stage.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.7);
  const offset=settings.touchMode==='offset'?touchOffset(rect.height):0,availableHeight=rect.height-offset*.65;
  const rotated = ['a','b'].includes(settings.character);
  canvas.width = Math.round(rect.width*dpr); canvas.height = Math.round(rect.height*dpr);furCanvas.width=canvas.width;furCanvas.height=canvas.height;
  const angle=!rotated?0:(state.pose==='back'?-Math.PI/2:Math.PI/2);
  viewport = { width:rect.width, height:rect.height,centerY:rect.height/2-offset*.32, dpr, angle, scale:settings.character==='dog'?Math.min(rect.width*1.10/1000,availableHeight*1.10/480):rotated?Math.min(rect.width*.83/512,availableHeight*.80/anatomy.fitWidth):Math.min(rect.width*.94/anatomy.fitWidth,availableHeight*.77/512) };
  $('#touch-target').style.setProperty('--touch-offset',offset+'px');positionBubble();
}
new ResizeObserver(measure).observe(stage);
function toCat(x,y) {
  const {width,height,scale,angle} = viewport, s = scale*settings.size/100;
  const px=x-width/2, py=y-viewport.centerY;
  return {x:(px*Math.cos(angle)+py*Math.sin(angle))/s+768,y:(-px*Math.sin(angle)+py*Math.cos(angle))/s/(settings.width/100)+256};
}
function imageAlpha(image,x,y){
  if(x<0||x>=1536||y<0||y>=512)return 0;
  let pixels=hitMasks.get(image);
  if(!pixels){const buffer=document.createElement('canvas');buffer.width=384;buffer.height=128;const c=buffer.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0,384,128);pixels=c.getImageData(0,0,384,128).data;hitMasks.set(image,pixels);}
  return pixels[(Math.floor(y/4)*384+Math.floor(x/4))*4+3];
}
function hitsCat(pos){const radius=Math.min(100,(state.pointer?24:18)/Math.max(.08,viewport.scale*settings.size/100));return paddedHit((x,y)=>imageAlpha(images[state.pose],x,y),pos.x,pos.y,radius);}
function hitsHead(pos){
  return hitsCat(pos)&&Math.abs(pos.x-anatomy.headX)<180&&pos.y>45&&pos.y<465;
}
function warp(x,y,t,part='full') {
 if(settings.character==='dog')return dogDeformation(x,y,tissue.input,tissue.sample(x,y),state.amount,t,reducedMotion,settings.width/100);
 // The texture follows local contact forces only; no automatic breathing, paws or tail sway.
 const [dx,dy]=reducedMotion?[0,0]:tissue.sample(x,y);
 return [x+dx,256+(y+dy-256)*settings.width/100];
}

function warpHead(x,y,t){
  const [bodyX,bodyY]=reducedMotion?[0,0]:tissue.sample(anatomy.neckX,256);
  return headPoint(x,y,{cx:anatomy.headX,grip:tissue.grip,dx:state.dx,dy:state.dy,time:t,bodyX,bodyY,reduced:reducedMotion,width:settings.width/100});
}
function triangle(image,s0,s1,s2,d0,d1,d2){
  const den=s0[0]*(s1[1]-s2[1])+s1[0]*(s2[1]-s0[1])+s2[0]*(s0[1]-s1[1]);
  if(!den)return;
  const a=(d0[0]*(s1[1]-s2[1])+d1[0]*(s2[1]-s0[1])+d2[0]*(s0[1]-s1[1]))/den;
  const c=(d0[0]*(s2[0]-s1[0])+d1[0]*(s0[0]-s2[0])+d2[0]*(s1[0]-s0[0]))/den;
  const e=(d0[0]*(s1[0]*s2[1]-s2[0]*s1[1])+d1[0]*(s2[0]*s0[1]-s0[0]*s2[1])+d2[0]*(s0[0]*s1[1]-s1[0]*s0[1]))/den;
  const b=(d0[1]*(s1[1]-s2[1])+d1[1]*(s2[1]-s0[1])+d2[1]*(s0[1]-s1[1]))/den;
  const d=(d0[1]*(s2[0]-s1[0])+d1[1]*(s0[0]-s2[0])+d2[1]*(s1[0]-s0[0]))/den;
  const f=(d0[1]*(s1[0]*s2[1]-s2[0]*s1[1])+d1[1]*(s2[0]*s0[1]-s0[0]*s2[1])+d2[1]*(s0[0]*s1[1]-s1[0]*s0[1]))/den;
  // Overlap neighboring clips by a fraction of a pixel to prevent antialiasing seams.
  const cx=(d0[0]+d1[0]+d2[0])/3,cy=(d0[1]+d1[1]+d2[1])/3;
  const expand=p=>{const len=Math.hypot(p[0]-cx,p[1]-cy)||1;return[p[0]+(p[0]-cx)/len*.8,p[1]+(p[1]-cy)/len*.8];};
  ctx.save();ctx.beginPath();ctx.moveTo(...expand(d0));ctx.lineTo(...expand(d1));ctx.lineTo(...expand(d2));ctx.closePath();ctx.clip();ctx.transform(a,b,c,d,e,f);ctx.drawImage(image,0,0,1536,512);ctx.restore();
}
function draw(t) {
  requestAnimationFrame(draw);
  if(document.hidden || t-frameTime<16 || !state.loaded)return;
  const dt=frameTime?Math.min((t-frameTime)/1000,.05):1/60;frameTime=t;
  if(t>reaction.until&&reaction.kind!=='idle')resetReaction();
  const contact=(state.pointer||t<state.keyContact)&&reaction.kind!=='bad';
  tissue.step(dt,{contact,head:state.head,belly:state.pose==='belly'});
  if(state.head&&contact){state.amount=Math.max(state.amount,.7);state.lastPet=t;}
  const {width,height,scale,dpr,angle}=viewport;
  // One continuous texture and mesh: no detached face, duplicate paws or exposed seams.
  const jobs=[{image:reactionImage(),part:'full'}];
  for(let layerIndex=0;layerIndex<jobs.length;layerIndex++){
  const job=jobs[layerIndex],deform=job.part==='head'?(x,y)=>warpHead(x,y,t):(x,y)=>warp(x,y,t,job.part);
  if(renderer.gl){
    renderer.draw(job.image,viewport,settings.size,deform,(x,y)=>{
      if(settings.character==='dog'||job.part==='head')return 1;
      const dx=x-tissue.input.x,dy=y-tissue.input.y;
      const dent=Math.exp(-(dx*dx/9000+dy*dy/6500));
      const ridge=Math.exp(-((dx-25)**2/10000+(dy+25)**2/8000));
      const near=localInfluence(dx,dy,tissue.localRadius||135);
      return 1+near*tissue.pressure*(state.head?.045:.11)*(ridge-dent*1.3);
    },settings.night,layerIndex===0);
  }else{
  ctx.setTransform(dpr,0,0,dpr,0,0);if(layerIndex===0)ctx.clearRect(0,0,width,height);
  ctx.translate(width/2,viewport.centerY);ctx.rotate(angle);ctx.scale(scale*settings.size/100,scale*settings.size/100);ctx.translate(-768,-256);
  ctx.globalAlpha=1;
  const im=job.image;
  const cols=24,rows=8,points=[];
  for(let y=0;y<=rows;y++){const line=[];for(let x=0;x<=cols;x++)line.push(deform(x*1536/cols,y*512/rows));points.push(line);}
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const x0=x*64,x1=(x+1)*64,y0=y*64,y1=(y+1)*64;
    triangle(im,[x0,y0],[x1,y0],[x0,y1],points[y][x],points[y][x+1],points[y+1][x]);
    triangle(im,[x1,y0],[x1,y1],[x0,y1],points[y][x+1],points[y+1][x+1],points[y+1][x]);
  }
  }
  }
  drawFur(t);
  const decay=Math.exp(-dt*4);state.amount*=decay;state.dx*=decay;state.dy*=decay;state.tail*=Math.exp(-dt*2.3);
  const grip=state.head&&contact;
  hand.classList.toggle('gripping',grip);$('#grip-hand').classList.toggle('visible',grip&&hand.classList.contains('visible'));
  if(t-state.lastPet>3200 && state.lastPet){$('#mood').textContent='のんびりしています';$('#live-message').textContent='';}
  if(audio)audio.envelope.gain.setTargetAtTime(state.sound && reaction.kind!=='bad' && settings.character!=='dog' ? .025+state.amount*(grip?.23:.16) : 0,audio.context.currentTime,.2);
}
function drawFur(t){
 const {width,dpr,scale}=viewport;furCtx.setTransform(1,0,0,1,0,0);furCtx.clearRect(0,0,furCanvas.width,furCanvas.height);
 if(settings.character!=='dog'||reducedMotion||state.amount<.02)return;
 const s=scale*settings.size/100;furCtx.setTransform(dpr,0,0,dpr,0,0);furCtx.translate(width/2,viewport.centerY);furCtx.scale(s,s);furCtx.translate(-768,-256);furCtx.lineWidth=1.15;furCtx.lineCap='round';
 for(const f of furTiles){const dx=f.x-tissue.input.x,dy=f.y-tissue.input.y,near=Math.exp(-(dx*dx/15500+dy*dy/10500));if(near<.04)continue;const a=near*state.amount,sway=Math.sin(t*.022+f.x*.06+f.y*.07)*a*2.2;furCtx.globalAlpha=Math.min(1,a*1.1);furCtx.drawImage(f.tile,f.x-32+sway,f.y-32-Math.abs(sway)*.55);}
 furCtx.globalAlpha=1;
 for(let i=0;i<100;i++){
  const x=tissue.input.x+Math.sin(i*2.399)*Math.sqrt(i/100)*140,y=tissue.input.y+Math.cos(i*2.399)*Math.sqrt(i/100)*100;
  if(imageAlpha(images.back,x,y)<230)continue;
  const [px,py]=warp(x,y,t),sway=Math.sin(t*.018+i)*5*state.amount;
  furCtx.strokeStyle='rgba(255,255,255,'+(.2*state.amount)+')';furCtx.beginPath();furCtx.moveTo(px,py);furCtx.quadraticCurveTo(px+7+sway,py-4,px+14+sway,py-2);furCtx.stroke();
 }
}
function showHeart(x,y){
  if(reducedMotion || performance.now()-state.lastHeart<700)return;
  state.lastHeart=performance.now();const el=document.createElement('span');el.className='heart';el.textContent='♡';el.style.left=(x+15)+'px';el.style.top=(y-28)+'px';particles.append(el);setTimeout(()=>el.remove(),1600);
}
function pet(x,y,previous){
  const pos=toCat(x,y);
  if(!hitsCat(pos))return;
  const now=performance.now();
  const rough=strokeMeter.sample(pos.x,pos.y,now,anatomy.fitWidth);
  const kind=contactReaction(settings.character,state.pose,pos.x,pos.y,rough);
  react(kind,now);
  const old=previous?toCat(previous.x,previous.y):pos;
  state.x=pos.x;state.y=pos.y;state.dx=Math.max(-32,Math.min(32,pos.x-old.x));state.dy=Math.max(-32,Math.min(32,pos.y-old.y));
  state.amount=Math.min(1,state.amount+.18);state.lastPet=performance.now();
  if(pos.x>anatomy.neckX+45)state.head=false;
  tissue.touch(pos.x,pos.y,state.dx,state.dy,state.head?.7:1);
  const tail=pos.x>anatomy.tailX;
  if(tail)state.tail=Math.min(150,Math.max(-30,state.tail+Math.max(3,state.dx)*1.5));
  $('#mood').textContent=state.head?'頭をあずけて、ごきげん':tail?'しっぽ、ゆらゆら':state.pose==='belly'?'おなか、もふもふ':'きもちよさそう';
  $('#live-message').textContent=state.head?'わしゃ、わしゃ。':tail?'ゆら、ゆら。':state.sound?'ごろごろ…':'すり、すり。';
  $('#touch-hint').classList.add('hide');if(kind!=='bad')showHeart(x,y);
  $('#mood').textContent=kind==='bad'?'ちょっと、いや！':kind==='blush'?'ぽっ…':settings.character==='dog'?'毛が、ふさふさ':'きもちよさそう';
  $('#live-message').textContent=reactionText(settings.character,kind);
  if(state.sound && audio?.context.state==='suspended')audio.context.resume().catch(()=>{});
}
let previousPointer=null;
function pointerPosition(e){const r=stage.getBoundingClientRect();return mapContact({x:e.clientX-r.left,y:e.clientY-r.top},settings.touchMode,touchOffset(r.height));}
function moveHand(p){for(const h of [hand,$('#grip-hand'),$('#touch-target')]){h.style.left=p.x+'px';h.style.top=p.y+'px';}hand.classList.add('visible');$('#touch-target').classList.add('visible');}
canvas.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse' && e.button!==0)return;
  const p=pointerPosition(e),pos=toCat(p.x,p.y);if(!hitsCat(pos))return;
  canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);state.pointer=true;
  state.head=hitsHead(pos);moveHand(p);pet(p.x,p.y);previousPointer=p;e.preventDefault();
});
canvas.addEventListener('pointermove',e=>{const p=pointerPosition(e);moveHand(p);if(state.pointer)pet(p.x,p.y,previousPointer);previousPointer=p;});
function endPointer(){strokeMeter.reset();state.pointer=false;state.head=false;state.keyContact=0;previousPointer=null;hand.classList.remove('visible','gripping');$('#grip-hand').classList.remove('visible');$('#touch-target').classList.remove('visible');}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',endPointer);
canvas.addEventListener('pointerleave',()=>{if(!state.pointer){hand.classList.remove('visible');$('#touch-target').classList.remove('visible');}});
canvas.addEventListener('lostpointercapture',endPointer);
canvas.addEventListener('keydown',e=>{
  if(!['Space','KeyT','KeyH'].includes(e.code))return;e.preventDefault();
  state.head=e.code==='KeyH';state.keyContact=performance.now()+450;
  const x=e.code==='KeyT'?anatomy.tailX+(settings.character==='real'?120:35):state.head?anatomy.headX:800,y=256,{scale,angle,width,height}=viewport,s=scale*settings.size/100;
  const p={x:width/2+(x-768)*s*Math.cos(angle),y:viewport.centerY+(x-768)*s*Math.sin(angle)+(y-256)*s};
  moveHand(p);pet(p.x,p.y,{x:p.x-12,y:p.y-4});clearTimeout(keyHandTimer);keyHandTimer=setTimeout(endPointer,600);
});let keyHandTimer;
for(const button of document.querySelectorAll('[data-touch-mode]'))button.addEventListener('click',()=>{
  endPointer();settings.touchMode=button.dataset.touchMode;persist();updateLabels();measure();$('#touch-hint').classList.remove('hide');
});
for(const button of document.querySelectorAll('[data-character]'))button.addEventListener('click',()=>{
  if(!state.loaded)return;
  resetReaction();
  settings.profiles[settings.character]={size:settings.size,width:settings.width};
  settings.character=button.dataset.character;anatomy=characters[settings.character];tissue.neckX=anatomy.neckX;
  images=imageSets[settings.character];baseImages=baseSets[settings.character];state.custom=customSets[settings.character];
  Object.assign(settings,settings.profiles[settings.character]||{size:settings.character==='dog'?115:settings.character==='b'?94:96,width:100});
  endPointer();state.keyContact=0;state.amount=0;state.tail=0;state.lastPet=0;tissue.reset();
  $('#mood').textContent='のんびりしています';$('#live-message').textContent='';persist();updateLabels();measure();
});
for(const button of document.querySelectorAll('[data-pose]'))button.addEventListener('click',()=>{
  resetReaction();state.pose=button.dataset.pose;state.amount=0;state.tail=0;state.lastPet=0;endPointer();tissue.reset();
  for(const b of document.querySelectorAll('[data-pose]')){const active=b===button;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}
  $('#pose-label').textContent=state.pose==='back'?'おせなか':'ヘソ天';$('#mood').textContent='のんびりしています';$('#live-message').textContent='';
  canvas.setAttribute('aria-label',(state.pose==='back'?'背中':'お腹')+'をなでる猫。指でなぞるか、スペースキーでなでる。Hキーで頭を包む。Tキーでしっぽ。');updateLabels();measure();
});
$('#settings-toggle').addEventListener('click',()=>{const open=$('#settings').hidden;$('#settings').hidden=!open;$('#settings-toggle').setAttribute('aria-expanded',String(open));});
for(const key of ['size','width'])$('#'+key).addEventListener('input',e=>{settings[key]=Number(e.target.value);$('#'+key+'-out').textContent=settings[key]+'%';persist();});
$('#reset-settings').addEventListener('click',()=>{settings.size=96;settings.width=100;updateLabels();persist();});
$('#night').addEventListener('click',()=>{settings.night=!settings.night;persist();updateLabels();});
document.addEventListener('fullscreenchange',()=>$('#fullscreen').setAttribute('aria-label',document.fullscreenElement?'全画面を終了':'全画面にする'));
function fallbackFullscreen(){const on=stage.classList.toggle('expanded');document.body.classList.toggle('expanded-open',on);$('#fullscreen').setAttribute('aria-label',on?'全画面を終了':'全画面にする');measure();}
$('#fullscreen').addEventListener('click',async()=>{
  if(stage.classList.contains('expanded')){fallbackFullscreen();return;}
  try{if(document.fullscreenElement)await document.exitFullscreen();else if(stage.requestFullscreen)await stage.requestFullscreen();else fallbackFullscreen();}catch{fallbackFullscreen();}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&stage.classList.contains('expanded'))fallbackFullscreen();});
let audio,hissBuffer;
const hissBytes=window.__assetBytes('assets/cat-hiss-only.mp3');hissBytes.catch(()=>{});

function playProtest(){
 if(!state.sound||!audio)return;
 const c=audio.context,t=c.currentTime;c.resume().catch(()=>{});
 if(settings.character==='real'){
  if(!hissBuffer)return;
  const n=c.createBufferSource(),gain=c.createGain();n.buffer=hissBuffer;gain.gain.value=.7;n.connect(gain).connect(c.destination);n.start(t);return;
 }
 const gain=c.createGain();gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.18,t+.035);gain.gain.exponentialRampToValueAtTime(.001,t+.55);gain.connect(c.destination);
 const o=c.createOscillator(),f=c.createBiquadFilter();o.type='sawtooth';o.frequency.setValueAtTime(settings.character==='dog'?170:680,t);o.frequency.exponentialRampToValueAtTime(settings.character==='dog'?100:340,t+.48);f.type='lowpass';f.frequency.value=1600;o.connect(f).connect(gain);o.start(t);o.stop(t+.55);
}

function createPurr(){
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('unsupported');
  const context=new Audio(),buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate),data=buffer.getChannelData(0);let last=0;
  for(let i=0;i<data.length;i++){last=(last+Math.random()*.06-.03)/1.025;data[i]=last*5;}
  const noise=context.createBufferSource();noise.buffer=buffer;noise.loop=true;
  const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=240;
  const tremolo=context.createGain();tremolo.gain.value=.5;
  const lfo=context.createOscillator(),lfoGain=context.createGain();lfo.frequency.value=26;lfoGain.gain.value=.42;lfo.connect(lfoGain).connect(tremolo.gain);
  const envelope=context.createGain();envelope.gain.value=0;
  noise.connect(filter).connect(tremolo).connect(envelope).connect(context.destination);noise.start();lfo.start();
  return{context,envelope};
}
$('#sound').addEventListener('click',async()=>{
  try{if(!audio)audio=createPurr();await audio.context.resume();if(!hissBuffer){try{hissBuffer=await audio.context.decodeAudioData((await hissBytes).slice(0));}catch{}}state.sound=!state.sound;$('#sound').setAttribute('aria-pressed',String(state.sound));$('#sound').setAttribute('aria-label','音を'+(state.sound?'オフ':'オン')+'にする');$('#sound span').textContent=state.sound?'音 ON':'音 OFF';if(!state.sound)audio.envelope.gain.setTargetAtTime(0,audio.context.currentTime,.1);}
  catch{$('#live-message').textContent='このブラウザでは音を再生できません';}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){endPointer();audio?.context.suspend().catch(()=>{});}else if(state.sound)audio?.context.resume().catch(()=>{});});
// Photo replacements are local to the browser; default production assets stay separate.
let database;
function openDb(){return new Promise((resolve,reject)=>{const req=indexedDB.open('uchi-no-neko',1);req.onupgradeneeded=()=>req.result.createObjectStore('photos');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function dbRequest(mode,key,value){return new Promise((resolve,reject)=>{const tx=database.transaction('photos',mode),store=tx.objectStore('photos');const req=mode==='readonly'?store.get(key):value===null?store.delete(key):store.put(value,key);let result;req.onsuccess=()=>result=req.result;tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
$('#photo-open').addEventListener('click',()=>{$('#upload-status').textContent='';$('#photo-dialog').showModal();});
$('#photo-done').addEventListener('click',()=>$('#photo-dialog').close());
$('#photo-dialog').addEventListener('click',e=>{if(e.target===$('#photo-dialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
$('#name-input').addEventListener('input',e=>{settings.name=e.target.value;persist();$('#cat-name').textContent=settings.name||'うちのねこ';});
for(const input of document.querySelectorAll('[data-upload]'))input.addEventListener('change',async()=>{
  const file=input.files[0],pose=input.dataset.upload;if(!file)return;
  if(file.size>25*1024*1024){$('#upload-status').textContent='写真は25MB以下で選んでください。';input.value='';return;}
  $('#upload-status').textContent='写真を準備しています…';
  let url;
  try{
    url=URL.createObjectURL(file);const im=await loadImage(url),normalized=document.createElement('canvas');normalized.width=1536;normalized.height=512;
    const c=normalized.getContext('2d'),s=Math.min(1536/im.width,512/im.height),w=im.width*s,h=im.height*s;c.drawImage(im,(1536-w)/2,(512-h)/2,w,h);
    const value=normalized.toDataURL('image/webp',.9);
    images[pose]=await loadImage(value);state.custom[pose]=true;
    let stored=false;try{if(!database)database=await openDb();await dbRequest('readwrite',settings.character+':'+pose,value);stored=true;}catch{}
    updateLabels();$('#upload-status').textContent=stored?'写真を保存しました。':'写真を表示しました。このブラウザでは保存できないため、再読込すると元に戻ります。';
  }catch{$('#upload-status').textContent='読み込めませんでした。JPEG・PNG・WebPの写真で試してください。';}
  finally{if(url)URL.revokeObjectURL(url);input.value='';}
});
$('#reset-photos').addEventListener('click',async()=>{
  for(const pose of ['back','belly']){images[pose]=baseImages[pose];state.custom[pose]=false;try{if(database){await dbRequest('readwrite',settings.character+':'+pose,null);if(settings.character==='real')await dbRequest('readwrite',pose,null);}}catch{}}
  updateLabels();$('#upload-status').textContent='元の画像に戻しました。';
});
async function init(){
  try{
    await Promise.all(Object.keys(characters).flatMap(character=>['back','belly'].map(async p=>{imageSets[character][p]=baseSets[character][p]=await loadImage('assets/'+characters[character].files[p]+'.webp');})));
    await Promise.all(['real','a','b'].flatMap(c=>['back','belly'].map(async p=>{
      expressions[c][p]={bad:await loadImage(c==='real'&&p==='belly'?'assets/real-belly-hiss-natural.webp':'assets/'+(c==='real'?'real-'+p:c+'-'+p)+'-angry.webp')};
      if(c==='a')expressions[c][p].blush=await loadImage('assets/a-'+p+'-blush.webp');
    })));
    prepareFur(baseSets.dog.back);state.loaded=true;measure();updateLabels();
    try{database=await openDb();await Promise.all(Object.keys(characters).flatMap(character=>['back','belly'].map(async p=>{let src=await dbRequest('readonly',character+':'+p);if(!src&&character==='real')src=await dbRequest('readonly',p);if(src){imageSets[character][p]=await loadImage(src);customSets[character][p]=true;}})));updateLabels();}catch{}
  }catch{ $('#mood').textContent='画像が読み込めませんでした';$('#live-message').textContent='ページを再読み込みしてください'; }
}
persist();updateLabels();init();requestAnimationFrame(draw);
