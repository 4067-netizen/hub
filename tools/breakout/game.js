const $ = s => document.querySelector(s);
const W=900,H=600;
const canvas=document.getElementById("c");
const ctx=canvas.getContext("2d");
const dpr=Math.min(window.devicePixelRatio||1,2);
canvas.width=W*dpr; canvas.height=H*dpr;
ctx.setTransform(dpr,0,0,dpr,0,0);

const COLORS={1:"#7cf5a0",2:"#5ad2ff",3:"#b48cff"};
const POWER={
  wide:{label:"WIDE",color:"#7cf5a0",weight:4},
  multi:{label:"MULTI",color:"#ff9f5a",weight:3},
  slow:{label:"SLOW",color:"#5ad2ff",weight:3},
  life:{label:"+1",color:"#f5c451",weight:1},
};

const META = (() => {
  try{ return Object.assign({chips:0,dmg:1,line:0,width:0,lives:0},
    JSON.parse(localStorage.getItem("breakout.meta")||"{}")); }
  catch(e){ return {chips:0,dmg:1,line:0,width:0,lives:0}; }
})();
const saveMeta = () => localStorage.setItem("breakout.meta", JSON.stringify(META));

const SHOP = [
  { k:"dmg",   name:"ball damage",  desc:"bricks lose more per hit",
    cost: () => 3 + META.dmg * 5,  max: 5, apply: () => META.dmg++ },
  { k:"line",  name:"aim line",     desc:"shows where the ball will land",
    cost: () => (META.line ? 18 : 10), max: 2, apply: () => META.line++ },
  { k:"width", name:"wider paddle", desc:"+10px base width",
    cost: () => 4 + META.width * 4, max: 6, apply: () => META.width++ },
  { k:"lives", name:"spare ball",   desc:"+1 ball to start",
    cost: () => 15 + META.lives * 12, max: 4, apply: () => META.lives++ },
];

const state={bot:false,launchAt:0,mode:"ready",score:0,lives:3,level:1,shake:0,entry:"",effects:{wide:0,slow:0}};
let bricks=[],particles=[],drops=[],balls=[];
const paddle={x:W/2-55,y:H-42,w:110,base:110,target:W/2-55,h:14};

let ac=null;
function beep(freq,dur,type,vol){
  try{
    ac=ac||new (window.AudioContext||window.webkitAudioContext)();
    const o=ac.createOscillator(),g=ac.createGain();
    o.type=type||"square"; o.frequency.value=freq; g.gain.value=vol||0.045;
    o.connect(g); g.connect(ac.destination); o.start();
    g.gain.exponentialRampToValueAtTime(0.0001,ac.currentTime+(dur||0.08));
    o.stop(ac.currentTime+(dur||0.08));
  }catch(e){}
}

const PATTERNS=[
  ()=>true,
  (r,c)=>((r+c)%2===0),
  (r,c,rows,cols)=>Math.abs(c-(cols-1)/2)<=((rows-1-r)*0.8+1),
  (r,c)=>c%3!==0,
  (r,c,rows,cols)=>!(r>0&&r<rows-1&&c>0&&c<cols-1),
];

function buildLevel(){
  bricks=[];
  const cols=11, rows=6, pad=60, gap=8, bh=26;
  const bw=(W-pad*2-(cols-1)*gap)/cols;
  const pat=PATTERNS[(state.level-1)%PATTERNS.length];
  for(let r=0;r<rows;r++){
    const hp=r<2?3:r<4?2:1;
    for(let c=0;c<cols;c++){
      if(!pat(r,c,rows,cols)) continue;
      bricks.push({x:pad+c*(bw+gap),y:70+r*(bh+gap),w:bw,h:bh,hp,max:hp});
    }
  }
}

const slowMul=()=>state.effects.slow>0?0.68:1;

function newBall(x,y,angle,speed){
  return {x,y,r:8,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,speed};
}

function resetBalls(){
  balls=[newBall(paddle.x+paddle.w/2,paddle.y-24,-Math.PI/2,0)];
  state.mode="ready";
}

function launch(){
  if(state.mode!=="ready") return;
  const b=balls[0];
  b.speed=6.4;
  const a=(-Math.PI/2)+(Math.random()-0.5)*0.5;
  b.vx=Math.cos(a)*b.speed; b.vy=Math.sin(a)*b.speed;
  state.mode="play";
  beep(520,0.07,"square",0.04);
}

