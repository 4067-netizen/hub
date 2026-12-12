const $ = s => document.querySelector(s);
const fmt = n => n < 1000 ? n.toFixed(2)
  : ["", "K", "M", "B", "T", "Qa"][Math.floor(Math.log10(n)/3)] &&
    (n / 10 ** (Math.floor(Math.log10(n)/3) * 3)).toFixed(1)
    + ["", "K", "M", "B", "T", "Qa"][Math.floor(Math.log10(n)/3)];

const S = { cash: 0, total: 0, clicks: 0, mult: 1, phase: 0, owned: {} };

const PHASES = [
  ["Phase 1 — the alley", "CRUSH A CAN"],
  ["Phase 2 — the route", "CRUSH FASTER"],
  ["Phase 3 — the contract", "FEED THE MACHINE"],
  ["Phase 4 — the plant", "PULL THE LEVER"],
  ["Phase 5 — the caffeine", "POUR"],
  ["Phase 6 — after", "KEEP GOING"],
];
const GATES = [0, 40, 250, 1400, 7000, 40000];

const UP = [
  { id:"alu",  name:"switch to aluminium", desc:"cans are worth more", at:0,    base:8,     grow:1.16, run:s => s.val += 0.03 },
  { id:"glove",name:"work gloves",         desc:"+1 per crush",        at:0,    base:25,    grow:1.2,  run:s => s.click += 1 },
  { id:"kid",  name:"scrap kid",           desc:"+0.4 cans/sec",       at:40,   base:60,    grow:1.18, run:s => s.auto += 0.4 },
  { id:"cart", name:"shopping cart",       desc:"+1.5 cans/sec",       at:120,  base:220,   grow:1.19, run:s => s.auto += 1.5 },
  { id:"contract", name:"recycler contract", desc:"all income x1.5",   at:400,  base:900,   grow:1.4,  run:s => s.income *= 1.5 },
  { id:"shift", name:"night shift",        desc:"+9 cans/sec",         at:900,  base:2600,  grow:1.2,  run:s => s.auto += 9 },
  { id:"plant", name:"the plant",          desc:"+40 cans/sec",        at:2500, base:12000, grow:1.22, run:s => s.auto += 40 },
  { id:"caff", name:"THE CAFFEINE",        desc:"income x3",           at:6000, base:55000, grow:1.5,  run:s => s.income *= 3 },
  { id:"loop", name:"close the loop",      desc:"+400 cans/sec",       at:15000,base:400000,grow:1.25, run:s => s.auto += 400 },
];

const LORE = [
  [0,   "a bin, a bag, and time."],
  [15,  "the first can folds easy. it always does."],
  [60,  "the kid next door wants in. he takes a cut."],
  [200, "you stop counting in ones."],
  [500, "the recycler starts calling you."],
  [1200,"a contract. a real one. with a stamp."],
  [3000,"the plant runs all night now. so do you."],
  [8000,"the cans arrive before you ask for them."],
  [20000,"someone asks what you're building. you don't know yet."],
  [50000,"the caffeine is in the walls."],
  [120000,"you are not crushing cans. cans are crushing you."],
];

const stats = () => ({ val: 0.05, click: 1, auto: 0, income: 1 });

let P = stats();

function recalc(){
  P = stats();
  for(const u of UP){
    const n = S.owned[u.id] || 0;
    for(let i = 0; i < n; i++) u.run(P);
  }
}

const cost = u => Math.floor(u.base * Math.pow(u.grow, S.owned[u.id] || 0));
const rate = () => P.auto * P.income * S.mult;

function line(txt, hi){
  const p = document.createElement("p");
  if(hi) p.className = "hi";
  p.textContent = txt;
  $("#log").prepend(p);
}

