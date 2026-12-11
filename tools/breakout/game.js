const W=900,H=600;
const canvas=document.getElementById("c");
const ctx=canvas.getContext("2d");
const dpr=Math.min(window.devicePixelRatio||1,2);
canvas.width=W*dpr; canvas.height=H*dpr;
ctx.setTransform(dpr,0,0,dpr,0,0);

const COLORS={1:"#7cf5a0",2:"#5ad2ff",3:"#b48cff"};
const state={mode:"ready",score:0,lives:3,level:1,shake:0};
let bricks=[],particles=[];

const paddle={x:W/2-55,y:H-42,w:110,h:14,target:W/2-55};
const ball={x:W/2,y:H-90,r:8,vx:0,vy:0,speed:6.4};

let ac=null;
function beep(freq,dur,type,vol){
  try{
    ac=ac||new (window.AudioContext||window.webkitAudioContext)();
    const o=ac.createOscillator(),g=ac.createGain();
    o.type=type||"square"; o.frequency.value=freq;
    g.gain.value=vol||0.045;
    o.connect(g); g.connect(ac.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001,ac.currentTime+(dur||0.08));
    o.stop(ac.currentTime+(dur||0.08));
  }catch(e){}
}

function buildLevel(){
  bricks=[];
  const cols=11, rows=6, pad=60, gap=8;
  const bw=(W-pad*2-(cols-1)*gap)/cols, bh=26;
  for(let r=0;r<rows;r++){
    const hp=r<2?3:r<4?2:1;
    for(let c=0;c<cols;c++){
      bricks.push({x:pad+c*(bw+gap),y:70+r*(bh+gap),w:bw,h:bh,hp,max:hp});
    }
  }
}

function resetBall(){
  ball.x=paddle.x+paddle.w/2; ball.y=paddle.y-24;
  ball.vx=0; ball.vy=0;
  state.mode="ready";
}

function launch(){
  if(state.mode!=="ready") return;
  const a=(-Math.PI/2)+(Math.random()-0.5)*0.5;
  ball.vx=Math.cos(a)*ball.speed;
  ball.vy=Math.sin(a)*ball.speed;
  state.mode="play";
  beep(520,0.07,"square",0.04);
}

function restart(){
  state.score=0; state.lives=3; state.level=1;
  ball.speed=6.4;
  paddle.x=paddle.target=W/2-55;
  buildLevel(); resetBall(); state.mode="ready";
}

function burst(x,y,color,n){
  for(let i=0;i<n;i++){
    const a=Math.random()*Math.PI*2, s=1+Math.random()*4;
    particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:1,color});
  }
}

function hitBrick(b,i){
  const br=bricks[i];
  br.hp--;
  state.score+=10;
  beep(br.hp>0?700:900,0.05,"square",0.04);
  burst(br.x+br.w/2,br.y+br.h/2,COLORS[br.max],br.hp>0?5:12);
  if(br.hp<=0){ state.score+=20; bricks.splice(i,1); }
  state.shake=Math.min(state.shake+2,9);
}

function moveBall(dt){
  const steps=Math.ceil(Math.hypot(ball.vx,ball.vy)*dt/4)||1;
  for(let s=0;s<steps;s++){
    ball.x+=ball.vx*dt/steps;
    ball.y+=ball.vy*dt/steps;

    if(ball.x-ball.r<0){ ball.x=ball.r; ball.vx*=-1; beep(300,0.04,"triangle",0.03); }
    if(ball.x+ball.r>W){ ball.x=W-ball.r; ball.vx*=-1; beep(300,0.04,"triangle",0.03); }
    if(ball.y-ball.r<0){ ball.y=ball.r; ball.vy*=-1; beep(300,0.04,"triangle",0.03); }

    if(ball.vy>0 && ball.y+ball.r>=paddle.y && ball.y-ball.r<=paddle.y+paddle.h &&
       ball.x>paddle.x-ball.r && ball.x<paddle.x+paddle.w+ball.r){
      const off=(ball.x-(paddle.x+paddle.w/2))/(paddle.w/2);
      const ang=(-Math.PI/2)+off*1.05;
      ball.vx=Math.cos(ang)*ball.speed;
      ball.vy=Math.sin(ang)*ball.speed;
      ball.y=paddle.y-ball.r;
      beep(440,0.06,"square",0.04);
      burst(ball.x,paddle.y,"#7cf5a0",4);
    }

    for(let i=bricks.length-1;i>=0;i--){
      const br=bricks[i];
      if(ball.x+ball.r>br.x && ball.x-ball.r<br.x+br.w &&
         ball.y+ball.r>br.y && ball.y-ball.r<br.y+br.h){
        const ox=Math.min(ball.x+ball.r-br.x, br.x+br.w-(ball.x-ball.r));
        const oy=Math.min(ball.y+ball.r-br.y, br.y+br.h-(ball.y-ball.r));
        if(ox<oy){ ball.vx*=-1; ball.x+=ball.vx>0?ox:-ox; }
        else { ball.vy*=-1; ball.y+=ball.vy>0?oy:-oy; }
        hitBrick(bricks,i);
        break;
      }
    }

    if(ball.y-ball.r>H){
      state.lives--;
      beep(180,0.25,"sawtooth",0.05);
      if(state.lives<=0){ state.mode="over"; }
      else resetBall();
      return;
    }
  }
}