function qualifies(s){ return s>0 && (scores().length<5 || s>scores()[4].score); }

function scores(){
  try{ return JSON.parse(localStorage.getItem("breakout.scores")||"[]"); }
  catch(e){ return []; }
}

function saveScore(){
  const list=scores();
  list.push({name:state.entry||"---",score:state.score,level:state.level});
  list.sort((a,b)=>b.score-a.score);
  localStorage.setItem("breakout.scores",JSON.stringify(list.slice(0,5)));
}

const bot = { bias: 0, next: 0 };

function landing(b){
  let x = b.x, y = b.y, vx = b.vx;
  const vy = Math.abs(b.vy) || 1;
  let guard = 0;
  while(y < paddle.y && guard++ < 4000){
    x += vx * 3; y += vy * 3;
    if(x < b.r){ x = b.r; vx = -vx; }
    if(x > W - b.r){ x = W - b.r; vx = -vx; }
  }
  return { x, t: Math.max((paddle.y - b.y) / vy, 0) };
}

function botAim(now){
  const landings = [];
  for(const b of balls) landings.push(landing(b));
  if(!landings.length) return;

  let closest = Infinity;
  for(const b of balls) closest = Math.min(closest, paddle.y - b.y);

  let drop = null;
  for(const d of drops){
    if(d.y > paddle.y - 40) continue;
    if(!drop || d.y > drop.y) drop = d;
  }

  let aim;
  if(drop && (closest > 260 || drop.y > paddle.y - 150)){
    aim = drop.x;
  } else {
    let best = null, bestCount = -1, bestT = Infinity;
    for(const l of landings){
      let count = 0;
      for(const o of landings) if(Math.abs(o.x - l.x) < paddle.w) count++;
      if(count > bestCount || (count === bestCount && l.t < bestT)){
        bestCount = count; bestT = l.t; best = l.x;
      }
    }
    aim = best;
  }

  if(now > bot.next){
    bot.bias = (Math.random() - 0.5) * paddle.w * 0.95;
    bot.next = now + 700;
  }

  paddle.target = aim - bot.bias - paddle.w / 2;
}

function gameOver(){
  state.launchAt = 0;
  META.chips += Math.floor(state.score / 100);
  saveMeta();
  if(state.bot){
    state.mode = "over";
    setTimeout(() => { if(state.bot) restart(); }, 1500);
    return;
  }
  state.mode=qualifies(state.score)?"entry":"over";
  state.entry="";
  if(state.mode === "over") openShop();
}

function openShop(){
  $("#shop").classList.add("open");
  try{
    $("#chips").textContent = META.chips;
    const list = $("#list");
    list.innerHTML = "";
    for(const u of SHOP){
      const lvl = META[u.k] || 0;
      const maxed = lvl >= u.max;
      const c = u.cost();
      const b = document.createElement("button");
      b.className = "bu";
      b.disabled = maxed || META.chips < c;
      b.innerHTML = `${u.name}${lvl ? " ×" + lvl : ""}
        <small>${u.desc}</small><span class="c">${maxed ? "MAX" : c + " chips"}</span>`;
      b.onclick = () => {
        if(maxed || META.chips < c) return;
        META.chips -= c;
        u.apply(); saveMeta();
        paddle.base = 110 + META.width * 10;
        openShop();
      };
      list.appendChild(b);
    }
    if(state.mode === "over"){
      const go = document.createElement("button");
      go.className = "bu";
      go.innerHTML = "CONTINUE";
      go.style.borderColor = "#7cf5a0";
      go.style.color = "#7cf5a0";
      go.onclick = () => { $("#shop").classList.remove("open"); restart(); };
      list.appendChild(go);
    }
  }catch(err){ console.error("shop:", err); }
}

function restart(){
  state.score=0; state.lives=3 + META.lives; state.level=1; state.shake=0;
  state.effects={wide:0,slow:0};
  paddle.base=110 + META.width*10; paddle.w=paddle.base; paddle.x=paddle.target=W/2-55;
  drops=[]; particles=[]; bot.lock = null;
  buildLevel(); resetBalls();
}