function hold(el, fn){
  const GAP = 1000 / 300;
  let raf = null, last = 0, acc = 0;

  const loop = t => {
    acc += t - last;
    last = t;
    let n = 0;
    while(acc >= GAP && n < 24){ acc -= GAP; fn(); n++; }
    raf = requestAnimationFrame(loop);
  };

  const start = e => {
    if(e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    if(raf) return;
    fn();
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(loop);
  };

  const stop = () => {
    if(raf) cancelAnimationFrame(raf);
    raf = null;
  };

  el.addEventListener("mousedown", start);
  el.addEventListener("touchstart", start, {passive: false});
  addEventListener("mouseup", stop);
  addEventListener("touchend", stop);
  addEventListener("blur", stop);
}

let shopSig = -1;

function renderShop(){
  const shop = $("#shop");
  shop.innerHTML = "";
  for(const u of UP){
    if(S.total < u.at) continue;
    const b = document.createElement("button");
    const c = cost(u);
    b.className = "up";
    b.dataset.cost = c;
    b.disabled = S.cash < c;
    b.innerHTML = `${u.name}${S.owned[u.id] ? " ×" + S.owned[u.id] : ""}
      <small>${u.desc}</small><span class="cost">${fmt(c)}</span>`;
    b.onclick = () => buy(u);
    hold(b, () => buy(u));
    shop.appendChild(b);
  }
  shopSig = UP.filter(u => S.total >= u.at).length;
}

function buy(u){
  const c = cost(u);
  if(S.cash < c) return;
  S.cash -= c;
  S.owned[u.id] = (S.owned[u.id] || 0) + 1;
  recalc(); renderShop(); paintStats(); save();
}

function paintStats(){
  const sig = UP.filter(u => S.total >= u.at).length;
  if(sig !== shopSig) renderShop();

  $("#cans").textContent = fmt(S.total);
  $("#cash").textContent = fmt(S.cash);
  $("#price").textContent = fmt(P.val * P.income * S.mult);
  $("#cps").textContent = fmt(rate());
  $("#phase").textContent = PHASES[S.phase][0];
  $("#crush").textContent = PHASES[S.phase][1];
  document.querySelectorAll("#shop .up").forEach(b => {
    b.disabled = S.cash < +b.dataset.cost;
  });
  $("#prestige").style.display = S.total >= 1e6 ? "block" : "none";
  $("#mult").textContent = Math.round((S.mult - 1) * 100 + 25);
}

function crush(){
  const gain = P.click * P.income * S.mult;
  S.cash += gain;
  S.total += 1;
  S.clicks++;
  if(S.clicks % 10 === 0) recalc();
  checkPhase();
  paintStats();
}

function checkPhase(){
  let p = 0;
  for(let i = 0; i < GATES.length; i++) if(S.total >= GATES[i]) p = i;
  if(p > S.phase){
    S.phase = p;
    line("— " + PHASES[p][0].toLowerCase() + " —", true);
  }
}

const seen = new Set();
function checkLore(){
  for(const [at, txt] of LORE){
    if(S.total >= at && !seen.has(at)){ seen.add(at); line(txt, at >= 8000); }
  }
}

function save(){
  localStorage.setItem("cans.save", JSON.stringify({ ...S, seen: [...seen] }));
}

function load(){
  try{
    const d = JSON.parse(localStorage.getItem("cans.save") || "null");
    if(!d) return;
    Object.assign(S, d);
    (d.seen || []).forEach(x => seen.add(x));
    recalc(); checkPhase(); renderShop(); paintStats();
  }catch(e){}
}

$("#crush").onclick = crush;
hold($("#crush"), crush);
$("#prestige").onclick = () => {
  if(S.total < 1e6) return;
  S.mult += 0.25;
  S.cash = 0; S.total = 0; S.clicks = 0; S.phase = 0; S.owned = {};
  seen.clear();
  recalc();
  line(`rebrand. everything starts again, ${Math.round((S.mult-1)*100)}% faster.`, true);
  renderShop(); paintStats(); save();
};

setInterval(() => {
  S.cash += rate() / 10;
  S.total += rate() / 10;
  checkPhase(); checkLore();
  paintStats();
  if(Math.random() < 0.1) save();
}, 100);

document.addEventListener("keydown", e => {
  if(e.code === "Space"){ e.preventDefault(); crush(); }
});

recalc(); load(); renderShop(); paintStats();