function step(dt){
  if(state.mode==="play"){
    paddle.x+=(paddle.target-paddle.x)*0.3;
    paddle.x=Math.max(0,Math.min(W-paddle.w,paddle.x));
    moveBall(dt);
    if(!bricks.length){
      state.level++; ball.speed=Math.min(ball.speed+0.5,11);
      buildLevel(); resetBall();
      beep(880,0.2,"sine",0.05);
    }
  } else {
    paddle.x+=(paddle.target-paddle.x)*0.3;
    ball.x=paddle.x+paddle.w/2; ball.y=paddle.y-24;
  }

  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];
    p.x+=p.vx; p.y+=p.vy; p.vy+=0.15; p.life-=0.025;
    if(p.life<=0) particles.splice(i,1);
  }
  state.shake*=0.88;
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

  for(const p of particles){
    ctx.globalAlpha=Math.max(p.life,0);
    ctx.fillStyle=p.color;
    ctx.fillRect(p.x-2,p.y-2,4,4);
  }
  ctx.globalAlpha=1;

  ctx.fillStyle="#e8eaed";
  ctx.fillRect(paddle.x,paddle.y,paddle.w,paddle.h);

  ctx.beginPath();
  ctx.arc(ball.x,ball.y,ball.r,0,Math.PI*2);
  ctx.fillStyle="#e8eaed";
  ctx.fill();

  ctx.restore();

  ctx.font="600 15px ui-monospace,monospace";
  ctx.fillStyle="#8b929b";
  ctx.textAlign="left";
  ctx.fillText("SCORE "+state.score,24,32);
  ctx.textAlign="center";
  ctx.fillText("LEVEL "+state.level,W/2,32);
  ctx.textAlign="right";
  ctx.fillText("BALLS "+state.lives,W-24,32);
  ctx.textAlign="left";

  if(state.mode!=="play"){
    ctx.fillStyle="rgba(7,8,10,.78)";
    ctx.fillRect(0,0,W,H);
    ctx.textAlign="center";
    ctx.fillStyle="#e8eaed";
    ctx.font="700 42px system-ui,sans-serif";
    ctx.fillText(state.mode==="over"?"GAME OVER":state.mode==="paused"?"PAUSED":"BREAKOUT",W/2,H/2-16);
    ctx.fillStyle="#8b929b";
    ctx.font="16px system-ui,sans-serif";
    ctx.fillText(
      state.mode==="over"?"click or press R to restart":"click or press space to launch",
      W/2,H/2+26);
    ctx.textAlign="left";
  }
}

let last=performance.now();
function loop(now){
  const dt=Math.min((now-last)/16.667,2.5);
  last=now;
  step(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

function pointerX(e){
  const r=canvas.getBoundingClientRect();
  const cx=(e.touches?e.touches[0].clientX:e.clientX);
  paddle.target=(cx-r.left)*(W/r.width)-paddle.w/2;
}

canvas.addEventListener("mousemove",pointerX);
canvas.addEventListener("touchmove",e=>{e.preventDefault();pointerX(e);},{passive:false});
canvas.addEventListener("touchstart",e=>{e.preventDefault();pointerX(e);
  if(state.mode==="over") restart(); else if(state.mode==="ready") launch();
  else if(state.mode==="paused") state.mode="play";},{passive:false});

canvas.addEventListener("click",()=>{
  canvas.focus();
  if(state.mode==="over") restart();
  else if(state.mode==="ready") launch();
  else if(state.mode==="paused") state.mode="play";
});

addEventListener("keydown",e=>{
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

buildLevel();
resetBall();
canvas.focus();