function burst(x,y,color,n){
  for(let i=0;i<n;i++){
    const a=Math.random()*Math.PI*2, s=1+Math.random()*4;
    particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:1,color});
  }
}

function maybeDrop(x,y){
  if(Math.random()>0.3) return;
  const pool=[];
  for(const k in POWER) for(let i=0;i<POWER[k].weight;i++) pool.push(k);
  drops.push({x,y,type:pool[Math.floor(Math.random()*pool.length)],vy:2.2});
}

function applyPower(type){
  beep(760,0.12,"sine",0.05);
  if(type==="wide") state.effects.wide=600;
  if(type==="slow") state.effects.slow=420;
  if(type==="life") state.lives++;
  if(type==="multi"){
    const src=balls[0]; if(!src) return;
    for(let i=0;i<2;i++){
      const a=Math.atan2(src.vy,src.vx)+(i?0.5:-0.5);
      balls.push(newBall(src.x,src.y,a,src.speed||6.4));
    }
  }
}

function hitBrick(i){
  const br=bricks[i];
  br.hp -= META.dmg; state.score+=10;
  beep(br.hp>0?700:900,0.05,"square",0.04);
  burst(br.x+br.w/2,br.y+br.h/2,COLORS[br.max],br.hp>0?5:12);
  if(br.hp<=0){ state.score+=20; maybeDrop(br.x+br.w/2,br.y+br.h/2); bricks.splice(i,1); }
  state.shake=Math.min(state.shake+2,9);
}

function moveBall(b,dt){
  const m=Math.hypot(b.vx,b.vy)||1, target=b.speed*slowMul();
  b.vx=b.vx/m*target; b.vy=b.vy/m*target;

  const steps=Math.ceil(target*dt/4)||1;
  for(let s=0;s<steps;s++){
    b.x+=b.vx*dt/steps; b.y+=b.vy*dt/steps;

    if(b.x-b.r<0){ b.x=b.r; b.vx*=-1; beep(300,0.04,"triangle",0.03); }
    if(b.x+b.r>W){ b.x=W-b.r; b.vx*=-1; beep(300,0.04,"triangle",0.03); }
    if(b.y-b.r<0){ b.y=b.r; b.vy*=-1; beep(300,0.04,"triangle",0.03); }

    if(b.vy>0 && b.y+b.r>=paddle.y && b.y-b.r<=paddle.y+paddle.h &&
       b.x>paddle.x-b.r && b.x<paddle.x+paddle.w+b.r){
      const off=(b.x-(paddle.x+paddle.w/2))/(paddle.w/2);
      const ang=(-Math.PI/2)+off*1.05;
      b.speed=Math.min(b.speed,11);
      b.vx=Math.cos(ang)*b.speed*slowMul();
      b.vy=Math.sin(ang)*b.speed*slowMul();
      b.y=paddle.y-b.r;
      beep(440,0.06,"square",0.04);
      burst(b.x,paddle.y,"#7cf5a0",4);
    }

    for(let i=bricks.length-1;i>=0;i--){
      const br=bricks[i];
      if(b.x+b.r>br.x && b.x-b.r<br.x+br.w && b.y+b.r>br.y && b.y-b.r<br.y+br.h){
        const ox=Math.min(b.x+b.r-br.x, br.x+br.w-(b.x-b.r));
        const oy=Math.min(b.y+b.r-br.y, br.y+br.h-(b.y-b.r));
        if(ox<oy){ b.vx*=-1; b.x+=b.vx>0?ox:-ox; }
        else { b.vy*=-1; b.y+=b.vy>0?oy:-oy; }
        hitBrick(i);
        break;
      }
    }

    if(b.y-b.r>H) return false;
  }
  return true;
}

function step(dt){
  for(const k in state.effects) if(state.effects[k]>0) state.effects[k]-=dt;
  paddle.w=state.effects.wide>0?168:paddle.base;

  if(state.mode==="play"){
    if(state.bot) botAim(performance.now());
    const d = paddle.target - paddle.x;
    const ease = state.bot ? 0.5 : 0.9;
    const cap = state.bot ? 36 : 120;
    paddle.x += Math.max(-cap, Math.min(cap, d * ease));
    paddle.x=Math.max(0,Math.min(W-paddle.w,paddle.x));

    for(let i=balls.length-1;i>=0;i--){
      if(!moveBall(balls[i],dt)) balls.splice(i,1);
    }

    if(!balls.length){
      state.lives--;
      beep(180,0.25,"sawtooth",0.05);
      if(state.lives<=0) gameOver(); else resetBalls();
    }

    if(!bricks.length){
      state.level++; buildLevel(); resetBalls();
      beep(880,0.2,"sine",0.05);
    }
  } else if(state.mode!=="over" && state.mode!=="entry"){
    if(state.bot){
      if(!state.launchAt) state.launchAt = performance.now() + 700;
      else if(performance.now() > state.launchAt){ state.launchAt = 0; launch(); }
    }
    paddle.x+=(paddle.target-paddle.x)*0.9;
    if(balls[0]){ balls[0].x=paddle.x+paddle.w/2; balls[0].y=paddle.y-24; }
  }

  for(let i=drops.length-1;i>=0;i--){
    const d=drops[i];
    d.y+=d.vy;
    if(d.y>H){ drops.splice(i,1); continue; }
    if(d.y+10>paddle.y && d.y-10<paddle.y+paddle.h && d.x>paddle.x && d.x<paddle.x+paddle.w){
      applyPower(d.type); drops.splice(i,1);
    }
  }

  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];
    p.x+=p.vx; p.y+=p.vy; p.vy+=0.15; p.life-=0.025;
    if(p.life<=0) particles.splice(i,1);
  }
  state.shake*=0.88;
}

function drawTable(){
  const list=scores();
  if(!list.length) return;
  ctx.font="600 14px ui-monospace,monospace";
  ctx.textAlign="center";
  ctx.fillStyle="#8b929b";
  ctx.fillText("BEST",W/2,H/2+96);
  list.forEach((s,i)=>{
    ctx.fillStyle=i===0?"#7cf5a0":"#8b929b";
    ctx.fillText(`${i+1}. ${s.name}  ${s.score}`,W/2,H/2+122+i*22);
  });
  ctx.textAlign="left";
}

function draw(){
  ctx.fillStyle="#07080a";
  ctx.fillRect(0,0,W,H);

  ctx.save();
  if(state.shake>0.2) ctx.translate((Math.random()-0.5)*state.shake,(Math.random()-0.5)*state.shake);

  for(const br of bricks){
    ctx.fillStyle=COLORS[br.max];
    ctx.globalAlpha=0.35+0.65*(br.hp/br.max);
    ctx.fillRect(br.x,br.y,br.w,br.h);
    ctx.globalAlpha=1;
    ctx.strokeStyle="rgba(0,0,0,.45)";
    ctx.strokeRect(br.x+.5,br.y+.5,br.w-1,br.h-1);
  }

  for(const d of drops){
    ctx.fillStyle=POWER[d.type].color;
    ctx.fillRect(d.x-14,d.y-8,28,16);
    ctx.fillStyle="#07080a";
    ctx.font="700 10px ui-monospace,monospace";
    ctx.textAlign="center";
    ctx.fillText(POWER[d.type].label,d.x,d.y+3);
    ctx.textAlign="left";
  }

  for(const p of particles){
    ctx.globalAlpha=Math.max(p.life,0);
    ctx.fillStyle=p.color;
    ctx.fillRect(p.x-2,p.y-2,4,4);
  }
  ctx.globalAlpha=1;

  ctx.fillStyle="#e8eaed";
  ctx.fillRect(paddle.x,paddle.y,paddle.w,paddle.h);

  if(META.line){
    for(const b of balls){
      const l = landing(b);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(l.x, paddle.y);
      ctx.strokeStyle = "rgba(124,245,160,.28)";
      ctx.setLineDash([5, 7]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(124,245,160,.5)";
      ctx.fillRect(l.x - 11, paddle.y - 2, 22, 2);
    }
  }

  for(const b of balls){
    ctx.beginPath();
    ctx.arc(b.x,b.y,b.r,0,Math.PI*2);
    ctx.fillStyle="#e8eaed";
    ctx.fill();
  }

  ctx.restore();

  ctx.font="600 15px ui-monospace,monospace";
  ctx.fillStyle="#8b929b";
  ctx.textAlign="left"; ctx.fillText("SCORE "+state.score,24,32);
  ctx.textAlign="center"; ctx.fillText("LEVEL "+state.level,W/2,32);
  ctx.textAlign="right"; ctx.fillText("BALLS "+state.lives,W-24,32);
  ctx.textAlign="left";

  if(state.effects.wide>0){ ctx.fillStyle="#7cf5a0"; ctx.fillText("WIDE",24,58); }
  if(state.effects.slow>0){ ctx.fillStyle="#5ad2ff"; ctx.fillText("SLOW",24,80); }

  if(state.mode!=="play"){
    ctx.fillStyle="rgba(7,8,10,.82)";
    ctx.fillRect(0,0,W,H);
    ctx.textAlign="center";
    ctx.fillStyle="#e8eaed";
    ctx.font="700 42px system-ui,sans-serif";
    const titles={over:"GAME OVER",entry:"NEW HIGH SCORE",paused:"PAUSED",ready:"BREAKOUT"};
    ctx.fillText(titles[state.mode],W/2,H/2-30);
    ctx.fillStyle="#8b929b";
    ctx.font="16px system-ui,sans-serif";
    if(state.mode==="entry"){
      ctx.fillStyle="#7cf5a0";
      ctx.font="700 34px ui-monospace,monospace";
      ctx.fillText((state.entry+"___").slice(0,3),W/2,H/2+16);
      ctx.fillStyle="#8b929b";
      ctx.font="14px system-ui,sans-serif";
      ctx.fillText("type 3 letters, enter to save",W/2,H/2+52);
    } else if(state.mode==="over"){
      ctx.fillText("click or press R to restart",W/2,H/2+10);
      drawTable();
    } else {
      ctx.fillText("click or press space to launch",W/2,H/2+10);
    }
    ctx.textAlign="left";
  }
}

let last=performance.now();
function loop(now){
  const dt=Math.min((now-last)/16.667,2.5);
  last=now;
  step(dt); draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function pointerX(e){
  const r=canvas.getBoundingClientRect();
  const cx=e.touches?e.touches[0].clientX:e.clientX;
  paddle.target=(cx-r.left)*(W/r.width)-paddle.w/2;
}

canvas.addEventListener("mousemove",pointerX);
canvas.addEventListener("touchmove",e=>{e.preventDefault();pointerX(e);},{passive:false});
canvas.addEventListener("touchstart",e=>{
  e.preventDefault(); pointerX(e);
  if(state.mode==="over") restart();
  else if(state.mode==="ready") launch();
  else if(state.mode==="paused") state.mode="play";
},{passive:false});

canvas.addEventListener("click",()=>{
  canvas.focus();
  if(state.mode==="over") restart();
  else if(state.mode==="ready") launch();
  else if(state.mode==="paused") state.mode="play";
});

addEventListener("keydown",e=>{
  if(state.mode==="entry"){
    if(e.key==="Enter"){ if(state.entry){ saveScore(); state.mode="over"; openShop(); } }
    else if(e.key==="Backspace") state.entry=state.entry.slice(0,-1);
    else if(/^[a-zA-Z0-9]$/.test(e.key) && state.entry.length<3)
      state.entry+=e.key.toUpperCase();
    return;
  }
  if(e.key==="ArrowLeft"||e.key==="a") paddle.target-=48;
  if(e.key==="ArrowRight"||e.key==="d") paddle.target+=48;
  if(e.key===" "){
    e.preventDefault();
    if(state.mode==="ready") launch();
    else if(state.mode==="play") state.mode="paused";
    else if(state.mode==="paused") state.mode="play";
    else if(state.mode==="over") restart();
  }
  if(e.key==="r"||e.key==="R") restart();
});

addEventListener("blur",()=>{ if(state.mode==="play") state.mode="paused"; });

document.getElementById("upg").addEventListener("click", e => {
  e.stopPropagation();
  const s = $("#shop");
  if(s.classList.contains("open")) s.classList.remove("open");
  else openShop();
});

document.getElementById("bot").addEventListener("click",e=>{
  e.stopPropagation();
  state.bot = !state.bot;
  state.launchAt = 0;
  document.getElementById("bot").classList.toggle("on", state.bot);
  if(state.bot && state.mode==="over") restart();
});

document.getElementById("fs").addEventListener("click",e=>{
  e.stopPropagation();
  if(document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(()=>{});
});

buildLevel();
resetBalls();
canvas.focus();
